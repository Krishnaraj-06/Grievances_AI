'use client'
import { cn } from '@/lib/utils'

interface ConfidenceBarProps {
  value: number // 0-1
  label?: string
  showPct?: boolean
  size?: 'sm' | 'md'
}

export function ConfidenceBar({ value, label, showPct = true, size = 'md' }: ConfidenceBarProps) {
  const pct = Math.round(value * 100)
  const color = pct >= 80 ? 'bg-green-400' : pct >= 60 ? 'bg-blue-400' : pct >= 40 ? 'bg-yellow-400' : 'bg-red-400'

  return (
    <div className="w-full">
      {(label || showPct) && (
        <div className="flex justify-between items-center mb-1">
          {label && <span className="text-xs text-slate-400">{label}</span>}
          {showPct && <span className="text-xs font-mono font-semibold text-slate-200">{pct}%</span>}
        </div>
      )}
      <div className={cn('w-full rounded-full bg-slate-800', size === 'sm' ? 'h-1' : 'h-1.5')}>
        <div
          className={cn('h-full rounded-full transition-all duration-700', color)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

export function SignalBar({ label, value, weight }: { label: string; value: number; weight: number }) {
  const pct = Math.round(value * 100)
  const contribution = Math.round(value * weight * 100)
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono text-slate-300">{pct}% <span className="text-slate-600">×{weight}</span></span>
      </div>
      <div className="h-1 w-full rounded-full bg-slate-800">
        <div className="h-full rounded-full bg-blue-500/70 transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
