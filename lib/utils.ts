import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Convierte 'YYYY-MM-DD' (o un timestamp ISO) en una fecha local a medianoche.
// new Date('YYYY-MM-DD') se interpreta como UTC y en Argentina (UTC-3) muestra el día anterior.
export function parseFechaLocal(fecha: string): Date {
  const [y, m, d] = fecha.slice(0, 10).split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

// Fecha de hoy en hora local, formato YYYY-MM-DD.
// toISOString() usa UTC y después de las 21h en Argentina devuelve el día siguiente.
export function hoyLocal(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
