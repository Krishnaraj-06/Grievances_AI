'use client'
import { cn, timeAgo } from '@/lib/utils'
import { PriorityBadge } from '@/components/ui/Badge'
import { ConfidenceBar } from '@/components/ui/ConfidenceBar'
import { MapPin, Users } from 'lucide-react'
import type { CandidateIssue } from '@/types'

interface IssueListProps {
  issues: CandidateIssue[]
  selectedId: string | null
  onSelect: (id: string) => void
  loading?: boolean
}

export default function IssueList({ issues, selectedId, onSelect, loading }: IssueListProps) {
  if (loading) return (
    <div className="flex items-center justify-center py-12">
      <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )

  return (
    <div className="space-y-1.5">
      {issues.map(issue => (
        <button
          key={issue.id}
          onClick={() => onSelect(issue.id)}
          className={cn(
            'w-full text-left p-3 rounded-xl border transition-all duration-150',
            selectedId === issue.id
              ? 'bg-blue-500/10 border-blue-500/40'
              : 'bg-[#1a2235] border-[#1e2d45] hover:border-blue-500/20 hover:bg-[#1e2a3d]'
          )}
        >
          <div className="flex items-start justify-between gap-2 mb-2">
            <PriorityBadge priority={issue.priority} />
            <span className="text-xs text-slate-600 shrink-0">{timeAgo(issue.updated_at)}</span>
          </div>
          <p className="text-sm font-medium text-slate-200 leading-snug mb-2 line-clamp-2">{issue.title}</p>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="flex items-center gap-1"><Users size={10} />{issue.complaint_count}</span>
            {issue.location_name && <span className="flex items-center gap-1 truncate"><MapPin size={10} />{issue.location_name}</span>}
          </div>
          <div className="mt-2">
            <ConfidenceBar value={issue.confidence} size="sm" showPct={false} />
          </div>
        </button>
      ))}
      {issues.length === 0 && (
        <div className="text-center py-8 text-slate-600 text-sm">No issues found</div>
      )}
    </div>
  )
}
