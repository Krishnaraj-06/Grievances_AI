'use client'
import { useState, useEffect, useCallback } from 'react'
import dynamic from 'next/dynamic'
import Header, { useRole } from '@/components/dashboard/Header'
import IssuePanel from '@/components/dashboard/IssuePanel'
import IssueList from '@/components/dashboard/IssueList'
import { StatCard } from '@/components/ui/StatCard'
import { api } from '@/lib/api'
import { AlertTriangle, FileText, Map, CheckCircle, Send, MapPin, Clock, Users, TrendingUp, Search, X, BarChart2 } from 'lucide-react'
import type { CandidateIssue, DashboardStats, Hotspot } from '@/types'
import { cn, timeAgo } from '@/lib/utils'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, AreaChart, Area, Legend } from 'recharts'

const CivicMap = dynamic(() => import('@/components/map/CivicMap'), { ssr: false })

const PRIORITY_FILTERS = ['ALL', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const
const DEMO_LOCATIONS = [
  { name: 'Pune Station', lat: 18.5287, lon: 73.8742 },
  { name: 'Shivajinagar', lat: 18.5308, lon: 73.8475 },
  { name: 'Kothrud', lat: 18.5074, lon: 73.8077 },
  { name: 'Hadapsar', lat: 18.5089, lon: 73.9260 },
  { name: 'Baner', lat: 18.5590, lon: 73.7868 },
]

const PRIORITY_BAR_COLOR = (v: number) => v > 0.7 ? '#ef4444' : v > 0.4 ? '#f97316' : '#3b82f6'
const PRIORITY_BADGE = (p: string) =>
  p === 'CRITICAL' ? 'bg-red-500/20 text-red-400' :
  p === 'HIGH' ? 'bg-orange-500/20 text-orange-400' :
  p === 'MEDIUM' ? 'bg-yellow-500/20 text-yellow-400' : 'bg-green-500/20 text-green-400'

export default function DashboardPage() {
  const [role] = useRole()

  // shared
  const [issues, setIssues] = useState<CandidateIssue[]>([])
  const [loading, setLoading] = useState(true)

  // dept head
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [hotspots, setHotspots] = useState<Hotspot[]>([])
  const [complaints, setComplaints] = useState<any[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [view, setView] = useState<'map' | 'hotspots' | 'priority' | 'graphs'>('map')
  const [search, setSearch] = useState('')
  const [searchDebounced, setSearchDebounced] = useState('')

  // citizen
  const [text, setText] = useState('')
  const [locationName, setLocationName] = useState('')
  const [lat, setLat] = useState('')
  const [lon, setLon] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitResult, setSubmitResult] = useState<any>(null)
  const [submitError, setSubmitError] = useState('')
  const [myComplaints, setMyComplaints] = useState<any[]>([])

  useEffect(() => {
    const t = setTimeout(() => setSearchDebounced(search), 300)
    return () => clearTimeout(t)
  }, [search])

  const load = useCallback(async () => {
    try {
      const [s, hs, cs] = await Promise.all([
        api.dashboardStats() as Promise<DashboardStats>,
        api.hotspots() as Promise<Hotspot[]>,
        api.listComplaints('limit=200') as Promise<any[]>,
      ])
      setStats(s); setHotspots(hs); setComplaints(cs)
      const params = new URLSearchParams()
      if (priorityFilter !== 'ALL') params.set('priority', priorityFilter)
      if (statusFilter !== 'ALL') params.set('status', statusFilter.toLowerCase())
      if (searchDebounced) params.set('search', searchDebounced)
      const iss = await api.listIssues(params.toString()) as CandidateIssue[]
      setIssues(iss)
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }, [priorityFilter, statusFilter, searchDebounced])

  useEffect(() => { load() }, [load])

  const filteredHotspots = hotspots.filter(h => {
    if (priorityFilter !== 'ALL' && h.priority !== priorityFilter) return false
    if (statusFilter !== 'ALL' && h.status !== statusFilter.toLowerCase()) return false
    return true
  })

  const submitComplaint = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    setSubmitting(true); setSubmitError(''); setSubmitResult(null)
    try {
      const res: any = await api.submitComplaint({
        original_text: text,
        location_name: locationName || undefined,
        latitude: lat ? parseFloat(lat) : undefined,
        longitude: lon ? parseFloat(lon) : undefined,
      })
      setSubmitResult(res)
      setText('')
      setMyComplaints(prev => [{ text, locationName, status: res.status, issue_id: res.issue_id }, ...prev])
    } catch { setSubmitError('Submission failed. Please try again.') }
    finally { setSubmitting(false) }
  }

  // ── CITIZEN VIEW ──────────────────────────────────────────────────────────
  if (role === 'citizen') return (
    <div className="flex flex-col h-screen bg-[#0a0e1a] overflow-hidden">
      <Header />
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-5xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <div className="mb-5">
              <h1 className="text-xl font-bold text-slate-100">Report a Civic Issue</h1>
              <p className="text-sm text-slate-500 mt-1">Your complaint will be AI-analyzed and linked to related issues in your area.</p>
            </div>
            {submitResult && (
              <div className="mb-4 bg-green-500/10 border border-green-500/30 rounded-xl p-4">
                <div className="text-sm font-semibold text-green-400 flex items-center gap-2"><CheckCircle size={15} /> Submitted successfully</div>
                <div className="text-xs text-slate-400 mt-1">
                  Status: <span className="text-slate-300 font-medium">{submitResult.status}</span>
                  {submitResult.issue_id && <> · Linked to issue <span className="font-mono text-blue-400">{submitResult.issue_id.slice(0,8)}…</span></>}
                  {submitResult.score && <> · Match: <span className="text-blue-400">{(submitResult.score*100).toFixed(0)}%</span></>}
                </div>
              </div>
            )}
            {submitError && <div className="mb-4 bg-red-500/10 border border-red-500/30 rounded-xl p-3 text-sm text-red-400">{submitError}</div>}
            <form onSubmit={submitComplaint} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-2">COMPLAINT <span className="text-red-400">*</span></label>
                <textarea value={text} onChange={e => setText(e.target.value)}
                  placeholder="Describe the civic issue… (English, Hindi, or Hinglish)"
                  rows={5}
                  className="w-full bg-[#1a2235] border border-[#1e2d45] rounded-xl px-4 py-3 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500/50 resize-none"
                  required />
                <div className="text-xs text-slate-600 mt-1">{text.length} chars</div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-2"><MapPin size={11} className="inline mr-1" />LOCATION</label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {DEMO_LOCATIONS.map(loc => (
                    <button key={loc.name} type="button"
                      onClick={() => { setLocationName(loc.name); setLat(String(loc.lat)); setLon(String(loc.lon)) }}
                      className={cn('text-xs px-3 py-1.5 rounded-lg border transition-colors',
                        locationName === loc.name ? 'bg-blue-500/20 border-blue-500/40 text-blue-400' : 'bg-[#1a2235] border-[#1e2d45] text-slate-400 hover:border-blue-500/20'
                      )}>{loc.name}</button>
                  ))}
                </div>
                <input value={locationName} onChange={e => setLocationName(e.target.value)}
                  placeholder="Or type location name"
                  className="w-full bg-[#1a2235] border border-[#1e2d45] rounded-xl px-4 py-2.5 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500/50" />
              </div>
              <button type="submit" disabled={submitting || !text.trim()}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-semibold text-sm transition-colors disabled:opacity-50">
                {submitting ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Processing…</> : <><Send size={15} /> Submit Complaint</>}
              </button>
            </form>
          </div>
          <div className="space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-400 mb-3 flex items-center gap-2"><FileText size={14} /> My Complaints This Session</h2>
              {myComplaints.length === 0
                ? <div className="bg-[#1a2235] border border-[#1e2d45] rounded-xl p-6 text-center text-slate-600 text-sm">No complaints submitted yet</div>
                : <div className="space-y-2">{myComplaints.map((c, i) => (
                    <div key={i} className="bg-[#1a2235] border border-[#1e2d45] rounded-xl p-3">
                      <p className="text-sm text-slate-300 line-clamp-2">{c.text}</p>
                      <div className="flex items-center gap-3 mt-2 text-xs text-slate-500">
                        <span className={cn('px-2 py-0.5 rounded font-medium', c.status === 'linked' ? 'bg-green-500/10 text-green-400' : 'bg-yellow-500/10 text-yellow-400')}>{c.status}</span>
                        {c.locationName && <span className="flex items-center gap-1"><MapPin size={10} />{c.locationName}</span>}
                        {c.issue_id && <span className="font-mono text-blue-400">→ {c.issue_id.slice(0,8)}…</span>}
                      </div>
                    </div>
                  ))}</div>
              }
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-400 mb-3 flex items-center gap-2"><TrendingUp size={14} /> Active Issues Near You</h2>
              <div className="space-y-2">
                {issues.slice(0, 5).map(issue => (
                  <div key={issue.id} className="bg-[#1a2235] border border-[#1e2d45] rounded-xl p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm text-slate-200 font-medium line-clamp-2">{issue.title}</p>
                      <span className={cn('text-xs px-2 py-0.5 rounded font-semibold shrink-0', PRIORITY_BADGE(issue.priority))}>{issue.priority}</span>
                    </div>
                    <div className="flex items-center gap-3 mt-2 text-xs text-slate-500">
                      <span className="flex items-center gap-1"><Users size={10} />{issue.complaint_count} complaints</span>
                      {issue.location_name && <span className="flex items-center gap-1"><MapPin size={10} />{issue.location_name}</span>}
                      <span className="flex items-center gap-1"><Clock size={10} />{timeAgo(issue.updated_at)}</span>
                    </div>
                  </div>
                ))}
                {issues.length === 0 && !loading && <div className="bg-[#1a2235] border border-[#1e2d45] rounded-xl p-6 text-center text-slate-600 text-sm">No active issues found</div>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )

  // ── DEPT HEAD VIEW ────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col h-screen bg-[#0a0e1a] overflow-hidden">
      <Header />

      {/* Stats bar */}
      <div className="px-4 py-3 grid grid-cols-4 gap-3 border-b border-[#1e2d45] shrink-0">
        <StatCard label="Total Complaints" value={stats?.complaints.total ?? '—'} icon={FileText} accent="text-blue-400" sub={`${stats?.complaints.linked ?? 0} linked`} />
        <StatCard label="Candidate Issues" value={stats?.issues.total ?? '—'} icon={Map} accent="text-indigo-400" sub={`${stats?.issues.pending_validation ?? 0} pending review`} />
        <StatCard label="Critical Issues" value={stats?.issues.critical ?? '—'} icon={AlertTriangle} accent="text-red-400" sub="Immediate attention" />
        <StatCard label="Verified Issues" value={stats?.issues.verified ?? '—'} icon={CheckCircle} accent="text-green-400" sub="Authority confirmed" />
      </div>

      {/* Toolbar */}
      <div className="px-4 py-2 border-b border-[#1e2d45] flex items-center gap-3 shrink-0 flex-wrap">
        {/* View tabs */}
        <div className="flex items-center bg-[#0a0e1a] border border-[#1e2d45] rounded-lg p-0.5 gap-0.5">
          {([['map', Map, 'Map'], ['hotspots', AlertTriangle, 'Hotspots'], ['priority', TrendingUp, 'Priority Intel'], ['graphs', BarChart2, 'Graphs']] as const).map(([v, Icon, label]) => (
            <button key={v} onClick={() => setView(v)}
              className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
                view === v ? 'bg-blue-500/20 text-blue-400' : 'text-slate-500 hover:text-slate-300'
              )}>
              <Icon size={12} />{label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative w-64">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search location, issue, category…"
            className="w-full bg-[#1a2235] border border-[#1e2d45] rounded-lg pl-8 pr-7 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500/40" />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300">
              <X size={12} />
            </button>
          )}
        </div>

        {/* Priority filters */}
        <div className="flex gap-1 flex-wrap">
          {PRIORITY_FILTERS.map(p => (
            <button key={p} onClick={() => setPriorityFilter(p)}
              className={cn('px-2 py-1 rounded text-xs font-medium transition-colors',
                priorityFilter === p ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'text-slate-500 hover:text-slate-300'
              )}>{p}</button>
          ))}
        </div>

        {/* Status filters */}
        <div className="flex gap-1">
          {['ALL', 'candidate', 'verified'].map(s => (
            <button key={s} onClick={() => setStatusFilter(s)}
              className={cn('px-2 py-1 rounded text-xs font-medium transition-colors',
                statusFilter === s ? 'bg-slate-700 text-slate-200' : 'text-slate-600 hover:text-slate-400'
              )}>{s.toUpperCase()}</button>
          ))}
        </div>
      </div>

      {/* Main content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Issue list */}
        <div className="w-64 shrink-0 border-r border-[#1e2d45] flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-3">
            <IssueList issues={issues} selectedId={selectedId} onSelect={setSelectedId} loading={loading} />
          </div>
        </div>

        {/* Center: view-dependent */}
        <div className="flex-1 relative overflow-hidden">

          {/* MAP VIEW */}
          {view === 'map' && (
            <>
              <div className="absolute inset-2 z-0">
                <CivicMap hotspots={filteredHotspots} complaints={complaints} selectedIssueId={selectedId || undefined} onSelectIssue={setSelectedId} />
              </div>
              <div className="absolute bottom-4 left-4 bg-[#111827]/90 border border-[#1e2d45] rounded-xl p-3 text-xs space-y-1.5 z-10 backdrop-blur-sm">
                <div className="text-slate-500 font-semibold mb-2">PRIORITY</div>
                {[['CRITICAL','bg-red-400'],['HIGH','bg-orange-400'],['MEDIUM','bg-yellow-400'],['LOW','bg-green-400']].map(([p,c]) => (
                  <div key={p} className="flex items-center gap-2 text-slate-400"><span className={`w-2 h-2 rounded-full ${c}`} />{p}</div>
                ))}
              </div>
            </>
          )}

          {/* HOTSPOT CARDS VIEW */}
          {view === 'hotspots' && (
            <div className="h-full overflow-y-auto p-4">
              <div className="grid grid-cols-2 xl:grid-cols-3 gap-3">
                {issues.map(issue => (
                  <button key={issue.id} onClick={() => setSelectedId(issue.id)}
                    className={cn('text-left p-4 rounded-xl border transition-all',
                      selectedId === issue.id ? 'bg-blue-500/10 border-blue-500/40' : 'bg-[#1a2235] border-[#1e2d45] hover:border-blue-500/20'
                    )}>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className={cn('text-xs px-2 py-0.5 rounded font-semibold', PRIORITY_BADGE(issue.priority))}>{issue.priority}</span>
                      <span className="text-xs text-slate-600">{timeAgo(issue.updated_at)}</span>
                    </div>
                    <p className="text-sm font-semibold text-slate-100 leading-snug mb-3 line-clamp-2">{issue.title}</p>
                    <div className="grid grid-cols-2 gap-2 mb-3">
                      <div className="bg-[#111827] rounded-lg p-2 text-center">
                        <div className="text-lg font-bold text-slate-100">{issue.complaint_count}</div>
                        <div className="text-xs text-slate-500">complaints</div>
                      </div>
                      <div className="bg-[#111827] rounded-lg p-2 text-center">
                        <div className="text-lg font-bold text-slate-100">{Math.round(issue.impact_score)}</div>
                        <div className="text-xs text-slate-500">impact</div>
                      </div>
                    </div>
                    <div className="space-y-1">
                      {issue.location_name && <div className="flex items-center gap-1.5 text-xs text-slate-500"><MapPin size={10} className="shrink-0" /><span className="truncate">{issue.location_name}</span></div>}
                      {issue.category && <div className="flex items-center gap-1.5 text-xs text-slate-500"><FileText size={10} className="shrink-0" /><span className="truncate">{issue.category}</span></div>}
                      <div className="flex items-center gap-1.5 text-xs text-slate-500"><Clock size={10} className="shrink-0" />{issue.temporal_span_days.toFixed(1)}d · {Math.round(issue.radius_meters)}m radius</div>
                    </div>
                    <div className="mt-3">
                      <div className="flex justify-between text-xs text-slate-600 mb-1"><span>AI Confidence</span><span>{Math.round(issue.confidence * 100)}%</span></div>
                      <div className="h-1 bg-[#111827] rounded-full overflow-hidden">
                        <div className="h-full bg-blue-500 rounded-full" style={{ width: `${issue.confidence * 100}%` }} />
                      </div>
                    </div>
                  </button>
                ))}
                {issues.length === 0 && !loading && <div className="col-span-3 text-center py-16 text-slate-600">No issues found</div>}
              </div>
            </div>
          )}

          {/* PRIORITY INTEL VIEW */}
          {view === 'priority' && (
            <div className="h-full overflow-y-auto p-4">
              <div className="max-w-3xl mx-auto space-y-3">
                <p className="text-xs text-slate-500 mb-4">Issues ranked by composite impact score — weighted across complaints, severity, temporal urgency, spatial spread, and AI confidence.</p>
                {issues.map((issue, idx) => {
                  const ev = issue.evidence || {}
                  const signals = (ev as any).latest_signals
                  const rankCls = idx === 0 ? 'border-red-500/30 bg-red-500/5' : idx === 1 ? 'border-orange-500/30 bg-orange-500/5' : idx === 2 ? 'border-yellow-500/30 bg-yellow-500/5' : 'border-[#1e2d45] bg-[#1a2235]'
                  const rankNumCls = idx === 0 ? 'text-red-400' : idx === 1 ? 'text-orange-400' : idx === 2 ? 'text-yellow-400' : 'text-slate-600'
                  const bars = [
                    { label: 'Complaints', value: Math.min(issue.complaint_count / 10, 1), raw: `${issue.complaint_count} reports`, icon: Users },
                    { label: 'Impact Score', value: issue.impact_score / 100, raw: `${Math.round(issue.impact_score)}/100`, icon: TrendingUp },
                    { label: 'Temporal Urgency', value: Math.min(issue.temporal_span_days / 14, 1), raw: `${issue.temporal_span_days.toFixed(1)}d active`, icon: Clock },
                    { label: 'Spatial Spread', value: Math.min(issue.radius_meters / 1000, 1), raw: `${Math.round(issue.radius_meters)}m radius`, icon: MapPin },
                    { label: 'AI Confidence', value: issue.confidence, raw: `${Math.round(issue.confidence * 100)}%`, icon: CheckCircle },
                    ...(signals ? [{ label: 'Semantic Signal', value: signals.semantic as number, raw: `${Math.round(signals.semantic * 100)}%`, icon: FileText }] : []),
                  ]
                  return (
                    <div key={issue.id} onClick={() => setSelectedId(issue.id)}
                      className={cn('rounded-xl border p-4 cursor-pointer transition-all hover:border-blue-500/30', rankCls, selectedId === issue.id && 'ring-1 ring-blue-500/40')}>
                      <div className="flex items-start gap-4">
                        <div className={cn('text-2xl font-black opacity-50 w-8 shrink-0 text-center', rankNumCls)}>#{idx + 1}</div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <span className={cn('text-xs px-2 py-0.5 rounded font-semibold', PRIORITY_BADGE(issue.priority))}>{issue.priority}</span>
                            {issue.department && <span className="text-xs text-slate-500">{issue.department}</span>}
                            {issue.location_name && <span className="text-xs text-slate-600 flex items-center gap-1"><MapPin size={9} />{issue.location_name}</span>}
                          </div>
                          <p className="text-sm font-semibold text-slate-100 mb-3">{issue.title}</p>
                          <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                            {bars.map(({ label, value, raw, icon: Icon }) => (
                              <div key={label}>
                                <div className="flex items-center justify-between text-xs mb-1">
                                  <span className="text-slate-500 flex items-center gap-1"><Icon size={9} />{label}</span>
                                  <span className="text-slate-400 font-medium">{raw}</span>
                                </div>
                                <div className="h-1.5 bg-[#111827] rounded-full overflow-hidden">
                                  <div className="h-full rounded-full transition-all" style={{ width: `${value * 100}%`, background: PRIORITY_BAR_COLOR(value) }} />
                                </div>
                              </div>
                            ))}
                          </div>
                          {(ev as any).warnings?.length > 0 && (
                            <div className="mt-2 flex items-center gap-1.5 text-xs text-yellow-400/70">
                              <AlertTriangle size={10} />{(ev as any).warnings[0]}
                            </div>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-3xl font-black text-slate-100">{Math.round(issue.impact_score)}</div>
                          <div className="text-xs text-slate-600">impact</div>
                        </div>
                      </div>
                    </div>
                  )
                })}
                {issues.length === 0 && !loading && <div className="text-center py-16 text-slate-600">No issues found</div>}
              </div>
            </div>
          )}
          {/* GRAPHS VIEW */}
          {view === 'graphs' && (
            <div className="h-full overflow-y-auto p-4">
              <div className="max-w-4xl mx-auto space-y-4">
                {/* Top row: Priority pie + Dept bar */}
                <div className="grid grid-cols-2 gap-4">
                  {/* Priority Distribution Pie */}
                  <div className="bg-[#1a2235] border border-[#1e2d45] rounded-xl p-4">
                    <h3 className="text-xs font-semibold text-slate-400 mb-4 tracking-wider">PRIORITY DISTRIBUTION</h3>
                    {stats?.priority_distribution && stats.priority_distribution.length > 0 ? (
                      <ResponsiveContainer width="100%" height={200}>
                        <PieChart>
                          <Pie
                            data={stats.priority_distribution}
                            dataKey="count"
                            nameKey="priority"
                            cx="50%"
                            cy="50%"
                            outerRadius={75}
                            innerRadius={40}
                            paddingAngle={3}
                          >
                            {stats.priority_distribution.map((entry, i) => {
                              const COLORS: Record<string, string> = { CRITICAL: '#ef4444', HIGH: '#f97316', MEDIUM: '#eab308', LOW: '#22c55e' }
                              return <Cell key={i} fill={COLORS[entry.priority] || '#6366f1'} />
                            })}
                          </Pie>
                          <Tooltip
                            contentStyle={{ background: '#1a2235', border: '1px solid #1e2d45', borderRadius: 8, fontSize: 12 }}
                            itemStyle={{ color: '#94a3b8' }}
                          />
                          <Legend
                            iconType="circle"
                            iconSize={8}
                            formatter={(v) => <span style={{ color: '#94a3b8', fontSize: 11 }}>{v}</span>}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-[200px] flex items-center justify-center text-slate-600 text-sm">No data yet — import complaints to see charts</div>
                    )}
                  </div>

                  {/* Department Distribution Bar */}
                  <div className="bg-[#1a2235] border border-[#1e2d45] rounded-xl p-4">
                    <h3 className="text-xs font-semibold text-slate-400 mb-4 tracking-wider">COMPLAINTS BY DEPARTMENT</h3>
                    {stats?.department_distribution && stats.department_distribution.length > 0 ? (
                      <ResponsiveContainer width="100%" height={200}>
                        <BarChart data={stats.department_distribution} layout="vertical" barSize={12}>
                          <XAxis type="number" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                          <YAxis
                            type="category"
                            dataKey="department"
                            tick={{ fill: '#64748b', fontSize: 10 }}
                            axisLine={false}
                            tickLine={false}
                            width={120}
                            tickFormatter={(v: string) => v.length > 16 ? v.slice(0, 16) + '…' : v}
                          />
                          <Tooltip
                            contentStyle={{ background: '#1a2235', border: '1px solid #1e2d45', borderRadius: 8, fontSize: 12 }}
                            itemStyle={{ color: '#3b82f6' }}
                          />
                          <Bar dataKey="count" fill="#3b82f6" radius={[0, 4, 4, 0]} name="Issues" />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-[200px] flex items-center justify-center text-slate-600 text-sm">No data yet</div>
                    )}
                  </div>
                </div>

                {/* Complaint trend area chart */}
                <div className="bg-[#1a2235] border border-[#1e2d45] rounded-xl p-4">
                  <h3 className="text-xs font-semibold text-slate-400 mb-4 tracking-wider">COMPLAINT TREND — LAST 7 DAYS</h3>
                  {stats?.complaint_trend && stats.complaint_trend.length > 0 ? (
                    <ResponsiveContainer width="100%" height={180}>
                      <AreaChart data={stats.complaint_trend}>
                        <defs>
                          <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                        <Tooltip
                          contentStyle={{ background: '#1a2235', border: '1px solid #1e2d45', borderRadius: 8, fontSize: 12 }}
                          labelStyle={{ color: '#94a3b8' }}
                          itemStyle={{ color: '#3b82f6' }}
                        />
                        <Area type="monotone" dataKey="count" stroke="#3b82f6" fill="url(#trendGrad)" strokeWidth={2} name="Complaints" />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-[180px] flex items-center justify-center text-slate-600 text-sm">No trend data yet</div>
                  )}
                </div>

                {/* Issue status summary + impact top-5 */}
                <div className="grid grid-cols-2 gap-4">
                  {/* Issue Status */}
                  <div className="bg-[#1a2235] border border-[#1e2d45] rounded-xl p-4">
                    <h3 className="text-xs font-semibold text-slate-400 mb-4 tracking-wider">ISSUE STATUS BREAKDOWN</h3>
                    {stats ? (
                      <ResponsiveContainer width="100%" height={180}>
                        <BarChart
                          data={[
                            { status: 'Candidate', count: stats.issues.pending_validation, fill: '#6366f1' },
                            { status: 'Verified', count: stats.issues.verified, fill: '#22c55e' },
                            { status: 'Critical', count: stats.issues.critical, fill: '#ef4444' },
                          ]}
                          barSize={32}
                        >
                          <XAxis dataKey="status" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                          <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                          <Tooltip
                            contentStyle={{ background: '#1a2235', border: '1px solid #1e2d45', borderRadius: 8, fontSize: 12 }}
                          />
                          <Bar dataKey="count" radius={[4, 4, 0, 0]} name="Issues">
                            {[{ fill: '#6366f1' }, { fill: '#22c55e' }, { fill: '#ef4444' }].map((entry, i) => (
                              <Cell key={i} fill={entry.fill} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-[180px] flex items-center justify-center text-slate-600 text-sm">No data yet</div>
                    )}
                  </div>

                  {/* Top 5 by impact */}
                  <div className="bg-[#1a2235] border border-[#1e2d45] rounded-xl p-4">
                    <h3 className="text-xs font-semibold text-slate-400 mb-4 tracking-wider">TOP 5 ISSUES BY IMPACT</h3>
                    {issues.length > 0 ? (
                      <div className="space-y-3">
                        {issues.slice(0, 5).map((issue, i) => (
                          <div key={issue.id} className="flex items-center gap-3">
                            <span className="text-xs font-bold text-slate-600 w-4 shrink-0">#{i + 1}</span>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs text-slate-300 truncate">{issue.title}</p>
                              <div className="h-1.5 bg-[#111827] rounded-full mt-1 overflow-hidden">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${issue.impact_score}%`,
                                    background: issue.impact_score > 70 ? '#ef4444' : issue.impact_score > 40 ? '#f97316' : '#3b82f6'
                                  }}
                                />
                              </div>
                            </div>
                            <span className="text-xs font-mono text-slate-400 shrink-0">{Math.round(issue.impact_score)}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="h-[180px] flex items-center justify-center text-slate-600 text-sm">No issues yet</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>{/* end center flex-1 */}

        {/* Right: Issue intelligence panel */}
        <div className="w-80 shrink-0 border-l border-[#1e2d45] bg-[#111827] overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-[#1e2d45] shrink-0">
            <h3 className="text-xs font-semibold text-slate-500 tracking-wider">ISSUE INTELLIGENCE</h3>
          </div>
          <div className="flex-1 overflow-hidden">
            <IssuePanel issueId={selectedId} onAction={load} />
          </div>
        </div>
      </div>
    </div>
  )
}
