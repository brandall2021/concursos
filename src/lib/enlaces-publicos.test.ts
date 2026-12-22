import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  crearTokenDocumentoPublico,
  urlDocumentoPublico,
  verificarTokenDocumentoPublico,
} from './enlaces-publicos'

describe('enlaces públicos de documentos', () => {
  beforeEach(() => {
    vi.stubEnv('AUTH_SECRET', 'secreto-de-prueba')
  })

  it('firma y verifica un enlace sin vencimiento temporal', () => {
    const input = {
      concursoId: 'c-1',
      postulanteId: 'p-1',
      campo: 'cv' as const,
      documentosPublicosVersion: 3,
    }
    const token = crearTokenDocumentoPublico(input)

    expect(token).toMatch(/^[0-9a-f]{64}$/)
    expect(verificarTokenDocumentoPublico({ ...input, token })).toBe(true)
    expect(verificarTokenDocumentoPublico({ ...input, token, documentosPublicosVersion: 4 })).toBe(false)
    expect(verificarTokenDocumentoPublico({ ...input, token, concursoId: 'c-2' })).toBe(false)
    expect(verificarTokenDocumentoPublico({ ...input, token, postulanteId: 'p-2' })).toBe(false)
    expect(verificarTokenDocumentoPublico({ ...input, token, campo: 'dniArchivo' })).toBe(false)
  })

  it('genera la URL pública con todos sus datos firmados', () => {
    const url = new URL(urlDocumentoPublico('https://ejemplo.test/', 'c-1', 'p-1', 'cv', 7))

    expect(url.pathname).toBe('/api/publico/documentos/c-1/p-1/cv')
    expect(url.searchParams.get('v')).toBe('7')
    expect(url.searchParams.get('t')).toMatch(/^[0-9a-f]{64}$/)
    expect(verificarTokenDocumentoPublico({
      concursoId: 'c-1',
      postulanteId: 'p-1',
      campo: 'cv',
      documentosPublicosVersion: 7,
      token: url.searchParams.get('t')!,
    })).toBe(true)
  })
})
