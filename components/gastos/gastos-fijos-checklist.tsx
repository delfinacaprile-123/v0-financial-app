'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { Ban, ListChecks, Settings2, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  marcarGastoFijoPagado,
  desmarcarGastoFijoPagado,
  omitirGastoFijoMes,
  revertirOmisionGastoFijoMes,
} from '@/lib/actions'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { GastosFijosListaModal } from './gastos-fijos-lista-modal'
import type { Gasto, GastoFijoPlantilla } from '@/types/gastos'
import { CATEGORIA_LABELS } from '@/types/gastos'

export interface GastoFijoOmitido {
  plantilla_id: string
  mes: string
}

interface GastosFijosChecklistProps {
  plantilla: GastoFijoPlantilla[]
  gastos: Gasto[]
  omitidos: GastoFijoOmitido[]
  esAdmin: boolean
}

const MESES_ATRAS = 18

function opcionesDeMes() {
  const hoy = new Date()
  const opciones: { value: string; label: string }[] = []
  for (let delta = 1; delta >= -MESES_ATRAS; delta--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() + delta, 1)
    const label = format(d, 'LLLL yyyy', { locale: es })
    opciones.push({
      value: format(d, 'yyyy-MM'),
      label: label.charAt(0).toUpperCase() + label.slice(1),
    })
  }
  return opciones
}

function formatARS(n: number) {
  return `$ ${n.toLocaleString('es-AR')}`
}

export function GastosFijosChecklist({ plantilla, gastos, omitidos, esAdmin }: GastosFijosChecklistProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [mes, setMes] = useState(() => format(new Date(), 'yyyy-MM'))
  const [pagarItem, setPagarItem] = useState<GastoFijoPlantilla | null>(null)
  const [monto, setMonto] = useState('')
  const [fechaPago, setFechaPago] = useState('')
  const [listaOpen, setListaOpen] = useState(false)

  const opciones = useMemo(() => opcionesDeMes(), [])

  const filas = useMemo(() => {
    return plantilla.map((item) => {
      const nombre = item.nombre.trim().toLowerCase()
      const gasto = gastos.find(
        (g) => g.pagado && g.mes_correspondiente === mes && g.nombre.trim().toLowerCase() === nombre
      )
      const omitido = !gasto && omitidos.some((o) => o.plantilla_id === item.id && o.mes === mes)
      return { item, gasto, omitido }
    })
  }, [plantilla, gastos, omitidos, mes])

  const aplicables = filas.filter((f) => !f.omitido).length
  const cantidadOmitidos = filas.length - aplicables
  const pagados = filas.filter((f) => f.gasto).length
  const totalMes = filas.reduce((sum, f) => sum + (f.omitido ? 0 : (f.gasto?.monto ?? 0)), 0)

  const handleOmitir = (item: GastoFijoPlantilla, omitir: boolean) => {
    startTransition(async () => {
      try {
        if (omitir) await omitirGastoFijoMes(item.id, mes)
        else await revertirOmisionGastoFijoMes(item.id, mes)
        toast.success(omitir ? `"${item.nombre}" no aplica este mes` : `"${item.nombre}" vuelve a aplicar`)
        router.refresh()
      } catch {
        toast.error('No se pudo actualizar el gasto fijo')
      }
    })
  }

  const abrirPago = (item: GastoFijoPlantilla) => {
    setPagarItem(item)
    setMonto(String(item.monto_estimado ?? 0))
    setFechaPago(format(new Date(), 'yyyy-MM-dd'))
  }

  const handleCheckedChange = (item: GastoFijoPlantilla, gasto: Gasto | undefined, checked: boolean) => {
    if (checked) {
      abrirPago(item)
      return
    }
    if (!gasto || !esAdmin) return
    if (!confirm(`¿Destildar "${item.nombre}"? Se elimina el gasto registrado.`)) return
    startTransition(async () => {
      try {
        await desmarcarGastoFijoPagado(gasto.id)
        toast.success('Gasto destildado')
        router.refresh()
      } catch {
        toast.error('No se pudo destildar el gasto')
      }
    })
  }

  const confirmarPago = (e: React.FormEvent) => {
    e.preventDefault()
    if (!pagarItem) return
    const montoNum = parseFloat(monto)
    if (!montoNum || montoNum <= 0) {
      toast.error('El monto debe ser mayor a 0')
      return
    }
    if (!fechaPago) {
      toast.error('Elegí la fecha de pago')
      return
    }
    const item = pagarItem
    startTransition(async () => {
      try {
        await marcarGastoFijoPagado({
          nombre: item.nombre,
          categoria: item.categoria,
          monto: montoNum,
          fecha_pago: fechaPago,
          mes,
        })
        toast.success('Gasto registrado como pagado')
        setPagarItem(null)
        router.refresh()
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'No se pudo registrar el pago')
      }
    })
  }

  return (
    <section className="bg-[#111111] border border-[#2A2A2A] rounded-xl p-4 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <ListChecks className="w-5 h-5 text-[#C9A96E]" />
          <h2 className="text-[#E5E5E5] font-semibold">Gastos fijos del mes</h2>
        </div>

        <Select value={mes} onValueChange={setMes}>
          <SelectTrigger
            aria-label="Mes de los gastos fijos"
            className="w-[180px] bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5]"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="bg-[#1A1A1A] border-[#2A2A2A]">
            {opciones.map((o) => (
              <SelectItem key={o.value} value={o.value} className="text-[#E5E5E5]">
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex-1" />

        <div className="text-sm text-right">
          <p className="text-[#E5E5E5] font-medium">
            {pagados} de {aplicables} pagados
            {cantidadOmitidos > 0 && (
              <span className="text-[#888888] font-normal">
                {' '}
                · {cantidadOmitidos} {cantidadOmitidos === 1 ? 'omitido' : 'omitidos'}
              </span>
            )}
          </p>
          <p className="text-[#888888]">
            Total del mes: <span className="text-green-400 font-medium">{formatARS(totalMes)}</span>
          </p>
        </div>

        <Button
          variant="outline"
          onClick={() => setListaOpen(true)}
          className="border-[#2A2A2A] text-[#E5E5E5] hover:bg-[#1A1A1A]"
        >
          <Settings2 className="w-4 h-4 mr-2" />
          Administrar lista
        </Button>
      </div>

      {filas.length === 0 ? (
        <p className="text-center py-6 text-[#888888] text-sm">
          No hay gastos fijos activos. Agregalos desde &quot;Administrar lista&quot;.
        </p>
      ) : (
        <ul className="divide-y divide-[#2A2A2A] border border-[#2A2A2A] rounded-lg overflow-hidden">
          {filas.map(({ item, gasto, omitido }) => {
            const bloqueado = isPending || omitido || (!!gasto && !esAdmin)
            return (
              <li
                key={item.id}
                className={`flex items-center gap-3 px-3 py-2.5 hover:bg-[#1A1A1A] ${omitido ? 'opacity-60' : ''}`}
              >
                <Checkbox
                  id={`gasto-fijo-${item.id}`}
                  checked={!!gasto}
                  disabled={bloqueado}
                  onCheckedChange={(v) => handleCheckedChange(item, gasto, v === true)}
                  aria-label={`Pagado: ${item.nombre}`}
                />
                <Label
                  htmlFor={`gasto-fijo-${item.id}`}
                  className={`flex-1 min-w-0 text-[#E5E5E5] font-normal truncate ${omitido ? 'line-through' : ''}`}
                >
                  {item.nombre}
                </Label>
                {omitido ? (
                  <Badge className="bg-zinc-500/20 text-zinc-300 border-zinc-500/30">No aplica</Badge>
                ) : (
                  <Badge className="bg-zinc-500/20 text-zinc-400 border-zinc-500/30 hidden sm:inline-flex">
                    {CATEGORIA_LABELS[item.categoria]}
                  </Badge>
                )}
                {gasto ? (
                  <span className="text-green-400 font-medium text-sm min-w-[110px] text-right">
                    {formatARS(gasto.monto)}
                  </span>
                ) : (
                  <span className="text-[#888888] text-sm min-w-[110px] text-right">
                    {omitido ? '—' : `~ ${formatARS(item.monto_estimado)}`}
                  </span>
                )}
                {!gasto && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isPending}
                    onClick={() => handleOmitir(item, !omitido)}
                    aria-label={
                      omitido
                        ? `Volver a aplicar ${item.nombre} este mes`
                        : `${item.nombre}: no aplica este mes`
                    }
                    className="text-[#888888] hover:text-[#E5E5E5] px-2"
                  >
                    {omitido ? <Undo2 className="w-4 h-4" /> : <Ban className="w-4 h-4" />}
                    <span className="hidden md:inline ml-1.5">{omitido ? 'Revertir' : 'No aplica este mes'}</span>
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <Dialog open={!!pagarItem} onOpenChange={(open) => !open && setPagarItem(null)}>
        <DialogContent className="bg-[#111111] border-[#2A2A2A] text-[#E5E5E5] max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-[#E5E5E5]">Registrar pago: {pagarItem?.nombre}</DialogTitle>
          </DialogHeader>
          <form onSubmit={confirmarPago} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="gf-monto" className="text-[#888888]">Monto</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#888888]">$</span>
                <Input
                  id="gf-monto"
                  inputMode="decimal"
                  value={monto}
                  onChange={(e) => setMonto(e.target.value.replace(/[^\d.]/g, ''))}
                  className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5] pl-7"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="gf-fecha" className="text-[#888888]">Fecha de pago</Label>
              <Input
                id="gf-fecha"
                type="date"
                value={fechaPago}
                onChange={(e) => setFechaPago(e.target.value)}
                className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5]"
              />
            </div>
            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPagarItem(null)}
                className="flex-1 border-[#2A2A2A] text-[#888888] hover:bg-[#1A1A1A]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                className="flex-1 bg-[#C9A96E] hover:bg-[#B89860] text-black"
              >
                {isPending ? 'Guardando...' : 'Registrar pago'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <GastosFijosListaModal open={listaOpen} onOpenChange={setListaOpen} plantilla={plantilla} />
    </section>
  )
}
