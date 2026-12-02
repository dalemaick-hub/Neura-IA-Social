import { useState } from 'react'
import {
  Image as ImageIcon, Clapperboard, BarChart3, Plus,
  Sparkles, Clock, CheckCircle2, FileText, Camera,
  Pencil, Trash2, Check, X
} from 'lucide-react'

const STATUS_OPTIONS = ['Borrador', 'Preparado', 'Publicado']
const TYPE_OPTIONS = ['Imagen', 'Reel']
const COLOR_BY_TYPE = {
  Imagen: 'purple',
  Reel: 'blue',
}

export function ContentPage({ active, posts, onCreatePost, onUpdatePost, onDeletePost }) {
  const [filterStatus, setFilterStatus] = useState('Todos')
  const [searchQuery, setSearchQuery] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newType, setNewType] = useState('Imagen')
  const [newStatus, setNewStatus] = useState('Borrador')
  const [editingId, setEditingId] = useState(null)
  const [editTitle, setEditTitle] = useState('')
  const [editType, setEditType] = useState('Imagen')
  const [editStatus, setEditStatus] = useState('Borrador')

  const descriptions = {
    Publicaciones: 'Crea, edita, filtra y organiza tus ideas y publicaciones en local.',
    Reels: 'Convierte tus ideas en vídeos que conecten con tu comunidad.',
    Calendario: 'Visualiza y organiza tu planificación de contenido.',
    Estadísticas: 'Analiza el rendimiento de tus publicaciones con datos reales.',
    Configuración: 'Personaliza tu espacio creativo.'
  }

  function openNewPostForm(defaultType = 'Imagen') {
    setNewType(defaultType)
    setNewStatus('Borrador')
    setNewTitle('')
    setIsCreating(true)
  }

  function handleCreateSubmit(e) {
    e.preventDefault()
    const cleanTitle = newTitle.trim() || 'Nueva idea por desarrollar'
    onCreatePost({
      id: Date.now(),
      title: cleanTitle,
      type: newType,
      status: newStatus,
      date: '26 NOV',
      color: COLOR_BY_TYPE[newType] || 'purple'
    })
    setNewTitle('')
    setIsCreating(false)
  }

  function startEditing(post) {
    setEditingId(post.id)
    setEditTitle(post.title)
    setEditType(post.type)
    setEditStatus(post.status)
  }

  function saveEdit(postId) {
    const cleanTitle = editTitle.trim()
    if (!cleanTitle) return
    onUpdatePost(postId, {
      title: cleanTitle,
      type: editType,
      status: editStatus,
      color: editStatus === 'Publicado' ? 'gold' : (COLOR_BY_TYPE[editType] || 'purple')
    })
    setEditingId(null)
  }

  const filteredPosts = posts.filter(post => {
    const matchesStatus = filterStatus === 'Todos' || post.status === filterStatus
    const matchesQuery = !searchQuery.trim() || post.title.toLowerCase().includes(searchQuery.trim().toLowerCase())
    return matchesStatus && matchesQuery
  })

  return (
    <section className="content-page">
      <div className="page-title-row">
        <div>
          <div className="eyebrow"><Sparkles size={14} /> NEURA CREATIVE SPACE</div>
          <h1>{active}</h1>
          <p>{descriptions[active]}</p>
        </div>
        {active === 'Publicaciones' && (
          <button className="primary-button" onClick={() => openNewPostForm('Imagen')}>
            <Plus size={18} /> Nueva publicación
          </button>
        )}
        {active === 'Reels' && (
          <button className="primary-button" onClick={() => openNewPostForm('Reel')}>
            <Plus size={18} /> Nuevo Reel
          </button>
        )}
      </div>

      {active === 'Publicaciones' && (
        <div className="panel page-panel">
          {isCreating && (
            <form className="post-form" onSubmit={handleCreateSubmit}>
              <input
                type="text"
                className="post-input"
                placeholder="Título o idea de la publicación..."
                value={newTitle}
                onChange={e => setNewTitle(e.target.value)}
                autoFocus
              />
              <select className="post-select" value={newType} onChange={e => setNewType(e.target.value)}>
                {TYPE_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
              <select className="post-select" value={newStatus} onChange={e => setNewStatus(e.target.value)}>
                {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <button type="submit" className="primary-button">Guardar</button>
              <button type="button" className="secondary-button" onClick={() => setIsCreating(false)}>Cancelar</button>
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

          <h3>Tu biblioteca de contenido ({filteredPosts.length})</h3>

          {filteredPosts.length === 0 ? (
            <p className="empty-filter-msg">No hay publicaciones que coincidan con el filtro seleccionado.</p>
          ) : (
            filteredPosts.map(post => {
              const isEditing = editingId === post.id
              return (
                <div className="post-row" key={post.id}>
                  <div className={`post-thumb ${post.color}`}>
                    {post.type === 'Reel' ? <Clapperboard size={20} /> : <ImageIcon size={20} />}
                  </div>

                  {isEditing ? (
                    <div className="edit-inline-group">
                      <input
                        type="text"
                        className="post-input compact"
                        value={editTitle}
                        onChange={e => setEditTitle(e.target.value)}
                      />
                      <select className="post-select compact" value={editType} onChange={e => setEditType(e.target.value)}>
                        {TYPE_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <select className="post-select compact" value={editStatus} onChange={e => setEditStatus(e.target.value)}>
                        {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                      <button type="button" className="icon-action save" title="Guardar cambios" onClick={() => saveEdit(post.id)}>
                        <Check size={16} />
                      </button>
                      <button type="button" className="icon-action" title="Cancelar edición" onClick={() => setEditingId(null)}>
                        <X size={16} />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="post-info">
                        <strong>{post.title}</strong>
                        <small>{post.type} · {post.date}</small>
                      </div>
                      <span className={`status ${post.status.toLowerCase()}`}>{post.status}</span>
                      <div className="row-actions">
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
              )
            })
          )}
        </div>
      )}

      {active === 'Reels' && (
        <div className="panel page-panel">
          <h3>Guiones y Reels guardados ({posts.filter(p => p.type === 'Reel').length})</h3>
          {posts.filter(p => p.type === 'Reel').length === 0 ? (
            <div className="empty-panel">
              <Clapperboard size={38} />
              <h3>Tu próximo Reel empieza aquí</h3>
              <p>Guarda ideas, escribe guiones y prepara tus vídeos.</p>
              <button className="primary-button" onClick={() => openNewPostForm('Reel')}>
                <Plus size={17} /> Crear guion
              </button>
            </div>
          ) : (
            posts.filter(p => p.type === 'Reel').map(reel => (
              <div className="post-row" key={reel.id}>
                <div className={`post-thumb ${reel.color}`}><Clapperboard size={20} /></div>
                <div className="post-info">
                  <strong>{reel.title}</strong>
                  <small>{reel.type} · {reel.date}</small>
                </div>
                <span className={`status ${reel.status.toLowerCase()}`}>{reel.status}</span>
              </div>
            ))
          )}
        </div>
      )}

      {active === 'Calendario' && (
        <div className="panel calendar-panel">
          <h3>Noviembre 2026</h3>
          <div className="calendar-grid">
            {['L', 'M', 'X', 'J', 'V', 'S', 'D', ...Array.from({ length: 35 }, (_, i) => (i < 6 ? '' : i - 5))].map((day, i) => (
              <div key={i} className={`calendar-day ${day === 26 ? 'today' : ''}`}>{day}</div>
            ))}
          </div>
          <p className="calendar-note"><Clock size={15} /> Planifica tus publicaciones. La publicación en Instagram será manual.</p>
        </div>
      )}

      {active === 'Estadísticas' && (
        <div className="empty-panel">
          <BarChart3 size={38} />
          <h3>Tu análisis comienza aquí</h3>
          <p>Introduce tus estadísticas reales de Instagram para analizar tu crecimiento. No mostramos métricas reales todavía.</p>
          <span className="demo-label">SIN DATOS REALES CONECTADOS</span>
        </div>
      )}

      {active === 'Configuración' && (
        <div className="panel page-panel">
          <h3>Tu espacio</h3>
          <div className="settings-row">
            <Camera size={20} />
            <div><strong>Cuenta de Instagram</strong><small>@taviis21 · Cuenta personal · Publicación manual</small></div>
            <CheckCircle2 size={18} className="success-icon" />
          </div>
          <div className="settings-row">
            <Sparkles size={20} />
            <div><strong>Identidad visual</strong><small>Navidad · Violeta · Azul eléctrico · Dorado</small></div>
          </div>
          <div className="settings-row">
            <FileText size={20} />
            <div><strong>Modo de trabajo</strong><small>Espacio privado local (localStorage)</small></div>
          </div>
        </div>
      )}
    </section>
  )
}
