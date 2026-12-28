import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

const { requireUserMock, concursoFindUnique } = vi.hoisted(() => ({
  requireUserMock: vi.fn(),
  concursoFindUnique: vi.fn(),
}))

vi.mock('@/lib/guards', () => ({ requireUser: requireUserMock }))
vi.mock('@/lib/prisma', () => ({ prisma: { concurso: { findUnique: concursoFindUnique } } }))
vi.mock('@/components/ConcursoCierreVisibilidad', () => ({
  ConcursoCierreVisibilidad: () => <span>control-visibility</span>,
}))
vi.mock('@/components/ConcursoForm', () => ({
  ConcursoForm: () => <span>edit-form</span>,
}))

import EditarConcursoPage from './page'

describe('ficha de concurso cerrado', () => {
  beforeEach(() => {
    requireUserMock.mockReset()
    concursoFindUnique.mockReset()
    concursoFindUnique.mockResolvedValue({
      id: 'c-1',
      numeroExpediente: '123/2026',
      cargo: 'JTP',
      cerradoEn: new Date('2026-12-22T12:00:00Z'),
      documentosPublicos: false,
      jurados: [],
    })
  })

  it('muestra el aviso de cierre a USER sin redirigir ni exponer controles de ADMIN', async () => {
    requireUserMock.mockResolvedValue({ user: { role: 'USER' } })
    const elemento = await EditarConcursoPage({ params: Promise.resolve({ id: 'c-1' }) })
    const html = renderToStaticMarkup(elemento)

    expect(html).toContain('Concurso cerrado')
    expect(html).not.toContain('control-visibility')
    expect(html).not.toContain('edit-form')
  })

  it('conserva el control de visibilidad para ADMIN', async () => {
    requireUserMock.mockResolvedValue({ user: { role: 'ADMIN' } })
    const elemento = await EditarConcursoPage({ params: Promise.resolve({ id: 'c-1' }) })
    const html = renderToStaticMarkup(elemento)

    expect(html).toContain('Concurso cerrado')
    expect(html).toContain('control-visibility')
  })
})
