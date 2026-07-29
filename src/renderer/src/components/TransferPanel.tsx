import {
  Activity, ArrowDownToLine, ArrowUpFromLine, CheckCircle2, ChevronDown, ChevronUp,
  CircleX, Clock3, FolderSync, LoaderCircle, LogIn, LogOut, RotateCcw, ShieldCheck,
  TerminalSquare, TriangleAlert, X
} from 'lucide-react'
import { useState } from 'react'
import type { ActivityEvent, TransferItem } from '../../../shared/types'
import { api } from '../lib/api'
import { cn, formatSize } from '../lib/utils'
import { Badge, Button, Progress } from './ui'

interface ActivityPanelProps {
  transfers: TransferItem[]
  activities: ActivityEvent[]
  collapsed: boolean
  height: number
  onCollapsedChange(value: boolean): void
  onResizeStart(event: React.PointerEvent): void
}

export function TransferPanel({ transfers, activities, collapsed, height, onCollapsedChange, onResizeStart }: ActivityPanelProps) {
  const [tab, setTab] = useState<'activity' | 'transfers'>('activity')
  const active = transfers.filter((item) => ['queued', 'transferring'].includes(item.status)).length
  const complete = transfers.filter((item) => item.status === 'completed').length
  return <section className="relative flex shrink-0 flex-col overflow-hidden border-t border-white/[.075] bg-[#0d1420]/95" style={{ height: collapsed ? 40 : height }}>
    {!collapsed && <div className="resize-handle absolute inset-x-0 top-0 z-10 h-1.5 -translate-y-1/2 cursor-row-resize" onPointerDown={onResizeStart}><span className="absolute left-1/2 top-0 h-1 w-14 -translate-x-1/2 rounded-full bg-white/10 transition-colors group-hover:bg-cyan-400/40"/></div>}
    <div className="flex h-10 shrink-0 items-center justify-between px-3">
      <div className="flex h-full items-end gap-1">
        <button className={cn('flex h-9 items-center gap-2 border-b-2 px-2 text-[10px] font-semibold uppercase tracking-[.12em] transition', tab === 'activity' ? 'border-cyan-400 text-slate-200' : 'border-transparent text-slate-600 hover:text-slate-300')} onClick={() => { setTab('activity'); if (collapsed) onCollapsedChange(false) }}><Activity className="h-3.5 w-3.5"/>Activity{activities.length > 0 && <span className="rounded bg-white/[.06] px-1.5 py-0.5 text-[9px]">{activities.length}</span>}</button>
        <button className={cn('flex h-9 items-center gap-2 border-b-2 px-2 text-[10px] font-semibold uppercase tracking-[.12em] transition', tab === 'transfers' ? 'border-cyan-400 text-slate-200' : 'border-transparent text-slate-600 hover:text-slate-300')} onClick={() => { setTab('transfers'); if (collapsed) onCollapsedChange(false) }}><FolderSync className="h-3.5 w-3.5"/>Transfers{active > 0 && <Badge tone="cyan">{active}</Badge>}</button>
      </div>
      <button className="flex items-center gap-3 px-1 text-[10px] text-slate-600 hover:text-slate-300" onClick={() => onCollapsedChange(!collapsed)}><span>{complete} completed</span>{collapsed ? <ChevronUp className="h-4 w-4"/> : <ChevronDown className="h-4 w-4"/>}</button>
    </div>
    {!collapsed && tab === 'activity' && <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 scrollbar-thin" data-testid="activity-scroll">{activities.length === 0 ? <Empty text="Connection and file activity will appear here"/> : <div className="space-y-1">{activities.map((item) => <ActivityRow key={item.id} item={item}/>)}</div>}</div>}
    {!collapsed && tab === 'transfers' && <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 scrollbar-thin" data-testid="transfer-scroll">{transfers.length === 0 ? <Empty text="Uploads and downloads will appear here"/> : <div className="space-y-1">{transfers.map((item) => <TransferRow key={item.id} item={item}/>)}</div>}</div>}
  </section>
}

function Empty({ text }: { text: string }) {
  return <div className="grid h-full min-h-20 place-items-center text-xs text-slate-600">{text}</div>
}

function ActivityRow({ item }: { item: ActivityEvent }) {
  const icon = item.kind === 'connecting' ? <LoaderCircle className="h-4 w-4 animate-spin"/> :
    item.kind === 'connected' ? <LogIn className="h-4 w-4"/> :
    item.kind === 'disconnecting' ? <LoaderCircle className="h-4 w-4 animate-spin"/> :
    item.kind === 'disconnected' ? <LogOut className="h-4 w-4"/> :
    item.kind === 'upload' ? <ArrowUpFromLine className="h-4 w-4"/> :
    item.kind === 'download' ? <ArrowDownToLine className="h-4 w-4"/> :
    item.kind === 'approval' ? <ShieldCheck className="h-4 w-4"/> :
    item.kind === 'error' ? <TriangleAlert className="h-4 w-4"/> : <TerminalSquare className="h-4 w-4"/>
  return <div className="grid min-h-11 grid-cols-[32px_minmax(180px,1fr)_110px] items-center gap-3 rounded-lg border border-transparent px-2 py-1.5 hover:border-white/[.055] hover:bg-white/[.025]">
    <div className={cn('grid h-8 w-8 place-items-center rounded-lg', item.severity === 'success' && 'bg-emerald-400/10 text-emerald-300', item.severity === 'error' && 'bg-rose-400/10 text-rose-300', item.severity === 'warning' && 'bg-amber-400/10 text-amber-300', item.severity === 'info' && 'bg-cyan-400/10 text-cyan-300')}>{icon}</div>
    <div className="min-w-0"><div className="truncate text-xs font-medium text-slate-200">{item.message}</div>{item.detail && <div className="mt-0.5 truncate text-[10px] text-slate-600">{item.detail}</div>}</div>
    <time className="text-right text-[10px] tabular-nums text-slate-600" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>
  </div>
}

function TransferRow({ item }: { item: TransferItem }) {
  const percent = item.totalBytes ? item.transferredBytes / item.totalBytes * 100 : 0
  const statusTone = item.status === 'completed' ? 'green' : item.status === 'failed' ? 'rose' : item.status === 'transferring' ? 'cyan' : 'neutral'
  return <div className="grid grid-cols-[32px_minmax(180px,1.3fr)_minmax(160px,1fr)_90px_34px] items-center gap-3 rounded-lg border border-transparent px-2 py-2 hover:border-white/[.055] hover:bg-white/[.025]"><div className={cn('grid h-8 w-8 place-items-center rounded-lg', item.direction === 'upload' ? 'bg-cyan-400/10 text-cyan-300' : 'bg-violet-400/10 text-violet-300')}>{item.direction === 'upload' ? <ArrowUpFromLine className="h-4 w-4"/> : <ArrowDownToLine className="h-4 w-4"/>}</div><div className="min-w-0"><div className="truncate text-xs font-medium text-slate-200">{item.name}</div><div className="mt-0.5 truncate text-[10px] text-slate-600">{item.direction === 'upload' ? item.remotePath : item.localPath}</div></div><div><div className="mb-1.5 flex justify-between text-[10px] text-slate-500"><span>{formatSize(item.transferredBytes)} / {formatSize(item.totalBytes)}</span><span className="tabular-nums text-slate-400">{Math.round(percent)}%</span></div><Progress value={percent} status={item.status === 'completed' ? 'done' : item.status === 'failed' ? 'failed' : 'active'}/></div><Badge tone={statusTone}>{item.status === 'transferring' ? <><Clock3 className="mr-1 h-2.5 w-2.5"/>active</> : item.status === 'completed' ? <><CheckCircle2 className="mr-1 h-2.5 w-2.5"/>done</> : item.status}</Badge><div>{item.status === 'queued' && <Button size="icon" variant="ghost" onClick={() => api.transfers.cancel(item.id)} title="Cancel"><X className="h-3.5 w-3.5"/></Button>}{['failed', 'cancelled'].includes(item.status) && <Button size="icon" variant="ghost" onClick={() => api.transfers.retry(item.id)} title="Retry"><RotateCcw className="h-3.5 w-3.5"/></Button>}{item.status === 'failed' && <CircleX className="h-4 w-4 text-rose-400"/>}</div></div>
}
