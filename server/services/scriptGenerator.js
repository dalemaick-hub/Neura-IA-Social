import { llm, CLOUD_LLM_PROVIDERS, ON_RENDER } from '../config.js'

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


// ---------- Ollama local: autodetección de modelos ----------
// En el PC del usuario Ollama es el proveedor principal de texto y puede
// tener varios modelos instalados. Se consulta GET /api/tags (caché 60s),
// se respeta OLLAMA_MODEL si está instalado y, si no, se elige el mejor
// modelo de texto (nada de embeddings/visión para escribir guiones).
const OLLAMA_CACHE_MS = 60000
const ollamaState = {
  models: [],
  selectedModel: null,
  lastUsedModel: null,
  lastError: null,
  checkedAt: null,
  cacheExpiresAt: 0,
}

const NON_TEXT_MODEL = /(embed|embedding|llava|vision|moondream|bakllava|whisper|rerank|clip|[-_:]vl\b|[-_:]vl[-_:])/i
const FAMILY_PREFERENCE = [
  'qwen3', 'qwen2.5', 'llama3.3', 'llama3.2', 'llama3.1', 'llama3',
  'mistral', 'gemma3', 'gemma2', 'phi4', 'phi3', 'deepseek', 'command-r',
]

function modelName(entry) {
  return String(typeof entry === 'string' ? entry : entry?.name || entry?.model || '').trim()
}

function parameterBillions(entry, name) {
  const fromDetails = String(entry?.details?.parameter_size || '').match(/([\d.]+)\s*B/i)
  if (fromDetails) return Number(fromDetails[1])
  const fromName = name.match(/[:\-_](\d+(?:\.\d+)?)b\b/i)
  return fromName ? Number(fromName[1]) : null
}

export function scoreOllamaModel(entry) {
  const name = modelName(entry)
  if (!name) return -Infinity
  const family = String(entry?.details?.family || '').toLowerCase()
  if (NON_TEXT_MODEL.test(name) || NON_TEXT_MODEL.test(family)) return -Infinity
  const lower = name.toLowerCase()
  let score = 0
  const familyIndex = FAMILY_PREFERENCE.findIndex(f => lower.startsWith(f) || family.startsWith(f))
  score += familyIndex >= 0 ? (FAMILY_PREFERENCE.length - familyIndex) * 10 : 20
  const billions = parameterBillions(entry, name)
  if (billions != null) {
    // Punto dulce en un PC normal: 7-14B responde bien sin eternizarse.
    if (billions >= 7 && billions <= 14) score += 40
    else if (billions >= 3 && billions < 7) score += 25
    else if (billions > 14 && billions <= 32) score += 15
    else if (billions > 32) score += 0
    else score += 5
  }
  if (/instruct|chat/.test(lower)) score += 8
  if (/coder|code/.test(lower)) score -= 12
  if (/deepseek-r1|thinking|reasoning/.test(lower)) score -= 15
  if (/:base\b|-base\b/.test(lower)) score -= 10
  return score
}

// Elige modelo: el fijado en OLLAMA_MODEL si está instalado; si no, el de
// texto con mejor puntuación. Devuelve null si no hay ninguno útil.
export function pickOllamaModel(models, preferred = '') {
  const entries = (models || []).filter(entry => modelName(entry))
  if (entries.length === 0) return null
  const wanted = String(preferred || '').trim()
  if (wanted) {
    const exact = entries.find(entry => modelName(entry) === wanted)
    if (exact) return modelName(exact)
    const untagged = entries.find(entry => modelName(entry).split(':')[0] === wanted.split(':')[0])
    if (untagged) return modelName(untagged)
  }
  const ranked = entries
    .map(entry => ({ name: modelName(entry), score: scoreOllamaModel(entry) }))
    .filter(item => Number.isFinite(item.score))
    .sort((a, b) => b.score - a.score)
  return ranked[0]?.name || null
}

export async function refreshOllamaModels({ force = false } = {}) {
  const now = Date.now()
  if (!force && ollamaState.checkedAt && now < ollamaState.cacheExpiresAt) {
    return ollamaState.models
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5000)
  try {
    const response = await fetch(`${llm.ollamaBaseUrl}/api/tags`, { signal: controller.signal })
    if (!response.ok) throw new Error(`Ollama respondió ${response.status} en /api/tags`)
    const data = await response.json()
    ollamaState.models = Array.isArray(data.models) ? data.models : []
    ollamaState.selectedModel = pickOllamaModel(ollamaState.models, llm.ollamaModel)
    ollamaState.lastError = ollamaState.selectedModel
      ? null
      : 'Ollama responde pero no hay un modelo de texto útil instalado'
    ollamaState.checkedAt = new Date().toISOString()
    ollamaState.cacheExpiresAt = now + OLLAMA_CACHE_MS
    return ollamaState.models
  } catch (err) {
    ollamaState.models = []
    ollamaState.selectedModel = null
    ollamaState.lastError = err.name === 'AbortError' ? 'Ollama no respondió en 5s' : err.message
    ollamaState.checkedAt = new Date().toISOString()
    ollamaState.cacheExpiresAt = now + 15000
    throw new Error(ollamaState.lastError, { cause: err })
  } finally {
    clearTimeout(timer)
  }
}

export function getOllamaStatus() {
  return {
    baseUrl: llm.ollamaBaseUrl,
    preferLocal: llm.preferLocalOllama,
    configuredModel: llm.ollamaModel || null,
    selectedModel: ollamaState.selectedModel,
    lastUsedModel: ollamaState.lastUsedModel,
    installedModels: ollamaState.models.map(modelName).filter(Boolean),
    lastError: ollamaState.lastError,
    checkedAt: ollamaState.checkedAt,
  }
}

async function resolveOllamaModel(requestedModel) {
  if (requestedModel) return requestedModel
  await refreshOllamaModels()
  if (!ollamaState.selectedModel) {
    throw new Error(ollamaState.lastError || 'Sin modelo de texto útil en Ollama')
  }
  return ollamaState.selectedModel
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
  const resolvedModel = await resolveOllamaModel(model)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 120000)
  try {
    const response = await fetch(`${llm.ollamaBaseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: resolvedModel,
        prompt,
        stream: false,
        ...(json ? { format: 'json' } : {}),
      }),
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`Ollama respondió ${response.status} (modelo ${resolvedModel})`)
    const data = await response.json()
    ollamaState.lastUsedModel = resolvedModel
    ollamaState.lastError = null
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

// Texto principal (guion, temas del autopiloto, captions):
//  - En local: Ollama primero (modelo autodetectado); la nube solo entra
//    si Ollama no responde o no hay modelo útil.
//  - En Render: Groq (o el proveedor en la nube configurado), como siempre.
// Devuelve { text, provider, model } para que se vea qué IA se usó.
export async function callLLM(prompt) {
  const errors = []

  if (!ON_RENDER && llm.preferLocalOllama) {
    try {
      const text = await callOllama(prompt)
      if (String(text).trim()) {
        return { text, provider: 'ollama', model: ollamaState.lastUsedModel }
      }
      errors.push('ollama: respuesta vacía')
    } catch (err) {
      errors.push(`ollama: ${err.message}`)
      console.warn(`[llm] Ollama local no disponible (${err.message}); pruebo la nube.`)
    }
  }

  const cloudChain = [...new Set([llm.provider, 'groq', 'openrouter', 'openai'])]
    .filter(provider => CLOUD_LLM_PROVIDERS.includes(provider))
  for (const provider of cloudChain) {
    if (!llm.keys?.[provider] && !(provider === llm.provider && llm.apiKey)) continue
    try {
      const text = await callCloudProvider(provider, prompt)
      if (String(text).trim()) return { text, provider, model: llm.models[provider] || null }
      errors.push(`${provider}: respuesta vacía`)
    } catch (err) {
      errors.push(`${provider}: ${err.message}`)
    }
  }

  if (!llm.preferLocalOllama && !ON_RENDER) {
    try {
      const text = await callOllama(prompt)
      if (String(text).trim()) {
        return { text, provider: 'ollama', model: ollamaState.lastUsedModel }
      }
      errors.push('ollama: respuesta vacía')
    } catch (err) {
      errors.push(`ollama: ${err.message}`)
    }
  }

  throw new Error(errors.join(' | ') || 'Sin proveedor de texto disponible')
}

// Texto para el panel IA: en local, Ollama primero (modelo autodetectado)
// y la nube como respaldo; en Render, Groq primero. Las claves viven solo
// en el servidor. Si nada responde, devuelve un respaldo marcado como tal
// para que el panel lo avise en vez de disfrazarlo.
export async function listOllamaModels() {
  const models = await refreshOllamaModels()
  return models.map(modelName).filter(Boolean)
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
        return { text: String(text).trim(), source: 'llm', provider: 'ollama', model: ollamaState.lastUsedModel, errors }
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

  // En local, su Ollama manda también en el panel; la nube es el respaldo.
  if (!ON_RENDER && llm.preferLocalOllama) {
    try {
      const text = await callOllama(cleanPrompt, { json: false })
      if (String(text).trim()) {
        return { text: String(text).trim(), source: 'llm', provider: 'ollama', model: ollamaState.lastUsedModel, errors }
      }
      errors.push('ollama: respuesta vacía')
    } catch (err) {
      errors.push(`ollama: ${err.message}`)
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
        return { text: String(text).trim(), source: 'llm', provider, model: llm.models[provider] || null, errors }
      }
      errors.push(`${provider}: respuesta vacía`)
    } catch (err) {
      errors.push(`${provider}: ${err.message}`)
    }
  }

  if (!ON_RENDER && !llm.preferLocalOllama) {
    try {
      const text = await callOllama(cleanPrompt, { json: false })
      if (String(text).trim()) {
        return { text: String(text).trim(), source: 'llm', provider: 'ollama', model: ollamaState.lastUsedModel, errors }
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
    warning: 'La IA de texto no respondió (en local revisa que Ollama esté abierto; en la nube, GROQ_API_KEY): la frase es de respaldo local. Puedes escribir la tuya.',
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
    const { text: raw, provider, model } = await callLLM(buildPrompt(cleanTopic, styleDesc))
    const parsed = extractJson(raw)
    return {
      title: String(parsed.title || fallback.title).slice(0, 80),
      hook: String(parsed.hook || fallback.hook).slice(0, 160),
      scenes: normalizeScenes(parsed.scenes, cleanTopic, styleDesc),
      instagramCaption: String(parsed.instagramCaption || fallback.instagramCaption).slice(0, 2200),
      generatedBy: provider,
      llmProvider: provider,
      llmModel: model,
    }
  } catch (err) {
    return { ...fallback, generatedBy: 'fallback', llmProvider: null, llmModel: null, llmError: err.message }
  }
}
