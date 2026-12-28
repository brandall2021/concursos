import { puedeUsarPanel } from './roles'

type ConcursoConVisibilidad = {
  cerradoEn: Date | null
  documentosPublicos: boolean
}

export function puedeVerPostulantes(cerrado: boolean, role: string | null | undefined): boolean {
  return !cerrado || puedeUsarPanel(role)
}

export function puedeVerDocumentosPublicos(
  concurso: ConcursoConVisibilidad,
  role: string | null | undefined,
  tieneDocumento: boolean
): boolean {
  return Boolean(concurso.cerradoEn) && concurso.documentosPublicos && tieneDocumento && puedeUsarPanel(role)
}
