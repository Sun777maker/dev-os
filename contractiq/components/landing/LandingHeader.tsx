import { Logo } from '@/components/shared/Logo'
import { CtaLinks } from './CtaLinks'

export function LandingHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="sticky top-0 z-30 h-16 border-b border-line bg-surface-card/90">
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-6 md:px-28">
        <Logo href="/" />
        <nav aria-label="Account">
          <CtaLinks signedIn={signedIn} />
        </nav>
      </div>
    </header>
  )
}
