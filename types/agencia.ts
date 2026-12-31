export type TipoServicio = 'desfile' | 'produccion' | 'foto' | 'promo' | 'otro'
export type EstadoTrabajo = 'cobrado' | 'facturado' | 'pendiente'
import { parseFechaLocal } from '@/lib/utils'

export type MetodoPago = 'transferencia' | 'mercadopago' | 'efectivo' | 'canje'
export type MetodoPagoModelo = 'efectivo' | 'transferencia'

export interface ModeloAsignada {
  id: string
  nombre: string
  cachet: number
  cobrado: boolean
  fecha_pago: string | null
  metodo_pago: MetodoPagoModelo
}

export const metodoPagoModeloConfig: Record<MetodoPagoModelo, { label: string }> = {
  efectivo: { label: 'Efectivo' },
  transferencia: { label: 'Transferencia' },
}

// Resumen del pago a modelos: true solo si hay modelos y todas están pagadas
export function resumenPagoModelos(modelos: ModeloAsignada[]): {
  total: number
  pagadas: number
  todasPagadas: boolean
} {
  const pagadas = modelos.filter((m) => m.cobrado).length
  return { total: modelos.length, pagadas, todasPagadas: modelos.length > 0 && pagadas === modelos.length }
}

export interface DatosValidacionTrabajo {
  cliente: string
  fecha: string
  monto_cobrado: number
  estado: string
  metodo: string
  modelos: { nombre: string; cachet: number }[]
}

// Devuelve la lista de problemas que bloquean el guardado (vacía si es válido).
// Pendiente admite monto cobrado 0; Canje admite monto cobrado 0 y cachet 0.
export function validarTrabajo(d: DatosValidacionTrabajo): string[] {
  const errores: string[] = []
  const esCanje = d.metodo === 'canje'
  const modelosConNombre = d.modelos.filter((m) => m.nombre.trim() !== '')

  if (!d.cliente.trim()) errores.push('Seleccioná o creá un cliente.')
  if (!d.fecha) errores.push('Ingresá la fecha del trabajo.')
  if (modelosConNombre.length === 0) errores.push('Agregá al menos una modelo con nombre.')

  if (!esCanje && d.estado !== 'pendiente' && !(d.monto_cobrado > 0)) {
    errores.push('El monto cobrado debe ser mayor a 0 (solo puede ser 0 si el estado es Pendiente o el método es Canje).')
  }
  if (!esCanje) {
    const sinCachet = modelosConNombre.filter((m) => !(m.cachet > 0))
    if (sinCachet.length > 0) {
      errores.push(
        `El cachet debe ser mayor a 0 para: ${sinCachet.map((m) => m.nombre.trim()).join(', ')} (solo puede ser 0 si el método es Canje).`
      )
    }
  }
  return errores
}

export interface Trabajo {
  id: string
  cliente_id: string
  cliente: Cliente
  tipo: TipoServicio
  // Fecha de producción
  fecha: string
  // Fecha de cobro: es la fecha principal del trabajo; si es null rige `fecha`
  fecha_cobro: string | null
  monto_cobrado: number
  estado: EstadoTrabajo
  metodo_pago: MetodoPago
  notas?: string
  modelos: ModeloAsignada[]
  created_at?: string
}

// Fecha que determina el período (mes) de un trabajo: fecha_cobro ?? fecha
export function fechaPrincipalTrabajo(t: { fecha: string; fecha_cobro?: string | null }): string {
  return t.fecha_cobro ?? t.fecha
}

export interface Cliente {
  id: string
  nombre: string
  activo: boolean
  created_at?: string
}

export interface TrabajoConGanancia extends Trabajo {
  total_cachets: number
  ganancia_neta: number
}

export interface ResumenTipoServicio {
  tipo: TipoServicio
  total_ingresado: number
  cantidad_trabajos: number
  ganancia_neta: number
}

export interface ClienteConEstadisticas extends Cliente {
  cantidad_trabajos: number
  total_generado: number
  ganancia_neta: number
}

// Helper para formatear montos en ARS
export function formatARS(monto: number): string {
  return `$ ${monto.toLocaleString('es-AR')}`
}

// Helper para formatear fechas
export function formatFecha(fecha: string): string {
  const date = parseFechaLocal(fecha)
  return date.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  })
}

// Labels y colores por tipo de servicio
export const tipoServicioConfig: Record<TipoServicio, { label: string; icon: string; color: string }> = {
  desfile: { label: 'Desfile', icon: '🎭', color: '#E879F9' },
  produccion: { label: 'Producción', icon: '🎬', color: '#F97316' },
  foto: { label: 'Foto', icon: '📷', color: '#22D3EE' },
  promo: { label: 'Promo', icon: '📢', color: '#A3E635' },
  otro: { label: 'Otro', icon: '📋', color: '#94A3B8' },
}

export const estadoTrabajoConfig: Record<EstadoTrabajo, { label: string; color: string }> = {
  cobrado: { label: 'Cobrado', color: '#4ADE80' },
  facturado: { label: 'Facturado', color: '#60A5FA' },
  pendiente: { label: 'Pendiente', color: '#C9A96E' },
}

export const metodoPagoConfig: Record<MetodoPago, { label: string }> = {
  transferencia: { label: 'Transferencia' },
  mercadopago: { label: 'Mercado Pago' },
  efectivo: { label: 'Efectivo' },
  canje: { label: 'Canje' },
}
