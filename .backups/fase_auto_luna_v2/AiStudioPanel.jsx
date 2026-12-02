import { useState, useEffect } from 'react'
import { Wand2, Sparkles, RefreshCw, PlusCircle, AlertCircle, Copy, Check, Zap, CalendarDays, ImagePlus } from 'lucide-react'
import { CATEGORY_OPTIONS } from '../data/initialPosts'
import { fetchLocalModels, generateWithOllama, generateWeeklyPlanWithOllama } from '../services/ollamaService'

const MODE_OPTIONS = [
  { id: 'post', label: 'Post Instagram (Copy + Hashtags)' },
  { id: 'reel', label: 'Guion para Reel (Gancho + Cierre)' },
  { id: 'luna', label: 'Prompt visual con Luna' },
]

function buildLunaImageUrl(topic, category, seed) {
  const prompt = encodeURIComponent(
    `Cute technological ferret named Luna as brand mascot, dark futuristic holiday aesthetic, deep black, electric blue, violet and warm gold lights, high detail digital art, ${topic || category}, no text`
  )
  return `https://image.pollinations.ai/prompt/${prompt}?width=1024&height=1024&nologo=true&seed=${seed}`
}

export function AiStudioPanel({ onSaveToLibrary, onSaveBatchToLibrary, onGoToCalendar }) {
  const [models, setModels] = useState([])
  const [selectedModel, setSelectedModel] = useState('')
  const [statusMsg, setStatusMsg] = useState('Comprobando modelos en Ollama...')
  const [isOffline, setIsOffline] = useState(false)
  const [mode, setMode] = useState('post')
  const [category, setCategory] = useState('Motivación')
  const [topic, setTopic] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [isGeneratingLunaPack, setIsGeneratingLunaPack] = useState(false)
  const [isAutoPiloting, setIsAutoPiloting] = useState(false)
  const [autopilotDoneCount, setAutopilotDoneCount] = useState(0)
  const [resultText, setResultText] = useState('')
  const [generatedImageUrl, setGeneratedImageUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const [savedNotice, setSavedNotice] = useState(false)

  async function loadModels() {
    setStatusMsg('Conectando con Ollama local...')
    setIsOffline(false)
    try {
      const list = await fetchLocalModels()
      setModels(list)
      if (list.length > 0) {
        const preferred = list.find(m => m.includes('gemma4')) || list.find(m => m.includes('coder')) || list[0]
        setSelectedModel(preferred)
        setStatusMsg(`${list.length} modelo(s) local(es) listo(s) · Gratis en local`)
      } else {
        setStatusMsg('Ollama activo, pero sin modelos descargados.')
      }
    } catch {
      setIsOffline(true)
      setStatusMsg('Ollama no está activo en localhost:11434 (puedes iniciarlo con "ollama serve").')
    }
  }

  useEffect(() => {
    let cancelled = false
    async function initModels() {
      try {
        const list = await fetchLocalModels()
        if (cancelled) return
        setModels(list)
        if (list.length > 0) {
          const preferred = list.find(m => m.includes('gemma4')) || list.find(m => m.includes('coder')) || list[0]
          setSelectedModel(preferred)
          setStatusMsg(`${list.length} modelo(s) local(es) listo(s) · Gratis en local`)
          setIsOffline(false)
        } else {
          setStatusMsg('Ollama activo, pero sin modelos descargados.')
          setIsOffline(false)
        }
      } catch {
        if (cancelled) return
        setIsOffline(true)
        setStatusMsg('Ollama no está activo en localhost:11434 (puedes iniciarlo con "ollama serve").')
      }
    }
    initModels()
    return () => { cancelled = true }
  }, [])

  function buildPrompt() {
    const cleanTopic = topic.trim() || `un mensaje inspirador sobre ${category.toLowerCase()}`
    if (mode === 'reel') {
      return `Eres el estratega creativo de @taviis21 en Instagram (marca NEURA SOCIAL, tono cercano, elegante y motivador).
Crea un guion corto para un Reel de 20 segundos en español sobre "${cleanTopic}" dentro de la categoría "${category}".
Formato exacto:
TÍTULO: (frase corta)
GUION:
- GANCHO (0-3s): ...
- DESARROLLO (3-15s): ...
- CIERRE (15-20s): ...
HASHTAGS: 5 hashtags relevantes en español.`
    }
    if (mode === 'luna') {
      return `Crea un prompt detallado en español e inglés para generar una ilustración estética (paleta negro profundo, violeta, azul eléctrico y dorado navideño) protagonizada por la mascota "Luna" (un hurón tecnológico), vinculada al tema "${cleanTopic}" (${category}). Incluye también una frase breve de Luna para acompañar el post.`
    }
    return `Eres el estratega creativo de @taviis21 en Instagram (marca NEURA SOCIAL, con Luna el hurón tecnológico como sello de marca).
Redacta en español una publicación lista para copiar y pegar sobre "${cleanTopic}" dentro de la categoría "${category}".
Formato exacto:
TÍTULO: (frase gancho corta)
COPY: (2-3 líneas emotivas, claras y sin clichés vacíos)
HASHTAGS: (6 hashtags relevantes en español separados por espacios)`
  }

  async function handleGenerate(e) {
    e.preventDefault()
    if (!selectedModel || isGenerating || isGeneratingLunaPack || isAutoPiloting) return
    setIsGenerating(true)
    setSavedNotice(false)
    setGeneratedImageUrl('')
    try {
      const output = await generateWithOllama({
        model: selectedModel,
        prompt: buildPrompt(),
      })
      setResultText(output)
    } catch (err) {
      setResultText(`No se pudo generar contenido: ${err.message}. Verifica que Ollama esté encendido.`)
    } finally {
      setIsGenerating(false)
    }
  }

  async function handleGenerateFreeLunaPack() {
    if (isGeneratingLunaPack || isGenerating || isAutoPiloting) return
    setIsGeneratingLunaPack(true)
    setSavedNotice(false)
    const seed = Math.floor(Math.random() * 900000) + 100000
    const lunaUrl = buildLunaImageUrl(topic, category, seed)
    setGeneratedImageUrl(lunaUrl)

    try {
      if (selectedModel) {
        const output = await generateWithOllama({
          model: selectedModel,
          prompt: buildPrompt(),
        })
        setResultText(output)
      } else {
        setResultText(`TÍTULO: Luna marca el ritmo de @taviis21\nCOPY: Cada paso con constancia acerca tu visión a la realidad.\nHASHTAGS: #neurasocial #taviis21 #luna #motivacion #disciplina #crecimiento`)
      }
    } catch {
      setResultText(`TÍTULO: Luna marca el ritmo de @taviis21\nCOPY: Cada paso con constancia acerca tu visión a la realidad.\nHASHTAGS: #neurasocial #taviis21 #luna #motivacion #disciplina #crecimiento`)
    } finally {
      setIsGeneratingLunaPack(false)
    }
  }

  async function handleWeeklyAutopilot() {
    if (!selectedModel || isAutoPiloting || isGenerating || isGeneratingLunaPack) return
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
    if (!resultText && !generatedImageUrl) return
    const lines = resultText.split('\n').map(l => l.trim()).filter(Boolean)
    const titleLine = lines.find(l => l.toUpperCase().startsWith('TÍTULO:') || l.toUpperCase().startsWith('TITULO:'))
    const extractedTitle = titleLine
      ? titleLine.replace(/^T[ÍI]TULO:\s*/i, '').slice(0, 80)
      : (topic.trim() || `Luna · ${category}`)

    const hashtagLine = lines.find(l => l.toUpperCase().startsWith('HASHTAGS:'))
    const extractedHashtags = hashtagLine
      ? hashtagLine.replace(/^HASHTAGS:\s*/i, '')
      : '#neurasocial #taviis21 #luna'

    onSaveToLibrary({
      id: Date.now(),
      title: extractedTitle,
      type: mode === 'reel' ? 'Reel' : 'Imagen',
      category,
      status: generatedImageUrl ? 'Preparado' : 'Borrador',
      date: '26 NOV',
      scheduledDate: '2026-11-26',
      color: mode === 'reel' ? 'blue' : 'purple',
      imageUrl: generatedImageUrl || '',
      copy: mode === 'reel' ? '' : resultText,
      hashtags: extractedHashtags,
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
          <span>Ollama está desconectado. El resto de NEURA-SOCIAL sigue funcionando al 100 % en local.</span>
        </div>
      )}

      <div className="autopilot-banner">
        <div>
          <div className="eyebrow" style={{ marginBottom: 4 }}><Zap size={13} /> MODO PILOTO AUTOMÁTICO</div>
          <strong>Generar y programar semana completa (7 días)</strong>
          <p>Crea 4 publicaciones y 3 Reels variados, redacta sus copys/guiones y los deja programados del 26 NOV al 02 DIC en tu calendario.</p>
        </div>
        <button
          type="button"
          className="primary-button autopilot-btn"
          disabled={isAutoPiloting || isGenerating || isGeneratingLunaPack || models.length === 0}
          onClick={handleWeeklyAutopilot}
        >
          <Zap size={16} />
          {isAutoPiloting ? 'Generando semana (7 posts)...' : 'Autopiloto IA (7 días)'}
        </button>
      </div>

      {autopilotDoneCount > 0 && (
        <div className="autopilot-success-box">
          <span>✨ ¡Listo! Se han creado y programado <strong>{autopilotDoneCount} publicaciones y Reels</strong> en estado Preparado.</span>
          <button type="button" className="secondary-button compact-btn" onClick={onGoToCalendar}>
            <CalendarDays size={14} /> Ver en Calendario
          </button>
        </div>
      )}

      <form className="ai-form" onSubmit={handleGenerate}>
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
                ? <option value="">Sin modelos detectados</option>
                : models.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>

          <label className="field-group">
            <span>Formato individual</span>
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
          <span>Enfoque o temática (aplica a generación individual, pack de Luna o Autopiloto de 7 días)</span>
          <input
            type="text"
            className="post-input"
            placeholder="Ej: Disciplina diaria, cerrar el año con propósito, inspiración con Luna..."
            value={topic}
            onChange={e => setTopic(e.target.value)}
          />
        </label>

        <div className="row-actions">
          <button type="submit" className="secondary-button" disabled={isGenerating || isGeneratingLunaPack || isAutoPiloting || models.length === 0}>
            <Wand2 size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {isGenerating ? 'Generando con Ollama...' : 'Generar solo texto (Ollama)'}
          </button>

          <button type="button" className="primary-button" disabled={isGeneratingLunaPack || isGenerating || isAutoPiloting} onClick={handleGenerateFreeLunaPack}>
            <ImagePlus size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {isGeneratingLunaPack ? 'Generando texto + imagen de Luna...' : 'Generar texto + imagen de Luna (Gratis)'}
          </button>
        </div>
      </form>

      {(resultText || generatedImageUrl) && (
        <div className="ai-result-box">
          <div className="ai-result-header">
            <strong><Sparkles size={14} /> Propuesta generada</strong>
            <div className="row-actions">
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
          {generatedImageUrl && (
            <div style={{ marginBottom: 12 }}>
              <img
                src={generatedImageUrl}
                alt="Ilustración generada de Luna"
                style={{ width: '100%', maxHeight: 340, objectFit: 'cover', borderRadius: 10, border: '1px solid #483878' }}
              />
            </div>
          )}
          {resultText && <pre className="ai-result-text">{resultText}</pre>}
        </div>
      )}
    </div>
  )
}
