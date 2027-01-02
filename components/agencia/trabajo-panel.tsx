'use client'

import { X, Edit2, Calendar, CreditCard } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FechaCobroInput } from './fecha-cobro-input'
import { EliminarTrabajoButton } from './eliminar-trabajo-button'
import {
  Trabajo,
  formatARS,
  formatFecha,
  tipoServicioConfig,
  estadoTrabajoConfig,
  metodoPagoConfig,
  metodoPagoModeloConfig,
  resumenPagoModelos,
} from '@/types/agencia'

interface TrabajoPanelProps {
  trabajo: Trabajo | null
  onClose: () => void
  onEdit: () => void
  puedeEditarFechaCobro: boolean
  onFechaCobroChange: (id: string, fechaCobro: string | null) => void
  puedeEliminar: boolean
  onDelete: (id: string) => Promise<boolean>
}

export function TrabajoPanel({
  trabajo,
  onClose,
  onEdit,
  puedeEditarFechaCobro,
  onFechaCobroChange,
  puedeEliminar,
  onDelete,
}: TrabajoPanelProps) {
  if (!trabajo) return null

  const totalCachets = trabajo.modelos.reduce((sum, m) => sum + m.cachet, 0)
  const gananciaNeta = trabajo.monto_cobrado - totalCachets
  const pagoModelos = resumenPagoModelos(trabajo.modelos)
  const tipoConfig = tipoServicioConfig[trabajo.tipo]
  const estadoConfig = estadoTrabajoConfig[trabajo.estado]

  return (
    <div className="fixed inset-y-0 right-0 w-full max-w-md bg-[#0F0F0F] border-l border-[rgba(143,179,201,0.15)] shadow-2xl z-40 overflow-y-auto">
      {/* Header */}
      <div className="sticky top-0 bg-[#0F0F0F] border-b border-[rgba(143,179,201,0.15)] p-4 z-10">
        <div className="flex items-start justify-between mb-3">
          <div>
            <h2 className="font-serif text-xl text-[#E8E8E8]">{trabajo.cliente.nombre}</h2>
            <div className="flex items-center gap-2 mt-1">
              <span
                className="px-2 py-0.5 rounded text-xs font-medium"
                style={{ backgroundColor: `${tipoConfig.color}20`, color: tipoConfig.color }}
              >
                {tipoConfig.icon} {tipoConfig.label}
              </span>
              <span
                className="px-2 py-0.5 rounded text-xs font-medium"
                style={{ backgroundColor: `${estadoConfig.color}20`, color: estadoConfig.color }}
              >
                {estadoConfig.label}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-[#1A1A1A] rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-[#888888]" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#888888]">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4" />
            <span>Cobrado el</span>
            <FechaCobroInput
              trabajoId={trabajo.id}
              value={trabajo.fecha_cobro}
              canEdit={puedeEditarFechaCobro}
              onSaved={(v) => onFechaCobroChange(trabajo.id, v)}
              className="text-[#E8E8E8]"
            />
          </div>
          <div className="flex items-center gap-1">
            <span>Producción: {formatFecha(trabajo.fecha)}</span>
          </div>
          <div className="flex items-center gap-1">
            <CreditCard className="w-4 h-4" />
            {metodoPagoConfig[trabajo.metodo_pago].label}
          </div>
        </div>

        <div className="mt-3 flex gap-2">
          <Button
            onClick={onEdit}
            variant="outline"
            size="sm"
            className="flex-1 border-[rgba(143,179,201,0.3)] text-[#8FB3C9] hover:bg-[#8FB3C9]/10"
          >
            <Edit2 className="w-4 h-4 mr-2" />
            Editar trabajo
          </Button>
          {puedeEliminar && (
            <EliminarTrabajoButton trabajo={trabajo} onDelete={onDelete} className="flex-1" />
          )}
        </div>
      </div>

      {/* Content */}
      <div className="p-4 space-y-6">
        {/* Resumen financiero */}
        <div className="bg-[#111111] border border-[rgba(143,179,201,0.15)] rounded-xl p-4">
          <h3 className="text-sm font-medium text-[#888888] mb-3">Resumen financiero</h3>
          
          <div className="space-y-3">
            <div className="flex justify-between">
              <span className="text-[#AAAAAA]">Monto cobrado</span>
              <span className="text-[#E8E8E8] font-medium">{formatARS(trabajo.monto_cobrado)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#AAAAAA]">Total cachets</span>
              <span className="text-[#E8E8E8]">- {formatARS(totalCachets)}</span>
            </div>
            <div className="border-t border-[rgba(143,179,201,0.1)] pt-3">
              <div className="flex justify-between items-center">
                <span className="text-[#AAAAAA] font-medium">Ganancia neta</span>
                <span className={`text-xl font-semibold ${gananciaNeta >= 0 ? 'text-[#8FB3C9]' : 'text-red-400'}`}>
                  {formatARS(gananciaNeta)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Modelos asignadas */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-medium text-[#888888]">Modelos asignadas</h3>
            {trabajo.modelos.length > 0 && (
              <span
                className={`px-2 py-0.5 rounded text-xs font-medium ${
                  pagoModelos.todasPagadas
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-amber-500/15 text-amber-400'
                }`}
              >
                {pagoModelos.todasPagadas
                  ? 'Todas pagadas'
                  : `${pagoModelos.pagadas} de ${pagoModelos.total} pagadas`}
              </span>
            )}
          </div>
          {trabajo.modelos.length === 0 ? (
            <p className="text-[#666666] text-sm">Sin modelos asignadas</p>
          ) : (
            <div className="space-y-2">
              {trabajo.modelos.map((modelo) => (
                <div
                  key={modelo.id}
                  className="bg-[#111111] border border-[rgba(143,179,201,0.1)] rounded-lg px-4 py-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[#E8E8E8]">{modelo.nombre}</span>
                    <span className="text-[#8FB3C9] font-medium">{formatARS(modelo.cachet)}</span>
                  </div>
                  <p
                    className={`mt-1 text-xs ${modelo.cobrado ? 'text-emerald-400' : 'text-amber-400'}`}
                  >
                    {modelo.cobrado
                      ? `Pagada${modelo.fecha_pago ? ` el ${formatFecha(modelo.fecha_pago)}` : ''} · ${metodoPagoModeloConfig[modelo.metodo_pago].label}`
                      : 'Pago pendiente'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Notas */}
        {trabajo.notas && (
          <div>
            <h3 className="text-sm font-medium text-[#888888] mb-3">Notas</h3>
            <div className="bg-[#111111] border border-[rgba(143,179,201,0.1)] rounded-lg p-4">
              <p className="text-[#AAAAAA] text-sm whitespace-pre-wrap">{trabajo.notas}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
