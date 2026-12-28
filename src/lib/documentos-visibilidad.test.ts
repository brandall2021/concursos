import { describe, expect, it } from 'vitest'
import { puedeVerDocumentosPublicos, puedeVerPostulantes } from './documentos-visibilidad'

const concursoCerrado = { cerradoEn: new Date('2026-12-22T12:00:00Z'), documentosPublicos: true }
const concursoAbierto = { cerradoEn: null, documentosPublicos: true }

describe('visibilidad de documentos y enlaces públicos', () => {
  it('muestra documentos y botón copiar vínculo a ADMIN y USER en concursos cerrados con visibilidad habilitada', () => {
    expect(puedeVerDocumentosPublicos(concursoCerrado, 'ADMIN', true)).toBe(true)
    expect(puedeVerDocumentosPublicos(concursoCerrado, 'USER', true)).toBe(true)
  })

  it('oculta enlaces cuando el concurso no está cerrado, la visibilidad está desactivada o no hay documento', () => {
    expect(puedeVerDocumentosPublicos(concursoAbierto, 'ADMIN', true)).toBe(false)
    expect(puedeVerDocumentosPublicos(concursoAbierto, 'USER', true)).toBe(false)
    expect(puedeVerDocumentosPublicos({ ...concursoCerrado, documentosPublicos: false }, 'ADMIN', true)).toBe(false)
    expect(puedeVerDocumentosPublicos({ ...concursoCerrado, documentosPublicos: false }, 'USER', true)).toBe(false)
    expect(puedeVerDocumentosPublicos(concursoCerrado, 'ADMIN', false)).toBe(false)
    expect(puedeVerDocumentosPublicos(concursoCerrado, 'USER', false)).toBe(false)
  })

  it('no muestra enlaces a roles sin acceso al panel ni a sesiones anónimas', () => {
    expect(puedeVerDocumentosPublicos(concursoCerrado, 'JURADO', true)).toBe(false)
    expect(puedeVerDocumentosPublicos(concursoCerrado, null, true)).toBe(false)
    expect(puedeVerDocumentosPublicos(concursoCerrado, undefined, true)).toBe(false)
  })
})

describe('acceso a la página de postulantes', () => {
  it('permite a ADMIN y USER abrir postulantes incluso en concursos cerrados', () => {
    expect(puedeVerPostulantes(true, 'ADMIN')).toBe(true)
    expect(puedeVerPostulantes(true, 'USER')).toBe(true)
    expect(puedeVerPostulantes(false, 'USER')).toBe(true)
  })

  it('bloquea a roles sin acceso al panel en concursos cerrados', () => {
    expect(puedeVerPostulantes(true, 'JURADO')).toBe(false)
    expect(puedeVerPostulantes(true, null)).toBe(false)
  })
})
