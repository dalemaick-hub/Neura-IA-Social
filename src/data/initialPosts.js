export const navigation = [
  { id: 'Dashboard', icon: 'dashboard' },
  { id: 'Publicaciones', icon: 'image' },
  { id: 'Reels', icon: 'reels' },
  { id: 'Estudio IA', icon: 'ai' },
  { id: 'Calendario', icon: 'calendar' },
  { id: 'Estadísticas', icon: 'stats' },
]

export const CATEGORY_OPTIONS = ['Motivación', 'Disciplina', 'Reflexiones']

export const initialMetrics = {
  followers: '0',
  reach: '0',
  interactions: '0',
  updatedAt: 'Sin actualizar',
}

export const initialPosts = [
  {
    id: 1,
    title: 'Nunca dejes de creer en ti',
    type: 'Imagen',
    category: 'Motivación',
    status: 'Preparado',
    date: '26 NOV',
    scheduledDate: '2026-11-26',
    color: 'purple',
    imageUrl: '',
    copy: 'Incluso en los días silenciosos estás construyendo tu mejor versión. Confía en el proceso.',
    hashtags: '#motivacion #crecimientopersonal #mentalidad #neurasocial',
    script: ''
  },
  {
    id: 2,
    title: 'Pequeños pasos, grandes cambios',
    type: 'Reel',
    category: 'Disciplina',
    status: 'Borrador',
    date: '27 NOV',
    scheduledDate: '2026-11-27',
    color: 'blue',
    imageUrl: '',
    copy: 'No necesitas hacerlo perfecto hoy, solo necesitas no rendirte.',
    hashtags: '#disciplina #habitos #constancia #reelsmotivacion',
    script: 'GANCHO (0-3s): Si hoy sientes que avanzas lento, escucha esto.\nDESARROLLO: La constancia vence al talento cuando el talento no es constante.\nCIERRE: Guarda este Reel para recordarlo mañana.'
  },
  {
    id: 3,
    title: 'Tu historia todavía se está escribiendo',
    type: 'Imagen',
    category: 'Reflexiones',
    status: 'Publicado',
    date: '24 NOV',
    scheduledDate: '2026-11-24',
    color: 'gold',
    imageUrl: '',
    copy: 'Lo mejor de tu camino aún no ha llegado. Sigue adelante con calma y propósito.',
    hashtags: '#reflexiones #inspiracion #proposito #taviis21',
    script: ''
  },
]
