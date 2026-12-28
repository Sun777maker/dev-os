import { Logo } from '@/components/shared/Logo'

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-surface-page px-4 py-12">
      <div className="flex w-full max-w-sm flex-col items-center gap-6">
        <Logo />
        <div className="w-full">{children}</div>
      </div>
    </main>
  )
}
