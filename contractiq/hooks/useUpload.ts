'use client'

import { useCallback, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { apiFetch, ClientApiError } from '@/lib/utils/api-client'
import { friendlyMessage } from '@/lib/utils/error-messages'
import type { ContractType } from '@/types/domain'

export type UploadState = 'idle' | 'uploading' | 'extracting' | 'done' | 'error'

export interface UploadedContract {
  id: string
  name: string
  contract_type: ContractType
  status: string
  page_count: number
  word_count: number
  token_estimate: number
  has_file: boolean
}

interface UploadUrlResponse {
  contract_id: string
  upload_path: string
  token: string
}

export function useUpload() {
  const [state, setState] = useState<UploadState>('idle')
  const [error, setError] = useState<{ code: string; message: string } | undefined>()
  const [contract, setContract] = useState<UploadedContract | undefined>()
  const [file, setFile] = useState<File | undefined>()
  const busy = useRef(false)

  const upload = useCallback(async (nextFile: File, type: ContractType) => {
    if (busy.current) return
    busy.current = true
    setFile(nextFile)
    setError(undefined)
    setContract(undefined)
    setState('uploading')
    try {
      const target = await apiFetch<UploadUrlResponse>('/api/contracts/upload-url', {
        method: 'POST',
        body: JSON.stringify({ filename: nextFile.name, size_bytes: nextFile.size, contract_type: type }),
      })

      const { error: storageError } = await createClient()
        .storage.from('contracts')
        .uploadToSignedUrl(target.upload_path, target.token, nextFile, { contentType: 'application/pdf' })
      if (storageError) {
        throw new ClientApiError('INTERNAL_ERROR', 'Upload failed. Check your connection and try again.', 0)
      }

      setState('extracting')
      const res = await apiFetch<{ contract: UploadedContract }>('/api/contracts/upload', {
        method: 'POST',
        body: JSON.stringify({
          contract_id: target.contract_id,
          upload_path: target.upload_path,
          contract_type: type,
          original_filename: nextFile.name,
        }),
      })
      setContract(res.contract)
      setState('done')
    } catch (err) {
      const code = err instanceof ClientApiError ? err.code : 'INTERNAL_ERROR'
      const message = err instanceof ClientApiError ? err.message : friendlyMessage('INTERNAL_ERROR')
      setError({ code, message })
      setState('error')
    } finally {
      busy.current = false
    }
  }, [])

  const reset = useCallback(() => {
    setState('idle')
    setError(undefined)
    setContract(undefined)
    setFile(undefined)
  }, [])

  return { state, error, contract, file, fileName: file?.name, upload, reset }
}
