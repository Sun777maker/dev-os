import type { Metadata } from 'next'
import { Footer } from '@/components/landing/Footer'
import { Hero } from '@/components/landing/Hero'
import { HowItWorks } from '@/components/landing/HowItWorks'
import { LandingHeader } from '@/components/landing/LandingHeader'
import { ValueProps } from '@/components/landing/ValueProps'
import { getCurrentUser } from '@/lib/security/authGuard'

export const metadata: Metadata = {
  title: 'ContractIQ — AI key-term extraction for NDAs and MSAs',
  description:
    'Upload an NDA or MSA and get every key term with page references, confidence scores and source sentences, plus grounded follow-up chat.',
}
export const dynamic = 'force-dynamic'

export default async function Home() {
  let signedIn = false
  try {
    signedIn = (await getCurrentUser()) !== null
  } catch {
    signedIn = false
  }

  return (
    <div className="flex min-h-dvh flex-col bg-surface-page">
      <LandingHeader signedIn={signedIn} />
      <main id="main" className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-24 px-6 pb-24 md:px-28">
        <Hero signedIn={signedIn} />
        <ValueProps />
        <HowItWorks />
      </main>
      <Footer />
    </div>
  )
}
