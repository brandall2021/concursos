'use server'

import { revalidatePath } from 'next/cache'
import { requireUser } from '@/lib/guards'
import { prisma } from '@/lib/prisma'
import { guardarPdf, rutasEsperadas, rutaFormularioJtp, validarPdf } from '@/lib/uploads'
import { CAMPOS_DOCUMENTO_AUXILIAR, type CampoDocumentoAuxiliar } from '@/lib/documentos'
import { actorDeSesion, registrarAuditoria } from '@/lib/auditoria'

export type ResultadoSubida = { ok: boolean; error?: string }

// Reemplaza (o carga por primera vez) el PDF de un documento de un postulante,
// desde el panel de administración. La ruta en disco es la misma que usa la
// inscripción (<postulanteId>/<campo>.pdf), así que el registro de la base no
// cambia y las descargas siguen funcionando. Sirve también para restaurar
// documentos que se perdieron en un redeploy sin volumen persistente.
export async function subirDocumentoPostulante(
  formData: FormData
): Promise<ResultadoSubida> {
  const actor = actorDeSesion(await requireUser())

  const postulanteId = String(formData.get('postulanteId') ?? '')
  const campo = String(formData.get('campo') ?? '') as CampoDocumentoAuxiliar

  if (!postulanteId || !CAMPOS_DOCUMENTO_AUXILIAR.includes(campo)) {
    return { ok: false, error: 'Datos inválidos' }
  }

  const postulante = await prisma.postulante.findUnique({
    where: { id: postulanteId },
    select: { concursoId: true, concurso: { select: { cargo: true, cerradoEn: true } } },
  })
  if (!postulante) return { ok: false, error: 'Postulante inexistente' }
  if (postulante.concurso.cerradoEn) {
    return { ok: false, error: 'No se pueden subir o reemplazar documentos de un concurso cerrado' }
  }
  if (campo === 'formularioJtp' && postulante.concurso.cargo !== 'JTP') {
    return { ok: false, error: 'Documento no válido para este concurso' }
  }

  const resultado = await validarPdf(formData.get('archivo'), campo)
  if (!resultado.ok) return { ok: false, error: resultado.error }

  try {
    const ruta = campo === 'formularioJtp'
      ? rutaFormularioJtp(postulanteId)
      : rutasEsperadas(postulanteId)[campo]
    await guardarPdf(ruta, resultado.file)
  } catch (e) {
    console.error(`[admin-documentos] No se pudo guardar ${campo} de ${postulanteId}:`, e)
    return { ok: false, error: 'No se pudo guardar el archivo. Intentá nuevamente.' }
  }

  await registrarAuditoria({
    accion: 'SUBIR_PDF',
    entidad: 'Documento',
    entidadId: postulanteId,
    resumen: `Documento "${campo}" subido/reemplazado por el administrador`,
    detalles: { campo, concursoId: postulante.concursoId },
    actor,
  })

  revalidatePath(`/admin/concursos/${postulante.concursoId}/postulantes`)
  return { ok: true }
}
