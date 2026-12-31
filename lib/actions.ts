'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { hoyLocal, parseFechaLocal } from '@/lib/utils'
import { validarTrabajo } from '@/types/agencia'
import {
  CATEGORIA_CAJA_POR_CONCEPTO,
  CONCEPTOS_DESFILE,
  CONCEPTO_ENTRADAS,
  METODOS_DESFILE,
  TIPOS_MOVIMIENTO_DESFILE,
  UNIDADES_DESFILE,
  type ActionResult,
  type Desfile,
  type DesfileConTotales,
  type DesfileDetalle,
  type DesfileInput,
  type MovimientoDesfile,
  type MovimientoDesfileInput,
} from '@/types/desfiles'

// PostgREST corta cada consulta a 1000 filas sin avisar. Este helper pagina con
// .range() hasta recibir una pagina incompleta y devuelve todo concatenado.
// La consulta DEBE tener un orden deterministico (con desempate por id) para no
// duplicar ni perder filas entre paginas.
const PAGE_SIZE = 1000

async function fetchAllRows<T>(
  buildQuery: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await buildQuery(from, from + PAGE_SIZE - 1)
    if (error) throw error
    const page = data ?? []
    rows.push(...page)
    if (page.length < PAGE_SIZE) break
  }
  return rows
}

// ============ CURSOS ============

export async function getAlumnos() {
  const supabase = await createClient()
  return fetchAllRows((from, to) =>
    supabase
      .from('alumnos')
      .select('*, cursos(*)')
      .order('nombre')
      .order('id')
      .range(from, to)
  )
}

export async function getCursos() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('cursos')
    .select('*')
    .order('nombre')
  
  if (error) throw error
  return data
}

export async function createAlumno(formData: {
  nombre: string
  tipo: string
  descuento_pct?: number
  monto_personalizado?: number
  curso_id: string
  notas?: string
}) {
  const supabase = await createClient()
  const { error } = await supabase.from('alumnos').insert(formData)
  
  if (error) throw error
  revalidatePath('/cursos')
}

export async function updateAlumno(id: string, formData: {
  nombre?: string
  tipo?: string
  descuento_pct?: number
  monto_personalizado?: number
  curso_id?: string
  estado?: string
  notas?: string
}) {
  const supabase = await createClient()
  const { error } = await supabase.from('alumnos').update(formData).eq('id', id)
  
  if (error) throw error
  revalidatePath('/cursos')
}

export async function darBajaAlumno(id: string, tipo_baja: 'definitiva' | 'temporal') {
  const supabase = await createClient()
  const { error } = await supabase
    .from('alumnos')
    .update({ 
      estado: 'baja', 
      tipo_baja, 
      fecha_baja: hoyLocal() 
    })
    .eq('id', id)
  
  if (error) throw error
  revalidatePath('/cursos')
}

export async function reincorporarAlumno(id: string) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('alumnos')
    .update({ 
      estado: 'activo', 
      es_reincorporacion: true,
      tipo_baja: null,
      fecha_baja: null
    })
    .eq('id', id)
  
  if (error) throw error
  revalidatePath('/cursos')
}

export async function marcarAlumnoFinalizo(alumnoId: string, fecha: string) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('alumnos')
    .update({
      estado: 'finalizo',
      fecha_finalizacion: fecha
    })
    .eq('id', alumnoId)

  if (error) throw error
  revalidatePath('/cursos')
}

export async function registrarPagoCurso(formData: {
  alumno_id: string
  fecha_pago: string
  concepto: string
  monto: number
  metodo: string
  mes_correspondiente: string
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  const { error } = await supabase.from('pagos_cursos').insert({
    ...formData,
    registrado_por: user?.id
  })
  
  if (error) throw error
  revalidatePath('/cursos')
}

export async function getPagosCurso(alumno_id: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('pagos_cursos')
    .select('*')
    .eq('alumno_id', alumno_id)
    .order('created_at', { ascending: false })
  
  if (error) throw error
  return data
}

// Devuelve todos los pagos de cursos (solo campos necesarios) para calcular
// qué alumnos están al día vs. atrasados según el mes que cubre cada pago.
export async function getAllPagosCursos() {
  const supabase = await createClient()
  return fetchAllRows((from, to) =>
    supabase
      .from('pagos_cursos')
      .select('alumno_id, mes_correspondiente, fecha_pago')
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to)
  )
}

// ---- Seguimiento de alumnos (llamados, mensajes, visitas) ----
export async function getSeguimientos(alumno_id: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('seguimiento_alumnos')
    .select('*')
    .eq('alumno_id', alumno_id)
    .order('fecha', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw error
  return data
}

export async function createSeguimiento(formData: {
  alumno_id: string
  tipo: string
  resultado: string
  quien: string
  fecha: string
  notas?: string
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { error } = await supabase.from('seguimiento_alumnos').insert({
    ...formData,
    registrado_por: user?.id,
  })

  if (error) throw error
  revalidatePath('/cursos')
}

// ============ AGENCIA ============

// Resuelve el id de la unidad de negocio 'Agencia' de forma determinista.
// Tolera nombres duplicados/variantes ('agencia' y 'Agencia') eligiendo siempre
// la misma fila (ordenada por id) para que lecturas y escrituras sean consistentes.
async function getUnidadAgenciaId(supabase: any): Promise<string | undefined> {
  const { data: unidades } = await supabase.from('unidades_negocio').select('id, nombre')
  const matches = (unidades ?? [])
    .filter((u: any) => u.nombre?.toLowerCase().replace(/[\s_]/g, '') === 'agencia')
    .sort((a: any, b: any) => String(a.id).localeCompare(String(b.id)))
  return matches[0]?.id
}

export async function getClientesAgencia() {
  const supabase = await createClient()
  const unidadId = await getUnidadAgenciaId(supabase)

  if (!unidadId) return []

  const { data, error } = await supabase
    .from('clientes')
    .select('*')
    .eq('unidad_negocio_id', unidadId)
    .order('nombre')

  if (error) throw error
  return data
}

export async function getTrabajos() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('trabajos')
    .select('*, clientes(*), modelos_trabajo(*)')
    .order('fecha', { ascending: false })
  
  if (error) throw error
  return data
}

// Crea un cliente de Agencia y devuelve su id
export async function createClienteAgencia(nombre: string): Promise<string> {
  const supabase = await createClient()
  const unidadId = await getUnidadAgenciaId(supabase)

  const { data, error } = await supabase
    .from('clientes')
    .insert({
      nombre,
      activo: true,
      tipo_cliente: 'no_fijo', // los clientes de agencia no son de cuota fija
      unidad_negocio_id: unidadId,
    })
    .select('id')
    .single()

  if (error) throw error
  revalidatePath('/agencia')
  return data.id
}

interface ModeloTrabajoInput {
  nombre_modelo: string
  cachet: number
  cobrado: boolean
  fecha_pago: string | null
  metodo_pago: 'efectivo' | 'transferencia'
}

// Garantiza en el servidor las mismas reglas que valida el modal
function assertTrabajoValido(d: {
  cliente_id: string
  fecha: string
  monto_cobrado: number
  estado: string
  metodo: string
  modelos: ModeloTrabajoInput[]
}) {
  const errores = validarTrabajo({
    cliente: d.cliente_id,
    fecha: d.fecha,
    monto_cobrado: d.monto_cobrado,
    estado: d.estado,
    metodo: d.metodo,
    modelos: d.modelos.map((m) => ({ nombre: m.nombre_modelo, cachet: m.cachet })),
  })
  if (errores.length > 0) throw new Error(errores.join(' '))
}

export async function createTrabajo(formData: {
  cliente_id: string
  tipo: string
  fecha: string
  monto_cobrado: number
  estado: string
  metodo: string
  notas?: string
  modelos: ModeloTrabajoInput[]
}) {
  assertTrabajoValido(formData)
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const unidadId = await getUnidadAgenciaId(supabase)

  const { modelos, ...trabajoData } = formData

  const { data: trabajo, error } = await supabase
    .from('trabajos')
    .insert({
      ...trabajoData,
      unidad_negocio_id: unidadId,
      registrado_por: user?.id
    })
    .select()
    .single()
  
  if (error) throw error
  
  // Insert modelos
  if (modelos.length > 0 && trabajo) {
    const { error: modelosError } = await supabase
      .from('modelos_trabajo')
      .insert(modelos.map(m => ({ ...m, trabajo_id: trabajo.id })))
    
    if (modelosError) throw modelosError
  }
  
  revalidatePath('/agencia')
}

export async function updateTrabajo(id: string, formData: {
  cliente_id?: string
  tipo?: string
  fecha?: string
  monto_cobrado?: number
  estado?: string
  metodo?: string
  notas?: string
  modelos?: ModeloTrabajoInput[]
}) {
  if (formData.modelos && formData.cliente_id !== undefined && formData.fecha !== undefined) {
    assertTrabajoValido({
      cliente_id: formData.cliente_id,
      fecha: formData.fecha,
      monto_cobrado: formData.monto_cobrado ?? 0,
      estado: formData.estado ?? 'pendiente',
      metodo: formData.metodo ?? 'transferencia',
      modelos: formData.modelos,
    })
  }
  const supabase = await createClient()
  const { modelos, ...trabajoData } = formData

  const { error } = await supabase.from('trabajos').update(trabajoData).eq('id', id)
  if (error) throw error

  // Si se pasaron modelos, reemplazamos el set completo (borrar + insertar)
  if (modelos) {
    const { error: delError } = await supabase
      .from('modelos_trabajo')
      .delete()
      .eq('trabajo_id', id)
    if (delError) throw delError

    if (modelos.length > 0) {
      const { error: insError } = await supabase
        .from('modelos_trabajo')
        .insert(modelos.map(m => ({ ...m, trabajo_id: id })))
      if (insError) throw insError
    }
  }

  revalidatePath('/agencia')
}

// Guarda la fecha de cobro de un trabajo (admin y administrativa). null la borra y vuelve a regir `fecha`.
export async function setFechaCobroTrabajo(
  id: string,
  fechaCobro: string | null
): Promise<ActionResult> {
  try {
    const rol = await getRolActual()
    if (rol !== 'admin' && rol !== 'administrativa') {
      return { ok: false, error: 'No tenés permisos para editar la fecha de cobro' }
    }
    if (fechaCobro !== null && !/^\d{4}-\d{2}-\d{2}$/.test(fechaCobro)) {
      return { ok: false, error: 'Fecha de cobro inválida' }
    }

    const supabase = await createClient()
    const { error } = await supabase
      .from('trabajos')
      .update({ fecha_cobro: fechaCobro })
      .eq('id', id)
    if (error) return { ok: false, error: errorMessage(error, 'No se pudo guardar la fecha de cobro') }

    revalidatePath('/agencia')
    revalidatePath('/dashboard')
    return { ok: true }
  } catch (e) {
    return { ok: false, error: errorMessage(e, 'No se pudo guardar la fecha de cobro') }
  }
}

export async function deleteTrabajo(id: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('trabajos').delete().eq('id', id)
  
  if (error) throw error
  revalidatePath('/agencia')
}

// ============ SOCIAL TV ============

export async function getClientesSocialTV() {
  const supabase = await createClient()
  const { data: unidad } = await supabase
    .from('unidades_negocio')
    .select('id')
    .eq('nombre', 'Social TV')
    .single()
  
  if (!unidad) return []
  
  const { data, error } = await supabase
    .from('clientes')
    .select('*')
    .eq('unidad_negocio_id', unidad.id)
    .eq('activo', true)
    .order('nombre')
  
  if (error) throw error
  return data
}

// Devuelve los clientes ACTIVOS de Social TV que NO tienen registrado el pago
// mensual del mes/año indicado. Tolera la unidad duplicada ('social_tv' / 'Social TV')
// y el formato inconsistente del campo `mes` ("2026-07" o "07").
export async function getClientesTVSinPago(mes: number, anio: number) {
  const supabase = await createClient()

  // Resolver la(s) unidad(es) de Social TV
  const { data: unidades } = await supabase.from('unidades_negocio').select('id, nombre')
  const unidadIds = (unidades ?? [])
    .filter((u: any) => u.nombre?.toLowerCase().replace(/[\s_]/g, '') === 'socialtv')
    .map((u: any) => u.id)

  if (unidadIds.length === 0) return []

  const { data: clientes } = await supabase
    .from('clientes')
    .select('id, nombre')
    .in('unidad_negocio_id', unidadIds)
    .eq('activo', true)
    .order('nombre')

  if (!clientes || clientes.length === 0) return []

  // Pagos mensuales (no extraordinarios) pagados del año indicado
  const { data: pagos } = await supabase
    .from('pagos_social_tv')
    .select('cliente_id, mes, monto_extra, pagado')
    .eq('anio', anio)
    .eq('pagado', true)

  const mm = String(mes).padStart(2, '0')
  const clientesPagados = new Set(
    (pagos ?? [])
      .filter(
        (p: any) =>
          !(p.monto_extra && Number(p.monto_extra) > 0) &&
          String(p.mes).split('-').pop()!.padStart(2, '0') === mm
      )
      .map((p: any) => p.cliente_id)
  )

  return clientes.filter((c: any) => !clientesPagados.has(c.id))
}

export async function getPagosSocialTV(mes: string, anio: number) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('pagos_social_tv')
    .select('*, clientes(*)')
    .eq('mes', mes)
    .eq('anio', anio)
  
  if (error) throw error
  return data
}

// Monto mensual vigente del cliente: se usa para congelar `monto` en pagos que todavía no lo tienen.
async function getMontoMensualVigente(
  supabase: Awaited<ReturnType<typeof createClient>>,
  cliente_id: string
): Promise<number> {
  const { data } = await supabase.from('clientes').select('monto_mensual').eq('id', cliente_id).maybeSingle()
  return Number(data?.monto_mensual ?? 0)
}

// `monto` es el valor del modal de confirmar pago; queda congelado en la fila del mes.
export async function togglePagoSocialTV(
  cliente_id: string,
  mes: string,
  anio: number,
  pagado: boolean,
  metodo?: string,
  monto?: number
) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  // El `mes` en la DB viene inconsistente ("2026-04" o "04"); comparamos por número de mes.
  const mm = String(mes).split('-').pop()!.padStart(2, '0')
  const mesNorm = `${anio}-${mm}`

  // Buscamos un pago MENSUAL existente (no extraordinario) para este cliente/anio/mes,
  // sin importar el formato en que esté guardado el `mes`.
  const { data: rows } = await supabase
    .from('pagos_social_tv')
    .select('id, mes, monto_extra, monto')
    .eq('cliente_id', cliente_id)
    .eq('anio', anio)

  const existing = (rows ?? []).find(
    (r: any) =>
      !(r.monto_extra && Number(r.monto_extra) > 0) &&
      String(r.mes).split('-').pop()!.padStart(2, '0') === mm
  )

  const montoModal = typeof monto === 'number' && Number.isFinite(monto) && monto > 0 ? monto : undefined
  const debeGuardarMonto = !existing || existing.monto == null || (pagado && montoModal !== undefined)
  const montoCongelado = debeGuardarMonto
    ? montoModal ?? (await getMontoMensualVigente(supabase, cliente_id))
    : undefined

  if (existing) {
    const { error } = await supabase
      .from('pagos_social_tv')
      .update({
        mes: mesNorm,
        pagado,
        fecha_pago: pagado ? hoyLocal() : null,
        metodo: pagado ? metodo : null,
        ...(montoCongelado !== undefined ? { monto: montoCongelado } : {}),
      })
      .eq('id', existing.id)

    if (error) throw error
  } else {
    const { error } = await supabase.from('pagos_social_tv').insert({
      cliente_id,
      mes: mesNorm,
      anio,
      pagado,
      monto: montoCongelado,
      fecha_pago: pagado ? hoyLocal() : null,
      metodo: pagado ? metodo : null,
      registrado_por: user?.id,
    })

    if (error) throw error
  }

  revalidatePath('/social-tv')
}

export async function createPagoExtraordinario(formData: {
  cliente_id: string
  mes: string
  anio: number
  monto_extra: number
  descripcion_extra: string
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  const { error } = await supabase.from('pagos_social_tv').insert({
    ...formData,
    monto: 0,
    pagado: true,
    fecha_pago: hoyLocal(),
    registrado_por: user?.id
  })
  
  if (error) throw error
  revalidatePath('/social-tv')
}

export async function updatePagoExtraordinario(id: string, formData: {
  cliente_id: string
  monto_extra: number
  descripcion_extra: string
}) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('pagos_social_tv')
    .update({
      cliente_id: formData.cliente_id,
      monto_extra: formData.monto_extra,
      descripcion_extra: formData.descripcion_extra,
    })
    .eq('id', id)
  if (error) throw error
  revalidatePath('/social-tv')
}

export async function deletePagoSocialTV(id: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('pagos_social_tv').delete().eq('id', id)
  if (error) throw error
  revalidatePath('/social-tv')
}

// Tilda/destilda "Facturado" o "Enviada" del pago mensual de un cliente (admin y administrativa).
// Si el cliente todavía no tiene fila de pago ese mes, se crea una sin pagar para guardar el estado.
export async function setFacturacionPagoSocialTV(input: {
  cliente_id: string
  mes: string
  anio: number
  campo: 'facturado' | 'factura_enviada'
  valor: boolean
}): Promise<ActionResult> {
  try {
    const rol = await getRolActual()
    if (rol !== 'admin' && rol !== 'administrativa') {
      return { ok: false, error: 'No tenés permisos para marcar facturación' }
    }
    if (input.campo !== 'facturado' && input.campo !== 'factura_enviada') {
      return { ok: false, error: 'Campo inválido' }
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    const mm = String(input.mes).split('-').pop()!.padStart(2, '0')
    const mesNorm = `${input.anio}-${mm}`

    const { data: rows, error: errRows } = await supabase
      .from('pagos_social_tv')
      .select('id, mes, monto_extra, monto')
      .eq('cliente_id', input.cliente_id)
      .eq('anio', input.anio)
    if (errRows) return { ok: false, error: errorMessage(errRows, 'No se pudo guardar') }

    const existing = (rows ?? []).find(
      (r: any) =>
        !(r.monto_extra && Number(r.monto_extra) > 0) &&
        String(r.mes).split('-').pop()!.padStart(2, '0') === mm
    )

    if (existing) {
      const montoFaltante = existing.monto == null
        ? { monto: await getMontoMensualVigente(supabase, input.cliente_id) }
        : {}
      const { error } = await supabase
        .from('pagos_social_tv')
        .update({ [input.campo]: input.valor, ...montoFaltante })
        .eq('id', existing.id)
      if (error) return { ok: false, error: errorMessage(error, 'No se pudo guardar') }
    } else {
      const { error } = await supabase.from('pagos_social_tv').insert({
        cliente_id: input.cliente_id,
        mes: mesNorm,
        anio: input.anio,
        monto: await getMontoMensualVigente(supabase, input.cliente_id),
        pagado: false,
        [input.campo]: input.valor,
        registrado_por: user?.id,
      })
      if (error) return { ok: false, error: errorMessage(error, 'No se pudo guardar') }
    }

    revalidatePath('/social-tv')
    return { ok: true }
  } catch (error) {
    return { ok: false, error: errorMessage(error, 'No se pudo guardar') }
  }
}

// ============ NOTAS COMERCIALES SOCIAL TV ============

export interface NotaComercialSocialInput {
  fecha: string
  cliente: string
  monto: number
  forma_pago?: string | null
  fecha_pago?: string | null
  ropa?: string | null
  observaciones?: string | null
}

function validarNotaComercial(input: NotaComercialSocialInput) {
  const cliente = input.cliente?.trim()
  if (!cliente) return { error: 'El cliente es obligatorio' as const }
  if (!input.fecha || !FECHA_REGEX.test(input.fecha)) return { error: 'La fecha no es válida' as const }
  const monto = Number(input.monto)
  if (!Number.isFinite(monto) || monto < 0) return { error: 'El monto no es válido' as const }
  if (input.fecha_pago && !FECHA_REGEX.test(input.fecha_pago)) {
    return { error: 'La fecha de pago no es válida' as const }
  }
  return {
    values: {
      fecha: input.fecha,
      cliente,
      monto,
      forma_pago: input.forma_pago?.trim() || null,
      fecha_pago: input.fecha_pago || null,
      ropa: input.ropa?.trim() || null,
      observaciones: input.observaciones?.trim() || null,
    },
  }
}

export async function getNotasComercialesSocial() {
  const supabase = await createClient()
  const data = await fetchAllRows((from, to) =>
    supabase
      .from('notas_comerciales_social')
      .select('*')
      .order('fecha', { ascending: false })
      .order('id')
      .range(from, to)
  )
  return data as any[]
}

export async function createNotaComercialSocial(input: NotaComercialSocialInput): Promise<ActionResult> {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { ok: false, error: 'Tenés que iniciar sesión' }

    const parsed = validarNotaComercial(input)
    if ('error' in parsed) return { ok: false, error: parsed.error as string }

    const { error } = await supabase
      .from('notas_comerciales_social')
      .insert({ ...parsed.values, registrado_por: user.id })
    if (error) return { ok: false, error: errorMessage(error, 'No se pudo guardar la nota comercial') }

    revalidatePath('/social-tv')
    return { ok: true }
  } catch (error) {
    return { ok: false, error: errorMessage(error, 'No se pudo guardar la nota comercial') }
  }
}

export async function updateNotaComercialSocial(id: string, input: NotaComercialSocialInput): Promise<ActionResult> {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { ok: false, error: 'Tenés que iniciar sesión' }

    const parsed = validarNotaComercial(input)
    if ('error' in parsed) return { ok: false, error: parsed.error as string }

    const { error } = await supabase.from('notas_comerciales_social').update(parsed.values).eq('id', id)
    if (error) return { ok: false, error: errorMessage(error, 'No se pudo guardar la nota comercial') }

    revalidatePath('/social-tv')
    return { ok: true }
  } catch (error) {
    return { ok: false, error: errorMessage(error, 'No se pudo guardar la nota comercial') }
  }
}

export async function setNotaComercialSocialFlag(
  id: string,
  campo: 'facturado' | 'enviado',
  valor: boolean
): Promise<ActionResult> {
  try {
    const rol = await getRolActual()
    if (rol !== 'admin' && rol !== 'administrativa') {
      return { ok: false, error: 'No tenés permisos para marcar facturación' }
    }
    if (campo !== 'facturado' && campo !== 'enviado') return { ok: false, error: 'Campo inválido' }

    const supabase = await createClient()
    const { error } = await supabase
      .from('notas_comerciales_social')
      .update({ [campo]: valor })
      .eq('id', id)
    if (error) return { ok: false, error: errorMessage(error, 'No se pudo guardar') }

    revalidatePath('/social-tv')
    return { ok: true }
  } catch (error) {
    return { ok: false, error: errorMessage(error, 'No se pudo guardar') }
  }
}

export async function deleteNotaComercialSocial(id: string): Promise<ActionResult> {
  try {
    const rol = await getRolActual()
    if (rol !== 'admin') return { ok: false, error: 'Solo un admin puede eliminar notas comerciales' }

    const supabase = await createClient()
    const { error } = await supabase.from('notas_comerciales_social').delete().eq('id', id)
    if (error) return { ok: false, error: errorMessage(error, 'No se pudo eliminar la nota comercial') }

    revalidatePath('/social-tv')
    return { ok: true }
  } catch (error) {
    return { ok: false, error: errorMessage(error, 'No se pudo eliminar la nota comercial') }
  }
}

// ============ GASTOS SOCIAL TV ============

export async function getGastosSocialTV() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('gastos_social_tv')
    .select('*')
    .order('fecha', { ascending: false })
  if (error) throw error
  return data ?? []
}

export interface GastoSocialTVInput {
  categoria: 'notas' | 'viaticos' | 'produccion' | 'grabacion_pisos'
  descripcion?: string
  monto: number
  fecha: string // yyyy-MM-dd
}

export async function createGastoSocialTV(input: GastoSocialTVInput) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const d = parseFechaLocal(input.fecha)

  const { error } = await supabase.from('gastos_social_tv').insert({
    categoria: input.categoria,
    descripcion: input.descripcion ?? null,
    monto: input.monto,
    fecha: input.fecha,
    mes: d.getMonth() + 1,
    anio: d.getFullYear(),
    registrado_por: user?.id ?? null,
  })
  if (error) throw error
  revalidatePath('/social-tv')
}

export async function deleteGastoSocialTV(id: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('gastos_social_tv').delete().eq('id', id)
  if (error) throw error
  revalidatePath('/social-tv')
}

// Forma del cliente de Social TV (UI) que mapeamos al esquema real de `clientes`
export interface ClienteTVInput {
  nombre: string
  // 'fijo' | 'no_fijo' (valores válidos del CHECK de clientes.tipo_cliente)
  tipo_cliente: string
  monto_mensual: number
  // En la UI es 'metodo_habitual' (transferencia | mercadopago | efectivo)
  metodo_default: string
  activo: boolean
}

// Resuelve el id de la unidad de negocio 'Social TV' (tolera 'social_tv' / 'Social TV')
async function getUnidadSocialTVId(supabase: any): Promise<string | undefined> {
  const { data: unidades } = await supabase.from('unidades_negocio').select('id, nombre')
  const unidad = (unidades ?? []).find((u: any) =>
    u.nombre?.toLowerCase().replace(/[\s_]/g, '').includes('socialtv')
  )
  return unidad?.id
}

export async function createClienteTV(input: ClienteTVInput) {
  const supabase = await createClient()
  const unidadId = await getUnidadSocialTVId(supabase)

  const { error } = await supabase.from('clientes').insert({
    nombre: input.nombre,
    monto_mensual: input.monto_mensual,
    metodo_default: input.metodo_default,
    activo: input.activo,
    tipo_cliente: input.tipo_cliente || 'fijo',
    unidad_negocio_id: unidadId,
  })

  if (error) throw error
  revalidatePath('/social-tv')
}

export async function updateClienteTV(id: string, input: ClienteTVInput) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('clientes')
    .update({
      nombre: input.nombre,
      tipo_cliente: input.tipo_cliente || 'fijo',
      monto_mensual: input.monto_mensual,
      metodo_default: input.metodo_default,
      activo: input.activo,
    })
    .eq('id', id)

  if (error) throw error
  revalidatePath('/social-tv')
}

export async function setClienteTVActivo(id: string, activo: boolean) {
  const supabase = await createClient()
  const { error } = await supabase.from('clientes').update({ activo }).eq('id', id)
  if (error) throw error
  revalidatePath('/social-tv')
}

// ============ CAJA ============

export async function getMovimientosCaja(mes?: string, anio?: number) {
  const supabase = await createClient()
  const startDate = mes && anio ? `${anio}-${mes.padStart(2, '0')}-01` : null
  const endDate = mes && anio ? `${anio}-${mes.padStart(2, '0')}-31` : null

  return fetchAllRows((from, to) => {
    let query = supabase
      .from('caja')
      .select('*')
      .order('fecha', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id')

    if (startDate && endDate) {
      query = query.gte('fecha', startDate).lte('fecha', endDate)
    }

    return query.range(from, to)
  })
}

// Forma que envía el cliente (componente Caja)
export interface MovimientoInput {
  tipo: 'ingreso' | 'egreso' | 'transferencia'
  monto: number
  enPoderDe: 'secretaria' | 'mama'
  de?: 'secretaria' | 'mama'
  para?: 'secretaria' | 'mama'
  descripcion?: string
  categoria?: string | null
  unidad?: string | null
  desfile?: string | null
  fecha: string
}

// Normaliza cualquier valor de persona a los valores canónicos que acepta
// el CHECK de la columna `en_poder_de` ('secretaria' | 'mama').
// Tolera acentos, mayúsculas y etiquetas visibles (ej: 'María', 'Mamá', 'Secretaría').
function normalizePersona(value?: string | null): 'secretaria' | 'mama' {
  const normalized = (value ?? '')
    .normalize('NFD')              // separa los acentos de las letras
    .replace(/[\u0300-\u036f]/g, '') // elimina los diacríticos (tildes)
    .trim()
    .toLowerCase()

  if (normalized.startsWith('mam')) return 'mama'      // mama, mamá, maria/maría (mamá)
  if (normalized.startsWith('mar')) return 'mama'      // 'María' es la etiqueta de 'mama'
  return 'secretaria'
}

// Mapea la forma del cliente al esquema de la tabla `caja`
function mapMovimientoToRow(input: MovimientoInput) {
  const isTransfer = input.tipo === 'transferencia'
  // Para transferencias guardamos el ORIGEN en `en_poder_de`
  const personaCruda = isTransfer ? (input.de ?? input.enPoderDe) : input.enPoderDe
  return {
    tipo: isTransfer ? 'transferencia_interna' : input.tipo,
    monto: input.monto,
    en_poder_de: normalizePersona(personaCruda),
    descripcion: input.descripcion ?? null,
    categoria: isTransfer ? null : (input.categoria ?? null),
    unidad: isTransfer ? null : (input.unidad || null),
    desfile: isTransfer ? null : (input.desfile?.trim() || null),
    fecha: input.fecha,
  }
}

export async function createMovimientoCaja(input: MovimientoInput) {
  if (input.tipo === 'egreso' && !input.categoria) {
    throw new Error('Elegí una categoría')
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { error } = await supabase.from('caja').insert({
    ...mapMovimientoToRow(input),
    registrado_por: user?.id ?? null,
  })

  if (error) throw error
  revalidatePath('/caja')
}

async function exigirAdminOAdministrativa() {
  const rol = await getRolActual()
  if (rol !== 'admin' && rol !== 'administrativa') {
    throw new Error('No tenés permiso para esta acción')
  }
}

export async function updateMovimientoCaja(id: string, input: MovimientoInput) {
  await exigirAdminOAdministrativa()
  if (input.tipo === 'egreso' && !input.categoria) throw new Error('Elegí una categoría')
  if (!Number.isFinite(input.monto) || input.monto <= 0) throw new Error('El monto debe ser mayor a 0')
  if (!FECHA_REGEX.test(input.fecha)) throw new Error('Fecha inválida')

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('caja')
    .update(mapMovimientoToRow(input))
    .eq('id', id)
    .select('id')

  if (error) throw error
  if (!data || data.length === 0) throw new Error('No se pudo actualizar el movimiento')
  revalidatePath('/caja')
  revalidatePath('/desfiles', 'layout')
}

export async function deleteMovimientoCaja(id: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('caja').delete().eq('id', id)
  
  if (error) throw error
  revalidatePath('/caja')
}

// ============ DESFILES ============

const FECHA_REGEX = /^\d{4}-\d{2}-\d{2}$/

function errorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'code' in error && (error as { code?: string }).code === '23505') {
    return 'Ya existe un desfile con ese nombre'
  }
  if (error instanceof Error && error.message) return error.message
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message)
  }
  return fallback
}

function mapDesfileRow(row: any): Desfile {
  return {
    id: row.id,
    nombre: row.nombre,
    fecha: row.fecha ?? null,
    unidad: row.unidad,
    cliente: row.cliente ?? null,
    notas: row.notas ?? null,
    created_at: row.created_at,
  }
}

function sumarTotales(rows: { tipo: string; monto: unknown }[]) {
  let ingresos = 0
  let egresos = 0
  for (const r of rows) {
    const monto = Number(r.monto) || 0
    if (r.tipo === 'ingreso') ingresos += monto
    else if (r.tipo === 'egreso') egresos += monto
  }
  return { ingresos, egresos, resultado: ingresos - egresos }
}

export async function getDesfilesConTotales(): Promise<DesfileConTotales[]> {
  const supabase = await createClient()

  const [desfileRows, cajaRows, movRows] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('desfiles')
        .select('*')
        .order('fecha', { ascending: false })
        .order('id')
        .range(from, to)
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('caja')
        .select('id, tipo, monto, desfile')
        .not('desfile', 'is', null)
        .order('id')
        .range(from, to)
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('desfile_movimientos')
        .select('id, desfile_id, tipo, monto')
        .order('id')
        .range(from, to)
    ),
  ])

  const cajaPorNombre = new Map<string, { tipo: string; monto: unknown }[]>()
  for (const row of cajaRows as any[]) {
    const lista = cajaPorNombre.get(row.desfile) ?? []
    lista.push(row)
    cajaPorNombre.set(row.desfile, lista)
  }
  const movsPorDesfile = new Map<string, { tipo: string; monto: unknown }[]>()
  for (const row of movRows as any[]) {
    const lista = movsPorDesfile.get(row.desfile_id) ?? []
    lista.push(row)
    movsPorDesfile.set(row.desfile_id, lista)
  }

  return (desfileRows as any[]).map((row) => {
    const desfile = mapDesfileRow(row)
    const totales = sumarTotales([
      ...(cajaPorNombre.get(desfile.nombre) ?? []),
      ...(movsPorDesfile.get(desfile.id) ?? []),
    ])
    return { ...desfile, ...totales }
  })
}

export async function getDesfileDetalle(id: string): Promise<DesfileDetalle | null> {
  const supabase = await createClient()

  const { data: row, error } = await supabase
    .from('desfiles')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (error || !row) return null
  const desfile = mapDesfileRow(row)

  const [cajaRows, movRows] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('caja')
        .select('id, tipo, monto, descripcion, fecha, created_at')
        .eq('desfile', desfile.nombre)
        .in('tipo', ['ingreso', 'egreso'])
        .order('fecha', { ascending: false })
        .order('id')
        .range(from, to)
    ),
    fetchAllRows((from, to) =>
      supabase
        .from('desfile_movimientos')
        .select('*')
        .eq('desfile_id', id)
        .order('fecha', { ascending: false })
        .order('id')
        .range(from, to)
    ),
  ])

  const deCaja: MovimientoDesfile[] = (cajaRows as any[]).map((r) => ({
    id: r.id,
    origen: 'caja',
    tipo: r.tipo,
    concepto: null,
    descripcion: r.descripcion ?? null,
    monto: Number(r.monto) || 0,
    fecha: r.fecha,
  }))
  const fueraDeCaja: MovimientoDesfile[] = (movRows as any[]).map((r) => ({
    id: r.id,
    origen: 'fuera_de_caja',
    tipo: r.tipo,
    concepto: r.concepto ?? null,
    descripcion: r.descripcion ?? null,
    monto: Number(r.monto) || 0,
    fecha: r.fecha,
    persona: r.persona ?? null,
    metodo: r.metodo ?? null,
    cantidad: r.cantidad ?? null,
    facturado: r.facturado ?? false,
    cobrado: r.cobrado ?? false,
  }))

  const movimientos = [...deCaja, ...fueraDeCaja].sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0))

  return { desfile, movimientos, ...sumarTotales(movimientos) }
}

function validarDesfileInput(input: DesfileInput) {
  const nombre = input.nombre?.trim()
  if (!nombre) return { error: 'El nombre es obligatorio' as const }
  if (!UNIDADES_DESFILE.includes(input.unidad)) return { error: 'Elegí una unidad' as const }
  if (!input.fecha || !FECHA_REGEX.test(input.fecha)) return { error: 'La fecha no es válida' as const }
  return {
    values: {
      nombre,
      fecha: input.fecha,
      unidad: input.unidad,
      cliente: input.cliente?.trim() || null,
      notas: input.notas?.trim() || null,
    },
  }
}

export async function createDesfile(input: DesfileInput): Promise<ActionResult<{ id: string }>> {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { ok: false, error: 'Tenés que iniciar sesión' }

    const parsed = validarDesfileInput(input)
    if ('error' in parsed) return { ok: false, error: parsed.error as string }

    const { data, error } = await supabase
      .from('desfiles')
      .insert({ ...parsed.values, created_by: user.id })
      .select('id')
      .single()

    if (error) return { ok: false, error: errorMessage(error, 'No se pudo crear el desfile') }
    revalidatePath('/desfiles')
    return { ok: true, data: { id: data.id } }
  } catch (error) {
    return { ok: false, error: errorMessage(error, 'No se pudo crear el desfile') }
  }
}

export async function updateDesfile(id: string, input: DesfileInput): Promise<ActionResult> {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { ok: false, error: 'Tenés que iniciar sesión' }

    const parsed = validarDesfileInput(input)
    if ('error' in parsed) return { ok: false, error: parsed.error as string }

    const { data: actual, error: errActual } = await supabase
      .from('desfiles')
      .select('nombre')
      .eq('id', id)
      .maybeSingle()
    if (errActual || !actual) return { ok: false, error: 'No se encontró el desfile' }

    const { error } = await supabase.from('desfiles').update(parsed.values).eq('id', id)
    if (error) return { ok: false, error: errorMessage(error, 'No se pudo guardar el desfile') }

    // Los movimientos de caja se vinculan por nombre: si cambia, hay que mantenerlos asociados.
    if (actual.nombre !== parsed.values.nombre) {
      const { error: errCaja } = await supabase
        .from('caja')
        .update({ desfile: parsed.values.nombre })
        .eq('desfile', actual.nombre)
      if (errCaja) {
        return { ok: false, error: 'Se renombró el desfile pero no se pudieron actualizar sus movimientos de Caja' }
      }
      revalidatePath('/caja')
    }

    revalidatePath('/desfiles')
    revalidatePath(`/desfiles/${id}`)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: errorMessage(error, 'No se pudo guardar el desfile') }
  }
}

export async function deleteDesfile(id: string): Promise<ActionResult> {
  try {
    const rol = await getRolActual()
    if (rol !== 'admin') return { ok: false, error: 'Solo un admin puede eliminar desfiles' }

    const supabase = await createClient()
    const { error: errMovs } = await supabase.from('desfile_movimientos').delete().eq('desfile_id', id)
    if (errMovs) return { ok: false, error: errorMessage(errMovs, 'No se pudieron eliminar los movimientos') }

    const { error } = await supabase.from('desfiles').delete().eq('id', id)
    if (error) return { ok: false, error: errorMessage(error, 'No se pudo eliminar el desfile') }

    revalidatePath('/desfiles')
    return { ok: true }
  } catch (error) {
    return { ok: false, error: errorMessage(error, 'No se pudo eliminar el desfile') }
  }
}

// Carga un movimiento del desfile en UNA sola tabla: caja (si pasó por Caja) o desfile_movimientos.
export async function createMovimientoDesfile(input: MovimientoDesfileInput): Promise<ActionResult> {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { ok: false, error: 'Tenés que iniciar sesión' }

    if (!TIPOS_MOVIMIENTO_DESFILE.includes(input.tipo)) return { ok: false, error: 'Tipo inválido' }
    if (!CONCEPTOS_DESFILE.includes(input.concepto)) return { ok: false, error: 'Elegí un concepto' }
    const monto = Number(input.monto)
    if (!Number.isFinite(monto) || monto <= 0) return { ok: false, error: 'El monto debe ser mayor a 0' }
    if (!input.fecha || !FECHA_REGEX.test(input.fecha)) return { ok: false, error: 'La fecha no es válida' }

    const { data: desfile, error: errDesfile } = await supabase
      .from('desfiles')
      .select('id, nombre, unidad')
      .eq('id', input.desfileId)
      .maybeSingle()
    if (errDesfile || !desfile) return { ok: false, error: 'No se encontró el desfile' }

    const descripcion = input.descripcion?.trim() || ''
    const persona = input.persona?.trim() || null
    if (input.metodo && !METODOS_DESFILE.includes(input.metodo)) {
      return { ok: false, error: 'Forma de pago inválida' }
    }
    let cantidad: number | null = null
    if (input.concepto === CONCEPTO_ENTRADAS && !input.pasoPorCaja && input.cantidad != null) {
      cantidad = Number(input.cantidad)
      if (!Number.isInteger(cantidad) || cantidad <= 0) {
        return { ok: false, error: 'La cantidad debe ser un entero mayor a 0' }
      }
    }

    if (input.pasoPorCaja) {
      if (input.enPoderDe !== 'secretaria' && input.enPoderDe !== 'mama') {
        return { ok: false, error: 'Elegí en poder de quién está el dinero' }
      }
      await createMovimientoCaja({
        tipo: input.tipo,
        monto,
        enPoderDe: input.enPoderDe,
        descripcion: descripcion ? `${input.concepto} — ${descripcion}` : input.concepto,
        categoria: input.tipo === 'egreso' ? CATEGORIA_CAJA_POR_CONCEPTO[input.concepto] : null,
        unidad: desfile.unidad,
        desfile: desfile.nombre,
        fecha: input.fecha,
      })
    } else {
      const { error } = await supabase.from('desfile_movimientos').insert({
        desfile_id: desfile.id,
        tipo: input.tipo,
        concepto: input.concepto,
        descripcion: descripcion || null,
        monto,
        fecha: input.fecha,
        persona,
        metodo: input.metodo ?? null,
        cantidad,
        cobrado: input.tipo === 'ingreso' ? (input.cobrado ?? input.metodo === 'efectivo') : true,
        registrado_por: user.id,
      })
      if (error) return { ok: false, error: errorMessage(error, 'No se pudo guardar el movimiento') }
    }

    revalidatePath('/desfiles')
    revalidatePath(`/desfiles/${desfile.id}`)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: errorMessage(error, 'No se pudo guardar el movimiento') }
  }
}

export async function setMovimientoDesfileFacturado(
  id: string,
  desfileId: string,
  facturado: boolean
): Promise<ActionResult> {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { ok: false, error: 'Tenés que iniciar sesión' }

    const { error } = await supabase
      .from('desfile_movimientos')
      .update({ facturado })
      .eq('id', id)
      .eq('desfile_id', desfileId)
    if (error) return { ok: false, error: errorMessage(error, 'No se pudo guardar') }

    revalidatePath(`/desfiles/${desfileId}`)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: errorMessage(error, 'No se pudo guardar') }
  }
}

// Tilda/destilda "Cobrado" de un ingreso fuera de caja (admin y administrativa).
export async function setMovimientoDesfileCobrado(
  id: string,
  desfileId: string,
  cobrado: boolean
): Promise<ActionResult> {
  try {
    const rol = await getRolActual()
    if (rol !== 'admin' && rol !== 'administrativa') {
      return { ok: false, error: 'No tenés permiso para cambiar el cobro' }
    }

    const supabase = await createClient()
    const { error } = await supabase
      .from('desfile_movimientos')
      .update({ cobrado })
      .eq('id', id)
      .eq('desfile_id', desfileId)
      .eq('tipo', 'ingreso')
    if (error) return { ok: false, error: errorMessage(error, 'No se pudo guardar') }

    revalidatePath(`/desfiles/${desfileId}`)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: errorMessage(error, 'No se pudo guardar') }
  }
}

export async function deleteMovimientoDesfile(id: string, desfileId: string): Promise<ActionResult> {
  try {
    const rol = await getRolActual()
    if (rol !== 'admin') return { ok: false, error: 'Solo un admin puede eliminar movimientos' }

    const supabase = await createClient()
    const { error } = await supabase
      .from('desfile_movimientos')
      .delete()
      .eq('id', id)
      .eq('desfile_id', desfileId)
    if (error) return { ok: false, error: errorMessage(error, 'No se pudo eliminar el movimiento') }

    revalidatePath('/desfiles')
    revalidatePath(`/desfiles/${desfileId}`)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: errorMessage(error, 'No se pudo eliminar el movimiento') }
  }
}

export async function getSaldosCaja() {
  const supabase = await createClient()
  const data = await fetchAllRows((from, to) =>
    supabase
      .from('caja')
      .select('tipo, monto, en_poder_de')
      .order('fecha', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to)
  )
  
  // Calculate balances
  const saldos = { secretaria: 0, mama: 0 }
  
  data?.forEach(mov => {
    const monto = Number(mov.monto)
    if (mov.tipo === 'ingreso') {
      saldos[mov.en_poder_de as keyof typeof saldos] += monto
    } else if (mov.tipo === 'egreso') {
      saldos[mov.en_poder_de as keyof typeof saldos] -= monto
    } else if (mov.tipo === 'transferencia_interna') {
      // For transfers, money leaves one person and goes to the other
      const destino = mov.en_poder_de === 'secretaria' ? 'mama' : 'secretaria'
      saldos[mov.en_poder_de as keyof typeof saldos] -= monto
      saldos[destino] += monto
    }
  })
  
  return saldos
}

// ============ CONFIGURACION ============

export async function getUsuarios() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('usuarios')
    .select('*')
    .order('nombre')
  
  if (error) throw error
  return data
}

export async function updateUsuario(id: string, formData: {
  nombre?: string
  rol?: string
}) {
  const supabase = await createClient()
  const { error } = await supabase.from('usuarios').update(formData).eq('id', id)
  
  if (error) throw error
  revalidatePath('/configuracion')
}

export async function updateCurso(id: string, formData: {
  nombre?: string
  precio_mensual?: number
  activo?: boolean
}) {
  const supabase = await createClient()
  const { error } = await supabase.from('cursos').update(formData).eq('id', id)
  
  if (error) throw error
  revalidatePath('/configuracion')
  revalidatePath('/cursos')
}

export async function createCurso(formData: {
  nombre: string
  precio_mensual: number
  activo: boolean
}) {
  const supabase = await createClient()
  const { error } = await supabase.from('cursos').insert(formData)
  
  if (error) throw error
  revalidatePath('/configuracion')
  revalidatePath('/cursos')
}

export async function createCliente(formData: {
  nombre: string
  unidad: 'Agencia' | 'Social TV'
  contacto?: string
  telefono?: string
  email?: string
  tipo_servicio?: string
  monto_mensual?: number
  activo: boolean
}) {
  const supabase = await createClient()
  
  const { data: unidad } = await supabase
    .from('unidades_negocio')
    .select('id')
    .eq('nombre', formData.unidad)
    .single()
  
  const { unidad: _, ...clienteData } = formData
  
  const { error } = await supabase.from('clientes').insert({
    ...clienteData,
    unidad_negocio_id: unidad?.id
  })
  
  if (error) throw error
  revalidatePath('/configuracion')
  revalidatePath('/agencia')
  revalidatePath('/social-tv')
}

export async function updateCliente(id: string, formData: {
  nombre?: string
  contacto?: string
  telefono?: string
  email?: string
  tipo_servicio?: string
  monto_mensual?: number
  activo?: boolean
}) {
  const supabase = await createClient()
  const { error } = await supabase.from('clientes').update(formData).eq('id', id)
  
  if (error) throw error
  revalidatePath('/configuracion')
  revalidatePath('/agencia')
  revalidatePath('/social-tv')
}

export async function getAllClientes() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('clientes')
    .select('*, unidades_negocio(*)')
    .order('nombre')
  
  if (error) throw error
  return data
}

// ============ SOLICITUDES DE CORRECCION ============

// La rol 'administrativa' (Eugenia) no edita/elimina pagos directamente:
// crea una solicitud de correccion que la 'admin' (Maria) resuelve desde el Dashboard.
export async function createSolicitudCorreccion(formData: {
  descripcion: string
  modulo: string
  referencia?: string
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { error } = await supabase.from('solicitudes_correccion').insert({
    descripcion: formData.descripcion,
    modulo: formData.modulo,
    referencia: formData.referencia ?? null,
    registrado_por: user?.id,
    estado: 'pendiente',
  })

  if (error) throw error
  revalidatePath('/dashboard')
}

export async function getSolicitudesPendientes() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('solicitudes_correccion')
    .select('*')
    .eq('estado', 'pendiente')
    .order('created_at', { ascending: false })

  if (error) throw error

  const solicitudes = data ?? []
  if (solicitudes.length === 0) return []

  // Resolvemos los nombres de quien registro cada solicitud con una query aparte
  // (evita depender del embed de PostgREST, que puede fallar por RLS o ambiguedad).
  const ids = Array.from(
    new Set(solicitudes.map((s: any) => s.registrado_por).filter(Boolean))
  )
  const nombreById = new Map<string, string>()
  if (ids.length > 0) {
    const { data: usuarios } = await supabase
      .from('usuarios')
      .select('id, nombre')
      .in('id', ids)
    for (const u of usuarios ?? []) nombreById.set(u.id, u.nombre)
  }

  return solicitudes.map((s: any) => ({
    ...s,
    solicitante: s.registrado_por ? nombreById.get(s.registrado_por) ?? 'Administrativa' : 'Administrativa',
  }))
}

// Conteo de solicitudes pendientes (para el badge del sidebar).
export async function getSolicitudesPendientesCount(): Promise<number> {
  const supabase = await createClient()
  const { count } = await supabase
    .from('solicitudes_correccion')
    .select('*', { count: 'exact', head: true })
    .eq('estado', 'pendiente')
  return count ?? 0
}

// Aprobar o rechazar: en ambos casos la solicitud pasa a 'resuelta'.
export async function resolverSolicitudCorreccion(id: string) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('solicitudes_correccion')
    .update({ estado: 'resuelta' })
    .eq('id', id)

  if (error) throw error
  revalidatePath('/dashboard')
}

// Devuelve el rol del usuario autenticado ('admin' | 'administrativa') o null.
export async function getRolActual(): Promise<string | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data } = await supabase
    .from('usuarios')
    .select('rol')
    .eq('id', user.id)
    .single()

  return data?.rol ?? null
}

// ============ DASHBOARD ============

export async function getDashboardStats() {
  const supabase = await createClient()
  
  const now = new Date()
  const currentMonth = hoyLocal().slice(0, 7)
  const currentYear = now.getFullYear()

  // Primer y ultimo dia del mes actual (para acotar los pagos del periodo)
  const primerDiaMes = `${currentMonth}-01`
  const ultimoDia = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  const ultimoDiaMes = `${currentMonth}-${String(ultimoDia).padStart(2, '0')}`

  const [
    { count: alumnosActivos },
    { data: pagosCursos },
    { data: trabajos },
    { data: pagosSocialTV },
    movimientosCaja
  ] = await Promise.all([
    supabase.from('alumnos').select('*', { count: 'exact', head: true }).eq('estado', 'activo'),
    supabase.from('pagos_cursos').select('monto').gte('fecha_pago', primerDiaMes).lte('fecha_pago', ultimoDiaMes),
    // Período por fecha_cobro ?? fecha
    supabase
      .from('trabajos')
      .select('monto_cobrado, estado, tipo')
      .or(`fecha_cobro.gte.${primerDiaMes},and(fecha_cobro.is.null,fecha.gte.${primerDiaMes})`),
    supabase.from('pagos_social_tv').select('*, clientes(monto_mensual)').eq('mes', currentMonth.split('-')[1]).eq('anio', currentYear),
    fetchAllRows((from, to) =>
      supabase
        .from('caja')
        .select('tipo, monto, en_poder_de')
        .order('fecha', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id')
        .range(from, to)
    )
  ])
  
  const totalCursos = pagosCursos?.reduce((sum, p) => sum + Number(p.monto), 0) || 0
  const totalAgencia = trabajos?.reduce((sum, t) => sum + Number(t.monto_cobrado || 0), 0) || 0
  const totalSocialTV = pagosSocialTV?.filter(p => p.pagado).reduce((sum, p) => sum + Number(p.monto ?? p.clientes?.monto_mensual ?? 0) + Number(p.monto_extra || 0), 0) || 0

  // Desglose de ingresos de agencia por tipo de trabajo (del periodo)
  const agenciaPorTipo = (tipo: string) =>
    trabajos?.filter(t => t.tipo === tipo).reduce((sum, t) => sum + Number(t.monto_cobrado || 0), 0) || 0
  
  // Calculate caja balances
  const saldos = { secretaria: 0, mama: 0 }
  movimientosCaja?.forEach(mov => {
    const monto = Number(mov.monto)
    if (mov.tipo === 'ingreso') {
      saldos[mov.en_poder_de as keyof typeof saldos] += monto
    } else if (mov.tipo === 'egreso') {
      saldos[mov.en_poder_de as keyof typeof saldos] -= monto
    }
  })
  
  return {
    totalGeneral: totalCursos + totalAgencia + totalSocialTV,
    cursos: { total: totalCursos, alumnos: alumnosActivos || 0 },
    agencia: { total: totalAgencia, trabajos: trabajos?.length || 0 },
    socialTV: { total: totalSocialTV, clientes: pagosSocialTV?.length || 0 },
    caja: { secretaria: saldos.secretaria, mama: saldos.mama, total: saldos.secretaria + saldos.mama },
    // Ingresos por producto del periodo (para el panel del dashboard)
    productos: {
      cuotasCursos: totalCursos,
      producciones: agenciaPorTipo('produccion'),
      desfiles: agenciaPorTipo('desfile'),
      promos: agenciaPorTipo('promo'),
      fotos: agenciaPorTipo('foto'),
      socialTV: totalSocialTV,
    },
  }
}

// Evolucion mensual real de ingresos: ventana movil que termina en el mes actual.
// Devuelve un item por mes (mas antiguo primero) con cursos/agencia/socialTv.
export async function getEvolucionMensual(cantidadMeses = 12) {
  const supabase = await createClient()
  const MESES_ABBR = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

  const hoy = new Date()
  // Primer dia de la ventana: (mes actual - (cantidadMeses - 1))
  const inicioVentana = new Date(hoy.getFullYear(), hoy.getMonth() - (cantidadMeses - 1), 1)
  const inicioISO = `${inicioVentana.getFullYear()}-${String(inicioVentana.getMonth() + 1).padStart(2, '0')}-01`

  const [{ data: pagosCursos }, { data: trabajos }, { data: pagosTV }] = await Promise.all([
    supabase.from('pagos_cursos').select('monto, fecha_pago').gte('fecha_pago', inicioISO),
    supabase
      .from('trabajos')
      .select('monto_cobrado, fecha, fecha_cobro')
      .or(`fecha_cobro.gte.${inicioISO},and(fecha_cobro.is.null,fecha.gte.${inicioISO})`),
    supabase.from('pagos_social_tv').select('mes, anio, pagado, monto, monto_extra, clientes(monto_mensual)').gte('anio', inicioVentana.getFullYear()),
  ])

  // Construye los buckets de la ventana en orden cronologico
  const buckets: { key: string; label: string; cursos: number; agencia: number; socialTv: number }[] = []
  const indicePorKey = new Map<string, number>()
  for (let i = 0; i < cantidadMeses; i++) {
    const d = new Date(inicioVentana.getFullYear(), inicioVentana.getMonth() + i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    indicePorKey.set(key, buckets.length)
    buckets.push({
      key,
      label: `${MESES_ABBR[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
      cursos: 0,
      agencia: 0,
      socialTv: 0,
    })
  }

  const keyDeFecha = (fecha: string) => String(fecha).slice(0, 7) // 'YYYY-MM'

  for (const p of pagosCursos ?? []) {
    const idx = indicePorKey.get(keyDeFecha(p.fecha_pago))
    if (idx !== undefined) buckets[idx].cursos += Number(p.monto || 0)
  }

  for (const t of trabajos ?? []) {
    const idx = indicePorKey.get(keyDeFecha(t.fecha_cobro ?? t.fecha))
    if (idx !== undefined) buckets[idx].agencia += Number(t.monto_cobrado || 0)
  }

  for (const p of pagosTV ?? []) {
    if (!p.pagado) continue
    // mes es text ('01'..'12'); anio es integer
    const key = `${p.anio}-${String(p.mes).padStart(2, '0')}`
    const idx = indicePorKey.get(key)
    if (idx !== undefined) {
      const cliente = p.clientes as { monto_mensual?: number } | { monto_mensual?: number }[] | null
      const montoVigente = Array.isArray(cliente) ? Number(cliente[0]?.monto_mensual || 0) : Number(cliente?.monto_mensual || 0)
      const montoMensual = p.monto != null ? Number(p.monto) : montoVigente
      buckets[idx].socialTv += montoMensual + Number(p.monto_extra || 0)
    }
  }

  return buckets.map(({ label, cursos, agencia, socialTv }) => ({ mes: label, cursos, agencia, socialTv }))
}

// ============ GASTOS ============

export interface GastoInput {
  nombre: string
  categoria: 'sueldo' | 'impuesto' | 'gasto_fijo' | 'otro'
  monto: number
  frecuencia: 'mensual' | 'trimestral' | 'anual' | 'unico'
  metodo: 'debito_automatico' | 'transferencia' | 'efectivo' | 'tarjeta'
  fecha_pago: string
  mes_correspondiente?: string | null
  pagado?: boolean
  notas?: string | null
}

export async function getGastos() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('gastos')
    .select('*')
    .order('fecha_pago', { ascending: false })

  if (error) throw error
  return data
}

export async function createGasto(input: GastoInput) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { error } = await supabase.from('gastos').insert({
    nombre: input.nombre,
    categoria: input.categoria,
    monto: input.monto,
    frecuencia: input.frecuencia,
    metodo: input.metodo,
    fecha_pago: input.fecha_pago,
    mes_correspondiente: input.mes_correspondiente ?? null,
    pagado: input.pagado ?? false,
    notas: input.notas ?? null,
    registrado_por: user?.id ?? null,
  })

  if (error) throw error
  revalidatePath('/gastos')
}

export async function updateGasto(id: string, input: GastoInput) {
  await exigirAdminOAdministrativa()
  if (!Number.isFinite(input.monto) || input.monto <= 0) throw new Error('El monto debe ser mayor a 0')
  if (!FECHA_REGEX.test(input.fecha_pago)) throw new Error('Fecha inválida')

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('gastos')
    .update({
      nombre: input.nombre,
      categoria: input.categoria,
      monto: input.monto,
      frecuencia: input.frecuencia,
      metodo: input.metodo,
      fecha_pago: input.fecha_pago,
      mes_correspondiente: input.mes_correspondiente ?? null,
      pagado: input.pagado ?? false,
      notas: input.notas ?? null,
    })
    .eq('id', id)

  if (error) throw error
  revalidatePath('/gastos')
}

export async function toggleGastoPagado(id: string, pagado: boolean) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('gastos')
    .update({ pagado })
    .eq('id', id)

  if (error) throw error
  revalidatePath('/gastos')
}

export async function deleteGasto(id: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('gastos').delete().eq('id', id)

  if (error) throw error
  revalidatePath('/gastos')
}

// ============ GASTOS FIJOS (checklist mensual) ============

export interface GastoFijoPlantillaInput {
  nombre: string
  categoria: GastoInput['categoria']
  monto_estimado: number
}

const CATEGORIAS_GASTO_VALIDAS: GastoInput['categoria'][] = ['sueldo', 'impuesto', 'gasto_fijo', 'otro']

function validarPlantillaInput(input: GastoFijoPlantillaInput) {
  if (!input.nombre?.trim()) throw new Error('El nombre es requerido')
  if (!CATEGORIAS_GASTO_VALIDAS.includes(input.categoria)) throw new Error('Categoría inválida')
  if (!Number.isFinite(input.monto_estimado) || input.monto_estimado < 0) throw new Error('Monto inválido')
}

export async function getGastosFijosPlantilla() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('gastos_fijos_plantilla')
    .select('id, nombre, categoria, monto_estimado, orden, activo')
    .eq('activo', true)
    .order('orden', { ascending: true })
    .order('nombre', { ascending: true })

  if (error) throw error
  return data ?? []
}

export async function createGastoFijoPlantilla(input: GastoFijoPlantillaInput) {
  validarPlantillaInput(input)
  const supabase = await createClient()

  const { data: ultimo } = await supabase
    .from('gastos_fijos_plantilla')
    .select('orden')
    .order('orden', { ascending: false })
    .limit(1)
    .maybeSingle()

  const { error } = await supabase.from('gastos_fijos_plantilla').insert({
    nombre: input.nombre.trim(),
    categoria: input.categoria,
    monto_estimado: input.monto_estimado,
    orden: (ultimo?.orden ?? 0) + 1,
    activo: true,
  })

  if (error) throw error
  revalidatePath('/gastos')
}

export async function updateGastoFijoPlantilla(id: string, input: GastoFijoPlantillaInput) {
  validarPlantillaInput(input)
  const supabase = await createClient()
  const { error } = await supabase
    .from('gastos_fijos_plantilla')
    .update({
      nombre: input.nombre.trim(),
      categoria: input.categoria,
      monto_estimado: input.monto_estimado,
    })
    .eq('id', id)

  if (error) throw error
  revalidatePath('/gastos')
}

export async function desactivarGastoFijoPlantilla(id: string) {
  const supabase = await createClient()
  const { error } = await supabase
    .from('gastos_fijos_plantilla')
    .update({ activo: false })
    .eq('id', id)

  if (error) throw error
  revalidatePath('/gastos')
}

export interface MarcarGastoFijoInput {
  nombre: string
  categoria: GastoInput['categoria']
  monto: number
  fecha_pago: string
  mes: string // 'YYYY-MM'
}

export async function marcarGastoFijoPagado(input: MarcarGastoFijoInput) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  if (!input.nombre?.trim()) throw new Error('El nombre es requerido')
  if (!CATEGORIAS_GASTO_VALIDAS.includes(input.categoria)) throw new Error('Categoría inválida')
  if (!Number.isFinite(input.monto) || input.monto <= 0) throw new Error('El monto debe ser mayor a 0')
  if (!/^\d{4}-\d{2}$/.test(input.mes)) throw new Error('Mes inválido')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.fecha_pago)) throw new Error('Fecha inválida')

  // Evita duplicar el pago si ya está registrado (mismo nombre, sin distinguir mayúsculas, y mismo mes)
  const { data: existentes, error: errExistentes } = await supabase
    .from('gastos')
    .select('id, nombre')
    .eq('mes_correspondiente', input.mes)
    .eq('pagado', true)
  if (errExistentes) throw errExistentes

  const nombreNormalizado = input.nombre.trim().toLowerCase()
  if ((existentes ?? []).some((g) => g.nombre?.trim().toLowerCase() === nombreNormalizado)) {
    throw new Error('Este gasto ya figura como pagado en ese mes')
  }

  const { error } = await supabase.from('gastos').insert({
    nombre: input.nombre.trim(),
    categoria: input.categoria,
    monto: input.monto,
    frecuencia: 'mensual',
    fecha_pago: input.fecha_pago,
    mes_correspondiente: input.mes,
    pagado: true,
    registrado_por: user.id,
  })

  if (error) throw error
  revalidatePath('/gastos')
}

// Destildar un gasto fijo borra el gasto: solo lo puede hacer un admin.
export async function desmarcarGastoFijoPagado(gastoId: string) {
  const rol = await getRolActual()
  if (rol !== 'admin') throw new Error('Solo un admin puede destildar un gasto')

  const supabase = await createClient()
  const { error } = await supabase.from('gastos').delete().eq('id', gastoId)

  if (error) throw error
  revalidatePath('/gastos')
}

// "No aplica este mes": omite un gasto fijo solo en un mes, sin tocar la plantilla.
// Si la tabla todavía no existe devuelve [] para que el checklist siga funcionando.
export async function getGastosFijosOmitidos(): Promise<{ plantilla_id: string; mes: string }[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('gastos_fijos_omitidos')
    .select('plantilla_id, mes')

  if (error) return []
  return data ?? []
}

export async function omitirGastoFijoMes(plantillaId: string, mes: string) {
  await exigirAdminOAdministrativa()
  if (!/^\d{4}-\d{2}$/.test(mes)) throw new Error('Mes inválido')

  const supabase = await createClient()
  const { error } = await supabase
    .from('gastos_fijos_omitidos')
    .upsert({ plantilla_id: plantillaId, mes }, { onConflict: 'plantilla_id,mes', ignoreDuplicates: true })

  if (error) throw error
  revalidatePath('/gastos')
}

export async function revertirOmisionGastoFijoMes(plantillaId: string, mes: string) {
  await exigirAdminOAdministrativa()
  if (!/^\d{4}-\d{2}$/.test(mes)) throw new Error('Mes inválido')

  const supabase = await createClient()
  const { error } = await supabase
    .from('gastos_fijos_omitidos')
    .delete()
    .eq('plantilla_id', plantillaId)
    .eq('mes', mes)

  if (error) throw error
  revalidatePath('/gastos')
}

// ============ SOCIAL TV: NOTAS POR CLIENTE Y MES ============

export async function getNotasSocialTV(anio: number) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('notas_social_tv')
    .select('id, cliente_id, anio, mes, nota')
    .eq('anio', anio)

  if (error) throw error
  return data ?? []
}

// Si la nota queda vacía, se borra la fila.
export async function upsertNotaSocialTV(clienteId: string, anio: number, mes: number, nota: string) {
  if (!Number.isInteger(mes) || mes < 1 || mes > 12) throw new Error('Mes inválido')
  if (!Number.isInteger(anio)) throw new Error('Año inválido')

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const texto = nota.trim()

  if (!texto) {
    const { error } = await supabase
      .from('notas_social_tv')
      .delete()
      .eq('cliente_id', clienteId)
      .eq('anio', anio)
      .eq('mes', mes)
    if (error) throw error
  } else {
    const { error } = await supabase
      .from('notas_social_tv')
      .upsert(
        {
          cliente_id: clienteId,
          anio,
          mes,
          nota: texto,
          actualizado_por: user.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'cliente_id,anio,mes' }
      )
    if (error) throw error
  }

  revalidatePath('/social-tv')
}

// ============ CLASES: MATERIAS (programa) ============

export async function getMaterias() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('materias')
    .select('*')
    .order('numero_clase')

  if (error) throw error
  return data
}

export async function createMateria(formData: {
  numero_clase: number
  nombre: string
  profe: string
  salon: string
}) {
  const supabase = await createClient()
  const { error } = await supabase.from('materias').insert(formData)

  if (error) throw error
  revalidatePath('/configuracion')
  revalidatePath('/clases')
}

export async function updateMateria(
  id: string,
  formData: {
    numero_clase?: number
    nombre?: string
    profe?: string
    salon?: string
  }
) {
  const supabase = await createClient()
  const { error } = await supabase.from('materias').update(formData).eq('id', id)

  if (error) throw error
  revalidatePath('/configuracion')
  revalidatePath('/clases')
}

export async function deleteMateria(id: string) {
  const supabase = await createClient()
  const { error } = await supabase.from('materias').delete().eq('id', id)

  if (error) throw error
  revalidatePath('/configuracion')
  revalidatePath('/clases')
}

// ============ CLASES: HORARIOS DE SABADO ============

export async function getHorariosSabado() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('horarios_sabado')
    .select('*, grupos_sabado(*)')
    .order('fecha', { ascending: false })

  if (error) throw error
  return data
}

export async function createHorarioSabado(formData: {
  fecha: string
  grupos: { nombre_grupo: string; numero_clase_inicio: number }[]
}) {
  const supabase = await createClient()

  const { data: horario, error: errorHorario } = await supabase
    .from('horarios_sabado')
    .insert({ fecha: formData.fecha })
    .select()
    .single()

  if (errorHorario) throw errorHorario

  if (formData.grupos.length > 0) {
    const { error: errorGrupos } = await supabase.from('grupos_sabado').insert(
      formData.grupos.map((g) => ({
        horario_id: horario.id,
        nombre_grupo: g.nombre_grupo,
        numero_clase_inicio: g.numero_clase_inicio,
      }))
    )

    if (errorGrupos) {
      // Sin transacción en el cliente: revertimos el sábado para no dejarlo huérfano
      await supabase.from('horarios_sabado').delete().eq('id', horario.id)
      throw errorGrupos
    }
  }

  revalidatePath('/clases')
  return horario
}

export async function deleteHorarioSabado(id: string) {
  const supabase = await createClient()
  // La FK grupos_sabado.horario_id no tiene ON DELETE CASCADE: borrar los hijos primero
  const { error: errorGrupos } = await supabase
    .from('grupos_sabado')
    .delete()
    .eq('horario_id', id)

  if (errorGrupos) throw errorGrupos

  const { error } = await supabase.from('horarios_sabado').delete().eq('id', id)

  if (error) throw error
  revalidatePath('/clases')
}
