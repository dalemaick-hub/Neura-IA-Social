import { useState } from 'react'
import {
  Image as ImageIcon, Clapperboard, Plus,
  Sparkles, Clock, CheckCircle2, FileText, Camera,
  Pencil, Trash2, Check, X, Upload, Copy, Calendar as CalendarIcon, Save,
  ChevronLeft, ChevronRight
} from 'lucide-react'
import { CATEGORY_OPTIONS } from '../data/initialPosts'
import { MONTHS_ES_FULL, toIsoDate, monthIso, formatShortDate } from '../utils/date'
import { AiStudioPanel } from './AiStudioPanel'
import { ReelStudio } from './ReelStudio'

const STATUS_OPTIONS = ['Borrador', 'Preparado', 'Publicado']
const TYPE_OPTIONS = ['Imagen', 'Reel']
const COLOR_BY_TYPE = {
  Imagen: 'purple',
  Reel: 'blue',
}

function readImageAsDataUrl(file, callback) {
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      callback(reader.result)
    }
  }
  reader.readAsDataURL(file)
}

export function ContentPage({
  active,
  posts,
  onCreatePost, onCreateBatchPosts, onUpdatePost,
  onDeletePost,
  metrics,
  onSaveMetrics,
  onNavigate
}) {
  const [filterStatus, setFilterStatus] = useState('Todos')
  const [filterCategory, setFilterCategory] = useState('Todas')
  const [searchQuery, setSearchQuery] = useState('')
  const [copiedId, setCopiedId] = useState(null)
  const [selectedDay, setSelectedDay] = useState(26)
  const [calendarMonth, setCalendarMonth] = useState('2026-11')

  // Creación
  const [isCreating, setIsCreating] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newType, setNewType] = useState('Imagen')
  const [newCategory, setNewCategory] = useState('Motivación')
  const [newStatus, setNewStatus] = useState('Borrador')
  const [newScheduledDate, setNewScheduledDate] = useState('2026-11-26')
  const [newCopy, setNewCopy] = useState('')
  const [newHashtags, setNewHashtags] = useState('#motivacion #taviis21 #neurasocial')
  const [newScript, setNewScript] = useState('')
  const [newImageUrl, setNewImageUrl] = useState('')

  // Edición
  const [editingId, setEditingId] = useState(null)
  const [editTitle, setEditTitle] = useState('')
  const [editType, setEditType] = useState('Imagen')
  const [editCategory, setEditCategory] = useState('Motivación')
  const [editStatus, setEditStatus] = useState('Borrador')
  const [editScheduledDate, setEditScheduledDate] = useState(toIsoDate())
  const [editCopy, setEditCopy] = useState('')
  const [editHashtags, setEditHashtags] = useState('')
  const [editScript, setEditScript] = useState('')
  const [editImageUrl, setEditImageUrl] = useState('')

  // Estadísticas reales manuales
  const [followersInput, setFollowersInput] = useState(metrics.followers || '0')
  const [reachInput, setReachInput] = useState(metrics.reach || '0')
  const [interactionsInput, setInteractionsInput] = useState(metrics.interactions || '0')
  const [metricsSaved, setMetricsSaved] = useState(false)

  const descriptions = {
    Publicaciones: 'Prepara tu imagen, copy, hashtags y copia el post listo para publicar en @taviis21.',
    Reels: 'Escribe tus guiones de vídeo y tenlos listos para grabar.',
    'Estudio IA': 'Genera ideas, textos y guiones con tu modelo local de Ollama.',
    Calendario: 'Visualiza los días programados de Noviembre 2026.',
    Estadísticas: 'Registra tus métricas reales de Instagram @taviis21.',
    Configuración: 'Tu cuenta personal lista para trabajar.'
  }

  function openNewPostForm(defaultType = 'Imagen') {
    setNewType(defaultType)
    setNewCategory('Motivación')
    setNewStatus('Borrador')
    setNewScheduledDate(toIsoDate())
    setNewTitle('')
    setNewCopy('')
    setNewHashtags('#motivacion #taviis21 #neurasocial')
    setNewScript('')
    setNewImageUrl('')
    setIsCreating(true)
  }

  function handleCreateSubmit(e) {
    e.preventDefault()
    const cleanTitle = newTitle.trim() || 'Nueva idea por desarrollar'
    onCreatePost({
      id: Date.now(),
      title: cleanTitle,
      type: newType,
      category: newCategory,
      status: newStatus,
      scheduledDate: newScheduledDate,
      date: formatShortDate(newScheduledDate),
      color: COLOR_BY_TYPE[newType] || 'purple',
      imageUrl: newImageUrl,
      copy: newCopy.trim(),
      hashtags: newHashtags.trim(),
      script: newScript.trim(),
    })
    setIsCreating(false)
  }

  function startEditing(post) {
    setEditingId(post.id)
    setEditTitle(post.title)
    setEditType(post.type)
    setEditCategory(post.category || 'Motivación')
    setEditStatus(post.status)
    setEditScheduledDate(post.scheduledDate || '2026-11-26')
    setEditCopy(post.copy || '')
    setEditHashtags(post.hashtags || '')
    setEditScript(post.script || '')
    setEditImageUrl(post.imageUrl || '')
  }

  function saveEdit(postId) {
    const cleanTitle = editTitle.trim()
    if (!cleanTitle) return
    onUpdatePost(postId, {
      title: cleanTitle,
      type: editType,
      category: editCategory,
      status: editStatus,
      scheduledDate: editScheduledDate,
      date: formatShortDate(editScheduledDate),
      imageUrl: editImageUrl,
      copy: editCopy.trim(),
      hashtags: editHashtags.trim(),
      script: editScript.trim(),
      color: editStatus === 'Publicado' ? 'gold' : (COLOR_BY_TYPE[editType] || 'purple')
    })
    setEditingId(null)
  }

  function handleCopyForInstagram(post) {
    const parts = [
      post.title,
      post.copy || '',
      post.script ? `\nGuion:\n${post.script}` : '',
      post.hashtags || ''
    ].filter(Boolean)
    navigator.clipboard.writeText(parts.join('\n\n'))
    setCopiedId(post.id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  function handleMetricsSubmit(e) {
    e.preventDefault()
    const now = new Date()
    onSaveMetrics({
      followers: followersInput.trim() || '0',
      reach: reachInput.trim() || '0',
      interactions: interactionsInput.trim() || '0',
      updatedAt: `${now.getDate()} ${MONTHS_ES_FULL[now.getMonth()]} ${now.getFullYear()}`,
    })
    setMetricsSaved(true)
    setTimeout(() => setMetricsSaved(false), 2500)
  }

  const filteredPosts = posts.filter(post => {
    const postCategory = post.category || 'Motivación'
    const matchesStatus = filterStatus === 'Todos' || post.status === filterStatus
    const matchesCategory = filterCategory === 'Todas' || postCategory === filterCategory
    const matchesQuery = !searchQuery.trim() || post.title.toLowerCase().includes(searchQuery.trim().toLowerCase())
    return matchesStatus && matchesCategory && matchesQuery
  })

  const [calYear, calMonthNumber] = calendarMonth.split('-').map(Number)
  const monthLabel = `${MONTHS_ES_FULL[calMonthNumber - 1]} ${calYear}`
  const daysInMonth = new Date(calYear, calMonthNumber, 0).getDate()
  const startOffset = (new Date(calYear, calMonthNumber - 1, 1).getDay() + 6) % 7
  const todayIso = toIsoDate()
  const todayMonthIso = todayIso.slice(0, 7)
  const todayDayNumber = new Date().getDate()

  function shiftCalendarMonth(delta) {
    const next = new Date(calYear, calMonthNumber - 1 + delta, 1)
    const nextMonthIso = monthIso(next)
    setCalendarMonth(nextMonthIso)
    setSelectedDay(nextMonthIso === todayMonthIso ? todayDayNumber : 1)
  }

  const postsByDay = posts.reduce((acc, post) => {
    const iso = post.scheduledDate || ''
    if (iso.startsWith(`${calendarMonth}-`)) {
      const dayNum = Number(iso.split('-')[2])
      if (dayNum >= 1 && dayNum <= daysInMonth) {
        acc[dayNum] = [...(acc[dayNum] || []), post]
      }
    }
    return acc
  }, {})

  return (
    <section className="content-page">
      <div className="page-title-row">
        <div>
          <div className="eyebrow"><Sparkles size={14} /> NEURA CREATIVE SPACE · @TAVIIS21</div>
          <h1>{active}</h1>
          <p>{descriptions[active]}</p>
        </div>
        {active === 'Publicaciones' && (
          <button className="primary-button" onClick={() => openNewPostForm('Imagen')}>
            <Plus size={18} /> Nueva publicación
          </button>
        )}
        {active === 'Reels' && (
          <span className="demo-label"><Sparkles size={13} /> REEL STUDIO · IA + FFMPEG</span>
        )}
      </div>

      {active === 'Publicaciones' && (
        <div className="panel page-panel">
          {isCreating && (
            <form className="post-form stacked" onSubmit={handleCreateSubmit}>
              <div className="form-row-flex">
                <input
                  type="text"
                  className="post-input"
                  placeholder="Título o gancho principal..."
                  value={newTitle}
                  onChange={e => setNewTitle(e.target.value)}
                  autoFocus
                />
                <select className="post-select" value={newCategory} onChange={e => setNewCategory(e.target.value)}>
                  {CATEGORY_OPTIONS.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <select className="post-select" value={newType} onChange={e => setNewType(e.target.value)}>
                  {TYPE_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
                <select className="post-select" value={newStatus} onChange={e => setNewStatus(e.target.value)}>
                  {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <input
                  type="date"
                  className="post-select"
                  value={newScheduledDate}
                  onChange={e => setNewScheduledDate(e.target.value)}
                />
              </div>

              <textarea
                className="post-textarea"
                rows={2}
                placeholder="Texto / Caption para Instagram..."
                value={newCopy}
                onChange={e => setNewCopy(e.target.value)}
              />

              {newType === 'Reel' && (
                <textarea
                  className="post-textarea"
                  rows={3}
                  placeholder="Guion del Reel (Gancho, Desarrollo, Cierre)..."
                  value={newScript}
                  onChange={e => setNewScript(e.target.value)}
                />
              )}

              <div className="form-row-flex">
                <input
                  type="text"
                  className="post-input"
                  placeholder="Hashtags (#motivacion #taviis21...)"
                  value={newHashtags}
                  onChange={e => setNewHashtags(e.target.value)}
                />
                <label className="upload-pill">
                  <Upload size={14} />
                  <span>{newImageUrl ? 'Imagen adjunta' : 'Subir imagen'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden-file-input"
                    onChange={e => readImageAsDataUrl(e.target.files?.[0], setNewImageUrl)}
                  />
                </label>
                <button type="submit" className="primary-button">Guardar</button>
                <button type="button" className="secondary-button" onClick={() => setIsCreating(false)}>Cancelar</button>
              </div>
            </form>
          )}

          <div className="toolbar-row">
            <div className="filter-pills">
              {['Todos', ...STATUS_OPTIONS].map(status => (
                <button
                  key={status}
                  type="button"
                  className={`filter-pill ${filterStatus === status ? 'active' : ''}`}
                  onClick={() => setFilterStatus(status)}
                >
                  {status}
                </button>
              ))}
            </div>
            <input
              type="search"
              className="filter-search"
              placeholder="Filtrar por título..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="toolbar-row secondary-toolbar">
            <div className="filter-pills">
              {['Todas', ...CATEGORY_OPTIONS].map(cat => (
                <button
                  key={cat}
                  type="button"
                  className={`filter-pill category ${filterCategory === cat ? 'active' : ''}`}
                  onClick={() => setFilterCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <h3>Tu biblioteca de contenido ({filteredPosts.length})</h3>

          {filteredPosts.length === 0 ? (
            <p className="empty-filter-msg">No hay publicaciones que coincidan con el filtro seleccionado.</p>
          ) : (
            filteredPosts.map(post => {
              const isEditing = editingId === post.id
              return (
                <div className="post-card-item" key={post.id}>
                  <div className="post-row no-border">
                    <div className={`post-thumb ${post.color}`}>
                      {post.imageUrl ? (
                        <img src={post.imageUrl} alt={post.title} className="thumb-img" />
                      ) : (
                        post.type === 'Reel' ? <Clapperboard size={20} /> : <ImageIcon size={20} />
                      )}
                    </div>

                    {isEditing ? (
                      <div className="edit-block">
                        <div className="edit-inline-group">
                          <input
                            type="text"
                            className="post-input compact"
                            value={editTitle}
                            onChange={e => setEditTitle(e.target.value)}
                          />
                          <select className="post-select compact" value={editCategory} onChange={e => setEditCategory(e.target.value)}>
                            {CATEGORY_OPTIONS.map(c => <option key={c} value={c}>{c}</option>)}
                          </select>
                          <select className="post-select compact" value={editType} onChange={e => setEditType(e.target.value)}>
                            {TYPE_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                          <select className="post-select compact" value={editStatus} onChange={e => setEditStatus(e.target.value)}>
                            {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                          </select>
                          <input
                            type="date"
                            className="post-select compact"
                            value={editScheduledDate}
                            onChange={e => setEditScheduledDate(e.target.value)}
                          />
                        </div>
                        <textarea
                          className="post-textarea compact"
                          rows={2}
                          placeholder="Copy para Instagram..."
                          value={editCopy}
                          onChange={e => setEditCopy(e.target.value)}
                        />
                        {editType === 'Reel' && (
                          <textarea
                            className="post-textarea compact"
                            rows={2}
                            placeholder="Guion del Reel..."
                            value={editScript}
                            onChange={e => setEditScript(e.target.value)}
                          />
                        )}
                        <div className="edit-inline-group">
                          <input
                            type="text"
                            className="post-input compact"
                            placeholder="Hashtags..."
                            value={editHashtags}
                            onChange={e => setEditHashtags(e.target.value)}
                          />
                          <label className="icon-action" title="Cambiar imagen">
                            <Upload size={14} />
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden-file-input"
                              onChange={e => readImageAsDataUrl(e.target.files?.[0], setEditImageUrl)}
                            />
                          </label>
                          <button type="button" className="icon-action save" title="Guardar cambios" onClick={() => saveEdit(post.id)}>
                            <Check size={16} />
                          </button>
                          <button type="button" className="icon-action" title="Cancelar edición" onClick={() => setEditingId(null)}>
                            <X size={16} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="post-info">
                          <strong>{post.title}</strong>
                          <small>{post.type} · {post.scheduledDate || post.date}</small>
                        </div>
                        <span className="category-badge">{post.category || 'Motivación'}</span>
                        <span className={`status ${post.status.toLowerCase()}`}>{post.status}</span>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="copy-ig-btn"
                            title="Copiar título, copy y hashtags para Instagram"
                            onClick={() => handleCopyForInstagram(post)}
                          >
                            {copiedId === post.id ? <><Check size={13} /> Copiado</> : <><Copy size={13} /> Copiar IG</>}
                          </button>
                          <button type="button" className="icon-action" title="Editar" onClick={() => startEditing(post)}>
                            <Pencil size={15} />
                          </button>
                          <button type="button" className="icon-action danger" title="Eliminar" onClick={() => onDeletePost(post.id)}>
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </>
                    )}
                  </div>

                  {!isEditing && (post.copy || post.hashtags || post.script) && (
                    <div className="post-caption-preview">
                      {post.copy && <p>{post.copy}</p>}
                      {post.script && <pre className="script-mini">{post.script}</pre>}
                      {post.hashtags && <span className="hashtags-line">{post.hashtags}</span>}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}

      {active === 'Reels' && (
        <>
          <ReelStudio />
          <div className="panel page-panel reel-scripts-panel">
            <h3>Guiones y Reels guardados ({posts.filter(p => p.type === 'Reel').length})</h3>
          {posts.filter(p => p.type === 'Reel').length === 0 ? (
            <div className="empty-panel">
              <Clapperboard size={38} />
              <h3>Tu próximo Reel empieza aquí</h3>
              <p>Crea un Reel desde Publicaciones o Estudio IA para ver aquí su guion listo para grabar.</p>
            </div>
          ) : (
            posts.filter(p => p.type === 'Reel').map(reel => (
              <div className="post-card-item" key={reel.id}>
                <div className="post-row no-border">
                  <div className={`post-thumb ${reel.color}`}><Clapperboard size={20} /></div>
                  <div className="post-info">
                    <strong>{reel.title}</strong>
                    <small>{reel.category || 'Disciplina'} · {reel.scheduledDate || reel.date}</small>
                  </div>
                  <span className={`status ${reel.status.toLowerCase()}`}>{reel.status}</span>
                  <button type="button" className="copy-ig-btn" onClick={() => handleCopyForInstagram(reel)}>
                    {copiedId === reel.id ? <><Check size={13} /> Copiado</> : <><Copy size={13} /> Copiar guion</>}
                  </button>
                </div>
                {reel.script && <pre className="script-mini">{reel.script}</pre>}
              </div>
            ))
          )}
          </div>
        </>
      )}

      {active === 'Estudio IA' && (
        <AiStudioPanel
          onSaveToLibrary={newItem => onCreatePost(newItem)}
          onSaveBatchToLibrary={items => onCreateBatchPosts(items)}
          onGoToCalendar={() => onNavigate('Calendario')}
        />
      )}

      {active === 'Calendario' && (
        <div className="panel calendar-panel">
          <div className="panel-heading">
            <div><h3>{monthLabel}</h3><p>Haz clic en cualquier día para ver el contenido programado</p></div>
            <div className="row-actions">
              <button type="button" className="icon-action" title="Mes anterior" onClick={() => shiftCalendarMonth(-1)}>
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className={`filter-pill ${calendarMonth === todayMonthIso ? 'active' : ''}`}
                onClick={() => { setCalendarMonth(todayMonthIso); setSelectedDay(todayDayNumber) }}
              >
                Hoy
              </button>
              <button type="button" className="icon-action" title="Mes siguiente" onClick={() => shiftCalendarMonth(1)}>
                <ChevronRight size={16} />
              </button>
              <CalendarIcon size={18} />
            </div>
          </div>
          <div className="calendar-grid">
            {['L', 'M', 'X', 'J', 'V', 'S', 'D', ...Array.from({ length: 35 }, (_, i) => (i < startOffset || i >= startOffset + daysInMonth ? '' : i - startOffset + 1))].map((day, i) => {
              const isNumber = typeof day === 'number'
              const scheduledItems = isNumber ? (postsByDay[day] || []) : []
              return (
                <button
                  type="button"
                  key={i}
                  disabled={!isNumber}
                  onClick={() => isNumber && setSelectedDay(day)}
                  className={`calendar-day ${calendarMonth === todayMonthIso && day === todayDayNumber ? 'today' : ''} ${selectedDay === day ? 'selected' : ''} ${scheduledItems.length > 0 ? 'has-posts' : ''}`}
                >
                  <span>{day}</span>
                  {scheduledItems.length > 0 && <i className="day-dot" />}
                </button>
              )
            })}
          </div>

          <div className="day-agenda-box">
            <strong>Planificación para el {selectedDay} de {monthLabel}</strong>
            {(postsByDay[selectedDay] || []).length === 0 ? (
              <p className="empty-filter-msg">No hay publicaciones asignadas a este día. Edita cualquier publicación para asignarle la fecha {calendarMonth}-{String(selectedDay).padStart(2, '0')}.</p>
            ) : (
              (postsByDay[selectedDay] || []).map(item => (
                <div className="post-row" key={item.id}>
                  <div className={`post-thumb ${item.color}`}><Sparkles size={18} /></div>
                  <div className="post-info">
                    <strong>{item.title}</strong>
                    <small>{item.type} · {item.category}</small>
                  </div>
                  <span className={`status ${item.status.toLowerCase()}`}>{item.status}</span>
                </div>
              ))
            )}
          </div>

          <p className="calendar-note"><Clock size={15} /> Publicación manual en Instagram (@taviis21) sin automatización externa.</p>
        </div>
      )}

      {active === 'Estadísticas' && (
        <div className="panel page-panel">
          <h3>Métricas reales de @taviis21</h3>
          <p className="calendar-note" style={{ marginTop: 0, marginBottom: 16 }}>
            Actualiza tus cifras reales cuando revises tus Insights en Instagram. Se reflejarán en el Dashboard.
          </p>
          <form className="metrics-form" onSubmit={handleMetricsSubmit}>
            <label className="field-group">
              <span>Seguidores actuales</span>
              <input
                type="text"
                className="post-input"
                placeholder="Ej: 1.250"
                value={followersInput}
                onChange={e => setFollowersInput(e.target.value)}
              />
            </label>
            <label className="field-group">
              <span>Alcance (últimos 30 días)</span>
              <input
                type="text"
                className="post-input"
                placeholder="Ej: 4.8K"
                value={reachInput}
                onChange={e => setReachInput(e.target.value)}
              />
            </label>
            <label className="field-group">
              <span>Interacciones</span>
              <input
                type="text"
                className="post-input"
                placeholder="Ej: 520"
                value={interactionsInput}
                onChange={e => setInteractionsInput(e.target.value)}
              />
            </label>
            <button type="submit" className="primary-button">
              <Save size={16} /> {metricsSaved ? 'Métricas guardadas' : 'Guardar métricas reales'}
            </button>
          </form>
        </div>
      )}

      {active === 'Configuración' && (
        <div className="panel page-panel">
          <h3>Tu espacio listo para trabajar</h3>
          <div className="settings-row">
            <Camera size={20} />
            <div><strong>Cuenta de Instagram vinculada</strong><small>@taviis21 · Cuenta personal · Flujo de publicación manual con 1 clic</small></div>
            <CheckCircle2 size={18} className="success-icon" />
          </div>
          <div className="settings-row">
            <Sparkles size={20} />
            <div><strong>Identidad visual</strong><small>Luna Christmas Edition · Negro · Violeta · Azul eléctrico · Dorado</small></div>
          </div>
          <div className="settings-row">
            <FileText size={20} />
            <div><strong>Almacenamiento e IA</strong><small>Datos persistidos en tu navegador + Ollama local en localhost:11434</small></div>
          </div>
        </div>
      )}
    </section>
  )
}


