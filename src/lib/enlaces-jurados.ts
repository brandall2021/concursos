import { createHmac, timingSafeEqual } from 'node:crypto'
import {
  CAMPOS_DOCUMENTO_AUXILIAR,
  type CampoDocumentoAuxiliar,
} from './documentos'

export const VIGENCIA_JURADOS_MS = 20 * 24 * 60 * 60 * 1000

const VERSION = 'v1'

function secret(): string {
  const valor = process.env.AUTH_SECRET
  if (!valor) throw new Error('AUTH_SECRET no está configurada; no se pueden firmar enlaces de jurados')
  return valor
}

function esCampoDocumento(campo: string): campo is CampoDocumentoAuxiliar {
  return CAMPOS_DOCUMENTO_AUXILIAR.includes(campo as CampoDocumentoAuxiliar)
}

function payload(input: { postulanteId: string; campo: string; exp: number }): string {
  return `${VERSION}:${input.postulanteId}:${input.campo}:${input.exp}`
}

export function crearTokenDocumento(input: {
  postulanteId: string
  campo: CampoDocumentoAuxiliar
  exp: number
}): string {
  if (!esCampoDocumento(input.campo) || !Number.isSafeInteger(input.exp)) {
    throw new Error('Datos de enlace de documento no válidos')
  }
  return createHmac('sha256', secret()).update(payload(input)).digest('hex')
}

export function verificarTokenDocumento(input: {
  postulanteId: string
  campo: string
  exp: string
  token: string
  ahora?: number
}): boolean {
  if (!esCampoDocumento(input.campo) || !/^\d+$/.test(input.exp)) return false

  const exp = Number(input.exp)
  if (!Number.isSafeInteger(exp) || (input.ahora ?? Date.now()) >= exp) return false
  if (!/^[0-9a-f]{64}$/.test(input.token)) return false

  let esperado: Buffer
  try {
    esperado = Buffer.from(
      createHmac('sha256', secret()).update(payload({
        postulanteId: input.postulanteId,
        campo: input.campo,
        exp,
      })).digest('hex'),
      'hex'
    )
  } catch {
    return false
  }

  const recibido = Buffer.from(input.token, 'hex')
  return esperado.length === recibido.length && timingSafeEqual(esperado, recibido)
}

export function urlDocumentoJurado(
  baseUrl: string,
  postulanteId: string,
  campo: CampoDocumentoAuxiliar,
  ahora = Date.now()
): string {
  const exp = ahora + VIGENCIA_JURADOS_MS
  const token = crearTokenDocumento({ postulanteId, campo, exp })
  const url = new URL(
    `/api/jurados/documentos/${encodeURIComponent(postulanteId)}/${encodeURIComponent(campo)}`,
    `${baseUrl.replace(/\/$/, '')}/`
  )
  url.searchParams.set('exp', String(exp))
  url.searchParams.set('t', token)
  return url.toString()
}
