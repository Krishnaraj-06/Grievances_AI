'use client'
import { useState } from 'react'
import Header from '@/components/dashboard/Header'
import { api } from '@/lib/api'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { CheckCircle, XCircle, Play, Info } from 'lucide-react'

const METHOD_COLORS: Record<string, string> = {
  keyword: '#6366f1',
  embedding: '#f97316',
  fusion: '#22c55e',
}

const METHOD_LABELS: Record<string, string> = {
  keyword: 'Keyword Matching',
  embedding: 'Embedding Only',
  fusion: 'Multi-Signal Fusion',
}

export default function EvaluatePage() {
  const [results, setResults] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const run = async () => {
    setLoading(true)
    setError('')
    try {
      const r = await api.evaluate() as any
      if (r.error) { setError(r.error); return }
      setResults(r)
    } catch {
      setError('Evaluation failed. Ensure seed data is loaded.')
    } finally {
      setLoading(false)
    }
  }

  const chartData = results ? Object.values(results).map((r: any) => ({
    name: METHOD_LABELS[r.method] || r.method,
    method: r.method,
    F1: Math.round(r.f1 * 100),
    Precision: Math.round(r.precision * 100),
    Recall: Math.round(r.recall * 100),
  })) : []

  return (
    <div className="flex flex-col h-screen bg-[#0a0e1a]">
      <Header />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-4xl mx-auto space-y-6">
          <div>
            <h1 className="text-xl font-bold text-slate-100 mb-1">Baseline Evaluation</h1>
            <p className="text-sm text-slate-500">
              Compares three approaches on seeded test pairs with known ground truth.
              Metrics are computed from actual predictions — not fabricated.
            </p>
          </div>

          <div className="bg-[#1a2235] border border-[#1e2d45] rounded-xl p-4 flex items-start gap-3">
            <Info size={16} className="text-blue-400 shrink-0 mt-0.5" />
            <div className="text-sm text-slate-400 space-y-1">
              <p><strong className="text-slate-300">Keyword Matching</strong> — Jaccard similarity on word tokens. Threshold: 40%</p>
              <p><strong className="text-slate-300">Embedding Only</strong> — Cosine similarity on multilingual embeddings. Threshold: 70%</p>
              <p><strong className="text-slate-300">Multi-Signal Fusion</strong> — Semantic + Spatial + Temporal + Category + Entity. Threshold: 55%</p>
            </div>
          </div>

          <button
            onClick={run}
            disabled={loading}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-semibold text-sm transition-colors disabled:opacity-50"
          >
            {loading ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Play size={15} />}
            Run Evaluation
          </button>

          {error && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-sm text-red-400">{error}</div>
          )}

          {results && (
            <>
              {/* Summary table */}
              <div className="bg-[#1a2235] border border-[#1e2d45] rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#1e2d45]">
                  <h2 className="text-sm font-semibold text-slate-400">RESULTS SUMMARY</h2>
                </div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#1e2d45]">
                      {['Method', 'Precision', 'Recall', 'F1 Score', 'False Merge', 'False Split'].map(h => (
                        <th key={h} className="px-6 py-3 text-left text-xs font-semibold text-slate-500">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Object.values(results).map((r: any) => (
                      <tr key={r.method} className="border-b border-[#1e2d45] last:border-0 hover:bg-slate-800/20">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full" style={{ background: METHOD_COLORS[r.method] }} />
                            <span className="font-medium text-slate-200">{METHOD_LABELS[r.method]}</span>
                            {r.method === 'fusion' && <span className="text-xs text-green-400 bg-green-400/10 px-1.5 py-0.5 rounded">OUR APPROACH</span>}
                          </div>
                        </td>
                        <td className="px-6 py-4 font-mono text-slate-300">{(r.precision * 100).toFixed(1)}%</td>
                        <td className="px-6 py-4 font-mono text-slate-300">{(r.recall * 100).toFixed(1)}%</td>
                        <td className="px-6 py-4 font-mono font-bold" style={{ color: METHOD_COLORS[r.method] }}>{(r.f1 * 100).toFixed(1)}%</td>
                        <td className="px-6 py-4 font-mono text-slate-400">{(r.false_merge_rate * 100).toFixed(1)}%</td>
                        <td className="px-6 py-4 font-mono text-slate-400">{(r.false_split_rate * 100).toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Chart */}
              <div className="bg-[#1a2235] border border-[#1e2d45] rounded-xl p-6">
                <h2 className="text-sm font-semibold text-slate-400 mb-4">F1 SCORE COMPARISON</h2>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={chartData} barSize={40}>
                    <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ background: '#1a2235', border: '1px solid #1e2d45', borderRadius: 8, fontSize: 12 }}
                      formatter={(v: any) => [`${v}%`]}
                    />
                    <Bar dataKey="F1" radius={[4, 4, 0, 0]}>
                      {chartData.map((entry) => (
                        <Cell key={entry.method} fill={METHOD_COLORS[entry.method]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Pair-level details */}
              {Object.values(results).map((r: any) => (
                <div key={r.method} className="bg-[#1a2235] border border-[#1e2d45] rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#1e2d45] flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full" style={{ background: METHOD_COLORS[r.method] }} />
                    <h3 className="text-sm font-semibold text-slate-300">{METHOD_LABELS[r.method]} — Pair Details</h3>
                  </div>
                  <div className="divide-y divide-[#1e2d45]">
                    {r.details.map((d: any, i: number) => (
                      <div key={i} className="px-6 py-3 flex items-center gap-4 text-xs">
                        {d.correct
                          ? <CheckCircle size={13} className="text-green-400 shrink-0" />
                          : <XCircle size={13} className="text-red-400 shrink-0" />}
                        <span className="font-mono text-slate-500 w-16">{d.pair}</span>
                        <span className="text-slate-400 flex-1">{d.reason}</span>
                        <span className={`font-mono ${d.should_merge ? 'text-green-400' : 'text-slate-500'}`}>
                          GT: {d.should_merge ? 'MERGE' : 'SPLIT'}
                        </span>
                        <span className={`font-mono ${d.predicted_merge ? 'text-blue-400' : 'text-slate-500'}`}>
                          Pred: {d.predicted_merge ? 'MERGE' : 'SPLIT'}
                        </span>
                        <span className="font-mono text-slate-600">{(d.score * 100).toFixed(0)}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
