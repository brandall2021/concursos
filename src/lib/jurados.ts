export type DatosJurado = {
  nombre: string
  apellido: string
  email: string
}

const MAX_NOMBRE = 120
const MAX_EMAIL = 254
const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function parsearJurados(formData: FormData): DatosJurado[] {
  return [1, 2, 3].map((numero) => ({
    nombre: String(formData.get(`jurado${numero}Nombre`) ?? ''),
    apellido: String(formData.get(`jurado${numero}Apellido`) ?? ''),
    email: String(formData.get(`jurado${numero}Email`) ?? ''),
  }))
}

export function validarJurados(
  jurados: DatosJurado[]
): { ok: true; jurados: DatosJurado[] } | { ok: false; error: string } {
  if (jurados.length !== 3) {
    return { ok: false, error: 'Debe indicar exactamente tres jurados' }
  }

  const normalizados = jurados.map((jurado) => ({
    nombre: jurado.nombre.trim(),
    apellido: jurado.apellido.trim(),
    email: jurado.email.trim().toLowerCase(),
  }))

  for (const jurado of normalizados) {
    if (!jurado.nombre) return { ok: false, error: 'El nombre del jurado es obligatorio' }
    if (jurado.nombre.length > MAX_NOMBRE) return { ok: false, error: 'El nombre del jurado supera el largo máximo permitido' }
    if (!jurado.apellido) return { ok: false, error: 'El apellido del jurado es obligatorio' }
    if (jurado.apellido.length > MAX_NOMBRE) return { ok: false, error: 'El apellido del jurado supera el largo máximo permitido' }
    if (jurado.email.length > MAX_EMAIL || !EMAIL_VALIDO.test(jurado.email)) {
      return { ok: false, error: 'El email del jurado no es válido' }
    }
  }

  return { ok: true, jurados: normalizados }
}
