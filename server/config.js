import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

export const ROOT_DIR = path.resolve(currentDir, '..')

dotenv.config({ path: path.join(ROOT_DIR, '.env') })

// Render inyecta el puerto de forma dinámica; en local .env define PORT=3001.
export const PORT = Number(process.env.PORT || 10000)

// Render define RENDER=true automáticamente en su entorno.
export const ON_RENDER = process.env.RENDER === 'true'

// Rutas configurables por entorno (en Render apuntan a /tmp, que es efímero).
export const OUTPUT_DIR = process.env.OUTPUT_DIR
  ? path.resolve(process.env.OUTPUT_DIR)
  : path.join(ROOT_DIR, 'public', 'output')
export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT_DIR, 'data')
export const MUSIC_DIR = path.join(ROOT_DIR, 'assets', 'music')
export const POSTS_DB = path.join(DATA_DIR, 'posts.json')
export const DIST_DIR = path.join(ROOT_DIR, 'dist')

export const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '')

// Secreto compartido de la API. Si está definido, todas las rutas /api
// (salvo /api/health) exigen el header Authorization: Bearer <API_SECRET>.
// Si no está definido se trabaja en modo local sin autenticación (con aviso).
export const API_SECRET = process.env.API_SECRET || ''

// Orígenes permitidos por CORS, separados por comas (ej. el dominio de Vercel).
// Por defecto solo orígenes locales. '*' permite cualquiera (no recomendado
// en producción: cualquiera podría llamar a la API desde su navegador).
export const CORS_ORIGINS = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map(o => o.trim().replace(/\/$/, ''))
  .filter(Boolean)

export function isCorsOriginAllowed(origin) {
  if (!origin) return true // curl / mismo origen / apps sin Origin
  if (CORS_ORIGINS.includes('*')) return true
  if (CORS_ORIGINS.includes(origin.replace(/\/$/, ''))) return true
  if (CORS_ORIGINS.length === 0) {
    return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
  }
  return false
}

// Clave para el proxy /api/openrouter (panel IA del frontend).
// Si el LLM principal ya es OpenRouter, reutiliza LLM_API_KEY.
export const OPENROUTER_API_KEY =
  process.env.OPENROUTER_API_KEY ||
  ((process.env.LLM_PROVIDER || '').toLowerCase() === 'openrouter' ? process.env.LLM_API_KEY || '' : '')

const isLocalUrl = url => /localhost|127\.0\.0\.1/i.test(url || '')

// Proveedores en la nube compatibles con la API OpenAI (/chat/completions).
export const CLOUD_LLM_PROVIDERS = ['groq', 'openrouter', 'openai']

const LLM_DEFAULTS = {
  groq: { baseUrl: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b' },
  openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'meta-llama/llama-3.3-70b-instruct:free' },
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
}

const ollamaBaseUrl = (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/$/, '')
let llmProvider = (process.env.LLM_PROVIDER || (ON_RENDER ? 'groq' : 'ollama')).toLowerCase()

// En Render no existe Ollama local: forzamos un proveedor en la nube.
if (ON_RENDER && (isLocalUrl(ollamaBaseUrl) || !CLOUD_LLM_PROVIDERS.includes(llmProvider))) {
  if (llmProvider !== 'groq') {
    console.warn(`[NEURA-SOCIAL] "${llmProvider}" no está disponible en Render → usando Groq.`)
  }
  llmProvider = 'groq'
}

const llmDefaults = LLM_DEFAULTS[llmProvider] || {}

const providerKeys = {
  groq: process.env.GROQ_API_KEY || (llmProvider === 'groq' ? process.env.LLM_API_KEY || '' : ''),
  openrouter: OPENROUTER_API_KEY,
  openai: process.env.OPENAI_API_KEY || (llmProvider === 'openai' ? process.env.LLM_API_KEY || '' : ''),
}

export const llm = {
  provider: llmProvider,
  ollamaBaseUrl,
  ollamaModel: process.env.OLLAMA_MODEL || 'llama3.1',
  apiKey: process.env.LLM_API_KEY || providerKeys[llmProvider] || '',
  model: process.env.LLM_MODEL || llmDefaults.model || '',
  baseUrl: (process.env.LLM_BASE_URL || llmDefaults.baseUrl || '').replace(/\/$/, ''),
  // Claves por proveedor para la cadena de respaldo del panel. Solo servidor.
  keys: providerKeys,
  models: {
    groq: process.env.GROQ_MODEL || (llmProvider === 'groq' ? process.env.LLM_MODEL : '') || LLM_DEFAULTS.groq.model,
    openrouter: process.env.OPENROUTER_MODEL || (llmProvider === 'openrouter' ? process.env.LLM_MODEL : '') || LLM_DEFAULTS.openrouter.model,
    openai: process.env.OPENAI_MODEL || (llmProvider === 'openai' ? process.env.LLM_MODEL : '') || LLM_DEFAULTS.openai.model,
  },
  baseUrls: {
    groq: LLM_DEFAULTS.groq.baseUrl,
    openrouter: LLM_DEFAULTS.openrouter.baseUrl,
    openai: LLM_DEFAULTS.openai.baseUrl,
  },
}

export const imageProvider = (process.env.IMAGE_PROVIDER || 'pollinations').toLowerCase()
export const imageKeys = {
  pollinations: process.env.POLLINATIONS_TOKEN || '',
  openai: process.env.OPENAI_API_KEY || '',
  together: process.env.TOGETHER_API_KEY || '',
  replicate: process.env.REPLICATE_API_TOKEN || '',
  huggingface: process.env.HUGGINGFACE_API_KEY || '',
}
export const openAiImageModel = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1'
export const pollinationsModel = process.env.POLLINATIONS_MODEL || ''

export const storage = {
  provider: (process.env.STORAGE_PROVIDER || 'dry-run').toLowerCase(),
  supabase: {
    url: process.env.SUPABASE_URL || '',
    serviceKey: process.env.SUPABASE_SERVICE_KEY || '',
    bucket: process.env.SUPABASE_BUCKET || 'reels',
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
}

export const instagram = {
  accessToken: process.env.INSTAGRAM_ACCESS_TOKEN || '',
  accountId: process.env.INSTAGRAM_ACCOUNT_ID || '',
  graphVersion: process.env.IG_GRAPH_VERSION || 'v21.0',
}

export function ensureBaseDirs() {
  for (const dir of [OUTPUT_DIR, DATA_DIR, MUSIC_DIR]) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

export function projectDir(projectId) {
  return path.join(OUTPUT_DIR, projectId)
}

export function projectImagesDir(projectId) {
  return path.join(projectDir(projectId), 'images')
}

export function projectReelPath(projectId) {
  return path.join(projectDir(projectId), 'reel_final.mp4')
}
