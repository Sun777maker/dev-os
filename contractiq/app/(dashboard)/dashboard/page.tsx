import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { FileText, Plus } from 'lucide-react'
import { ContractsTable } from '@/components/dashboard/ContractsTable'
import { StatsCards } from '@/components/dashboard/StatsCards'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/security/authGuard'
import { getDashboardStats, listContracts } from '@/lib/services/contracts'

export const metadata: Metadata = { title: 'Contracts · ContractIQ' }
export const dynamic = 'force-dynamic'

export default async function DashboardPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login?next=/dashboard')
  const supabase = createClient()
  const [stats, contracts] = await Promise.all([
    getDashboardStats(supabase, user.id),
    listContracts(supabase, user.id, { sort: 'created_at', order: 'desc' }),
  ])

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-8 md:px-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-h5 text-content-primary">Contracts</h1>
        <p className="text-body-sm text-content-secondary">Review NDAs and MSAs with page-level references.</p>
      </header>
      <StatsCards stats={stats} />
      {stats.total === 0 ? (
        <Card>
          <EmptyState
            icon={FileText}
            title="No contracts reviewed yet"
            description="Upload your first contract to begin."
            action={
              <Link
                href="/contracts/new"
                className="inline-flex h-10 items-center gap-2 rounded-button bg-brand px-4 text-body-sm font-medium text-content-inverse shadow-xs transition-colors duration-fast hover:bg-brand-hover active:bg-brand-active"
              >
                <Plus size={16} strokeWidth={1.75} aria-hidden />
                Review a Contract
              </Link>
            }
          />
        </Card>
      ) : (
        <ContractsTable contracts={contracts} />
      )}
    </div>
  )
}
