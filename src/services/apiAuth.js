// Origen y autenticación compartidos para llamar al backend.
// En local usa el proxy de Vite; en producción apunta al backend de Render.
// VITE_API_SECRET debe coincidir con API_SECRET del servidor. Ojo: todo lo
// que empieza por VITE_ queda visible en el bundle del navegador, así que
// esto protege contra llamadas ajenas casuales, no es un secreto fuerte:
// la defensa real es no exponer el token de Instagram y rotar el secreto.
export const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
export const API_BASE = `${API_ORIGIN}/api`

const API_SECRET = import.meta.env.VITE_API_SECRET || ''

export function authHeaders(extra = {}) {
  return {
    ...extra,
    ...(API_SECRET ? { Authorization: `Bearer ${API_SECRET}` } : {}),
  }
}
