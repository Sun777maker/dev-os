import type { Metadata } from 'next'
import { LoginForm } from '@/components/auth/LoginForm'
import { Card } from '@/components/ui/Card'
import { safeNext } from '@/lib/utils/safe-redirect'

export const metadata: Metadata = { title: 'Sign in · ContractIQ' }

const CALLBACK_MSG =
  'That link has expired or was opened in a different browser. If you confirmed your email, sign in below.'

export default function LoginPage({ searchParams }: { searchParams: { next?: string; error?: string } }) {
  return (
    <Card className="p-8">
      <h1 className="text-h5 text-content-primary">Sign in to ContractIQ</h1>
      <div className="mt-6">
        <LoginForm
          next={safeNext(searchParams.next)}
          initialError={searchParams.error === 'auth_callback' ? CALLBACK_MSG : undefined}
        />
      </div>
    </Card>
  )
}
