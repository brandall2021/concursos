import { fechaHoraArg } from './fecha'
import { enviarCorreoTexto, smtpConfigurado } from './email'
import { urlDocumentoJurado } from './enlaces-jurados'

export type PostulanteMailData = {
  id: string
  codigoInscripcion: string
  apellidos: string
  nombres: string
  dni: string
  email: string
  fechaInscripcion: Date | string
  solicitudPath?: string | null
  dniPath?: string | null
  cvPath?: string | null
  antecedentesPath?: string | null
  formularioJtpPath?: string | null
  cargo?: string
}

export type JuradoMailInput = {
  concurso: {
    numeroExpediente: string
    cargo: string
    dedicacion: string
  }
  jurados: { nombre: string; apellido: string; email: string }[]
  postulantes: PostulanteMailData[]
  baseUrl: string
  concursoId: string
  nonce: string
}

const DOCUMENTOS: {
  campo: 'solicitud' | 'dniArchivo' | 'cv' | 'antecedentes' | 'formularioJtp'
  propiedad: keyof PostulanteMailData
  etiqueta: string
}[] = [
  { campo: 'solicitud', propiedad: 'solicitudPath', etiqueta: 'Solicitud' },
  { campo: 'dniArchivo', propiedad: 'dniPath', etiqueta: 'DNI' },
  { campo: 'cv', propiedad: 'cvPath', etiqueta: 'CV' },
  { campo: 'antecedentes', propiedad: 'antecedentesPath', etiqueta: 'Antecedentes' },
  { campo: 'formularioJtp', propiedad: 'formularioJtpPath', etiqueta: 'Formulario JTP' },
]

function fechaParaCorreo(fecha: Date | string): string {
  return fecha instanceof Date ? fechaHoraArg(fecha) : fecha
}

function enlaceDocumentos(postulante: PostulanteMailData, input: Pick<JuradoMailInput, 'baseUrl' | 'concursoId' | 'nonce'>): string[] {
  return DOCUMENTOS
    .filter(({ propiedad }) => Boolean(postulante[propiedad]))
    .map(({ campo, propiedad, etiqueta }) =>
      `- ${etiqueta}: ${urlDocumentoJurado(input.baseUrl, input.concursoId, postulante.id, campo, input.nonce)}`)
}

export function construirCorreoJurados(input: JuradoMailInput): {
  to: string[]
  subject: string
  text: string
} {
  const postulantes = input.postulantes.map((postulante) => [
    `Postulante: ${postulante.apellidos}, ${postulante.nombres}`,
    `DNI: ${postulante.dni}`,
    `Email: ${postulante.email}`,
    `Código: ${postulante.codigoInscripcion}`,
    `Fecha de inscripción: ${fechaParaCorreo(postulante.fechaInscripcion)}`,
    'Documentos:',
     ...enlaceDocumentos(postulante, input),
  ].join('\n')).join('\n\n')

  return {
    to: input.jurados.map((jurado) => jurado.email),
    subject: `Evaluación de postulantes — Expte. ${input.concurso.numeroExpediente} — ${input.concurso.cargo}`,
    text: [
      'Estimados jurados:',
      '',
      `Expediente: ${input.concurso.numeroExpediente}`,
      `Cargo: ${input.concurso.cargo}`,
      `Dedicación: ${input.concurso.dedicacion}`,
      '',
      postulantes,
    ].join('\n'),
  }
}

export async function enviarCorreoJurados(input: JuradoMailInput): Promise<void> {
  if (!smtpConfigurado()) return
  await enviarCorreoTexto(construirCorreoJurados(input))
}
