import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { CARGO_LABELS } from '@/lib/concurso-status'
import { cabeceraDescarga, celdaCsv, nombreArchivoSeguro } from '@/lib/http'
import { fechaArg, fechaHoraArg } from '@/lib/fecha'
import { leerPdf } from '@/lib/uploads'
import { crearZip, type EntradaZip } from '@/lib/zip'
import PDFDocument from 'pdfkit'
import { puedeUsarPanel } from '@/lib/roles'

type CampoPath = [string, 'solicitudPath' | 'dniPath' | 'cvPath' | 'antecedentesPath' | 'formularioJtpPath']

type PostulanteExport = {
  codigoInscripcion: string
  apellidos: string
  nombres: string
  dni: string
  email: string
  fechaInscripcion: Date
  observacion: string | null
  solicitudPath: string
  dniPath: string
  cvPath: string
  antecedentesPath: string
  formularioJtpPath: string | null
}

type ConcursoExport = {
  numeroExpediente: string
  cargo: string
  dedicacion: string
  postulantes: PostulanteExport[]
}

function generarCsv(concurso: ConcursoExport): string {
  const header =
    'ID de inscripción,Apellido/s,Nombre/s,DNI,Correo electrónico,Fecha de inscripción,Observación\n'
  const rows = concurso.postulantes
    .map((p) =>
      [
        celdaCsv(p.codigoInscripcion),
        celdaCsv(p.apellidos),
        celdaCsv(p.nombres),
        celdaCsv(p.dni),
        celdaCsv(p.email),
        celdaCsv(fechaHoraArg(p.fechaInscripcion)),
        celdaCsv(p.observacion ?? ''),
      ].join(',')
    )
    .join('\n')
  return header + rows
}

async function generarPdf(concurso: ConcursoExport, cargo: string): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 50 })
  const chunks: Buffer[] = []
  doc.on('data', (chunk: Buffer) => chunks.push(chunk))

  await new Promise<void>((resolve, reject) => {
    doc.on('end', resolve)
    doc.on('error', reject)

    doc.fontSize(16).font('Helvetica-Bold').text('Postulantes', { align: 'center' })
    doc.moveDown(0.2)
    doc.fontSize(11).font('Helvetica').text(
      `Expte. ${concurso.numeroExpediente} — ${cargo} (${concurso.dedicacion})`,
      { align: 'center' }
    )
    doc.fontSize(9).font('Helvetica').text(
      `Exportado el ${fechaHoraArg(new Date())} | Total: ${concurso.postulantes.length}`,
      { align: 'center' }
    )
    doc.moveDown()
    doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke()
    doc.moveDown(0.5)

    const colX = [50, 105, 235, 340, 430]
    doc.fontSize(10).font('Helvetica-Bold')
    doc.text('ID', colX[0], doc.y, { width: 50, continued: true })
    doc.text('Apellido/s', colX[1], doc.y, { width: 125, continued: true })
    doc.text('Nombre/s', colX[2], doc.y, { width: 100, continued: true })
    doc.text('DNI', colX[3], doc.y, { width: 85, continued: true })
    doc.text('Fecha inscripción', colX[4], doc.y)
    doc.moveDown(0.3)
    doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke()
    doc.moveDown(0.3)

    doc.fontSize(9).font('Helvetica')
    for (const p of concurso.postulantes) {
      const y = doc.y
      doc.text(p.codigoInscripcion, colX[0], y, { width: 50, continued: true })
      doc.text(p.apellidos, colX[1], y, { width: 125, continued: true })
      doc.text(p.nombres, colX[2], y, { width: 100, continued: true })
      doc.text(p.dni, colX[3], y, { width: 85, continued: true })
      doc.text(fechaArg(p.fechaInscripcion), colX[4], y)

      // La observación puede ser larga: va en su propia línea, indentada bajo el postulante.
      if (p.observacion) {
        doc.moveDown(0.15)
        doc.font('Helvetica-Oblique').fillColor('#444444')
        doc.text(`Obs.: ${p.observacion}`, colX[1], doc.y, { width: 440 })
        doc.font('Helvetica').fillColor('black')
      }
      doc.moveDown(0.2)
    }

    doc.end()
  })

  return Buffer.concat(chunks)
}

async function entradasDocumentos(concurso: ConcursoExport): Promise<EntradaZip[]> {
  const campos: CampoPath[] = [
    ['solicitud', 'solicitudPath'],
    ['dniArchivo', 'dniPath'],
    ['cv', 'cvPath'],
    ['antecedentes', 'antecedentesPath'],
  ]
  if (concurso.cargo === 'JTP') campos.push(['formularioJtp', 'formularioJtpPath'])

  const entradas: EntradaZip[] = []
  for (const p of concurso.postulantes) {
    const carpeta = `${p.codigoInscripcion}-${p.apellidos}-${p.nombres}`
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9._ -]/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
    for (const [campo, propiedad] of campos) {
      const relativa = p[propiedad]
      if (!relativa) continue
      try {
        const data = await leerPdf(relativa)
        entradas.push({ name: `documentos/${carpeta}/${campo}.pdf`, data })
      } catch {
        // Un documento ausente en almacenamiento no debe impedir exportar el resto.
      }
    }
  }
  return entradas
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!puedeUsarPanel(session?.user?.role)) return new NextResponse('Unauthorized', { status: 401 })

  const { id } = await context.params
  const { searchParams } = new URL(req.url)
  const format = searchParams.get('format') ?? 'csv'

  if (format !== 'csv' && format !== 'pdf' && format !== 'zip') {
    return new NextResponse('Formato no soportado', { status: 400 })
  }

  const concurso = await prisma.concurso.findUnique({
    where: { id },
    include: {
      postulantes: { orderBy: { fechaInscripcion: 'asc' } },
    },
  })

  if (!concurso) return new NextResponse('No encontrado', { status: 404 })

  const cargo = CARGO_LABELS[concurso.cargo] ?? concurso.cargo
  const headers = { 'Cache-Control': 'private, no-store' }

  if (format === 'csv') {
    return new NextResponse(generarCsv(concurso), {
      headers: {
        ...headers,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': cabeceraDescarga(`postulantes-${concurso.numeroExpediente}.csv`),
      },
    })
  }

  if (format === 'pdf') {
    return new NextResponse(new Uint8Array(await generarPdf(concurso, cargo)), {
      headers: {
        ...headers,
        'Content-Type': 'application/pdf',
        'Content-Disposition': cabeceraDescarga(`postulantes-${concurso.numeroExpediente}.pdf`),
      },
    })
  }

  const base = nombreArchivoSeguro(`postulantes-${concurso.numeroExpediente}`)
  const zip = crearZip([
    { name: `${base}.csv`, data: Buffer.from(generarCsv(concurso), 'utf8') },
    { name: `${base}.pdf`, data: await generarPdf(concurso, cargo) },
    ...(await entradasDocumentos(concurso)),
  ])

  return new NextResponse(new Uint8Array(zip), {
    headers: {
      ...headers,
      'Content-Type': 'application/zip',
      'Content-Disposition': cabeceraDescarga(`concurso-${concurso.numeroExpediente}.zip`),
    },
  })
}
