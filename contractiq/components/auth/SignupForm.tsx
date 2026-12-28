'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { createClient } from '@/lib/supabase/client'
import { signupSchema } from '@/lib/utils/validation'
import { CheckEmailState } from './CheckEmailState'

type Field = 'email' | 'password' | 'confirmPassword'
const GENERIC = 'Something went wrong. Try again.'

export function SignupForm() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<'exists' | 'generic' | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (submitting) return
    const parsed = signupSchema.safeParse({ email, password, confirmPassword })
    if (!parsed.success) {
      const errs: Partial<Record<Field, string>> = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as Field
        if (!errs[key]) errs[key] = issue.message
      }
      setFieldErrors(errs)
      return
    }
    setFieldErrors({})
    setError(null)
    setSubmitting(true)
    try {
      const { data, error: signUpError } = await createClient().auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard` },
      })
      if (signUpError) {
        setError(/already registered/i.test(signUpError.message) ? 'exists' : 'generic')
        return
      }
      if (data.session) {
        router.replace('/dashboard')
        router.refresh()
        return
      }
      if (data.user) {
        setSentTo(parsed.data.email)
        return
      }
      setError('generic')
    } catch {
      setError('generic')
    } finally {
      setSubmitting(false)
    }
  }

  if (sentTo) return <CheckEmailState email={sentTo} />

  return (
    <>
      <h1 className="text-h5 text-content-primary">Create your account</h1>
      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-4">
        {error === 'exists' ? (
          <Alert tone="danger">
            An account with this email already exists.{' '}
            <Link href="/login" className="font-medium underline underline-offset-2">
              Sign in instead.
            </Link>
          </Alert>
        ) : error === 'generic' ? (
          <Alert tone="danger">{GENERIC}</Alert>
        ) : null}
        <Input
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
          required
        />
        <Input
          label="Password"
          type="password"
          name="password"
          autoComplete="new-password"
          hint="At least 8 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          required
        />
        <Input
          label="Confirm password"
          type="password"
          name="confirmPassword"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={fieldErrors.confirmPassword}
          required
        />
        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          Create account
        </Button>
        <p className="text-body-sm text-content-secondary">
          By creating an account you agree that ContractIQ is not legal advice.
        </p>
        <p className="text-center text-body-sm text-content-secondary">
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-brand hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </>
  )
}
