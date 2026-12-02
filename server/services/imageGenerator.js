import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { imageProvider, imageKeys, PUBLIC_BASE_URL, projectImagesDir } from '../config.js'

const require = createRequire(import.meta.url)
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path

const WIDTH = 1080
const HEIGHT = 1920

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

async function fetchBuffer(url, options = {}, timeoutMs = 90000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { ...options, signal: controller.signal })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return Buffer.from(await response.arrayBuffer())
  } finally {
    clearTimeout(timer)
  }
}

// ---------- Proveedores remotos ----------

async function withPollinations(prompt, seed) {
  const tokenParam = imageKeys.pollinations ? `&token=${encodeURIComponent(imageKeys.pollinations)}` : ''
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${WIDTH}&height=${HEIGHT}&nologo=true&seed=${seed}${tokenParam}`
  return fetchBuffer(url)
}

async function withTogether(prompt) {
  const data = await fetch('https://api.together.xyz/v1/images/generations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${imageKeys.together}` },
    body: JSON.stringify({
      model: 'black-forest-labs/FLUX.1-schnell-Free',
      prompt,
      width: WIDTH,
      height: HEIGHT,
      steps: 4,
      n: 1,
      response_format: 'b64_json',
    }),
  }).then(r => r.json())
  const b64 = data?.data?.[0]?.b64_json
  if (!b64) throw new Error('Together no devolvió imagen')
  return Buffer.from(b64, 'base64')
}

async function withHuggingFace(prompt) {
  return fetchBuffer('https://api-inference.huggingface.co/models/black-forest-labs/FLUX.1-schnell', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${imageKeys.huggingface}` },
    body: JSON.stringify({ inputs: prompt, parameters: { width: WIDTH, height: HEIGHT } }),
  })
}

async function withReplicate(prompt, seed) {
  const data = await fetch('https://api.replicate.com/v1/models/black-forest-labs/flux-schnell/predictions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${imageKeys.replicate}`,
      Prefer: 'wait',
    },
    body: JSON.stringify({ input: { prompt, aspect_ratio: '9:16', output_format: 'png', seed } }),
  }).then(r => r.json())
  const output = Array.isArray(data?.output) ? data.output[0] : data?.output
  if (!output) throw new Error('Replicate no devolvió imagen')
  return fetchBuffer(output)
}

async function generateImageBuffer(prompt, seed) {
  if (imageProvider === 'together' && imageKeys.together) return withTogether(prompt)
  if (imageProvider === 'huggingface' && imageKeys.huggingface) return withHuggingFace(prompt)
  if (imageProvider === 'replicate' && imageKeys.replicate) return withReplicate(prompt, seed)
  if (imageProvider !== 'pollinations' && imageKeys[imageProvider]) {
    console.warn(`[imageGenerator] Proveedor "${imageProvider}" desconocido; uso Pollinations.`)
  }
  return withPollinations(prompt, seed)
}

// ---------- Respaldo local (sin red) ----------

function buildPlaceholder(filePath, seed) {
  const [top, bottom] = PALETTES[seed % PALETTES.length]
  const expr = (channel) => `${top[channel]}+(${bottom[channel]}-${top[channel]})*(Y/H)`
  const vf = [
    'format=rgb24',
    `geq=r='${expr(0)}':g='${expr(1)}':b='${expr(2)}'`,
    'noise=alls=7:allf=t+u',
    'vignette=PI/4',
  ].join(',')
  execFileSync(
    ffmpegPath,
    ['-y', '-f', 'lavfi', '-i', `color=c=black:s=${WIDTH}x${HEIGHT}`, '-frames:v', '1', '-vf', vf, filePath],
    { stdio: 'ignore' }
  )
}

// ---------- Escritura ----------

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
    const buffer = await generateImageBuffer(prompt, seed)
    fs.writeFileSync(filePath, buffer)
    return { filePath, source: 'remote' }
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
    const { filePath, source } = await writeImage(projectId, scene.sceneNumber, scene.imagePrompt)
    images.push({
      sceneNumber: scene.sceneNumber,
      file: filePath,
      url: imageUrlFor(projectId, scene.sceneNumber),
      source,
    })
    if (typeof onProgress === 'function') onProgress(i + 1, scenes.length, scene.sceneNumber)
  }
  return images
}

export async function regenerateSingleImage({ projectId, sceneNumber, customPrompt }) {
  if (!customPrompt || !String(customPrompt).trim()) {
    throw new Error('Falta el prompt para regenerar la escena')
  }
  const { filePath, source } = await writeImage(projectId, sceneNumber, String(customPrompt).trim())
  return { sceneNumber, file: filePath, url: imageUrlFor(projectId, sceneNumber), source }
}
