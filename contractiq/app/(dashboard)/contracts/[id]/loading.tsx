import { Skeleton } from '@/components/ui/Skeleton'

export default function ContractLoading() {
  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col" aria-busy="true" aria-label="Loading contract">
      <div className="flex items-center gap-3 border-b border-line bg-surface-card px-4 py-3">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-6 w-64" />
        <Skeleton className="ml-auto h-8 w-40" />
      </div>
      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_clamp(380px,40vw,520px)]">
        <div className="hidden bg-surface-subtle p-6 lg:block">
          <Skeleton className="h-full w-full" />
        </div>
        <div className="flex flex-col gap-3 border-l border-line bg-surface-card p-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      </div>
    </div>
  )
}
