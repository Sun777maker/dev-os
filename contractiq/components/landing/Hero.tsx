import { CtaLinks } from './CtaLinks'
import { ProductPreview } from './ProductPreview'

export function Hero({ signedIn }: { signedIn: boolean }) {
  return (
    <section className="grid items-center gap-12 py-24 lg:grid-cols-2">
      <div className="flex flex-col gap-6">
        <h1 className="text-h2 text-content-primary md:text-h1">Understand any NDA or MSA in minutes</h1>
        <p className="text-body-lg text-content-secondary">
          Upload a contract and get every key term with page references, confidence scores and the exact source sentence —
          then ask follow-up questions grounded in the document.
        </p>
        <CtaLinks signedIn={signedIn} size="lg" />
        {!signedIn ? <p className="text-body-sm text-content-secondary">Free trial includes 5 contract analyses</p> : null}
      </div>
      <ProductPreview />
    </section>
  )
}
