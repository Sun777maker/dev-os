import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { NewContractWizard, type WizardContract } from '@/components/contracts/NewContractWizard'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/security/authGuard'
import { getContractForResume } from '@/lib/services/contracts'
import { idSchema } from '@/lib/utils/validation'
import type { ContractType } from '@/types/domain'

export const metadata: Metadata = { title: 'Review a contract · ContractIQ' }
export const dynamic = 'force-dynamic'

export default async function NewContractPage({ searchParams }: { searchParams: { resume?: string } }) {
  const user = await getCurrentUser()
  if (!user) redirect('/login?next=/contracts/new')

  let initialContract: WizardContract | null = null
  let initialType: ContractType | null = null
  const resume = idSchema.safeParse(searchParams.resume)
  if (resume.success) {
    const found = await getContractForResume(createClient(), user.id, resume.data)
    if (found?.status === 'completed' || found?.status === 'processing' || found?.status === 'error') {
      redirect(`/contracts/${found.id}`)
    }
    if (found?.status === 'uploaded') {
      initialContract = { id: found.id, name: found.name, page_count: found.page_count, word_count: found.word_count }
      initialType = found.contract_type
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 md:px-8">
      <h1 className="text-h5 text-content-primary">Review a contract</h1>
      <NewContractWizard initialContract={initialContract} initialType={initialType} />
    </div>
  )
}
