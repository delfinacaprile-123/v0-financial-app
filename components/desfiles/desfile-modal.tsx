'use client'

import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'
import { format } from 'date-fns'
import { createDesfile, updateDesfile } from '@/lib/actions'
import { UNIDADES_DESFILE, UNIDAD_DESFILE_LABELS } from '@/types/desfiles'
import type { Desfile, UnidadDesfile } from '@/types/desfiles'

interface DesfileModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  desfile?: Desfile | null
  onCreated?: (id: string) => void
}

export function DesfileModal({ open, onOpenChange, desfile, onCreated }: DesfileModalProps) {
  const [nombre, setNombre] = useState('')
  const [fecha, setFecha] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [unidad, setUnidad] = useState<UnidadDesfile>('academia')
  const [cliente, setCliente] = useState('')
  const [notas, setNotas] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    setNombre(desfile?.nombre ?? '')
    setFecha(desfile?.fecha ?? format(new Date(), 'yyyy-MM-dd'))
    setUnidad(desfile?.unidad ?? 'academia')
    setCliente(desfile?.cliente ?? '')
    setNotas(desfile?.notas ?? '')
  }, [desfile, open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nombre.trim()) {
      toast.error('El nombre es obligatorio')
      return
    }

    setIsSubmitting(true)
    const input = { nombre, fecha, unidad, cliente, notas }
    const result = desfile ? await updateDesfile(desfile.id, input) : await createDesfile(input)
    setIsSubmitting(false)

    if (!result.ok) {
      toast.error(result.error)
      return
    }

    toast.success(desfile ? 'Desfile actualizado' : 'Desfile creado')
    onOpenChange(false)
    if (!desfile && onCreated && result.data && 'id' in result.data) {
      onCreated((result.data as { id: string }).id)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#111111] border-[#2A2A2A] text-[#E5E5E5] max-w-md">
        <DialogHeader>
          <DialogTitle className="text-[#E5E5E5]">
            {desfile ? 'Editar desfile' : 'Nuevo desfile'}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="desfile-nombre" className="text-[#888888]">Nombre</Label>
            <Input
              id="desfile-nombre"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5]"
              placeholder="Ej: Desfile de primavera"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="desfile-fecha" className="text-[#888888]">Fecha</Label>
              <Input
                id="desfile-fecha"
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5]"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-[#888888]">Unidad</Label>
              <Select value={unidad} onValueChange={(v) => setUnidad(v as UnidadDesfile)}>
                <SelectTrigger className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#1A1A1A] border-[#2A2A2A]">
                  {UNIDADES_DESFILE.map((u) => (
                    <SelectItem key={u} value={u} className="text-[#E5E5E5]">
                      {UNIDAD_DESFILE_LABELS[u]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="desfile-cliente" className="text-[#888888]">Cliente (opcional)</Label>
            <Input
              id="desfile-cliente"
              value={cliente}
              onChange={(e) => setCliente(e.target.value)}
              className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5]"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="desfile-notas" className="text-[#888888]">Notas (opcional)</Label>
            <Textarea
              id="desfile-notas"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5] min-h-[80px]"
            />
          </div>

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
              {isSubmitting ? 'Guardando...' : desfile ? 'Actualizar' : 'Crear'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
