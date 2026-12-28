// Escritor ZIP mínimo sin dependencias externas (método store / sin compresión).
// Los PDFs ya están comprimidos y el CSV es pequeño, así que no se pierde espacio
// y se evita incorporar una librería nueva al proyecto.

const TABLA_CRC = (() => {
  const tabla = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    tabla[i] = c >>> 0
  }
  return tabla
})()

export function crc32(data: Buffer): number {
  let c = 0xffffffff
  for (const byte of data) c = TABLA_CRC[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export function nombreZipSeguro(nombre: string): string {
  const limpio = nombre
    .replace(/\\/g, '/')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .split('/')
    .filter((parte) => parte !== '' && parte !== '.')
  if (limpio.some((parte) => parte === '..')) {
    throw new Error('Nombre de archivo inválido en el ZIP')
  }
  const resultado = limpio.join('/')
  if (!resultado || resultado.length > 255) {
    throw new Error('Nombre de archivo inválido en el ZIP')
  }
  return resultado
}

function fechaDos(fecha: Date): { hora: number; dia: number } {
  const anio = Math.max(1980, Math.min(2107, fecha.getUTCFullYear()))
  const hora = ((fecha.getUTCHours() & 0x1f) << 11) | ((fecha.getUTCMinutes() & 0x3f) << 5) | ((fecha.getUTCSeconds() >> 1) & 0x1f)
  const dia = (((anio - 1980) & 0x7f) << 9) | (((fecha.getUTCMonth() + 1) & 0x0f) << 5) | (fecha.getUTCDate() & 0x1f)
  return { hora, dia }
}

export type EntradaZip = { name: string; data: Buffer }

export function crearZip(entradas: EntradaZip[], fecha = new Date()): Buffer {
  const { hora, dia } = fechaDos(fecha)
  const locales: Buffer[] = []
  const centrales: Buffer[] = []
  let offset = 0

  for (const entrada of entradas) {
    const nombre = Buffer.from(nombreZipSeguro(entrada.name), 'utf8')
    const datos = entrada.data
    const crc = crc32(datos)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4) // versión necesaria
    local.writeUInt16LE(0x0800, 6) // UTF-8
    local.writeUInt16LE(0, 8) // store
    local.writeUInt16LE(hora, 10)
    local.writeUInt16LE(dia, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(datos.length, 18)
    local.writeUInt32LE(datos.length, 22)
    local.writeUInt16LE(nombre.length, 26)
    local.writeUInt16LE(0, 28)
    locales.push(local, nombre, datos)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4) // versión que creó
    central.writeUInt16LE(20, 6) // versión necesaria
    central.writeUInt16LE(0x0800, 8) // UTF-8
    central.writeUInt16LE(0, 10) // store
    central.writeUInt16LE(hora, 12)
    central.writeUInt16LE(dia, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(datos.length, 20)
    central.writeUInt32LE(datos.length, 24)
    central.writeUInt16LE(nombre.length, 28)
    central.writeUInt16LE(0, 30) // extra
    central.writeUInt16LE(0, 32) // comentario
    central.writeUInt16LE(0, 34) // disco
    central.writeUInt16LE(0, 36) // atributos internos
    central.writeUInt32LE(0, 38) // atributos externos
    central.writeUInt32LE(offset, 42)
    centrales.push(central, nombre)

    offset += local.length + nombre.length + datos.length
  }

  const tamanoCentral = centrales.reduce((total, parte) => total + parte.length, 0)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entradas.length, 8)
  eocd.writeUInt16LE(entradas.length, 10)
  eocd.writeUInt32LE(tamanoCentral, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)

  return Buffer.concat([...locales, ...centrales, eocd])
}
