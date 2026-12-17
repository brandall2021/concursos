import { redirect } from 'next/navigation'
import type { Session } from 'next-auth'
import { auth } from './auth'
import { puedeUsarPanel } from './roles'

export async function requireUser(): Promise<Session> {
  const session = await auth()
  if (!session || !puedeUsarPanel(session.user?.role)) redirect('/admin/login')
  return session
}

export async function requireAdmin(): Promise<Session> {
  const session = await requireUser()
  if (session.user?.role !== 'ADMIN') redirect('/admin/login')
  return session
}
