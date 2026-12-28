'use client'

import { useMemo, type RefObject } from 'react'
import { splitPages } from '@/lib/pdf/page-markers'
import { cn } from '@/lib/utils/cn'
import { findSentence } from '@/lib/viewer/highlight'
import type { ViewerTarget } from './types'
import { useCurrentPage, useScrollToTarget } from './useScrollToTarget'

export function TextViewer({
  text,
  target,
  scrollRoot,
  onCurrentPage,
}: {
  text: string
  target: ViewerTarget | null
  scrollRoot: RefObject<HTMLDivElement>
  onCurrentPage: (n: number) => void
}) {
  const pages = useMemo(() => splitPages(text), [text])
  const flashPage = useScrollToTarget(target, 'text-page-', pages.length, true, scrollRoot)
  useCurrentPage(scrollRoot, '[data-text-page]', [pages], onCurrentPage)
  const targetPage = target ? Math.min(Math.max(1, target.page), pages.length) : null

  return (
    <div className="px-4 py-2">
      {pages.map(({ page, text: pageText }) => {
        const range = targetPage === page && target?.highlight ? findSentence(pageText, target.highlight) : null
        return (
          <section
            key={page}
            id={`text-page-${page}`}
            data-page={page}
            data-text-page
            aria-label={`Page ${page}`}
            className={cn(
              'mx-auto my-4 max-w-[720px] scroll-mt-4 rounded-card border border-line bg-surface-card p-8 shadow-xs transition-shadow duration-panel',
              flashPage === page && 'ring-2 ring-brand',
            )}
          >
            <p className="mb-4 text-body-sm text-content-secondary">Page {page}</p>
            <p className="whitespace-pre-wrap break-words text-body-lg text-content-primary">
              {range ? (
                <>
                  {pageText.slice(0, range[0])}
                  <mark>{pageText.slice(range[0], range[1])}</mark>
                  {pageText.slice(range[1])}
                </>
              ) : (
                pageText
              )}
            </p>
          </section>
        )
      })}
    </div>
  )
}
