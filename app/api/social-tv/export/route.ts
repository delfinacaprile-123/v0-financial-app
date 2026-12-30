import { NextResponse, type NextRequest } from 'next/server'
import { getRolActual } from '@/lib/actions'
import { generarExcelListadoSocialTV } from '@/lib/social-tv-export'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// GET /api/social-tv/export?mes=AAAA-MM -> descarga el listado del mes en .xlsx (admin y administrativa).
export async function GET(request: NextRequest) {
  const rol = await getRolActual()
  if (rol !== 'admin' && rol !== 'administrativa') {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  }

  const mesParam = request.nextUrl.searchParams.get('mes') ?? ''
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(mesParam)
  if (!match) {
    return NextResponse.json({ error: 'Parámetro mes inválido (usar AAAA-MM)' }, { status: 400 })
  }
  const anio = Number(match[1])
  const mes = Number(match[2])

  try {
    const buffer = await generarExcelListadoSocialTV(anio, mes)
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="listado-social-tv-${mesParam}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    console.error('[v0] Error al exportar listado Social TV:', error)
    return NextResponse.json({ error: 'No se pudo generar el listado' }, { status: 500 })
  }
}
