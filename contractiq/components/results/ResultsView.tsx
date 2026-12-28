'use client'

import { useCallback, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChatPanel } from '@/components/chat/ChatPanel'
import { DisclaimerBanner } from '@/components/shared/DisclaimerBanner'
import { Tabs } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/Toast'
import type { ViewerTarget } from '@/components/viewer/types'
import { DocumentPane } from '@/components/viewer/DocumentPane'
import { useKeyTerms } from '@/hooks/useKeyTerms'
import { useProcessContract } from '@/hooks/useProcessContract'
import { effectiveStatus } from '@/lib/utils/contract-status'
import { cn } from '@/lib/utils/cn'
import type { ChatMessage, ContractDetail, Feedback, KeyTerm } from '@/types/domain'
import { KeyTermsPanel } from './KeyTermsPanel'
import { ProcessingState } from './ProcessingState'
import { ReRunDialog } from './ReRunDialog'
import { ResultsHeader } from './ResultsHeader'
import { TypeMismatchBanner } from './TypeMismatchBanner'

type SideTab = 'terms' | 'chat'
type MobilePane = 'document' | 'terms' | 'chat'

const DESKTOP_QUERY = '(min-width: 1024px)'
const CHAT_HINT = 'Available after analysis completes'

export function ResultsView({
  contract,
  keyTerms,
  signedUrl,
  contractText,
  initialMessages,
  initialFeedback,
}: {
  contract: ContractDetail
  keyTerms: KeyTerm[]
  signedUrl: string | null
  contractText: string
  initialMessages: ChatMessage[]
  initialFeedback: Feedback | null
}) {
  const router = useRouter()
  const { show } = useToast()
  const status = effectiveStatus(contract)
  const [activeTab, setActiveTab] = useState<SideTab>('terms')
  const [mobilePane, setMobilePane] = useState<MobilePane>('terms')
  const [target, setTarget] = useState<ViewerTarget | null>(null)
  const [rerunOpen, setRerunOpen] = useState(false)
  const [rerunning, setRerunning] = useState(false)

  const onNotFound = useCallback(() => {
    show({ tone: 'danger', message: 'This contract no longer exists.' })
    router.replace('/dashboard')
  }, [router, show])

  const { terms, pendingIds, updateValue } = useKeyTerms(keyTerms, { onNotFound })
  const processing = useProcessContract(contract.id, { onDone: 'refresh' })

  const navigateTo = useCallback((page: number, highlight: string | null) => {
    setTarget({ page, highlight, nonce: Date.now() })
    if (typeof window !== 'undefined' && !window.matchMedia(DESKTOP_QUERY).matches) setMobilePane('document')
  }, [])

  function startRerun() {
    setRerunning(true)
    setActiveTab('terms')
    setMobilePane('terms')
    void processing.run([])
  }

  const completed = status === 'completed'
  const showProcessing = rerunning || processing.state === 'processing' || status === 'processing' || status === 'error'
  const chatEnabled = completed && !rerunning

  const termsBody = showProcessing ? (
    status === 'error' && !rerunning && processing.state === 'idle' ? (
      <ProcessingState
        processing={{
          ...processing,
          state: 'error',
          error: { code: contract.error_message ?? 'AI_UNAVAILABLE', message: '' },
        }}
        pollOnMount={false}
      />
    ) : (
      <ProcessingState processing={processing} pollOnMount={status === 'processing' && !rerunning} />
    )
  ) : (
    <KeyTermsPanel
      terms={terms}
      contractType={contract.contract_type}
      pendingIds={pendingIds}
      onNavigate={navigateTo}
      onSave={updateValue}
      onReRun={() => setRerunOpen(true)}
    />
  )

  const chatBody = (
    <ChatPanel
      contractId={contract.id}
      initialMessages={initialMessages}
      pageCount={contract.page_count}
      enabled={chatEnabled}
      onNavigate={(page) => navigateTo(page, null)}
      onNotFound={onNotFound}
    />
  )

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col">
      <ResultsHeader
        contract={contract}
        status={rerunning || processing.state === 'processing' ? 'processing' : status}
        feedback={initialFeedback}
        rerunDisabled={processing.state === 'processing'}
        onReRun={() => setRerunOpen(true)}
        onDeleted={() => {
          router.replace('/dashboard')
          router.refresh()
        }}
      />
      <div className="flex shrink-0 flex-col gap-2 px-4 pt-3">
        <DisclaimerBanner />
        <TypeMismatchBanner detected={contract.detected_type} selected={contract.contract_type} />
      </div>

      <div className="px-4 pt-3 lg:hidden">
        <Tabs<MobilePane>
          label="Results view"
          idPrefix="results-mobile"
          value={mobilePane}
          onChange={setMobilePane}
          tabs={[
            { id: 'document', label: 'Document' },
            { id: 'terms', label: 'Key Terms' },
            { id: 'chat', label: 'Chat', disabled: !chatEnabled, hint: CHAT_HINT },
          ]}
        />
      </div>

      <div className="mt-3 grid min-h-0 flex-1 border-t border-line lg:grid-cols-[minmax(0,1fr)_clamp(380px,40vw,520px)]">
        <section
          aria-label="Document"
          className={cn('min-h-0 min-w-0', mobilePane === 'document' ? 'flex flex-col' : 'hidden', 'lg:flex lg:flex-col')}
        >
          <DocumentPane
            contractId={contract.id}
            signedUrl={signedUrl}
            contractText={contractText}
            pageCount={contract.page_count}
            fileName={contract.original_filename}
            target={target}
          />
        </section>

        <section
          aria-label="Analysis"
          className={cn(
            'min-h-0 min-w-0 flex-col bg-surface-card lg:flex lg:border-l lg:border-line',
            mobilePane === 'document' ? 'hidden' : 'flex',
          )}
        >
          <div className="hidden px-4 lg:block">
            <Tabs<SideTab>
              label="Analysis panels"
              idPrefix="results-side"
              value={activeTab}
              onChange={setActiveTab}
              tabs={[
                { id: 'terms', label: 'Key Terms' },
                { id: 'chat', label: 'Chat', disabled: !chatEnabled, hint: CHAT_HINT },
              ]}
            />
          </div>
          <div
            role="tabpanel"
            id="results-side-panel-terms"
            aria-labelledby="results-side-terms"
            className={cn(
              'min-h-0 flex-1 overflow-auto',
              mobilePane === 'terms' ? 'block' : 'hidden',
              activeTab === 'terms' ? 'lg:block' : 'lg:hidden',
            )}
          >
            {termsBody}
          </div>
          <div
            role="tabpanel"
            id="results-side-panel-chat"
            aria-labelledby="results-side-chat"
            className={cn(
              'min-h-0 flex-1 flex-col',
              mobilePane === 'chat' ? 'flex' : 'hidden',
              activeTab === 'chat' ? 'lg:flex' : 'lg:hidden',
            )}
          >
            {chatBody}
          </div>
        </section>
      </div>

      <ReRunDialog open={rerunOpen} onClose={() => setRerunOpen(false)} onConfirm={startRerun} />
    </div>
  )
}
