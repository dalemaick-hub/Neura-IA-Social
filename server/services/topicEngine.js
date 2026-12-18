import { callLLM, extractJson } from './scriptGenerator.js'

export const STYLES = ['cinematografico', 'anime', 'minimalista', 'realista']

const SEED_TOPICS = [
  'crecimiento personal y pequeñas victorias diarias',
  'bienestar emocional y calma mental',
  'disciplina sin perder la motivación',
  'reflexión sobre soltar lo que no suma',
  'humor cotidiano sobre la vida adulta',
  'hábitos que cambian tu energía',
  'autoestima y amor propio',
  'concentración y productividad real',
  'gratitud en lo simple',
  'confiar en el proceso aunque no se vea',
]

function preferredStyle(history) {
  const counts = new Map()
  for (const project of history) {
    if (project.status !== 'PUBLICADO') continue
    if (!project.style) continue
    counts.set(project.style, (counts.get(project.style) || 0) + 1)
  }
  if (counts.size === 0) return STYLES[Math.floor(Math.random() * STYLES.length)]
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0]
}

function rotateSeed(exclude) {
  const used = new Set((exclude || []).map(t => t.toLowerCase()))
  const available = SEED_TOPICS.filter(t => !used.has(t.toLowerCase()))
  const pool = available.length ? available : SEED_TOPICS
  return pool[Math.floor(Math.random() * pool.length)]
}

async function askLLM(history, preferred) {
  const recentTitles = history
    .slice(0, 12)
    .map(p => `- ${p.topic || p.title}`)
    .join('\n')

  const prompt = `Eres el estratega de contenido de una cuenta de Reels de crecimiento personal en español.
Propón UNA idea de Reel NUEVA y original (que no repita las anteriores) para atraer y conectar.

Temas recientes ya usados:
${recentTitles || '- (sin historial todavía)'}

Estilo visual con mejor rendimiento detectado: ${preferred}.

Responde ÚNICAMENTE con JSON válido:
{ "topic": "idea concreta en español (máx 90 caracteres)", "style": "cinematografico|anime|minimalista|realista", "rationale": "por qué esta idea puede funcionar (máx 140 caracteres)" }`

  const { text: raw, provider, model } = await callLLM(prompt)
  return { ...extractJson(raw), llmProvider: provider, llmModel: model }
}

export async function proposeTopic({ history = [] } = {}) {
  const preferred = preferredStyle(history)
  const exclude = history.slice(0, 20).map(p => p.topic)

  try {
    const idea = await askLLM(history, preferred)
    const topic = String(idea.topic || '').trim()
    if (topic) {
      const style = STYLES.includes(idea.style) ? idea.style : preferred
      return {
        topic: topic.slice(0, 120),
        style,
        rationale: String(idea.rationale || '').slice(0, 200),
        llmProvider: idea.llmProvider || null,
        llmModel: idea.llmModel || null,
      }
    }
  } catch {
    // Sin LLM disponible: usamos el banco de ideas con rotación.
  }

  return {
    topic: rotateSeed(exclude),
    style: preferred,
    rationale: 'Banco de ideas con rotación automática (LLM no disponible).',
    llmProvider: null,
    llmModel: null,
  }
}
