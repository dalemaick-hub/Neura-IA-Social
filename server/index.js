import path from 'node:path'
import fs from 'node:fs'
import express from 'express'
import { timingSafeEqual } from 'node:crypto'
import { PORT, OUTPUT_DIR, DIST_DIR, API_SECRET, isCorsOriginAllowed, ON_RENDER, CLOUD_LLM_PROVIDERS, storage, llm, ensureBaseDirs } from './config.js'
import { getAutopilotState } from './services/autopilot.js'
import { getOllamaStatus, refreshOllamaModels } from './services/scriptGenerator.js'
import { reelsRouter } from './routes/reels.js'
import { studioRouter } from './routes/studio.js'

ensureBaseDirs()

const app = express()
app.use(express.json({ limit: '2mb' }))

// CORS: solo orígenes permitidos (locales por defecto; en producción,
// el dominio de Vercel vía CORS_ORIGIN). Se refleja el Origin si está permitido.
app.use((req, res, next) => {
  const origin = req.headers.origin
  if (origin && isCorsOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  return next()
})

// Autenticación: si API_SECRET está definida, toda la API (salvo health)
// exige Authorization: Bearer <API_SECRET>. Sin API_SECRET: modo local.
function requireApiSecret(req, res, next) {
  if (!API_SECRET) return next()
  if (req.url === '/health' || req.url.startsWith('/health?')) return next()
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  const expected = Buffer.from(API_SECRET)
  const provided = Buffer.from(token)
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return res.status(401).json({ error: 'No autorizado: falta o no coincide el secreto de la API' })
  }
  return next()
}
app.use('/api', requireApiSecret)

// Archivos multimedia generados (imágenes y MP4) con acceso público.
app.use('/output', express.static(OUTPUT_DIR, { maxAge: '1h' }))

app.get('/api/health', async (_req, res) => {
  // En local, refresca qué modelos tiene su Ollama y cuál se usaría.
  if (!ON_RENDER) {
    try { await refreshOllamaModels() } catch { /* el estado lleva el error */ }
  }
  res.json({
    ok: true,
    service: 'neura-social-reels',
    autopilot: getAutopilotState(),
    llm: {
      provider: llm.provider,
      preferLocalOllama: llm.preferLocalOllama,
      ollama: ON_RENDER ? null : getOllamaStatus(),
    },
  })
})

app.use('/api', reelsRouter)
app.use('/api', studioRouter)

// En producción, sirve el build de Vite y enruta el SPA.
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR))
  app.get(/^(?!\/(api|output)).*/, (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'))
  })
}

// Render asigna el puerto de forma dinámica y espera el enlace en 0.0.0.0.
const HOST = '0.0.0.0'

app.listen(PORT, HOST, () => {
  console.log(`[NEURA-SOCIAL] Motor de Reels escuchando en http://${HOST}:${PORT}`)
  if (!API_SECRET) {
    console.warn('[NEURA-SOCIAL] AVISO: API_SECRET no definida → API SIN autenticación (solo para local). Defínela antes de desplegar con el token de Instagram.')
  }
  if (ON_RENDER) {
    console.log(`[NEURA-SOCIAL] Entorno Render detectado · LLM=${llm.provider} · Storage=${storage.provider}`)
    if (!CLOUD_LLM_PROVIDERS.includes(llm.provider)) {
      console.warn('[NEURA-SOCIAL] AVISO: en Render usa un LLM en la nube (LLM_PROVIDER=groq).')
    }
    if (storage.provider === 'dry-run') {
      console.warn('[NEURA-SOCIAL] AVISO: STORAGE_PROVIDER=dry-run. En Render el disco es efímero: usa supabase o cloudinary para guardar los MP4.')
    }
  }
})
