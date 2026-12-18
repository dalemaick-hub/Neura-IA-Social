import { llm, CLOUD_LLM_PROVIDERS } from '../config.js'

const STYLE_DESCRIPTORS = {
  cinematografico: 'cinematic film still, dramatic volumetric lighting, shallow depth of field, moody color grading, anamorphic 35mm look',
  anime: 'anime key visual, cel-shaded illustration, vibrant saturated colors, expressive character, studio-quality lineart',
  minimalista: 'minimalist flat illustration, generous negative space, soft pastel palette, clean geometric shapes, calm composition',
  realista: 'photorealistic photography, natural soft lighting, high detail, 50mm lens, realistic textures and skin tones',
}

const VERTICAL_HINT = 'Vertical 9:16 portrait composition, full-bleed, subject centered in upper two thirds, empty safe space at bottom.'

function resolveStyle(style) {
  const key = String(style || '').toLowerCase()
  return STYLE_DESCRIPTORS[key] || STYLE_DESCRIPTORS.cinematografico
}

function buildPrompt(topic, styleDesc) {
  return `Eres un guionista experto de Reels virales de Instagram en español.
Crea un Reel de 15 a 25 segundos sobre el tema: "${topic}".
Estilo visual obligatorio: ${styleDesc}.

Responde ÚNICAMENTE con un JSON válido (sin markdown, sin explicaciones) con esta forma exacta:
{
  "title": "título interno corto del proyecto",
  "hook": "frase gancho para los primeros 3 segundos",
  "scenes": [
    {
      "sceneNumber": 1,
      "durationSeconds": 4,
      "subtitleText": "texto corto en español (máx 60 caracteres)",
      "imagePrompt": "ultra detailed visual prompt in ENGLISH, vertical 9:16, ${styleDesc}"
    }
  ],
  "instagramCaption": "descripción persuasiva con call to action y exactamente 10 hashtags en español"
}

Reglas:
- La lista "scenes" debe tener entre 4 y 6 escenas.
- durationSeconds debe ser un número entre 3 y 5.
- imagePrompt SIEMPRE en inglés, muy descriptivo, sin texto ni marcas de agua, pensado para formato vertical 9:16.`
}

function extractJson(text) {
  const raw = String(text || '').trim()
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced ? fenced[1] : raw
  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('La respuesta del LLM no contiene JSON válido')
  }
  return JSON.parse(candidate.slice(start, end + 1))
}

async function callOllama(prompt, { json = true, model } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 120000)
  try {
    const response = await fetch(`${llm.ollamaBaseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: model || llm.ollamaModel,
        prompt,
        stream: false,
        ...(json ? { format: 'json' } : {}),
      }),
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`Ollama respondió ${response.status}`)
    const data = await response.json()
    return data.response || ''
  } finally {
    clearTimeout(timer)
  }
}

async function callCloudProvider(provider, prompt, { json = true, model } = {}) {
  const apiKey = llm.keys?.[provider] || (provider === llm.provider ? llm.apiKey : '')
  if (!apiKey) throw new Error(`Falta la clave de ${provider} en el servidor`)
  const baseUrl = provider === llm.provider && llm.baseUrl ? llm.baseUrl : llm.baseUrls[provider]
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 120000)
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model || llm.models[provider],
        messages: [{ role: 'user', content: prompt }],
        ...(json ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: controller.signal,
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) {
      throw new Error(data?.error?.message || `${provider} respondió ${response.status}`)
    }
    return data?.choices?.[0]?.message?.content || ''
  } finally {
    clearTimeout(timer)
  }
}

export async function callLLM(prompt) {
  return CLOUD_LLM_PROVIDERS.includes(llm.provider)
    ? callCloudProvider(llm.provider, prompt)
    : callOllama(prompt)
}

// Texto para el panel IA: Groq primero (gratis y rápido), después el
// proveedor configurado, OpenRouter y Ollama local si aplica. Las claves
// viven solo en el servidor. Si nada responde, devuelve un respaldo
// marcado como tal para que el panel lo avise en vez de disfrazarlo.
export async function listOllamaModels() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(`${llm.ollamaBaseUrl}/api/tags`, { signal: controller.signal })
    if (!response.ok) throw new Error(`Ollama respondió ${response.status}`)
    const data = await response.json()
    return (data.models || []).map(m => m.name).filter(Boolean)
  } finally {
    clearTimeout(timer)
  }
}

export async function generatePanelText(prompt, { model, provider: requestedProvider } = {}) {
  const cleanPrompt = String(prompt || '').trim()
  if (!cleanPrompt) throw new Error('Falta el prompt')
  const errors = []

  // Si el usuario eligió su Ollama local, se respeta: va primero y, si
  // falla, el respaldo se marca como tal en vez de cambiar de proveedor
  // en silencio. La llamada sale del backend, sin CORS del navegador.
  if (requestedProvider === 'ollama') {
    try {
      const text = await callOllama(cleanPrompt, { json: false, model })
      if (String(text).trim()) {
        return { text: String(text).trim(), source: 'llm', provider: 'ollama', errors }
      }
      errors.push('ollama: respuesta vacía')
    } catch (err) {
      errors.push(`ollama: ${err.message}`)
    }
    return {
      text: fallbackPanelText(cleanPrompt),
      source: 'fallback',
      provider: 'local',
      warning: 'Tu Ollama local no respondió (revisa que esté abierto y el modelo descargado): la frase es de respaldo local. Puedes escribir la tuya.',
      errors,
    }
  }

  const chain = [...new Set(['groq', llm.provider, 'openrouter', 'openai'])]
    .filter(provider => CLOUD_LLM_PROVIDERS.includes(provider))

  for (const provider of chain) {
    if (!llm.keys?.[provider] && !(provider === llm.provider && llm.apiKey)) continue
    try {
      const text = await callCloudProvider(provider, cleanPrompt, {
        json: false,
        model: provider === 'openrouter' ? model : undefined,
      })
      if (String(text).trim()) {
        return { text: String(text).trim(), source: 'llm', provider, errors }
      }
      errors.push(`${provider}: respuesta vacía`)
    } catch (err) {
      errors.push(`${provider}: ${err.message}`)
    }
  }

  if (llm.provider === 'ollama') {
    try {
      const text = await callOllama(cleanPrompt, { json: false })
      if (String(text).trim()) {
        return { text: String(text).trim(), source: 'llm', provider: 'ollama', errors }
      }
      errors.push('ollama: respuesta vacía')
    } catch (err) {
      errors.push(`ollama: ${err.message}`)
    }
  }

  return {
    text: fallbackPanelText(cleanPrompt),
    source: 'fallback',
    provider: 'local',
    warning: 'La IA de texto no respondió (revisa GROQ_API_KEY o LLM_API_KEY en el servidor): la frase es de respaldo local. Puedes escribir la tuya.',
    errors,
  }
}

function fallbackPanelText(prompt) {
  const quote = 'a veces no hace falta ruido, solo ir por lo que importa.'
  if (/FRASE_IMAGEN:/i.test(prompt)) {
    return [
      `FRASE_IMAGEN: ${quote}`,
      'COPY: Un paso a la vez, con Luna al lado.',
      'HASHTAGS: #neurasocial #taviis21 #luna #reflexiones #calma',
    ].join('\n')
  }
  if (/T[ÍI]TULO:/i.test(prompt) && /FRASE:/i.test(prompt)) {
    return [
      'TÍTULO: Con calma y Luna',
      `FRASE: ${quote}`,
      'COPY: Un paso a la vez, con Luna al lado.',
      'GUION:',
      `- 0-3s: ${quote}`,
      '- 3-10s: Respira, ordena una cosa y sigue.',
      '- 10-15s: Tu ritmo también cuenta.',
      'HASHTAGS: #neurasocial #taviis21 #luna #reflexiones #calma',
    ].join('\n')
  }
  return quote
}

export { extractJson }

function fallbackScenes(topic, styleDesc) {
  const base = `Vertical 9:16 composition. ${styleDesc}.`
  const noText = 'No text, no watermark, no logo.'
  const tactile = [
    { subtitleText: 'A veces solo hace falta empezar', idea: 'a lone silhouette at first light on a quiet hill, hopeful morning atmosphere' },
    { subtitleText: 'Sin prisa, pero sin pausa', idea: 'a person walking a long empty road at golden hour, calm determination' },
    { subtitleText: 'Tu ritmo es suficiente', idea: 'close-up of hands writing in a notebook by warm window light, intimate mood' },
    { subtitleText: 'Lo pequeño también cuenta', idea: 'a single glowing lantern on a rainy city night, reflective wet streets' },
    { subtitleText: 'Confía en el proceso', idea: 'a calm figure looking at distant city lights from a rooftop at night, serene' },
  ]
  return tactile.map((item, index) => ({
    sceneNumber: index + 1,
    durationSeconds: 4,
    subtitleText: item.subtitleText,
    imagePrompt: `${base} ${item.idea}. Concept: ${topic}. ${noText}`,
  }))
}

function normalizeScenes(scenes, topic, styleDesc) {
  let list = Array.isArray(scenes) ? scenes.filter(Boolean) : []
  if (list.length < 4) {
    list = [...list, ...fallbackScenes(topic, styleDesc)].slice(0, 5)
  }
  if (list.length > 6) list = list.slice(0, 6)

  return list.map((scene, index) => {
    const duration = Number(scene.durationSeconds)
    const safeDuration = Number.isFinite(duration) ? Math.min(5, Math.max(3, Math.round(duration))) : 4
    let imagePrompt = String(scene.imagePrompt || '').trim()
    if (!/9:16|vertical/i.test(imagePrompt)) imagePrompt = `${VERTICAL_HINT} ${imagePrompt}`
    if (!imagePrompt.toLowerCase().includes(styleDesc.split(',')[0])) {
      imagePrompt = `${imagePrompt} Style: ${styleDesc}.`
    }
    return {
      sceneNumber: Number(scene.sceneNumber) || index + 1,
      durationSeconds: safeDuration,
      subtitleText: String(scene.subtitleText || '').trim().slice(0, 80) || 'Sigue adelante',
      imagePrompt,
    }
  })
}

function fallbackScript(topic, styleDesc) {
  return {
    title: topic.slice(0, 60),
    hook: `¿Y si ${topic.toLowerCase()} cambiara algo hoy?`,
    scenes: fallbackScenes(topic, styleDesc),
    instagramCaption: `${topic}\n\nUn recordatorio para volver a tu centro. Guarda este Reel y sígueme para más. ✨\n\n#reels #motivacion #crecimientopersonal #bienestar #reflexiones #disciplina #inspiracion #mente #neurasocial #taviis21`,
  }
}

export async function generateScript({ topic, style = 'cinematografico' }) {
  const cleanTopic = String(topic || '').trim() || 'crecimiento personal y bienestar emocional'
  const styleDesc = resolveStyle(style)
  const fallback = fallbackScript(cleanTopic, styleDesc)

  try {
    const raw = await callLLM(buildPrompt(cleanTopic, styleDesc))
    const parsed = extractJson(raw)
    return {
      title: String(parsed.title || fallback.title).slice(0, 80),
      hook: String(parsed.hook || fallback.hook).slice(0, 160),
      scenes: normalizeScenes(parsed.scenes, cleanTopic, styleDesc),
      instagramCaption: String(parsed.instagramCaption || fallback.instagramCaption).slice(0, 2200),
      generatedBy: 'llm',
    }
  } catch (err) {
    return { ...fallback, generatedBy: 'fallback', llmError: err.message }
  }
}
