'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  cerrarConcurso,
  habilitarDocumentosPublicos,
  inhabilitarDocumentosPublicos,
} from '@/actions/concursos'
import { Button } from './ui/Button'

type Accion = 'cerrar' | 'habilitar' | 'inhabilitar' | null

export function ConcursoCierreVisibilidad({
  concursoId,
  puedeCerrar,
  cerrado,
  documentosPublicos,
}: {
  concursoId: string
  puedeCerrar: boolean
  cerrado: boolean
  documentosPublicos: boolean
}) {
  const router = useRouter()
  const [confirmando, setConfirmando] = useState<Accion>(null)
  const [pendiente, setPendiente] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function confirmar() {
    if (!confirmando) return
    setPendiente(true)
    setError(null)
    const resultado =
      confirmando === 'cerrar'
        ? await cerrarConcurso(concursoId)
        : confirmando === 'habilitar'
          ? await habilitarDocumentosPublicos(concursoId)
          : await inhabilitarDocumentosPublicos(concursoId)
    setPendiente(false)
    if (resultado?.error) {
      setError(resultado.error)
      return
    }
    setConfirmando(null)
    router.refresh()
  }

  if (!cerrado && puedeCerrar) {
    return (
      <div className="space-y-2">
        {confirmando === 'cerrar' ? (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-200 bg-amber-50 p-2">
            <span className="text-xs font-medium text-amber-900">
              El cierre bloquea nuevas inscripciones y todas las modificaciones del concurso.
            </span>
            <Button variant="danger" onClick={confirmar} disabled={pendiente} className="px-3 py-1.5 text-xs">
              {pendiente ? 'Cerrando…' : 'Confirmar cierre'}
            </Button>
            <Button variant="secondary" onClick={() => setConfirmando(null)} disabled={pendiente} className="px-3 py-1.5 text-xs">
              Cancelar
            </Button>
          </div>
        ) : (
          <Button variant="danger" onClick={() => { setError(null); setConfirmando('cerrar') }} className="px-3 py-1.5 text-xs">
            Cerrar concurso
          </Button>
        )}
        {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
      </div>
    )
  }

  if (!cerrado) return null

  const accionVisibilidad: Accion = documentosPublicos ? 'inhabilitar' : 'habilitar'
  const confirmandoVisibilidad = confirmando === 'habilitar' || confirmando === 'inhabilitar'

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-gray-700">
        Documentos públicos: {documentosPublicos ? 'habilitados' : 'inhabilitados'}
      </p>
      {confirmandoVisibilidad ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-200 bg-amber-50 p-2">
          <span className="text-xs font-medium text-amber-900">
            {documentosPublicos
              ? 'Los enlaces públicos actuales dejarán de funcionar inmediatamente.'
              : 'Cualquier persona que tenga el enlace podrá acceder al PDF mientras la visibilidad esté habilitada.'}
          </span>
          <Button onClick={confirmar} disabled={pendiente} className="px-3 py-1.5 text-xs">
            {pendiente ? 'Guardando…' : 'Confirmar'}
          </Button>
          <Button variant="secondary" onClick={() => setConfirmando(null)} disabled={pendiente} className="px-3 py-1.5 text-xs">
            Cancelar
          </Button>
        </div>
      ) : (
        <Button
          variant="secondary"
          onClick={() => { setError(null); setConfirmando(accionVisibilidad) }}
          className="px-3 py-1.5 text-xs"
        >
          {documentosPublicos ? 'Inhabilitar visibilidad' : 'Habilitar visibilidad'}
        </Button>
      )}
      {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
    </div>
  )
}
