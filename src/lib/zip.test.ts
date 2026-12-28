import { describe, expect, it } from 'vitest'
import { crearZip, crc32, nombreZipSeguro } from './zip'

describe('crearZip', () => {
  it('calcula CRC32 según el estándar IEEE', () => {
    expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926)
    expect(crc32(Buffer.alloc(0))).toBe(0)
  })

  it('sanea nombres de entradas y rechaza rutas inseguras', () => {
    expect(nombreZipSeguro('documentos/ABCDE/Nota.pdf')).toBe('documentos/ABCDE/Nota.pdf')
    expect(nombreZipSeguro('/documentos//ABCDE/./Nota.pdf')).toBe('documentos/ABCDE/Nota.pdf')
    expect(nombreZipSeguro('postulantes/Expte 123-2026.csv')).toBe('postulantes/Expte 123-2026.csv')
    expect(() => nombreZipSeguro('../secreto.pdf')).toThrow()
    expect(() => nombreZipSeguro('')).toThrow()
  })

  it('genera un ZIP válido con múltiples entradas, flag UTF-8 y CRC correcto', () => {
    const fecha = new Date('2026-12-28T12:00:00Z')
    const entradas = [
      { name: 'postulantes-123.csv', data: Buffer.from('ID,Nombre\n"ABCDE","Pérez"\n', 'utf8') },
      { name: 'documentos/ABCDE/Nota.pdf', data: Buffer.from('%PDF-1.3\ncontenido') },
    ]
    const zip = crearZip(entradas, fecha)

    // Local file header de la primera entrada
    expect(zip.readUInt32LE(0)).toBe(0x04034b50)
    expect(zip.readUInt16LE(6)).toBe(0x0800) // UTF-8
    expect(zip.readUInt16LE(8)).toBe(0) // método store

    // Recorrer cabeceras locales y verificar nombres, CRC y datos
    let offset = 0
    for (const entrada of entradas) {
      expect(zip.readUInt32LE(offset)).toBe(0x04034b50)
      const crc = zip.readUInt32LE(offset + 14)
      const comprimido = zip.readUInt32LE(offset + 18)
      const sinComprimir = zip.readUInt32LE(offset + 22)
      const largoNombre = zip.readUInt16LE(offset + 26)
      const largoExtra = zip.readUInt16LE(offset + 28)
      const nombre = zip.subarray(offset + 30, offset + 30 + largoNombre).toString('utf8')
      const datos = zip.subarray(offset + 30 + largoNombre + largoExtra, offset + 30 + largoNombre + largoExtra + comprimido)

      expect(nombre).toBe(entrada.name)
      expect(comprimido).toBe(entrada.data.length)
      expect(sinComprimir).toBe(entrada.data.length)
      expect(crc).toBe(crc32(entrada.data))
      expect(datos.equals(entrada.data)).toBe(true)
      offset += 30 + largoNombre + largoExtra + comprimido
    }

    // Central directory y EOCD
    const eocd = zip.length - 22
    expect(zip.readUInt32LE(eocd)).toBe(0x06054b50)
    expect(zip.readUInt16LE(eocd + 8)).toBe(entradas.length)
    expect(zip.readUInt16LE(eocd + 10)).toBe(entradas.length)
    expect(zip.readUInt32LE(eocd + 12)).toBe(eocd - offset)
    expect(zip.readUInt32LE(eocd + 16)).toBe(offset)
    expect(zip.readUInt32LE(offset)).toBe(0x02014b50)
  })
})
