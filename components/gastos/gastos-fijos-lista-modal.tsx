'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Pencil, Power } from 'lucide-react'
import { toast } from 'sonner'
import {
  createGastoFijoPlantilla,
  updateGastoFijoPlantilla,
  desactivarGastoFijoPlantilla,
} from '@/lib/actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { CategoriaGasto, GastoFijoPlantilla } from '@/types/gastos'
import { CATEGORIA_LABELS } from '@/types/gastos'

interface GastosFijosListaModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  plantilla: GastoFijoPlantilla[]
}

export function GastosFijosListaModal({ open, onOpenChange, plantilla }: GastosFijosListaModalProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [nombre, setNombre] = useState('')
  const [categoria, setCategoria] = useState<CategoriaGasto>('gasto_fijo')
  const [monto, setMonto] = useState('')

  const resetForm = () => {
    setEditandoId(null)
    setNombre('')
    setCategoria('gasto_fijo')
    setMonto('')
  }

  const editar = (item: GastoFijoPlantilla) => {
    setEditandoId(item.id)
    setNombre(item.nombre)
    setCategoria(item.categoria)
    setMonto(String(item.monto_estimado ?? 0))
  }

  const guardar = (e: React.FormEvent) => {
    e.preventDefault()
    if (!nombre.trim()) {
      toast.error('El nombre es requerido')
      return
    }
    const montoNum = monto === '' ? 0 : parseFloat(monto)
    if (Number.isNaN(montoNum) || montoNum < 0) {
      toast.error('Monto inválido')
      return
    }
    const input = { nombre: nombre.trim(), categoria, monto_estimado: montoNum }
    const id = editandoId
    startTransition(async () => {
      try {
        if (id) {
          await updateGastoFijoPlantilla(id, input)
          toast.success('Gasto fijo actualizado')
        } else {
          await createGastoFijoPlantilla(input)
          toast.success('Gasto fijo agregado')
        }
        resetForm()
        router.refresh()
      } catch {
        toast.error('No se pudo guardar el gasto fijo')
      }
    })
  }

  const desactivar = (item: GastoFijoPlantilla) => {
    if (!confirm(`¿Desactivar "${item.nombre}"? Deja de aparecer en el checklist.`)) return
    startTransition(async () => {
      try {
        await desactivarGastoFijoPlantilla(item.id)
        toast.success('Gasto fijo desactivado')
        if (editandoId === item.id) resetForm()
        router.refresh()
      } catch {
        toast.error('No se pudo desactivar el gasto fijo')
      }
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) resetForm()
        onOpenChange(value)
      }}
    >
      <DialogContent className="bg-[#111111] border-[#2A2A2A] text-[#E5E5E5] max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-[#E5E5E5]">Administrar gastos fijos</DialogTitle>
        </DialogHeader>

        <ul className="divide-y divide-[#2A2A2A] border border-[#2A2A2A] rounded-lg overflow-hidden">
          {plantilla.length === 0 ? (
            <li className="px-3 py-4 text-center text-sm text-[#888888]">No hay gastos fijos activos</li>
          ) : (
            plantilla.map((item) => (
              <li key={item.id} className="flex items-center gap-2 px-3 py-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-[#E5E5E5] truncate">{item.nombre}</p>
                  <p className="text-xs text-[#888888]">
                    {CATEGORIA_LABELS[item.categoria]} · ~ $ {item.monto_estimado.toLocaleString('es-AR')}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => editar(item)}
                  aria-label={`Editar ${item.nombre}`}
                  className="text-[#888888] hover:text-[#E5E5E5]"
                >
                  <Pencil className="w-4 h-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={isPending}
                  onClick={() => desactivar(item)}
                  aria-label={`Desactivar ${item.nombre}`}
                  className="text-[#888888] hover:text-red-400"
                >
                  <Power className="w-4 h-4" />
                </Button>
              </li>
            ))
          )}
        </ul>

        <form onSubmit={guardar} className="space-y-3 border-t border-[#2A2A2A] pt-4">
          <p className="text-sm font-medium text-[#E5E5E5]">
            {editandoId ? 'Editar gasto fijo' : 'Agregar gasto fijo'}
          </p>
          <div className="space-y-2">
            <Label htmlFor="gfl-nombre" className="text-[#888888]">Nombre</Label>
            <Input
              id="gfl-nombre"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5]"
              placeholder="Ej: Alquiler estudio"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label className="text-[#888888]">Categoría</Label>
              <Select value={categoria} onValueChange={(v) => setCategoria(v as CategoriaGasto)}>
                <SelectTrigger className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#1A1A1A] border-[#2A2A2A]">
                  {(Object.keys(CATEGORIA_LABELS) as CategoriaGasto[]).map((c) => (
                    <SelectItem key={c} value={c} className="text-[#E5E5E5]">
                      {CATEGORIA_LABELS[c]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="gfl-monto" className="text-[#888888]">Monto estimado</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#888888]">$</span>
                <Input
                  id="gfl-monto"
                  inputMode="decimal"
                  value={monto}
                  onChange={(e) => setMonto(e.target.value.replace(/[^\d.]/g, ''))}
                  className="bg-[#1A1A1A] border-[#2A2A2A] text-[#E5E5E5] pl-7"
                  placeholder="0"
                />
              </div>
            </div>
          </div>
          <div className="flex gap-3 pt-1">
            {editandoId && (
              <Button
                type="button"
                variant="outline"
                onClick={resetForm}
                className="flex-1 border-[#2A2A2A] text-[#888888] hover:bg-[#1A1A1A]"
              >
                Cancelar edición
              </Button>
            )}
            <Button
              type="submit"
              disabled={isPending}
              className="flex-1 bg-[#C9A96E] hover:bg-[#B89860] text-black"
            >
              {isPending ? 'Guardando...' : editandoId ? 'Guardar cambios' : 'Agregar'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
