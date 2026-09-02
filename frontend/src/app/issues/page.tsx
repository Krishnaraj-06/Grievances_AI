'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import Header from '@/components/dashboard/Header'
import { PriorityBadge, StatusBadge } from '@/components/ui/Badge'
import { ConfidenceBar } from '@/components/ui/ConfidenceBar'
import { api } from '@/lib/api'
import { timeAgo } from '@/lib/utils'
import { MapPin, Users, Clock, ExternalLink } from 'lucide-react'
import type { CandidateIssue } from '@/types'

export default function IssuesPage() {
  const [issues, setIssues] = useState<CandidateIssue[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.listIssues('limit=100').then((d: any) => { setIssues(d); setLoading(false) })
  }, [])

  return (
    <div className="flex flex-col h-screen bg-[#0a0e1a]">
      <Header />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-5xl mx-auto">
          <h1 className="text-xl font-bold text-slate-100 mb-1">Candidate Civic Issues</h1>
          <p className="text-sm text-slate-500 mb-6">AI-identified issues from citizen complaints. All require authority validation.</p>

          {loading ? (
            <div className="flex justify-center py-20">
              <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <div className="space-y-3">
              {issues.map(issue => (
                <div key={issue.id} className="bg-[#1a2235] border border-[#1e2d45] rounded-xl p-4 hover:border-blue-500/30 transition-colors">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-2 flex-wrap">
                        <PriorityBadge priority={issue.priority} />
                        <StatusBadge status={issue.status} />
                        {issue.department && (
                          <span className="text-xs text-blue-400 bg-blue-400/10 px-2 py-0.5 rounded">{issue.department}</span>
                        )}
                      </div>
                      <h3 className="text-base font-semibold text-slate-100 mb-1">{issue.title}</h3>
                      {issue.summary && <p className="text-sm text-slate-400 line-clamp-2 mb-3">{issue.summary}</p>}
                      <div className="flex items-center gap-4 text-xs text-slate-500 flex-wrap">
                        <span className="flex items-center gap-1"><Users size={11} />{issue.complaint_count} complaints</span>
                        {issue.location_name && <span className="flex items-center gap-1"><MapPin size={11} />{issue.location_name}</span>}
                        <span className="flex items-center gap-1"><Clock size={11} />{issue.temporal_span_days.toFixed(1)} day span</span>
                        <span>Impact: {Math.round(issue.impact_score)}/100</span>
                      </div>
                    </div>
                    <div className="shrink-0 flex flex-col items-end gap-3">
                      <div className="w-28">
                        <div className="text-xs text-slate-500 mb-1 text-right">Confidence</div>
                        <ConfidenceBar value={issue.confidence} size="sm" />
                      </div>
                      <Link
                        href={`/issues/${issue.id}`}
                        className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition-colors"
                      >
                        View Detail <ExternalLink size={11} />
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
