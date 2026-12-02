import { useRef } from 'react'
import {
  Image as ImageIcon, Plus, Sparkles,
  Heart, Eye, ArrowUpRight, MoreHorizontal, PawPrint, Upload, X, Users
} from 'lucide-react'
import { StatCard } from './StatCard'

export function Dashboard({ posts, setActive, addPost, lunaPhoto, setLunaPhoto, metrics }) {
  const lunaInputRef = useRef(null)

  function handleLunaPhotoChange(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLunaPhoto(reader.result)
      }
    }
    reader.readAsDataURL(file)
  }

  return (
    <>
      <section className="welcome-row">
        <div>
          <div className="eyebrow"><Sparkles size={14} /> ESTUDIO PERSONAL · @TAVIIS21</div>
          <h1>Tu creatividad, <span>sin límites.</span></h1>
          <p>Todo listo para planificar, redactar y publicar manualmente en Instagram.</p>
        </div>
        <button className="primary-button" onClick={addPost}><Plus size={18} /> Crear publicación</button>
      </section>

      <section className="hero-banner">
        <div className="hero-decoration">✦</div>
        <div className="hero-copy">
          <div className="christmas-tag"><Sparkles size={13} /> EDICIÓN ESPECIAL DE NAVIDAD</div>
          <h2>La magia está en<br />lo que <span>compartes.</span></h2>
          <p>Prepara tus textos, guiones y creatividades con Luna y tu IA local.</p>
          <div className="hero-cta-group">
            <button className="hero-button" onClick={() => setActive('Publicaciones')}>
              Explorar publicaciones <ArrowUpRight size={16} />
            </button>
            <button className="hero-button secondary" onClick={() => setActive('Estudio IA')}>
              Abrir Estudio IA <Sparkles size={15} />
            </button>
          </div>
        </div>
        <div className="christmas-art">
          <div className="tree-star">✦</div>
          <div className="tree-shape">♠</div>
          <div className="tree-lights">✧ • ✧<br />• ✧ •<br />✧ • ✧</div>
          <div className="tree-trunk" />
          <div className="snow snow-one">✦</div>
          <div className="snow snow-two">✧</div>
          <div className="snow snow-three">·</div>
          <div className="tree-caption">MAKE IT MAGICAL</div>
        </div>
      </section>

      <div className="section-heading">
        <div><h2>Tu actividad en @taviis21</h2><p>Métricas reales guardadas en tu espacio local</p></div>
        <button className="demo-label link-badge" onClick={() => setActive('Estadísticas')}>
          {metrics.updatedAt === 'Sin actualizar' ? 'ACTUALIZAR MÉTRICAS REALES' : `ACTUALIZADO: ${metrics.updatedAt}`}
        </button>
      </div>

      <section className="stats-grid">
        <StatCard icon={ImageIcon} label="Publicaciones" value={posts.length} note={`${posts.filter(p => p.status === 'Preparado').length} preparadas`} color="purple" />
        <StatCard icon={Users} label="Seguidores" value={metrics.followers || '0'} note="Dato manual @taviis21" color="blue" />
        <StatCard icon={Eye} label="Alcance" value={metrics.reach || '0'} note="Dato manual @taviis21" color="pink" />
        <StatCard icon={Heart} label="Interacciones" value={metrics.interactions || '0'} note="Dato manual @taviis21" color="gold" />
      </section>

      <section className="lower-grid">
        <div className="panel posts-panel">
          <div className="panel-heading">
            <div><h3>Contenido reciente</h3><p>Tus últimas ideas y publicaciones</p></div>
            <button className="text-button" onClick={() => setActive('Publicaciones')}>
              Ver todo <ArrowUpRight size={15} />
            </button>
          </div>
          <div className="post-list">
            {posts.slice(0, 4).map(post => (
              <div className="post-row" key={post.id}>
                <div className={`post-thumb ${post.color}`}>
                  {post.imageUrl
                    ? <img src={post.imageUrl} alt={post.title} className="thumb-img" />
                    : <Sparkles size={21} />}
                </div>
                <div className="post-info">
                  <strong>{post.title}</strong>
                  <small>{post.type} · {post.category || 'Motivación'} · {post.scheduledDate || post.date}</small>
                </div>
                <span className={`status ${post.status.toLowerCase()}`}>{post.status}</span>
                <MoreHorizontal size={18} className="muted-icon" />
              </div>
            ))}
          </div>
        </div>

        <div className="panel luna-panel">
          <div className="panel-heading">
            <div><h3>Un momento con Luna</h3><p>La inspiración de este estudio</p></div>
            <div className="luna-actions">
              <button
                type="button"
                className="icon-action"
                title="Subir foto de Luna"
                onClick={() => lunaInputRef.current?.click()}
              >
                <Upload size={14} />
              </button>
              {lunaPhoto && (
                <button
                  type="button"
                  className="icon-action danger"
                  title="Quitar foto"
                  onClick={() => setLunaPhoto('')}
                >
                  <X size={14} />
                </button>
              )}
              <PawPrint size={19} />
            </div>
          </div>

          <input
            ref={lunaInputRef}
            type="file"
            accept="image/*"
            className="hidden-file-input"
            onChange={handleLunaPhotoChange}
          />

          <div className="luna-placeholder" onClick={() => lunaInputRef.current?.click()} title="Haz clic para elegir una foto de Luna">
            <div className="luna-orbit orbit-one" /><div className="luna-orbit orbit-two" />
            {lunaPhoto ? (
              <img src={lunaPhoto} alt="Luna" className="luna-avatar-photo" />
            ) : (
              <div className="luna-emoji">🐾</div>
            )}
            <Sparkles className="luna-spark spark-a" size={20} />
            <Sparkles className="luna-spark spark-b" size={14} />
          </div>

          <div className="luna-quote">&ldquo;Cada pequeño paso también es parte de una gran aventura.&rdquo;</div>
          <span className="luna-signature">— Luna ✨</span>
        </div>
      </section>
    </>
  )
}

