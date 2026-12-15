import type { Metadata } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

export const metadata: Metadata = {
  title: 'Inscripción a Concursos Docentes | FACE UNT',
  description:
    'Formulario Único de Inscripción Digital a Concursos de Docentes para las categorías de Profesores Titulares, Asociados, Adjuntos y Jefes de Trabajos Prácticos - Universidad Nacional de Tucumán',
  icons: {
    icon: '/logo-face.png',
    apple: '/logo-face.png',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  )
}
