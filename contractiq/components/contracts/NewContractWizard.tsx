'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, FileText, Play, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { useProcessContract } from '@/hooks/useProcessContract'
import { useUpload } from '@/hooks/useUpload'
import { cn } from '@/lib/utils/cn'
import type { ContractType } from '@/types/domain'
import { ContractTypeSelect } from './ContractTypeSelect'
import { ProcessError } from './ProcessError'
import { ProcessingProgress } from './ProcessingProgress'
import { TermPreviewCard } from './TermPreviewCard'
import { UploadDropzone } from './UploadDropzone'
import { UploadProgress } from './UploadProgress'

type Step = 'upload' | 'preview' | 'processing'

export interface WizardContract {
  id: string
  name: string
  page_count: number
  word_count: number
}

const STEP_LABELS: { id: Step; label: string }[] = [
  { id: 'upload', label: 'Upload' },
  { id: 'preview', label: 'Choose terms' },
  { id: 'processing', label: 'Analyse' },
]

export function NewContractWizard({
  initialContract,
  initialType,
}: {
  initialContract: WizardContract | null
  initialType: ContractType | null
}) {
  const [step, setStep] = useState<Step>(initialContract ? 'preview' : 'upload')
  const [contractType, setContractType] = useState<ContractType | null>(initialType)
  const [contract, setContract] = useState<WizardContract | null>(initialContract)
  const [customTerms, setCustomTerms] = useState<string[]>([])
  const upload = useUpload()

  useEffect(() => {
    if (upload.state === 'done' && upload.contract) {
      setContract({
        id: upload.contract.id,
        name: upload.contract.name,
        page_count: upload.contract.page_count,
        word_count: upload.contract.word_count,
      })
      setStep('preview')
    }
  }, [upload.state, upload.contract])

  function replaceFile() {
    upload.reset()
    setContract(null)
    setStep('upload')
  }

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex flex-wrap items-center gap-2 text-body-sm" aria-label="Progress">
        {STEP_LABELS.map((s, i) => {
          const current = s.id === step
          return (
            <li key={s.id} className="flex items-center gap-2">
              {i > 0 ? (
                <span aria-hidden className="text-content-disabled">
                  ·
                </span>
              ) : null}
              <span
                aria-current={current ? 'step' : undefined}
                className={cn(current ? 'font-medium text-brand' : 'text-content-secondary')}
              >
                {i + 1} {s.label}
              </span>
            </li>
          )
        })}
      </ol>

      {step === 'upload' ? (
        <UploadStep
          contractType={contractType}
          onTypeChange={setContractType}
          customTerms={customTerms}
          upload={upload}
        />
      ) : null}

      {step !== 'upload' && contract && contractType ? (
        <PreviewAndProcess
          key={contract.id}
          contract={contract}
          contractType={contractType}
          customTerms={customTerms}
          setCustomTerms={setCustomTerms}
          step={step}
          setStep={setStep}
          onReplaceFile={replaceFile}
        />
      ) : null}
    </div>
  )
}

function UploadStep({
  contractType,
  onTypeChange,
  customTerms,
  upload,
}: {
  contractType: ContractType | null
  onTypeChange: (t: ContractType) => void
  customTerms: string[]
  upload: ReturnType<typeof useUpload>
}) {
  const busy = upload.state === 'uploading' || upload.state === 'extracting'
  return (
    <>
      <Card className="flex flex-col gap-6 p-6">
        <ContractTypeSelect value={contractType} onChange={onTypeChange} disabled={busy} />
        {upload.file && upload.state !== 'idle' ? (
          <UploadProgress
            file={upload.file}
            state={upload.state}
            error={upload.error}
            onRetry={() => {
              if (upload.file && contractType) void upload.upload(upload.file, contractType)
            }}
            onChooseAnother={upload.reset}
          />
        ) : (
          <UploadDropzone
            disabled={!contractType}
            onFile={(file) => {
              if (contractType) void upload.upload(file, contractType)
            }}
          />
        )}
      </Card>
      {contractType ? (
        <TermPreviewCard
          contractType={contractType}
          customTerms={customTerms}
          editable={false}
          onAdd={() => undefined}
          onRemove={() => undefined}
        />
      ) : null}
    </>
  )
}

function PreviewAndProcess({
  contract,
  contractType,
  customTerms,
  setCustomTerms,
  step,
  setStep,
  onReplaceFile,
}: {
  contract: WizardContract
  contractType: ContractType
  customTerms: string[]
  setCustomTerms: (fn: (prev: string[]) => string[]) => void
  step: Step
  setStep: (s: Step) => void
  onReplaceFile: () => void
}) {
  const processing = useProcessContract(contract.id)

  function start() {
    setStep('processing')
    void processing.run(customTerms)
  }

  return (
    <>
      <Card className="flex items-center gap-3 p-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-button bg-surface-subtle text-content-secondary">
          <FileText size={20} strokeWidth={1.75} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-body-lg text-content-primary" title={contract.name}>
            {contract.name}
          </p>
          <p className="text-body-sm tabular-nums text-content-secondary">
            {contract.page_count} {contract.page_count === 1 ? 'page' : 'pages'} · {contract.word_count.toLocaleString('en-US')}{' '}
            words extracted
          </p>
        </div>
        <Badge tone="success" icon={<CheckCircle2 size={14} strokeWidth={1.75} aria-hidden />}>
          Text extracted
        </Badge>
        <Badge tone="neutral">{contractType}</Badge>
      </Card>

      {step === 'preview' ? (
        <>
          <TermPreviewCard
            contractType={contractType}
            customTerms={customTerms}
            editable
            onAdd={(t) => setCustomTerms((prev) => [...prev, t])}
            onRemove={(t) => setCustomTerms((prev) => prev.filter((x) => x !== t))}
          />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              size="lg"
              icon={<RefreshCw size={16} strokeWidth={1.75} aria-hidden />}
              onClick={onReplaceFile}
            >
              Replace file
            </Button>
            <Button size="lg" icon={<Play size={16} strokeWidth={1.75} aria-hidden />} onClick={start}>
              Process Contract
            </Button>
          </div>
        </>
      ) : processing.state === 'error' && processing.error ? (
        <ProcessError error={processing.error} onRetry={() => void processing.run(customTerms)} />
      ) : (
        <ProcessingProgress step={processing.step === 1 ? 2 : processing.step} />
      )}
    </>
  )
}
