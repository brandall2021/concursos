import { describe, expect, it } from 'vitest'
import { puedeUsarPanel } from './roles'

describe('roles del panel', () => {
  it('permite a ADMIN y USER usar el panel', () => {
    expect(puedeUsarPanel('ADMIN')).toBe(true)
    expect(puedeUsarPanel('USER')).toBe(true)
  })

  it('rechaza roles desconocidos o ausentes', () => {
    expect(puedeUsarPanel('NONE')).toBe(false)
    expect(puedeUsarPanel(undefined)).toBe(false)
  })
})
