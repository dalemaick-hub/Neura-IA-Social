import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR, autopilotDefaults, ensureBaseDirs } from '../config.js'
import { listProjects, updateProject } from '../store.js'
import { proposeTopic } from './topicEngine.js'
import { startGeneration } from '../pipeline.js'

const CONFIG_PATH = path.join(DATA_DIR, 'autopilot.json')
const RETRY_DELAY_MS = 30 * 60 * 1000
const MAX_TIMEOUT_MS = 2 ** 31 - 1

// Autopiloto con dos modos:
//  - daily (defecto): 1 Reel al día a hora fija en una zona horaria
//    (07:00 Europe/Madrid: amanece listo para aprobar). Persiste la fecha
//    de la última corrida diaria para no duplicar al reiniciar; si el
//    servidor estuvo apagado a la hora fijada, hace una corrida de
//    catch-up al volver y luego sigue al día siguiente.
//  - interval: el modo anterior (cada X minutos), se mantiene por
//    compatibilidad con la API y la UI existentes.
// Un solo timer a la vez: programar siempre cancela el anterior.

const state = {
  enabled: false,
  mode: autopilotDefaults.mode,
  dailyTime: autopilotDefaults.dailyTime,
  timeZone: autopilotDefaults.timeZone,
  intervalMinutes: 30,
  maxPending: 3,
  timer: null,
  nextRunAt: null,
  lastRunAt: null,
  lastDailyRunDate: null,
  generatedCount: 0,
  lastError: null,
}

// ---------- Utilidades de fecha/zona horaria (puras, testeables) ----------

export function parseDailyTime(value) {
  const match = String(value || '').trim().match(/^([01]\d|2[0-3]):([0-5]\d)$/)
  if (!match) return null
  return { hour: Number(match[1]), minute: Number(match[2]), label: `${match[1]}:${match[2]}` }
}

export function isValidTimeZone(timeZone) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date())
    return true
  } catch {
    return false
  }
}

function zonedParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const get = type => Number(parts.find(part => part.type === type)?.value)
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour') % 24,
    minute: get('minute'),
    second: get('second'),
  }
}

export function dateKeyInTimeZone(date, timeZone) {
  const { year, month, day } = zonedParts(date, timeZone)
  const pad = n => String(n).padStart(2, '0')
  return `${year}-${pad(month)}-${pad(day)}`
}

// Instante UTC en el que en `timeZone` son las hour:minute del día dado
// (year/month/day en esa zona). Iterativo para acertar con el DST.
export function zonedTimeToUtc({ year, month, day, hour, minute }, timeZone) {
  let utc = Date.UTC(year, month - 1, day, hour, minute, 0)
  for (let i = 0; i < 3; i += 1) {
    const parts = zonedParts(new Date(utc), timeZone)
    const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
    const wanted = Date.UTC(year, month - 1, day, hour, minute, 0)
    const diff = wanted - asUtc
    if (diff === 0) break
    utc += diff
  }
  return new Date(utc)
}

function addDaysToKey(dateKey, days) {
  const [year, month, day] = dateKey.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + days))
  const pad = n => String(n).padStart(2, '0')
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

function runInstantForKey(dateKey, dailyTime, timeZone) {
  const [year, month, day] = dateKey.split('-').map(Number)
  const { hour, minute } = parseDailyTime(dailyTime)
  return zonedTimeToUtc({ year, month, day, hour, minute }, timeZone)
}

// Próxima corrida diaria. Si hoy aún no corrió y la hora ya pasó, toca
// catch-up inmediato; si hoy ya corrió, mañana a la hora fijada.
export function nextDailyRun({ now = new Date(), dailyTime, timeZone, lastDailyRunDate = null }) {
  const todayKey = dateKeyInTimeZone(now, timeZone)
  if (lastDailyRunDate === todayKey) {
    const tomorrowKey = addDaysToKey(todayKey, 1)
    return { runAt: runInstantForKey(tomorrowKey, dailyTime, timeZone), dateKey: tomorrowKey, catchUp: false }
  }
  const todayRun = runInstantForKey(todayKey, dailyTime, timeZone)
  if (now.getTime() >= todayRun.getTime()) {
    return { runAt: new Date(now.getTime()), dateKey: todayKey, catchUp: true }
  }
  return { runAt: todayRun, dateKey: todayKey, catchUp: false }
}

// ---------- Persistencia ----------

function loadPersisted() {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'))
    if (raw.mode === 'daily' || raw.mode === 'interval') state.mode = raw.mode
    if (parseDailyTime(raw.dailyTime)) state.dailyTime = raw.dailyTime
    if (raw.timeZone && isValidTimeZone(raw.timeZone)) state.timeZone = raw.timeZone
    if (Number.isFinite(raw.intervalMinutes)) state.intervalMinutes = Math.max(5, raw.intervalMinutes)
    if (Number.isFinite(raw.maxPending)) state.maxPending = Math.max(1, raw.maxPending)
    if (typeof raw.enabled === 'boolean') state.enabled = raw.enabled
    if (typeof raw.generatedCount === 'number') state.generatedCount = raw.generatedCount
    if (typeof raw.lastDailyRunDate === 'string') state.lastDailyRunDate = raw.lastDailyRunDate
    if (typeof raw.lastRunAt === 'string') state.lastRunAt = raw.lastRunAt
  } catch {
    // Sin configuración previa: valores por defecto (diario 07:00 Madrid).
  }
}

function persist() {
  ensureBaseDirs()
  fs.writeFileSync(
    CONFIG_PATH,
    JSON.stringify(
      {
        enabled: state.enabled,
        mode: state.mode,
        dailyTime: state.dailyTime,
        timeZone: state.timeZone,
        intervalMinutes: state.intervalMinutes,
        maxPending: state.maxPending,
        generatedCount: state.generatedCount,
        lastDailyRunDate: state.lastDailyRunDate,
        lastRunAt: state.lastRunAt,
      },
      null,
      2
    ),
    'utf8'
  )
}

export function getAutopilotState() {
  return {
    enabled: state.enabled,
    mode: state.mode,
    dailyTime: state.dailyTime,
    timeZone: state.timeZone,
    intervalMinutes: state.intervalMinutes,
    maxPending: state.maxPending,
    nextRunAt: state.enabled ? state.nextRunAt : null,
    lastRunAt: state.lastRunAt,
    lastDailyRunDate: state.lastDailyRunDate,
    generatedCount: state.generatedCount,
    lastError: state.lastError,
  }
}

export function configureAutopilot(config = {}) {
  const { mode, dailyTime, timeZone, intervalMinutes, maxPending } = config || {}
  if (mode !== undefined) {
    if (mode !== 'daily' && mode !== 'interval') {
      throw new Error('Modo de autopiloto no válido: usa "daily" o "interval"')
    }
    state.mode = mode
  }
  if (dailyTime !== undefined) {
    const parsed = parseDailyTime(dailyTime)
    if (!parsed) throw new Error('Hora diaria no válida: usa formato HH:MM (ej. 07:00)')
    state.dailyTime = parsed.label
  }
  if (timeZone !== undefined) {
    if (!isValidTimeZone(timeZone)) throw new Error(`Zona horaria no válida: ${timeZone}`)
    state.timeZone = timeZone
  }
  if (Number.isFinite(intervalMinutes)) {
    state.intervalMinutes = Math.min(1440, Math.max(5, Number(intervalMinutes)))
  }
  if (Number.isFinite(maxPending)) {
    state.maxPending = Math.min(20, Math.max(1, Number(maxPending)))
  }
  if (state.enabled) scheduleTimer()
  persist()
  return getAutopilotState()
}

// ---------- Generación ----------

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
    const { topic, style, rationale, llmProvider, llmModel } = await proposeTopic({ history })
    const project = startGeneration({ topic, style, source: 'autopilot' })
    updateProject(project.id, { rationale, topicLlmProvider: llmProvider, topicLlmModel: llmModel })
    state.generatedCount += 1
    state.lastError = null
    persist()
    return { created: project.id, topic, style, rationale, llmProvider, llmModel }
  } catch (err) {
    state.lastError = err.message
    persist()
    return { error: err.message }
  }
}

async function runDailyTick() {
  const todayKey = dateKeyInTimeZone(new Date(), state.timeZone)
  if (state.lastDailyRunDate === todayKey) {
    scheduleTimer()
    return
  }
  const result = await runAutopilotTick()
  if (result.created) {
    // Solo se consume el día cuando el Reel se creó de verdad.
    state.lastDailyRunDate = todayKey
    persist()
    scheduleTimer()
  } else {
    // Pendientes llenos o error: reintento en 30 min sin perder el día.
    scheduleTimer(RETRY_DELAY_MS)
  }
}

// ---------- Programación (un solo timer) ----------

// unref: el timer no debe mantener vivo el proceso por sí solo. En el
// servidor, el listener de Express ya mantiene el proceso despierto y el
// timer dispara igual; sin unref, importar este módulo (p. ej. en los
// tests, con el autopiloto activado en disco) colgaba `npm test`.
function armTimer(timer) {
  if (timer && typeof timer.unref === 'function') timer.unref()
  return timer
}

function clearTimer() {
  if (state.timer) {
    clearTimeout(state.timer)
    clearInterval(state.timer)
    state.timer = null
  }
  state.nextRunAt = null
}

function scheduleTimer(retryDelayMs = null) {
  clearTimer()
  if (!state.enabled) return

  if (state.mode === 'interval') {
    state.nextRunAt = new Date(Date.now() + state.intervalMinutes * 60 * 1000).toISOString()
    state.timer = armTimer(setInterval(() => {
      state.nextRunAt = new Date(Date.now() + state.intervalMinutes * 60 * 1000).toISOString()
      runAutopilotTick()
    }, state.intervalMinutes * 60 * 1000))
    return
  }

  // Modo diario.
  if (retryDelayMs) {
    state.nextRunAt = new Date(Date.now() + retryDelayMs).toISOString()
    state.timer = armTimer(setTimeout(runDailyTick, retryDelayMs))
    return
  }
  const next = nextDailyRun({
    now: new Date(),
    dailyTime: state.dailyTime,
    timeZone: state.timeZone,
    lastDailyRunDate: state.lastDailyRunDate,
  })
  state.nextRunAt = next.runAt.toISOString()
  const delay = Math.max(0, next.runAt.getTime() - Date.now())
  if (delay > MAX_TIMEOUT_MS) {
    // setTimeout desborda a ~24,8 días: despertar antes y reprogramar.
    state.timer = armTimer(setTimeout(scheduleTimer, MAX_TIMEOUT_MS))
    return
  }
  // Catch-up: pequeña espera para no bloquear el arranque del servidor.
  state.timer = armTimer(setTimeout(runDailyTick, next.catchUp ? 1000 : delay))
}

export function startAutopilot() {
  state.enabled = true
  persist()
  if (state.mode === 'interval') {
    scheduleTimer()
    runAutopilotTick()
  } else {
    // Diario: si la hora de hoy ya pasó y hoy no corrió, catch-up;
    // si no, espera a la hora fijada (nada de generar al activar).
    scheduleTimer()
  }
  return getAutopilotState()
}

export function stopAutopilot() {
  state.enabled = false
  clearTimer()
  persist()
  return getAutopilotState()
}

loadPersisted()
if (state.enabled) scheduleTimer()
