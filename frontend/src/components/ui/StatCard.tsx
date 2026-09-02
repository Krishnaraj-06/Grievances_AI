'use client'
import { cn } from '@/lib/utils'
import type { LucideIcon } from 'lucide-react'

interface StatCardProps {
  label: string
  value: number | string
  icon: LucideIcon
  accent?: string
  sub?: string
}

export function StatCard({ label, value, icon: Icon, accent = 'text-blue-400', sub }: StatCardProps) {
  return (
    <div className="bg-[#1a2235] border border-[#1e2d45] rounded-xl p-4 flex items-start gap-3 hover:border-blue-500/30 transition-colors">
      <div className={cn('p-2 rounded-lg bg-slate-800/60', accent)}>
        <Icon size={16} />
      </div>
      <div className="min-w-0">
        <div className="text-2xl font-bold text-slate-100 tabular-nums">{value}</div>
        <div className="text-xs text-slate-500 mt-0.5">{label}</div>
        {sub && <div className="text-xs text-slate-600 mt-0.5">{sub}</div>}
      </div>
    </div>
  )
}
