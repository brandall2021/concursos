import { beforeEach, describe, expect, it, vi } from 'vitest'

const { authMock, concursoFindUnique, leerPdf } = vi.hoisted(() => ({
  authMock: vi.fn(),
  concursoFindUnique: vi.fn(),
  leerPdf: vi.fn(),
}))

vi.mock('@/lib/auth', () => ({ auth: authMock }))
vi.mock('@/lib/prisma', () => ({ prisma: { concurso: { findUnique: concursoFindUnique } } }))
vi.mock('@/lib/uploads', () => ({ leerPdf }))

import { GET } from './route'

const concursoBase = {
  numeroExpediente: '123/2026',
  cargo: 'JTP',
  dedicacion: 'Simple',
  postulantes: [
    {
      codigoInscripcion: 'ABCDE',
      apellidos: 'Pérez',
      nombres: 'Juan',
      dni: '12345678',
      email: 'juan@example.test',
      fechaInscripcion: new Date('2026-12-01T12:00:00Z'),
      observacion: 'Obs = formula',
      solicitudPath: 'p-1/solicitud.pdf',
      dniPath: 'p-1/dniArchivo.pdf',
      cvPath: 'p-1/cv.pdf',
      antecedentesPath: 'p-1/antecedentes.pdf',
      formularioJtpPath: 'p-1/formularioJtp.pdf',
    },
  ],
}

const request = (format: string, paramsId = 'c-1') =>
  GET(new Request(`https://ejemplo.test/api/admin/concursos/${paramsId}/export?format=${format}`), {
    params: Promise.resolve({ id: paramsId }),
  })

function entradasDelZip(zip: Buffer): Map<string, Buffer> {
  const entradas = new Map<string, Buffer>()
  let offset = 0
  while (offset < zip.length && zip.readUInt32LE(offset) === 0x04034b50) {
    const comprimido = zip.readUInt32LE(offset + 18)
    const largoNombre = zip.readUInt16LE(offset + 26)
    const largoExtra = zip.readUInt16LE(offset + 28)
    const nombre = zip.subarray(offset + 30, offset + 30 + largoNombre).toString('utf8')
    const datos = zip.subarray(offset + 30 + largoNombre + largoExtra, offset + 30 + largoNombre + largoExtra + comprimido)
    entradas.set(nombre, datos)
    offset += 30 + largoNombre + largoExtra + comprimido
  }
  return entradas
}

describe('GET /api/admin/concursos/[id]/export', () => {
  beforeEach(() => {
    authMock.mockReset()
    concursoFindUnique.mockReset()
    leerPdf.mockReset()
    authMock.mockResolvedValue({ user: { role: 'ADMIN' } })
    concursoFindUnique.mockResolvedValue(concursoBase)
    leerPdf.mockImplementation(async (ruta: string) => Buffer.from(`PDF de ${ruta}`))
  })

  it('rechaza formatos no soportados y sesiones sin acceso al panel', async () => {
    expect((await request('rar')).status).toBe(400)
    authMock.mockResolvedValue(null)
    expect((await request('zip')).status).toBe(401)
    expect(concursoFindUnique).not.toHaveBeenCalled()
  })

  it('permite exportar ZIP a USER del panel', async () => {
    authMock.mockResolvedValue({ user: { role: 'USER' } })
    const response = await request('zip')
    expect(response.status).toBe(200)
  })

  it('incluye el CSV, el PDF resumen y los documentos de cada postulante', async () => {
    const response = await request('zip')
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('application/zip')
    expect(response.headers.get('content-disposition')).toContain('concurso-123_2026.zip')

    const zip = Buffer.from(await response.arrayBuffer())
    const entradas = entradasDelZip(zip)
    expect([...entradas.keys()]).toEqual([
      'postulantes-123_2026.csv',
      'postulantes-123_2026.pdf',
      'documentos/ABCDE-Perez-Juan/solicitud.pdf',
      'documentos/ABCDE-Perez-Juan/dniArchivo.pdf',
      'documentos/ABCDE-Perez-Juan/cv.pdf',
      'documentos/ABCDE-Perez-Juan/antecedentes.pdf',
      'documentos/ABCDE-Perez-Juan/formularioJtp.pdf',
    ])

    const csv = entradas.get('postulantes-123_2026.csv')!.toString('utf8')
    expect(csv).toContain('"ABCDE","Pérez","Juan"')
    expect(csv).toContain('"Obs = formula"')
    expect(entradas.get('postulantes-123_2026.pdf')!.subarray(0, 5).toString()).toBe('%PDF-')
    expect(entradas.get('documentos/ABCDE-Perez-Juan/cv.pdf')!.toString()).toBe('PDF de p-1/cv.pdf')
  })

  it('omite documentos faltantes sin abortar el ZIP', async () => {
    leerPdf.mockImplementation(async (ruta: string) => {
      if (ruta.includes('dniArchivo')) throw new Error('no disponible')
      return Buffer.from(`PDF de ${ruta}`)
    })
    const response = await request('zip')
    const entradas = entradasDelZip(Buffer.from(await response.arrayBuffer()))
    expect(entradas.has('documentos/ABCDE-Perez-Juan/dniArchivo.pdf')).toBe(false)
    expect(entradas.has('postulantes-123_2026.csv')).toBe(true)
    expect(entradas.has('postulantes-123_2026.pdf')).toBe(true)
  })
})
