'use client'

import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Trabajo, formatARS, formatFecha } from '@/types/agencia'

interface EliminarTrabajoButtonProps {
  trabajo: Trabajo
  onDelete: (id: string) => Promise<boolean>
  className?: string
}

export function EliminarTrabajoButton({ trabajo, onDelete, className }: EliminarTrabajoButtonProps) {
  const [open, setOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const tienePagos = trabajo.modelos.some((m) => m.cobrado)

  const handleConfirm = async (e: React.MouseEvent) => {
    e.preventDefault()
    setDeleting(true)
    const ok = await onDelete(trabajo.id)
    setDeleting(false)
    if (ok) setOpen(false)
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className={`border-red-500/40 text-red-400 hover:bg-red-500/10 hover:text-red-400 ${className ?? ''}`}
      >
        <Trash2 className="w-4 h-4 mr-2" />
        Eliminar
      </Button>

      <AlertDialog open={open} onOpenChange={(v) => !deleting && setOpen(v)}>
        <AlertDialogContent className="bg-[#111111] border-[rgba(143,179,201,0.2)]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[#E8E8E8]">Eliminar trabajo</AlertDialogTitle>
            <AlertDialogDescription className="text-[#AAAAAA]">
              {`¿Eliminar el trabajo de ${trabajo.cliente.nombre} del ${formatFecha(trabajo.fecha)} por ${formatARS(trabajo.monto_cobrado)}? No se puede deshacer.`}
              {tienePagos && ' Tiene pagos a modelos registrados.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={deleting}
              className="bg-transparent border-[rgba(143,179,201,0.3)] text-[#E8E8E8] hover:bg-[#1A1A1A] hover:text-[#E8E8E8]"
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirm}
              disabled={deleting}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {deleting ? 'Eliminando...' : 'Eliminar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
