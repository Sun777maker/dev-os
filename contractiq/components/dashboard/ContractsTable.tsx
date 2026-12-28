'use client'

import { useMemo, useState, type KeyboardEvent } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, ChevronsUpDown, Search } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { effectiveStatus } from '@/lib/utils/contract-status'
import { cn } from '@/lib/utils/cn'
import { formatDate, formatRelative } from '@/lib/utils/format'
import type { ContractListItem } from '@/types/domain'
import { ContractRowMenu } from './ContractRowMenu'
import { StatusBadge } from './StatusBadge'

type SortKey = 'name' | 'contract_type' | 'created_at'
type SortDir = 'asc' | 'desc'

function hrefFor(c: ContractListItem): string {
  return c.status === 'uploaded' ? `/contracts/new?resume=${c.id}` : `/contracts/${c.id}`
}

export function ContractsTable({ contracts }: { contracts: ContractListItem[] }) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('created_at')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = q ? contracts.filter((c) => c.name.toLowerCase().includes(q)) : contracts
    const sorted = [...filtered].sort((a, b) => {
      const av = a[sortKey]
      const bv = b[sortKey]
      const cmp = sortKey === 'created_at' ? Date.parse(av) - Date.parse(bv) : av.localeCompare(bv)
      return sortDir === 'asc' ? cmp : -cmp
    })
    return sorted
  }, [contracts, query, sortKey, sortDir])

  function toggleSort(key: SortKey) {
    if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setSortDir(key === 'created_at' ? 'desc' : 'asc')
    }
  }

  function open(c: ContractListItem) {
    router.push(hrefFor(c))
  }

  function onRowKey(e: KeyboardEvent<HTMLElement>, c: ContractListItem) {
    if (e.key === 'Enter') {
      e.preventDefault()
      open(c)
    }
  }

  return (
    <section aria-labelledby="contracts-heading" className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="contracts-heading" className="text-body-lg font-semibold text-content-primary">
          Your contracts
        </h2>
        <div className="flex items-center gap-3">
          <div className="relative w-full sm:w-72">
            <Search
              size={16}
              strokeWidth={1.75}
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-content-secondary"
            />
            <input
              type="search"
              aria-label="Search contracts"
              placeholder="Search by name"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-10 w-full rounded-input border border-line-strong bg-surface-card pl-9 pr-3 text-body-lg placeholder:text-content-disabled transition-colors duration-fast hover:border-content-disabled focus:border-brand"
            />
          </div>
          <p className="shrink-0 text-body-sm tabular-nums text-content-secondary" aria-live="polite">
            {rows.length} {rows.length === 1 ? 'contract' : 'contracts'}
          </p>
        </div>
      </div>

      {rows.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <p className="text-body-sm text-content-secondary">
            No contracts match &lsquo;<span className="text-content-primary">{query}</span>&rsquo;.
          </p>
          <Button variant="secondary" size="sm" onClick={() => setQuery('')}>
            Clear search
          </Button>
        </Card>
      ) : (
        <>
          <Card className="hidden overflow-hidden md:block">
            <table className="w-full table-fixed border-collapse">
              <thead className="bg-surface-subtle text-body-sm text-content-secondary">
                <tr>
                  <SortHeader label="Name" k="name" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                  <SortHeader label="Type" k="contract_type" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="w-28" />
                  <SortHeader label="Uploaded" k="created_at" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="w-40" />
                  <th scope="col" className="w-52 px-4 py-2 text-left font-normal">
                    Status
                  </th>
                  <th scope="col" className="w-14 px-4 py-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr
                    key={c.id}
                    tabIndex={0}
                    onClick={() => open(c)}
                    onKeyDown={(e) => onRowKey(e, c)}
                    className="cursor-pointer border-t border-line text-body-sm transition-colors duration-fast hover:bg-surface-subtle"
                  >
                    <td className="truncate px-4 py-3 text-body-lg text-content-primary" title={c.name}>
                      {c.name}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="neutral">{c.contract_type}</Badge>
                    </td>
                    <td className="px-4 py-3 text-content-secondary" title={formatDate(c.created_at)}>
                      {formatRelative(c.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={effectiveStatus(c)} />
                    </td>
                    <td className="px-2 py-3">
                      <ContractRowMenu contract={c} href={hrefFor(c)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <ul className="flex flex-col gap-2 md:hidden">
            {rows.map((c) => (
              <li key={c.id}>
                <Card className="flex items-start gap-3 p-4">
                  <div
                    role="link"
                    tabIndex={0}
                    onClick={() => open(c)}
                    onKeyDown={(e) => onRowKey(e, c)}
                    className="flex min-w-0 flex-1 cursor-pointer flex-col gap-2"
                  >
                    <p className="truncate text-body-lg text-content-primary" title={c.name}>
                      {c.name}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="neutral">{c.contract_type}</Badge>
                      <StatusBadge status={effectiveStatus(c)} />
                    </div>
                    <p className="text-body-sm text-content-secondary" title={formatDate(c.created_at)}>
                      Uploaded {formatRelative(c.created_at)}
                    </p>
                  </div>
                  <ContractRowMenu contract={c} href={hrefFor(c)} />
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

function SortHeader({
  label,
  k,
  sortKey,
  sortDir,
  onSort,
  className,
}: {
  label: string
  k: SortKey
  sortKey: SortKey
  sortDir: SortDir
  onSort: (k: SortKey) => void
  className?: string
}) {
  const active = sortKey === k
  const Icon = !active ? ChevronsUpDown : sortDir === 'asc' ? ArrowUp : ArrowDown
  return (
    <th
      scope="col"
      aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn('px-4 py-2 text-left font-normal', className)}
    >
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cn(
          '-mx-1 inline-flex items-center gap-1 rounded-badge px-1 py-0.5 transition-colors duration-fast hover:text-content-primary',
          active && 'text-content-primary',
        )}
      >
        {label}
        <Icon size={14} strokeWidth={1.75} aria-hidden />
      </button>
    </th>
  )
}
