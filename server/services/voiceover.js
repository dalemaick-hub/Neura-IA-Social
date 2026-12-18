import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { execFile } from 'node:child_process'
import { tts, projectAudioDir } from '../config.js'

const require = createRequire(import.meta.url)
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path

// Voz en off por escena. Regla de oro: el TTS NUNCA tumba el Reel.
// Si un proveedor falla se prueba el siguiente; si todos fallan, la escena
// queda sin voz (subtítulos + música/silencio) y el aviso viaja en el
// proyecto para que se vea en la revisión.

const VOICE_PADDING_SECONDS = 0.35
const MIN_SCENE_SECONDS = 2.5
const MAX_SCENE_SECONDS = 12
const TTS_TIMEOUT_MS = 45000

// Duración final de un plano: lo que dure la voz (+ respiro) o lo que
// pedía el guion, lo que sea mayor, con topes sanos.
export function computeSceneDuration(scriptDuration, voiceDuration, padding = VOICE_PADDING_SECONDS) {
  const script = Number(scriptDuration)
  const voice = Number(voiceDuration)
  const base = Number.isFinite(script) && script > 0 ? script : 4
  const withVoice = Number.isFinite(voice) && voice > 0 ? voice + padding : 0
  const duration = Math.max(base, withVoice)
  return Math.round(Math.min(MAX_SCENE_SECONDS, Math.max(MIN_SCENE_SECONDS, duration)) * 100) / 100
}

// Parsea "Duration: 00:00:04.32" de la salida de `ffmpeg -i`.
export function parseFfmpegDuration(stderr) {
  const match = String(stderr || '').match(/Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/)
  if (!match) return null
  const seconds = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])
  return Number.isFinite(seconds) ? Math.round(seconds * 100) / 100 : null
}

function runFfmpegInfo(filePath) {
  return new Promise(resolve => {
    execFile(ffmpegPath, ['-hide_banner', '-i', filePath], { timeout: 30000 }, (_err, _stdout, stderr) => {
      resolve(stderr || '')
    })
  })
}

export async function probeAudioDuration(filePath) {
  const info = await runFfmpegInfo(filePath)
  return parseFfmpegDuration(info)
}

function cleanVoiceText(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .replace(/[#*_`>]/g, '')
    .trim()
    .slice(0, 300)
}

async function withEdgeTts(text, filePath) {
  const { EdgeTTS } = await import('node-edge-tts')
  const voice = tts.voice
  const lang = /^[a-z]{2}-[A-Z]{2}/.test(voice) ? voice.slice(0, 5) : 'es-ES'
  const client = new EdgeTTS({
    voice,
    lang,
    outputFormat: 'audio-24khz-96kbitrate-mono-mp3',
    rate: tts.rate,
    timeout: TTS_TIMEOUT_MS,
    // En redes con proxy (empresa, este entorno) el WebSocket lo necesita;
    // en Render/local normal no hay variable y va directo.
    proxy: process.env.HTTPS_PROXY || process.env.https_proxy || undefined,
  })
  await client.ttsPromise(text, filePath)
  return { provider: 'edge', voice }
}

async function fetchWithTimeout(url, options, timeoutMs = TTS_TIMEOUT_MS) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function withOpenAiTts(text, filePath) {
  if (!tts.openai.apiKey) throw new Error('Falta OPENAI_API_KEY para TTS_PROVIDER=openai')
  const response = await fetchWithTimeout('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tts.openai.apiKey}`,
    },
    body: JSON.stringify({
      model: tts.openai.model,
      voice: tts.openai.voice,
      input: text,
      response_format: 'mp3',
      instructions: 'Habla en español, tono cálido y motivador, ritmo natural de Reel.',
    }),
  })
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 200)
    throw new Error(`OpenAI TTS respondió ${response.status}${detail ? `: ${detail}` : ''}`)
  }
  fs.writeFileSync(filePath, Buffer.from(await response.arrayBuffer()))
  return { provider: 'openai', voice: tts.openai.voice }
}

async function withElevenLabsTts(text, filePath) {
  if (!tts.elevenlabs.apiKey) throw new Error('Falta ELEVENLABS_API_KEY para TTS_PROVIDER=elevenlabs')
  if (!tts.elevenlabs.voiceId) throw new Error('Falta ELEVENLABS_VOICE_ID para TTS_PROVIDER=elevenlabs')
  const response = await fetchWithTimeout(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(tts.elevenlabs.voiceId)}?output_format=mp3_44100_128`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'xi-api-key': tts.elevenlabs.apiKey,
      },
      body: JSON.stringify({ text, model_id: tts.elevenlabs.model }),
    }
  )
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 200)
    throw new Error(`ElevenLabs respondió ${response.status}${detail ? `: ${detail}` : ''}`)
  }
  fs.writeFileSync(filePath, Buffer.from(await response.arrayBuffer()))
  return { provider: 'elevenlabs', voice: tts.elevenlabs.voiceId }
}

const PROVIDERS = {
  edge: withEdgeTts,
  openai: withOpenAiTts,
  elevenlabs: withElevenLabsTts,
}

// Cadena: el proveedor pedido primero y Edge gratis como red de seguridad.
// Con TTS_PROVIDER=edge (defecto) solo se usa Edge: cero gasto sorpresa.
export function ttsProviderChain(provider = tts.provider) {
  const requested = String(provider || 'edge').toLowerCase()
  if (requested === 'off' || requested === 'none') return []
  if (!PROVIDERS[requested]) return ['edge']
  return [...new Set([requested, 'edge'])]
}

async function synthesizeScene(text, filePath) {
  const errors = []
  for (const name of ttsProviderChain()) {
    try {
      const result = await PROVIDERS[name](text, filePath)
      const size = fs.existsSync(filePath) ? fs.statSync(filePath).size : 0
      if (size < 1024) throw new Error(`${name} devolvió un audio vacío (${size} bytes)`)
      return { ...result, errors }
    } catch (err) {
      errors.push(`${name}: ${err.message}`)
      try { fs.rmSync(filePath, { force: true }) } catch { /* nada que borrar */ }
    }
  }
  const error = new Error(errors.join(' | ') || 'TTS desactivado')
  error.providerErrors = errors
  throw error
}

// Genera la voz de cada escena y devuelve las escenas con la duración ya
// ajustada a la voz real. Nunca lanza: el resultado lleva status/aviso.
//   status: ok | partial | failed | disabled
export async function generateVoiceover({ projectId, scenes, onProgress, reuseExisting = false }) {
  const chain = ttsProviderChain()
  const baseScenes = (scenes || []).map(scene => ({ ...scene }))

  if (chain.length === 0) {
    return {
      status: 'disabled',
      provider: null,
      voice: null,
      warning: 'Voz en off desactivada (TTS_PROVIDER=off): el Reel va con subtítulos y música/silencio.',
      tracks: [],
      scenes: baseScenes.map(scene => ({
        ...scene,
        durationSeconds: computeSceneDuration(scene.durationSeconds, 0),
      })),
    }
  }

  const dir = projectAudioDir(projectId)
  fs.mkdirSync(dir, { recursive: true })

  const tracks = []
  const adjustedScenes = []
  const failures = []
  let providerUsed = null
  let voiceUsed = null

  for (let i = 0; i < baseScenes.length; i += 1) {
    const scene = baseScenes[i]
    const text = cleanVoiceText(scene.subtitleText)
    const filePath = path.join(dir, `scene_${scene.sceneNumber}.mp3`)
    if (typeof onProgress === 'function') onProgress(i + 1, baseScenes.length, scene.sceneNumber)

    let track = null
    if (text) {
      try {
        const reusable = reuseExisting && fs.existsSync(filePath) && fs.statSync(filePath).size >= 1024
        const result = reusable
          ? { provider: providerUsed || chain[0], voice: voiceUsed || tts.voice, errors: [] }
          : await synthesizeScene(text, filePath)
        const voiceDuration = await probeAudioDuration(filePath)
        if (!voiceDuration) throw new Error('No se pudo medir la duración de la voz generada')
        providerUsed = providerUsed || result.provider
        voiceUsed = voiceUsed || result.voice
        track = {
          sceneNumber: scene.sceneNumber,
          file: filePath,
          provider: result.provider,
          voice: result.voice,
          durationSeconds: voiceDuration,
          text,
        }
        tracks.push(track)
      } catch (err) {
        failures.push(`escena ${scene.sceneNumber}: ${err.message}`)
        console.warn(`[voiceover] Sin voz en la escena ${scene.sceneNumber}: ${err.message}`)
      }
    } else {
      failures.push(`escena ${scene.sceneNumber}: subtítulo vacío, nada que locutar`)
    }

    adjustedScenes.push({
      ...scene,
      scriptDurationSeconds: scene.durationSeconds,
      voiceDurationSeconds: track ? track.durationSeconds : null,
      durationSeconds: computeSceneDuration(scene.durationSeconds, track?.durationSeconds || 0),
    })
  }

  const status = tracks.length === 0 ? 'failed' : failures.length > 0 ? 'partial' : 'ok'
  const warning = status === 'ok'
    ? ''
    : status === 'partial'
      ? `Voz incompleta (${tracks.length}/${baseScenes.length} escenas): ${failures.join('; ')}`
      : `Sin voz en off: el TTS falló y el Reel va con subtítulos y música/silencio. ${failures.join('; ')}`

  return {
    status,
    provider: providerUsed,
    voice: voiceUsed,
    warning,
    tracks,
    scenes: adjustedScenes,
  }
}

// Resumen guardable en el proyecto (sin rutas locales del servidor).
export function voiceoverSummary(result) {
  if (!result) return null
  return {
    status: result.status,
    provider: result.provider,
    voice: result.voice,
    warning: result.warning || '',
    tracks: (result.tracks || []).map(track => ({
      sceneNumber: track.sceneNumber,
      provider: track.provider,
      voice: track.voice,
      durationSeconds: track.durationSeconds,
    })),
  }
}
