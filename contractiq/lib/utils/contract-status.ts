import type { ContractStatus } from '@/types/domain'

export const STALE_PROCESSING_MS = 5 * 60_000

export function isStaleProcessing(c: { status: ContractStatus; updated_at?: string }): boolean {
  if (c.status !== 'processing' || !c.updated_at) return false
  return Date.now() - Date.parse(c.updated_at) >= STALE_PROCESSING_MS
}

/** 'processing' with updated_at older than 5 minutes is shown as 'error' (stale). */
export function effectiveStatus(c: { status: ContractStatus; updated_at?: string }): ContractStatus {
  return isStaleProcessing(c) ? 'error' : c.status
}
