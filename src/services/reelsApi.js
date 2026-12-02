// Cliente del backend de Reels (Express en /api).
// En local usa el proxy de Vite; en producción apunta al backend de Render.
const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
const BASE = `${API_ORIGIN}/api`

async function request(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  const text = await response.text()
  const data = text ? JSON.parse(text) : null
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
  autopilotStart: (intervalMinutes, maxPending) =>
    request('/autopilot/start', { method: 'POST', body: JSON.stringify({ intervalMinutes, maxPending }) }),
  autopilotStop: () => request('/autopilot/stop', { method: 'POST' }),
  autopilotRunNow: () => request('/autopilot/run-now', { method: 'POST' }),
}

// Suscripción SSE al progreso de un proyecto concreto.
export function subscribeReelProgress(id, onMessage) {
  const source = new EventSource(`${BASE}/reels/${id}/stream`)
  source.onmessage = event => {
    try {
      onMessage(JSON.parse(event.data))
    } catch {
      // Ignorar pings u mensajes malformados.
    }
  }
  return () => source.close()
}

export const STYLE_OPTIONS = [
  { value: 'cinematografico', label: 'Cinematográfico' },
  { value: 'anime', label: 'Anime' },
  { value: 'minimalista', label: 'Minimalista' },
  { value: 'realista', label: 'Realista' },
]

export const STATUS_LABELS = {
  GENERANDO: 'Generando',
  PENDIENTE_APROBACION: 'Pendiente de aprobación',
  LISTO_PARA_PUBLICAR: 'Listo para publicar (falta token IG)',
  PUBLICADO: 'Publicado',
  ERROR: 'Error',
}
