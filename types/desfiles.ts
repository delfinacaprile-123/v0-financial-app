export type UnidadDesfile = 'academia' | 'agencia'
export const UNIDADES_DESFILE: UnidadDesfile[] = ['academia', 'agencia']
export const UNIDAD_DESFILE_LABELS: Record<UnidadDesfile, string> = {
  academia: 'Academia',
  agencia: 'Agencia',
}

export type TipoMovimientoDesfile = 'ingreso' | 'egreso'
export const TIPOS_MOVIMIENTO_DESFILE: TipoMovimientoDesfile[] = ['ingreso', 'egreso']

export const CONCEPTOS_DESFILE = [
  'Participación',
  'Venta de entradas',
  'Personal de desfile',
  'Vestidoras',
  'Producción',
  'Otros',
] as const
export type ConceptoDesfile = (typeof CONCEPTOS_DESFILE)[number]

// Categoría de caja que se usa cuando un egreso del desfile pasa por Caja.
export const CATEGORIA_CAJA_POR_CONCEPTO: Record<
  ConceptoDesfile,
  'personal_desfile' | 'pago_modelos' | 'otros'
> = {
  'Participación': 'pago_modelos',
  'Venta de entradas': 'otros',
  'Personal de desfile': 'personal_desfile',
  'Vestidoras': 'personal_desfile',
  'Producción': 'otros',
  'Otros': 'otros',
}

export type PersonaDesfile = 'secretaria' | 'mama'

export interface Desfile {
  id: string
  nombre: string
  fecha: string | null
  unidad: UnidadDesfile
  cliente: string | null
  notas: string | null
  created_at: string
}

export interface DesfileConTotales extends Desfile {
  ingresos: number
  egresos: number
  resultado: number
}

export type OrigenMovimientoDesfile = 'caja' | 'fuera_de_caja'

export interface MovimientoDesfile {
  id: string
  origen: OrigenMovimientoDesfile
  tipo: TipoMovimientoDesfile
  concepto: string | null
  descripcion: string | null
  monto: number
  fecha: string
}

export interface DesfileDetalle {
  desfile: Desfile
  movimientos: MovimientoDesfile[]
  ingresos: number
  egresos: number
  resultado: number
}

export interface DesfileInput {
  nombre: string
  fecha: string
  unidad: UnidadDesfile
  cliente?: string | null
  notas?: string | null
}

export interface MovimientoDesfileInput {
  desfileId: string
  tipo: TipoMovimientoDesfile
  concepto: ConceptoDesfile
  descripcion?: string | null
  monto: number
  fecha: string
  pasoPorCaja: boolean
  // Solo se usa (y es obligatorio) cuando pasoPorCaja es true
  enPoderDe?: PersonaDesfile
}

export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string }
