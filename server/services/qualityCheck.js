import fs from 'node:fs'
import { createRequire } from 'node:module'
import { execFile } from 'node:child_process'
import { parseFfmpegDuration } from './voiceover.js'

const require = createRequire(import.meta.url)
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path

// Control de calidad básico tras el render, solo con ffmpeg (el paquete
// @ffmpeg-installer no trae ffprobe). Un QC con avisos NO pierde el Reel:
// queda pendiente de aprobación con los avisos visibles. Solo se marca
// error grave si el archivo no existe, está vacío o no tiene vídeo.

export function parseFfmpegInfo(stderr) {
  const text = String(stderr || '')
  const videoLine = text.split('\n').find(line => /Stream #.*Video:/.test(line)) || ''
  const audioLine = text.split('\n').find(line => /Stream #.*Audio:/.test(line)) || ''
  const sizeMatch = videoLine.match(/(\d{3,5})x(\d{3,5})/)
  return {
    durationSeconds: parseFfmpegDuration(text),
    width: sizeMatch ? Number(sizeMatch[1]) : null,
    height: sizeMatch ? Number(sizeMatch[2]) : null,
    hasVideo: Boolean(videoLine),
    hasAudio: Boolean(audioLine),
  }
}

export function parseVolumeDetect(stderr) {
  const text = String(stderr || '')
  const mean = text.match(/mean_volume:\s*(-?[\d.]+|-inf)\s*dB/)
  const max = text.match(/max_volume:\s*(-?[\d.]+|-inf)\s*dB/)
  const toNumber = value => {
    if (!value) return null
    if (value === '-inf') return -Infinity
    const n = Number(value)
    return Number.isFinite(n) ? n : null
  }
  return {
    meanVolumeDb: toNumber(mean?.[1]),
    maxVolumeDb: toNumber(max?.[1]),
  }
}

function runFfmpeg(args) {
  return new Promise(resolve => {
    execFile(ffmpegPath, args, { timeout: 120000, maxBuffer: 8 * 1024 * 1024 }, (_err, _stdout, stderr) => {
      resolve(stderr || '')
    })
  })
}

const round2 = value => (value == null || !Number.isFinite(value) ? value : Math.round(value * 100) / 100)

export async function checkReelQuality({
  filePath,
  expectedDurationSeconds,
  scenes = [],
  images = [],
  voiceStatus = null,
  expectedWidth = 1080,
  expectedHeight = 1920,
}) {
  const warnings = []
  const errors = []
  const checks = {}

  const exists = Boolean(filePath) && fs.existsSync(filePath)
  const fileSizeBytes = exists ? fs.statSync(filePath).size : 0
  checks.fileExists = exists && fileSizeBytes > 0
  if (!exists) errors.push('El archivo del Reel no existe tras el render.')
  else if (fileSizeBytes === 0) errors.push('El archivo del Reel está vacío (0 bytes).')

  let info = { durationSeconds: null, width: null, height: null, hasVideo: false, hasAudio: false }
  let volume = { meanVolumeDb: null, maxVolumeDb: null }

  if (checks.fileExists) {
    info = parseFfmpegInfo(await runFfmpeg(['-hide_banner', '-i', filePath]))
    volume = parseVolumeDetect(
      await runFfmpeg(['-hide_banner', '-i', filePath, '-map', '0:a?', '-af', 'volumedetect', '-f', 'null', '-'])
    )
  }

  checks.hasVideo = info.hasVideo
  if (checks.fileExists && !info.hasVideo) errors.push('El MP4 no tiene pista de vídeo.')

  checks.resolution = info.width === expectedWidth && info.height === expectedHeight
  if (checks.fileExists && info.hasVideo && !checks.resolution) {
    warnings.push(`Resolución ${info.width || '?'}x${info.height || '?'} en vez de ${expectedWidth}x${expectedHeight}.`)
  }

  checks.hasAudio = info.hasAudio
  if (checks.fileExists && !info.hasAudio) warnings.push('El MP4 no tiene pista de audio.')

  const expected = Number(expectedDurationSeconds)
  checks.duration = Boolean(
    info.durationSeconds && Number.isFinite(expected) && expected > 0 &&
    Math.abs(info.durationSeconds - expected) <= Math.max(1.5, expected * 0.15)
  )
  if (checks.fileExists && !checks.duration) {
    warnings.push(
      `Duración del MP4 (${info.durationSeconds ?? '?'}s) distinta de la esperada (${round2(expected)}s).`
    )
  }

  // Silencio: si se esperaba voz, un volumen medio casi nulo es sospechoso.
  const voiceExpected = voiceStatus === 'ok' || voiceStatus === 'partial'
  checks.audible = !voiceExpected ||
    (volume.meanVolumeDb != null && volume.meanVolumeDb > -45)
  if (voiceExpected && checks.fileExists && !checks.audible) {
    warnings.push(
      `La pista de audio parece silenciosa (volumen medio ${volume.meanVolumeDb ?? '?'} dB) pese a tener voz.`
    )
  }
  if (voiceStatus === 'failed') {
    warnings.push('Reel sin voz en off (falló el TTS): revísalo antes de publicar.')
  }

  const emptySubtitles = scenes
    .filter(scene => !String(scene.subtitleText || '').trim())
    .map(scene => scene.sceneNumber)
  checks.subtitles = emptySubtitles.length === 0
  if (emptySubtitles.length > 0) {
    warnings.push(`Escenas sin subtítulo: ${emptySubtitles.join(', ')}.`)
  }

  const localImages = images
    .filter(image => image.source === 'local')
    .map(image => image.sceneNumber)
  checks.imagesRemote = localImages.length === 0
  if (localImages.length > 0) {
    warnings.push(
      `Imágenes de respaldo local (no IA) en las escenas: ${localImages.join(', ')}. Regenera esas escenas si quieres ilustración real.`
    )
  }

  return {
    ok: errors.length === 0,
    checkedAt: new Date().toISOString(),
    fileSizeBytes,
    durationSeconds: info.durationSeconds,
    expectedDurationSeconds: Number.isFinite(expected) ? round2(expected) : null,
    width: info.width,
    height: info.height,
    hasAudio: info.hasAudio,
    meanVolumeDb: volume.meanVolumeDb === -Infinity ? null : round2(volume.meanVolumeDb),
    maxVolumeDb: volume.maxVolumeDb === -Infinity ? null : round2(volume.maxVolumeDb),
    silentAudio: volume.meanVolumeDb === -Infinity,
    checks,
    warnings,
    errors,
  }
}
