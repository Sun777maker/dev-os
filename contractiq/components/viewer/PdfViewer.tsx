'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'
import 'react-pdf/dist/Page/TextLayer.css'
import { Skeleton } from '@/components/ui/Skeleton'
import { cn } from '@/lib/utils/cn'
import { buildTextRenderer } from '@/lib/viewer/highlight'
import type { ViewerTarget } from './types'
import { useCurrentPage, useScrollToTarget } from './useScrollToTarget'

pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.js', import.meta.url).toString()

// Disables pdf.js eval-based font rendering (mitigates malicious-PDF script execution).
const PDF_OPTIONS = { isEvalSupported: false }
const LETTER_WIDTH_PX = 816
const PAGE_RATIO = 1.294

export interface PdfViewerProps {
  url: string
  scale: number
  fitWidth: boolean
  containerWidth: number
  target: ViewerTarget | null
  scrollRoot: RefObject<HTMLDivElement>
  onPageCount: (n: number) => void
  onCurrentPage: (n: number) => void
  onLoadError: (e: Error) => void
}

export default function PdfViewer({
  url,
  scale,
  fitWidth,
  containerWidth,
  target,
  scrollRoot,
  onPageCount,
  onCurrentPage,
  onLoadError,
}: PdfViewerProps) {
  const [numPages, setNumPages] = useState(0)
  const [visible, setVisible] = useState<Set<number>>(() => new Set([1, 2]))
  const heights = useRef(new Map<number, number>())
  const failed = useRef(false)

  const width = Math.max(240, Math.round(fitWidth ? containerWidth - 48 : LETTER_WIDTH_PX * scale))
  const renderer = useMemo(() => buildTextRenderer(target?.highlight ?? null), [target])

  useEffect(() => {
    failed.current = false
    setNumPages(0)
  }, [url])

  // Lazy rendering: pages near the viewport render; others keep a sized placeholder.
  useEffect(() => {
    const root = scrollRoot.current
    if (!root || numPages === 0) return
    const observer = new IntersectionObserver(
      (entries) => {
        setVisible((prev) => {
          let changed = false
          const next = new Set(prev)
          for (const entry of entries) {
            const n = Number((entry.target as HTMLElement).dataset.page)
            if (entry.isIntersecting && !next.has(n)) {
              next.add(n)
              changed = true
            }
          }
          return changed ? next : prev
        })
      },
      { root, rootMargin: '200% 0px' },
    )
    root.querySelectorAll('[data-pdf-page]').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [numPages, scrollRoot])

  useCurrentPage(scrollRoot, '[data-pdf-page]', [numPages], onCurrentPage)

  // Make sure the target page is rendered before scrolling to it.
  useEffect(() => {
    if (!target || numPages === 0) return
    const page = Math.min(Math.max(1, target.page), numPages)
    setVisible((prev) => (prev.has(page) ? prev : new Set(prev).add(page)))
  }, [target, numPages])

  const flashPage = useScrollToTarget(target, 'pdf-page-', numPages, numPages > 0, scrollRoot)

  const fail = useCallback(
    (err: Error) => {
      if (failed.current) return
      failed.current = true
      onLoadError(err)
    },
    [onLoadError],
  )

  return (
    <Document
      file={url}
      options={PDF_OPTIONS}
      onLoadSuccess={({ numPages: n }) => {
        setNumPages(n)
        onPageCount(n)
      }}
      onLoadError={fail}
      onSourceError={fail}
      loading={<Skeleton className="mx-auto my-4 h-[80vh] max-w-3xl" />}
      error={null}
      className="py-2"
    >
      {Array.from({ length: numPages }, (_, i) => {
        const n = i + 1
        const placeholderHeight = heights.current.get(n) ?? Math.round(width * PAGE_RATIO)
        return (
          <div
            key={n}
            id={`pdf-page-${n}`}
            data-page={n}
            data-pdf-page
            aria-label={`Page ${n}`}
            className={cn(
              'mx-auto my-4 w-fit scroll-mt-4 border border-line bg-surface-card shadow-xs transition-shadow duration-panel',
              flashPage === n && 'ring-2 ring-brand',
            )}
            ref={(el) => {
              if (el && visible.has(n) && el.offsetHeight > 0) heights.current.set(n, el.offsetHeight)
            }}
          >
            {visible.has(n) ? (
              <Page
                pageNumber={n}
                width={width}
                renderAnnotationLayer={false}
                renderTextLayer
                customTextRenderer={target && n === Math.min(target.page, numPages) ? renderer : undefined}
                onRenderError={fail}
                onLoadError={fail}
                loading={<div style={{ width, height: placeholderHeight }} className="bg-surface-card" />}
              />
            ) : (
              <div style={{ width, height: placeholderHeight }} aria-hidden />
            )}
          </div>
        )
      })}
    </Document>
  )
}
