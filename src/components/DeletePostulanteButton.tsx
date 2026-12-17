'use client'

import { useState } from 'react'
import { borrarPostulante } from '@/actions/postulantes'
import { Button } from './ui/Button'

export function DeletePostulanteButton({ postulanteId }: { postulanteId: string }) {
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleDelete() {
    setPending(true)
    setError(null)
    const result = await borrarPostulante(postulanteId)
    setPending(false)
    if (result && 'error' in result) {
      setError(result.error)
      return
    }
    setConfirming(false)
  }

  if (!confirming) {
    return (
      <Button variant="danger" onClick={() => setConfirming(true)}>
        Borrar
      </Button>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium text-rose-800">¿Borrar esta postulación?</span>
      <Button variant="danger" onClick={handleDelete} disabled={pending}>
        {pending ? 'Borrando...' : 'Confirmar'}
      </Button>
      <Button variant="secondary" onClick={() => setConfirming(false)} disabled={pending}>
        Cancelar
      </Button>
      {error && <span className="text-xs text-rose-700">{error}</span>}
    </div>
  )
}
