import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { imageProvider, imageKeys, openAiImageModel, pollinationsModel, PUBLIC_BASE_URL, projectImagesDir } from '../config.js'
import { buildPresetPrompt, resolveFormat, resolvePreset } from './imagePresets.js'

const require = createRequire(import.meta.url)
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path

const WIDTH = 1080
const HEIGHT = 1920
const IMAGE_TIMEOUT_MS = 90000

// Paletas [colorSuperior, colorInferior] para el fondo local de respaldo.
const PALETTES = [
  [[18, 18, 43], [60, 139, 255]],
  [[30, 18, 50], [133, 84, 233]],
  [[10, 35, 45], [60, 200, 190]],
  [[45, 15, 35], [230, 120, 150]],
  [[12, 30, 22], [120, 200, 120]],
  [[20, 20, 55], [229, 200, 140]],
  [[25, 25, 28], [240, 150, 80]],
]

function imageFileName(sceneNumber) {
  return `scene_${sceneNumber}.png`
}

export function imageUrlFor(projectId, sceneNumber) {
  return `${PUBLIC_BASE_URL}/output/${projectId}/images/${imageFileName(sceneNumber)}`
}

export function detectImageContentType(buffer) {
  if (!buffer || buffer.length < 12) return null
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return 'image/jpeg'
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP') return 'image/webp'
  return null
}

function assertImageBuffer(buffer, provider) {
  const contentType = detectImageContentType(buffer)
  if (!contentType) {
    throw new Error(`${provider} no devolvió una imagen válida (${buffer?.length || 0} bytes)`)
  }
  return { buffer, contentType, provider, source: 'remote' }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = IMAGE_TIMEOUT_MS) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(`Tiempo de espera agotado (${Math.round(timeoutMs / 1000)}s)`, { cause: err })
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

async function readError(response) {
  const text = await response.text().catch(() => '')
  try {
    const data = JSON.parse(text)
    return data?.error?.message || data?.error || data?.message || text.slice(0, 240)
  } catch {
    return text.slice(0, 240)
  }
}

async function fetchBuffer(url, options = {}, timeoutMs = IMAGE_TIMEOUT_MS) {
  const response = await fetchWithTimeout(url, options, timeoutMs)
  if (!response.ok) {
    const detail = await readError(response)
    throw new Error(`HTTP ${response.status}${detail ? `: ${detail}` : ''}`)
  }
  return Buffer.from(await response.arrayBuffer())
}

async function fetchJson(url, options = {}, timeoutMs = IMAGE_TIMEOUT_MS) {
  const response = await fetchWithTimeout(url, options, timeoutMs)
  if (!response.ok) {
    const detail = await readError(response)
    throw new Error(`HTTP ${response.status}${detail ? `: ${detail}` : ''}`)
  }
  return response.json()
}

// ---------- Proveedores remotos ----------

async function withPollinations(prompt, seed, width, height) {
  const params = new URLSearchParams({
    width: String(width),
    height: String(height),
    nologo: 'true',
    seed: String(seed),
    referrer: 'neura-social',
  })
  if (pollinationsModel) params.set('model', pollinationsModel)
  if (imageKeys.pollinations) params.set('token', imageKeys.pollinations)
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?${params}`
  const buffer = await fetchBuffer(url)
  return assertImageBuffer(buffer, 'pollinations')
}

function openAiSize(width, height) {
  if (width === height) return '1024x1024'
  return height > width ? '1024x1536' : '1536x1024'
}

async function withOpenAI(prompt, _seed, width, height) {
  const data = await fetchJson('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${imageKeys.openai}` },
    body: JSON.stringify({
      model: openAiImageModel,
      prompt,
      size: openAiSize(width, height),
      n: 1,
    }),
  })
  const b64 = data?.data?.[0]?.b64_json
  if (!b64) throw new Error('OpenAI no devolvió imagen')
  return assertImageBuffer(Buffer.from(b64, 'base64'), 'openai')
}

async function withTogether(prompt, _seed, width, height) {
  const data = await fetchJson('https://api.together.xyz/v1/images/generations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${imageKeys.together}` },
    body: JSON.stringify({
      model: 'black-forest-labs/FLUX.1-schnell-Free',
      prompt,
      width,
      height,
      steps: 4,
      n: 1,
      response_format: 'b64_json',
    }),
  })
  const b64 = data?.data?.[0]?.b64_json
  if (!b64) throw new Error('Together no devolvió imagen')
  return assertImageBuffer(Buffer.from(b64, 'base64'), 'together')
}

async function withHuggingFace(prompt, _seed, width, height) {
  const buffer = await fetchBuffer('https://api-inference.huggingface.co/models/black-forest-labs/FLUX.1-schnell', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${imageKeys.huggingface}` },
    body: JSON.stringify({ inputs: prompt, parameters: { width, height } }),
  })
  return assertImageBuffer(buffer, 'huggingface')
}

function aspectRatio(width, height) {
  const ratio = width / height
  if (Math.abs(ratio - 1) < 0.05) return '1:1'
  if (Math.abs(ratio - 0.8) < 0.05) return '4:5'
  if (Math.abs(ratio - 9 / 16) < 0.05) return '9:16'
  return ratio > 1 ? '16:9' : '3:4'
}

async function withReplicate(prompt, seed, width, height) {
  const data = await fetchJson('https://api.replicate.com/v1/models/black-forest-labs/flux-schnell/predictions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${imageKeys.replicate}`,
      Prefer: 'wait',
    },
    body: JSON.stringify({
      input: { prompt, aspect_ratio: aspectRatio(width, height), output_format: 'png', seed },
    }),
  })
  const output = Array.isArray(data?.output) ? data.output[0] : data?.output
  if (!output) throw new Error('Replicate no devolvió imagen')
  return assertImageBuffer(await fetchBuffer(output), 'replicate')
}

const PROVIDERS = {
  pollinations: { run: withPollinations, available: () => true },
  openai: { run: withOpenAI, available: () => Boolean(imageKeys.openai) },
  together: { run: withTogether, available: () => Boolean(imageKeys.together) },
  huggingface: { run: withHuggingFace, available: () => Boolean(imageKeys.huggingface) },
  replicate: { run: withReplicate, available: () => Boolean(imageKeys.replicate) },
}

// Cadena: primero el proveedor configurado en IMAGE_PROVIDER; después los
// que tengan clave (OpenAI primero por calidad) y Pollinations gratis.
// Así un 402 de cuota de Pollinations no deja el panel sin imagen si hay
// otra clave configurada en el servidor.
export function imageProviderChain() {
  const preferred = PROVIDERS[imageProvider] ? imageProvider : 'pollinations'
  const order = [preferred, 'openai', 'pollinations', 'together', 'huggingface', 'replicate']
  return [...new Set(order)].filter(name => PROVIDERS[name].available())
}

async function generateRemoteImage(prompt, seed, width = WIDTH, height = HEIGHT) {
  const errors = []
  for (const name of imageProviderChain()) {
    try {
      const result = await PROVIDERS[name].run(prompt, seed, width, height)
      return { ...result, errors }
    } catch (err) {
      errors.push(`${name}: ${err.message}`)
      console.warn(`[imageGenerator] ${name} falló: ${err.message}`)
    }
  }
  const error = new Error(errors.join(' | ') || 'Sin proveedores de imagen disponibles')
  error.providerErrors = errors
  throw error
}

// ---------- Respaldo local (sin red) ----------

function placeholderBuffer(seed, width = WIDTH, height = HEIGHT, format = 'png') {
  const [top, bottom] = PALETTES[Math.abs(seed) % PALETTES.length]
  const expr = (channel) => `${top[channel]}+(${bottom[channel]}-${top[channel]})*(Y/H)`
  const vf = [
    'format=rgb24',
    `geq=r='${expr(0)}':g='${expr(1)}':b='${expr(2)}'`,
    'noise=alls=7:allf=t+u',
    'vignette=PI/4',
  ].join(',')
  const codec = format === 'jpeg' ? ['-vcodec', 'mjpeg', '-q:v', '4'] : ['-vcodec', 'png']
  return execFileSync(
    ffmpegPath,
    ['-y', '-f', 'lavfi', '-i', `color=c=black:s=${width}x${height}`, '-frames:v', '1', '-vf', vf, '-f', 'image2pipe', ...codec, 'pipe:1'],
    { maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }
  )
}

function buildPlaceholder(filePath, seed) {
  fs.writeFileSync(filePath, placeholderBuffer(seed))
}

// ---------- Panel IA ----------

// Genera la imagen de un preset en servidor. Si todos los proveedores
// remotos fallan devuelve un fondo local, pero marcado source:'local'
// con el aviso y los errores, para que el panel nunca lo disfrace de IA.
export async function generatePanelImage({ preset, topic, category, format, seed, customPrompt }) {
  const selectedPreset = resolvePreset(preset)
  const fmt = resolveFormat(format)
  const safeSeed = Number.isFinite(Number(seed)) ? Math.abs(Math.trunc(Number(seed))) % 1000000 : Math.floor(Math.random() * 900000) + 100000
  const prompt = String(customPrompt || '').trim()
    || buildPresetPrompt({ preset: selectedPreset.id, topic, category, format: fmt.id })

  try {
    const result = await generateRemoteImage(prompt, safeSeed, fmt.width, fmt.height)
    return {
      ...result,
      preset: selectedPreset.id,
      format: fmt.id,
      width: fmt.width,
      height: fmt.height,
      seed: safeSeed,
      prompt,
      warning: result.errors?.length
        ? `Un proveedor falló antes de lograrlo (${result.errors.join(' | ')}).`
        : '',
    }
  } catch (err) {
    return {
      buffer: placeholderBuffer(safeSeed, fmt.width, fmt.height, 'jpeg'),
      contentType: 'image/jpeg',
      provider: 'local',
      source: 'local',
      preset: selectedPreset.id,
      format: fmt.id,
      width: fmt.width,
      height: fmt.height,
      seed: safeSeed,
      prompt,
      warning: 'La IA de imágenes no respondió: esto es un fondo degradado local, no una ilustración generada. Reintenta en un minuto o configura una clave (POLLINATIONS_TOKEN u OPENAI_API_KEY) en el servidor.',
      errors: err.providerErrors || [err.message],
    }
  }
}

// ---------- Escritura (pipeline de Reels) ----------

function seedFor(projectId, sceneNumber) {
  let hash = 0
  const base = `${projectId}-${sceneNumber}`
  for (let i = 0; i < base.length; i += 1) hash = (hash * 31 + base.charCodeAt(i)) % 1000000
  return hash
}

async function writeImage(projectId, sceneNumber, prompt, { forceLocal = false } = {}) {
  const dir = projectImagesDir(projectId)
  fs.mkdirSync(dir, { recursive: true })
  const filePath = path.join(dir, imageFileName(sceneNumber))
  const seed = seedFor(projectId, sceneNumber)

  if (forceLocal) {
    buildPlaceholder(filePath, seed)
    return { filePath, source: 'local' }
  }

  try {
    const { buffer, provider } = await generateRemoteImage(prompt, seed)
    fs.writeFileSync(filePath, buffer)
    return { filePath, source: 'remote', provider }
  } catch (err) {
    console.warn(`[imageGenerator] Fondo remoto no disponible (${err.message}); genero fondo local.`)
    buildPlaceholder(filePath, seed)
    return { filePath, source: 'local' }
  }
}

export async function generateImagesForScenes({ projectId, scenes, onProgress }) {
  const images = []
  for (let i = 0; i < scenes.length; i += 1) {
    const scene = scenes[i]
    const { filePath, source, provider } = await writeImage(projectId, scene.sceneNumber, scene.imagePrompt)
    images.push({
      sceneNumber: scene.sceneNumber,
      file: filePath,
      url: imageUrlFor(projectId, scene.sceneNumber),
      source,
      provider: provider || 'local',
    })
    if (typeof onProgress === 'function') onProgress(i + 1, scenes.length, scene.sceneNumber)
  }
  return images
}

export async function regenerateSingleImage({ projectId, sceneNumber, customPrompt }) {
  if (!customPrompt || !String(customPrompt).trim()) {
    throw new Error('Falta el prompt para regenerar la escena')
  }
  const { filePath, source, provider } = await writeImage(projectId, sceneNumber, String(customPrompt).trim())
  return { sceneNumber, file: filePath, url: imageUrlFor(projectId, sceneNumber), source, provider: provider || 'local' }
}
