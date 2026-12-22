import { prisma } from '@/lib/prisma'
import { requireUser } from '@/lib/guards'
import { updateConcurso } from '@/actions/concursos'
import { ConcursoForm } from '@/components/ConcursoForm'
import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { aFechaHoraLocalArg } from '@/lib/fecha'
import { ConcursoCierreVisibilidad } from '@/components/ConcursoCierreVisibilidad'

export default async function EditarConcursoPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireUser()
  const { id } = await params
  const concurso = await prisma.concurso.findUnique({
    where: { id },
    include: { jurados: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } },
  })
  if (!concurso) notFound()
  if (concurso.cerradoEn && session.user?.role !== 'ADMIN') redirect('/admin/concursos')

  const action = updateConcurso.bind(null, concurso.id)

  return (
    <div className="max-w-3xl space-y-6">
      <header>
        <Link href="/admin/concursos" className="text-sm font-medium text-gray-500 hover:text-face-red">
          Volver a concursos
        </Link>
        <p className="mt-6 text-sm font-semibold uppercase tracking-wide text-face-red">Editar llamado</p>
        <h1 className="mt-1 text-2xl font-bold text-face-blue">Expte. {concurso.numeroExpediente}</h1>
        {concurso.cerradoEn ? (
          <div className="mt-3 space-y-2 rounded-md border border-gray-200 bg-gray-50 px-4 py-3">
            <p className="text-sm font-semibold text-gray-800">Concurso cerrado</p>
            <p className="text-sm text-gray-600">La información y los documentos del concurso ya no se pueden modificar.</p>
            {session.user?.role === 'ADMIN' && (
              <ConcursoCierreVisibilidad
                concursoId={concurso.id}
                puedeCerrar={false}
                cerrado
                documentosPublicos={concurso.documentosPublicos}
              />
            )}
          </div>
        ) : (
          <p className="mt-1 text-sm text-gray-500">Actualizá la información visible para los postulantes.</p>
        )}
      </header>
      {!concurso.cerradoEn && (
        <ConcursoForm
          action={action}
          resolucionActual={
            concurso.resolucionPath
              ? {
                  nombre: concurso.resolucionNombre ?? 'Resolución',
                  enlace: `/api/concursos/${concurso.id}/resolucion`,
                }
              : null
          }
          defaultValues={{
            numeroExpediente: concurso.numeroExpediente,
            cargo: concurso.cargo,
            dedicacion: concurso.dedicacion,
            disciplina: concurso.disciplina ?? '',
            area: concurso.area ?? '',
            catedra: concurso.catedra ?? '',
            asignatura: concurso.asignatura ?? '',
            fechaApertura: aFechaHoraLocalArg(concurso.fechaApertura),
            fechaCierre: aFechaHoraLocalArg(concurso.fechaCierre),
            jurados: concurso.jurados.map(({ nombre, apellido, email }) => ({ nombre, apellido, email })),
          }}
        />
      )}
    </div>
  )
}
