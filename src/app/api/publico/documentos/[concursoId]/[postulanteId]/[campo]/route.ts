import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { leerPdf, CAMPOS_DOCUMENTO_AUXILIAR, NOMBRES_DOCUMENTO, type CampoDocumentoAuxiliar } from '@/lib/uploads'
import { verificarTokenDocumentoPublico } from '@/lib/enlaces-publicos'

const CAMPO_A_PATH: Record<CampoDocumentoAuxiliar, 'solicitudPath' | 'dniPath' | 'cvPath' | 'antecedentesPath' | 'formularioJtpPath'> = {
  solicitud: 'solicitudPath',
  dniArchivo: 'dniPath',
  cv: 'cvPath',
  antecedentes: 'antecedentesPath',
  formularioJtp: 'formularioJtpPath',
}

export async function GET(
  req: Request,
  context: { params: Promise<{ concursoId: string; postulanteId: string; campo: string }> }
) {
  const { concursoId, postulanteId, campo } = await context.params
  if (!CAMPOS_DOCUMENTO_AUXILIAR.includes(campo as CampoDocumentoAuxiliar)) {
    return new NextResponse('Documento no encontrado', { status: 404 })
  }

  const versionTexto = new URL(req.url).searchParams.get('v') ?? ''
  const version = /^\d+$/.test(versionTexto) ? Number(versionTexto) : NaN
  const token = new URL(req.url).searchParams.get('t') ?? ''
  if (
    !Number.isSafeInteger(version) ||
    !verificarTokenDocumentoPublico({
      concursoId,
      postulanteId,
      campo,
      documentosPublicosVersion: version,
      token,
    })
  ) {
    return new NextResponse('Enlace no válido', { status: 401 })
  }

  const concurso = await prisma.concurso.findUnique({
    where: { id: concursoId },
    select: { cerradoEn: true, documentosPublicos: true, documentosPublicosVersion: true },
  })
  if (!concurso || !concurso.cerradoEn || !concurso.documentosPublicos || concurso.documentosPublicosVersion !== version) {
    return new NextResponse('Enlace no válido', { status: 401 })
  }

  const path = CAMPO_A_PATH[campo as CampoDocumentoAuxiliar]
  const postulante = await prisma.postulante.findUnique({
    where: { id: postulanteId },
    select: { id: true, concursoId: true, [path]: true },
  })
  if (!postulante || postulante.concursoId !== concursoId) {
    return new NextResponse('No encontrado', { status: 404 })
  }

  const relativa = postulante[path]
  if (!relativa) return new NextResponse('Documento no disponible', { status: 404 })

  let buffer: Buffer
  try {
    buffer = await leerPdf(relativa)
  } catch {
    return new NextResponse('Documento no disponible', { status: 404 })
  }

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline',
      'X-Documento': NOMBRES_DOCUMENTO[campo as CampoDocumentoAuxiliar],
      'Cache-Control': 'private, no-store',
    },
  })
}
