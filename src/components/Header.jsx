import { Search, Bell } from 'lucide-react'

export function Header({ active }) {
  return (
    <header className="topbar">
      <div className="breadcrumb">NEURA SOCIAL <span>/</span> <strong>{active}</strong></div>
      <div className="top-actions">
        <div className="search-box"><Search size={16} /><span>Buscar contenido...</span><kbd>⌘ K</kbd></div>
        <button className="icon-button" aria-label="Notificaciones"><Bell size={19} /><i /></button>
        <div className="top-avatar">D</div>
      </div>
    </header>
  )
}
