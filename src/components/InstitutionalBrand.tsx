import Image from 'next/image'

export function InstitutionalBrand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center">
      <Image
        src="/logo-face.png"
        alt="Universidad Nacional de Tucumán — Facultad de Ciencias Económicas"
        width={1103}
        height={207}
        priority
        className={compact ? 'h-auto w-[240px]' : 'h-auto w-[420px]'}
      />
    </div>
  )
}
