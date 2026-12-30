'use client'

import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'
import { format } from 'date-fns'
import { createMovimientoDesfile } from '@/lib/actions'
import {
  CONCEPTOS_DESFILE,
  CONCEPTO_ENTRADAS,
  METODOS_DESFILE,
  METODO_DESFILE_LABELS,
} from '@/types/desfiles'
import type {
  ConceptoDesfile,
  MetodoDesfile,
  PersonaDesfile,
  TipoMovimientoDesfile,
} from '@/types/desfiles'

interface MovimientoDesfileModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  desfileId: string
}

export function MovimientoDesfileModal({ open, onOpenChange, desfileId }: MovimientoDesfileModalProps) {
  const [tipo, setTipo] = useState<TipoMovimientoDesfile>('egreso')
  const [concepto, setConcepto] = useState<ConceptoDesfile>('Personal de desfile')
  const [descripcion, setDescripcion] = useState('')
  const [monto, setMonto] = useState('')
  const [fecha, setFecha] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [pasoPorCaja, setPasoPorCaja] = useState(false)
  const [enPoderDe, setEnPoderDe] = useState<PersonaDesfile>('secretaria')
  const [persona, setPersona] = useState('')
  const [metodo, setMetodo] = useState<MetodoDesfile>('efectivo')
  const [cantidad, setCantidad] = useState('')
  const [cobradoManual, setCobradoManual] = useState<boolean | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const esEntradas = concepto === CONCEPTO_ENTRADAS
  const mostrarCobrado = !pasoPorCaja && tipo === 'ingreso'
  const cobrado = cobradoManual ?? metodo === 'efectivo'

  useEffect(() => {
    if (!open) return
    setCobradoManual(null)
    setPersona('')
    setMetodo('efectivo')
    setCantidad('')
    setTipo('egreso')
    setConcepto('Personal de desfile')
    setDescripcion('')
    setMonto('')
    setFecha(format(new Date(), 'yyyy-MM-dd'))
    setPasoPorCaja(false)
    setEnPoderDe('secretaria')
  }, [open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const montoNum = parseInt(monto, 10)
    if (!montoNum || montoNum <= 0) {
      toast.error('El monto debe ser mayor a 0')
      return
    }

    const cantidadNum = parseInt(cantidad, 10)
    if (!pasoPorCaja && esEntradas && cantidad && (!cantidadNum || cantidadNum <= 0)) {
      toast.error('La cantidad debe ser mayor a 0')
      return
    }

    setIsSubmitting(true)
    const result = await createMovimientoDesfile({
      desfileId,
      tipo,
      concepto,
      descripcion,
      monto: montoNum,
      fecha,
      pasoPorCaja,
      persona: pasoPorCaja ? undefined : persona,
      metodo: pasoPorCaja ? undefined : metodo,
      cantidad: !pasoPorCaja && esEntradas && cantidad ? cantidadNum : undefined,
      cobrado: mostrarCobrado ? cobrado : undefined,
      enPoderDe: pasoPorCaja ? enPoderDe : undefined,
    })
    setIsSubmitting(false)

    if (!result.ok) {
      toast.error(result.error)
      return
    }

    toast.success(pasoPorCaja ? 'Movimiento registrado en Caja' : 'Movimiento registrado')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#111111] border-[#2A2A2A] text-[#E5E5E5] max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-[#E5E5E5]">Agregar movimiento</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label className="text-[#888888]">Tipo</Label>
              <Select value={tipo} onValueChange={(v) => setTipo(v as TipoMovimientoDesfile)}>
                <SelectTrigger className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#1A1A1A] border-[#2A2A2A]">
                  <SelectItem value="ingreso" className="text-[#E5E5E5]">Ingreso</SelectItem>
                  <SelectItem value="egreso" className="text-[#E5E5E5]">Egreso</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-[#888888]">Concepto</Label>
              <Select value={concepto} onValueChange={(v) => setConcepto(v as ConceptoDesfile)}>
                <SelectTrigger className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#1A1A1A] border-[#2A2A2A]">
                  {CONCEPTOS_DESFILE.map((c) => (
                    <SelectItem key={c} value={c} className="text-[#E5E5E5]">{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="mov-descripcion" className="text-[#888888]">Descripción (opcional)</Label>
            <Textarea
              id="mov-descripcion"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5] min-h-[70px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="mov-monto" className="text-[#888888]">Monto</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#888888]">$</span>
                <Input
                  id="mov-monto"
                  type="text"
                  inputMode="numeric"
                  value={monto}
                  onChange={(e) => setMonto(e.target.value.replace(/[^\d]/g, ''))}
                  className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5] pl-7"
                  placeholder="0"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="mov-fecha" className="text-[#888888]">Fecha</Label>
              <Input
                id="mov-fecha"
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md border border-[#2A2A2A] bg-[#1A1A1A] px-3 py-3">
            <div>
              <Label htmlFor="mov-caja" className="text-[#E5E5E5]">Pasó por Caja</Label>
              <p className="text-xs text-[#888888] mt-0.5">
                {pasoPorCaja ? 'Se registra en Caja Nativa' : 'Se registra solo en este desfile'}
              </p>
            </div>
            <Switch id="mov-caja" checked={pasoPorCaja} onCheckedChange={setPasoPorCaja} />
          </div>

          {!pasoPorCaja && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="mov-persona" className="text-[#888888]">Persona</Label>
                  <Input
                    id="mov-persona"
                    value={persona}
                    onChange={(e) => setPersona(e.target.value)}
                    className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5]"
                    placeholder="Quién paga o cobra"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-[#888888]">Forma de pago</Label>
                  <Select value={metodo} onValueChange={(v) => setMetodo(v as MetodoDesfile)}>
                    <SelectTrigger className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-[#1A1A1A] border-[#2A2A2A]">
                      {METODOS_DESFILE.map((m) => (
                        <SelectItem key={m} value={m} className="text-[#E5E5E5]">
                          {METODO_DESFILE_LABELS[m]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {esEntradas && (
                <div className="space-y-2">
                  <Label htmlFor="mov-cantidad" className="text-[#888888]">Cantidad de entradas</Label>
                  <Input
                    id="mov-cantidad"
                    type="text"
                    inputMode="numeric"
                    value={cantidad}
                    onChange={(e) => setCantidad(e.target.value.replace(/[^\d]/g, ''))}
                    className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5]"
                    placeholder="0"
                  />
                </div>
              )}

              {mostrarCobrado && (
                <div className="flex items-center justify-between rounded-md border border-[#2A2A2A] bg-[#1A1A1A] px-3 py-3">
                  <div>
                    <Label htmlFor="mov-cobrado" className="text-[#E5E5E5]">Cobrado</Label>
                    <p className="text-xs text-[#888888] mt-0.5">
                      {cobrado ? 'Ya se cobró' : 'Queda pendiente de cobro'}
                    </p>
                  </div>
                  <Switch id="mov-cobrado" checked={cobrado} onCheckedChange={setCobradoManual} />
                </div>
              )}
            </>
          )}

          {pasoPorCaja && (
            <div className="space-y-2">
              <Label className="text-[#888888]">
                {tipo === 'ingreso' ? 'En poder de' : 'Pagado por'}
              </Label>
              <Select value={enPoderDe} onValueChange={(v) => setEnPoderDe(v as PersonaDesfile)}>
                <SelectTrigger className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#1A1A1A] border-[#2A2A2A]">
                  <SelectItem value="secretaria" className="text-[#E5E5E5]">Eugenia</SelectItem>
                  <SelectItem value="mama" className="text-[#E5E5E5]">Mamá</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="flex-1 border-[#2A2A2A] text-[#888888] hover:bg-[#1A1A1A]"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 bg-[#B09EC9] hover:bg-[#9E8CB8] text-black"
            >
              {isSubmitting ? 'Guardando...' : 'Registrar'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
