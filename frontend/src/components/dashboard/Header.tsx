'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Map, FileText, BarChart2, Plus, Zap, Upload, User, Shield } from 'lucide-react'
import { cn } from '@/lib/utils'

export type Role = 'citizen' | 'dept_head'

export function useRole(): [Role, (r: Role) => void] {
  const [role, setRoleState] = useState<Role>('dept_head')
  useEffect(() => {
    const stored = localStorage.getItem('civicpulse_role') as Role | null
    if (stored) setRoleState(stored)
  }, [])
  const setRole = (r: Role) => {
    localStorage.setItem('civicpulse_role', r)
    setRoleState(r)
  }
  return [role, setRole]
}

export default function Header() {
  const [lastUpdate, setLastUpdate] = useState(0)
  const [role, setRole] = useRole()
  const pathname = usePathname()

  useEffect(() => {
    const t = setInterval(() => setLastUpdate(s => s + 1), 1000)
    return () => clearInterval(t)
  }, [])

  const deptNav = [
    { href: '/', label: 'Dashboard', icon: Map },
    { href: '/issues', label: 'Issues', icon: FileText },
    { href: '/import', label: 'Import', icon: Upload },
    { href: '/evaluate', label: 'Evaluation', icon: BarChart2 },
  ]
  const citizenNav = [
    { href: '/', label: 'Home', icon: Map },
    { href: '/submit', label: 'Submit', icon: Plus },
  ]
  const nav = role === 'dept_head' ? deptNav : citizenNav

  return (
    <header className="h-14 bg-[#111827] border-b border-[#1e2d45] flex items-center px-4 gap-4 shrink-0 z-50">
      <div className="flex items-center gap-2 mr-4">
        <div className="w-7 h-7 rounded-lg bg-blue-500/20 border border-blue-500/30 flex items-center justify-center">
          <Zap size={14} className="text-blue-400" />
        </div>
        <div>
          <div className="text-sm font-bold text-slate-100 leading-none">CivicPulse AI</div>
          <div className="text-xs text-slate-600 leading-none mt-0.5">Civic Issue Intelligence</div>
        </div>
      </div>

      <nav className="flex items-center gap-1">
        {nav.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors',
              pathname === href
                ? 'bg-blue-500/15 text-blue-400 border border-blue-500/20'
                : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800'
            )}
          >
            <Icon size={13} />{label}
          </Link>
        ))}
      </nav>

      <div className="ml-auto flex items-center gap-3">
        {/* Role toggle */}
        <div className="flex items-center bg-[#0a0e1a] border border-[#1e2d45] rounded-lg p-0.5">
          <button
            onClick={() => setRole('citizen')}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors',
              role === 'citizen' ? 'bg-blue-500/20 text-blue-400' : 'text-slate-600 hover:text-slate-400'
            )}
          >
            <User size={11} /> Citizen
          </button>
          <button
            onClick={() => setRole('dept_head')}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors',
              role === 'dept_head' ? 'bg-purple-500/20 text-purple-400' : 'text-slate-600 hover:text-slate-400'
            )}
          >
            <Shield size={11} /> Dept Head
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            LIVE
          </span>
          <span>· {lastUpdate}s ago</span>
        </div>
      </div>
    </header>
  )
}
