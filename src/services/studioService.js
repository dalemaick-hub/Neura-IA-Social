import { API_BASE, authHeaders } from './apiAuth'

// Cliente del panel IA contra el backend: la imagen y el texto se generan
// en servidor (claves solo allí), con timeout amplio porque una imagen IA
// tarda mucho más que los 5s que antes se esperaban en el navegador.

export const STUDIO_PRESETS = [
  {
    id: 'dalemaick-luna',
    label: 'Dalemaick y Luna',
    description: 'Cómic al atardecer: joven con hoodie negro y su hurona, frase manuscrita y firma.',
    textStyle: 'sunset-handwritten',
  },
  {
    id: 'calavera-acuarela',
    label: 'Calavera acuarela',
    description: 'Chibi de acuarela sobre papel blanco, personaje tierno abajo y frase arriba.',
    textStyle: 'watercolor-handwritten',
  },
  {
    id: 'luna-nocturna',
    label: 'Luna nocturna',
    description: 'Viñeta nocturna lo-fi de Luna, el estilo actual de la marca.',
    textStyle: 'night-quote',
  },
]

export const STUDIO_FORMATS = [
  { id: '1:1', label: 'Post cuadrado 1:1', width: 1080, height: 1080 },
  { id: '4:5', label: 'Post vertical 4:5', width: 1080, height: 1350 },
  { id: '9:16', label: 'Reel / historia 9:16', width: 1080, height: 1920 },
]

async function postJson(path, body, { signal, timeoutMs }) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const onAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', onAbort, { once: true })
  }
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) {
      throw new Error(data?.error || `El servidor respondió ${response.status}`)
    }
    return data
  } catch (err) {
    if (err?.name === 'AbortError' && !signal?.aborted) {
      throw new Error(`El servidor tardó más de ${Math.round(timeoutMs / 1000)}s. Reintenta: la primera generación tras dormir Render suele ser la lenta.`, { cause: err })
    }
    throw err
  } finally {
    clearTimeout(timer)
    if (signal) signal.removeEventListener('abort', onAbort)
  }
}

export async function generateStudioImage({ preset, topic, category, format, seed, signal }) {
  return postJson('/images/generate', { preset, topic, category, format, seed }, {
    signal,
    timeoutMs: 150000,
  })
}

export async function generateStudioText({ prompt, model, provider, signal }) {
  return postJson('/text/generate', { prompt, model, provider }, {
    signal,
    timeoutMs: 130000,
  })
}

export function loadImageElement(src, timeoutMs = 30000) {
  if (!src) return Promise.resolve(null)
  return new Promise((resolve, reject) => {
    const img = new Image()
    const timer = setTimeout(() => reject(new Error('La imagen generada no cargó en el navegador')), timeoutMs)
    img.onload = () => {
      clearTimeout(timer)
      resolve(img)
    }
    img.onerror = () => {
      clearTimeout(timer)
      reject(new Error('La imagen generada no se pudo leer'))
    }
    img.src = src
  })
}
