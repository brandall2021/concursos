'use client'

import { useState } from 'react'
import { enviarPostulacionesAJurados } from '@/actions/jurados'
import { Button } from './ui/Button'

export function EnviarJuradosButton({ concursoId }: { concursoId: string }) {
  const [estado, setEstado] = useState<'idle' | 'pending' | 'success' | 'error'>('idle')
  const [mensaje, setMensaje] = useState('')

  async function enviar() {
    if (!window.confirm('¿Enviar las postulaciones a los tres jurados? Se enviarán datos personales y documentos PDF por correo electrónico de forma confidencial. Se generarán enlaces nuevos.')) return
    setEstado('pending')
    setMensaje('')
    try {
      const resultado = await enviarPostulacionesAJurados(concursoId)
      if ('error' in resultado) {
        setEstado('error')
        setMensaje(resultado.error)
      } else {
        setEstado('success')
        setMensaje(`Enviadas ${resultado.cantidadPostulantes} postulación${resultado.cantidadPostulantes === 1 ? '' : 'es'}.`)
      }
    } catch {
      setEstado('error')
      setMensaje('No se pudo enviar el correo a los jurados. Intentá de nuevo.')
    }
  }

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <Button type="button" variant="primary" disabled={estado === 'pending'} onClick={enviar}>
        {estado === 'pending' ? 'Enviando…' : 'Enviar a jurados'}
      </Button>
      {mensaje && (
        <p className={estado === 'error' ? 'text-sm text-rose-700' : 'text-sm text-emerald-700'} role="status">
          {mensaje}
        </p>
      )}
    </div>
  )
}
