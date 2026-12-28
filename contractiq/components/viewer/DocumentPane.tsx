'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Alert } from '@/components/ui/Alert'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import { splitPages } from '@/lib/pdf/page-markers'
import { apiFetch } from '@/lib/utils/api-client'
import type { ViewerTarget } from './types'
import { TextViewer } from './TextViewer'
import { ViewerToolbar } from './ViewerToolbar'

const PdfViewer = dynamic(() => import('./PdfViewer'), {
  ssr: false,
  loading: () => <Skeleton className="m-6 h-[80vh]" />,
})

const LETTER_WIDTH_PX = 816

export function DocumentPane({
  contractId,
  signedUrl,
  contractText,
  pageCount: initialPageCount,
  fileName,
  target,
}: {
  contractId: string
  signedUrl: string | null
  contractText: string
  pageCount: number
  fileName: string
  target: ViewerTarget | null
}) {
  const { show } = useToast()
  const scrollRef = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<'pdf' | 'text'>(signedUrl ? 'pdf' : 'text')
  const [url, setUrl] = useState<string | null>(signedUrl)
  const [currentPage, setCurrentPage] = useState(1)
  const [pageCount, setPageCount] = useState(initialPageCount)
  const [scale, setScale] = useState(1)
  const [fitWidth, setFitWidth] = useState(true)
  const [containerWidth, setContainerWidth] = useState(800)
  const [localTarget, setLocalTarget] = useState<ViewerTarget | null>(target)
  const refreshedOnce = useRef(false)

  useEffect(() => {
    if (target) setLocalTarget(target)
  }, [target])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width
      if (w) setContainerWidth(w)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (mode === 'text') setPageCount(splitPages(contractText).length)
  }, [mode, contractText])

  const onLoadError = useCallback(async () => {
    if (!refreshedOnce.current) {
      refreshedOnce.current = true
      try {
        const res = await apiFetch<{ signed_url: string | null }>(`/api/contracts/${contractId}`)
        if (res.signed_url) {
          setUrl(res.signed_url)
          return
        }
      } catch {
        // Fall through to the text viewer.
      }
    }
    setMode('text')
    show({ tone: 'neutral', message: 'Showing extracted text — the PDF couldn\u2019t be displayed.' })
  }, [contractId, show])

  const effectiveScale = fitWidth ? Math.max(0.5, Math.min(2, (containerWidth - 48) / LETTER_WIDTH_PX)) : scale

  function zoom(delta: number) {
    const next = Math.min(2, Math.max(0.5, Math.round((effectiveScale + delta) * 4) / 4))
    setScale(next)
    setFitWidth(false)
  }

  function goTo(page: number) {
    const clamped = Math.min(Math.max(1, page), Math.max(1, pageCount))
    setLocalTarget({ page: clamped, highlight: null, nonce: Date.now() })
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface-subtle">
      <ViewerToolbar
        fileName={fileName}
        mode={mode}
        currentPage={currentPage}
        pageCount={Math.max(1, pageCount)}
        zoomPercent={Math.round(effectiveScale * 100)}
        fitWidth={fitWidth}
        url={url}
        onGoTo={goTo}
        onZoom={zoom}
        onFitWidth={() => setFitWidth(true)}
      />
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto">
        {mode === 'pdf' && url ? (
          <PdfViewer
            url={url}
            scale={scale}
            fitWidth={fitWidth}
            containerWidth={containerWidth}
            target={localTarget}
            scrollRoot={scrollRef}
            onPageCount={setPageCount}
            onCurrentPage={setCurrentPage}
            onLoadError={onLoadError}
          />
        ) : (
          <>
            <div className="mx-auto max-w-[720px] px-4 pt-4">
              <Alert tone="neutral">
                Showing extracted text (PDF preview unavailable).
                {url ? (
                  <>
                    {' '}
                    <a href={url} target="_blank" rel="noopener noreferrer" className="font-medium text-brand hover:underline">
                      Download PDF
                    </a>
                  </>
                ) : null}
              </Alert>
            </div>
            <TextViewer text={contractText} target={localTarget} scrollRoot={scrollRef} onCurrentPage={setCurrentPage} />
          </>
        )}
      </div>
    </div>
  )
}
