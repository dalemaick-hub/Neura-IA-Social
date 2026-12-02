import { useState } from 'react'
import {
  LayoutDashboard, Image, Clapperboard, CalendarDays,
  BarChart3, Settings, Plus, Search, Bell, Sparkles,
  Heart, Eye, ArrowUpRight, MoreHorizontal,
  PawPrint, Clock, ChevronRight,
  CheckCircle2, FileText, Instagram
} from 'lucide-react'
import './App.css'

const navigation = [
  { id: 'Dashboard', icon: LayoutDashboard },
  { id: 'Publicaciones', icon: Image },
  { id: 'Reels', icon: Clapperboard },
  { id: 'Calendario', icon: CalendarDays },
  { id: 'Estadísticas', icon: BarChart3 },
]

const initialPosts = [
  { id: 1, title: 'Nunca dejes de creer en ti', type: 'Imagen', status: 'Preparado', date: '26 NOV', color: 'purple' },
  { id: 2, title: 'Pequeños pasos, grandes cambios', type: 'Reel', status: 'Borrador', date: '27 NOV', color: 'blue' },
  { id: 3, title: 'Tu historia todavía se está escribiendo', type: 'Imagen', status: 'Publicado', date: '24 NOV', color: 'gold' },
]

function Sidebar({ active, setActive }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-icon"><Sparkles size={22} /></div>
        <div>
          <h2>NEURA<span>.</span></h2>
          <small>SOCIAL STUDIO</small>
        </div>
      </div>

      <div className="season-label">
        <Sparkles size={13} /> LUNA CHRISTMAS EDITION
      </div>

      <div className="nav-label">ESPACIO DE TRABAJO</div>
      <nav>
        {navigation.map(({ id, icon: Icon }) => (
          <button key={id} className={`nav-item ${active === id ? 'active' : ''}`} onClick={() => setActive(id)}>
            <Icon size={19} />
            <span>{id}</span>
            {active === id && <ChevronRight size={15} className="nav-arrow" />}
          </button>
        ))}
      </nav>

      <div className="nav-label settings-label">PREFERENCIAS</div>
      <button className={`nav-item ${active === 'Configuración' ? 'active' : ''}`} onClick={() => setActive('Configuración')}>
        <Settings size={19} /><span>Configuración</span>
      </button>

      <div className="sidebar-bottom">
        <div className="luna-card">
          <div className="luna-glow"><PawPrint size={27} /></div>
          <div>
            <strong>El rincón de Luna</strong>
            <small>Tu inspiración diaria</small>
          </div>
          <Sparkles size={16} className="luna-star" />
        </div>
        <div className="profile">
          <div className="avatar">D</div>
          <div><strong>Mi espacio</strong><small>@taviis21</small></div>
          <MoreHorizontal size={19} />
        </div>
      </div>
    </aside>
  )
}

function Header({ active }) {
  return (
    <header className="topbar">
      <div className="breadcrumb">NEURA SOCIAL <span>/</span> <strong>{active}</strong></div>
      <div className="top-actions">
        <div className="search-box"><Search size={16} /><span>Buscar contenido...</span><kbd>⌘ K</kbd></div>
        <button className="icon-button"><Bell size={19} /><i /></button>
        <div className="top-avatar">D</div>
      </div>
    </header>
  )
}

function StatCard({ icon: Icon, label, value, note, color }) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${color}`}><Icon size={20} /></div>
      <span className="stat-label">{label}</span>
      <div className="stat-value">{value}</div>
      <div className="stat-note">{note}</div>
    </div>
  )
}

function Dashboard({ posts, setActive, addPost }) {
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
          <button className="hero-button" onClick={() => setActive('Publicaciones')}>Explorar publicaciones <ArrowUpRight size={16} /></button>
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
        <StatCard icon={Image} label="Publicaciones" value="12" note="Contenido de ejemplo" color="purple" />
        <StatCard icon={Eye} label="Alcance" value="2.4K" note="Dato demostrativo" color="blue" />
        <StatCard icon={Heart} label="Interacciones" value="386" note="Dato demostrativo" color="pink" />
        <StatCard icon={CalendarDays} label="Programadas" value={posts.filter(p => p.status === 'Preparado').length} note="Preparadas para publicar" color="gold" />
      </section>

      <section className="lower-grid">
        <div className="panel posts-panel">
          <div className="panel-heading">
            <div><h3>Contenido reciente</h3><p>Tus últimas ideas y publicaciones</p></div>
            <button className="text-button" onClick={() => setActive('Publicaciones')}>Ver todo <ArrowUpRight size={15} /></button>
          </div>
          <div className="post-list">
            {posts.slice(0, 4).map(post => (
              <div className="post-row" key={post.id}>
                <div className={`post-thumb ${post.color}`}><Sparkles size={21} /></div>
                <div className="post-info"><strong>{post.title}</strong><small>{post.type} · {post.date}</small></div>
                <span className={`status ${post.status.toLowerCase()}`}>{post.status}</span>
                <MoreHorizontal size={18} className="muted-icon" />
              </div>
            ))}
          </div>
        </div>

        <div className="panel luna-panel">
          <div className="panel-heading"><div><h3>Un momento con Luna</h3><p>La inspiración de este estudio</p></div><PawPrint size={19} /></div>
          <div className="luna-placeholder">
            <div className="luna-orbit orbit-one" /><div className="luna-orbit orbit-two" />
            <div className="luna-emoji">🐾</div>
            <Sparkles className="luna-spark spark-a" size={20} />
            <Sparkles className="luna-spark spark-b" size={14} />
          </div>
          <div className="luna-quote">"Cada pequeño paso también es parte de una gran aventura."</div>
          <span className="luna-signature">— Luna ✨</span>
        </div>
      </section>
    </>
  )
}

function ContentPage({ active, posts, addPost }) {
  const descriptions = {
    Publicaciones: 'Organiza tus ideas, prepara tus textos y gestiona tu contenido.',
    Reels: 'Convierte tus ideas en vídeos que conecten con tu comunidad.',
    Calendario: 'Visualiza y organiza tu planificación de contenido.',
    Estadísticas: 'Analiza el rendimiento de tus publicaciones con datos reales.',
    Configuración: 'Personaliza tu espacio creativo.'
  }

  return (
    <section className="content-page">
      <div className="page-title-row">
        <div><div className="eyebrow"><Sparkles size={14} /> NEURA CREATIVE SPACE</div><h1>{active}</h1><p>{descriptions[active]}</p></div>
        {active !== 'Estadísticas' && active !== 'Configuración' && <button className="primary-button" onClick={addPost}><Plus size={18} /> Crear contenido</button>}
      </div>

      {active === 'Publicaciones' && (
        <div className="panel page-panel">
          <h3>Tu biblioteca de contenido</h3>
          {posts.map(post => <div className="post-row" key={post.id}><div className={`post-thumb ${post.color}`}><Image size={20}/></div><div className="post-info"><strong>{post.title}</strong><small>{post.type} · {post.date}</small></div><span className={`status ${post.status.toLowerCase()}`}>{post.status}</span></div>)}
        </div>
      )}

      {active === 'Reels' && <div className="empty-panel"><Clapperboard size={38}/><h3>Tu próximo Reel empieza aquí</h3><p>Guarda ideas, escribe guiones y prepara tus vídeos.</p><button className="primary-button" onClick={addPost}><Plus size={17}/> Crear guion</button></div>}

      {active === 'Calendario' && <div className="panel calendar-panel"><h3>Noviembre 2026</h3><div className="calendar-grid">{['L','M','X','J','V','S','D', ...Array.from({length:35},(_,i)=>i<6?'':i-5)].map((day,i)=><div key={i} className={`calendar-day ${day === 25 ? 'today' : ''}`}>{day}</div>)}</div><p className="calendar-note"><Clock size={15}/> Planifica tus publicaciones. La publicación en Instagram será manual.</p></div>}

      {active === 'Estadísticas' && <div className="empty-panel"><BarChart3 size={38}/><h3>Tu análisis comienza aquí</h3><p>Introduce tus estadísticas reales de Instagram para analizar tu crecimiento. No mostramos métricas reales todavía.</p><span className="demo-label">SIN DATOS REALES CONECTADOS</span></div>}

      {active === 'Configuración' && <div className="panel page-panel"><h3>Tu espacio</h3><div className="settings-row"><Instagram size={20}/><div><strong>Cuenta de Instagram</strong><small>@taviis21 · Cuenta personal · Publicación manual</small></div><CheckCircle2 size={18} className="success-icon"/></div><div className="settings-row"><Sparkles size={20}/><div><strong>Identidad visual</strong><small>Navidad · Violeta · Azul eléctrico · Dorado</small></div></div><div className="settings-row"><FileText size={20}/><div><strong>Modo de trabajo</strong><small>Espacio privado local</small></div></div></div>}
    </section>
  )
}

export default function App() {
  const [active, setActive] = useState('Dashboard')
  const [posts, setPosts] = useState(initialPosts)

  function addPost() {
    const newPost = {
      id: Date.now(),
      title: 'Nueva idea por desarrollar',
      type: active === 'Reels' ? 'Reel' : 'Imagen',
      status: 'Borrador',
      date: 'HOY',
      color: 'purple'
    }
    setPosts(current => [newPost, ...current])
    setActive('Publicaciones')
  }

  return (
    <div className="app-shell">
      <Sidebar active={active} setActive={setActive}/>
      <main className="main-area">
        <Header active={active}/>
        <div className="page-content">
          {active === 'Dashboard'
            ? <Dashboard posts={posts} setActive={setActive} addPost={addPost}/>
            : <ContentPage active={active} posts={posts} addPost={addPost}/>}
          <footer className="footer"><span>NEURA SOCIAL © 2026</span><span>Made with <Heart size={12}/> and a little magic by Luna</span></footer>
        </div>
      </main>
    </div>
  )
}
