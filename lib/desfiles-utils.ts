export function formatPesos(value: number): string {
  const sign = value < 0 ? '-' : ''
  return `${sign}$${Math.abs(value).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`
}

// Las fechas llegan como 'yyyy-MM-dd'; se formatean sin pasar por Date para evitar corrimientos de zona horaria.
export function formatFechaCorta(fecha: string | null | undefined): string {
  if (!fecha) return 'Sin fecha'
  const [y, m, d] = fecha.slice(0, 10).split('-')
  if (!y || !m || !d) return fecha
  return `${d}/${m}/${y}`
}
