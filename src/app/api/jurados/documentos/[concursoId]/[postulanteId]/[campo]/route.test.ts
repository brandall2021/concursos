import { beforeEach, describe, expect, it, vi } from 'vitest'
import { crearTokenDocumento, urlDocumentoJurado } from '@/lib/enlaces-jurados'

const { findUnique, leerPdf } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  leerPdf: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({ prisma: { postulante: { findUnique } } }))
vi.mock('@/lib/uploads', async () => {
  const documentos = await vi.importActual<typeof import('@/lib/documentos')>('@/lib/documentos')
  return { ...documentos, leerPdf: (...args: unknown[]) => leerPdf(...args) }
})

import { GET } from './route'

describe('GET /api/jurados/documentos', () => {
  beforeEach(() => {
    vi.stubEnv('AUTH_SECRET', 'secreto-de-prueba')
    findUnique.mockReset()
    leerPdf.mockReset()
  })

  it('rechaza antes de consultar la base con un token inválido', async () => {
    const response = await GET(
      new Request('https://ejemplo.test/api/jurados/documentos/c-1/p-1/cv?exp=123&t=incorrecto'),
      { params: Promise.resolve({ concursoId: 'c-1', postulanteId: 'p-1', campo: 'cv' }) }
    )

    expect(response.status).toBe(401)
    expect(findUnique).not.toHaveBeenCalled()
  })

  it('devuelve el PDF inline y no expone la ruta almacenada', async () => {
    const ahora = Date.parse('2026-12-21T00:00:00Z')
    const url = new URL(urlDocumentoJurado('https://ejemplo.test', 'c-1', 'p-1', 'cv', 'nonce-1', ahora))
    findUnique.mockResolvedValue({ id: 'p-1', concursoId: 'c-1', dni: '123', cvPath: 'p-1/cv.pdf' })
    leerPdf.mockResolvedValue(Buffer.from('%PDF-test'))

    const response = await GET(
      new Request(url),
      { params: Promise.resolve({ concursoId: 'c-1', postulanteId: 'p-1', campo: 'cv' }) }
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('application/pdf')
    expect(response.headers.get('Content-Disposition')).toBe('inline')
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(await response.text()).toBe('%PDF-test')
    expect(leerPdf).toHaveBeenCalledWith('p-1/cv.pdf')
  })

  it('devuelve 404 cuando el postulante no existe', async () => {
    const exp = Date.now() + 20 * 24 * 60 * 60 * 1000
    const token = crearTokenDocumento({ concursoId: 'c-1', postulanteId: 'missing', campo: 'cv', exp, nonce: 'nonce-1' })
    findUnique.mockResolvedValue(null)

    const response = await GET(
      new Request(`https://ejemplo.test/api/jurados/documentos/c-1/missing/cv?exp=${exp}&n=nonce-1&t=${token}`),
      { params: Promise.resolve({ concursoId: 'c-1', postulanteId: 'missing', campo: 'cv' }) }
    )

    expect(response.status).toBe(404)
    expect(leerPdf).not.toHaveBeenCalled()
  })

  it('rechaza la relación con otro concurso antes de leer el archivo', async () => {
    const ahora = Date.now()
    const url = new URL(urlDocumentoJurado('https://ejemplo.test', 'c-1', 'p-1', 'cv', 'nonce-1', ahora))
    findUnique.mockResolvedValue({ id: 'p-1', concursoId: 'c-2', cvPath: 'p-1/cv.pdf' })

    const response = await GET(
      new Request(url),
      { params: Promise.resolve({ concursoId: 'c-1', postulanteId: 'p-1', campo: 'cv' }) }
    )

    expect(response.status).toBe(404)
    expect(leerPdf).not.toHaveBeenCalled()
  })
})
