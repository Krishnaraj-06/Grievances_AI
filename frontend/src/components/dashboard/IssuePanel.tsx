'use client'
import { useState, useEffect } from 'react'
import { CheckCircle, XCircle, GitMerge, AlertTriangle, ChevronDown, ChevronUp, ExternalLink, Clock, MapPin, Users, Zap } from 'lucide-react'
import { PriorityBadge, StatusBadge, SeverityDot } from '@/components/ui/Badge'
import { ConfidenceBar, SignalBar } from '@/components/ui/ConfidenceBar'
import { api } from '@/lib/api'
import { timeAgo, pct } from '@/lib/utils'
import type { CandidateIssue } from '@/types'

interface IssuePanelProps {
  issueId: string | null
  onAction: () => void
}

export default function IssuePanel({ issueId, onAction }: IssuePanelProps) {
  const [issue, setIssue] = useState<CandidateIssue | null>(null)
  const [loading, setLoading] = useState(false)
  const [showComplaints, setShowComplaints] = useState(false)
  const [showEvidence, setShowEvidence] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)

  useEffect(() => {
    if (!issueId) { setIssue(null); return }
    setLoading(true)
    api.getIssue(issueId).then((d: any) => { setIssue(d); setLoading(false) }).catch(() => setLoading(false))
  }, [issueId])

  const doAction = async (action: string, reason?: string) => {
    if (!issue) return
    setActionLoading(true)
    try {
      await api.authorityAction(issue.id, { action, reason, officer: 'Officer' })
      const updated: any = await api.getIssue(issue.id)
      setIssue(updated)
      onAction()
    } finally {
      setActionLoading(false)
    }
  }

  if (!issueId) return (
    <div className="flex flex-col items-center justify-center h-full text-slate-600 gap-3 p-8">
      <MapPin size={32} className="opacity-30" />
      <p className="text-sm text-center">Select an issue on the map or from the list to view intelligence</p>
    </div>
  )

  if (loading) return (
    <div className="flex items-center justify-center h-full">
      <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )

  if (!issue) return null

  const ev = issue.evidence || {}
  const signals = ev.latest_signals

  return (
    <div className="flex flex-col h-full overflow-y-auto animate-fade-in">
      {/* Header */}
      <div className="p-4 border-b border-[#1e2d45] space-y-2">
        <div className="flex items-start justify-between gap-2">
          <PriorityBadge priority={issue.priority} />
          <StatusBadge status={issue.status} />
        </div>
        <h2 className="text-base font-semibold text-slate-100 leading-snug">{issue.title}</h2>
        {issue.location_name && (
          <div className="flex items-center gap-1 text-xs text-slate-500">
            <MapPin size={11} /> {issue.location_name}
          </div>
        )}
      </div>

      {/* Key metrics */}
      <div className="p-4 grid grid-cols-2 gap-3 border-b border-[#1e2d45]">
        <div className="bg-[#111827] rounded-lg p-3">
          <div className="text-xs text-slate-500 mb-1">AI Confidence</div>
          <ConfidenceBar value={issue.confidence} showPct size="sm" />
          <div className="text-xs text-slate-600 mt-1">Multi-signal fusion</div>
        </div>
        <div className="bg-[#111827] rounded-lg p-3">
          <div className="text-xs text-slate-500 mb-1">Impact Score</div>
          <div className="text-xl font-bold text-slate-100">{Math.round(issue.impact_score)}<span className="text-xs text-slate-500">/100</span></div>
        </div>
        <div className="bg-[#111827] rounded-lg p-3 flex items-center gap-2">
          <Users size={14} className="text-blue-400" />
          <div>
            <div className="text-lg font-bold text-slate-100">{issue.complaint_count}</div>
            <div className="text-xs text-slate-500">complaints</div>
          </div>
        </div>
        <div className="bg-[#111827] rounded-lg p-3 flex items-center gap-2">
          <Clock size={14} className="text-purple-400" />
          <div>
            <div className="text-lg font-bold text-slate-100">{issue.temporal_span_days.toFixed(1)}</div>
            <div className="text-xs text-slate-500">day span</div>
          </div>
        </div>
      </div>

      {/* Department */}
      <div className="px-4 py-3 border-b border-[#1e2d45] flex items-center justify-between">
        <span className="text-xs text-slate-500">Department</span>
        <span className="text-xs font-medium text-blue-400 bg-blue-400/10 px-2 py-0.5 rounded">{issue.department || '—'}</span>
      </div>

      {/* Evidence section */}
      <div className="border-b border-[#1e2d45]">
        <button
          onClick={() => setShowEvidence(v => !v)}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-400 hover:text-slate-200 transition-colors"
        >
          WHY WERE THESE GROUPED?
          {showEvidence ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
        {showEvidence && signals && (
          <div className="px-4 pb-4 space-y-3 animate-slide-up">
            <SignalBar label="Semantic Similarity" value={signals.semantic} weight={0.40} />
            <SignalBar label="Spatial Proximity" value={signals.spatial} weight={0.25} />
            <SignalBar label="Category Match" value={signals.category} weight={0.15} />
            <SignalBar label="Temporal Relevance" value={signals.temporal} weight={0.10} />
            <SignalBar label="Entity Overlap" value={signals.entity} weight={0.10} />

            {ev.spatial_note && (
              <div className="flex items-start gap-2 text-xs text-slate-400 bg-slate-800/40 rounded p-2">
                <MapPin size={11} className="mt-0.5 shrink-0 text-blue-400" />
                {ev.spatial_note}
              </div>
            )}
            {ev.temporal_note && (
              <div className="flex items-start gap-2 text-xs text-slate-400 bg-slate-800/40 rounded p-2">
                <Clock size={11} className="mt-0.5 shrink-0 text-purple-400" />
                {ev.temporal_note}
              </div>
            )}
            {ev.warnings && ev.warnings.length > 0 && ev.warnings.map((w, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-yellow-400/80 bg-yellow-400/5 rounded p-2">
                <AlertTriangle size={11} className="mt-0.5 shrink-0" />
                {w}
              </div>
            ))}
            {ev.ai_note && (
              <p className="text-xs text-slate-600 italic">{ev.ai_note}</p>
            )}
          </div>
        )}
      </div>

      {/* Source complaints */}
      <div className="border-b border-[#1e2d45]">
        <button
          onClick={() => setShowComplaints(v => !v)}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-400 hover:text-slate-200 transition-colors"
        >
          SOURCE COMPLAINTS ({issue.complaints?.length || issue.complaint_count})
          {showComplaints ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
        {showComplaints && issue.complaints && (
          <div className="px-4 pb-4 space-y-2 animate-slide-up max-h-64 overflow-y-auto">
            {issue.complaints.map(c => (
              <div key={c.id} className="bg-[#111827] rounded-lg p-3 space-y-1.5">
                <p className="text-xs text-slate-300 leading-relaxed">{c.original_text}</p>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-slate-600 font-mono">{c.language?.toUpperCase()}</span>
                  {c.location_name && <span className="text-xs text-slate-600">· {c.location_name}</span>}
                  <span className="text-xs text-slate-600">· {timeAgo(c.created_at)}</span>
                  {c.relationship_score && (
                    <span className="text-xs text-blue-400 ml-auto">{pct(c.relationship_score)} match</span>
                  )}
                </div>
                {c.signal_breakdown && (
                  <div className="flex gap-2 text-xs text-slate-600 flex-wrap">
                    <span>sem:{pct(c.signal_breakdown.semantic)}</span>
                    <span>spa:{pct(c.signal_breakdown.spatial)}</span>
                    <span>cat:{pct(c.signal_breakdown.category)}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Authority actions */}
      {issue.status === 'candidate' && (
        <div className="p-4 space-y-2">
          <div className="text-xs font-semibold text-slate-500 mb-3">AUTHORITY ACTIONS</div>
          <button
            onClick={() => doAction('confirm')}
            disabled={actionLoading}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-green-500/10 border border-green-500/30 text-green-400 text-sm font-semibold hover:bg-green-500/20 transition-colors disabled:opacity-50"
          >
            <CheckCircle size={15} /> VERIFY ISSUE
          </button>
          <button
            onClick={() => doAction('reject', 'Insufficient evidence')}
            disabled={actionLoading}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm font-semibold hover:bg-red-500/20 transition-colors disabled:opacity-50"
          >
            <XCircle size={15} /> REJECT
          </button>
          <a
            href={`/issues/${issue.id}`}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-slate-800 border border-[#1e2d45] text-slate-400 text-sm font-semibold hover:border-blue-500/30 transition-colors"
          >
            <ExternalLink size={15} /> FULL DETAIL
          </a>
        </div>
      )}

      {issue.status !== 'candidate' && (
        <div className="p-4">
          <a
            href={`/issues/${issue.id}`}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-slate-800 border border-[#1e2d45] text-slate-400 text-sm font-semibold hover:border-blue-500/30 transition-colors"
          >
            <ExternalLink size={15} /> VIEW FULL DETAIL
          </a>
        </div>
      )}

      {/* Audit trail */}
      {issue.audit_trail && issue.audit_trail.length > 0 && (
        <div className="px-4 pb-4 space-y-1">
          <div className="text-xs font-semibold text-slate-600 mb-2">AUDIT TRAIL</div>
          {issue.audit_trail.map((a, i) => (
            <div key={i} className="text-xs text-slate-600 flex items-center gap-2">
              <span className="text-slate-500 font-medium">{a.action.toUpperCase()}</span>
              <span>by {a.officer}</span>
              <span className="ml-auto">{timeAgo(a.created_at)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
