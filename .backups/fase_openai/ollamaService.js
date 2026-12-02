const OLLAMA_BASE_URL = 'http://localhost:11434'

export async function fetchLocalModels() {
  const response = await fetch(`${OLLAMA_BASE_URL}/api/tags`)
  if (!response.ok) {
    throw new Error('No se pudo conectar con Ollama en localhost:11434')
  }
  const data = await response.json()
  return Array.isArray(data.models) ? data.models.map(m => m.name) : []
}

export async function generateWithOllama({ model, prompt }) {
  const response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt,
      stream: false,
    }),
  })

  if (!response.ok) {
    throw new Error(`Error de Ollama (${response.status})`)
  }

  const data = await response.json()
  return (data.response || '').trim()
}

const WEEK_SLOTS = [
  { scheduledDate: '2026-11-26', date: '26 NOV', type: 'Imagen', category: 'Motivación' },
  { scheduledDate: '2026-11-27', date: '27 NOV', type: 'Reel', category: 'Disciplina' },
  { scheduledDate: '2026-11-28', date: '28 NOV', type: 'Imagen', category: 'Reflexiones' },
  { scheduledDate: '2026-11-29', date: '29 NOV', type: 'Reel', category: 'Motivación' },
  { scheduledDate: '2026-11-30', date: '30 NOV', type: 'Imagen', category: 'Disciplina' },
  { scheduledDate: '2026-12-01', date: '01 DIC', type: 'Reel', category: 'Reflexiones' },
  { scheduledDate: '2026-12-02', date: '02 DIC', type: 'Imagen', category: 'Motivación' },
]

export async function generateWeeklyPlanWithOllama({ model, focusTopic }) {
  const focus = focusTopic?.trim() || 'crecimiento personal, disciplina diaria y propósito de fin de año'
  const prompt = `Actúa como director creativo de @taviis21 en Instagram (marca NEURA SOCIAL, tono cercano, inspirador y elegante).
Genera exactamente 7 ideas completas de contenido para una semana sobre "${focus}".
Devuelve ÚNICAMENTE un array JSON válido (sin texto antes ni después, sin bloques markdown) con 7 objetos que tengan estas claves exactas:
- "title": título gancho corto en español
- "copy": texto persuasivo de 2 líneas para Instagram en español
- "hashtags": 5 hashtags relevantes separados por espacios
- "script": guion breve (Gancho, Desarrollo, Cierre) si el formato es vídeo, o cadena vacía ""

Orden de los 7 días:
Día 1: Imagen - Motivación
Día 2: Reel - Disciplina
Día 3: Imagen - Reflexiones
Día 4: Reel - Motivación
Día 5: Imagen - Disciplina
Día 6: Reel - Reflexiones
Día 7: Imagen - Motivación`

  const raw = await generateWithOllama({ model, prompt })
  let parsed = []

  try {
    const start = raw.indexOf('[')
    const end = raw.lastIndexOf(']')
    if (start !== -1 && end !== -1 && end > start) {
      parsed = JSON.parse(raw.slice(start, end + 1))
    }
  } catch {
    parsed = []
  }

  const baseId = Date.now()
  return WEEK_SLOTS.map((slot, index) => {
    const item = Array.isArray(parsed) && parsed[index] ? parsed[index] : {}
    return {
      id: baseId + index,
      title: (item.title || `${slot.category}: Paso ${index + 1} hacia tu mejor versión`).slice(0, 90),
      type: slot.type,
      category: slot.category,
      status: 'Preparado',
      date: slot.date,
      scheduledDate: slot.scheduledDate,
      color: slot.type === 'Reel' ? 'blue' : 'purple',
      imageUrl: '',
      copy: item.copy || `Cada día cuenta cuando avanzas con intención en ${slot.category.toLowerCase()}.`,
      hashtags: item.hashtags || `#${slot.category.toLowerCase()} #taviis21 #neurasocial`,
      script: slot.type === 'Reel'
        ? (item.script || 'GANCHO (0-3s): Hoy empieza un nuevo estándar para ti.\nDESARROLLO: La constancia diaria transforma tus resultados.\nCIERRE: Guarda este Reel y aplícalo hoy.')
        : '',
    }
  })
}
