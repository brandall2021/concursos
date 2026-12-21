import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { leerPdf, CAMPOS_DOCUMENTO_AUXILIAR, NOMBRES_DOCUMENTO, type CampoDocumentoAuxiliar } from '@/lib/uploads'
import { verificarTokenDocumento } from '@/lib/enlaces-jurados'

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
  const params = new URL(req.url).searchParams
  const exp = params.get('exp') ?? ''
  const token = params.get('t') ?? ''
  const nonce = params.get('n') ?? ''

  if (!verificarTokenDocumento({ concursoId, postulanteId, campo, exp, token, nonce })) {
    return new NextResponse('Enlace no válido', { status: 401 })
  }
  if (!CAMPOS_DOCUMENTO_AUXILIAR.includes(campo as CampoDocumentoAuxiliar)) {
    return new NextResponse('Documento no encontrado', { status: 404 })
  }

  const postulante = await prisma.postulante.findUnique({
    where: { id: postulanteId },
    select: { id: true, concursoId: true, [CAMPO_A_PATH[campo as CampoDocumentoAuxiliar]]: true },
  })
  if (!postulante || postulante.concursoId !== concursoId) return new NextResponse('No encontrado', { status: 404 })

  const relativa = postulante[CAMPO_A_PATH[campo as CampoDocumentoAuxiliar]]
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
