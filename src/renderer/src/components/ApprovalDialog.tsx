import * as Dialog from '@radix-ui/react-dialog'
import { diffLines } from 'diff'
import { AlertTriangle, Check, FileDiff, KeyRound, ShieldCheck, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from './ui'
import { cn } from '../lib/utils'

export interface PendingApproval {
  title: string
  detail: string
  oldText?: string
  newText?: string
}

export function ApprovalDialog({ request, passwordRequired, onCancel, onApprove }: { request?: PendingApproval; passwordRequired: boolean; onCancel(): void; onApprove(password?: string): Promise<void> }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const changes = useMemo(() => request?.oldText !== undefined && request.newText !== undefined ? diffLines(request.oldText, request.newText) : [], [request])
  const approve = async () => {
    setWorking(true); setError('')
    try { await onApprove(password || undefined); setPassword('') }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Approval failed.') }
    finally { setWorking(false) }
  }
  return <Dialog.Root open={Boolean(request)} onOpenChange={(open) => !open && onCancel()}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[90] bg-slate-950/80 backdrop-blur-sm"/><Dialog.Content className="fixed left-1/2 top-1/2 z-[91] flex max-h-[90vh] w-[min(760px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-amber-400/20 bg-[#111827] shadow-2xl">
    <div className="flex shrink-0 items-start justify-between border-b border-white/8 px-5 py-4"><div className="flex gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-amber-400/10 text-amber-300"><ShieldCheck className="h-5 w-5"/></div><div><Dialog.Title className="text-base font-semibold text-white">{request?.title}</Dialog.Title><Dialog.Description className="mt-1 text-xs text-slate-400">Review this remote change before it is applied.</Dialog.Description></div></div><Button size="icon" variant="ghost" onClick={onCancel}><X className="h-4 w-4"/></Button></div>
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 scrollbar-thin"><div className="flex items-start gap-2 rounded-xl border border-amber-400/15 bg-amber-400/[.055] p-3 text-xs text-amber-100"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0"/><span className="whitespace-pre-wrap break-all">{request?.detail}</span></div>
      {changes.length > 0 && <div className="overflow-hidden rounded-xl border border-white/10 bg-slate-950/70"><div className="flex items-center gap-2 border-b border-white/8 px-3 py-2 text-[10px] font-semibold uppercase tracking-[.12em] text-slate-500"><FileDiff className="h-3.5 w-3.5"/>Text changes</div><pre className="max-h-[320px] overflow-auto p-0 font-mono text-[11px] leading-5 scrollbar-thin">{changes.map((part, index) => <div key={index} className={cn('whitespace-pre-wrap break-all border-l-2 px-3', part.added && 'border-emerald-400 bg-emerald-400/10 text-emerald-200', part.removed && 'border-rose-400 bg-rose-400/10 text-rose-200', !part.added && !part.removed && 'border-transparent text-slate-500')}><span className="mr-2 select-none opacity-60">{part.added ? '+' : part.removed ? '−' : ' '}</span>{part.value}</div>)}</pre></div>}
      {passwordRequired && <label><span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-400"><KeyRound className="h-3.5 w-3.5"/>Approval password</span><input autoFocus type="password" value={password} onChange={(event) => setPassword(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && void approve()} className="h-10 w-full rounded-lg border border-white/10 bg-slate-950/60 px-3 text-sm text-white outline-none focus:border-cyan-400/50" placeholder="Enter application password"/></label>}
      {error && <div className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</div>}
    </div>
    <div className="flex shrink-0 justify-end gap-2 border-t border-white/8 px-5 py-4"><Button variant="ghost" onClick={onCancel}>Cancel</Button><Button variant="primary" loading={working} onClick={() => void approve()}><Check className="h-4 w-4"/>Approve change</Button></div>
  </Dialog.Content></Dialog.Portal></Dialog.Root>
}
