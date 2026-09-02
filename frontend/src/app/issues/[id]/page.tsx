'use client'
import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Header from '@/components/dashboard/Header'
import { PriorityBadge, StatusBadge, SeverityDot } from '@/components/ui/Badge'
import { ConfidenceBar, SignalBar } from '@/components/ui/ConfidenceBar'
import { api } from '@/lib/api'
import { timeAgo, pct } from '@/lib/utils'
import { CheckCircle, XCircle, GitMerge, AlertTriangle, MapPin, Users, Clock, ArrowLeft, Info } from 'lucide-react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import type { CandidateIssue, TimelinePoint } from '@/types'

export default function IssueDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [issue, setIssue] = useState<CandidateIssue | null>(null)
  const [timeline, setTimeline] = useState<TimelinePoint[]>([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<'evidence' | 'complaints' | 'audit'>('evidence')

  const load = async () => {
    const [iss, tl] = await Promise.all([
      api.getIssue(id) as Promise<CandidateIssue>,
      api.issueTimeline(id) as Promise<TimelinePoint[]>,
    ])
    setIssue(iss)
    setTimeline(tl)
    setLoading(false)
  }

  useEffect(() => { load() }, [id])

  const doAction = async (action: string, reason?: string) => {
    if (!issue) return
    setActionLoading(true)
    await api.authorityAction(issue.id, { action, reason, officer: 'Officer' })
    await load()
    setActionLoading(false)
  }

  if (loading) return (
    <div className="flex flex-col h-screen bg-[#0a0e1a]">
      <Header />
      <div className="flex-1 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    </div>
  )

  if (!issue) return null
  const ev = issue.evidence || {}
  const signals = ev.latest_signals

  return (
    <div className="flex flex-col h-screen bg-[#0a0e1a]">
      <Header />
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-5xl mx-auto p-6 space-y-6">
          {/* Back */}
          <button onClick={() => router.back()} className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300 transition-colors">
            <ArrowLeft size={13} /> Back
          </button>

          {/* Hero */}
          <div className="bg-[#1a2235] border border-[#1e2d45] rounded-2xl p-6">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <PriorityBadge priority={issue.priority} />
                  <StatusBadge status={issue.status} />
                  {issue.department && <span className="text-xs text-blue-400 bg-blue-400/10 px-2 py-0.5 rounded">{issue.department}</span>}
                </div>
                <h1 className="text-2xl font-bold text-slate-100">{issue.title}</h1>
                {issue.summary && <p className="text-slate-400 max-w-2xl">{issue.summary}</p>}
                <div className="flex items-center gap-4 text-sm text-slate-500 flex-wrap">
                  {issue.location_name && <span className="flex items-center gap-1"><MapPin size={13} />{issue.location_name}</span>}
                  <span className="flex items-center gap-1"><Users size={13} />{issue.complaint_count} complaints</span>
                  <span className="flex items-center gap-1"><Clock size={13} />{issue.temporal_span_days.toFixed(1)} day span</span>
                </div>
              </div>
              <div className="flex flex-col items-end gap-3">
                <div className="text-right">
                  <div className="text-3xl font-bold text-slate-100">{Math.round(issue.impact_score)}<span className="text-lg text-slate-500">/100</span></div>
                  <div className="text-xs text-slate-500">Impact Score</div>
                </div>
                <div className="w-40">
                  <ConfidenceBar value={issue.confidence} label="AI Confidence" />
                </div>
              </div>
            </div>

            {/* Authority actions */}
            {issue.status === 'candidate' && (
              <div className="flex gap-3 mt-6 pt-6 border-t border-[#1e2d45] flex-wrap">
                <button onClick={() => doAction('confirm')} disabled={actionLoading}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-green-500/10 border border-green-500/30 text-green-400 text-sm font-semibold hover:bg-green-500/20 transition-colors disabled:opacity-50">
                  <CheckCircle size={15} /> VERIFY ISSUE
                </button>
                <button onClick={() => doAction('reject', 'Insufficient evidence')} disabled={actionLoading}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm font-semibold hover:bg-red-500/20 transition-colors disabled:opacity-50">
                  <XCircle size={15} /> REJECT
                </button>
                <button onClick={() => doAction('note', 'Flagged for further review')} disabled={actionLoading}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 border border-[#1e2d45] text-slate-400 text-sm font-semibold hover:border-blue-500/30 transition-colors disabled:opacity-50">
                  <Info size={15} /> FLAG FOR REVIEW
                </button>
              </div>
            )}
          </div>

          {/* Timeline */}
          {timeline.length > 0 && (
            <div className="bg-[#1a2235] border border-[#1e2d45] rounded-2xl p-6">
              <h2 className="text-sm font-semibold text-slate-400 mb-4">ISSUE GROWTH TIMELINE</h2>
              <ResponsiveContainer width="100%" height={160}>
                <AreaChart data={timeline}>
                  <defs>
                    <linearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ background: '#1a2235', border: '1px solid #1e2d45', borderRadius: 8, fontSize: 12 }}
                    labelStyle={{ color: '#94a3b8' }}
                    itemStyle={{ color: '#3b82f6' }}
                  />
                  <Area type="monotone" dataKey="cumulative" stroke="#3b82f6" fill="url(#grad)" strokeWidth={2} name="Total Complaints" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Tabs */}
          <div className="bg-[#1a2235] border border-[#1e2d45] rounded-2xl overflow-hidden">
            <div className="flex border-b border-[#1e2d45]">
              {(['evidence', 'complaints', 'audit'] as const).map(tab => (
                <button key={tab} onClick={() => setActiveTab(tab)}
                  className={`px-6 py-3 text-xs font-semibold tracking-wider transition-colors ${activeTab === tab ? 'text-blue-400 border-b-2 border-blue-400 bg-blue-400/5' : 'text-slate-500 hover:text-slate-300'}`}>
                  {tab.toUpperCase()}
                </button>
              ))}
            </div>

            <div className="p-6">
              {/* Evidence tab */}
              {activeTab === 'evidence' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-500 mb-4">SIGNAL BREAKDOWN — WHY WERE THESE COMPLAINTS GROUPED?</h3>
                    {signals ? (
                      <div className="space-y-3 max-w-md">
                        <SignalBar label="Semantic Similarity (40%)" value={signals.semantic} weight={0.40} />
                        <SignalBar label="Spatial Proximity (25%)" value={signals.spatial} weight={0.25} />
                        <SignalBar label="Category Compatibility (15%)" value={signals.category} weight={0.15} />
                        <SignalBar label="Temporal Relevance (10%)" value={signals.temporal} weight={0.10} />
                        <SignalBar label="Entity Overlap (10%)" value={signals.entity} weight={0.10} />
                      </div>
                    ) : <p className="text-sm text-slate-500">Signal data not available for this issue.</p>}
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-sm">
                    {ev.spatial_note && (
                      <div className="bg-[#111827] rounded-xl p-4">
                        <div className="text-xs text-slate-500 mb-1 flex items-center gap-1"><MapPin size={11} /> Spatial</div>
                        <p className="text-slate-300">{ev.spatial_note}</p>
                      </div>
                    )}
                    {ev.temporal_note && (
                      <div className="bg-[#111827] rounded-xl p-4">
                        <div className="text-xs text-slate-500 mb-1 flex items-center gap-1"><Clock size={11} /> Temporal</div>
                        <p className="text-slate-300">{ev.temporal_note}</p>
                      </div>
                    )}
                  </div>

                  {ev.warnings && ev.warnings.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-500">WARNINGS</div>
                      {ev.warnings.map((w, i) => (
                        <div key={i} className="flex items-start gap-2 text-sm text-yellow-400/80 bg-yellow-400/5 border border-yellow-400/10 rounded-lg p-3">
                          <AlertTriangle size={14} className="mt-0.5 shrink-0" />{w}
                        </div>
                      ))}
                    </div>
                  )}

                  {ev.ai_note && (
                    <div className="flex items-start gap-2 text-sm text-slate-500 bg-slate-800/40 rounded-lg p-4 italic">
                      <Info size={14} className="mt-0.5 shrink-0 text-blue-400" />{ev.ai_note}
                    </div>
                  )}
                </div>
              )}

              {/* Complaints tab */}
              {activeTab === 'complaints' && (
                <div className="space-y-3">
                  {issue.complaints?.map(c => (
                    <div key={c.id} className="bg-[#111827] rounded-xl p-4 space-y-2">
                      <p className="text-sm text-slate-200 leading-relaxed">{c.original_text}</p>
                      <div className="flex items-center gap-3 flex-wrap text-xs text-slate-500">
                        <span className="font-mono bg-slate-800 px-1.5 py-0.5 rounded">{c.language?.toUpperCase()}</span>
                        {c.location_name && <span className="flex items-center gap-1"><MapPin size={10} />{c.location_name}</span>}
                        <span>{timeAgo(c.created_at)}</span>
                        <SeverityDot severity={c.severity} />
                        {c.relationship_score && (
                          <span className="ml-auto text-blue-400 font-medium">{pct(c.relationship_score)} match</span>
                        )}
                      </div>
                      {c.signal_breakdown && (
                        <div className="flex gap-3 text-xs text-slate-600 pt-1 border-t border-slate-800">
                          <span>sem: {pct(c.signal_breakdown.semantic)}</span>
                          <span>spatial: {pct(c.signal_breakdown.spatial)}</span>
                          <span>cat: {pct(c.signal_breakdown.category)}</span>
                          <span>temp: {pct(c.signal_breakdown.temporal)}</span>
                          {c.signal_breakdown.distance_m && <span>{c.signal_breakdown.distance_m.toFixed(0)}m away</span>}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Audit tab */}
              {activeTab === 'audit' && (
                <div className="space-y-2">
                  {issue.audit_trail && issue.audit_trail.length > 0 ? (
                    issue.audit_trail.map((a, i) => (
                      <div key={i} className="flex items-start gap-3 bg-[#111827] rounded-xl p-4">
                        <div className="w-2 h-2 rounded-full bg-blue-400 mt-1.5 shrink-0" />
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-200">{a.action.toUpperCase()}</span>
                            <span className="text-xs text-slate-500">by {a.officer}</span>
                            <span className="text-xs text-slate-600 ml-auto">{timeAgo(a.created_at)}</span>
                          </div>
                          {a.reason && <p className="text-xs text-slate-400 mt-1">{a.reason}</p>}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-slate-500 text-center py-8">No authority actions yet.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
