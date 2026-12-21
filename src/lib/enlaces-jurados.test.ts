import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  crearTokenDocumento,
  verificarTokenDocumento,
  urlDocumentoJurado,
  VIGENCIA_JURADOS_MS,
} from './enlaces-jurados'

describe('enlaces firmados de documentos para jurados', () => {
  beforeEach(() => vi.stubEnv('AUTH_SECRET', 'secreto-de-prueba'))
  afterEach(() => vi.unstubAllEnvs())

  it('crea y verifica un token válido', () => {
    const ahora = Date.parse('2026-12-21T00:00:00Z')
    const url = new URL(urlDocumentoJurado('https://ejemplo.test/', 'p-1', 'cv', ahora))

    expect(url.pathname).toBe('/api/jurados/documentos/p-1/cv')
    expect(verificarTokenDocumento({
      postulanteId: 'p-1',
      campo: 'cv',
      exp: url.searchParams.get('exp')!,
      token: url.searchParams.get('t')!,
      ahora,
    })).toBe(true)
  })

  it('usa exactamente veinte días de vigencia', () => {
    const ahora = Date.parse('2026-12-21T00:00:00Z')
    const url = new URL(urlDocumentoJurado('https://ejemplo.test', 'p-1', 'cv', ahora))
    expect(Number(url.searchParams.get('exp'))).toBe(ahora + VIGENCIA_JURADOS_MS)
  })

  it('rechaza alteraciones de id, campo y token', () => {
    const ahora = Date.parse('2026-12-21T00:00:00Z')
    const url = new URL(urlDocumentoJurado('https://ejemplo.test', 'p-1', 'cv', ahora))
    const exp = url.searchParams.get('exp')!
    const token = url.searchParams.get('t')!

    expect(verificarTokenDocumento({ postulanteId: 'p-2', campo: 'cv', exp, token, ahora })).toBe(false)
    expect(verificarTokenDocumento({ postulanteId: 'p-1', campo: 'dniArchivo', exp, token, ahora })).toBe(false)
    expect(verificarTokenDocumento({ postulanteId: 'p-1', campo: 'cv', exp, token: `${token}0`, ahora })).toBe(false)
    expect(verificarTokenDocumento({ postulanteId: 'p-1', campo: 'no-valido', exp, token, ahora })).toBe(false)
  })

  it('rechaza tokens expirados y expiraciones mal formadas', () => {
    const ahora = Date.parse('2026-12-21T00:00:00Z')
    const token = crearTokenDocumento({ postulanteId: 'p-1', campo: 'cv', exp: ahora + VIGENCIA_JURADOS_MS })

    expect(verificarTokenDocumento({
      postulanteId: 'p-1',
      campo: 'cv',
      exp: String(ahora + VIGENCIA_JURADOS_MS),
      token,
      ahora: ahora + VIGENCIA_JURADOS_MS,
    })).toBe(false)
    expect(verificarTokenDocumento({ postulanteId: 'p-1', campo: 'cv', exp: 'no-es-timestamp', token, ahora })).toBe(false)
    expect(verificarTokenDocumento({ postulanteId: 'p-1', campo: 'cv', exp: '1.5', token, ahora })).toBe(false)
  })

  it('rechaza la firma si falta AUTH_SECRET', () => {
    vi.unstubAllEnvs()
    expect(() => crearTokenDocumento({ postulanteId: 'p-1', campo: 'cv', exp: 123 })).toThrow('AUTH_SECRET')
    expect(verificarTokenDocumento({ postulanteId: 'p-1', campo: 'cv', exp: '123', token: 'a'.repeat(64) })).toBe(false)
  })

  it('genera tokens distintos para expiraciones distintas', () => {
    const token1 = crearTokenDocumento({ postulanteId: 'p-1', campo: 'cv', exp: 100 })
    const token2 = crearTokenDocumento({ postulanteId: 'p-1', campo: 'cv', exp: 101 })
    expect(token1).not.toBe(token2)
  })
})
