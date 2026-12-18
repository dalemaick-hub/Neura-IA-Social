import { useState, useEffect, useCallback, useRef } from 'react'
import { Wand2, Sparkles, RefreshCw, PlusCircle, AlertCircle, Copy, Check, Zap, CalendarDays, Download, Film, Square, Upload } from 'lucide-react'
import { CATEGORY_OPTIONS } from '../data/initialPosts'
import {
  OPENROUTER_DEFAULT_MODELS,
  fetchLocalModels,
  generateTextDetailedWithProvider,
  generateWeeklyPlanWithProvider,
} from '../services/ollamaService'
import {
  STUDIO_FORMATS,
  STUDIO_PRESETS,
  generateStudioImage,
  loadImageElement,
} from '../services/studioService'

function getTodayFormatted() {
  const months = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']
  const now = new Date()
  const day = String(now.getDate()).padStart(2, '0')
  const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${day}`
  return {
    dayLabel: `${day} ${months[now.getMonth()]}`,
    iso,
  }
}

function wrapText(ctx, text, maxWidth) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean)
  const lines = []
  let current = ''
  for (const word of words) {
    const test = current ? `${current} ${word}` : word
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current)
      current = word
    } else {
      current = test
    }
  }
  if (current) lines.push(current)
  return lines
}

// Reduce la fuente hasta que la frase quepa en el ancho y alto reservados.
function fitHandwritten(ctx, text, { maxWidth, maxHeight, baseSize, family, weight = 700 }) {
  let size = baseSize
  while (size > 30) {
    ctx.font = `${weight} ${size}px ${family}`
    const lines = wrapText(ctx, text, maxWidth)
    if (lines.length * size * 1.08 <= maxHeight) return { size, lines }
    size -= 6
  }
  ctx.font = `${weight} ${size}px ${family}`
  return { size, lines: wrapText(ctx, text, maxWidth) }
}

const HANDWRITTEN = '"Caveat", "Segoe Script", cursive'
const WATERCOLOR_FONT = '"Patrick Hand", "Comic Sans MS", cursive'

function drawCoverImage(ctx, img, width, height, progress) {
  const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight)
    * (1 + Math.sin(progress * Math.PI) * 0.04)
  const drawW = img.naturalWidth * scale
  const drawH = img.naturalHeight * scale
  const panX = Math.cos(progress * Math.PI * 2) * (width * 0.012)
  const panY = Math.sin(progress * Math.PI * 2) * (height * 0.01)
  ctx.drawImage(img, (width - drawW) / 2 + panX, (height - drawH) / 2 + panY, drawW, drawH)
}

function drawSunsetText(ctx, width, height, quote, showSignature) {
  const ink = '#1d1410'
  const maxWidth = width * 0.54
  const { size, lines } = fitHandwritten(ctx, quote, {
    maxWidth,
    maxHeight: height * 0.34,
    baseSize: width * 0.088,
    family: HANDWRITTEN,
  })
  const lineHeight = size * 1.08
  const rightX = width * 0.96
  let y = height * 0.055 + size * 0.55

  ctx.save()
  ctx.fillStyle = ink
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = 'rgba(255, 226, 190, 0.55)'
  ctx.shadowBlur = 6
  ctx.font = `700 ${size}px ${HANDWRITTEN}`
  lines.forEach(line => {
    ctx.fillText(line, rightX, y)
    y += lineHeight
  })
  ctx.shadowBlur = 0

  // Subrayado a mano bajo la frase.
  const underlineWidth = Math.min(maxWidth, ctx.measureText(lines[lines.length - 1] || '').width + 30)
  ctx.strokeStyle = ink
  ctx.lineWidth = Math.max(4, size * 0.07)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(rightX - underlineWidth, y - lineHeight * 0.32)
  ctx.quadraticCurveTo(rightX - underlineWidth / 2, y - lineHeight * 0.2, rightX, y - lineHeight * 0.38)
  ctx.stroke()

  if (showSignature) {
    const sigSize = size * 0.72
    ctx.font = `700 ${sigSize}px ${HANDWRITTEN}`
    ctx.fillText('♔', rightX - sigSize * 1.5, y + sigSize * 0.75)
    ctx.fillText('- Dalemaick -', rightX, y + sigSize * 1.45)
  }

  // Etiqueta de Luna a la izquierda, como en el ejemplo.
  ctx.save()
  ctx.translate(width * 0.075, height * 0.34)
  ctx.rotate(-0.06)
  ctx.textAlign = 'left'
  ctx.font = `700 ${width * 0.052}px ${HANDWRITTEN}`
  ctx.fillText('Luna 🐾', 0, 0)
  ctx.font = `700 ${width * 0.045}px ${HANDWRITTEN}`
  ctx.fillText('♡', width * 0.02, width * 0.055)
  ctx.restore()
  ctx.restore()
}

function drawWatercolorText(ctx, width, height, quote, showSignature) {
  const ink = '#20242b'
  const { size, lines } = fitHandwritten(ctx, quote, {
    maxWidth: width * 0.84,
    maxHeight: height * 0.27,
    baseSize: width * 0.072,
    family: WATERCOLOR_FONT,
    weight: 400,
  })
  const lineHeight = size * 1.22
  let y = height * 0.045 + size * 0.6

  ctx.save()
  ctx.fillStyle = ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `400 ${size}px ${WATERCOLOR_FONT}`
  lines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, y)
    if (idx === lines.length - 1) {
      const lineWidth = Math.min(width * 0.7, ctx.measureText(line).width)
      ctx.strokeStyle = ink
      ctx.lineWidth = Math.max(3, size * 0.055)
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(width / 2 - lineWidth / 2, y + size * 0.48)
      ctx.quadraticCurveTo(width / 2, y + size * 0.56, width / 2 + lineWidth / 2, y + size * 0.44)
      ctx.stroke()
    }
    y += lineHeight
  })

  if (showSignature) {
    ctx.textAlign = 'right'
    ctx.font = `700 ${width * 0.045}px ${HANDWRITTEN}`
    ctx.fillText('- Dalemaick -', width * 0.95, height * 0.965)
  }
  ctx.restore()
}

function drawNightText(ctx, width, height, quote, showSignature) {
  const grad = ctx.createLinearGradient(0, 0, 0, height * 0.36)
  grad.addColorStop(0, 'rgba(7, 6, 16, 0.86)')
  grad.addColorStop(1, 'rgba(7, 6, 16, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, width, height * 0.36)

  const { size, lines } = fitHandwritten(ctx, quote, {
    maxWidth: width * 0.8,
    maxHeight: height * 0.26,
    baseSize: width * 0.082,
    family: HANDWRITTEN,
  })
  const lineHeight = size * 1.12
  const startY = height * 0.16 - ((lines.length - 1) * lineHeight) / 2

  ctx.save()
  ctx.fillStyle = '#f8f7ff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `700 ${size}px ${HANDWRITTEN}`
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)'
  ctx.shadowBlur = 14
  lines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, startY + idx * lineHeight)
  })
  ctx.shadowBlur = 0
  ctx.fillStyle = 'rgba(216, 208, 255, 0.9)'
  ctx.font = `700 ${width * 0.04}px ${HANDWRITTEN}`
  ctx.fillText(showSignature ? '@taviis21 · Luna · - Dalemaick -' : '@taviis21 · Luna', width / 2, height - height * 0.035)
  ctx.restore()
}

function drawComposedFrame(ctx, baseImg, refImg, width, height, quote, options = {}) {
  const { preset = 'dalemaick-luna', showSignature = true, progress = 0, rainOffset = 0 } = options
  ctx.save()

  if (baseImg) {
    drawCoverImage(ctx, baseImg, width, height, progress)
  } else if (preset === 'calavera-acuarela') {
    ctx.fillStyle = '#f7f3ea'
    ctx.fillRect(0, 0, width, height)
  } else if (preset === 'dalemaick-luna') {
    const bg = ctx.createLinearGradient(0, 0, 0, height)
    bg.addColorStop(0, '#f2a65a')
    bg.addColorStop(0.6, '#d96f4e')
    bg.addColorStop(1, '#4a2c3d')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)
  } else {
    const bg = ctx.createLinearGradient(0, 0, 0, height)
    bg.addColorStop(0, '#070913')
    bg.addColorStop(0.55, '#131630')
    bg.addColorStop(1, '#23143d')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)
  }

  // Foto de referencia de Luna: solo en la viñeta nocturna, donde no
  // compite con la ilustración principal.
  if (refImg && preset === 'luna-nocturna') {
    const badgeSize = width * 0.14
    const bx = width * 0.035
    const by = height - badgeSize - height * 0.07
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(bx, by, badgeSize, badgeSize, 20)
    ctx.clip()
    ctx.drawImage(refImg, bx, by, badgeSize, badgeSize)
    ctx.restore()
    ctx.strokeStyle = 'rgba(138, 92, 246, 0.85)'
    ctx.lineWidth = 3
    ctx.strokeRect(bx, by, badgeSize, badgeSize)
  }

  if (preset === 'luna-nocturna') {
    const glowPulse = 0.14 + Math.sin(progress * Math.PI * 2) * 0.06
    const radial = ctx.createRadialGradient(width * 0.5, height * 0.68, 30, width * 0.5, height * 0.68, width * 0.55)
    radial.addColorStop(0, `rgba(255, 198, 109, ${glowPulse})`)
    radial.addColorStop(0.5, `rgba(124, 58, 237, ${glowPulse * 0.7})`)
    radial.addColorStop(1, 'rgba(7, 9, 19, 0)')
    ctx.fillStyle = radial
    ctx.fillRect(0, 0, width, height)

    if (rainOffset > 0) {
      ctx.strokeStyle = 'rgba(210, 224, 255, 0.24)'
      ctx.lineWidth = 2
      for (let i = 0; i < 60; i += 1) {
        const rx = ((i * 197 + rainOffset * 0.35) % (width + 80)) - 40
        const ry = ((i * 311 + rainOffset * 2.5) % (height + 120)) - 60
        ctx.beginPath()
        ctx.moveTo(rx, ry)
        ctx.lineTo(rx - 7, ry + 28)
        ctx.stroke()
      }
    }
  }

  const cleanQuote = (quote || 'a veces no hace falta ruido, solo ir por lo que importa.').trim()
  if (preset === 'calavera-acuarela') drawWatercolorText(ctx, width, height, cleanQuote, showSignature)
  else if (preset === 'luna-nocturna') drawNightText(ctx, width, height, cleanQuote, showSignature)
  else drawSunsetText(ctx, width, height, cleanQuote, showSignature)

  ctx.restore()
}

async function ensureHandwrittenFonts() {
  if (!document.fonts?.load) return
  try {
    await Promise.all([
      document.fonts.load('700 80px Caveat'),
      document.fonts.load('400 60px "Patrick Hand"'),
    ])
  } catch {
    // Sin red se usa la fuente manuscrita del sistema (fallback en CSS canvas).
  }
}

const PRESET_PROMPT_HINTS = {
  'dalemaick-luna': 'frase emotiva y esperanzadora de máximo 16 palabras, estilo dedicatoria de fin de año, sin comillas',
  'calavera-acuarela': 'frase corta con humor tierno de máximo 14 palabras, estilo meme navideño o de temporada, sin comillas',
  'luna-nocturna': 'una sola frase corta en minúsculas de máximo 11 palabras, íntima y directa',
}

export function AiStudioPanel({ onSaveToLibrary, onSaveBatchToLibrary, onGoToCalendar }) {
  // En su computador arranca con su Ollama local; desplegado, con el servidor.
  const [provider, setProvider] = useState(() => (
    /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname) ? 'ollama' : 'server'
  ))
  const [models, setModels] = useState([])
  const [selectedModel, setSelectedModel] = useState('')
  const [openRouterModel, setOpenRouterModel] = useState(OPENROUTER_DEFAULT_MODELS[0])
  const [statusMsg, setStatusMsg] = useState('Servidor IA listo: texto con Groq e imagen generada en servidor')
  const [isOffline, setIsOffline] = useState(false)
  const [preset, setPreset] = useState('dalemaick-luna')
  const [format, setFormat] = useState('4:5')
  const [category, setCategory] = useState('Reflexiones')
  const [topic, setTopic] = useState('')
  const [customQuote, setCustomQuote] = useState('')
  const [showSignature, setShowSignature] = useState(true)
  const [referenceImageUrl, setReferenceImageUrl] = useState('')
  const [referenceImageEl, setReferenceImageEl] = useState(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [generationStage, setGenerationStage] = useState('')
  const [warnings, setWarnings] = useState([])
  const [generationError, setGenerationError] = useState('')
  const [resultMeta, setResultMeta] = useState(null)
  const [isRenderingVideo, setIsRenderingVideo] = useState(false)
  const [isAutoPiloting, setIsAutoPiloting] = useState(false)
  const [autopilotProgress, setAutopilotProgress] = useState('')
  const [autopilotDoneCount, setAutopilotDoneCount] = useState(0)
  const [resultText, setResultText] = useState('')
  const [finalCardDataUrl, setFinalCardDataUrl] = useState('')
  const [videoDownloadUrl, setVideoDownloadUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const [savedNotice, setSavedNotice] = useState(false)

  const lastSceneRef = useRef({ img: null, quote: '', preset: 'dalemaick-luna', format: '4:5', showSignature: true })
  const abortControllerRef = useRef(null)

  useEffect(() => {
    return () => {
      if (videoDownloadUrl && videoDownloadUrl.startsWith('blob:')) URL.revokeObjectURL(videoDownloadUrl)
      if (referenceImageUrl && referenceImageUrl.startsWith('blob:')) URL.revokeObjectURL(referenceImageUrl)
    }
  }, [videoDownloadUrl, referenceImageUrl])

  const syncProviderState = useCallback(async (activeProvider, cancelledRef = { current: false }) => {
    if (activeProvider === 'server') {
      if (cancelledRef.current) return
      setIsOffline(false)
      setStatusMsg('Servidor IA: Groq para el texto e imagen generada en servidor (puede tardar 30-90s)')
      return
    }
    if (activeProvider === 'openrouter') {
      if (cancelledRef.current) return
      setIsOffline(false)
      setStatusMsg('OpenRouter configurado vía backend (/api/openrouter)')
      return
    }
    try {
      const list = await fetchLocalModels()
      if (cancelledRef.current) return
      setModels(list)
      setIsOffline(false)
      if (list.length > 0) {
        setSelectedModel(prev => {
          if (prev && list.includes(prev)) return prev
          return list.find(m => m.includes('gemma4')) || list.find(m => m.includes('qwen')) || list[0]
        })
        setStatusMsg(`${list.length} modelo(s) local(es) listo(s) en Ollama`)
      } else {
        setStatusMsg('Ollama activo, pero sin modelos descargados.')
      }
    } catch {
      if (cancelledRef.current) return
      setIsOffline(true)
      setStatusMsg('Ollama no detectado en localhost:11434. Usa «Servidor IA (Groq)» si estás en producción.')
    }
  }, [])

  useEffect(() => {
    const cancelledRef = { current: false }
    Promise.resolve().then(() => {
      if (!cancelledRef.current) syncProviderState(provider, cancelledRef)
    })
    return () => { cancelledRef.current = true }
  }, [provider, syncProviderState])

  const loadModels = useCallback(() => {
    setStatusMsg(provider === 'ollama' ? 'Conectando con Ollama local...' : 'Comprobando servidor IA...')
    syncProviderState(provider)
  }, [provider, syncProviderState])

  function handleReferenceFileChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (referenceImageUrl && referenceImageUrl.startsWith('blob:')) URL.revokeObjectURL(referenceImageUrl)
    const objUrl = URL.createObjectURL(file)
    setReferenceImageUrl(objUrl)
    const img = new Image()
    img.onload = () => setReferenceImageEl(img)
    img.src = objUrl
  }

  function handleCancelGeneration() {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
    setIsGenerating(false)
    setIsAutoPiloting(false)
    setAutopilotProgress('')
    setGenerationStage('')
  }

  const runGeneration = useCallback(async () => {
    if (abortControllerRef.current) abortControllerRef.current.abort()
    const controller = new AbortController()
    abortControllerRef.current = controller

    setIsGenerating(true)
    setSavedNotice(false)
    setWarnings([])
    setGenerationError('')
    setResultMeta(null)
    if (videoDownloadUrl && videoDownloadUrl.startsWith('blob:')) URL.revokeObjectURL(videoDownloadUrl)
    setVideoDownloadUrl('')

    const collectedWarnings = []
    try {
      const cleanTopic = topic.trim() || `una reflexión sobre ${category.toLowerCase()}`
      const seed = Math.floor(Math.random() * 900000) + 100000
      const fmt = STUDIO_FORMATS.find(f => f.id === format) || STUDIO_FORMATS[1]

      // 1) Texto: frase (si no la escribió el usuario), copy y hashtags.
      setGenerationStage('Generando la frase con IA...')
      let quote = customQuote.trim()
      let fullCaption = ''
      const activeModel = provider === 'openrouter' ? openRouterModel : provider === 'ollama' ? selectedModel : ''
      try {
        const prompt = `Eres el creador de contenido de @taviis21 (marca NEURA SOCIAL, mascota Luna, firma Dalemaick).
Genera una pieza en español sobre "${cleanTopic}" (${category}), estilo visual ${preset}.
Responde ÚNICAMENTE con este formato exacto:
FRASE_IMAGEN: (${PRESET_PROMPT_HINTS[preset] || PRESET_PROMPT_HINTS['dalemaick-luna']})
COPY: (2 líneas breves para la descripción de Instagram)
HASHTAGS: (5 hashtags relevantes en español)`
        const detailed = await generateTextDetailedWithProvider({
          provider,
          model: activeModel,
          prompt,
          signal: controller.signal,
        })
        if (detailed.source === 'fallback') {
          collectedWarnings.push(detailed.warning || 'La frase es de respaldo local, no de la IA.')
        }
        const lines = detailed.text.split('\n').map(l => l.trim()).filter(Boolean)
        if (!quote) {
          const quoteLine = lines.find(l => l.toUpperCase().startsWith('FRASE_IMAGEN:'))
          if (quoteLine) quote = quoteLine.replace(/^FRASE_IMAGEN:\s*/i, '').replace(/^["']|["']$/g, '')
        }
        const copyLine = lines.find(l => l.toUpperCase().startsWith('COPY:'))
        const hashLine = lines.find(l => l.toUpperCase().startsWith('HASHTAGS:'))
        const cleanCopy = copyLine ? copyLine.replace(/^COPY:\s*/i, '') : quote
        const cleanHash = hashLine ? hashLine.replace(/^HASHTAGS:\s*/i, '') : '#neurasocial #taviis21 #luna #reflexiones'
        fullCaption = `${cleanCopy}\n\n${cleanHash}`
      } catch (err) {
        if (err?.name === 'AbortError') return
        collectedWarnings.push(`Texto IA no disponible (${err.message}). Se usa frase de respaldo; puedes escribir la tuya y reintentar.`)
      }
      if (!quote) quote = 'a veces no hace falta ruido, solo ir por lo que importa.'
      if (!fullCaption) fullCaption = `${quote}\n\n#neurasocial #taviis21 #luna #reflexiones`

      // 2) Imagen en servidor con timeout amplio y cadena de proveedores.
      setGenerationStage('Generando la ilustración en servidor... puede tardar 30-90 segundos, no cierres la pestaña.')
      const imageResult = await generateStudioImage({
        preset,
        topic: cleanTopic,
        category,
        format,
        seed,
        signal: controller.signal,
      })
      if (imageResult.source === 'local') {
        collectedWarnings.push(imageResult.warning || 'La imagen es un fondo local de respaldo, no una ilustración IA.')
      } else if (imageResult.warning) {
        collectedWarnings.push(imageResult.warning)
      }

      // 3) Composición en canvas: frase manuscrita y firma sobre la imagen.
      setGenerationStage('Componiendo la frase manuscrita sobre la imagen...')
      await ensureHandwrittenFonts()
      const imgEl = await loadImageElement(imageResult.imageDataUrl)
      lastSceneRef.current = { img: imgEl, quote, preset, format, showSignature }

      const canvas = document.createElement('canvas')
      canvas.width = fmt.width
      canvas.height = fmt.height
      const ctx = canvas.getContext('2d')
      drawComposedFrame(ctx, imgEl, referenceImageEl, canvas.width, canvas.height, quote, {
        preset,
        showSignature,
        progress: 0.25,
      })

      setFinalCardDataUrl(canvas.toDataURL('image/jpeg', 0.92))
      setResultText(fullCaption)
      setResultMeta({
        provider: imageResult.provider,
        source: imageResult.source,
        preset,
        format,
      })
      setWarnings(collectedWarnings)
      setStatusMsg(imageResult.source === 'local'
        ? 'Pieza compuesta con fondo local de respaldo (la IA de imagen no respondió)'
        : `Ilustración generada con ${imageResult.provider} en servidor`)
    } catch (err) {
      if (err?.name === 'AbortError') return
      setGenerationError(err.message || 'No se pudo generar la pieza')
      setWarnings(collectedWarnings)
    } finally {
      setIsGenerating(false)
      setGenerationStage('')
      abortControllerRef.current = null
    }
  }, [provider, openRouterModel, selectedModel, referenceImageEl, videoDownloadUrl, topic, category, preset, format, customQuote, showSignature])

  async function handleExportAnimatedVideo() {
    if (isRenderingVideo || typeof MediaRecorder === 'undefined') return
    setIsRenderingVideo(true)
    try {
      if (videoDownloadUrl && videoDownloadUrl.startsWith('blob:')) {
        URL.revokeObjectURL(videoDownloadUrl)
        setVideoDownloadUrl('')
      }
      await ensureHandwrittenFonts()
      const { img, quote, preset: scenePreset, format: sceneFormat, showSignature: sceneSignature } = lastSceneRef.current
      const fmt = STUDIO_FORMATS.find(f => f.id === sceneFormat) || STUDIO_FORMATS[1]
      const canvas = document.createElement('canvas')
      canvas.width = 720
      canvas.height = Math.round(720 * fmt.height / fmt.width)
      const ctx = canvas.getContext('2d')

      const stream = canvas.captureStream(30)
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm'
      const recorder = new MediaRecorder(stream, { mimeType })
      const chunks = []
      recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data) }
      const stopped = new Promise(resolve => { recorder.onstop = resolve })
      recorder.start()

      const durationMs = 5000
      const startTime = performance.now()
      await new Promise(resolve => {
        function step(now) {
          const elapsed = now - startTime
          const progress = Math.min(elapsed / durationMs, 1)
          drawComposedFrame(ctx, img, referenceImageEl, canvas.width, canvas.height, quote, {
            preset: scenePreset,
            showSignature: sceneSignature,
            progress,
            rainOffset: elapsed * 0.25,
          })
          if (elapsed < durationMs) requestAnimationFrame(step)
          else resolve()
        }
        requestAnimationFrame(step)
      })

      recorder.stop()
      await stopped
      const blob = new Blob(chunks, { type: 'video/webm' })
      setVideoDownloadUrl(URL.createObjectURL(blob))
    } finally {
      setIsRenderingVideo(false)
    }
  }

  async function handleGenerateClick(e) {
    e.preventDefault()
    if (isGenerating || isAutoPiloting) return
    await runGeneration()
  }

  async function handleWeeklyAutopilot() {
    if (isAutoPiloting || isGenerating) return
    const controller = new AbortController()
    abortControllerRef.current = controller
    setIsAutoPiloting(true)
    setAutopilotDoneCount(0)
    setAutopilotProgress('Iniciando planificación de 7 días...')
    try {
      const activeModel = provider === 'openrouter' ? openRouterModel : provider === 'ollama' ? selectedModel : ''
      const weekItems = await generateWeeklyPlanWithProvider({
        provider,
        model: activeModel,
        focusTopic: topic,
        hasReference: Boolean(referenceImageEl),
        signal: controller.signal,
        onProgress: (done, total, item) => {
          setAutopilotProgress(`Generando ${done}/${total}: ${item?.date || ''}`)
        },
      })
      onSaveBatchToLibrary(weekItems)
      setAutopilotDoneCount(weekItems.length)
      setAutopilotProgress('')
    } catch (err) {
      setResultText(`Error en Autopiloto IA: ${err.message}`)
      setAutopilotProgress('')
    } finally {
      setIsAutoPiloting(false)
      abortControllerRef.current = null
    }
  }

  function handleCopyResult() {
    if (!resultText) return
    navigator.clipboard.writeText(resultText)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function handleSaveDraft() {
    if (!resultText && !finalCardDataUrl) return
    const today = getTodayFormatted()
    const firstLine = resultText.split('\n')[0]?.slice(0, 70) || `Luna · ${category}`
    const hashMatch = resultText.match(/#[^\n]+/)
    onSaveToLibrary({
      id: Date.now(),
      title: firstLine,
      type: format === '9:16' ? 'Reel' : 'Imagen',
      category,
      status: 'Preparado',
      date: today.dayLabel,
      scheduledDate: today.iso,
      color: format === '9:16' ? 'blue' : 'purple',
      imageUrl: finalCardDataUrl || '',
      copy: resultText,
      hashtags: hashMatch ? hashMatch[0] : '#neurasocial #taviis21 #luna',
      script: format === '9:16' ? resultText : '',
    })
    setSavedNotice(true)
  }

  const selectedPreset = STUDIO_PRESETS.find(p => p.id === preset)

  return (
    <div className="panel page-panel ai-studio-panel">
      <div className="ai-status-bar">
        <span className={`ai-dot ${isOffline ? 'offline' : 'online'}`} />
        <small>{generationStage || statusMsg}</small>
        <button type="button" className="icon-action" title="Refrescar proveedor/modelos" onClick={loadModels}>
          <RefreshCw size={14} />
        </button>
      </div>

      {isOffline && provider === 'ollama' && (
        <div className="ai-warning-box">
          <AlertCircle size={16} />
          <span>Ollama no está activo en localhost:11434. En producción usa «Servidor IA (Groq)».</span>
        </div>
      )}

      {warnings.map((warning, idx) => (
        <div className="ai-warning-box" key={`${idx}-${warning.slice(0, 24)}`}>
          <AlertCircle size={16} />
          <span>{warning}</span>
        </div>
      ))}

      {generationError && (
        <div className="ai-warning-box">
          <AlertCircle size={16} />
          <span style={{ flex: 1 }}>No se pudo generar: {generationError}</span>
          <button type="button" className="secondary-button compact-btn" disabled={isGenerating} onClick={runGeneration}>
            <RefreshCw size={13} /> Reintentar
          </button>
        </div>
      )}

      <div className="autopilot-banner">
        <div>
          <div className="eyebrow" style={{ marginBottom: 4 }}><Zap size={13} /> MODO PILOTO AUTOMÁTICO</div>
          <strong>Generar y programar semana completa (7 días)</strong>
          <p>Crea 4 publicaciones y 3 Reels variados con fechas dinámicas desde hoy en tu calendario, con respaldo por publicación.</p>
          {autopilotProgress && <small style={{ display: 'block', marginTop: 6 }}>{autopilotProgress}</small>}
        </div>
        <div className="row-actions">
          <button
            type="button"
            className="primary-button autopilot-btn"
            disabled={isAutoPiloting || isGenerating}
            onClick={handleWeeklyAutopilot}
          >
            <Zap size={16} />
            {isAutoPiloting ? 'Planificando 7 días...' : 'Autopiloto IA (7 días)'}
          </button>
          {(isGenerating || isAutoPiloting) && (
            <button type="button" className="secondary-button compact-btn" onClick={handleCancelGeneration}>
              <Square size={13} /> Cancelar
            </button>
          )}
        </div>
      </div>

      {autopilotDoneCount > 0 && (
        <div className="autopilot-success-box">
          <span>✨ ¡Listo! Se han creado y programado <strong>{autopilotDoneCount} contenidos</strong> con Luna en estado Preparado.</span>
          <button type="button" className="secondary-button compact-btn" onClick={onGoToCalendar}>
            <CalendarDays size={14} /> Ver en Calendario
          </button>
        </div>
      )}

      <form className="ai-form" onSubmit={handleGenerateClick}>
        <div className="ai-form-grid">
          <label className="field-group">
            <span>Proveedor IA (NEURA AI ENGINE)</span>
            <select className="post-select" value={provider} onChange={e => setProvider(e.target.value)}>
              <option value="server">Servidor IA (Groq, recomendado)</option>
              <option value="openrouter">OpenRouter (vía backend seguro)</option>
              <option value="ollama">Ollama (solo local)</option>
            </select>
          </label>

          {provider === 'server' && (
            <label className="field-group">
              <span>Modelo de texto</span>
              <input type="text" className="post-input" value="Groq en servidor (automático)" disabled readOnly />
            </label>
          )}
          {provider === 'ollama' && (
            <label className="field-group">
              <span>Modelo local (Ollama)</span>
              <select
                className="post-select"
                value={selectedModel}
                onChange={e => setSelectedModel(e.target.value)}
                disabled={models.length === 0}
              >
                {models.length === 0
                  ? <option value="">Sin modelos detectados (respaldo activo)</option>
                  : models.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
          )}
          {provider === 'openrouter' && (
            <label className="field-group">
              <span>Modelo OpenRouter</span>
              <input
                type="text"
                className="post-input"
                value={openRouterModel}
                onChange={e => setOpenRouterModel(e.target.value)}
                placeholder="openrouter/free"
              />
            </label>
          )}

          <label className="field-group">
            <span>Estilo de imagen</span>
            <select className="post-select" value={preset} onChange={e => setPreset(e.target.value)}>
              {STUDIO_PRESETS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
            {selectedPreset && <small style={{ color: '#9c96b3' }}>{selectedPreset.description}</small>}
          </label>

          <label className="field-group">
            <span>Formato</span>
            <select className="post-select" value={format} onChange={e => setFormat(e.target.value)}>
              {STUDIO_FORMATS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
          </label>
        </div>

        <div className="ai-form-grid">
          <label className="field-group">
            <span>Categoría</span>
            <select className="post-select" value={category} onChange={e => setCategory(e.target.value)}>
              {CATEGORY_OPTIONS.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>

          <label className="field-group">
            <span>Referencia visual de Luna (opcional, viñeta nocturna)</span>
            <span className="secondary-button compact-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <Upload size={13} /> {referenceImageUrl ? 'Cambiar foto de Luna' : 'Subir referencia de Luna'}
              <input type="file" accept="image/*" onChange={handleReferenceFileChange} style={{ display: 'none' }} />
            </span>
          </label>
        </div>

        <label className="field-group">
          <span>Enfoque o temática</span>
          <input
            type="text"
            className="post-input"
            placeholder="Ej: ser fuertes este año y felices el próximo, disciplina diaria con Luna..."
            value={topic}
            onChange={e => setTopic(e.target.value)}
          />
        </label>

        <label className="field-group">
          <span>Frase en la imagen (opcional: si la dejas vacía, la genera la IA)</span>
          <input
            type="text"
            className="post-input"
            placeholder="Ej: A los que nos tocó ser fuertes este año, que en el 2027 nos toque ser felices."
            value={customQuote}
            onChange={e => setCustomQuote(e.target.value)}
            maxLength={180}
          />
        </label>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#c9c2e6', fontSize: 12 }}>
          <input
            type="checkbox"
            checked={showSignature}
            onChange={e => setShowSignature(e.target.checked)}
          />
          Firma «- Dalemaick -» en la imagen
        </label>

        <div className="row-actions">
          <button type="submit" className="primary-button" disabled={isGenerating || isAutoPiloting}>
            <Wand2 size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {isGenerating ? (generationStage || 'Generando...') : 'Generar imagen con frase'}
          </button>
          {isGenerating && (
            <button type="button" className="secondary-button compact-btn" onClick={handleCancelGeneration}>
              <Square size={13} /> Cancelar
            </button>
          )}
        </div>
      </form>

      {(resultText || finalCardDataUrl) && (
        <div className="ai-result-box">
          <div className="ai-result-header">
            <strong>
              <Sparkles size={14} /> Propuesta lista para @taviis21
              {resultMeta && (
                <small style={{ color: '#9c96b3', fontWeight: 400 }}>
                  {' '}· {resultMeta.source === 'local' ? 'fondo local de respaldo' : `imagen IA (${resultMeta.provider})`} · {resultMeta.format}
                </small>
              )}
            </strong>
            <div className="row-actions">
              {finalCardDataUrl && (
                <a href={finalCardDataUrl} download={`dalemaick-luna-${preset}-${format.replace(':', 'x')}.jpg`} className="primary-button compact-btn" style={{ textDecoration: 'none' }}>
                  <Download size={13} /> Descargar imagen
                </a>
              )}
              {finalCardDataUrl && (
                <button type="button" className="secondary-button compact-btn" disabled={isRenderingVideo} onClick={handleExportAnimatedVideo}>
                  <Film size={13} /> {isRenderingVideo ? 'Renderizando video (5s)...' : 'Generar video animado'}
                </button>
              )}
              {videoDownloadUrl && (
                <a href={videoDownloadUrl} download="dalemaick-luna-reel.webm" className="primary-button compact-btn" style={{ textDecoration: 'none' }}>
                  <Download size={13} /> Descargar video
                </a>
              )}
              {resultText && (
                <button type="button" className="secondary-button compact-btn" onClick={handleCopyResult}>
                  {copied ? <><Check size={13} /> Copiado</> : <><Copy size={13} /> Copiar</>}
                </button>
              )}
              <button type="button" className="primary-button compact-btn" onClick={handleSaveDraft}>
                <PlusCircle size={13} /> {savedNotice ? 'Guardado en Publicaciones' : 'Guardar en Publicaciones'}
              </button>
            </div>
          </div>
          {finalCardDataUrl && (
            <div style={{ marginBottom: 12, textAlign: 'center' }}>
              <img
                src={finalCardDataUrl}
                alt="Ilustración generada con frase manuscrita"
                style={{ maxWidth: '100%', maxHeight: 520, borderRadius: 12, border: '1px solid #483878' }}
              />
            </div>
          )}
          {resultText && <pre className="ai-result-text">{resultText}</pre>}
        </div>
      )}
    </div>
  )
}
