'use client'
import { useState } from 'react'
import Header from '@/components/dashboard/Header'
import { api } from '@/lib/api'
import { MapPin, Send, CheckCircle, AlertCircle } from 'lucide-react'

const DEMO_LOCATIONS = [
  { name: 'Pune Station', lat: 18.5287, lon: 73.8742 },
  { name: 'Shivajinagar', lat: 18.5308, lon: 73.8475 },
  { name: 'Kothrud', lat: 18.5074, lon: 73.8077 },
  { name: 'Hadapsar', lat: 18.5089, lon: 73.9260 },
  { name: 'Baner', lat: 18.5590, lon: 73.7868 },
  { name: 'Wakad', lat: 18.5975, lon: 73.7898 },
  { name: 'Koregaon Park', lat: 18.5362, lon: 73.8940 },
]

export default function SubmitPage() {
  const [text, setText] = useState('')
  const [locationName, setLocationName] = useState('')
  const [lat, setLat] = useState('')
  const [lon, setLon] = useState('')
  const [name, setName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<any>(null)
  const [error, setError] = useState('')

  const selectLocation = (loc: typeof DEMO_LOCATIONS[0]) => {
    setLocationName(loc.name)
    setLat(String(loc.lat))
    setLon(String(loc.lon))
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    setSubmitting(true)
    setError('')
    setResult(null)
    try {
      const res = await api.submitComplaint({
        original_text: text,
        location_name: locationName || undefined,
        latitude: lat ? parseFloat(lat) : undefined,
        longitude: lon ? parseFloat(lon) : undefined,
        submitter_name: name || undefined,
      })
      setResult(res)
      setText('')
    } catch (e: any) {
      setError('Submission failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex flex-col h-screen bg-[#0a0e1a]">
      <Header />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-2xl mx-auto">
          <h1 className="text-xl font-bold text-slate-100 mb-1">Submit a Complaint</h1>
          <p className="text-sm text-slate-500 mb-6">
            Your complaint will be analyzed by CivicPulse AI and linked to related civic issues.
            Original text is always preserved.
          </p>

          {result && (
            <div className="mb-6 bg-green-500/10 border border-green-500/30 rounded-xl p-4 flex items-start gap-3">
              <CheckCircle size={18} className="text-green-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-green-400">Complaint submitted successfully</div>
                <div className="text-xs text-slate-400 mt-1">
                  Status: <span className="font-medium text-slate-300">{result.status}</span>
                  {result.issue_id && <> · Linked to issue <span className="font-mono text-blue-400">{result.issue_id.slice(0, 8)}…</span></>}
                  {result.score && <> · Match score: <span className="text-blue-400">{(result.score * 100).toFixed(0)}%</span></>}
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="mb-6 bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-center gap-3">
              <AlertCircle size={16} className="text-red-400" />
              <span className="text-sm text-red-400">{error}</span>
            </div>
          )}

          <form onSubmit={submit} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-2">
                COMPLAINT <span className="text-red-400">*</span>
              </label>
              <textarea
                value={text}
                onChange={e => setText(e.target.value)}
                placeholder="Describe the civic issue... (English, Hindi, or Hinglish)"
                rows={5}
                className="w-full bg-[#1a2235] border border-[#1e2d45] rounded-xl px-4 py-3 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500/50 resize-none transition-colors"
                required
              />
              <div className="text-xs text-slate-600 mt-1">{text.length} characters</div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-2">
                <MapPin size={11} className="inline mr-1" />LOCATION
              </label>
              <div className="flex flex-wrap gap-2 mb-3">
                {DEMO_LOCATIONS.map(loc => (
                  <button
                    key={loc.name}
                    type="button"
                    onClick={() => selectLocation(loc)}
                    className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${
                      locationName === loc.name
                        ? 'bg-blue-500/20 border-blue-500/40 text-blue-400'
                        : 'bg-[#1a2235] border-[#1e2d45] text-slate-400 hover:border-blue-500/20'
                    }`}
                  >
                    {loc.name}
                  </button>
                ))}
              </div>
              <input
                value={locationName}
                onChange={e => setLocationName(e.target.value)}
                placeholder="Or type location name"
                className="w-full bg-[#1a2235] border border-[#1e2d45] rounded-xl px-4 py-2.5 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500/50 transition-colors"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-2">LATITUDE</label>
                <input value={lat} onChange={e => setLat(e.target.value)} placeholder="28.6315"
                  className="w-full bg-[#1a2235] border border-[#1e2d45] rounded-xl px-4 py-2.5 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500/50 transition-colors font-mono" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-2">LONGITUDE</label>
                <input value={lon} onChange={e => setLon(e.target.value)} placeholder="77.2167"
                  className="w-full bg-[#1a2235] border border-[#1e2d45] rounded-xl px-4 py-2.5 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500/50 transition-colors font-mono" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-2">NAME (optional)</label>
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Your name (for demo only)"
                className="w-full bg-[#1a2235] border border-[#1e2d45] rounded-xl px-4 py-2.5 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500/50 transition-colors" />
            </div>

            <button
              type="submit"
              disabled={submitting || !text.trim()}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-semibold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Processing…</>
              ) : (
                <><Send size={15} /> Submit Complaint</>
              )}
            </button>
          </form>

          <div className="mt-8 bg-[#1a2235] border border-[#1e2d45] rounded-xl p-4 text-xs text-slate-500 space-y-1">
            <div className="font-semibold text-slate-400 mb-2">What happens after submission?</div>
            <div>1. Language detected and text normalized</div>
            <div>2. Category, department, severity extracted</div>
            <div>3. Semantic embedding generated</div>
            <div>4. Multi-signal fusion run against existing complaints</div>
            <div>5. Linked to existing candidate issue OR new issue created</div>
            <div>6. Authority notified for validation</div>
          </div>
        </div>
      </div>
    </div>
  )
}
