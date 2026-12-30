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
  'Inscripción',
  'Entradas',
  'Promo',
  'Fotos',
  'Otros',
] as const
export type ConceptoDesfile = (typeof CONCEPTOS_DESFILE)[number]

export const CONCEPTO_ENTRADAS: ConceptoDesfile = 'Entradas'

export type MetodoDesfile = 'efectivo' | 'transferencia'
export const METODOS_DESFILE: MetodoDesfile[] = ['efectivo', 'transferencia']
export const METODO_DESFILE_LABELS: Record<MetodoDesfile, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
}

// Categoría de caja que se usa cuando un egreso del desfile pasa por Caja.
// Inscripción, Entradas, Promo y Fotos son ingresos y no tienen categoría.
export const CATEGORIA_CAJA_POR_CONCEPTO: Record<
  ConceptoDesfile,
  'personal_desfile' | 'pago_modelos' | 'otros' | null
> = {
  'Participación': 'pago_modelos',
  'Venta de entradas': 'otros',
  'Personal de desfile': 'personal_desfile',
  'Vestidoras': 'personal_desfile',
  'Producción': 'otros',
  'Inscripción': null,
  'Entradas': null,
  'Promo': null,
  'Fotos': null,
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
  // Solo para movimientos fuera de caja
  persona?: string | null
  metodo?: MetodoDesfile | null
  cantidad?: number | null
  facturado?: boolean
  cobrado?: boolean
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
  // Solo para movimientos fuera de caja
  persona?: string | null
  metodo?: MetodoDesfile | null
  cantidad?: number | null
  // Solo ingresos fuera de caja; si no viene, se asume cobrado cuando el método es efectivo
  cobrado?: boolean
  // Solo se usa (y es obligatorio) cuando pasoPorCaja es true
  enPoderDe?: PersonaDesfile
}

export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string }
