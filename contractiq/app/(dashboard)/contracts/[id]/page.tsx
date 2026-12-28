import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { ResultsView } from '@/components/results/ResultsView'
import { createClient } from '@/lib/supabase/server'
import { getCurrentUser } from '@/lib/security/authGuard'
import { listMessagesForContract } from '@/lib/services/chat'
import { getContractDetail, getContractText, touchLastAccessed } from '@/lib/services/contracts'
import { getFeedback } from '@/lib/services/feedback'
import { listKeyTerms } from '@/lib/services/key-terms'
import { createSignedPdfUrl } from '@/lib/services/storage'
import { idSchema } from '@/lib/utils/validation'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const user = await getCurrentUser()
  const id = idSchema.safeParse(params.id)
  if (!user || !id.success) return { title: 'Contract · ContractIQ' }
  const found = await getContractDetail(createClient(), user.id, id.data)
  return { title: found ? `${found.detail.name} · ContractIQ` : 'Contract not found · ContractIQ' }
}

export default async function ContractPage({ params }: { params: { id: string } }) {
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=/contracts/${encodeURIComponent(params.id)}`)
  const id = idSchema.safeParse(params.id)
  if (!id.success) notFound()

  const supabase = createClient()
  const found = await getContractDetail(supabase, user.id, id.data)
  if (!found) notFound()
  if (found.detail.status === 'uploaded') redirect(`/contracts/new?resume=${found.detail.id}`)

  const [keyTerms, contractText, signedUrl, chat, feedback] = await Promise.all([
    listKeyTerms(supabase, user.id, id.data),
    getContractText(supabase, user.id, id.data),
    found.filePath ? createSignedPdfUrl(supabase, found.filePath) : Promise.resolve(null),
    listMessagesForContract(supabase, user.id, id.data),
    getFeedback(supabase, user.id, id.data),
  ])
  touchLastAccessed(supabase, user.id, id.data)

  return (
    <ResultsView
      key={`${found.detail.id}-${found.detail.status}-${found.detail.processed_at ?? ''}`}
      contract={found.detail}
      keyTerms={keyTerms}
      signedUrl={signedUrl}
      contractText={contractText}
      initialMessages={chat.messages}
      initialFeedback={feedback}
    />
  )
}
