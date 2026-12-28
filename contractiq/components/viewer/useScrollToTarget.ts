'use client'

import { useEffect, useState, type RefObject } from 'react'
import type { ViewerTarget } from './types'

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Scrolls the element `${idPrefix}${page}` into view on each new target and flashes it for 1200 ms. */
export function useScrollToTarget(
  target: ViewerTarget | null,
  idPrefix: string,
  pageCount: number,
  ready: boolean,
  scrollRoot: RefObject<HTMLDivElement>,
): number | null {
  const [flashPage, setFlashPage] = useState<number | null>(null)

  useEffect(() => {
    if (!target || !ready || pageCount < 1) return
    const page = Math.min(Math.max(1, target.page), pageCount)
    const el = scrollRoot.current?.querySelector<HTMLElement>(`#${idPrefix}${page}`)
    if (!el) return
    el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' })
    setFlashPage(page)
    const t = window.setTimeout(() => setFlashPage(null), 1200)
    return () => window.clearTimeout(t)
  }, [target, idPrefix, pageCount, ready, scrollRoot])

  return flashPage
}

/** Reports the most visible page (by intersection ratio) among elements with data-page. */
export function useCurrentPage(
  scrollRoot: RefObject<HTMLDivElement>,
  selector: string,
  deps: unknown[],
  onCurrentPage: (n: number) => void,
): void {
  useEffect(() => {
    const root = scrollRoot.current
    if (!root) return
    const ratios = new Map<number, number>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const n = Number((entry.target as HTMLElement).dataset.page)
          ratios.set(n, entry.intersectionRatio)
        }
        let best = 0
        let bestRatio = 0
        ratios.forEach((ratio, n) => {
          if (ratio > bestRatio) {
            best = n
            bestRatio = ratio
          }
        })
        if (best > 0) onCurrentPage(best)
      },
      { root, threshold: [0, 0.25, 0.5, 0.75, 1] },
    )
    root.querySelectorAll(selector).forEach((el) => observer.observe(el))
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
