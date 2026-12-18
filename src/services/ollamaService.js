import { API_BASE, authHeaders } from './apiAuth'
import { generateStudioText } from './studioService'

const OLLAMA_BASE_URL = 'http://127.0.0.1:11434'

const OPENROUTER_PROXY_URL = import.meta.env.VITE_OPENROUTER_PROXY_URL || `${API_BASE}/openrouter`

export const OPENROUTER_DEFAULT_MODELS = [
  'openrouter/free',
  'meta-llama/llama-3.3-70b-instruct:free',
  'google/gemma-3-27b-it:free',
]

export async function fetchLocalModels() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4000)
  try {
    const response = await fetch(`${OLLAMA_BASE_URL}/api/tags`, { signal: controller.signal })
    if (!response.ok) {
      throw new Error('No se pudo conectar con Ollama en localhost:11434')
    }
    const data = await response.json()
    return (data.models || []).map(m => m.name)
  } finally {
    clearTimeout(timer)
  }
}

export async function generateWithOllama({ model, prompt, signal }) {
  const response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt,
      stream: false,
    }),
    signal,
  })

  if (!response.ok) {
    throw new Error(`Error de Ollama (${response.status})`)
  }

  const data = await response.json()
  return (data.response || '').trim()
}

export async function generateWithOpenRouter({ model, prompt, signal }) {
  const response = await fetch(OPENROUTER_PROXY_URL, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      model: model || OPENROUTER_DEFAULT_MODELS[0],
      messages: [{ role: 'user', content: prompt }],
    }),
    signal,
  })

  if (!response.ok) {
    throw new Error(`Backend OpenRouter no disponible (${response.status}). Configura el endpoint /api/openrouter en servidor.`)
  }

  const data = await response.json()
  const content = data?.choices?.[0]?.message?.content ?? data?.response ?? ''
  if (!String(content).trim()) {
    throw new Error('Respuesta vacía de OpenRouter')
  }
  return String(content).trim()
}

// Devuelve también la fuente para que el panel avise si el texto es de
// respaldo local en vez de disfrazarlo de IA.
export async function generateTextDetailedWithProvider({ provider, model, prompt, signal }) {
  if (provider === 'server') {
    return generateStudioText({ prompt, model, signal })
  }
  if (provider === 'openrouter') {
    return { text: await generateWithOpenRouter({ model, prompt, signal }), source: 'llm', provider: 'openrouter' }
  }
  return { text: await generateWithOllama({ model, prompt, signal }), source: 'llm', provider: 'ollama' }
}

export async function generateTextWithProvider(args) {
  const { text } = await generateTextDetailedWithProvider(args)
  return text
}

export function buildLunaSceneUrl(topic, category, isReel, seed, hasReference = false) {
  const framing = isReel ? 'vertical 9:16 composition, ' : 'square 1:1 composition, '
  const refNote = hasReference ? 'strict visual consistency with brand mascot Luna, ' : ''
  const prompt = encodeURIComponent(
    `${framing}${refNote}lo-fi night illustration style, cute expressive technological ferret named Luna sitting calmly on the hood of a vintage car in soft rain overlooking distant city lights and dark hills, holding a warm glowing mug, deep obsidian black sky with large clean empty upper area, electric blue, neon violet and warm golden accents, clean digital art without text or watermarks, mood: ${topic || category}`
  )
  return `https://image.pollinations.ai/prompt/${prompt}?width=1024&height=${isReel ? 1344 : 1024}&nologo=true&seed=${seed}&referrer=neura-social`
}

const MONTHS_ES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']

function getDynamicWeekSlots() {
  const slotsMeta = [
    { category: 'Motivación', type: 'Imagen', color: 'purple', hint: 'empezar con enfoque silencioso' },
    { category: 'Disciplina', type: 'Reel', color: 'blue', hint: 'constancia cuando nadie mira' },
    { category: 'Reflexiones', type: 'Imagen', color: 'gold', hint: 'soltar el ruido y cuidar tu paz' },
    { category: 'Motivación', type: 'Reel', color: 'blue', hint: 'pequeños pasos que cambian tu ritmo' },
    { category: 'Disciplina', type: 'Imagen', color: 'purple', hint: 'hábitos nocturnos de claridad mental' },
    { category: 'Reflexiones', type: 'Reel', color: 'gold', hint: 'cerrar ciclos con calma y propósito' },
    { category: 'Motivación', type: 'Imagen', color: 'purple', hint: 'confiar en el proceso junto a Luna' },
  ]

  const now = new Date()
  return slotsMeta.map((meta, idx) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + idx)
    const dayNum = String(d.getDate()).padStart(2, '0')
    const monthLabel = MONTHS_ES[d.getMonth()]
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${dayNum}`
    return {
      ...meta,
      dayLabel: `${dayNum} ${monthLabel}`,
      iso,
    }
  })
}

function parseGeneratedPiece(rawText, slot) {
  const lines = rawText.split('\n').map(l => l.trim()).filter(Boolean)
  const titleLine = lines.find(l => l.toUpperCase().startsWith('TÍTULO:') || l.toUpperCase().startsWith('TITULO:'))
  const title = titleLine
    ? titleLine.replace(/^T[ÍI]TULO:\s*/i, '').slice(0, 72)
    : `${slot.category} · ${slot.hint}`

  const phraseLine = lines.find(l => l.toUpperCase().startsWith('FRASE:'))
  const phrase = phraseLine
    ? phraseLine.replace(/^FRASE:\s*/i, '').replace(/^["']|["']$/g, '').slice(0, 90)
    : slot.hint

  const hashtagLine = lines.find(l => l.toUpperCase().startsWith('HASHTAGS:'))
  const hashtags = hashtagLine
    ? hashtagLine.replace(/^HASHTAGS:\s*/i, '')
    : '#neurasocial #taviis21 #luna #motivacion #disciplina'

  const bodyLines = lines.filter(
    l => !l.toUpperCase().startsWith('TÍTULO:') &&
         !l.toUpperCase().startsWith('TITULO:') &&
         !l.toUpperCase().startsWith('FRASE:') &&
         !l.toUpperCase().startsWith('HASHTAGS:')
  )
  const cleanBody = bodyLines.join('\n').replace(/^COPY:\s*/i, '').replace(/^GUION:\s*/i, '').trim()

  return {
    title,
    phrase,
    copy: slot.type === 'Reel' ? '' : (cleanBody || phrase),
    script: slot.type === 'Reel' ? (cleanBody || phrase) : '',
    hashtags,
  }
}

export async function generateWeeklyPlanWithProvider({
  provider = 'server',
  model,
  focusTopic = '',
  hasReference = false,
  signal,
  onProgress,
}) {
  const slots = getDynamicWeekSlots()
  const results = []
  const topicNote = focusTopic.trim() ? ` Tema central de la semana: "${focusTopic.trim()}".` : ''

  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i]
    const seed = 420000 + i * 137 + Math.floor(Math.random() * 500)
    const imageUrl = buildLunaSceneUrl(focusTopic || slot.hint, slot.category, slot.type === 'Reel', seed, hasReference)

    try {
      if (signal?.aborted) {
        throw new DOMException('Generación cancelada por el usuario', 'AbortError')
      }

      const prompt = slot.type === 'Reel'
        ? `Eres el estratega de @taviis21 (marca NEURA SOCIAL, mascota Luna).${topicNote}
Crea un guion corto para Reel de 15 segundos sobre "${slot.hint}" (${slot.category}).
Formato exacto:
TÍTULO: (máximo 6 palabras)
FRASE: (una frase corta en minúsculas de máximo 10 palabras para pantalla)
GUION:
- 0-3s (Frase en pantalla con Luna): ...
- 3-10s (Idea clave): ...
- 10-15s (Cierre): ...
HASHTAGS: 5 hashtags en español`
        : `Eres el estratega de @taviis21 (marca NEURA SOCIAL, mascota Luna).${topicNote}
Crea una publicación corta e íntima para Instagram sobre "${slot.hint}" (${slot.category}).
Formato exacto:
TÍTULO: (máximo 6 palabras)
FRASE: (una frase corta en minúsculas de máximo 10 palabras)
COPY: (2 líneas directas y emotivas en minúsculas suaves)
HASHTAGS: 5 hashtags en español`

      const raw = await generateTextWithProvider({ provider, model, prompt, signal })
      const parsed = parseGeneratedPiece(raw, slot)

      results.push({
        id: Date.now() + i * 100 + Math.floor(Math.random() * 90),
        title: parsed.title,
        phrase: parsed.phrase,
        type: slot.type,
        category: slot.category,
        status: 'Preparado',
        date: slot.dayLabel,
        scheduledDate: slot.iso,
        color: slot.color,
        imageUrl,
        copy: parsed.copy,
        hashtags: parsed.hashtags,
        script: parsed.script,
      })
    } catch (err) {
      if (err?.name === 'AbortError') {
        break
      }
      // Respaldo individual por publicación para no abortar el resto de la semana
      const fallbackPhrase = `${slot.hint}.`
      results.push({
        id: Date.now() + i * 100 + Math.floor(Math.random() * 90),
        title: `${slot.category} · ${slot.hint}`,
        phrase: fallbackPhrase,
        type: slot.type,
        category: slot.category,
        status: 'Preparado (respaldo)',
        date: slot.dayLabel,
        scheduledDate: slot.iso,
        color: slot.color,
        imageUrl,
        copy: slot.type === 'Reel' ? '' : `${fallbackPhrase}\n\n#neurasocial #taviis21 #luna`,
        hashtags: '#neurasocial #taviis21 #luna',
        script: slot.type === 'Reel' ? `- 0-3s: ${fallbackPhrase}\n- 3-15s: Avanza con calma con Luna.` : '',
        errorNote: err?.message || 'Error parcial en proveedor',
      })
    }

    if (typeof onProgress === 'function') {
      onProgress(i + 1, slots.length, results[results.length - 1])
    }
  }

  return results
}
