import fs from 'node:fs'
import path from 'node:path'
import express from 'express'
import { OUTPUT_DIR, OPENROUTER_API_KEY, projectDir } from '../config.js'
import { listProjects, getProject, updateProject, deleteProject } from '../store.js'
import { subscribeProgress } from '../progress.js'
import { startGeneration, startRegeneration, approveReel } from '../pipeline.js'
import { getAutopilotState, configureAutopilot, startAutopilot, stopAutopilot, runAutopilotTick } from '../services/autopilot.js'

export const reelsRouter = express.Router()

// ---------- Listado e historial ----------

reelsRouter.get('/reels', (_req, res) => {
  res.json(listProjects())
})

reelsRouter.get('/reels/:id', (req, res) => {
  const project = getProject(req.params.id)
  if (!project) return res.status(404).json({ error: 'Proyecto no encontrado' })
  res.json(project)
})

// ---------- Progreso en vivo (SSE) ----------

reelsRouter.get('/reels/:id/stream', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  })
  res.flushHeaders?.()

  const unsubscribe = subscribeProgress(req.params.id, payload => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`)
  })

  const keepAlive = setInterval(() => res.write(': ping\n\n'), 15000)
  req.on('close', () => {
    clearInterval(keepAlive)
    unsubscribe()
  })
})

// ---------- Generación ----------

reelsRouter.post('/reels/generate', (req, res) => {
  const { topic, style } = req.body || {}
  if (!topic || !String(topic).trim()) {
    return res.status(400).json({ error: 'Debes indicar una idea o tema para el Reel' })
  }
  const project = startGeneration({ topic: String(topic).trim(), style })
  res.status(202).json(project)
})

reelsRouter.post('/reels/:id/regenerate-image', (req, res) => {
  const { sceneNumber, customPrompt } = req.body || {}
  if (!sceneNumber) return res.status(400).json({ error: 'Falta el número de escena' })
  try {
    const project = startRegeneration({ id: req.params.id, sceneNumber, customPrompt })
    res.status(202).json(project)
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

// ---------- Edición del copy ----------

reelsRouter.patch('/reels/:id', (req, res) => {
  const { instagramCaption } = req.body || {}
  const patch = {}
  if (typeof instagramCaption === 'string') patch.instagramCaption = instagramCaption.slice(0, 2200)
  const project = updateProject(req.params.id, patch)
  if (!project) return res.status(404).json({ error: 'Proyecto no encontrado' })
  res.json(project)
})

// ---------- Aprobación y publicación ----------

reelsRouter.post('/reels/:id/approve-and-publish', async (req, res) => {
  try {
    const project = await approveReel(req.params.id)
    res.json(project)
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

reelsRouter.delete('/reels/:id', (req, res) => {
  const existed = deleteProject(req.params.id)
  if (!existed) return res.status(404).json({ error: 'Proyecto no encontrado' })
  // Borra también los archivos del proyecto (imágenes y MP4), con
  // protección contra path traversal: la ruta debe quedar dentro de OUTPUT_DIR.
  const dir = path.resolve(projectDir(req.params.id))
  if (dir.startsWith(path.resolve(OUTPUT_DIR) + path.sep)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
  res.json({ ok: true })
})

// ---------- Proxy OpenRouter (panel IA del frontend) ----------
// La clave vive solo en el servidor (OPENROUTER_API_KEY, o LLM_API_KEY si
// LLM_PROVIDER=openrouter). Protegido por API_SECRET como el resto de /api.
reelsRouter.post('/openrouter', async (req, res) => {
  if (!OPENROUTER_API_KEY) {
    return res.status(503).json({
      error: 'OpenRouter no configurado en el servidor: define OPENROUTER_API_KEY',
    })
  }
  const { model, messages } = req.body || {}
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'Faltan los mensajes (messages) para OpenRouter' })
  }
  const totalChars = messages.reduce((sum, m) => sum + String(m?.content || '').length, 0)
  if (totalChars > 20000) {
    return res.status(400).json({ error: 'El prompt es demasiado largo (máx. 20000 caracteres)' })
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 120000)
  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      },
      body: JSON.stringify({
        model: String(model || 'openrouter/free').slice(0, 120),
        messages: messages.map(m => ({
          role: m?.role === 'system' ? 'system' : 'user',
          content: String(m?.content || ''),
        })),
        max_tokens: 2000,
      }),
      signal: controller.signal,
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) {
      return res.status(502).json({
        error: data?.error?.message || `OpenRouter respondió ${response.status}`,
      })
    }
    return res.json(data)
  } catch (err) {
    return res.status(502).json({ error: `No se pudo contactar OpenRouter: ${err.message}` })
  } finally {
    clearTimeout(timer)
  }
})

// ---------- Autopiloto IA autoalimentado ----------

reelsRouter.get('/autopilot', (_req, res) => {
  res.json(getAutopilotState())
})

reelsRouter.post('/autopilot/start', (req, res) => {
  try {
    configureAutopilot(req.body || {})
    res.json(startAutopilot())
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

// Configurar sin activar/desactivar (modo, hora, zona, intervalo).
reelsRouter.post('/autopilot/configure', (req, res) => {
  try {
    res.json(configureAutopilot(req.body || {}))
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

reelsRouter.post('/autopilot/stop', (_req, res) => {
  res.json(stopAutopilot())
})

reelsRouter.post('/autopilot/run-now', async (_req, res) => {
  res.json(await runAutopilotTick())
})
