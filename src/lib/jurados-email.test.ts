import { beforeEach, describe, expect, it, vi } from 'vitest'

const sendMail = vi.fn().mockResolvedValue(undefined)

vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn(() => ({ sendMail })),
  },
}))

import { construirCorreoJurados, enviarCorreoJurados, type JuradoMailInput } from './jurados-email'

const postulante = {
  id: 'postulante-1',
  codigoInscripcion: 'INS-001',
  apellidos: 'Pérez',
  nombres: 'Ana',
  dni: '30111222',
  email: 'ana@example.test',
  fechaInscripcion: '21/12/2026',
  solicitudPath: 'solicitud.pdf',
  dniPath: 'dni.pdf',
  cvPath: 'cv.pdf',
  antecedentesPath: 'antecedentes.pdf',
  formularioJtpPath: 'formulario.pdf',
  cargo: 'JTP',
}

const input: JuradoMailInput = {
  concurso: {
    numeroExpediente: 'EXP-42/2026',
    cargo: 'JTP',
    dedicacion: 'Semiexclusiva',
  },
  jurados: [
    { nombre: 'Ada', apellido: 'Lovelace', email: 'ada@example.test' },
    { nombre: 'Grace', apellido: 'Hopper', email: 'grace@example.test' },
    { nombre: 'Katherine', apellido: 'Johnson', email: 'katherine@example.test' },
  ],
  postulantes: [postulante],
  baseUrl: 'https://concursos.example.test',
  concursoId: 'concurso-1',
  nonce: 'nonce-1',
}

describe('correo a jurados', () => {
  beforeEach(() => {
    vi.stubEnv('SMTP_USER', 'smtp-user@example.test')
    vi.stubEnv('SMTP_PASSWORD', 'smtp-secret')
    vi.stubEnv('SMTP_FROM', 'concursos@example.test')
    vi.stubEnv('AUTH_SECRET', 'auth-secret')
    sendMail.mockClear()
  })

  it('construye destinatarios, asunto, datos de concurso, postulantes y enlaces firmados', () => {
    const correo = construirCorreoJurados(input)

    expect(correo.to).toEqual(input.jurados.map((jurado) => jurado.email))
    expect(correo.subject).toContain('EXP-42/2026')
    expect(correo.subject).toContain('JTP')
    expect(correo.text).toContain('Semiexclusiva')
    expect(correo.text).toContain('Pérez, Ana')
    expect(correo.text).toContain('DNI: 30111222')
    expect(correo.text).toContain('Email: ana@example.test')
    expect(correo.text).toContain('Código: INS-001')
    expect(correo.text).toContain('Fecha de inscripción: 21/12/2026')
    expect(correo.text).toContain('/postulante-1/solicitud')
    expect(correo.text).toContain('/postulante-1/dniArchivo')
    expect(correo.text).toContain('/postulante-1/cv')
    expect(correo.text).toContain('/postulante-1/antecedentes')
    expect(correo.text).toContain('/postulante-1/formularioJtp')
  })

  it('incluye todos los postulantes y solo los documentos disponibles, incluyendo formulario JTP', () => {
    const correo = construirCorreoJurados({
      ...input,
      postulantes: [
        postulante,
        {
          ...postulante,
          id: 'postulante-2',
          codigoInscripcion: 'INS-002',
          apellidos: 'García',
          nombres: 'Luis',
          dniPath: null,
          cvPath: null,
          antecedentesPath: null,
          formularioJtpPath: null,
        },
      ],
    })

    expect(correo.text).toContain('García, Luis')
    expect(correo.text).toContain('INS-002')
    expect(correo.text).toContain('/postulante-2/solicitud')
    expect(correo.text).not.toContain('/postulante-2/dniArchivo')
    expect(correo.text).not.toContain('/postulante-2/cv')
    expect(correo.text).not.toContain('/postulante-2/antecedentes')
    expect(correo.text).not.toContain('/postulante-2/formularioJtp')
  })

  it('genera enlaces nuevos en cada construcción', () => {
    const now = vi.spyOn(Date, 'now')
      .mockReturnValueOnce(Date.parse('2026-12-21T00:00:00Z'))
      .mockReturnValueOnce(Date.parse('2026-12-21T00:00:01Z'))

    const primero = construirCorreoJurados(input).text
    const segundo = construirCorreoJurados(input).text

    expect(segundo).not.toBe(primero)
    now.mockRestore()
  })

  it('envía usando el transporte SMTP existente sin registrar secretos ni payload completo', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})

    await enviarCorreoJurados(input)

    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({
      from: 'concursos@example.test',
      to: input.jurados.map((jurado) => jurado.email),
      subject: expect.stringContaining('EXP-42/2026'),
      text: expect.stringContaining('ana@example.test'),
    }))
    const output = [...error.mock.calls, ...log.mock.calls].flat().join(' ')
    expect(output).not.toContain('smtp-secret')
    expect(output).not.toContain('auth-secret')
    expect(output).not.toContain('https://concursos.example.test/api/jurados/documentos')
    error.mockRestore()
    log.mockRestore()
  })

  it('no intenta enviar cuando SMTP no está configurado', async () => {
    vi.stubEnv('SMTP_USER', '')
    vi.stubEnv('SMTP_PASSWORD', '')
    vi.stubEnv('SMTP_FROM', '')

    await enviarCorreoJurados(input)

    expect(sendMail).not.toHaveBeenCalled()
  })
})
