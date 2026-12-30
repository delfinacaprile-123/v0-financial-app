import { PageHeader } from '@/components/page-header'
import { GastosClient } from '@/components/gastos/gastos-client'
import { getGastos, getGastosFijosPlantilla, getGastosFijosOmitidos, getRolActual } from '@/lib/actions'
import type { Gasto, GastoFijoPlantilla, CategoriaGasto } from '@/types/gastos'

export const dynamic = 'force-dynamic'

function mapRowToGasto(row: any): Gasto {
  return {
    id: row.id,
    nombre: row.nombre,
    categoria: row.categoria,
    monto: Number(row.monto),
    frecuencia: row.frecuencia,
    metodo: row.metodo,
    fecha_pago: row.fecha_pago,
    mes_correspondiente: row.mes_correspondiente ?? null,
    pagado: row.pagado ?? false,
    notas: row.notas ?? null,
    registradoPor: row.usuarios?.nombre ?? 'Admin',
    created_at: row.created_at,
  }
}

const CATEGORIAS_VALIDAS: CategoriaGasto[] = ['sueldo', 'impuesto', 'gasto_fijo', 'otro']

function mapRowToPlantilla(row: any): GastoFijoPlantilla {
  return {
    id: row.id,
    nombre: row.nombre,
    categoria: CATEGORIAS_VALIDAS.includes(row.categoria) ? row.categoria : 'gasto_fijo',
    monto_estimado: Number(row.monto_estimado) || 0,
    orden: Number(row.orden) || 0,
    activo: row.activo ?? true,
  }
}

export default async function GastosPage() {
  const [rows, plantillaRows, rol, omitidos] = await Promise.all([
    getGastos(),
    getGastosFijosPlantilla(),
    getRolActual(),
    getGastosFijosOmitidos(),
  ])
  const gastos = (rows ?? []).map(mapRowToGasto)
  const plantilla = plantillaRows.map(mapRowToPlantilla)

  return (
    <div>
      <PageHeader
        title="Gastos"
        description="Sueldos, impuestos y gastos fijos del negocio"
        color="#C9A96E"
      />

      <GastosClient
        initialGastos={gastos}
        plantilla={plantilla}
        omitidos={omitidos}
        esAdmin={rol === 'admin'}
      />
    </div>
  )
}
