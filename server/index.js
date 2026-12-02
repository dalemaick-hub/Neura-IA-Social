import path from 'node:path'
import fs from 'node:fs'
import express from 'express'
import { PORT, OUTPUT_DIR, DIST_DIR, CORS_ORIGIN, ON_RENDER, CLOUD_LLM_PROVIDERS, storage, llm, ensureBaseDirs } from './config.js'
import { getAutopilotState } from './services/autopilot.js'
import { reelsRouter } from './routes/reels.js'

ensureBaseDirs()

const app = express()
app.use(express.json({ limit: '2mb' }))

// CORS: permite que el frontend desplegado (Vercel) llame a esta API (Render).
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', CORS_ORIGIN)
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  return next()
})

// Archivos multimedia generados (imágenes y MP4) con acceso público.
app.use('/output', express.static(OUTPUT_DIR, { maxAge: '1h' }))

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'neura-social-reels', autopilot: getAutopilotState() })
})

app.use('/api', reelsRouter)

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
