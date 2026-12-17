import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR, ensureBaseDirs } from '../config.js'
import { listProjects } from '../store.js'
import { proposeTopic } from './topicEngine.js'
import { startGeneration } from '../pipeline.js'

const CONFIG_PATH = path.join(DATA_DIR, 'autopilot.json')

const state = {
  enabled: false,
  intervalMinutes: 30,
  maxPending: 3,
  timer: null,
  lastRunAt: null,
  generatedCount: 0,
  lastError: null,
}

function loadPersisted() {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'))
    if (Number.isFinite(raw.intervalMinutes)) state.intervalMinutes = Math.max(5, raw.intervalMinutes)
    if (Number.isFinite(raw.maxPending)) state.maxPending = Math.max(1, raw.maxPending)
    if (typeof raw.enabled === 'boolean') state.enabled = raw.enabled
    if (typeof raw.generatedCount === 'number') state.generatedCount = raw.generatedCount
  } catch {
    // Sin configuración previa: valores por defecto.
  }
}

function persist() {
  ensureBaseDirs()
  fs.writeFileSync(
    CONFIG_PATH,
    JSON.stringify(
      { enabled: state.enabled, intervalMinutes: state.intervalMinutes, maxPending: state.maxPending, generatedCount: state.generatedCount },
      null,
      2
    ),
    'utf8'
  )
}

export function getAutopilotState() {
  return {
    enabled: state.enabled,
    intervalMinutes: state.intervalMinutes,
    maxPending: state.maxPending,
    lastRunAt: state.lastRunAt,
    generatedCount: state.generatedCount,
    lastError: state.lastError,
  }
}

export function configureAutopilot({ intervalMinutes, maxPending }) {
  if (Number.isFinite(intervalMinutes)) state.intervalMinutes = Math.min(1440, Math.max(5, Number(intervalMinutes)))
  if (Number.isFinite(maxPending)) state.maxPending = Math.min(20, Math.max(1, Number(maxPending)))
  if (state.enabled) restartTimer()
  persist()
  return getAutopilotState()
}

export async function runAutopilotTick() {
  state.lastRunAt = new Date().toISOString()
  const history = listProjects()
  const pending = history.filter(p => ['PENDIENTE_APROBACION', 'GENERANDO', 'ENCOLADO'].includes(p.status))

  if (pending.length >= state.maxPending) {
    state.lastError = null
    persist()
    return { skipped: true, reason: `Ya hay ${pending.length} Reels pendientes de aprobación` }
  }

  try {
    const { topic, style, rationale } = await proposeTopic({ history })
    const project = startGeneration({ topic, style, source: 'autopilot' })
    project.rationale = rationale
    state.generatedCount += 1
    state.lastError = null
    persist()
    return { created: project.id, topic, style, rationale }
  } catch (err) {
    state.lastError = err.message
    persist()
    return { error: err.message }
  }
}

function restartTimer() {
  if (state.timer) clearInterval(state.timer)
  state.timer = setInterval(runAutopilotTick, state.intervalMinutes * 60 * 1000)
}

export function startAutopilot() {
  state.enabled = true
  restartTimer()
  persist()
  runAutopilotTick()
  return getAutopilotState()
}

export function stopAutopilot() {
  state.enabled = false
  if (state.timer) clearInterval(state.timer)
  state.timer = null
  persist()
  return getAutopilotState()
}

loadPersisted()
if (state.enabled) restartTimer()
