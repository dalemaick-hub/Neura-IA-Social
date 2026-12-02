import { useState, useEffect, useCallback, useRef } from 'react'
import { Wand2, Sparkles, RefreshCw, PlusCircle, AlertCircle, Copy, Check, Zap, CalendarDays, Download, Film, Square, Upload } from 'lucide-react'
import { CATEGORY_OPTIONS } from '../data/initialPosts'
import {
  OPENROUTER_DEFAULT_MODELS,
  fetchLocalModels,
  generateTextWithProvider,
  generateWeeklyPlanWithProvider,
  buildLunaSceneUrl,
} from '../services/ollamaService'

const MODE_OPTIONS = [
  { id: 'reel', label: 'Viñeta Vertical 9:16 (Imagen + Video animado)' },
  { id: 'post', label: 'Post Cuadrado 1:1 (Imagen + Frase integrada)' },
]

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

function drawComposedFrame(ctx, baseImg, refImg, width, height, quote, isVertical, progress = 0, rainOffset = 0) {
  // Movimiento sutil de cámara (zoom y paneo suave)
  const scale = 1 + Math.sin(progress * Math.PI) * 0.04
  const panX = Math.cos(progress * Math.PI * 2) * (width * 0.015)
  const panY = Math.sin(progress * Math.PI * 2) * (height * 0.012)

  ctx.save()
  if (baseImg) {
    const drawW = width * scale
    const drawH = height * scale
    const offsetX = (width - drawW) / 2 + panX
    const offsetY = (height - drawH) / 2 + panY
    ctx.drawImage(baseImg, offsetX, offsetY, drawW, drawH)
  } else {
    const bg = ctx.createLinearGradient(0, 0, 0, height)
    bg.addColorStop(0, '#070913')
    bg.addColorStop(0.55, '#131630')
    bg.addColorStop(1, '#23143d')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)
  }

  // Foto de referencia de Luna (esquina inferior izquierda con halo sutil)
  if (refImg) {
    const badgeSize = isVertical ? 148 : 124
    const bx = 36
    const by = height - badgeSize - 68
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

  // Iluminación dinámica y reflejos cálidos/violetas
  const glowPulse = 0.14 + Math.sin(progress * Math.PI * 2) * 0.06
  const radial = ctx.createRadialGradient(
    width * 0.5,
    height * 0.68,
    30,
    width * 0.5,
    height * 0.68,
    width * 0.55
  )
  radial.addColorStop(0, `rgba(255, 198, 109, ${glowPulse})`)
  radial.addColorStop(0.5, `rgba(124, 58, 237, ${glowPulse * 0.7})`)
  radial.addColorStop(1, 'rgba(7, 9, 19, 0)')
  ctx.fillStyle = radial
  ctx.fillRect(0, 0, width, height)

  // Lluvia con movimiento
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

  // Degradado superior para legibilidad de frase
  const grad = ctx.createLinearGradient(0, 0, 0, height * 0.36)
  grad.addColorStop(0, 'rgba(7, 6, 16, 0.86)')
  grad.addColorStop(1, 'rgba(7, 6, 16, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, width, height * 0.36)

  const cleanQuote = (quote || 'a veces no hace falta ruido, solo ir por lo que importa.').trim()
  ctx.fillStyle = '#f8f7ff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const fontSize = isVertical ? 48 : 42
  ctx.font = `italic 600 ${fontSize}px "Segoe UI", system-ui, sans-serif`

  const maxWidth = width * 0.78
  const words = cleanQuote.split(/\s+/)
  const lines = []
  let currentLine = ''

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word
    if (ctx.measureText(testLine).width > maxWidth && currentLine) {
      lines.push(currentLine)
      currentLine = word
    } else {
      currentLine = testLine
    }
  }
  if (currentLine) lines.push(currentLine)

  const lineHeight = fontSize * 1.32
  const startY = (isVertical ? height * 0.17 : height * 0.16) - ((lines.length - 1) * lineHeight) / 2

  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)'
  ctx.shadowBlur = 14
  lines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, startY + idx * lineHeight)
  })
  ctx.shadowBlur = 0

  ctx.fillStyle = 'rgba(216, 208, 255, 0.82)'
  ctx.font = '500 24px "Segoe UI", system-ui, sans-serif'
  ctx.fillText('@taviis21 · Luna', width / 2, height - 42)
  ctx.restore()
}

function loadImageWithTimeout(url, timeoutMs = 5000) {
  if (!url) return Promise.resolve(null)
  return new Promise((resolve) => {
    let settled = false
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true
        resolve(null)
      }
    }, timeoutMs)

    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      if (!settled) {
        settled = true
        clearTimeout(timer)
        resolve(img)
      }
    }
    img.onerror = () => {
      if (!settled) {
        settled = true
        clearTimeout(timer)
        resolve(null)
      }
    }
    img.src = url
  })
}

export function AiStudioPanel({ onSaveToLibrary, onSaveBatchToLibrary, onGoToCalendar }) {
  const [provider, setProvider] = useState('ollama')
  const [models, setModels] = useState([])
  const [selectedModel, setSelectedModel] = useState('')
  const [openRouterModel, setOpenRouterModel] = useState(OPENROUTER_DEFAULT_MODELS[0])
  const [statusMsg, setStatusMsg] = useState('Listo para generar contenido con Luna')
  const [isOffline, setIsOffline] = useState(false)
  const [mode, setMode] = useState('reel')
  const [category, setCategory] = useState('Reflexiones')
  const [topic, setTopic] = useState('')
  const [referenceImageUrl, setReferenceImageUrl] = useState('')
  const [referenceImageEl, setReferenceImageEl] = useState(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [isRenderingVideo, setIsRenderingVideo] = useState(false)
  const [isAutoPiloting, setIsAutoPiloting] = useState(false)
  const [autopilotProgress, setAutopilotProgress] = useState('')
  const [autopilotDoneCount, setAutopilotDoneCount] = useState(0)
  const [resultText, setResultText] = useState('')
  const [finalCardDataUrl, setFinalCardDataUrl] = useState('')
  const [videoDownloadUrl, setVideoDownloadUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const [savedNotice, setSavedNotice] = useState(false)

  const lastSceneRef = useRef({ img: null, quote: '', isVertical: true })
  const abortControllerRef = useRef(null)

  // Liberar URLs de objeto temporales para evitar fugas de memoria
  useEffect(() => {
    return () => {
      if (videoDownloadUrl && videoDownloadUrl.startsWith('blob:')) {
        URL.revokeObjectURL(videoDownloadUrl)
      }
      if (referenceImageUrl && referenceImageUrl.startsWith('blob:')) {
        URL.revokeObjectURL(referenceImageUrl)
      }
    }
  }, [videoDownloadUrl, referenceImageUrl])

  const syncProviderState = useCallback(async (activeProvider, cancelledRef = { current: false }) => {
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
      setStatusMsg('Ollama no detectado en localhost:11434 (puedes usar OpenRouter o respaldo local).')
    }
  }, [])

  useEffect(() => {
    const cancelledRef = { current: false }
    Promise.resolve().then(() => {
      if (!cancelledRef.current) {
        syncProviderState(provider, cancelledRef)
      }
    })
    return () => {
      cancelledRef.current = true
    }
  }, [provider, syncProviderState])

  const loadModels = useCallback(() => {
    setStatusMsg(provider === 'openrouter'
      ? 'Comprobando backend de OpenRouter...'
      : 'Conectando con Ollama local...')
    syncProviderState(provider)
  }, [provider, syncProviderState])

  function handleReferenceFileChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (referenceImageUrl && referenceImageUrl.startsWith('blob:')) {
      URL.revokeObjectURL(referenceImageUrl)
    }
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
  }

  const runGeneration = useCallback(async (currentMode, currentCategory, currentTopic) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    const controller = new AbortController()
    abortControllerRef.current = controller

    setIsGenerating(true)
    setSavedNotice(false)
    if (videoDownloadUrl && videoDownloadUrl.startsWith('blob:')) {
      URL.revokeObjectURL(videoDownloadUrl)
    }
    setVideoDownloadUrl('')

    try {
      const cleanTopic = currentTopic.trim() || `una reflexión nocturna sobre ${currentCategory.toLowerCase()}`
      const seed = Math.floor(Math.random() * 900000) + 100000
      const isVertical = currentMode === 'reel'
      const sceneUrl = buildLunaSceneUrl(cleanTopic, currentCategory, isVertical, seed, Boolean(referenceImageEl))

      let quote = 'a veces no hace falta ruido, solo ir por lo que importa.'
      let fullCaption = `${quote}\n\n#neurasocial #taviis21 #luna #reflexiones #noche #disciplina`

      const activeModel = provider === 'openrouter' ? openRouterModel : selectedModel
      if (activeModel) {
        try {
          const prompt = `Eres el creador de contenido de @taviis21 (marca NEURA SOCIAL, mascota Luna).
Genera una pieza estilo viñeta nocturna minimalista y emotiva en español sobre "${cleanTopic}" (${currentCategory}).
Responde ÚNICAMENTE con este formato exacto:
FRASE_IMAGEN: (una sola frase corta en minúsculas de máximo 11 palabras, íntima y directa, ejemplo: "solo por ir a buscarte.")
COPY: (2 líneas breves para la descripción de Instagram)
HASHTAGS: (5 hashtags relevantes en español)`

          const raw = await generateTextWithProvider({
            provider,
            model: activeModel,
            prompt,
            signal: controller.signal,
          })
          const lines = raw.split('\n').map(l => l.trim()).filter(Boolean)
          const quoteLine = lines.find(l => l.toUpperCase().startsWith('FRASE_IMAGEN:'))
          if (quoteLine) {
            quote = quoteLine.replace(/^FRASE_IMAGEN:\s*/i, '').replace(/^["']|["']$/g, '')
          }
          const copyLine = lines.find(l => l.toUpperCase().startsWith('COPY:'))
          const hashLine = lines.find(l => l.toUpperCase().startsWith('HASHTAGS:'))
          const cleanCopy = copyLine ? copyLine.replace(/^COPY:\s*/i, '') : quote
          const cleanHash = hashLine ? hashLine.replace(/^HASHTAGS:\s*/i, '') : '#neurasocial #taviis21 #luna #reflexiones'
          fullCaption = `${cleanCopy}\n\n${cleanHash}`
        } catch (err) {
          if (err?.name === 'AbortError') return
        }
      }

      const imgEl = await loadImageWithTimeout(sceneUrl, 5000)
      lastSceneRef.current = { img: imgEl, quote, isVertical }

      const canvas = document.createElement('canvas')
      canvas.width = 1080
      canvas.height = isVertical ? 1920 : 1080
      const ctx = canvas.getContext('2d')
      drawComposedFrame(ctx, imgEl, referenceImageEl, canvas.width, canvas.height, quote, isVertical, 0.25, 0)

      setFinalCardDataUrl(canvas.toDataURL('image/jpeg', 0.92))
      setResultText(fullCaption)
    } finally {
      setIsGenerating(false)
      abortControllerRef.current = null
    }
  }, [provider, openRouterModel, selectedModel, referenceImageEl, videoDownloadUrl])

  async function handleExportAnimatedVideo() {
    if (isRenderingVideo || typeof MediaRecorder === 'undefined') return
    setIsRenderingVideo(true)
    try {
      if (videoDownloadUrl && videoDownloadUrl.startsWith('blob:')) {
        URL.revokeObjectURL(videoDownloadUrl)
        setVideoDownloadUrl('')
      }
      const { img, quote, isVertical } = lastSceneRef.current
      const canvas = document.createElement('canvas')
      canvas.width = 720
      canvas.height = isVertical ? 1280 : 720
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
          drawComposedFrame(ctx, img, referenceImageEl, canvas.width, canvas.height, quote, isVertical, progress, elapsed * 0.25)
          if (elapsed < durationMs) {
            requestAnimationFrame(step)
          } else {
            resolve()
          }
        }
        requestAnimationFrame(step)
      })

      recorder.stop()
      await stopped
      const blob = new Blob(chunks, { type: 'video/webm' })
      const url = URL.createObjectURL(blob)
      setVideoDownloadUrl(url)
    } finally {
      setIsRenderingVideo(false)
    }
  }

  async function handleGenerateClick(e) {
    e.preventDefault()
    if (isGenerating || isAutoPiloting) return
    await runGeneration(mode, category, topic)
  }

  async function handleWeeklyAutopilot() {
    if (isAutoPiloting || isGenerating) return
    const controller = new AbortController()
    abortControllerRef.current = controller

    setIsAutoPiloting(true)
    setAutopilotDoneCount(0)
    setAutopilotProgress('Iniciando planificación de 7 días...')
    try {
      const activeModel = provider === 'openrouter' ? openRouterModel : selectedModel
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
      type: mode === 'reel' ? 'Reel' : 'Imagen',
      category,
      status: 'Preparado',
      date: today.dayLabel,
      scheduledDate: today.iso,
      color: mode === 'reel' ? 'blue' : 'purple',
      imageUrl: finalCardDataUrl || '',
      copy: resultText,
      hashtags: hashMatch ? hashMatch[0] : '#neurasocial #taviis21 #luna',
      script: mode === 'reel' ? resultText : '',
    })
    setSavedNotice(true)
  }

  return (
    <div className="panel page-panel ai-studio-panel">
      <div className="ai-status-bar">
        <span className={`ai-dot ${isOffline ? 'offline' : 'online'}`} />
        <small>{statusMsg}</small>
        <button type="button" className="icon-action" title="Refrescar proveedor/modelos" onClick={loadModels}>
          <RefreshCw size={14} />
        </button>
      </div>

      {isOffline && provider === 'ollama' && (
        <div className="ai-warning-box">
          <AlertCircle size={16} />
          <span>Ollama no está activo en localhost:11434. Puedes cambiar a OpenRouter o generar con respaldo local.</span>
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
              <option value="ollama">Ollama (Local)</option>
              <option value="openrouter">OpenRouter (Vía backend seguro)</option>
            </select>
          </label>

          {provider === 'ollama' ? (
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
          ) : (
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
            <span>Formato</span>
            <select className="post-select" value={mode} onChange={e => setMode(e.target.value)}>
              {MODE_OPTIONS.map(opt => <option key={opt.id} value={opt.id}>{opt.label}</option>)}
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
            <span>Referencia visual de Luna (opcional)</span>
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
            placeholder="Ej: Disciplina diaria, reflexión nocturna con Luna..."
            value={topic}
            onChange={e => setTopic(e.target.value)}
          />
        </label>

        <div className="row-actions">
          <button type="submit" className="primary-button" disabled={isGenerating || isAutoPiloting}>
            <Wand2 size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {isGenerating ? 'Generando pieza de Luna...' : 'Generar pieza con Luna'}
          </button>
        </div>
      </form>

      {(resultText || finalCardDataUrl) && (
        <div className="ai-result-box">
          <div className="ai-result-header">
            <strong><Sparkles size={14} /> Propuesta lista para @taviis21</strong>
            <div className="row-actions">
              {finalCardDataUrl && (
                <a href={finalCardDataUrl} download={`luna-taviis21-${mode}.jpg`} className="primary-button compact-btn" style={{ textDecoration: 'none' }}>
                  <Download size={13} /> Descargar imagen
                </a>
              )}
              {finalCardDataUrl && (
                <button type="button" className="secondary-button compact-btn" disabled={isRenderingVideo} onClick={handleExportAnimatedVideo}>
                  <Film size={13} /> {isRenderingVideo ? 'Renderizando video (5s)...' : 'Generar video animado'}
                </button>
              )}
              {videoDownloadUrl && (
                <a href={videoDownloadUrl} download="luna-reel-taviis21.webm" className="primary-button compact-btn" style={{ textDecoration: 'none' }}>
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
                alt="Viñeta nocturna de Luna con frase integrada"
                style={{ maxWidth: '100%', maxHeight: 460, borderRadius: 12, border: '1px solid #483878' }}
              />
            </div>
          )}
          {resultText && <pre className="ai-result-text">{resultText}</pre>}
        </div>
      )}
    </div>
  )
}

