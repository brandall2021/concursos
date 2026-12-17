export type Rol = 'ADMIN' | 'USER'

export function puedeUsarPanel(role: string | null | undefined): boolean {
  return role === 'ADMIN' || role === 'USER'
}
