'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { cn } from '@/lib/utils'
import { Checkbox } from '@/components/ui/checkbox'
import {
  deleteDesfile,
  deleteMovimientoDesfile,
  setMovimientoDesfileCobrado,
  setMovimientoDesfileFacturado,
} from '@/lib/actions'
import { formatFechaCorta, formatPesos } from '@/lib/desfiles-utils'
import { METODO_DESFILE_LABELS, UNIDAD_DESFILE_LABELS } from '@/types/desfiles'
import type { DesfileDetalle, MovimientoDesfile } from '@/types/desfiles'
import { DesfileModal } from './desfile-modal'
import { MovimientoDesfileModal } from './movimiento-desfile-modal'

interface DesfileDetalleClientProps {
  detalle: DesfileDetalle
  esAdmin: boolean
  puedeCobrar: boolean
}

export function DesfileDetalleClient({ detalle, esAdmin, puedeCobrar }: DesfileDetalleClientProps) {
  const router = useRouter()
  const { desfile, movimientos, ingresos, egresos, resultado } = detalle

  const [editOpen, setEditOpen] = useState(false)
  const [movOpen, setMovOpen] = useState(false)
  const [confirmDesfile, setConfirmDesfile] = useState(false)
  const [movAEliminar, setMovAEliminar] = useState<MovimientoDesfile | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [soloSinFacturar, setSoloSinFacturar] = useState(false)
  const [soloSinCobrar, setSoloSinCobrar] = useState(false)
  const [facturadoLocal, setFacturadoLocal] = useState<Record<string, boolean>>({})
  const [cobradoLocal, setCobradoLocal] = useState<Record<string, boolean>>({})

  const estaFacturado = (m: MovimientoDesfile) => facturadoLocal[m.id] ?? m.facturado ?? false
  const estaCobrado = (m: MovimientoDesfile) => cobradoLocal[m.id] ?? m.cobrado ?? false
  const esIngresoPendiente = (m: MovimientoDesfile) =>
    m.origen === 'fuera_de_caja' && m.tipo === 'ingreso' && !estaCobrado(m)

  const movimientosVisibles = useMemo(
    () =>
      movimientos.filter((m) => {
        if (soloSinFacturar && !(m.origen === 'fuera_de_caja' && !(facturadoLocal[m.id] ?? m.facturado ?? false))) {
          return false
        }
        if (soloSinCobrar && !(m.origen === 'fuera_de_caja' && m.tipo === 'ingreso' && !(cobradoLocal[m.id] ?? m.cobrado ?? false))) {
          return false
        }
        return true
      }),
    [movimientos, soloSinFacturar, soloSinCobrar, facturadoLocal, cobradoLocal]
  )

  const pendienteDeCobro = useMemo(
    () =>
      movimientos
        .filter((m) => m.origen === 'fuera_de_caja' && m.tipo === 'ingreso' && !(cobradoLocal[m.id] ?? m.cobrado ?? false))
        .reduce((sum, m) => sum + m.monto, 0),
    [movimientos, cobradoLocal]
  )

  const totalesPorConcepto = useMemo(() => {
    const mapa = new Map<string, { concepto: string; tipo: 'ingreso' | 'egreso'; total: number }>()
    for (const m of movimientos) {
      const concepto = m.concepto ?? 'Sin concepto'
      const key = `${m.tipo}|${concepto}`
      const actual = mapa.get(key) ?? { concepto, tipo: m.tipo, total: 0 }
      actual.total += m.monto
      mapa.set(key, actual)
    }
    return Array.from(mapa.values()).sort(
      (a, b) => (a.tipo === b.tipo ? b.total - a.total : a.tipo === 'ingreso' ? -1 : 1)
    )
  }, [movimientos])

  const entradasVendidas = useMemo(
    () =>
      movimientos
        .filter((m) => m.origen === 'fuera_de_caja')
        .reduce((sum, m) => sum + (m.cantidad ?? 0), 0),
    [movimientos]
  )

  const handleFacturado = async (m: MovimientoDesfile, valor: boolean) => {
    setFacturadoLocal((prev) => ({ ...prev, [m.id]: valor }))
    const result = await setMovimientoDesfileFacturado(m.id, desfile.id, valor)
    if (!result.ok) {
      setFacturadoLocal((prev) => ({ ...prev, [m.id]: !valor }))
      toast.error(result.error)
    }
  }

  const handleCobrado = async (m: MovimientoDesfile, valor: boolean) => {
    setCobradoLocal((prev) => ({ ...prev, [m.id]: valor }))
    const result = await setMovimientoDesfileCobrado(m.id, desfile.id, valor)
    if (!result.ok) {
      setCobradoLocal((prev) => ({ ...prev, [m.id]: !valor }))
      toast.error(result.error)
    }
  }

  const handleDeleteDesfile = async () => {
    setIsDeleting(true)
    const result = await deleteDesfile(desfile.id)
    setIsDeleting(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Desfile eliminado')
    router.push('/desfiles')
  }

  const handleDeleteMovimiento = async () => {
    if (!movAEliminar) return
    setIsDeleting(true)
    const result = await deleteMovimientoDesfile(movAEliminar.id, desfile.id)
    setIsDeleting(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Movimiento eliminado')
    setMovAEliminar(null)
  }

  return (
    <div className="space-y-6">
      <Link
        href="/desfiles"
        className="inline-flex items-center gap-2 text-sm text-[#888888] hover:text-[#E8E8E8] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Desfiles
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-serif text-3xl text-[#E8E8E8] text-balance">{desfile.nombre}</h1>
            <span className="rounded-full border border-[#2A2A2A] px-2.5 py-0.5 text-xs text-[#B09EC9]">
              {UNIDAD_DESFILE_LABELS[desfile.unidad]}
            </span>
          </div>
          <p className="text-sm text-[#888888] mt-2">
            {formatFechaCorta(desfile.fecha)}
            {desfile.cliente ? ` · Cliente: ${desfile.cliente}` : ''}
          </p>
          {desfile.notas && (
            <p className="text-sm text-[#BBBBBB] mt-3 max-w-2xl whitespace-pre-line">{desfile.notas}</p>
          )}
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => setEditOpen(true)}
            className="border-[#2A2A2A] text-[#E5E5E5] hover:bg-[#1A1A1A]"
          >
            <Pencil className="w-4 h-4 mr-2" />
            Editar
          </Button>
          {esAdmin && (
            <Button
              variant="outline"
              onClick={() => setConfirmDesfile(true)}
              className="border-[#2A2A2A] text-[#E07A7A] hover:bg-[#1A1A1A] hover:text-[#E07A7A]"
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Eliminar
            </Button>
          )}
        </div>
      </header>

      <section aria-label="Resumen" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#2A2A2A] bg-[#111111] p-5">
          <p className="text-[10px] uppercase tracking-wider text-[#888888]">Ingresos</p>
          <p className="text-2xl text-[#7EC99A] mt-1">{formatPesos(ingresos)}</p>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#111111] p-5">
          <p className="text-[10px] uppercase tracking-wider text-[#888888]">Egresos</p>
          <p className="text-2xl text-[#E07A7A] mt-1">{formatPesos(egresos)}</p>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#111111] p-5">
          <p className="text-[10px] uppercase tracking-wider text-[#888888]">Resultado</p>
          <p className={cn('text-2xl mt-1', resultado < 0 ? 'text-[#E07A7A]' : 'text-[#E8E8E8]')}>
            {formatPesos(resultado)}
          </p>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#111111] p-5">
          <p className="text-[10px] uppercase tracking-wider text-[#888888]">Pendiente de cobro</p>
          <p className={cn('text-2xl mt-1', pendienteDeCobro > 0 ? 'text-[#C9A96E]' : 'text-[#E8E8E8]')}>
            {formatPesos(pendienteDeCobro)}
          </p>
        </div>
      </section>

      {(totalesPorConcepto.length > 0 || entradasVendidas > 0) && (
        <section aria-label="Totales por concepto" className="space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h2 className="font-serif text-xl text-[#E8E8E8]">Totales por concepto</h2>
            <p className="text-sm text-[#888888]">
              Entradas vendidas: <span className="text-[#E8E8E8] font-medium">{entradasVendidas}</span>
            </p>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {totalesPorConcepto.map((t) => (
              <li
                key={`${t.tipo}|${t.concepto}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-[#2A2A2A] bg-[#111111] px-4 py-2.5"
              >
                <span className="text-sm text-[#E8E8E8] truncate">
                  {t.concepto}
                  <span className="ml-2 text-[10px] uppercase tracking-wider text-[#888888]">
                    {t.tipo === 'ingreso' ? 'Ingreso' : 'Egreso'}
                  </span>
                </span>
                <span className={cn('text-sm font-medium', t.tipo === 'ingreso' ? 'text-[#7EC99A]' : 'text-[#E07A7A]')}>
                  {formatPesos(t.total)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Movimientos" className="space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="font-serif text-xl text-[#E8E8E8]">Movimientos</h2>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-[#BBBBBB] cursor-pointer">
              <Checkbox
                checked={soloSinFacturar}
                onCheckedChange={(v) => setSoloSinFacturar(v === true)}
                aria-label="Mostrar solo movimientos sin facturar"
              />
              Sin facturar
            </label>
            <label className="flex items-center gap-2 text-sm text-[#BBBBBB] cursor-pointer">
              <Checkbox
                checked={soloSinCobrar}
                onCheckedChange={(v) => setSoloSinCobrar(v === true)}
                aria-label="Mostrar solo ingresos sin cobrar"
              />
              Sin cobrar
            </label>
            <Button onClick={() => setMovOpen(true)} className="bg-[#B09EC9] hover:bg-[#9E8CB8] text-black">
              <Plus className="w-4 h-4 mr-2" />
              Agregar movimiento
            </Button>
          </div>
        </div>

        {movimientosVisibles.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#2A2A2A] py-12 text-center text-sm text-[#888888]">
            {movimientos.length === 0
              ? 'Este desfile todavía no tiene movimientos.'
              : 'No hay movimientos que coincidan con el filtro.'}
          </div>
        ) : (
          <ul className="divide-y divide-[#2A2A2A] rounded-lg border border-[#2A2A2A] bg-[#111111]">
            {movimientosVisibles.map((m) => {
              const esCaja = m.origen === 'caja'
              return (
                <li key={`${m.origen}-${m.id}`} className="flex items-center gap-4 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm text-[#E8E8E8]">
                        {m.concepto ?? (m.descripcion || (m.tipo === 'ingreso' ? 'Ingreso' : 'Egreso'))}
                      </span>
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10px] border',
                          esCaja
                            ? 'border-[#C9A96E]/50 text-[#C9A96E]'
                            : 'border-[#B09EC9]/50 text-[#B09EC9]'
                        )}
                        title={esCaja ? 'Se edita en Caja' : undefined}
                      >
                        {esCaja ? 'Caja' : 'Fuera de caja'}
                      </span>
                    </div>
                    <p className="text-xs text-[#888888] mt-0.5 truncate">
                      {formatFechaCorta(m.fecha)}
                      {m.concepto && m.descripcion ? ` · ${m.descripcion}` : ''}
                    </p>
                    {!esCaja && (m.persona || m.metodo || m.cantidad) && (
                      <p className="text-xs text-[#888888] mt-0.5 truncate">
                        {[
                          m.persona,
                          m.metodo ? METODO_DESFILE_LABELS[m.metodo] : null,
                          m.cantidad ? `${m.cantidad} entrada${m.cantidad === 1 ? '' : 's'}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                  {!esCaja && m.tipo === 'ingreso' && (
                    <label
                      className={cn(
                        'flex items-center gap-2 text-xs',
                        esIngresoPendiente(m) ? 'text-[#C9A96E]' : 'text-[#888888]',
                        puedeCobrar ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                      )}
                    >
                      <Checkbox
                        checked={estaCobrado(m)}
                        disabled={!puedeCobrar}
                        onCheckedChange={(v) => handleCobrado(m, v === true)}
                        aria-label={`Cobrado: ${m.concepto ?? 'movimiento'}`}
                      />
                      Cobrado
                    </label>
                  )}
                  {!esCaja && (
                    <label className="flex items-center gap-2 text-xs text-[#888888] cursor-pointer">
                      <Checkbox
                        checked={estaFacturado(m)}
                        onCheckedChange={(v) => handleFacturado(m, v === true)}
                        aria-label={`Facturado: ${m.concepto ?? 'movimiento'}`}
                      />
                      Facturado
                    </label>
                  )}
                  <span className={cn('text-sm font-medium', m.tipo === 'ingreso' ? 'text-[#7EC99A]' : 'text-[#E07A7A]')}>
                    {m.tipo === 'ingreso' ? '+' : '-'}
                    {formatPesos(m.monto)}
                  </span>
                  {!esCaja && esAdmin && (
                    <button
                      type="button"
                      onClick={() => setMovAEliminar(m)}
                      className="p-2 text-[#888888] hover:text-[#E07A7A] transition-colors"
                      aria-label="Eliminar movimiento"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <DesfileModal open={editOpen} onOpenChange={setEditOpen} desfile={desfile} />
      <MovimientoDesfileModal open={movOpen} onOpenChange={setMovOpen} desfileId={desfile.id} />

      <AlertDialog open={confirmDesfile} onOpenChange={setConfirmDesfile}>
        <AlertDialogContent className="bg-[#111111] border-[#2A2A2A] text-[#E5E5E5]">
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar desfile</AlertDialogTitle>
            <AlertDialogDescription className="text-[#888888]">
              Se elimina {desfile.nombre} y sus movimientos fuera de caja. Los movimientos que pasaron por Caja se
              conservan en Caja.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-[#2A2A2A] bg-transparent text-[#E5E5E5] hover:bg-[#1A1A1A]">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isDeleting}
              onClick={(e) => {
                e.preventDefault()
                handleDeleteDesfile()
              }}
              className="bg-[#E07A7A] hover:bg-[#CC6666] text-black"
            >
              {isDeleting ? 'Eliminando...' : 'Eliminar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!movAEliminar} onOpenChange={(open) => !open && setMovAEliminar(null)}>
        <AlertDialogContent className="bg-[#111111] border-[#2A2A2A] text-[#E5E5E5]">
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar movimiento</AlertDialogTitle>
            <AlertDialogDescription className="text-[#888888]">
              {movAEliminar
                ? `Se elimina ${movAEliminar.concepto ?? 'el movimiento'} por ${formatPesos(movAEliminar.monto)}.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-[#2A2A2A] bg-transparent text-[#E5E5E5] hover:bg-[#1A1A1A]">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isDeleting}
              onClick={(e) => {
                e.preventDefault()
                handleDeleteMovimiento()
              }}
              className="bg-[#E07A7A] hover:bg-[#CC6666] text-black"
            >
              {isDeleting ? 'Eliminando...' : 'Eliminar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
