import { createHmac, timingSafeEqual } from 'node:crypto'
import {
  CAMPOS_DOCUMENTO_AUXILIAR,
  type CampoDocumentoAuxiliar,
} from './documentos'

const VERSION = 'v1'

function secret(): string {
  const valor = process.env.AUTH_SECRET
  if (!valor) throw new Error('AUTH_SECRET no está configurada; no se pueden firmar enlaces públicos')
  return valor
}

function esCampoDocumento(campo: string): campo is CampoDocumentoAuxiliar {
  return CAMPOS_DOCUMENTO_AUXILIAR.includes(campo as CampoDocumentoAuxiliar)
}

function payload(input: {
  concursoId: string
  postulanteId: string
  campo: string
  documentosPublicosVersion: number
}): string {
  return `${VERSION}:${input.concursoId}:${input.postulanteId}:${input.campo}:${input.documentosPublicosVersion}`
}

export function crearTokenDocumentoPublico(input: {
  concursoId: string
  postulanteId: string
  campo: CampoDocumentoAuxiliar
  documentosPublicosVersion: number
}): string {
  if (
    !input.concursoId ||
    !input.postulanteId ||
    !esCampoDocumento(input.campo) ||
    !Number.isSafeInteger(input.documentosPublicosVersion) ||
    input.documentosPublicosVersion < 0
  ) {
    throw new Error('Datos de enlace público no válidos')
  }
  return createHmac('sha256', secret()).update(payload(input)).digest('hex')
}

export function verificarTokenDocumentoPublico(input: {
  concursoId: string
  postulanteId: string
  campo: string
  documentosPublicosVersion: number
  token: string
}): boolean {
  if (
    !input.concursoId ||
    !input.postulanteId ||
    !esCampoDocumento(input.campo) ||
    !Number.isSafeInteger(input.documentosPublicosVersion) ||
    input.documentosPublicosVersion < 0 ||
    !/^[0-9a-f]{64}$/.test(input.token)
  ) return false

  try {
    const esperado = Buffer.from(createHmac('sha256', secret()).update(payload(input)).digest('hex'), 'hex')
    const recibido = Buffer.from(input.token, 'hex')
    return esperado.length === recibido.length && timingSafeEqual(esperado, recibido)
  } catch {
    return false
  }
}

export function urlDocumentoPublico(
  baseUrl: string,
  concursoId: string,
  postulanteId: string,
  campo: CampoDocumentoAuxiliar,
  documentosPublicosVersion: number
): string {
  const token = crearTokenDocumentoPublico({ concursoId, postulanteId, campo, documentosPublicosVersion })
  const url = new URL(
    `/api/publico/documentos/${encodeURIComponent(concursoId)}/${encodeURIComponent(postulanteId)}/${encodeURIComponent(campo)}`,
    `${baseUrl.replace(/\/$/, '')}/`
  )
  url.searchParams.set('v', String(documentosPublicosVersion))
  url.searchParams.set('t', token)
  return url.toString()
}
