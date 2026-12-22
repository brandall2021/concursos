import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  mockRequireAdmin,
  mockFindUnique,
  mockEnviar,
  mockRegistrar,
  mockRevalidate,
  mockConstructedEmails,
} = vi.hoisted(() => ({
  mockRequireAdmin: vi.fn(),
  mockFindUnique: vi.fn(),
  mockEnviar: vi.fn(),
  mockRegistrar: vi.fn(),
  mockRevalidate: vi.fn(),
  mockConstructedEmails: [] as string[],
}))

vi.mock('@/lib/guards', () => ({ requireAdmin: mockRequireAdmin }))
vi.mock('@/lib/prisma', () => ({
  prisma: { concurso: { findUnique: mockFindUnique } },
}))
vi.mock('@/lib/jurados-email', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/jurados-email')>()
  return { ...actual, enviarCorreoJurados: mockEnviar }
})
vi.mock('@/lib/email', () => ({ smtpConfigurado: vi.fn(() => true) }))
vi.mock('@/lib/auditoria', () => ({
  actorDeSesion: vi.fn(() => ({ id: 'admin-1', email: 'admin@example.test' })),
  registrarAuditoria: mockRegistrar,
}))
vi.mock('next/cache', () => ({ revalidatePath: mockRevalidate }))

import { enviarPostulacionesAJurados } from './jurados'

const concurso = {
  id: 'concurso-1',
  numeroExpediente: 'EXP-1',
  cargo: 'JTP',
  dedicacion: 'Simple',
  fechaApertura: new Date('2026-01-01T00:00:00Z'),
  fechaCierre: new Date('2026-01-02T00:00:00Z'),
  cerradoEn: new Date('2026-01-03T00:00:00Z'),
  jurados: [
    { nombre: 'Ada', apellido: 'Lovelace', email: 'ada@example.test' },
    { nombre: 'Grace', apellido: 'Hopper', email: 'grace@example.test' },
    { nombre: 'Katherine', apellido: 'Johnson', email: 'katherine@example.test' },
  ],
  postulantes: [{
    id: 'postulante-1', codigoInscripcion: 'INS-1', apellidos: 'Pérez', nombres: 'Ana',
    dni: '123', email: 'ana@example.test', fechaInscripcion: new Date('2026-01-01T01:00:00Z'),
    solicitudPath: 'solicitud.pdf', dniPath: 'dni.pdf', cvPath: 'cv.pdf',
    antecedentesPath: 'antecedentes.pdf', formularioJtpPath: 'formulario-jtp.pdf',
  }],
}

beforeEach(() => {
  vi.clearAllMocks()
  mockRequireAdmin.mockResolvedValue({ user: { id: 'admin-1', email: 'admin@example.test', role: 'ADMIN' } })
  mockFindUnique.mockResolvedValue(concurso)
  vi.stubEnv('AUTH_URL', 'https://concursos.example.test')
  vi.stubEnv('AUTH_SECRET', 'test-secret')
  mockConstructedEmails.length = 0
  mockEnviar.mockImplementation(async (input) => {
    const { construirCorreoJurados } = await import('@/lib/jurados-email')
    mockConstructedEmails.push(construirCorreoJurados(input).text)
  })
  mockRegistrar.mockResolvedValue(undefined)
})

describe('enviarPostulacionesAJurados', () => {
  it('rechaza a un USER antes de consultar o enviar', async () => {
    mockRequireAdmin.mockRejectedValueOnce(new Error('NEXT_REDIRECT'))
    await expect(enviarPostulacionesAJurados('concurso-1')).rejects.toThrow('NEXT_REDIRECT')
    expect(mockFindUnique).not.toHaveBeenCalled()
    expect(mockEnviar).not.toHaveBeenCalled()
  })

  it.each([
    ['sin concurso', null, 'no existe'],
    ['concurso abierto', { ...concurso, cerradoEn: null, fechaCierre: new Date('2999-01-01T00:00:00Z') }, 'cerrado'],
    ['sin postulantes', { ...concurso, postulantes: [] }, 'postulantes'],
    ['sin tres jurados', { ...concurso, jurados: concurso.jurados.slice(0, 2) }, 'tres jurados'],
  ])('rechaza %s', async (_nombre, valor, error) => {
    mockFindUnique.mockResolvedValueOnce(valor)
    const resultado = await enviarPostulacionesAJurados('concurso-1')
    expect(resultado).toEqual({ error: expect.stringContaining(error) })
    expect(mockEnviar).not.toHaveBeenCalled()
  })

  it('rechaza un concurso vencido que no fue cerrado explícitamente', async () => {
    mockFindUnique.mockResolvedValueOnce({ ...concurso, cerradoEn: null })

    const resultado = await enviarPostulacionesAJurados('concurso-1')

    expect(resultado).toEqual({ error: expect.stringContaining('cerrado') })
    expect(mockEnviar).not.toHaveBeenCalled()
  })

  it('rechaza sin documentos requeridos antes de enviar', async () => {
    mockFindUnique.mockResolvedValueOnce({
      ...concurso,
      postulantes: [{ ...concurso.postulantes[0], formularioJtpPath: null }],
    })
    const resultado = await enviarPostulacionesAJurados('concurso-1')
    expect(resultado).toEqual({ error: expect.stringContaining('formularioJtp') })
    expect(mockEnviar).not.toHaveBeenCalled()
  })

  it('rechaza un envío sin URL pública configurada', async () => {
    vi.stubEnv('AUTH_URL', '')
    const resultado = await enviarPostulacionesAJurados('concurso-1')
    expect(resultado).toEqual({ error: expect.stringContaining('AUTH_URL') })
    expect(mockEnviar).not.toHaveBeenCalled()
  })

  it('envía a los tres jurados, devuelve la cantidad y registra metadata segura', async () => {
    const resultado = await enviarPostulacionesAJurados('concurso-1')
    expect(resultado).toEqual({ success: true, cantidadPostulantes: 1 })
    expect(mockEnviar).toHaveBeenCalledWith(expect.objectContaining({
      concurso: expect.objectContaining({ numeroExpediente: 'EXP-1' }),
      jurados: concurso.jurados,
      postulantes: concurso.postulantes,
    }))
    expect(mockRegistrar).toHaveBeenCalledWith(expect.objectContaining({
      accion: 'ENVIAR_JURADOS',
      entidadId: 'concurso-1',
      detalles: {
        concursoId: 'concurso-1',
        cantidadPostulantes: 1,
        destinatarios: concurso.jurados.map((j) => j.email),
        enlacesExpiranEn: expect.any(String),
      },
    }))
    const audit = JSON.stringify(mockRegistrar.mock.calls[0][0])
    expect(audit).not.toContain('auth-secret')
    expect(audit).not.toContain('ana@example.test')
    expect(audit).not.toContain('solicitud.pdf')
  })

  it('construye el envío completo nuevamente en cada invocación', async () => {
    let now = Date.parse('2026-12-21T00:00:00Z')
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => ++now)
    await enviarPostulacionesAJurados('concurso-1')
    await enviarPostulacionesAJurados('concurso-1')
    clock.mockRestore()
    expect(mockEnviar).toHaveBeenCalledTimes(2)
    expect(mockFindUnique).toHaveBeenCalledTimes(2)
    expect(mockConstructedEmails).toHaveLength(2)
    expect(mockConstructedEmails[0]).not.toBe(mockConstructedEmails[1])
    expect(mockConstructedEmails[0]).toMatch(/\/api\/jurados\/documentos\/concurso-1\/postulante-1\/solicitud\?exp=\d+&n=.+&t=[0-9a-f]{64}/)
    expect(mockConstructedEmails[0]).not.toContain('test-secret')
    expect(JSON.stringify(mockRegistrar.mock.calls)).not.toContain('t=')
  })

  it('devuelve error SMTP sin modificar postulantes ni auditar', async () => {
    mockEnviar.mockRejectedValueOnce(new Error('SMTP down'))
    const resultado = await enviarPostulacionesAJurados('concurso-1')
    expect(resultado).toEqual({ error: expect.stringContaining('enviar') })
    expect(mockRegistrar).not.toHaveBeenCalled()
  })
})
