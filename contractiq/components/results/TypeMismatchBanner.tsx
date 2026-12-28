import { Alert } from '@/components/ui/Alert'
import type { ContractType, DetectedType } from '@/types/domain'

export function TypeMismatchBanner({ detected, selected }: { detected: DetectedType | null; selected: ContractType }) {
  if (!detected || detected === selected) return null
  return (
    <Alert tone="warning">
      {detected === 'OTHER'
        ? 'This may not be an NDA or MSA. Results may be incomplete.'
        : `This looks like an ${detected}, but you selected ${selected}. Some terms may be missing.`}
    </Alert>
  )
}
