import express from 'express'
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
  deleteProject(req.params.id)
  res.json({ ok: true })
})

// ---------- Autopiloto IA autoalimentado ----------

reelsRouter.get('/autopilot', (_req, res) => {
  res.json(getAutopilotState())
})

reelsRouter.post('/autopilot/start', (req, res) => {
  configureAutopilot(req.body || {})
  res.json(startAutopilot())
})

reelsRouter.post('/autopilot/stop', (_req, res) => {
  res.json(stopAutopilot())
})

reelsRouter.post('/autopilot/run-now', async (_req, res) => {
  res.json(await runAutopilotTick())
})
