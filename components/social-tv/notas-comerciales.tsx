'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { format } from 'date-fns'
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  createNotaComercialSocial,
  deleteNotaComercialSocial,
  setNotaComercialSocialFlag,
  updateNotaComercialSocial,
} from '@/lib/actions'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatARS, formatFecha, getNombreMes } from '@/types/social-tv'
import type { NotaComercialSocial } from '@/types/social-tv'

interface NotasComercialesProps {
  notasIniciales: NotaComercialSocial[]
  esAdmin: boolean
  puedeFacturar: boolean
}

type EstadoNota = 'sin_cobrar' | 'cobrada' | 'facturada_enviada'

function estadoDe(nota: NotaComercialSocial): EstadoNota {
  if (nota.facturado && nota.enviado) return 'facturada_enviada'
  if (nota.fecha_pago) return 'cobrada'
  return 'sin_cobrar'
}

const filaPorEstado: Record<EstadoNota, string> = {
  sin_cobrar: 'bg-red-500/10 hover:bg-red-500/15',
  cobrada: 'bg-green-500/10 hover:bg-green-500/15',
  facturada_enviada: 'bg-sky-500/10 hover:bg-sky-500/15',
}

const leyenda: { estado: EstadoNota; label: string; punto: string }[] = [
  { estado: 'sin_cobrar', label: 'Sin cobrar', punto: 'bg-red-400' },
  { estado: 'cobrada', label: 'Cobrada', punto: 'bg-green-400' },
  { estado: 'facturada_enviada', label: 'Facturada y enviada', punto: 'bg-sky-400' },
]

export function NotasComerciales({ notasIniciales, esAdmin, puedeFacturar }: NotasComercialesProps) {
  const router = useRouter()
  const [notas, setNotas] = useState<NotaComercialSocial[]>(notasIniciales)
  const hoy = new Date()
  const [mes, setMes] = useState(`${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`)
  const [modalOpen, setModalOpen] = useState(false)
  const [notaEdit, setNotaEdit] = useState<NotaComercialSocial | null>(null)
  const [notaEliminar, setNotaEliminar] = useState<NotaComercialSocial | null>(null)

  useEffect(() => {
    setNotas(notasIniciales)
  }, [notasIniciales])

  const notasMes = useMemo(
    () => notas.filter(n => n.fecha.slice(0, 7) === mes).sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [notas, mes]
  )

  const totalCobrado = useMemo(
    () => notasMes.filter(n => n.fecha_pago).reduce((sum, n) => sum + n.monto, 0),
    [notasMes]
  )

  const cambiarMes = (delta: number) => {
    const [y, m] = mes.split('-').map(Number)
    const d = new Date(y, m - 1 + delta)
    setMes(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }

  const handleFlag = async (nota: NotaComercialSocial, campo: 'facturado' | 'enviado', valor: boolean) => {
    const previo = notas
    setNotas(prev => prev.map(n => (n.id === nota.id ? { ...n, [campo]: valor } : n)))
    const res = await setNotaComercialSocialFlag(nota.id, campo, valor)
    if (!res.ok) {
      setNotas(previo)
      toast.error(res.error)
      return
    }
    router.refresh()
  }

  const handleEliminar = async () => {
    if (!notaEliminar) return
    const res = await deleteNotaComercialSocial(notaEliminar.id)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setNotas(prev => prev.filter(n => n.id !== notaEliminar.id))
    setNotaEliminar(null)
    toast.success('Nota comercial eliminada')
    router.refresh()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Mes anterior"
            onClick={() => cambiarMes(-1)}
            className="text-[#888888] hover:text-[#E5E5E5]"
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <span className="text-[#E5E5E5] font-medium min-w-[180px] text-center capitalize">
            {getNombreMes(mes)}
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Mes siguiente"
            onClick={() => cambiarMes(1)}
            className="text-[#888888] hover:text-[#E5E5E5]"
          >
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>

        <div className="text-center">
          <p className="text-[#888888] text-xs">Total cobrado del mes</p>
          <p className="text-green-400 font-semibold">{formatARS(totalCobrado)}</p>
        </div>

        <Button
          onClick={() => {
            setNotaEdit(null)
            setModalOpen(true)
          }}
          className="bg-[#B09EC9] hover:bg-[#9B8AB8] text-[#0A0A0A] font-medium"
        >
          <Plus className="h-4 w-4 mr-2" />
          Nueva nota comercial
        </Button>
      </div>

      <ul className="flex flex-wrap items-center gap-4 text-xs text-[#888888]">
        {leyenda.map(l => (
          <li key={l.estado} className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${l.punto}`} aria-hidden="true" />
            {l.label}
          </li>
        ))}
      </ul>

      <div className="bg-[#111111] border border-[rgba(176,158,201,0.15)] rounded-xl overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="border-b border-[rgba(176,158,201,0.15)] hover:bg-transparent">
              <TableHead className="text-[#888888]">Fecha</TableHead>
              <TableHead className="text-[#888888]">Cliente</TableHead>
              <TableHead className="text-[#888888]">Monto</TableHead>
              <TableHead className="text-[#888888]">Forma de pago</TableHead>
              <TableHead className="text-[#888888]">Fecha de pago</TableHead>
              <TableHead className="text-[#888888]">Ropa</TableHead>
              <TableHead className="text-[#888888]">Observaciones</TableHead>
              <TableHead className="text-[#888888] text-center">Facturado</TableHead>
              <TableHead className="text-[#888888] text-center">Enviado</TableHead>
              <TableHead className="text-[#888888] text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {notasMes.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="text-center py-8 text-[#888888]">
                  No hay notas comerciales en este mes
                </TableCell>
              </TableRow>
            ) : (
              notasMes.map(nota => (
                <TableRow
                  key={nota.id}
                  className={`border-b border-[rgba(176,158,201,0.1)] ${filaPorEstado[estadoDe(nota)]}`}
                >
                  <TableCell className="text-[#E5E5E5]">{formatFecha(nota.fecha)}</TableCell>
                  <TableCell className="text-[#E5E5E5] font-medium">{nota.cliente}</TableCell>
                  <TableCell className="text-[#B09EC9] font-medium">{formatARS(nota.monto)}</TableCell>
                  <TableCell className="text-[#888888]">{nota.forma_pago || '-'}</TableCell>
                  <TableCell className="text-[#888888]">
                    {nota.fecha_pago ? formatFecha(nota.fecha_pago) : '-'}
                  </TableCell>
                  <TableCell className="text-[#888888]">{nota.ropa || '-'}</TableCell>
                  <TableCell className="text-[#888888] max-w-[220px] truncate" title={nota.observaciones ?? undefined}>
                    {nota.observaciones || '-'}
                  </TableCell>
                  <TableCell className="text-center">
                    <Checkbox
                      aria-label={`Facturado a ${nota.cliente}`}
                      checked={nota.facturado}
                      disabled={!puedeFacturar}
                      onCheckedChange={v => handleFlag(nota, 'facturado', v === true)}
                    />
                  </TableCell>
                  <TableCell className="text-center">
                    <Checkbox
                      aria-label={`Enviado a ${nota.cliente}`}
                      checked={nota.enviado}
                      disabled={!puedeFacturar}
                      onCheckedChange={v => handleFlag(nota, 'enviado', v === true)}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Editar nota de ${nota.cliente}`}
                        onClick={() => {
                          setNotaEdit(nota)
                          setModalOpen(true)
                        }}
                        className="text-[#888888] hover:text-[#B09EC9]"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      {esAdmin && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Eliminar nota de ${nota.cliente}`}
                          onClick={() => setNotaEliminar(nota)}
                          className="text-[#888888] hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <NotaComercialModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        nota={notaEdit}
        onSaved={() => router.refresh()}
      />

      <AlertDialog open={!!notaEliminar} onOpenChange={open => !open && setNotaEliminar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar nota comercial</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará la nota de {notaEliminar?.cliente}. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleEliminar}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

interface NotaComercialModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  nota: NotaComercialSocial | null
  onSaved: () => void
}

function NotaComercialModal({ open, onOpenChange, nota, onSaved }: NotaComercialModalProps) {
  const [fecha, setFecha] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [cliente, setCliente] = useState('')
  const [monto, setMonto] = useState('')
  const [formaPago, setFormaPago] = useState('')
  const [fechaPago, setFechaPago] = useState('')
  const [ropa, setRopa] = useState('')
  const [observaciones, setObservaciones] = useState('')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!open) return
    setFecha(nota?.fecha ?? format(new Date(), 'yyyy-MM-dd'))
    setCliente(nota?.cliente ?? '')
    setMonto(nota ? String(nota.monto) : '')
    setFormaPago(nota?.forma_pago ?? '')
    setFechaPago(nota?.fecha_pago ?? '')
    setRopa(nota?.ropa ?? '')
    setObservaciones(nota?.observaciones ?? '')
  }, [open, nota])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const montoNum = Number(monto)
    if (!cliente.trim()) {
      toast.error('El cliente es obligatorio')
      return
    }
    if (!Number.isFinite(montoNum) || montoNum < 0) {
      toast.error('El monto no es válido')
      return
    }

    setGuardando(true)
    const input = {
      fecha,
      cliente,
      monto: montoNum,
      forma_pago: formaPago,
      fecha_pago: fechaPago || null,
      ropa,
      observaciones,
    }
    const res = nota ? await updateNotaComercialSocial(nota.id, input) : await createNotaComercialSocial(input)
    setGuardando(false)

    if (!res.ok) {
      toast.error(res.error)
      return
    }
    toast.success(nota ? 'Nota comercial actualizada' : 'Nota comercial creada')
    onOpenChange(false)
    onSaved()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{nota ? 'Editar nota comercial' : 'Nueva nota comercial'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="nc-fecha">Fecha</Label>
              <Input id="nc-fecha" type="date" value={fecha} onChange={e => setFecha(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="nc-monto">Monto</Label>
              <Input
                id="nc-monto"
                type="number"
                min={0}
                value={monto}
                onChange={e => setMonto(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="nc-cliente">Cliente</Label>
            <Input id="nc-cliente" value={cliente} onChange={e => setCliente(e.target.value)} required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="nc-forma">Forma de pago</Label>
              <Input
                id="nc-forma"
                value={formaPago}
                onChange={e => setFormaPago(e.target.value)}
                placeholder="Efectivo, transferencia..."
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="nc-fecha-pago">Fecha de pago</Label>
              <Input
                id="nc-fecha-pago"
                type="date"
                value={fechaPago}
                onChange={e => setFechaPago(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="nc-ropa">Ropa</Label>
            <Input id="nc-ropa" value={ropa} onChange={e => setRopa(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="nc-obs">Observaciones</Label>
            <Textarea
              id="nc-obs"
              value={observaciones}
              onChange={e => setObservaciones(e.target.value)}
              rows={3}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={guardando}>
              {guardando ? 'Guardando...' : 'Guardar'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
