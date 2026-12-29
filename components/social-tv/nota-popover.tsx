'use client'

import { useState } from 'react'
import { StickyNote } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

interface NotaPopoverProps {
  clienteNombre: string
  mesLabel: string
  nota: string
  onSave: (nota: string) => Promise<void>
}

export function NotaPopover({ clienteNombre, mesLabel, nota, onSave }: NotaPopoverProps) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(nota)
  const [saving, setSaving] = useState(false)
  const tieneNota = nota.trim().length > 0

  const handleOpenChange = (value: boolean) => {
    if (value) setDraft(nota)
    setOpen(value)
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await onSave(draft)
      setOpen(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`${tieneNota ? 'Ver nota' : 'Agregar nota'} de ${clienteNombre}`}
          title={tieneNota ? 'Ver nota' : 'Agregar nota'}
          className={tieneNota ? 'text-[#B09EC9] hover:text-[#B09EC9]' : 'text-[#888888] hover:text-[#B09EC9]'}
        >
          <StickyNote className={tieneNota ? 'h-4 w-4 fill-[#B09EC9]/40' : 'h-4 w-4'} />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-80 bg-[#1A1A1A] border-[rgba(176,158,201,0.2)] text-[#E5E5E5] space-y-3"
      >
        <p className="text-sm font-medium">
          {clienteNombre} <span className="text-[#888888] font-normal capitalize">· {mesLabel}</span>
        </p>
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Escribí una nota para este mes"
          aria-label={`Nota de ${clienteNombre}`}
          className="min-h-[100px] bg-[#111111] border-[rgba(176,158,201,0.2)] text-[#E5E5E5]"
        />
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setOpen(false)}
            className="text-[#888888]"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving}
            onClick={handleSave}
            className="bg-[#B09EC9] hover:bg-[#9B8AB8] text-[#0A0A0A]"
          >
            {saving ? 'Guardando...' : 'Guardar'}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
