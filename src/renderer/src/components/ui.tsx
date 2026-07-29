import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import { cn } from '../lib/utils'

export function Button({ className, variant = 'secondary', size = 'md', loading, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md' | 'icon'; loading?: boolean }) {
  return <button className={cn('inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border text-sm font-medium transition-all focus:outline-none focus:ring-2 focus:ring-cyan-400/50 disabled:pointer-events-none disabled:opacity-40', variant === 'primary' && 'border-cyan-400/30 bg-cyan-400 text-slate-950 shadow-[0_8px_24px_rgba(34,211,238,.16)] hover:bg-cyan-300', variant === 'secondary' && 'border-white/10 bg-white/[.055] text-slate-200 hover:border-white/20 hover:bg-white/[.09]', variant === 'ghost' && 'border-transparent bg-transparent text-slate-400 hover:bg-white/[.06] hover:text-white', variant === 'danger' && 'border-rose-500/20 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20', size === 'sm' && 'h-8 px-2.5 text-xs', size === 'md' && 'h-9 px-3.5', size === 'icon' && 'h-8 w-8 p-0', className)} {...props}>{loading && <LoaderCircle className="h-4 w-4 animate-spin" />}{children}</button>
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'cyan' | 'amber' | 'green' | 'rose' }) {
  return <span className={cn('inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[.11em]', tone === 'neutral' && 'border-white/10 bg-white/5 text-slate-400', tone === 'cyan' && 'border-cyan-400/20 bg-cyan-400/10 text-cyan-300', tone === 'amber' && 'border-amber-400/20 bg-amber-400/10 text-amber-300', tone === 'green' && 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300', tone === 'rose' && 'border-rose-400/20 bg-rose-400/10 text-rose-300')}>{children}</span>
}

export function Progress({ value, status = 'active' }: { value: number; status?: 'active' | 'done' | 'failed' }) {
  return <div className="h-1.5 overflow-hidden rounded-full bg-slate-800/90"><div className={cn('h-full rounded-full transition-[width] duration-500', status === 'active' && 'bg-gradient-to-r from-cyan-500 via-cyan-300 to-emerald-300 shadow-[0_0_12px_rgba(34,211,238,.55)]', status === 'done' && 'bg-emerald-400', status === 'failed' && 'bg-rose-400')} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>
}
