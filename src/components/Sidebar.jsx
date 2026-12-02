import {
  LayoutDashboard, Image as ImageIcon, Clapperboard, CalendarDays,
  BarChart3, Settings, Sparkles, MoreHorizontal,
  PawPrint, ChevronRight, Wand2
} from 'lucide-react'
import { navigation } from '../data/initialPosts'

const iconMap = {
  dashboard: LayoutDashboard,
  image: ImageIcon,
  reels: Clapperboard,
  ai: Wand2,
  calendar: CalendarDays,
  stats: BarChart3,
}

export function Sidebar({ active, setActive }) {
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
        {navigation.map(({ id, icon }) => {
          const IconComponent = iconMap[icon] || Sparkles
          return (
            <button
              key={id}
              className={`nav-item ${active === id ? 'active' : ''}`}
              onClick={() => setActive(id)}
            >
              <IconComponent size={19} />
              <span>{id}</span>
              {active === id && <ChevronRight size={15} className="nav-arrow" />}
            </button>
          )
        })}
      </nav>

      <div className="nav-label settings-label">PREFERENCIAS</div>
      <button
        className={`nav-item ${active === 'Configuración' ? 'active' : ''}`}
        onClick={() => setActive('Configuración')}
      >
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
