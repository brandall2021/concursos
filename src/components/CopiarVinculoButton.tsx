'use client'

import { useState } from 'react'

export function CopiarVinculoButton({ href }: { href: string }) {
  const [copiado, setCopiado] = useState(false)

  async function copiar() {
    try {
      await navigator.clipboard.writeText(href)
      setCopiado(true)
      window.setTimeout(() => setCopiado(false), 1800)
    } catch {
      setCopiado(false)
    }
  }

  return (
    <button
      type="button"
      onClick={copiar}
      className="rounded border border-gray-300 bg-white px-2 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50"
      title="Copiar vínculo público"
    >
      {copiado ? 'Copiado' : 'Copiar vínculo'}
    </button>
  )
}
