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
  // Vacío = autodetectar el mejor modelo de texto instalado en su Ollama
  // (GET /api/tags). Si se fija OLLAMA_MODEL se respeta si está instalado.
  ollamaModel: process.env.OLLAMA_MODEL || '',
  ollamaModelExplicit: Boolean(process.env.OLLAMA_MODEL),
  // En local, su Ollama manda para el texto (guion, temas, captions) y la
  // nube solo entra si Ollama no responde. En Render no hay Ollama: Groq.
  // LLM_PREFER_LOCAL_OLLAMA=false devuelve la prioridad a la nube en local.
  preferLocalOllama: !ON_RENDER &&
    !['false', '0', 'no'].includes((process.env.LLM_PREFER_LOCAL_OLLAMA || 'true').toLowerCase()),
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

// ---------- Voz en off (TTS) ----------
// Por defecto Edge TTS (Microsoft Read Aloud): gratis, sin clave, funciona
// en Node local (Windows) y en Render. Es un servicio online no oficial:
// si falla, el Reel se renderiza igual sin voz (ver voiceover.js).
// TTS_PROVIDER: edge (defecto) | openai | elevenlabs | off
//   openai/elevenlabs solo se usan si se piden explícitamente Y hay clave;
//   si fallan, se cae a Edge. Nunca se gasta en TTS sin pedirlo.
function clampNumber(value, fallback, min, max) {
  const n = Number(value)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

export const tts = {
  provider: (process.env.TTS_PROVIDER || 'edge').toLowerCase(),
  // Voz española por defecto (masculina). Otras: es-ES-ElviraNeural,
  // es-MX-JorgeNeural, es-CO-GonzaloNeural, es-CO-SalomeNeural.
  voice: process.env.TTS_VOICE || 'es-ES-AlvaroNeural',
  rate: process.env.TTS_RATE || 'default',
  openai: {
    apiKey: process.env.OPENAI_API_KEY || '',
    model: process.env.TTS_OPENAI_MODEL || 'gpt-4o-mini-tts',
    voice: process.env.TTS_OPENAI_VOICE || 'alloy',
  },
  elevenlabs: {
    apiKey: process.env.ELEVENLABS_API_KEY || '',
    voiceId: process.env.ELEVENLABS_VOICE_ID || '',
    model: process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2',
  },
  // Volumen de la música bajo la voz (0-1). Sin voz se usa algo más alto.
  musicVolume: clampNumber(process.env.MUSIC_VOLUME, 0.1, 0, 0.5),
}

// ---------- Autopiloto ----------
// Modo diario por defecto: 1 Reel al día a hora fija, listo para aprobar.
// El modo por intervalo anterior sigue disponible (AUTOPILOT_MODE=interval).
export const autopilotDefaults = {
  mode: (process.env.AUTOPILOT_MODE || 'daily').toLowerCase() === 'interval' ? 'interval' : 'daily',
  dailyTime: process.env.AUTOPILOT_DAILY_TIME || '07:00',
  timeZone: process.env.AUTOPILOT_TIMEZONE || 'Europe/Madrid',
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

export function projectAudioDir(projectId) {
  return path.join(projectDir(projectId), 'audio')
}

export function projectReelPath(projectId) {
  return path.join(projectDir(projectId), 'reel_final.mp4')
}
