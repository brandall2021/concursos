'use server'

import { revalidatePath } from 'next/cache'
import { actorDeSesion, registrarAuditoria } from '@/lib/auditoria'
import { requireAdmin } from '@/lib/guards'
import { smtpConfigurado } from '@/lib/email'
import { enviarCorreoJurados } from '@/lib/jurados-email'
import { prisma } from '@/lib/prisma'
import { getConcursoEstado, isConcursoActivo } from '@/lib/concurso-status'
import { VIGENCIA_JURADOS_MS } from '@/lib/enlaces-jurados'
import crypto from 'node:crypto'

export type EnviarJuradosResult =
  | { success: true; cantidadPostulantes: number }
  | { error: string }

export async function enviarPostulacionesAJurados(concursoId: string): Promise<EnviarJuradosResult> {
  const session = await requireAdmin()
  if (typeof concursoId !== 'string' || !concursoId.trim()) {
    return { error: 'Concurso no válido' }
  }

  const concurso = await prisma.concurso.findUnique({
    where: { id: concursoId },
    include: {
      jurados: {
        select: { nombre: true, apellido: true, email: true },
      },
      postulantes: {
        orderBy: { fechaInscripcion: 'asc' },
        select: {
          id: true,
          codigoInscripcion: true,
          apellidos: true,
          nombres: true,
          dni: true,
          email: true,
          fechaInscripcion: true,
          solicitudPath: true,
          dniPath: true,
          cvPath: true,
          antecedentesPath: true,
          formularioJtpPath: true,
        },
      },
    },
  })

  if (!concurso) return { error: 'El concurso no existe' }
  if (isConcursoActivo(concurso) || getConcursoEstado(concurso) !== 'cerrado') {
    return { error: 'Solo se pueden enviar postulaciones de un concurso cerrado' }
  }
  if (concurso.postulantes.length === 0) return { error: 'El concurso no tiene postulantes' }
  if (concurso.jurados.length !== 3) return { error: 'El concurso debe tener exactamente tres jurados' }
  const camposFaltantes = concurso.postulantes.flatMap((postulante) => {
    const requeridos = concurso.cargo === 'JTP'
      ? [
          ['solicitud', postulante.solicitudPath],
          ['dniArchivo', postulante.dniPath],
          ['cv', postulante.cvPath],
          ['antecedentes', postulante.antecedentesPath],
          ['formularioJtp', postulante.formularioJtpPath],
        ]
      : [
          ['solicitud', postulante.solicitudPath],
          ['dniArchivo', postulante.dniPath],
          ['cv', postulante.cvPath],
          ['antecedentes', postulante.antecedentesPath],
        ]
    return requeridos.filter(([, path]) => !path).map(([campo]) => `${postulante.codigoInscripcion}: ${campo}`)
  })
  if (camposFaltantes.length > 0) {
    return { error: `Faltan documentos requeridos: ${camposFaltantes.join(', ')}` }
  }
  if (!smtpConfigurado()) return { error: 'El servicio de correo SMTP no está configurado' }
  const publicUrl = process.env.AUTH_URL?.trim()
  if (!publicUrl) return { error: 'No está configurada la URL pública AUTH_URL para los enlaces de jurados' }

  try {
    await enviarCorreoJurados({
      concurso: {
        numeroExpediente: concurso.numeroExpediente,
        cargo: concurso.cargo,
        dedicacion: concurso.dedicacion,
      },
      jurados: concurso.jurados,
      postulantes: concurso.postulantes,
      baseUrl: publicUrl,
      concursoId: concurso.id,
      nonce: crypto.randomUUID(),
    })
  } catch (error) {
    console.error(`[jurados] No se pudo enviar el correo del concurso ${concurso.id}:`, error)
    return { error: 'No se pudo enviar el correo a los jurados. Intentá de nuevo.' }
  }

  const enlacesExpiranEn = new Date(Date.now() + VIGENCIA_JURADOS_MS).toISOString()
  await registrarAuditoria({
    accion: 'ENVIAR_JURADOS',
    entidad: 'Concurso',
    entidadId: concurso.id,
    resumen: `Postulaciones enviadas a jurados del llamado ${concurso.numeroExpediente}`,
    detalles: {
      concursoId: concurso.id,
      cantidadPostulantes: concurso.postulantes.length,
      destinatarios: concurso.jurados.map((jurado) => jurado.email),
      enlacesExpiranEn,
    },
    actor: actorDeSesion(session),
  })

  revalidatePath(`/admin/concursos/${concurso.id}/postulantes`)
  return { success: true, cantidadPostulantes: concurso.postulantes.length }
}
