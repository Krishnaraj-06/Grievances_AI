'use client'
import { useState, useRef } from 'react'
import Header from '@/components/dashboard/Header'
import { api } from '@/lib/api'
import { Upload, Plus, Trash2, CheckCircle, AlertCircle, Download, FileText } from 'lucide-react'

// Government CSV column mapping
const GOV_COLUMN_MAP: Record<string, string> = {
  'complaint_text': 'text',
  'complaint_': 'text',
  'complainttext': 'text',
  'description': 'text',
  'grievance_description': 'text',
  'grievance description': 'text',
  'complaint id': 'complaint_id',
  'complaint_id': 'complaint_id',
  'grievanceid': 'complaint_id',
  'category': 'category',
  'sub category': 'sub_category',
  'sub_category': 'sub_category',
  'subcategory': 'sub_category',
  'urgency_level': 'urgency',
  'urgency level': 'urgency',
  'urgency': 'urgency',
  'priority': 'urgency',
  'grievance status': 'gov_status',
  'grievance_status': 'gov_status',
  'status': 'gov_status',
  'ward name': 'location_name',
  'ward_name': 'location_name',
  'ward': 'location_name',
  'location': 'location_name',
  'area': 'location_name',
  'grievance date': 'date',
  'grievance_date': 'date',
  'date': 'date',
  'latitude': 'latitude',
  'lat': 'latitude',
  'longitude': 'longitude',
  'lon': 'longitude',
  'lng': 'longitude',
}

const URGENCY_SEVERITY: Record<string, number> = {
  'critical': 5, 'high': 4, 'urgent': 4, 'medium': 3,
  'normal': 3, 'low': 2, 'minor': 1,
}

const SAMPLE_CSV = `Complaint ID,Complaint_Text,Category,Sub Category,Urgency_Level,Grievance Status,Ward Name,Grievance Date
GR-001,Massive pothole outside Pune Station causing accidents for two wheelers,Roads & Infrastructure,Pothole,High,Pending,Pune Station Ward,2024-08-01
GR-002,Garbage not collected in Shivajinagar for 5 days near market area,Sanitation & Waste,Garbage Collection,Medium,Pending,Shivajinagar Ward,2024-08-02
GR-003,Streetlight broken near Government School in Kothrud very dark at night,Electricity & Lighting,Street Light,Normal,Pending,Kothrud Ward,2024-08-03
GR-004,Water supply disrupted in Hadapsar Block C since morning residents suffering,Water Supply,Water Shortage,High,Pending,Hadapsar Ward,2024-08-04
GR-005,Exposed electrical wiring near Baner School children at risk urgent action needed,Electricity & Lighting,Electrical Hazard,Critical,Pending,Baner Ward,2024-08-05`

const EMPTY_ROW = { text: '', location_name: '', latitude: '', longitude: '', category: '', urgency: '' }

async function geocode(locationName: string): Promise<{ lat: number; lon: number } | null> {
  if (!locationName.trim()) return null
  try {
    const q = encodeURIComponent(locationName)
    const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${q}&format=json&limit=1`, {
      headers: { 'Accept-Language': 'en', 'User-Agent': 'CivicPulseAI/1.0' },
    })
    const data = await res.json()
    if (data?.[0]) return { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon) }
  } catch {}
  return null
}

function parseCSVLine(line: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') { inQuotes = !inQuotes }
    else if (line[i] === ',' && !inQuotes) { result.push(current.trim()); current = '' }
    else { current += line[i] }
  }
  result.push(current.trim())
  return result
}

function mapHeaders(headers: string[]): string[] {
  return headers.map(h => {
    const key = h.toLowerCase().trim().replace(/[^a-z0-9_ ]/g, '')
    return GOV_COLUMN_MAP[key] || key
  })
}

function urgencyToSeverity(urgency: string): number {
  return URGENCY_SEVERITY[urgency?.toLowerCase()?.trim()] || 3
}

export default function ImportPage() {
  const [rows, setRows] = useState([{ ...EMPTY_ROW }])
  const [submitting, setSubmitting] = useState(false)
  const [results, setResults] = useState<any[]>([])
  const [mode, setMode] = useState<'manual' | 'csv'>('manual')
  const [csvText, setCsvText] = useState('')
  const [parseError, setParseError] = useState('')
  const [parsedCount, setParsedCount] = useState(0)
  const [cityContext, setCityContext] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const updateRow = (i: number, field: string, value: string) =>
    setRows(r => r.map((row, idx) => idx === i ? { ...row, [field]: value } : row))
  const addRow = () => setRows(r => [...r, { ...EMPTY_ROW }])
  const removeRow = (i: number) => setRows(r => r.filter((_, idx) => idx !== i))

  const parseCSV = (raw: string) => {
    setParseError('')
    const lines = raw.trim().split('\n').filter(l => l.trim())
    if (lines.length < 2) { setParseError('Need at least 1 header row + 1 data row'); return }

    const headers = mapHeaders(parseCSVLine(lines[0]))
    const textIdx = headers.indexOf('text')

    if (textIdx === -1) {
      setParseError('Could not find complaint text column. Expected: Complaint_Text, Description, or Grievance_Description')
      return
    }

    const parsed = lines.slice(1).map(line => {
      const vals = parseCSVLine(line)
      const get = (field: string) => {
        const idx = headers.indexOf(field)
        return idx >= 0 ? (vals[idx] || '').trim() : ''
      }
      return {
        text: get('text'),
        location_name: get('location_name'),
        latitude: get('latitude'),
        longitude: get('longitude'),
        category: get('category'),
        urgency: get('urgency'),
        complaint_id: get('complaint_id'),
        sub_category: get('sub_category'),
        date: get('date'),
      }
    }).filter(r => r.text.length >= 5)

    if (!parsed.length) { setParseError('No valid rows found'); return }
    setRows(parsed.map(r => ({
      text: r.text,
      location_name: r.location_name,
      latitude: r.latitude,
      longitude: r.longitude,
      category: r.category,
      urgency: r.urgency,
    })))
    setParsedCount(parsed.length)
    setMode('manual')
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = ev => { parseCSV(ev.target?.result as string) }
    reader.readAsText(file)
  }

  const submitAll = async () => {
    const valid = rows.filter(r => r.text.trim().length >= 5)
    if (!valid.length) return
    setSubmitting(true)
    setResults([])
    const res: any[] = []
    for (const row of valid) {
      try {
        let lat = row.latitude ? parseFloat(row.latitude) : undefined
        let lon = row.longitude ? parseFloat(row.longitude) : undefined
        // geocode if no coords but location name present
        if ((!lat || !lon) && row.location_name) {
          const query = cityContext.trim() ? `${row.location_name}, ${cityContext.trim()}` : row.location_name
          const coords = await geocode(query)
          if (coords) { lat = coords.lat; lon = coords.lon }
          await new Promise(r => setTimeout(r, 1100)) // Nominatim rate limit: 1 req/sec
        }
        const r: any = await api.submitComplaint({
          original_text: row.text,
          location_name: row.location_name || undefined,
          latitude: lat,
          longitude: lon,
        })
        res.push({ text: row.text.slice(0, 55), status: r.status, issue_id: r.issue_id, ok: true, geocoded: !row.latitude && !!lat })
      } catch {
        res.push({ text: row.text.slice(0, 55), status: 'error', ok: false, geocoded: false })
      }
      setResults([...res])
    }
    setSubmitting(false)
  }

  const downloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'sample_government_complaints.csv'
    a.click()
  }

  const validCount = rows.filter(r => r.text.trim().length >= 5).length
  const successCount = results.filter(r => r.ok).length
  const linkedCount = results.filter(r => r.status === 'linked').length
  const newCount = results.filter(r => r.status === 'new_issue').length

  return (
    <div className="flex flex-col h-screen bg-[#0a0e1a]">
      <Header />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-5xl mx-auto space-y-6">

          <div>
            <h1 className="text-xl font-bold text-slate-100 mb-1">Bulk Data Import</h1>
            <p className="text-sm text-slate-500">
              Import grievance data from CPGRAMS or any government system.
              Supports columns: Complaint ID, Complaint Text, Category, Sub Category, Urgency Level, Ward Name, Grievance Date.
            </p>
          </div>

          {/* Supported columns info */}
          <div className="bg-blue-500/5 border border-blue-500/20 rounded-xl p-4">
            <div className="text-xs font-semibold text-blue-400 mb-2">SUPPORTED CSV COLUMNS (auto-detected)</div>
            <div className="flex flex-wrap gap-2">
              {['Complaint ID', 'Complaint_Text / Description', 'Category', 'Sub Category', 'Urgency_Level', 'Grievance Status', 'Ward Name', 'Grievance Date', 'Latitude', 'Longitude'].map(c => (
                <span key={c} className="text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded font-mono">{c}</span>
              ))}
            </div>
          </div>

          {/* Mode toggle */}
          <div className="flex gap-2 flex-wrap">
            {(['manual', 'csv'] as const).map(m => (
              <button key={m} onClick={() => setMode(m)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  mode === m ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                  : 'text-slate-500 hover:text-slate-300 bg-[#1a2235] border border-[#1e2d45]'
                }`}>
                {m === 'manual' ? 'Manual Entry' : 'CSV Import'}
              </button>
            ))}
            <button onClick={() => fileRef.current?.click()}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-slate-400 bg-[#1a2235] border border-[#1e2d45] hover:border-blue-500/30 transition-colors">
              <FileText size={14} /> Upload CSV File
            </button>
            <button onClick={downloadSample}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-slate-400 bg-[#1a2235] border border-[#1e2d45] hover:border-blue-500/30 transition-colors ml-auto">
              <Download size={14} /> Sample CSV
            </button>
            <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleFileUpload} />
          </div>

          {/* CSV paste mode */}
          {mode === 'csv' && (
            <div className="bg-[#1a2235] border border-[#1e2d45] rounded-xl p-4 space-y-3">
              <div className="text-xs text-slate-500 font-semibold">PASTE CSV DATA</div>
              <textarea
                value={csvText}
                onChange={e => setCsvText(e.target.value)}
                placeholder={SAMPLE_CSV}
                rows={10}
                className="w-full bg-[#111827] border border-[#1e2d45] rounded-lg px-3 py-2 text-xs text-slate-300 font-mono placeholder-slate-700 focus:outline-none focus:border-blue-500/50 resize-none"
              />
              {parseError && (
                <div className="flex items-center gap-2 text-xs text-red-400 bg-red-400/10 rounded p-2">
                  <AlertCircle size={12} /> {parseError}
                </div>
              )}
              <button onClick={() => parseCSV(csvText)}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-500/20 border border-blue-500/30 text-blue-400 text-sm font-medium hover:bg-blue-500/30 transition-colors">
                <Upload size={14} /> Parse & Preview
              </button>
            </div>
          )}

          {/* Manual / parsed table */}
          {mode === 'manual' && (
            <div className="bg-[#1a2235] border border-[#1e2d45] rounded-xl overflow-hidden">
              {parsedCount > 0 && (
                <div className="px-4 py-2 bg-green-500/10 border-b border-green-500/20 text-xs text-green-400">
                  ✓ {parsedCount} rows parsed from CSV — review and edit below
                </div>
              )}
              <div className="grid grid-cols-12 gap-0 border-b border-[#1e2d45] px-4 py-2 text-xs font-semibold text-slate-500">
                <div className="col-span-5">COMPLAINT TEXT *</div>
                <div className="col-span-3">WARD / LOCATION</div>
                <div className="col-span-2">CATEGORY</div>
                <div className="col-span-1">LAT</div>
                <div className="col-span-1"></div>
              </div>
              <div className="divide-y divide-[#1e2d45] max-h-96 overflow-y-auto">
                {rows.map((row, i) => (
                  <div key={i} className="grid grid-cols-12 gap-2 px-4 py-2 items-center">
                    <div className="col-span-5">
                      <input value={row.text} onChange={e => updateRow(i, 'text', e.target.value)}
                        placeholder="Complaint text..."
                        className="w-full bg-[#111827] border border-[#1e2d45] rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500/50" />
                    </div>
                    <div className="col-span-3">
                      <input value={row.location_name} onChange={e => updateRow(i, 'location_name', e.target.value)}
                        placeholder="Ward / Area"
                        className="w-full bg-[#111827] border border-[#1e2d45] rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500/50" />
                    </div>
                    <div className="col-span-2">
                      <input value={row.category} onChange={e => updateRow(i, 'category', e.target.value)}
                        placeholder="Category"
                        className="w-full bg-[#111827] border border-[#1e2d45] rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500/50" />
                    </div>
                    <div className="col-span-1">
                      <input value={row.latitude} onChange={e => updateRow(i, 'latitude', e.target.value)}
                        placeholder="Lat"
                        className="w-full bg-[#111827] border border-[#1e2d45] rounded px-2 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500/50 font-mono" />
                    </div>
                    <div className="col-span-1 flex justify-center">
                      <button onClick={() => removeRow(i)} className="text-slate-600 hover:text-red-400 transition-colors">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="px-4 py-3 border-t border-[#1e2d45] flex items-center gap-3">
                <button onClick={addRow} className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-blue-400 transition-colors">
                  <Plus size={13} /> Add Row
                </button>
                <span className="text-xs text-slate-600">{validCount} valid rows ready</span>
              </div>
            </div>
          )}

          {/* City context for geocoding */}
          <div className="bg-[#1a2235] border border-[#1e2d45] rounded-xl p-4 flex items-center gap-4">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">CITY / REGION CONTEXT <span className="text-slate-600 font-normal">(for auto-geocoding ward names)</span></label>
              <input
                value={cityContext}
                onChange={e => setCityContext(e.target.value)}
                placeholder="e.g. Pune, Maharashtra  or  Mumbai  or  Nagpur"
                className="w-full bg-[#111827] border border-[#1e2d45] rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500/50"
              />
            </div>
            <div className="text-xs text-slate-600 shrink-0 max-w-48">
              Ward names like "Kothrud" will be geocoded as "Kothrud, {cityContext || 'your city'}" for accurate map placement.
            </div>
          </div>

          {/* Submit */}
          <button onClick={submitAll} disabled={submitting || validCount === 0}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-semibold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
            {submitting
              ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Geocoding & importing {results.length}/{validCount}…</>
              : <><Upload size={15} /> Import {validCount} Complaint{validCount !== 1 ? 's' : ''}</>
            }
          </button>

          {/* Results */}
          {results.length > 0 && (
            <div className="bg-[#1a2235] border border-[#1e2d45] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#1e2d45] flex items-center gap-4 flex-wrap">
                <span className="text-sm font-semibold text-slate-300">Import Results</span>
                <span className="text-xs text-green-400">{successCount} processed</span>
                <span className="text-xs text-blue-400">{linkedCount} linked to existing issues</span>
                <span className="text-xs text-purple-400">{newCount} new issues created</span>
                {submitting && <span className="text-xs text-yellow-400 animate-pulse ml-auto">Processing…</span>}
              </div>
              <div className="divide-y divide-[#1e2d45] max-h-72 overflow-y-auto">
                {results.map((r, i) => (
                  <div key={i} className="px-4 py-2.5 flex items-center gap-3 text-xs">
                    {r.ok ? <CheckCircle size={13} className="text-green-400 shrink-0" />
                          : <AlertCircle size={13} className="text-red-400 shrink-0" />}
                    <span className="text-slate-300 flex-1 truncate">{r.text}…</span>
                    {r.geocoded && <span className="text-xs text-teal-400 shrink-0">📍 geocoded</span>}
                    <span className={`font-medium shrink-0 ${
                      r.status === 'linked' ? 'text-blue-400' :
                      r.status === 'new_issue' ? 'text-purple-400' :
                      r.status === 'stored' ? 'text-yellow-400' : 'text-red-400'
                    }`}>{r.status}</span>
                    {r.issue_id && <span className="font-mono text-slate-600 shrink-0">{r.issue_id.slice(0,8)}…</span>}
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  )
}
