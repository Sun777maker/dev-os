import type { Metadata } from 'next'
import { SignupForm } from '@/components/auth/SignupForm'
import { Card } from '@/components/ui/Card'

export const metadata: Metadata = { title: 'Create your account · ContractIQ' }

export default function SignupPage() {
  return (
    <Card className="p-8">
      <SignupForm />
    </Card>
  )
}
