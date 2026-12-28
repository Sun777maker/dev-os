'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { apiFetch, ClientApiError, errorMessageOf } from '@/lib/utils/api-client'
import { loginSchema } from '@/lib/utils/validation'

type Field = 'email' | 'password'

export function LoginForm({ next, initialError }: { next: string; initialError?: string }) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({})
  const [status, setStatus] = useState<'idle' | 'submitting' | 'error'>(initialError ? 'error' : 'idle')
  const [error, setError] = useState<{ message: string; code?: string } | undefined>(
    initialError ? { message: initialError } : undefined,
  )

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (status === 'submitting') return
    const parsed = loginSchema.safeParse({ email, password })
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
    setError(undefined)
    setStatus('submitting')
    try {
      await apiFetch('/api/auth/login', { method: 'POST', body: JSON.stringify(parsed.data) })
      router.replace(next)
      router.refresh()
    } catch (err) {
      const code = err instanceof ClientApiError ? err.code : undefined
      if (code === 'INVALID_CREDENTIALS') setPassword('')
      setError({ message: errorMessageOf(err), code })
      setStatus('error')
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {error ? (
        <Alert tone="danger">
          {error.message}
          {error.code === 'EMAIL_NOT_CONFIRMED' ? (
            <>
              {' '}
              <Link href="/signup" className="font-medium underline underline-offset-2">
                Resend confirmation
              </Link>
            </>
          ) : null}
        </Alert>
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
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={fieldErrors.password}
        required
      />
      <Button type="submit" size="lg" className="w-full" loading={status === 'submitting'}>
        Sign in
      </Button>
      <p className="text-center text-body-sm text-content-secondary">
        New to ContractIQ?{' '}
        <Link href="/signup" className="font-medium text-brand hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  )
}
