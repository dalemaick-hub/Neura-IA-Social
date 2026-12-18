import express from 'express'
import { IMAGE_FORMATS, IMAGE_PRESETS } from '../services/imagePresets.js'
import { generatePanelImage, imageProviderChain } from '../services/imageGenerator.js'
import { generatePanelText, listOllamaModels } from '../services/scriptGenerator.js'

export const studioRouter = express.Router()

// Presets y formatos disponibles para el panel IA.
studioRouter.get('/images/presets', (_req, res) => {
  res.json({
    presets: Object.values(IMAGE_PRESETS).map(preset => ({
      id: preset.id,
      label: preset.label,
      description: preset.description,
      textStyle: preset.textStyle,
    })),
    formats: Object.values(IMAGE_FORMATS),
    providers: imageProviderChain(),
  })
})

// Imagen del panel generada en servidor (timeout amplio y cadena de
// proveedores). Devuelve la imagen en base64; si cayó a fondo local lo
// dice en source/warning para que el panel lo muestre tal cual.
studioRouter.post('/images/generate', async (req, res) => {
  const { preset, topic, category, format, seed, customPrompt } = req.body || {}
  if (customPrompt && String(customPrompt).length > 4000) {
    return res.status(400).json({ error: 'El prompt personalizado es demasiado largo (máx. 4000 caracteres)' })
  }
  try {
    const result = await generatePanelImage({
      preset,
      topic: String(topic || '').slice(0, 300),
      category: String(category || '').slice(0, 80),
      format,
      seed,
      customPrompt,
    })
    const { buffer, ...meta } = result
    return res.json({
      ...meta,
      imageDataUrl: `data:${result.contentType};base64,${buffer.toString('base64')}`,
    })
  } catch (err) {
    return res.status(502).json({ error: `No se pudo generar la imagen: ${err.message}` })
  }
})

// Texto del panel con el LLM del servidor (Groq primero). Sin claves en
// el navegador y sin depender de Ollama local en producción.
// Modelos del Ollama local del usuario, consultados desde el backend
// para que el navegador no choque con CORS contra localhost:11434.
studioRouter.get('/text/ollama/models', async (_req, res) => {
  try {
    const models = await listOllamaModels()
    return res.json({ models })
  } catch (err) {
    return res.status(502).json({ error: `Ollama local no responde: ${err.message}`, models: [] })
  }
})

studioRouter.post('/text/generate', async (req, res) => {
  const { prompt, model, provider } = req.body || {}
  if (!prompt || !String(prompt).trim()) {
    return res.status(400).json({ error: 'Falta el prompt' })
  }
  if (String(prompt).length > 20000) {
    return res.status(400).json({ error: 'El prompt es demasiado largo (máx. 20000 caracteres)' })
  }
  try {
    const result = await generatePanelText(String(prompt), {
      model: model ? String(model).slice(0, 120) : undefined,
      provider: provider === 'ollama' ? 'ollama' : undefined,
    })
    return res.json(result)
  } catch (err) {
    return res.status(502).json({ error: `No se pudo generar el texto: ${err.message}` })
  }
})
