import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Clapperboard, Sparkles, Play, RefreshCw, Check, X, Download,
  Rocket, Bot, Power, History, Film, AlertTriangle, CircleDot,
  Send, Wand2, Loader2
} from 'lucide-react'
import { reelsApi, subscribeReelProgress, STYLE_OPTIONS, STATUS_LABELS } from '../services/reelsApi'

const STATUS_CLASS = {
  ENCOLADO: 'generando',
  GENERANDO: 'generando',
  PUBLICANDO: 'generando',
  PENDIENTE_APROBACION: 'preparado',
  LISTO_PARA_PUBLICAR: 'preparado',
  PUBLICADO: 'publicado',
  ERROR: 'error',
}

function formatDate(iso) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

export function ReelStudio() {
  const [topic, setTopic] = useState('')
  const [style, setStyle] = useState('cinematografico')
  const [generating, setGenerating] = useState(false)
  const [current, setCurrent] = useState(null)
  const [history, setHistory] = useState([])
  const [progress, setProgress] = useState(null)
  const [caption, setCaption] = useState('')
  const [savingCaption, setSavingCaption] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [notice, setNotice] = useState(null)
  const [autopilot, setAutopilot] = useState(null)
  const [busyScene, setBusyScene] = useState(null)

  const unsubRef = useRef(null)

  const refreshHistory = useCallback(async () => {
    try {
      setHistory(await reelsApi.list())
    } catch (err) {
      setNotice({ type: 'error', text: `No se pudo conectar al servidor: ${err.message}` })
    }
  }, [])

  const loadProject = useCallback(async id => {
    try {
      const project = await reelsApi.get(id)
      setCurrent(project)
      setCaption(project.instagramCaption || '')
      return project
    } catch {
      return null
    }
  }, [])

  const stopStream = useCallback(() => {
    if (unsubRef.current) {
      unsubRef.current()
      unsubRef.current = null
    }
  }, [])

  const watchProject = useCallback(id => {
    stopStream()
    unsubRef.current = subscribeReelProgress(id, payload => {
      setProgress(payload)
      if (payload.status || payload.stage === 'done' || payload.stage === 'error') {
        loadProject(id).then(refreshHistory)
      }
    })
  }, [loadProject, refreshHistory, stopStream])

  const refreshAutopilot = useCallback(async () => {
    try {
      setAutopilot(await reelsApi.autopilotState())
    } catch {
      setAutopilot(null)
    }
  }, [])

  useEffect(() => {
    Promise.resolve().then(() => {
      refreshHistory()
      refreshAutopilot()
    })
    return stopStream
  }, [refreshHistory, refreshAutopilot, stopStream])

  // Refresco periódico mientras un Reel se está generando (respaldo del SSE).
  useEffect(() => {
    if (!['GENERANDO', 'ENCOLADO'].includes(current?.status)) return undefined
    const timer = setInterval(() => {
      loadProject(current.id).then(updated => {
        if (updated && !['GENERANDO', 'ENCOLADO'].includes(updated.status)) refreshHistory()
      })
    }, 4000)
    return () => clearInterval(timer)
  }, [current?.id, current?.status, loadProject, refreshHistory])

  // Autopiloto: refresco del historial cada 15s para ver los Reels que va creando.
  useEffect(() => {
    if (!autopilot?.enabled) return undefined
    const timer = setInterval(() => { refreshHistory(); refreshAutopilot() }, 15000)
    return () => clearInterval(timer)
  }, [autopilot?.enabled, refreshHistory, refreshAutopilot])

  async function handleGenerate(e) {
    e.preventDefault()
    if (!topic.trim() || generating) return
    setGenerating(true)
    setNotice(null)
    setProgress({ stage: 'script', message: 'Iniciando generación…', progress: 2 })
    try {
      const project = await reelsApi.generate(topic.trim(), style)
      setCurrent(project)
      setCaption(project.instagramCaption || '')
      setTopic('')
      watchProject(project.id)
      refreshHistory()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
      setProgress(null)
    } finally {
      setGenerating(false)
    }
  }

  async function handleSelectProject(id) {
    setNotice(null)
    setProgress(null)
    const project = await loadProject(id)
    if (project && ['GENERANDO', 'ENCOLADO'].includes(project.status)) watchProject(id)
    else stopStream()
  }

  async function handleRegenerate(image) {
    const scene = (current.scenes || []).find(s => s.sceneNumber === image.sceneNumber)
    const prompt = window.prompt(
      `Nuevo prompt para la escena ${image.sceneNumber} (opcional)`,
      scene?.imagePrompt || ''
    )
    if (prompt === null) return
    setBusyScene(image.sceneNumber)
    setNotice(null)
    try {
      await reelsApi.regenerateImage(current.id, image.sceneNumber, prompt)
      watchProject(current.id)
      loadProject(current.id)
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setBusyScene(null)
    }
  }

  async function handleSaveCaption() {
    if (!current) return
    setSavingCaption(true)
    try {
      const updated = await reelsApi.updateCaption(current.id, caption)
      setCurrent(updated)
      setNotice({ type: 'ok', text: 'Copy guardado.' })
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setSavingCaption(false)
    }
  }

  async function handleApprove() {
    if (!current) return
    setPublishing(true)
    setNotice(null)
    try {
      await handleSaveCaptionSilent()
      const updated = await reelsApi.approveAndPublish(current.id)
      setCurrent(updated)
      setNotice({ type: 'ok', text: updated.publishMessage || 'Proceso de publicación finalizado.' })
      refreshHistory()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    } finally {
      setPublishing(false)
    }
  }

  async function handleSaveCaptionSilent() {
    try {
      await reelsApi.updateCaption(current.id, caption)
    } catch {
      // Si falla el guardado silencioso, continuamos con la publicación.
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('¿Eliminar este Reel del historial?')) return
    try {
      await reelsApi.remove(id)
      if (current?.id === id) { setCurrent(null); stopStream(); setProgress(null) }
      refreshHistory()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    }
  }

  function autopilotConfig(overrides = {}) {
    return {
      mode: autopilot?.mode || 'daily',
      dailyTime: autopilot?.dailyTime || '07:00',
      timeZone: autopilot?.timeZone || 'Europe/Madrid',
      intervalMinutes: autopilot?.intervalMinutes || 30,
      maxPending: autopilot?.maxPending || 3,
      ...overrides,
    }
  }

  async function toggleAutopilot() {
    try {
      const next = autopilot?.enabled
        ? await reelsApi.autopilotStop()
        : await reelsApi.autopilotStart(autopilotConfig())
      setAutopilot(next)
      refreshHistory()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    }
  }

  async function handleAutopilotConfig(field, value) {
    const numeric = field === 'intervalMinutes' || field === 'maxPending'
    const config = autopilotConfig({ [field]: numeric ? Number(value) : value })
    try {
      // Configurar persiste en el servidor sin activar ni desactivar;
      // si está activo, reprograma el timer con la nueva configuración.
      const next = await reelsApi.autopilotConfigure(config)
      setAutopilot(next)
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    }
  }

  async function handleRunNow() {
    try {
      const result = await reelsApi.autopilotRunNow()
      setNotice({
        type: result.error ? 'error' : 'ok',
        text: result.error
          ? result.error
          : result.skipped
            ? result.reason
            : `Autopiloto creó un Reel sobre «${result.topic}» (${result.style}).`,
      })
      refreshHistory()
      refreshAutopilot()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
    }
  }

  const busy = ['GENERANDO', 'ENCOLADO', 'PUBLICANDO'].includes(current?.status)
  // Solo se publica desde PENDIENTE_APROBACION (el backend también lo exige,
  // para que un Reel ya publicado o en curso no se duplique).
  const canPublish = current && current.status === 'PENDIENTE_APROBACION' && current.reelUrl
  const canDownload = current && current.reelUrl && !busy

  return (
    <div className="reel-studio">
      {notice && (
        <div className={`ai-warning-box ${notice.type === 'error' ? '' : 'ok'}`}>
          {notice.type === 'error' ? <AlertTriangle size={15} /> : <Check size={15} />}
          <span>{notice.text}</span>
          <button type="button" className="icon-action" onClick={() => setNotice(null)}><X size={13} /></button>
        </div>
      )}

      {/* ---------- Panel Autopiloto IA ---------- */}
      <AutopilotPanel
        state={autopilot}
        onToggle={toggleAutopilot}
        onConfig={handleAutopilotConfig}
        onRunNow={handleRunNow}
        onRefresh={refreshAutopilot}
      />

      {/* ---------- Formulario de creación ---------- */}
      <form className="reel-form panel" onSubmit={handleGenerate}>
        <div className="reel-form-head">
          <div className="reel-form-title">
            <Wand2 size={18} />
            <div>
              <strong>Crear Reel con IA</strong>
              <small>Escribe la idea, elige el estilo y la IA hace guion, imágenes y vídeo.</small>
            </div>
          </div>
        </div>
        <div className="form-row-flex">
          <input
            type="text"
            className="post-input"
            placeholder="Idea o tema del Reel (ej: confiar en el proceso)…"
            value={topic}
            onChange={e => setTopic(e.target.value)}
            disabled={generating}
          />
          <select className="post-select" value={style} onChange={e => setStyle(e.target.value)} disabled={generating}>
            {STYLE_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <button type="submit" className="primary-button" disabled={generating || !topic.trim()}>
            {generating ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
            {generating ? 'Generando…' : 'Generar Reel'}
          </button>
        </div>
      </form>

      {/* ---------- Indicador de progreso ---------- */}
      {progress && (
        <div className="reel-progress panel">
          <div className="reel-progress-top">
            <CircleDot size={14} className={busy ? 'spin' : ''} />
            <span>{progress.message}</span>
            <strong>{progress.progress ?? 0}%</strong>
          </div>
          <div className="reel-progress-bar">
            <i style={{ width: `${progress.progress ?? 0}%` }} />
          </div>
        </div>
      )}

      {/* ---------- Panel de revisión ---------- */}
      {current && (
        <div className="reel-review">
          <div className="reel-preview panel">
            <div className="panel-heading">
              <div><h3>{current.title || 'Reel sin título'}</h3><p>{current.topic} · {current.style}</p></div>
              <span className={`status ${STATUS_CLASS[current.status] || ''}`}>{STATUS_LABELS[current.status] || current.status}</span>
            </div>

            <div className="reel-stage phone-frame">
              {current.reelUrl && current.status !== 'GENERANDO' ? (
                <video src={current.reelUrl} controls playsInline preload="metadata" key={current.reelUrl} />
              ) : (
                <div className="reel-stage-empty">
                  <Film size={40} />
                  <p>{busy ? 'Renderizando tu Reel…' : 'Aún no hay vídeo renderizado.'}</p>
                </div>
              )}
            </div>

            {current.error && <p className="reel-error"><AlertTriangle size={14} /> {current.error}</p>}

            {current.generatedBy === 'fallback' && (
              <p className="reel-error">
                <AlertTriangle size={14} /> Aviso: el LLM falló
                {current.llmError ? ` (${current.llmError})` : ''} y este guion salió de la
                plantilla de respaldo, no de la IA. Revisa el copy antes de publicar.
              </p>
            )}

            {(current.llmProvider || current.topicLlmProvider) && (
              <p className="reel-publish-msg">
                <Bot size={14} /> Texto: {current.llmProvider || current.topicLlmProvider}
                {(current.llmModel || current.topicLlmModel)
                  ? ` · ${current.llmModel || current.topicLlmModel}`
                  : ''}
                {current.rationale ? ` · ${current.rationale}` : ''}
              </p>
            )}

            {current.voiceover && (
              <p className={current.voiceover.status === 'ok' ? 'reel-publish-msg' : 'reel-error'}>
                {current.voiceover.status === 'ok' ? <Check size={14} /> : <AlertTriangle size={14} />}
                {' '}Voz en off: {current.voiceover.status === 'ok'
                  ? `${current.voiceover.provider} · ${current.voiceover.voice} · ${current.voiceover.tracks?.length || 0} escenas`
                  : current.voiceover.warning || current.voiceover.status}
                {current.musicFile ? ` · música: ${current.musicFile}` : ' · sin música (assets/music vacía)'}
              </p>
            )}

            {current.qualityReport && (
              <div className={current.qualityReport.warnings?.length ? 'reel-error' : 'reel-publish-msg'}>
                {current.qualityReport.warnings?.length ? <AlertTriangle size={14} /> : <Check size={14} />}
                <span>
                  Calidad: {current.qualityReport.width}x{current.qualityReport.height}
                  {' · '}{current.qualityReport.durationSeconds}s
                  {current.qualityReport.meanVolumeDb != null
                    ? ` · volumen medio ${current.qualityReport.meanVolumeDb} dB`
                    : ''}
                  {current.qualityReport.warnings?.length
                    ? ` · Avisos: ${current.qualityReport.warnings.join(' ')}`
                    : ' · sin avisos'}
                </span>
              </div>
            )}

            <div className="reel-actions">
              <button type="button" className="publish-button" onClick={handleApprove} disabled={!canPublish || publishing}>
                {publishing ? <Loader2 size={16} className="spin" /> : <Send size={16} />}
                {publishing ? 'Publicando…' : 'Aprobar y Enviar a Instagram'}
              </button>
              <a
                className={`secondary-button download-link ${canDownload ? '' : 'disabled'}`}
                href={current.reelUrl || '#'}
                download={`reel-${current.id}.mp4`}
                onClick={e => { if (!canDownload) e.preventDefault() }}
              >
                <Download size={15} /> Descargar MP4
              </a>
            </div>

            {current.publishMessage && (
              <p className="reel-publish-msg"><Rocket size={14} /> {current.publishMessage}</p>
            )}
          </div>

          <div className="reel-side">
            {/* Galería de escenas */}
            <div className="panel reel-gallery">
              <div className="panel-heading">
                <div><h3>Escenas ({current.images?.length || 0})</h3><p>Regenera cualquier imagen si no te convence.</p></div>
              </div>
              <div className="scene-grid">
                {(current.images || []).map(image => {
                  const scene = (current.scenes || []).find(s => s.sceneNumber === image.sceneNumber)
                  return (
                    <div className="scene-card" key={image.sceneNumber}>
                      <div className="scene-thumb">
                        <img src={image.url} alt={`Escena ${image.sceneNumber}`} loading="lazy" />
                        <span className="scene-number">{image.sceneNumber}</span>
                        {image.source === 'local' && <span className="scene-tag" title="Fondo generado localmente">local</span>}
                      </div>
                      <p className="scene-sub">{scene?.subtitleText || ''}</p>
                      <button
                        type="button"
                        className="scene-regen"
                        onClick={() => handleRegenerate(image)}
                        disabled={busyScene === image.sceneNumber || busy}
                      >
                        {busyScene === image.sceneNumber ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
                        Regenerar escena
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Copy editable */}
            <div className="panel reel-caption">
              <div className="panel-heading">
                <div><h3>Copy de Instagram</h3><p>Edita el texto antes de publicar.</p></div>
              </div>
              <textarea
                className="post-textarea"
                rows={7}
                value={caption}
                onChange={e => setCaption(e.target.value)}
                placeholder="Descripción + hashtags…"
              />
              <button type="button" className="secondary-button" onClick={handleSaveCaption} disabled={savingCaption}>
                {savingCaption ? <Loader2 size={14} className="spin" /> : <Check size={14} />} Guardar copy
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- Historial ---------- */}
      <div className="panel reel-history">
        <div className="panel-heading">
          <div><h3><History size={15} /> Historial de Reels ({history.length})</h3><p>Todos los Reels generados, manuales o por el autopiloto.</p></div>
          <button type="button" className="icon-action" title="Refrescar" onClick={refreshHistory}><RefreshCw size={15} /></button>
        </div>
        {history.length === 0 ? (
          <div className="empty-panel">
            <Clapperboard size={38} />
            <h3>Tu primer Reel automático está a un clic</h3>
            <p>Escribe una idea arriba o activa el Autopiloto IA para que empiece a crear Reels solo.</p>
          </div>
        ) : (
          history.map(item => (
            <div className={`post-row reel-history-row ${current?.id === item.id ? 'active' : ''}`} key={item.id}>
              <div className={`post-thumb ${item.source === 'autopilot' ? 'blue' : 'purple'}`}>
                {item.source === 'autopilot' ? <Bot size={18} /> : <Clapperboard size={18} />}
              </div>
              <div className="post-info">
                <strong>{item.title || item.topic}</strong>
                <small>{item.topic} · {item.style} · {formatDate(item.createdAt)}</small>
              </div>
              <span className={`status ${STATUS_CLASS[item.status] || ''}`}>{STATUS_LABELS[item.status] || item.status}</span>
              <div className="row-actions">
                <button type="button" className="copy-ig-btn" onClick={() => handleSelectProject(item.id)}>
                  <Play size={12} /> Abrir
                </button>
                <button type="button" className="icon-action danger" title="Eliminar" onClick={() => handleDelete(item.id)}>
                  <X size={14} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

function AutopilotPanel({ state, onToggle, onConfig, onRunNow, onRefresh }) {
  const enabled = Boolean(state?.enabled)
  const mode = state?.mode || 'daily'
  const dailyTime = state?.dailyTime || '07:00'
  const timeZone = state?.timeZone || 'Europe/Madrid'
  return (
    <div className={`panel autopilot-panel ${enabled ? 'on' : ''}`}>
      <div className="autopilot-head">
        <div className="autopilot-identity">
          <div className={`autopilot-orb ${enabled ? 'pulse' : ''}`}><Bot size={20} /></div>
          <div>
            <strong>Autopiloto IA</strong>
            <small>
              {enabled
                ? mode === 'daily'
                  ? `Activo · 1 Reel diario a las ${dailyTime} (${timeZone}) · ${state?.generatedCount || 0} generados${state?.nextRunAt ? ` · próximo: ${formatDate(state.nextRunAt)}` : ''}`
                  : `Activo · crea un Reel cada ${state?.intervalMinutes || 30} min · ${state?.generatedCount || 0} generados`
                : `Apagado · ${mode === 'daily' ? `1 Reel diario a las ${dailyTime} (${timeZone}), listo para tu aprobación` : 'la IA propone temas y crea Reels por su cuenta'}`}
            </small>
          </div>
        </div>
        <button type="button" className={`autopilot-toggle ${enabled ? 'on' : ''}`} onClick={onToggle}>
          <Power size={15} /> {enabled ? 'Desactivar' : 'Activar'}
        </button>
      </div>

      <div className="autopilot-controls">
        <label className="field-group">
          <span>Modo</span>
          <select className="post-select" value={mode} onChange={e => onConfig('mode', e.target.value)}>
            <option value="daily">Diario (1 al día)</option>
            <option value="interval">Por intervalo</option>
          </select>
        </label>
        {mode === 'daily' ? (
          <>
            <label className="field-group">
              <span>Hora diaria</span>
              <input
                type="time"
                className="post-input"
                value={dailyTime}
                onChange={e => e.target.value && onConfig('dailyTime', e.target.value)}
              />
            </label>
            <label className="field-group">
              <span>Zona horaria</span>
              <select className="post-select" value={timeZone} onChange={e => onConfig('timeZone', e.target.value)}>
                <option value="Europe/Madrid">Europe/Madrid</option>
                <option value="America/Bogota">America/Bogota</option>
                <option value="UTC">UTC</option>
              </select>
            </label>
          </>
        ) : (
          <label className="field-group">
            <span>Intervalo (min)</span>
            <input
              type="number"
              min={5}
              max={1440}
              className="post-input"
              value={state?.intervalMinutes || 30}
              onChange={e => onConfig('intervalMinutes', e.target.value)}
            />
          </label>
        )}
        <label className="field-group">
          <span>Máx. Reels pendientes</span>
          <input
            type="number"
            min={1}
            max={20}
            className="post-input"
            value={state?.maxPending || 3}
            onChange={e => onConfig('maxPending', e.target.value)}
          />
        </label>
        <button type="button" className="secondary-button" onClick={onRunNow}>
          <Sparkles size={14} /> Generar ahora
        </button>
        <button type="button" className="icon-action" title="Refrescar estado" onClick={onRefresh}>
          <RefreshCw size={14} />
        </button>
      </div>

      {state?.lastError && <p className="reel-error"><AlertTriangle size={13} /> {state.lastError}</p>}
    </div>
  )
}
