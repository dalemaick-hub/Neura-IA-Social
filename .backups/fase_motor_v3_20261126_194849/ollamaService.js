const OLLAMA_BASE_URL = 'http://127.0.0.1:11434'

export async function fetchLocalModels() {
  const response = await fetch(`${OLLAMA_BASE_URL}/api/tags`)
  if (!response.ok) {
    throw new Error('No se pudo conectar con Ollama en localhost:11434')
  }
  const data = await response.json()
  return (data.models || []).map(m => m.name)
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

function buildWeeklyLunaImage(topic, category, isReel, seed) {
  const framing = isReel ? 'vertical 9:16 composition, ' : 'square 1:1 composition, '
  const prompt = encodeURIComponent(
    `${framing}lo-fi night illustration style, cute expressive technological ferret named Luna sitting calmly in soft rain overlooking distant city lights, holding a warm glowing mug, deep obsidian black sky, electric blue, neon violet and warm golden accents, clean digital art without text, theme: ${topic || category}`
  )
  return `https://image.pollinations.ai/prompt/${prompt}?width=1024&height=${isReel ? 1344 : 1024}&nologo=true&seed=${seed}`
}

const WEEKLY_SLOTS = [
  { dayLabel: '26 NOV', iso: '2026-11-26', category: 'Motivación', type: 'Imagen', color: 'purple', hint: 'empezar con enfoque silencioso' },
  { dayLabel: '27 NOV', iso: '2026-11-27', category: 'Disciplina', type: 'Reel', color: 'blue', hint: 'constancia cuando nadie mira' },
  { dayLabel: '28 NOV', iso: '2026-11-28', category: 'Reflexiones', type: 'Imagen', color: 'gold', hint: 'soltar el ruido y cuidar tu paz' },
  { dayLabel: '29 NOV', iso: '2026-11-29', category: 'Motivación', type: 'Reel', color: 'blue', hint: 'pequeños pasos que cambian tu año' },
  { dayLabel: '30 NOV', iso: '2026-11-30', category: 'Disciplina', type: 'Imagen', color: 'purple', hint: 'hábitos nocturnos de claridad mental' },
  { dayLabel: '01 DIC', iso: '2026-12-01', category: 'Reflexiones', type: 'Reel', color: 'gold', hint: 'bienvenido diciembre con propósito' },
  { dayLabel: '02 DIC', iso: '2026-12-02', category: 'Motivación', type: 'Imagen', color: 'purple', hint: 'confiar en el proceso junto a Luna' },
]

function parseGeneratedPiece(rawText, slot) {
  const lines = rawText.split('\n').map(l => l.trim()).filter(Boolean)
  const titleLine = lines.find(l => l.toUpperCase().startsWith('TÍTULO:') || l.toUpperCase().startsWith('TITULO:'))
  const title = titleLine
    ? titleLine.replace(/^T[ÍI]TULO:\s*/i, '').slice(0, 72)
    : `${slot.category} · ${slot.hint}`

  const hashtagLine = lines.find(l => l.toUpperCase().startsWith('HASHTAGS:'))
  const hashtags = hashtagLine
    ? hashtagLine.replace(/^HASHTAGS:\s*/i, '')
    : '#neurasocial #taviis21 #luna #motivacion #disciplina'

  const bodyLines = lines.filter(
    l => !l.toUpperCase().startsWith('TÍTULO:') &&
         !l.toUpperCase().startsWith('TITULO:') &&
         !l.toUpperCase().startsWith('HASHTAGS:')
  )
  const cleanBody = bodyLines.join('\n').replace(/^COPY:\s*/i, '').replace(/^GUION:\s*/i, '').trim()

  return {
    title,
    copy: slot.type === 'Reel' ? '' : (cleanBody || rawText),
    script: slot.type === 'Reel' ? (cleanBody || rawText) : '',
    hashtags,
  }
}

export async function generateWeeklyPlanWithOllama({ model, focusTopic = '' }) {
  const results = []
  const topicNote = focusTopic.trim() ? ` Tema central de la semana: "${focusTopic.trim()}".` : ''

  for (let i = 0; i < WEEKLY_SLOTS.length; i += 1) {
    const slot = WEEKLY_SLOTS[i]
    const seed = 420000 + i * 137 + Math.floor(Math.random() * 500)
    const prompt = slot.type === 'Reel'
      ? `Eres el estratega de @taviis21 (marca NEURA SOCIAL, mascota Luna).${topicNote}
Crea un guion corto para Reel de 15 segundos sobre "${slot.hint}" (${slot.category}).
Formato exacto:
TÍTULO: (máximo 6 palabras)
GUION:
- 0-3s (Frase en pantalla con Luna): ...
- 3-10s (Idea clave): ...
- 10-15s (Cierre): ...
HASHTAGS: 5 hashtags en español`
      : `Eres el estratega de @taviis21 (marca NEURA SOCIAL, mascota Luna).${topicNote}
Crea una publicación corta e íntima para Instagram sobre "${slot.hint}" (${slot.category}).
Formato exacto:
TÍTULO: (máximo 6 palabras)
COPY: (2 líneas directas y emotivas en minúsculas suaves)
HASHTAGS: 5 hashtags en español`

    const raw = await generateWithOllama({ model, prompt })
    const parsed = parseGeneratedPiece(raw, slot)

    results.push({
      id: Date.now() + i * 100 + Math.floor(Math.random() * 90),
      title: parsed.title,
      type: slot.type,
      category: slot.category,
      status: 'Preparado',
      date: slot.dayLabel,
      scheduledDate: slot.iso,
      color: slot.color,
      imageUrl: buildWeeklyLunaImage(focusTopic || slot.hint, slot.category, slot.type === 'Reel', seed),
      copy: parsed.copy,
      hashtags: parsed.hashtags,
      script: parsed.script,
    })
  }

  return results
}
