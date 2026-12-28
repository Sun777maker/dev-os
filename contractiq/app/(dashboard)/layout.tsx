import { redirect } from 'next/navigation'
import { AppShell } from '@/components/shared/AppShell'
import { getCurrentUser } from '@/lib/security/authGuard'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  return <AppShell email={user.email ?? ''}>{children}</AppShell>
}
