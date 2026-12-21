import { describe, expect, it } from 'vitest'
import { validarJurados } from './jurados'

const jurados = [
  { nombre: ' Ana ', apellido: ' Pérez ', email: 'ANA@EXAMPLE.COM' },
  { nombre: 'Luis', apellido: 'Sosa', email: 'luis@example.com' },
  { nombre: 'Marta', apellido: 'Díaz', email: 'marta@example.com' },
]

describe('validarJurados', () => {
  it('acepta exactamente tres jurados, recorta nombres y normaliza emails', () => {
    expect(validarJurados(jurados)).toEqual({
      ok: true,
      jurados: [
        { nombre: 'Ana', apellido: 'Pérez', email: 'ana@example.com' },
        { nombre: 'Luis', apellido: 'Sosa', email: 'luis@example.com' },
        { nombre: 'Marta', apellido: 'Díaz', email: 'marta@example.com' },
      ],
    })
  })

  it.each([0, 1, 2, 4])('rechaza %s jurados', (cantidad) => {
    const entrada = cantidad === 4 ? [...jurados, jurados[0]] : jurados.slice(0, cantidad)
    expect(validarJurados(entrada)).toEqual({
      ok: false,
      error: expect.stringContaining('exactamente tres'),
    })
  })

  it('rechaza nombres vacíos y valores que superan el máximo', () => {
    expect(validarJurados([{ ...jurados[0], nombre: '   ' }, ...jurados.slice(1)])).toEqual({
      ok: false,
      error: expect.stringContaining('nombre'),
    })
    expect(validarJurados([{ ...jurados[0], apellido: 'a'.repeat(121) }, ...jurados.slice(1)])).toEqual({
      ok: false,
      error: expect.stringContaining('apellido'),
    })
  })

  it('rechaza emails inválidos o demasiado largos', () => {
    expect(validarJurados([{ ...jurados[0], email: 'no-es-email' }, ...jurados.slice(1)])).toEqual({
      ok: false,
      error: expect.stringContaining('email'),
    })
    expect(validarJurados([{ ...jurados[0], email: `${'a'.repeat(249)}@x.com` }, ...jurados.slice(1)])).toEqual({
      ok: false,
      error: expect.stringContaining('email'),
    })
  })
})
