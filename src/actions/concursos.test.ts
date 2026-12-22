import { describe, it, expect, vi, beforeEach } from 'vitest'

const {
  mockCreate,
  mockUpdate,
  mockFindUnique,
  mockDelete,
  mockTransaction,
  mockJuradoDeleteMany,
  mockJuradoCreateMany,
  mockGuardarPdf,
  mockBorrarPdf,
  mockRequireAdmin,
} = vi.hoisted(() => ({
  mockCreate: vi.fn(),
  mockUpdate: vi.fn(),
  mockFindUnique: vi.fn(),
  mockDelete: vi.fn(),
  mockTransaction: vi.fn(),
  mockJuradoDeleteMany: vi.fn(),
  mockJuradoCreateMany: vi.fn(),
  mockGuardarPdf: vi.fn(),
  mockBorrarPdf: vi.fn(),
  mockRequireAdmin: vi.fn(),
}))

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))

vi.mock('@/lib/guards', () => ({
  requireAdmin: mockRequireAdmin,
  requireUser: vi.fn().mockResolvedValue(null),
}))

vi.mock('@/lib/prisma', () => ({
  prisma: {
    concurso: {
      create: mockCreate,
      update: mockUpdate,
      findUnique: mockFindUnique,
      delete: mockDelete,
    },
    jurado: {
      deleteMany: mockJuradoDeleteMany,
      createMany: mockJuradoCreateMany,
    },
    $transaction: mockTransaction,
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  },
}))

vi.mock('@/lib/uploads', async () => {
  const actual = await vi.importActual<typeof import('@/lib/uploads')>('@/lib/uploads')
  return {
    ...actual,
    guardarPdf: mockGuardarPdf,
    borrarPdf: mockBorrarPdf,
  }
})

 import { cerrarConcurso, createConcurso, deleteConcurso, habilitarDocumentosPublicos, inhabilitarDocumentosPublicos, updateConcurso } from './concursos'

const pdf = (nombre = 'resolucion.pdf') =>
  ({
    name: nombre,
    type: 'application/pdf',
    size: 100,
    slice: () => ({ arrayBuffer: async () => new TextEncoder().encode('%PDF-1.4').buffer }),
  }) as unknown as File

// Formulario completo sin la resolucion: los unicos campos obligatorios del llamado.
function makeFormData(overrides: Record<string, unknown> = {}) {
  const base: Record<string, unknown> = {
    numeroExpediente: '12345/2026',
    cargo: 'Titular',
    dedicacion: 'Semiexclusiva',
    fechaApertura: '2026-11-01T09:00',
    fechaCierre: '2026-11-20T09:00',
    jurado1Nombre: 'Ana',
    jurado1Apellido: 'Pérez',
    jurado1Email: 'ANA@example.com',
    jurado2Nombre: 'Luis',
    jurado2Apellido: 'Sosa',
    jurado2Email: 'luis@example.com',
    jurado3Nombre: 'Marta',
    jurado3Apellido: 'Díaz',
    jurado3Email: 'marta@example.com',
    ...overrides,
  }
  return {
    get: (key: string) => base[key] ?? null,
  } as unknown as FormData
}

beforeEach(() => {
  vi.clearAllMocks()
  mockCreate.mockImplementation(async ({ data }: any) => ({ id: 'con-1', ...data }))
  mockUpdate.mockResolvedValue({ id: 'con-1' })
  mockFindUnique.mockResolvedValue({ id: 'con-1', resolucionPath: 'resoluciones/con-1-1.pdf' })
  mockGuardarPdf.mockResolvedValue(undefined)
  mockBorrarPdf.mockResolvedValue(undefined)
  mockRequireAdmin.mockResolvedValue(null)
  mockDelete.mockResolvedValue({})
  mockJuradoDeleteMany.mockResolvedValue({})
  mockJuradoCreateMany.mockResolvedValue({ count: 3 })
  mockTransaction.mockImplementation(async (callback: any) =>
    callback({
      concurso: { create: mockCreate, update: mockUpdate },
      jurado: { deleteMany: mockJuradoDeleteMany, createMany: mockJuradoCreateMany },
    })
  )
})

describe('cierre y visibilidad de documentos', () => {
  it('cierra un concurso vencido y registra la auditoría', async () => {
    mockFindUnique.mockResolvedValueOnce({
      id: 'con-1',
      fechaCierre: new Date(Date.now() - 60_000),
      cerradoEn: null,
    })

    await cerrarConcurso('con-1')

    expect(mockUpdate).toHaveBeenCalledWith({
      where: { id: 'con-1' },
      data: { cerradoEn: expect.any(Date) },
    })
    expect((await import('@/lib/prisma')).prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ accion: 'CERRAR', entidadId: 'con-1' }),
      }),
    )
  })

  it('rechaza cerrar un concurso todavía abierto', async () => {
    mockFindUnique.mockResolvedValueOnce({
      id: 'con-1',
      fechaCierre: new Date(Date.now() + 60_000),
      cerradoEn: null,
    })

    await expect(cerrarConcurso('con-1')).resolves.toEqual({ error: expect.stringContaining('fecha de cierre') })
    expect(mockUpdate).not.toHaveBeenCalled()
  })

  it('rechaza cerrar un concurso ya cerrado o inexistente', async () => {
    mockFindUnique.mockResolvedValueOnce({ id: 'con-1', fechaCierre: new Date(0), cerradoEn: new Date() })
    await expect(cerrarConcurso('con-1')).resolves.toEqual({ error: expect.stringContaining('ya está cerrado') })

    mockFindUnique.mockResolvedValueOnce(null)
    await expect(cerrarConcurso('missing')).resolves.toEqual({ error: expect.stringContaining('no existe') })
  })

  it('requires an administrator for closure', async () => {
    mockRequireAdmin.mockRejectedValueOnce(new Error('not admin'))
    await expect(cerrarConcurso('con-1')).rejects.toThrow('not admin')
    expect(mockFindUnique).not.toHaveBeenCalled()
  })

  it('toggles public documents only for closed contests and increments the version', async () => {
    mockFindUnique
      .mockResolvedValueOnce({ id: 'con-1', cerradoEn: new Date(), documentosPublicos: false, documentosPublicosVersion: 3 })
      .mockResolvedValueOnce({ id: 'con-1', cerradoEn: new Date(), documentosPublicos: true, documentosPublicosVersion: 4 })

    await habilitarDocumentosPublicos('con-1')
    await inhabilitarDocumentosPublicos('con-1')

    expect(mockUpdate).toHaveBeenNthCalledWith(1, {
      where: { id: 'con-1' },
      data: { documentosPublicos: true, documentosPublicosVersion: { increment: 1 } },
    })
    expect(mockUpdate).toHaveBeenNthCalledWith(2, {
      where: { id: 'con-1' },
      data: { documentosPublicos: false, documentosPublicosVersion: { increment: 1 } },
    })
  })
})

describe('createConcurso', () => {
  it('crea el llamado sin disciplina, area, catedra ni asignatura', async () => {
    await createConcurso(makeFormData())
    expect(mockCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        numeroExpediente: '12345/2026',
        disciplina: null,
        area: null,
        catedra: null,
        asignatura: null,
        jurados: {
          create: [
            { nombre: 'Ana', apellido: 'Pérez', email: 'ana@example.com' },
            { nombre: 'Luis', apellido: 'Sosa', email: 'luis@example.com' },
            { nombre: 'Marta', apellido: 'Díaz', email: 'marta@example.com' },
          ],
        },
      }),
      select: { id: true, numeroExpediente: true },
    })
  })

  it('guarda la resolucion y registra su ruta en la fila', async () => {
    await createConcurso(makeFormData({ resolucion: pdf('Resolucion 0432-2026.pdf') }))
    expect(mockGuardarPdf).toHaveBeenCalledTimes(1)
    expect(mockUpdate).toHaveBeenCalledWith({
      where: { id: 'con-1' },
      data: {
        resolucionPath: expect.stringContaining('con-1'),
        resolucionNombre: 'Resolucion 0432-2026.pdf',
      },
    })
  })

  it('no deja el llamado creado si el PDF no se pudo escribir', async () => {
    mockGuardarPdf.mockRejectedValueOnce(new Error('disco lleno'))
    const resultado = await createConcurso(makeFormData({ resolucion: pdf() }))
    expect(resultado).toEqual({ error: expect.stringContaining('No se pudo guardar el PDF') })
    expect(mockDelete).toHaveBeenCalledWith({ where: { id: 'con-1' } })
    expect(mockUpdate).not.toHaveBeenCalled()
  })

  it('rechaza una resolucion que no es PDF antes de crear nada', async () => {
    const resultado = await createConcurso(
      makeFormData({ resolucion: { name: 'nota.txt', type: 'text/plain', size: 10, slice: () => ({ arrayBuffer: async () => new Uint8Array(10).buffer }) } })
    )
    expect(resultado).toEqual({ error: expect.stringContaining('PDF') })
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it('sigue exigiendo expediente, cargo y dedicacion', async () => {
    expect(await createConcurso(makeFormData({ numeroExpediente: '' }))).toEqual({
      error: expect.stringContaining('obligatorios'),
    })
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it('rechaza una cantidad distinta de tres jurados antes de crear', async () => {
    const resultado = await createConcurso(makeFormData({ jurado3Email: '' }))
    expect(resultado).toEqual({ error: expect.stringContaining('email') })
    expect(mockCreate).not.toHaveBeenCalled()
    expect(mockTransaction).not.toHaveBeenCalled()
  })
})

describe('updateConcurso', () => {
  it('rechaza modificar un concurso cerrado antes de iniciar la transacción', async () => {
    mockFindUnique.mockResolvedValueOnce({ id: 'con-1', cerradoEn: new Date(), resolucionPath: null })

    await expect(updateConcurso('con-1', makeFormData())).resolves.toEqual({
      error: expect.stringContaining('cerrado'),
    })
    expect(mockTransaction).not.toHaveBeenCalled()
  })

  it('reemplaza el PDF y borra la version anterior', async () => {
    await updateConcurso('con-1', makeFormData({ resolucion: pdf('nueva.pdf') }))
    expect(mockGuardarPdf).toHaveBeenCalledTimes(1)
    expect(mockBorrarPdf).toHaveBeenCalledWith('resoluciones/con-1-1.pdf')
  })

  it('quita la resolucion sólo si el formulario marca la casilla', async () => {
    await updateConcurso('con-1', makeFormData({ quitarResolucion: 'on' }))
    expect(mockUpdate).toHaveBeenCalledWith({
      where: { id: 'con-1' },
      data: { resolucionPath: null, resolucionNombre: null },
    })
    expect(mockBorrarPdf).toHaveBeenCalledWith('resoluciones/con-1-1.pdf')
  })

  it('un formulario sin archivo no toca la resolucion cargada', async () => {
    await updateConcurso('con-1', makeFormData())
    expect(mockBorrarPdf).not.toHaveBeenCalled()
    expect(mockUpdate).toHaveBeenCalledTimes(1)
  })

  it('reemplaza los tres jurados dentro de la transacción', async () => {
    await updateConcurso('con-1', makeFormData())
    expect(mockJuradoDeleteMany).toHaveBeenCalledWith({ where: { concursoId: 'con-1' } })
    expect(mockJuradoCreateMany).toHaveBeenCalledWith({
      data: [
        { concursoId: 'con-1', nombre: 'Ana', apellido: 'Pérez', email: 'ana@example.com' },
        { concursoId: 'con-1', nombre: 'Luis', apellido: 'Sosa', email: 'luis@example.com' },
        { concursoId: 'con-1', nombre: 'Marta', apellido: 'Díaz', email: 'marta@example.com' },
      ],
    })
  })

  it('rechaza jurados inválidos antes de consultar el concurso', async () => {
    const resultado = await updateConcurso('con-1', makeFormData({ jurado1Nombre: '' }))
    expect(resultado).toEqual({ error: expect.stringContaining('nombre') })
    expect(mockFindUnique).not.toHaveBeenCalled()
    expect(mockTransaction).not.toHaveBeenCalled()
  })

  it('no escribe disco si el concurso no existe', async () => {
    mockFindUnique.mockResolvedValueOnce(null)
    expect(await updateConcurso('con-x', makeFormData({ resolucion: pdf() }))).toEqual({
      error: expect.stringContaining('no existe'),
    })
    expect(mockGuardarPdf).not.toHaveBeenCalled()
  })
})

describe('deleteConcurso', () => {
  it('rechaza borrar un concurso cerrado antes de limpiar archivos', async () => {
    mockFindUnique.mockResolvedValueOnce({ cerradoEn: new Date(), resolucionPath: null, resultadoPath: null, postulantes: [] })

    await expect(deleteConcurso('con-1')).resolves.toEqual({
      error: expect.stringContaining('cerrado'),
    })
    expect(mockDelete).not.toHaveBeenCalled()
    expect(mockBorrarPdf).not.toHaveBeenCalled()
  })
})
