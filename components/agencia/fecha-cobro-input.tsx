'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { setFechaCobroTrabajo } from '@/lib/actions'
import { formatFecha } from '@/types/agencia'

interface FechaCobroInputProps {
  trabajoId: string
  value: string | null
  canEdit: boolean
  onSaved: (value: string | null) => void
  className?: string
}

export function FechaCobroInput({ trabajoId, value, canEdit, onSaved, className }: FechaCobroInputProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState(false)

  if (!canEdit) {
    return (
      <span className={className}>
        {value ? formatFecha(value) : <span className="text-[#666666]">Sin fecha de cobro</span>}
      </span>
    )
  }

  const handleChange = (nuevo: string) => {
    const nuevoValor = nuevo === '' ? null : nuevo
    if (nuevoValor === value) return
    const anterior = value
    setError(false)
    onSaved(nuevoValor)
    startTransition(async () => {
      const res = await setFechaCobroTrabajo(trabajoId, nuevoValor)
      if (!res.ok) {
        setError(true)
        onSaved(anterior)
        toast.error(res.error ?? 'No se pudo guardar la fecha de cobro')
        return
      }
      toast.success(nuevoValor ? 'Fecha de cobro guardada' : 'Fecha de cobro eliminada')
      router.refresh()
    })
  }

  return (
    <input
      type="date"
      aria-label="Fecha de cobro"
      value={value ?? ''}
      disabled={isPending}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => handleChange(e.target.value)}
      className={`h-8 rounded-md border bg-[#0A0A0A] px-2 text-sm text-[#E8E8E8] [color-scheme:dark] disabled:opacity-50 ${
        error ? 'border-red-500/60' : 'border-[rgba(143,179,201,0.2)]'
      } ${className ?? ''}`}
    />
  )
}
