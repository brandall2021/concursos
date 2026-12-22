import { beforeEach, describe, expect, it, vi } from 'vitest'
import { crearTokenDocumentoPublico } from '@/lib/enlaces-publicos'

const { concursoFindUnique, postulanteFindUnique, leerPdf } = vi.hoisted(() => ({
  concursoFindUnique: vi.fn(),
  postulanteFindUnique: vi.fn(),
  leerPdf: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({
  prisma: {
    concurso: { findUnique: concursoFindUnique },
    postulante: { findUnique: postulanteFindUnique },
  },
}))
vi.mock('@/lib/uploads', async () => {
  const documentos = await vi.importActual<typeof import('@/lib/documentos')>('@/lib/documentos')
  return { ...documentos, leerPdf: (...args: unknown[]) => leerPdf(...args) }
})

import { GET } from './route'

const params = { concursoId: 'c-1', postulanteId: 'p-1', campo: 'cv' }
const token = (overrides: Partial<typeof params> & { version?: number } = {}) => {
  const values = { ...params, ...overrides }
  const version = overrides.version ?? 4
  return crearTokenDocumentoPublico({
    concursoId: values.concursoId,
    postulanteId: values.postulanteId,
    campo: values.campo as 'cv',
    documentosPublicosVersion: version,
  })
}
const request = (query: string, routeParams = params) =>
  GET(new Request(`https://ejemplo.test/api/publico/documentos/${query}`), { params: Promise.resolve(routeParams) })

describe('GET /api/publico/documentos', () => {
  beforeEach(() => {
    vi.stubEnv('AUTH_SECRET', 'secreto-de-prueba')
    concursoFindUnique.mockReset()
    postulanteFindUnique.mockReset()
    leerPdf.mockReset()
  })

  it('rechaza una firma inválida antes de consultar la base', async () => {
    const response = await request('c-1/p-1/cv?v=4&t=incorrecto')

    expect(response.status).toBe(401)
    expect(concursoFindUnique).not.toHaveBeenCalled()
    expect(leerPdf).not.toHaveBeenCalled()
  })

  it('rechaza un campo no allow-listed antes de consultar la base', async () => {
    const response = await request('c-1/p-1/secreto?v=4&t=incorrecto', { ...params, campo: 'secreto' })

    expect(response.status).toBe(404)
    expect(concursoFindUnique).not.toHaveBeenCalled()
  })

  it('devuelve el PDF inline cuando el concurso está cerrado y visible', async () => {
    concursoFindUnique.mockResolvedValue({ cerradoEn: new Date(), documentosPublicos: true, documentosPublicosVersion: 4 })
    postulanteFindUnique.mockResolvedValue({ id: 'p-1', concursoId: 'c-1', cvPath: 'p-1/cv.pdf' })
    leerPdf.mockResolvedValue(Buffer.from('%PDF-test'))

    const response = await request(`c-1/p-1/cv?v=4&t=${token()}`)

    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('application/pdf')
    expect(response.headers.get('Content-Disposition')).toBe('inline')
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(await response.text()).toBe('%PDF-test')
    expect(leerPdf).toHaveBeenCalledWith('p-1/cv.pdf')
  })

  it.each([
    ['concurso abierto', { cerradoEn: null, documentosPublicos: true, documentosPublicosVersion: 4 }],
    ['visibilidad desactivada', { cerradoEn: new Date(), documentosPublicos: false, documentosPublicosVersion: 4 }],
    ['versión revocada', { cerradoEn: new Date(), documentosPublicos: true, documentosPublicosVersion: 5 }],
  ])('rechaza cuando %s', async (_name, concurso) => {
    concursoFindUnique.mockResolvedValue(concurso)

    const response = await request(`c-1/p-1/cv?v=4&t=${token()}`)

    expect(response.status).toBe(401)
    expect(postulanteFindUnique).not.toHaveBeenCalled()
    expect(leerPdf).not.toHaveBeenCalled()
  })

  it('rechaza la relación con otro concurso antes de leer el archivo', async () => {
    concursoFindUnique.mockResolvedValue({ cerradoEn: new Date(), documentosPublicos: true, documentosPublicosVersion: 4 })
    postulanteFindUnique.mockResolvedValue({ id: 'p-1', concursoId: 'c-2', cvPath: 'p-1/cv.pdf' })

    const response = await request(`c-1/p-1/cv?v=4&t=${token()}`)

    expect(response.status).toBe(404)
    expect(leerPdf).not.toHaveBeenCalled()
  })

  it('devuelve 404 cuando falta el postulante o el documento', async () => {
    concursoFindUnique.mockResolvedValue({ cerradoEn: new Date(), documentosPublicos: true, documentosPublicosVersion: 4 })
    postulanteFindUnique.mockResolvedValue(null)

    const response = await request(`c-1/p-1/cv?v=4&t=${token()}`)

    expect(response.status).toBe(404)
    expect(leerPdf).not.toHaveBeenCalled()
  })

  it('devuelve 404 cuando el documento no está disponible', async () => {
    concursoFindUnique.mockResolvedValue({ cerradoEn: new Date(), documentosPublicos: true, documentosPublicosVersion: 4 })
    postulanteFindUnique.mockResolvedValue({ id: 'p-1', concursoId: 'c-1', cvPath: null })

    const response = await request(`c-1/p-1/cv?v=4&t=${token()}`)

    expect(response.status).toBe(404)
    expect(leerPdf).not.toHaveBeenCalled()
  })
})
