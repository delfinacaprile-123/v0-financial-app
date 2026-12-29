export type TipoMovimiento = 'ingreso' | 'egreso' | 'transferencia'
export type PersonaCaja = 'secretaria' | 'mama'

// Categorias/etiquetas opcionales para clasificar y filtrar movimientos
export type CategoriaMovimiento =
  | 'pago_profesores'
  | 'pago_cuotas'
  | 'el_social_tv'
  | 'pago_modelos'
  | 'sueldos'
  | 'personal_desfile'
  | 'gastos_menores'
  | 'impuestos_servicios'
  | 'insumos'
  | 'otros'
export const CATEGORIA_LABELS: Record<CategoriaMovimiento, string> = {
  pago_profesores: 'Pago profesores',
  pago_cuotas: 'Pago cuotas',
  el_social_tv: 'El Social TV',
  pago_modelos: 'Pago a modelos',
  sueldos: 'Sueldos',
  personal_desfile: 'Personal de desfile',
  gastos_menores: 'Gastos menores: cadetería, café, Uber',
  impuestos_servicios: 'Impuestos y servicios',
  insumos: 'Insumos y materiales',
  otros: 'Otros',
}

export type UnidadMovimiento = 'academia' | 'agencia' | 'social_tv' | 'general'
export const UNIDAD_LABELS: Record<UnidadMovimiento, string> = {
  academia: 'Academia',
  agencia: 'Agencia',
  social_tv: 'Social TV',
  general: 'General',
}

export interface Movimiento {
  id: string
  fecha: string
  tipo: TipoMovimiento
  descripcion: string
  monto: number
  enPoderDe: PersonaCaja
  // Etiqueta opcional (ej: "Pago profesores")
  categoria?: CategoriaMovimiento | null
  unidad?: string | null
  desfile?: string | null
  // Para transferencias
  de?: PersonaCaja
  para?: PersonaCaja
  // Metadata
  registradoPor: string
  created_at: string
}

export interface SaldoPersona {
  persona: PersonaCaja
  nombre: string
  saldo: number
  ultimoMovimiento?: Movimiento
}

export interface ResumenMensual {
  mes: string
  anio: number
  ingresos: number
  egresos: number
  transferencias: number
  saldoFinal: number
}
