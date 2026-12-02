import { useState, useEffect, useCallback, useRef } from 'react'
import { Wand2, Sparkles, RefreshCw, PlusCircle, AlertCircle, Copy, Check, Zap, CalendarDays, Download, Film } from 'lucide-react'
import { CATEGORY_OPTIONS } from '../data/initialPosts'
import { fetchLocalModels, generateWithOllama, generateWeeklyPlanWithOllama } from '../services/ollamaService'

const MODE_OPTIONS = [
  { id: 'reel', label: 'Viñeta Vertical 9:16 (Imagen + Video animado con lluvia)' },
  { id: 'post', label: 'Post Cuadrado 1:1 (Imagen + Frase integrada)' },
]

function buildLunaSceneUrl(topic, category, mode, seed) {
  const framing = mode === 'reel' ? 'vertical 9:16 composition, ' : 'square 1:1 composition, '
  const prompt = encodeURIComponent(
    `${framing}lo-fi night illustration style, cute expressive technological ferret named Luna sitting calmly on the hood of a vintage car in soft rain overlooking distant city lights and dark hills, holding a warm glowing mug, deep obsidian black sky with large clean empty upper area, electric blue, neon violet and warm golden accents, clean digital art without text or watermarks, mood: ${topic || category}`
  )
  const width = mode === 'reel' ? 768 : 1024
  const height = mode === 'reel' ? 1344 : 1024
  return `https://image.pollinations.ai/prompt/${prompt}?width=${width}&height=${height}&nologo=true&seed=${seed}`
}

function drawComposedFrame(ctx, img, width, height, quote, isVertical, rainOffset = 0) {
  if (img) {
    ctx.drawImage(img, 0, 0, width, height)
  } else {
    const bg = ctx.createLinearGradient(0, 0, 0, height)
    bg.addColorStop(0, '#070913')
    bg.addColorStop(0.55, '#131630')
    bg.addColorStop(1, '#23143d')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)

    // Estrellas y luces cálidas de respaldo
    ctx.fillStyle = 'rgba(255, 224, 150, 0.55)'
    for (let s = 0; s < 28; s += 1) {
      const sx = ((s * 173) % (width - 80)) + 40
      const sy = ((s * 241) % (height * 0.65)) + height * 0.25
      ctx.beginPath()
      ctx.arc(sx, sy, s % 3 === 0 ? 3 : 1.8, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  if (rainOffset > 0) {
    ctx.strokeStyle = 'rgba(200, 215, 255, 0.24)'
    ctx.lineWidth = 2
    for (let i = 0; i < 55; i += 1) {
      const rx = ((i * 197 + rainOffset * 0.35) % (width + 80)) - 40
      const ry = ((i * 311 + rainOffset * 2.4) % (height + 120)) - 60
      ctx.beginPath()
      ctx.moveTo(rx, ry)
      ctx.lineTo(rx - 6, ry + 26)
      ctx.stroke()
    }
  }

  const grad = ctx.createLinearGradient(0, 0, 0, height * 0.36)
  grad.addColorStop(0, 'rgba(7, 6, 16, 0.85)')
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

  ctx.fillStyle = 'rgba(216, 208, 255, 0.8)'
  ctx.font = '500 24px "Segoe UI", system-ui, sans-serif'
  ctx.fillText('@taviis21 · Luna', width / 2, height - 44)
}

function loadImageWithTimeout(url, timeoutMs = 5000) {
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
  const [models, setModels] = useState([])
  const [selectedModel, setSelectedModel] = useState('')
  const [statusMsg, setStatusMsg] = useState('Comprobando modelos en Ollama...')
  const [isOffline, setIsOffline] = useState(false)
  const [mode, setMode] = useState('reel')
  const [category, setCategory] = useState('Reflexiones')
  const [topic, setTopic] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [isRenderingVideo, setIsRenderingVideo] = useState(false)
  const [isAutoPiloting, setIsAutoPiloting] = useState(false)
  const [autopilotDoneCount, setAutopilotDoneCount] = useState(0)
  const [resultText, setResultText] = useState('')
  const [finalCardDataUrl, setFinalCardDataUrl] = useState('')
  const [videoDownloadUrl, setVideoDownloadUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const [savedNotice, setSavedNotice] = useState(false)
  const lastSceneRef = useRef({ img: null, quote: '', isVertical: true })

  const runFullAutoGeneration = useCallback(async (modelToUse, currentMode, currentCategory, currentTopic) => {
    setIsGenerating(true)
    setSavedNotice(false)
    setVideoDownloadUrl('')
    try {
      const cleanTopic = currentTopic.trim() || `una reflexión nocturna sobre ${currentCategory.toLowerCase()}`
      const seed = Math.floor(Math.random() * 900000) + 100000
      const sceneUrl = buildLunaSceneUrl(cleanTopic, currentCategory, currentMode, seed)

      let quote = 'a veces no hace falta ruido, solo ir por lo que importa.'
      let fullCaption = `${quote}\n\n#neurasocial #taviis21 #luna #reflexiones #noche #disciplina`

      if (modelToUse) {
        try {
          const prompt = `Eres el creador de contenido de @taviis21 (marca NEURA SOCIAL, mascota Luna).
Genera una pieza estilo viñeta nocturna minimalista y emotiva en español sobre "${cleanTopic}" (${currentCategory}).
Responde ÚNICAMENTE con este formato exacto:
FRASE_IMAGEN: (una sola frase corta en minúsculas de máximo 11 palabras, íntima y directa, ejemplo: "solo por ir a buscarte.")
COPY: (2 líneas breves para la descripción de Instagram)
HASHTAGS: (5 hashtags relevantes en español)`

          const raw = await generateWithOllama({ model: modelToUse, prompt })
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
        } catch {
          // Conserva valores por defecto si Ollama tarda
        }
      }

      const isVertical = currentMode === 'reel'
      const imgEl = await loadImageWithTimeout(sceneUrl, 5000)
      lastSceneRef.current = { img: imgEl, quote, isVertical }

      const canvas = document.createElement('canvas')
      canvas.width = 1080
      canvas.height = isVertical ? 1920 : 1080
      const ctx = canvas.getContext('2d')
      drawComposedFrame(ctx, imgEl, canvas.width, canvas.height, quote, isVertical, 0)

      setFinalCardDataUrl(canvas.toDataURL('image/jpeg', 0.92))
      setResultText(fullCaption)
    } finally {
      setIsGenerating(false)
    }
  }, [])

  async function handleExportAnimatedVideo() {
    if (isRenderingVideo || typeof MediaRecorder === 'undefined') return
    setIsRenderingVideo(true)
    try {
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
          drawComposedFrame(ctx, img, canvas.width, canvas.height, quote, isVertical, elapsed * 0.25)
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

  async function loadModels() {
    setStatusMsg('Conectando con Ollama local...')
    setIsOffline(false)
    try {
      const list = await fetchLocalModels()
      setModels(list)
      if (list.length > 0) {
        const preferred = list.find(m => m.includes('gemma4')) || list.find(m => m.includes('coder')) || list[0]
        setSelectedModel(preferred)
        setStatusMsg(`${list.length} modelo(s) local(es) listo(s) · Automatización activa`)
      } else {
        setStatusMsg('Ollama activo, pero sin modelos descargados.')
      }
    } catch {
      setIsOffline(true)
      setStatusMsg('Ollama no está activo en localhost:11434.')
    }
  }

  useEffect(() => {
    let cancelled = false
    async function initAndAutoRun() {
      try {
        const list = await fetchLocalModels()
        if (cancelled) return
        setModels(list)
        const preferred = list.find(m => m.includes('gemma4')) || list.find(m => m.includes('coder')) || list[0] || ''
        setSelectedModel(preferred)
        setStatusMsg(list.length > 0 ? `${list.length} modelo(s) local(es) listo(s) · Automatización activa` : 'Modo autónomo sin Ollama')
        setIsOffline(list.length === 0)
        await runFullAutoGeneration(preferred, 'reel', 'Reflexiones', '')
      } catch {
        if (cancelled) return
        setIsOffline(true)
        setStatusMsg('Modo autónomo local activo')
        await runFullAutoGeneration('', 'reel', 'Reflexiones', '')
      }
    }
    initAndAutoRun()
    return () => { cancelled = true }
  }, [runFullAutoGeneration])

  async function handleGenerateClick(e) {
    e.preventDefault()
    if (isGenerating || isAutoPiloting) return
    await runFullAutoGeneration(selectedModel, mode, category, topic)
  }

  async function handleWeeklyAutopilot() {
    if (!selectedModel || isAutoPiloting || isGenerating) return
    setIsAutoPiloting(true)
    setAutopilotDoneCount(0)
    try {
      const weekItems = await generateWeeklyPlanWithOllama({
        model: selectedModel,
        focusTopic: topic,
      })
      onSaveBatchToLibrary(weekItems)
      setAutopilotDoneCount(weekItems.length)
    } catch (err) {
      setResultText(`Error en Autopiloto IA: ${err.message}`)
    } finally {
      setIsAutoPiloting(false)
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
    const firstLine = resultText.split('\n')[0]?.slice(0, 70) || `Luna · ${category}`
    const hashMatch = resultText.match(/#[^\n]+/)

    onSaveToLibrary({
      id: Date.now(),
      title: firstLine,
      type: mode === 'reel' ? 'Reel' : 'Imagen',
      category,
      status: 'Preparado',
      date: '26 NOV',
      scheduledDate: '2026-11-26',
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
        <button type="button" className="icon-action" title="Refrescar modelos" onClick={loadModels}>
          <RefreshCw size={14} />
        </button>
      </div>

      {isOffline && (
        <div className="ai-warning-box">
          <AlertCircle size={16} />
          <span>Ollama está desconectado, pero el generador automático de viñetas de Luna sigue funcionando.</span>
        </div>
      )}

      <div className="autopilot-banner">
        <div>
          <div className="eyebrow" style={{ marginBottom: 4 }}><Zap size={13} /> MODO PILOTO AUTOMÁTICO</div>
          <strong>Generar y programar semana completa (7 días)</strong>
          <p>Crea 4 publicaciones y 3 Reels variados con ilustraciones de Luna, textos y fechas del 26 NOV al 02 DIC en tu calendario.</p>
        </div>
        <button
          type="button"
          className="primary-button autopilot-btn"
          disabled={isAutoPiloting || isGenerating || models.length === 0}
          onClick={handleWeeklyAutopilot}
        >
          <Zap size={16} />
          {isAutoPiloting ? 'Generando semana (7 posts)...' : 'Autopiloto IA (7 días)'}
        </button>
      </div>

      {autopilotDoneCount > 0 && (
        <div className="autopilot-success-box">
          <span>✨ ¡Listo! Se han creado y programado <strong>{autopilotDoneCount} publicaciones y Reels</strong> con Luna en estado Preparado.</span>
          <button type="button" className="secondary-button compact-btn" onClick={onGoToCalendar}>
            <CalendarDays size={14} /> Ver en Calendario
          </button>
        </div>
      )}

      <form className="ai-form" onSubmit={handleGenerateClick}>
        <div className="ai-form-grid">
          <label className="field-group">
            <span>Modelo local (Ollama)</span>
            <select
              className="post-select"
              value={selectedModel}
              onChange={e => setSelectedModel(e.target.value)}
              disabled={models.length === 0}
            >
              {models.length === 0
                ? <option value="">Autónomo local</option>
                : models.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>

          <label className="field-group">
            <span>Formato automático</span>
            <select className="post-select" value={mode} onChange={e => setMode(e.target.value)}>
              {MODE_OPTIONS.map(opt => <option key={opt.id} value={opt.id}>{opt.label}</option>)}
            </select>
          </label>

          <label className="field-group">
            <span>Categoría</span>
            <select className="post-select" value={category} onChange={e => setCategory(e.target.value)}>
              {CATEGORY_OPTIONS.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        </div>

        <label className="field-group">
          <span>Tema opcional (si lo dejas vacío, Luna elige el tema automáticamente)</span>
          <input
            type="text"
            className="post-input"
            placeholder="Déjalo vacío para generación 100 % automática o escribe una palabra clave..."
            value={topic}
            onChange={e => setTopic(e.target.value)}
          />
        </label>

        <div className="row-actions">
          <button type="submit" className="primary-button" disabled={isGenerating || isAutoPiloting}>
            <Wand2 size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {isGenerating ? 'Creando viñeta automática de Luna...' : 'Generar otra viñeta automática (1 clic)'}
          </button>
        </div>
      </form>

      {(resultText || finalCardDataUrl) && (
        <div className="ai-result-box">
          <div className="ai-result-header">
            <strong><Sparkles size={14} /> Viñeta final lista para descargar y subir</strong>
            <div className="row-actions">
              {finalCardDataUrl && (
                <a href={finalCardDataUrl} download={`luna-taviis21-${mode}.jpg`} className="primary-button compact-btn" style={{ textDecoration: 'none' }}>
                  <Download size={13} /> Descargar imagen
                </a>
              )}
              {finalCardDataUrl && (
                <button type="button" className="secondary-button compact-btn" disabled={isRenderingVideo} onClick={handleExportAnimatedVideo}>
                  <Film size={13} /> {isRenderingVideo ? 'Creando video (5s)...' : 'Generar video animado'}
                </button>
              )}
              {videoDownloadUrl && (
                <a href={videoDownloadUrl} download={`luna-reel-taviis21.webm`} className="primary-button compact-btn" style={{ textDecoration: 'none' }}>
                  <Download size={13} /> Descargar video
                </a>
              )}
              {resultText && (
                <button type="button" className="secondary-button compact-btn" onClick={handleCopyResult}>
                  {copied ? <><Check size={13} /> Copy copiado</> : <><Copy size={13} /> Copiar copy</>}
                </button>
              )}
              <button type="button" className="secondary-button compact-btn" onClick={handleSaveDraft}>
                <PlusCircle size={13} /> {savedNotice ? 'Guardado' : 'Guardar en lista'}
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
