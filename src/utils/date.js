export const MONTHS_ES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']

export const MONTHS_ES_FULL = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
]

export function toIsoDate(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function monthIso(date = new Date()) {
  return toIsoDate(date).slice(0, 7)
}

export function formatShortDate(isoDate) {
  const base = isoDate && isoDate.includes('-') ? isoDate : toIsoDate()
  const [, monthStr, dayStr] = base.split('-')
  return `${dayStr} ${MONTHS_ES[Number(monthStr) - 1] || ''}`.trim()
}
