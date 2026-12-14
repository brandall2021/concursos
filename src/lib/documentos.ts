export const LIMITE_SOLICITUD = 20 * 1024 * 1024 // 20 MB
export const LIMITE_DNI = 20 * 1024 * 1024 // 20 MB
export const LIMITE_CV = 200 * 1024 * 1024 // 200 MB
export const LIMITE_ANTECEDENTES = 200 * 1024 * 1024 // 200 MB
export const LIMITE_FORMULARIO_JTP = 20 * 1024 * 1024 // 20 MB
export const LIMITE_RESULTADO = 50 * 1024 * 1024 // 50 MB
export const LIMITE_RESOLUCION = 50 * 1024 * 1024 // 50 MB

export type CampoDocumento = 'solicitud' | 'dniArchivo' | 'cv' | 'antecedentes'
export type CampoDocumentoAuxiliar = CampoDocumento | 'formularioJtp'

export const CAMPOS_DOCUMENTO: CampoDocumento[] = ['solicitud', 'dniArchivo', 'cv', 'antecedentes']
export const CAMPOS_DOCUMENTO_AUXILIAR: CampoDocumentoAuxiliar[] = [...CAMPOS_DOCUMENTO, 'formularioJtp']

export const LIMITES: Record<CampoDocumentoAuxiliar, number> = {
  solicitud: LIMITE_SOLICITUD,
  dniArchivo: LIMITE_DNI,
  cv: LIMITE_CV,
  antecedentes: LIMITE_ANTECEDENTES,
  formularioJtp: LIMITE_FORMULARIO_JTP,
}

export const NOMBRES_DOCUMENTO: Record<CampoDocumentoAuxiliar, string> = {
  solicitud: 'Nota de Inscripción',
  dniArchivo: 'Documento Nacional de Identidad',
  cv: 'Currículum Vitae',
  antecedentes: 'Documentación respaldatoria de antecedentes',
  formularioJtp: 'Formulario de Inscripción JTP',
}

export function formatearBytes(bytes: number): string {
  const mb = bytes / (1024 * 1024)
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`
}

export function esPdfValido(file: Pick<File, 'type' | 'name'>): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
}

const FIRMA_PDF = '%PDF-'

// type y name los eligió quien sube; la firma la puso quien generó el archivo.
export async function tieneFirmaPdf(file: Blob): Promise<boolean> {
  const cabecera = new Uint8Array(await file.slice(0, FIRMA_PDF.length).arrayBuffer())
  if (cabecera.length < FIRMA_PDF.length) return false
  return [...FIRMA_PDF].every((char, i) => cabecera[i] === char.charCodeAt(0))
}

export async function validarPdf(
  value: FormDataEntryValue | null,
  campo: CampoDocumentoAuxiliar
): Promise<{ ok: true; file: File } | { ok: false; error: string }> {
  const nombre = NOMBRES_DOCUMENTO[campo]
  const max = LIMITES[campo]

  if (!value || typeof value === 'string' || value.size === 0) {
    return { ok: false, error: `Adjuntá ${nombre} en formato PDF.` }
  }

  const file = value as File
  if (!esPdfValido(file)) {
    return { ok: false, error: `${nombre} debe ser un archivo PDF.` }
  }

  if (file.size > max) {
    return { ok: false, error: `${nombre} supera el máximo de ${formatearBytes(max)}.` }
  }

  if (!(await tieneFirmaPdf(file))) {
    return { ok: false, error: `${nombre} no es un PDF válido.` }
  }

  return { ok: true, file }
}
