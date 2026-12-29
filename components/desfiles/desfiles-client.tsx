'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { formatFechaCorta, formatPesos } from '@/lib/desfiles-utils'
import { UNIDAD_DESFILE_LABELS } from '@/types/desfiles'
import type { DesfileConTotales, UnidadDesfile } from '@/types/desfiles'
import { DesfileModal } from './desfile-modal'

type Filtro = 'todas' | UnidadDesfile

const FILTROS: { value: Filtro; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'academia', label: 'Academia' },
  { value: 'agencia', label: 'Agencia' },
]

export function DesfilesClient({ desfiles }: { desfiles: DesfileConTotales[] }) {
  const router = useRouter()
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [modalOpen, setModalOpen] = useState(false)

  const visibles = filtro === 'todas' ? desfiles : desfiles.filter((d) => d.unidad === filtro)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2" role="group" aria-label="Filtrar por unidad">
          {FILTROS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFiltro(f.value)}
              aria-pressed={filtro === f.value}
              className={cn(
                'px-4 py-1.5 rounded-full text-sm border transition-colors',
                filtro === f.value
                  ? 'bg-[#B09EC9] text-black border-[#B09EC9]'
                  : 'border-[#2A2A2A] text-[#888888] hover:text-[#E5E5E5] hover:bg-[#1A1A1A]'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <Button onClick={() => setModalOpen(true)} className="bg-[#B09EC9] hover:bg-[#9E8CB8] text-black">
          <Plus className="w-4 h-4 mr-2" />
          Nuevo desfile
        </Button>
      </div>

      {visibles.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#2A2A2A] py-16 text-center text-[#888888] text-sm">
          {desfiles.length === 0 ? 'Todavía no hay desfiles cargados.' : 'No hay desfiles en esta unidad.'}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visibles.map((d) => (
            <Link
              key={d.id}
              href={`/desfiles/${d.id}`}
              className="block rounded-lg border border-[#2A2A2A] bg-[#111111] p-5 transition-colors hover:border-[#B09EC9]/60"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-serif text-lg text-[#E8E8E8] truncate">{d.nombre}</h2>
                  <p className="text-xs text-[#888888] mt-1">{formatFechaCorta(d.fecha)}</p>
                </div>
                <span className="shrink-0 rounded-full border border-[#2A2A2A] px-2.5 py-0.5 text-[11px] text-[#B09EC9]">
                  {UNIDAD_DESFILE_LABELS[d.unidad]}
                </span>
              </div>

              <dl className="mt-5 grid grid-cols-3 gap-2 text-sm">
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-[#888888]">Ingresos</dt>
                  <dd className="text-[#7EC99A] mt-0.5">{formatPesos(d.ingresos)}</dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-[#888888]">Egresos</dt>
                  <dd className="text-[#E07A7A] mt-0.5">{formatPesos(d.egresos)}</dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-[#888888]">Resultado</dt>
                  <dd className={cn('mt-0.5 font-medium', d.resultado < 0 ? 'text-[#E07A7A]' : 'text-[#E8E8E8]')}>
                    {formatPesos(d.resultado)}
                  </dd>
                </div>
              </dl>
            </Link>
          ))}
        </div>
      )}

      <DesfileModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        onCreated={(id) => router.push(`/desfiles/${id}`)}
      />
    </div>
  )
}
