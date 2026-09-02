'use client'
import { cn, PRIORITY_COLOR, STATUS_COLOR } from '@/lib/utils'
import type { Priority, IssueStatus } from '@/types'

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold border tracking-wide', PRIORITY_COLOR[priority])}>
      <span className={cn('w-1.5 h-1.5 rounded-full', {
        'bg-red-400': priority === 'CRITICAL',
        'bg-orange-400': priority === 'HIGH',
        'bg-yellow-400': priority === 'MEDIUM',
        'bg-green-400': priority === 'LOW',
      })} />
      {priority}
    </span>
  )
}

export function StatusBadge({ status }: { status: IssueStatus }) {
  const labels: Record<IssueStatus, string> = {
    candidate: 'AWAITING REVIEW',
    verified: 'VERIFIED',
    rejected: 'REJECTED',
    merged: 'MERGED',
  }
  return (
    <span className={cn('inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold border tracking-wide', STATUS_COLOR[status])}>
      {labels[status]}
    </span>
  )
}

export function SeverityDot({ severity }: { severity: number }) {
  const colors = ['', 'bg-green-400', 'bg-lime-400', 'bg-yellow-400', 'bg-orange-400', 'bg-red-500']
  return (
    <span className="flex items-center gap-1">
      {Array.from({ length: 5 }).map((_, i) => (
        <span key={i} className={cn('w-1.5 h-1.5 rounded-full', i < severity ? colors[severity] : 'bg-slate-700')} />
      ))}
    </span>
  )
}
