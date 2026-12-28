'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { MailCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { createClient } from '@/lib/supabase/client'

const COOLDOWN_SECONDS = 60

export function CheckEmailState({ email }: { email: string }) {
  const { show } = useToast()
  const [cooldown, setCooldown] = useState(0)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => window.clearTimeout(t)
  }, [cooldown])

  async function resend() {
    setSending(true)
    setCooldown(COOLDOWN_SECONDS)
    try {
      const { error } = await createClient().auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard` },
      })
      show(error ? { tone: 'danger', message: 'Something went wrong. Try again.' } : { tone: 'success', message: 'Email sent' })
    } catch {
      show({ tone: 'danger', message: 'Something went wrong. Try again.' })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex flex-col items-center gap-3 text-center" role="status">
      <MailCheck size={24} strokeWidth={1.75} aria-hidden className="text-brand" />
      <h1 className="text-h5 text-content-primary">Check your email</h1>
      <p className="text-body-sm text-content-secondary">
        If <span className="font-medium text-content-primary">{email}</span> is new to ContractIQ, we&apos;ve sent a
        confirmation link. Open it on this device to finish signing up.
      </p>
      <Button variant="secondary" className="mt-2 w-full" onClick={resend} loading={sending} disabled={cooldown > 0}>
        {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend email'}
      </Button>
      <Link href="/login" className="text-body-sm font-medium text-brand hover:underline">
        Back to sign in
      </Link>
    </div>
  )
}
