import { useRef } from 'react'
import {
  Image as ImageIcon, CalendarDays, Plus, Sparkles,
  Heart, Eye, ArrowUpRight, MoreHorizontal, PawPrint, Upload, X
} from 'lucide-react'
import { StatCard } from './StatCard'

export function Dashboard({ posts, setActive, addPost, lunaPhoto, setLunaPhoto }) {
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
          <div className="eyebrow"><Sparkles size={14} /> TU ESTUDIO CREATIVO</div>
          <h1>Tu creatividad, <span>sin límites.</span></h1>
          <p>Un nuevo día para crear algo extraordinario.</p>
        </div>
        <button className="primary-button" onClick={addPost}><Plus size={18} /> Crear publicación</button>
      </section>

      <section className="hero-banner">
        <div className="hero-decoration">✦</div>
        <div className="hero-copy">
          <div className="christmas-tag"><Sparkles size={13} /> EDICIÓN ESPECIAL DE NAVIDAD</div>
          <h2>La magia está en<br />lo que <span>compartes.</span></h2>
          <p>Prepara contenido que inspire, conecte y deje huella.</p>
          <button className="hero-button" onClick={() => setActive('Publicaciones')}>
            Explorar publicaciones <ArrowUpRight size={16} />
          </button>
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
        <div><h2>Tu actividad</h2><p>Resumen de tu espacio creativo</p></div>
        <span className="demo-label">DATOS DE DEMOSTRACIÓN</span>
      </div>

      <section className="stats-grid">
        <StatCard icon={ImageIcon} label="Publicaciones" value={posts.length} note="Guardadas en tu espacio" color="purple" />
        <StatCard icon={Eye} label="Alcance" value="2.4K" note="Dato demostrativo" color="blue" />
        <StatCard icon={Heart} label="Interacciones" value="386" note="Dato demostrativo" color="pink" />
        <StatCard
          icon={CalendarDays}
          label="Programadas"
          value={posts.filter(p => p.status === 'Preparado').length}
          note="Preparadas para publicar"
          color="gold"
        />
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
                  <small>{post.type} · {post.category || 'Motivación'} · {post.date}</small>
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
