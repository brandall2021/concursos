import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { leerPdf, CAMPOS_DOCUMENTO_AUXILIAR, NOMBRES_DOCUMENTO, type CampoDocumentoAuxiliar } from '@/lib/uploads'
import { verificarTokenDocumento } from '@/lib/enlaces-jurados'
import { cabeceraDescarga } from '@/lib/http'

const CAMPO_A_PATH: Record<
  CampoDocumentoAuxiliar,
  'solicitudPath' | 'dniPath' | 'cvPath' | 'antecedentesPath' | 'formularioJtpPath'
> = {
  solicitud: 'solicitudPath',
  dniArchivo: 'dniPath',
  cv: 'cvPath',
  antecedentes: 'antecedentesPath',
  formularioJtp: 'formularioJtpPath',
}

export async function GET(
  req: Request,
  context: { params: Promise<{ postulanteId: string; campo: string }> }
) {
  const { postulanteId, campo } = await context.params
  const params = new URL(req.url).searchParams
  const exp = params.get('exp') ?? ''
  const token = params.get('t') ?? ''

  if (!verificarTokenDocumento({ postulanteId, campo, exp, token })) {
    return new NextResponse('Enlace no válido', { status: 401 })
  }

  if (!CAMPOS_DOCUMENTO_AUXILIAR.includes(campo as CampoDocumentoAuxiliar)) {
    return new NextResponse('Documento no encontrado', { status: 404 })
  }

  const postulante = await prisma.postulante.findUnique({ where: { id: postulanteId } })
  if (!postulante) return new NextResponse('No encontrado', { status: 404 })

  const campoValido = campo as CampoDocumentoAuxiliar
  const relativa = postulante[CAMPO_A_PATH[campoValido]]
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
      'X-Documento': NOMBRES_DOCUMENTO[campoValido],
      'Cache-Control': 'private, no-store',
    },
  })
}
