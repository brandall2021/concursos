import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  mockRequireAdmin,
  mockFindUnique,
  mockEnviar,
  mockRegistrar,
  mockRevalidate,
} = vi.hoisted(() => ({
  mockRequireAdmin: vi.fn(),
  mockFindUnique: vi.fn(),
  mockEnviar: vi.fn(),
  mockRegistrar: vi.fn(),
  mockRevalidate: vi.fn(),
}))

vi.mock('@/lib/guards', () => ({ requireAdmin: mockRequireAdmin }))
vi.mock('@/lib/prisma', () => ({
  prisma: { concurso: { findUnique: mockFindUnique } },
}))
vi.mock('@/lib/jurados-email', () => ({ enviarCorreoJurados: mockEnviar }))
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
  jurados: [
    { nombre: 'Ada', apellido: 'Lovelace', email: 'ada@example.test' },
    { nombre: 'Grace', apellido: 'Hopper', email: 'grace@example.test' },
    { nombre: 'Katherine', apellido: 'Johnson', email: 'katherine@example.test' },
  ],
  postulantes: [{
    id: 'postulante-1', codigoInscripcion: 'INS-1', apellidos: 'Pérez', nombres: 'Ana',
    dni: '123', email: 'ana@example.test', fechaInscripcion: new Date('2026-01-01T01:00:00Z'),
    solicitudPath: 'solicitud.pdf', dniPath: 'dni.pdf', cvPath: 'cv.pdf',
    antecedentesPath: 'antecedentes.pdf', formularioJtpPath: null,
  }],
}

beforeEach(() => {
  vi.clearAllMocks()
  mockRequireAdmin.mockResolvedValue({ user: { id: 'admin-1', email: 'admin@example.test', role: 'ADMIN' } })
  mockFindUnique.mockResolvedValue(concurso)
  mockEnviar.mockResolvedValue(undefined)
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
    ['concurso abierto', { ...concurso, fechaCierre: new Date('2999-01-01T00:00:00Z') }, 'cerrado'],
    ['sin postulantes', { ...concurso, postulantes: [] }, 'postulantes'],
    ['sin tres jurados', { ...concurso, jurados: concurso.jurados.slice(0, 2) }, 'tres jurados'],
  ])('rechaza %s', async (_nombre, valor, error) => {
    mockFindUnique.mockResolvedValueOnce(valor)
    const resultado = await enviarPostulacionesAJurados('concurso-1')
    expect(resultado).toEqual({ error: expect.stringContaining(error) })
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
    await enviarPostulacionesAJurados('concurso-1')
    await enviarPostulacionesAJurados('concurso-1')
    expect(mockEnviar).toHaveBeenCalledTimes(2)
    expect(mockFindUnique).toHaveBeenCalledTimes(2)
  })

  it('devuelve error SMTP sin modificar postulantes ni auditar', async () => {
    mockEnviar.mockRejectedValueOnce(new Error('SMTP down'))
    const resultado = await enviarPostulacionesAJurados('concurso-1')
    expect(resultado).toEqual({ error: expect.stringContaining('enviar') })
    expect(mockRegistrar).not.toHaveBeenCalled()
  })
})
