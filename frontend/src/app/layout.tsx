import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'CivicPulse AI — Civic Issue Intelligence Center',
  description: 'See the problem behind the complaints.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#0a0e1a] text-slate-200 min-h-screen">{children}</body>
    </html>
  )
}
