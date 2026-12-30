import { notFound } from 'next/navigation'
import { DesfileDetalleClient } from '@/components/desfiles/desfile-detalle-client'
import { getDesfileDetalle, getRolActual } from '@/lib/actions'

export const dynamic = 'force-dynamic'

export default async function DesfileDetallePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [detalle, rol] = await Promise.all([getDesfileDetalle(id), getRolActual()])
  if (!detalle) notFound()

  return <DesfileDetalleClient detalle={detalle} esAdmin={rol === 'admin'}
      puedeCobrar={rol === 'admin' || rol === 'administrativa'}
    />
}
