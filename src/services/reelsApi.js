// Cliente del backend de Reels (Express en /api).
import { API_BASE, authHeaders } from './apiAuth'

const BASE = API_BASE

async function request(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: authHeaders({ 'Content-Type': 'application/json', ...(options.headers || {}) }),
  })
  const text = await response.text()
  let data
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    throw new Error('El servidor no devolvió JSON (¿backend no configurado o caído?)')
  }
  if (!response.ok) {
    throw new Error(data?.error || `Error ${response.status}`)
  }
  return data
}

export const reelsApi = {
  list: () => request('/reels'),
  get: id => request(`/reels/${id}`),
  generate: (topic, style) =>
    request('/reels/generate', { method: 'POST', body: JSON.stringify({ topic, style }) }),
  regenerateImage: (id, sceneNumber, customPrompt) =>
    request(`/reels/${id}/regenerate-image`, {
      method: 'POST',
      body: JSON.stringify({ sceneNumber, customPrompt }),
    }),
  updateCaption: (id, instagramCaption) =>
    request(`/reels/${id}`, { method: 'PATCH', body: JSON.stringify({ instagramCaption }) }),
  approveAndPublish: id => request(`/reels/${id}/approve-and-publish`, { method: 'POST' }),
  remove: id => request(`/reels/${id}`, { method: 'DELETE' }),

  autopilotState: () => request('/autopilot'),
  // config: { mode: 'daily'|'interval', dailyTime, timeZone, intervalMinutes, maxPending }
  autopilotStart: config =>
    request('/autopilot/start', { method: 'POST', body: JSON.stringify(config || {}) }),
  autopilotConfigure: config =>
    request('/autopilot/configure', { method: 'POST', body: JSON.stringify(config || {}) }),
  autopilotStop: () => request('/autopilot/stop', { method: 'POST' }),
  autopilotRunNow: () => request('/autopilot/run-now', { method: 'POST' }),
}

// Suscripción SSE al progreso de un proyecto concreto.
// Se usa fetch (no EventSource) para poder enviar el header Authorization.
export function subscribeReelProgress(id, onMessage) {
  const controller = new AbortController()
  ;(async () => {
    try {
      const response = await fetch(`${BASE}/reels/${id}/stream`, {
        headers: authHeaders(),
        signal: controller.signal,
      })
      if (!response.ok || !response.body) return
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const events = buffer.split('\n\n')
        buffer = events.pop() || ''
        for (const event of events) {
          const line = event.split('\n').find(l => l.startsWith('data:'))
          if (!line) continue // ping o comentario
          try {
            onMessage(JSON.parse(line.slice(5).trim()))
          } catch {
            // Ignorar mensajes malformados.
          }
        }
      }
    } catch {
      // Abortado al desuscribir o sin conexión: el polling de respaldo cubre.
    }
  })()
  return () => controller.abort()
}

export const STYLE_OPTIONS = [
  { value: 'cinematografico', label: 'Cinematográfico' },
  { value: 'anime', label: 'Anime' },
  { value: 'minimalista', label: 'Minimalista' },
  { value: 'realista', label: 'Realista' },
]

export const STATUS_LABELS = {
  ENCOLADO: 'En cola',
  GENERANDO: 'Generando',
  PUBLICANDO: 'Publicando',
  PENDIENTE_APROBACION: 'Pendiente de aprobación',
  LISTO_PARA_PUBLICAR: 'Listo para publicar (falta token IG)',
  PUBLICADO: 'Publicado',
  ERROR: 'Error',
}
