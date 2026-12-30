import ExcelJS from 'exceljs'
import { createClient } from '@/lib/supabase/server'
import { metodoPagoTVConfig, type MetodoPagoTV } from '@/types/social-tv'

export interface FilaListadoSocialTV {
  cliente: string
  monto: number
  facturado: boolean
  facturaEnviada: boolean
  cobrado: boolean
  fechaPago: string
  metodo: string
  nota: string
}

function formatearFechaISO(fecha: string | null | undefined): string {
  if (!fecha) return ''
  const [anio, mes, dia] = String(fecha).slice(0, 10).split('-')
  if (!anio || !mes || !dia) return String(fecha)
  return `${dia}/${mes}/${anio}`
}

function etiquetaMetodo(metodo: string | null | undefined): string {
  if (!metodo) return ''
  return metodoPagoTVConfig[metodo as MetodoPagoTV]?.label ?? metodo
}

const siNo = (valor: boolean) => (valor ? 'Sí' : 'No')

// El campo `mes` llega inconsistente ("2026-07" o "07"), así que se compara por número de mes.
export async function getListadoSocialTV(anio: number, mes: number): Promise<FilaListadoSocialTV[]> {
  const supabase = await createClient()
  const mm = String(mes).padStart(2, '0')

  const [pagosRes, notasRes, unidadesRes] = await Promise.all([
    supabase
      .from('pagos_social_tv')
      .select(
        'id, cliente_id, mes, monto, monto_extra, descripcion_extra, pagado, fecha_pago, metodo, facturado, factura_enviada, clientes(nombre, monto_mensual)'
      )
      .eq('anio', anio),
    supabase.from('notas_social_tv').select('cliente_id, nota').eq('anio', anio).eq('mes', mes),
    supabase.from('unidades_negocio').select('id, nombre'),
  ])

  if (pagosRes.error) throw pagosRes.error
  if (notasRes.error) throw notasRes.error
  if (unidadesRes.error) throw unidadesRes.error

  // Misma normalización que la página de Social TV: la unidad puede ser 'Social TV' o 'social_tv'.
  const unidadTV = ((unidadesRes.data ?? []) as any[]).find((u) =>
    u.nombre?.toLowerCase().replace(/[\s_]/g, '').includes('socialtv')
  )
  let clientesActivos: any[] = []
  if (unidadTV) {
    const clientesRes = await supabase
      .from('clientes')
      .select('id, nombre, monto_mensual, activo, tipo_cliente, created_at')
      .eq('unidad_negocio_id', unidadTV.id)
    if (clientesRes.error) throw clientesRes.error
    const finDeMes = new Date(Date.UTC(anio, mes, 1)).toISOString()
    clientesActivos = ((clientesRes.data ?? []) as any[]).filter(
      (c) =>
        (c.activo ?? true) &&
        c.tipo_cliente !== 'no_fijo' &&
        (!c.created_at || String(c.created_at) < finDeMes)
    )
  }

  const pagosDelMes = ((pagosRes.data ?? []) as any[]).filter(
    (p) => String(p.mes).split('-').pop()!.padStart(2, '0') === mm
  )
  const notaPorCliente = new Map<string, string>(
    ((notasRes.data ?? []) as any[]).map((n) => [n.cliente_id as string, String(n.nota ?? '')])
  )

  const porCliente = new Map<string, any[]>()
  for (const pago of pagosDelMes) {
    const lista = porCliente.get(pago.cliente_id) ?? []
    lista.push(pago)
    porCliente.set(pago.cliente_id, lista)
  }

  const filas: FilaListadoSocialTV[] = []
  for (const [clienteId, pagos] of porCliente) {
    const esExtra = (p: any) => Number(p.monto_extra ?? 0) > 0
    const mensual = pagos.find((p) => !esExtra(p))
    const extras = pagos.filter(esExtra)
    const principal = mensual ?? pagos[0]
    const cliente = Array.isArray(principal.clientes) ? principal.clientes[0] : principal.clientes

    const montoMensual = mensual ? Number(mensual.monto ?? cliente?.monto_mensual ?? 0) : 0
    const montoExtra = extras.reduce((acc, p) => acc + Number(p.monto_extra ?? 0), 0)

    const partesNota: string[] = []
    for (const extra of extras) {
      if (extra.descripcion_extra) partesNota.push(`Extra: ${String(extra.descripcion_extra).trim()}`)
    }
    const notaMes = notaPorCliente.get(clienteId)?.trim()
    if (notaMes) partesNota.push(notaMes)

    filas.push({
      cliente: cliente?.nombre ?? 'Sin nombre',
      monto: montoMensual + montoExtra,
      facturado: Boolean(principal.facturado),
      facturaEnviada: Boolean(principal.factura_enviada),
      cobrado: pagos.every((p) => Boolean(p.pagado)),
      fechaPago: formatearFechaISO(principal.fecha_pago),
      metodo: etiquetaMetodo(principal.metodo),
      nota: partesNota.join(' | '),
    })
  }

  for (const cliente of clientesActivos) {
    if (porCliente.has(cliente.id)) continue
    const notaMes = notaPorCliente.get(cliente.id)?.trim() ?? ''
    filas.push({
      cliente: cliente.nombre ?? 'Sin nombre',
      monto: Number(cliente.monto_mensual ?? 0),
      facturado: false,
      facturaEnviada: false,
      cobrado: false,
      fechaPago: '',
      metodo: '',
      nota: notaMes,
    })
  }

  return filas.sort((a, b) => a.cliente.localeCompare(b.cliente, 'es'))
}

export async function generarExcelListadoSocialTV(anio: number, mes: number): Promise<Buffer> {
  const filas = await getListadoSocialTV(anio, mes)
  const mm = String(mes).padStart(2, '0')

  const workbook = new ExcelJS.Workbook()
  const hoja = workbook.addWorksheet(`Social TV ${anio}-${mm}`)

  hoja.columns = [
    { header: 'Cliente', key: 'cliente', width: 30 },
    { header: 'Monto facturado', key: 'monto', width: 18 },
    { header: 'Facturado', key: 'facturado', width: 12 },
    { header: 'Factura enviada', key: 'facturaEnviada', width: 16 },
    { header: 'Cobrado', key: 'cobrado', width: 11 },
    { header: 'Fecha de pago', key: 'fechaPago', width: 15 },
    { header: 'Método', key: 'metodo', width: 16 },
    { header: 'Nota', key: 'nota', width: 50 },
  ]

  const encabezado = hoja.getRow(1)
  encabezado.font = { bold: true }
  encabezado.alignment = { vertical: 'middle' }
  hoja.views = [{ state: 'frozen', ySplit: 1 }]

  for (const fila of filas) {
    hoja.addRow({
      cliente: fila.cliente,
      monto: fila.monto,
      facturado: siNo(fila.facturado),
      facturaEnviada: siNo(fila.facturaEnviada),
      cobrado: siNo(fila.cobrado),
      fechaPago: fila.fechaPago,
      metodo: fila.metodo,
      nota: fila.nota,
    })
  }

  const totalFacturado = filas.reduce((acc, f) => acc + f.monto, 0)
  const totalCobrado = filas.filter((f) => f.cobrado).reduce((acc, f) => acc + f.monto, 0)

  hoja.addRow({})
  const filaTotal = hoja.addRow({ cliente: 'TOTAL', monto: totalFacturado })
  const filaCobrado = hoja.addRow({ cliente: 'Total cobrado', monto: totalCobrado })
  filaTotal.font = { bold: true }
  filaCobrado.font = { bold: true }

  hoja.getColumn('monto').numFmt = '"$" #,##0.00'
  hoja.getColumn('monto').alignment = { horizontal: 'right' }
  hoja.getColumn('nota').alignment = { wrapText: true, vertical: 'top' }

  const datos = await workbook.xlsx.writeBuffer()
  return Buffer.from(datos as ArrayBuffer)
}
