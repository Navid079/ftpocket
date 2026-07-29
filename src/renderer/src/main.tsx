import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { createRoot } from 'react-dom/client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownToLine, ArrowUpFromLine, CheckCircle2, Cloud, Code2, Edit3, FolderPlus,
  KeyRound, LoaderCircle, Lock, Menu, Moon, MoreHorizontal, Network, Pencil, Plus,
  Search, Server, Settings, ShieldCheck, Sun, Trash2, Upload, X
} from 'lucide-react'
import type {
  ActivityEvent, AppSettings, ConnectionProfile, RemoteEntry, SecurityState,
  SessionInfo, TransferItem
} from '../../shared/types'
import { ApprovalDialog, type PendingApproval } from './components/ApprovalDialog'
import { FilePane } from './components/FilePane'
import { ProfileDialog } from './components/ProfileDialog'
import { LockScreen, SecuritySettingsDialog } from './components/SecurityDialogs'
import { TransferPanel } from './components/TransferPanel'
import { Badge, Button } from './components/ui'
import { api, isBrowserPreview } from './lib/api'
import { baseName, cn, joinRemote, parentPath } from './lib/utils'
import './styles.css'

type EditorState = { path: string; content: string; originalContent: string }
type ApprovalState = { request: PendingApproval; sessionId: string; resolve(token?: string): void }

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const readNumber = (key: string, fallback: number) => {
  const value = Number(localStorage.getItem(key))
  return Number.isFinite(value) && value > 0 ? value : fallback
}

function applyTheme(theme: AppSettings['theme']) {
  const resolved = theme === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : theme
  document.documentElement.dataset.theme = resolved
}

function App() {
  const [profiles, setProfiles] = useState<ConnectionProfile[]>([])
  const [sessions, setSessions] = useState<SessionInfo[]>([])
  const [activeId, setActiveId] = useState<string>()
  const [localPath, setLocalPath] = useState('/')
  const [localEntries, setLocalEntries] = useState<RemoteEntry[]>([])
  const [remoteEntries, setRemoteEntries] = useState<RemoteEntry[]>([])
  const [selectedLocal, setSelectedLocal] = useState<RemoteEntry>()
  const [selectedRemote, setSelectedRemote] = useState<RemoteEntry>()
  const [transfers, setTransfers] = useState<TransferItem[]>([])
  const [activities, setActivities] = useState<ActivityEvent[]>([])
  const [dialogProfile, setDialogProfile] = useState<ConnectionProfile | 'new'>()
  const [editor, setEditor] = useState<EditorState>()
  const [approval, setApproval] = useState<ApprovalState>()
  const [security, setSecurity] = useState<SecurityState>()
  const [securitySettingsOpen, setSecuritySettingsOpen] = useState(false)
  const [notice, setNotice] = useState<{ message: string; tone: 'success' | 'error' }>()
  const [sidebarSearch, setSidebarSearch] = useState('')
  const [activityCollapsed, setActivityCollapsed] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [connectingProfileIds, setConnectingProfileIds] = useState<Set<string>>(new Set())
  const [sidebarWidth, setSidebarWidth] = useState(() => readNumber('ftpocket.sidebarWidth', 264))
  const [paneSplit, setPaneSplit] = useState(() => readNumber('ftpocket.paneSplit', 50))
  const [activityHeight, setActivityHeight] = useState(() => readNumber('ftpocket.activityHeight', 220))
  const loadedRef = useRef(false)

  const activeSession = sessions.find((item) => item.id === activeId)
  const activeProfile = profiles.find((item) => item.id === activeSession?.profileId)
  const filteredProfiles = useMemo(() => profiles.filter((profile) => `${profile.name} ${profile.host}`.toLowerCase().includes(sidebarSearch.toLowerCase())), [profiles, sidebarSearch])
  const totalActive = transfers.filter((item) => ['queued', 'transferring'].includes(item.status)).length

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setNotice({ message, tone })
    window.setTimeout(() => setNotice(undefined), 4_000)
  }, [])

  const refreshProfiles = useCallback(async () => setProfiles(await api.profiles.list()), [])
  const refreshLocal = useCallback(async (directory = localPath) => {
    try { setLocalEntries(await api.localFiles.list(directory)); setLocalPath(directory) }
    catch (error) { notify(error instanceof Error ? error.message : 'Could not read local folder.', 'error') }
  }, [localPath, notify])
  const refreshRemote = useCallback(async (sessionId = activeId) => {
    if (!sessionId) return
    try { setRemoteEntries(await api.remote.list(sessionId)) }
    catch (error) { notify(error instanceof Error ? error.message : 'Could not read remote folder.', 'error') }
  }, [activeId, notify])

  const loadData = useCallback(async () => {
    if (loadedRef.current) return
    const [profileList, sessionList, transferList, activityList, files] = await Promise.all([
      api.profiles.list(), api.sessions.list(), api.transfers.list(), api.activity.list(), api.localFiles.list('/')
    ])
    setProfiles(profileList); setSessions(sessionList); setTransfers(transferList); setActivities(activityList); setLocalEntries(files)
    if (sessionList[0]) setActiveId(sessionList[0].id)
    loadedRef.current = true
  }, [])

  useEffect(() => {
    void api.security.status().then((state) => {
      setSecurity(state); applyTheme(state.theme)
      if (!state.locked) void loadData().catch((error) => notify(error instanceof Error ? error.message : 'Application data could not be loaded.', 'error'))
    })
    const stopTransfers = api.on('transfers:changed', (items) => setTransfers(items as TransferItem[]))
    const stopSessions = api.on('sessions:changed', (items) => setSessions(items as SessionInfo[]))
    const stopActivity = api.on('activity:event', (value) => setActivities((old) => [value as ActivityEvent, ...old.filter((item) => item.id !== (value as ActivityEvent).id)].slice(0, 500)))
    const stopSettings = api.on('settings:changed', (value) => {
      const settings = value as AppSettings
      applyTheme(settings.theme)
      setSecurity((old) => old ? { ...old, theme: settings.theme, appLockEnabled: settings.appLockEnabled, notificationsEnabled: settings.notificationsEnabled } : old)
    })
    const stopLock = api.on('security:locked', (value) => setSecurity((old) => old ? { ...old, locked: Boolean(value) } : old))
    return () => { stopTransfers(); stopSessions(); stopActivity(); stopSettings(); stopLock() }
  }, [loadData, notify])

  useEffect(() => {
    if (security?.theme !== 'system') return
    const media = matchMedia('(prefers-color-scheme: light)')
    const update = () => applyTheme('system')
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [security?.theme])

  useEffect(() => { localStorage.setItem('ftpocket.sidebarWidth', String(sidebarWidth)) }, [sidebarWidth])
  useEffect(() => { localStorage.setItem('ftpocket.paneSplit', String(paneSplit)) }, [paneSplit])
  useEffect(() => { localStorage.setItem('ftpocket.activityHeight', String(activityHeight)) }, [activityHeight])

  useEffect(() => {
    setSelectedRemote(undefined); setRemoteEntries([])
    if (activeId && !security?.locked) void refreshRemote(activeId)
  }, [activeId, security?.locked, refreshRemote])

  const connect = useCallback(async (profile: ConnectionProfile) => {
    const existing = sessions.find((item) => item.profileId === profile.id)
    if (existing) { setActiveId(existing.id); return }
    setConnectingProfileIds((old) => new Set(old).add(profile.id))
    try {
      const result = await api.sessions.connect(profile.id)
      setSessions((old) => old.some((item) => item.id === result.session.id) ? old : [...old, result.session])
      setActiveId(result.session.id)
      if (result.trustFingerprint) {
        if (confirm(`Trust this SSH fingerprint for ${profile.host}?\n\n${result.trustFingerprint}`)) await api.profiles.trust(profile.id, result.trustFingerprint)
        else notify('Connected once without saving host trust.', 'error')
      } else notify(`Connected to ${profile.name}`)
    } catch (error) { notify(error instanceof Error ? error.message : 'Connection failed.', 'error') }
    finally { setConnectingProfileIds((old) => { const next = new Set(old); next.delete(profile.id); return next }) }
  }, [notify, sessions])

  const disconnect = useCallback(async (sessionId: string) => {
    try {
      await api.sessions.disconnect(sessionId)
      setSessions((old) => {
        const remaining = old.filter((item) => item.id !== sessionId)
        if (activeId === sessionId) setActiveId(remaining[0]?.id)
        return remaining
      })
    } catch (error) { notify(error instanceof Error ? error.message : 'Could not disconnect.', 'error') }
  }, [activeId, notify])

  const requestApproval = useCallback((request: PendingApproval, sessionId = activeId): Promise<string | undefined> => {
    const sessionProfile = profiles.find((profile) => profile.id === sessions.find((item) => item.id === sessionId)?.profileId)
    if (!sessionId || !sessionProfile?.approveOnChange) return Promise.resolve(undefined)
    return new Promise((resolve) => setApproval({ request, sessionId, resolve }))
  }, [activeId, profiles, sessions])

  const changeRemoteDirectory = async (target: string) => {
    if (!activeId) return
    try {
      const currentPath = await api.remote.cd(activeId, target)
      setSessions((old) => old.map((item) => item.id === activeId ? { ...item, currentPath } : item))
      setSelectedRemote(undefined); await refreshRemote()
    } catch (error) { notify(error instanceof Error ? error.message : 'Could not open remote folder.', 'error') }
  }

  const uploadSelected = async () => {
    if (!activeId || !activeSession || !selectedLocal || selectedLocal.type !== 'file') return
    const target = joinRemote(activeSession.currentPath, selectedLocal.name)
    const token = await requestApproval({ title: `Upload ${selectedLocal.name}?`, detail: `A new or replacement file will be written to:\n${target}` })
    if (activeProfile?.approveOnChange && !token) return
    await api.transfers.upload(activeId, selectedLocal.path, target, token)
    notify(`Upload queued: ${selectedLocal.name}`)
  }

  const uploadFromPicker = useCallback(async () => {
    if (!activeId || !activeSession) return
    const files = await api.localFiles.chooseFiles()
    if (!files.length) return
    const detail = files.map((file) => joinRemote(activeSession.currentPath, baseName(file))).join('\n')
    const token = await requestApproval({ title: `Upload ${files.length} file${files.length === 1 ? '' : 's'}?`, detail })
    if (activeProfile?.approveOnChange && !token) return
    for (const file of files) await api.transfers.upload(activeId, file, joinRemote(activeSession.currentPath, baseName(file)), token)
    notify(`${files.length} upload${files.length === 1 ? '' : 's'} queued`)
  }, [activeId, activeProfile?.approveOnChange, activeSession, notify, requestApproval])

  const downloadSelected = async () => {
    if (!activeId || !selectedRemote || selectedRemote.type !== 'file') return
    await api.transfers.download(activeId, selectedRemote.path, `${localPath.replace(/\/$/, '')}/${selectedRemote.name}`, selectedRemote.size)
    notify(`Download queued: ${selectedRemote.name}`)
  }

  const remoteAction = async (action: 'mkdir' | 'rename' | 'remove' | 'chmod') => {
    if (!activeId || !activeSession) return
    const selected = selectedRemote
    const value = action === 'mkdir' ? prompt('New remote folder name') : action === 'rename' ? prompt('New name', selected?.name) : action === 'chmod' ? prompt('Permissions', selected?.permissions ?? '644') : selected && confirm(`Delete ${selected.name}?`) ? 'yes' : undefined
    if (!value) return
    const args = action === 'mkdir' ? [joinRemote(activeSession.currentPath, value)] :
      action === 'rename' && selected ? [selected.path, joinRemote(activeSession.currentPath, value)] :
      action === 'chmod' && selected ? [selected.path, value] :
      action === 'remove' && selected ? [selected.path, String(selected.type === 'directory')] : []
    if (!args.length) return
    const labels = { mkdir: 'Create remote folder', rename: 'Rename remote item', remove: 'Delete remote item', chmod: 'Change remote permissions' }
    const token = await requestApproval({ title: `${labels[action]}?`, detail: args.join('\n→ ') })
    if (activeProfile?.approveOnChange && !token) return
    try {
      await api.remote.operation(activeId, action, args, token)
      setSelectedRemote(undefined); await refreshRemote(); notify('Remote server updated')
    } catch (error) { notify(error instanceof Error ? error.message : 'Remote action failed.', 'error') }
  }

  const editRemote = async () => {
    if (!activeId || !selectedRemote || selectedRemote.type !== 'file') return
    try {
      const content = await api.remote.readText(activeId, selectedRemote.path)
      setEditor({ path: selectedRemote.path, content, originalContent: content })
    } catch (error) { notify(error instanceof Error ? error.message : 'Could not open the remote file.', 'error') }
  }

  const saveEditor = async () => {
    if (!activeId || !editor) return
    const token = await requestApproval({ title: `Save ${baseName(editor.path)}?`, detail: `The remote text file will be changed:\n${editor.path}`, oldText: editor.originalContent, newText: editor.content })
    if (activeProfile?.approveOnChange && !token) return
    try {
      await api.remote.writeText(activeId, editor.path, editor.content, token)
      setEditor(undefined); await refreshRemote(); notify('Remote file saved')
    } catch (error) { notify(error instanceof Error ? error.message : 'Remote file could not be saved.', 'error') }
  }

  const toggleTheme = () => {
    const effective = document.documentElement.dataset.theme
    const next = effective === 'dark' ? 'light' : 'dark'
    applyTheme(next); setSecurity((old) => old ? { ...old, theme: next } : old); void api.settings.theme(next)
  }

  const chooseLocalFolder = useCallback(async () => {
    const directory = await api.localFiles.chooseDirectory()
    if (directory) await refreshLocal(directory)
  }, [refreshLocal])

  useEffect(() => api.on('ui:command', (value) => {
    const command = String(value)
    if (command === 'new-connection') setDialogProfile('new')
    if (command === 'choose-local-folder') void chooseLocalFolder()
    if (command === 'connect-selected' && profiles[0]) void connect(profiles[0])
    if (command === 'disconnect-active' && activeId) void disconnect(activeId)
    if (command === 'refresh-remote') void refreshRemote()
    if (command === 'upload-files') void uploadFromPicker()
    if (command === 'show-activity') setActivityCollapsed(false)
    if (command === 'settings') setSecuritySettingsOpen(true)
  }), [activeId, chooseLocalFolder, connect, disconnect, profiles, refreshRemote, uploadFromPicker])

  const beginSidebarResize = (event: React.PointerEvent) => {
    event.preventDefault()
    const start = event.clientX; const initial = sidebarWidth
    const move = (next: PointerEvent) => setSidebarWidth(clamp(initial + next.clientX - start, 210, 390))
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  const beginPaneResize = (event: React.PointerEvent) => {
    event.preventDefault()
    const container = event.currentTarget.parentElement
    if (!container) return
    const move = (next: PointerEvent) => setPaneSplit(clamp((next.clientX - container.getBoundingClientRect().left) / container.clientWidth * 100, 24, 76))
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  const beginActivityResize = (event: React.PointerEvent) => {
    event.preventDefault()
    const start = event.clientY; const initial = activityHeight
    const move = (next: PointerEvent) => setActivityHeight(clamp(initial + start - next.clientY, 120, Math.min(460, window.innerHeight * .55)))
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }

  if (!security) return <div className="grid h-screen place-items-center bg-[#090e17] text-cyan-300"><LoaderCircle className="h-7 w-7 animate-spin"/></div>
  if (security.locked) return <LockScreen onUnlocked={(state) => { setSecurity(state); applyTheme(state.theme); void loadData().catch((error) => notify(error instanceof Error ? error.message : 'Could not load FTPocket.', 'error')) }}/>

  return <div className="app-shell flex h-screen min-h-0 overflow-hidden bg-[#090e17] text-slate-200">
    <aside className={cn('relative flex shrink-0 flex-col overflow-visible border-r border-white/[.07] bg-[#0c121d]/95', !sidebarOpen && 'border-r-0')} style={{ width: sidebarOpen ? sidebarWidth : 0 }}>
      <div className={cn('flex h-full min-h-0 flex-col overflow-hidden', !sidebarOpen && 'invisible')}>
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-white/[.07] px-4"><div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-cyan-300 to-blue-500 text-slate-950 shadow-lg shadow-cyan-500/15"><Network className="h-5 w-5"/></div><div><div className="text-sm font-bold tracking-tight text-white">FTPocket</div><div className="text-[9px] font-semibold uppercase tracking-[.18em] text-slate-600">FTP · FTPS · SFTP</div></div></div>
        <div className="shrink-0 space-y-3 p-3"><Button variant="primary" className="w-full" onClick={() => setDialogProfile('new')}><Plus className="h-4 w-4"/>New connection</Button><div className="flex h-9 items-center gap-2 rounded-lg border border-white/[.07] bg-slate-950/40 px-2.5"><Search className="h-3.5 w-3.5 text-slate-600"/><input className="min-w-0 flex-1 bg-transparent text-xs text-slate-300 outline-none placeholder:text-slate-600" placeholder="Search servers…" value={sidebarSearch} onChange={(event) => setSidebarSearch(event.target.value)}/></div></div>
        <div className="flex min-h-0 flex-1 flex-col px-2"><div className="flex h-7 shrink-0 items-center justify-between px-2 text-[9px] font-semibold uppercase tracking-[.14em] text-slate-600"><span>Saved servers</span><span>{filteredProfiles.length}</span></div><div className="min-h-0 flex-1 space-y-1 overflow-y-auto pb-3 scrollbar-thin" data-testid="server-scroll">{filteredProfiles.map((profile) => <ServerCard key={profile.id} profile={profile} connected={sessions.some((item) => item.profileId === profile.id)} connecting={connectingProfileIds.has(profile.id)} onConnect={() => void connect(profile)} onEdit={() => setDialogProfile(profile)} onDelete={async () => { if (confirm(`Delete ${profile.name}?`)) { await api.profiles.remove(profile.id); await refreshProfiles() } }}/>)}</div></div>
        <div className="shrink-0 border-t border-white/[.07] p-3"><div className="flex items-center gap-2 rounded-lg bg-emerald-400/[.055] px-2.5 py-2 text-[10px] text-emerald-300/80"><ShieldCheck className="h-3.5 w-3.5"/><span>Secrets secured by system keychain</span></div></div>
      </div>
      {sidebarOpen && <div className="resize-handle absolute -right-1 top-0 z-30 h-full w-2 cursor-col-resize" onPointerDown={beginSidebarResize}/>}
    </aside>

    <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-white/[.07] bg-[#0c121d]/80 px-3 backdrop-blur-xl">
        <div className="flex min-w-0 items-center gap-2"><Button variant="ghost" size="icon" onClick={() => setSidebarOpen(!sidebarOpen)}><Menu className="h-4 w-4"/></Button><div className="hidden h-6 w-px bg-white/[.07] sm:block"/><div className="hidden min-w-0 sm:block"><div className="flex items-center gap-2 text-xs font-semibold text-slate-200">{activeSession ? <><Cloud className="h-3.5 w-3.5 text-emerald-300"/>{activeSession.profileName}</> : 'File workspace'}</div><div className="mt-0.5 text-[10px] text-slate-600">{activeSession ? `${activeProfile?.username}@${activeProfile?.host}:${activeProfile?.port}` : 'Connect to a server to begin'}</div></div></div>
        <div className="flex items-center gap-2">{isBrowserPreview && <Badge tone="amber">browser preview</Badge>}{totalActive > 0 && <Badge tone="cyan">{totalActive} transferring</Badge>}{security.appLockEnabled && <Button variant="ghost" size="icon" onClick={() => void api.security.lock()} title="Lock FTPocket"><Lock className="h-4 w-4"/></Button>}<Button variant="ghost" size="icon" onClick={() => setSecuritySettingsOpen(true)} title="Security and background settings"><Settings className="h-4 w-4"/></Button><Button variant="ghost" size="icon" onClick={toggleTheme} title="Toggle theme">{document.documentElement.dataset.theme === 'dark' ? <Sun className="h-4 w-4"/> : <Moon className="h-4 w-4"/>}</Button><Button variant="primary" onClick={() => void uploadFromPicker()} disabled={!activeId}><Upload className="h-4 w-4"/>Upload files</Button></div>
      </header>

      <div className="flex h-11 shrink-0 items-end gap-1 overflow-x-auto border-b border-white/[.07] bg-[#0b111b] px-3 scrollbar-thin">{sessions.map((item) => <button key={item.id} className={cn('group flex h-9 min-w-0 max-w-56 items-center gap-2 rounded-t-lg border border-transparent px-3 text-xs transition', activeId === item.id ? 'border-white/[.07] border-b-[#111827] bg-[#111827] text-white' : 'text-slate-500 hover:bg-white/[.035] hover:text-slate-300')} onClick={() => setActiveId(item.id)}><span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', activeId === item.id ? 'bg-emerald-300 shadow-[0_0_8px_#6ee7b7]' : 'bg-slate-700')}/><span className="truncate">{item.profileName}</span><X className="h-3 w-3 shrink-0 opacity-0 transition hover:text-rose-300 group-hover:opacity-100" onClick={(event) => { event.stopPropagation(); void disconnect(item.id) }}/></button>)}{sessions.length === 0 && <div className="flex h-10 items-center text-[11px] text-slate-600">No active sessions</div>}</div>

      <div className="flex h-12 shrink-0 items-center gap-1.5 overflow-x-auto border-b border-white/[.07] bg-[#0e1521] px-3 scrollbar-thin"><Button size="sm" variant="secondary" onClick={() => void uploadSelected()} disabled={!activeId || selectedLocal?.type !== 'file'}><ArrowUpFromLine className="h-3.5 w-3.5"/>Upload</Button><Button size="sm" variant="secondary" onClick={() => void downloadSelected()} disabled={!activeId || selectedRemote?.type !== 'file'}><ArrowDownToLine className="h-3.5 w-3.5"/>Download</Button><div className="mx-1 h-5 w-px shrink-0 bg-white/[.08]"/><Button size="sm" variant="ghost" onClick={() => void remoteAction('mkdir')} disabled={!activeId}><FolderPlus className="h-3.5 w-3.5"/>New folder</Button><Button size="sm" variant="ghost" onClick={() => void remoteAction('rename')} disabled={!selectedRemote}><Pencil className="h-3.5 w-3.5"/>Rename</Button><Button size="sm" variant="ghost" onClick={() => void editRemote()} disabled={selectedRemote?.type !== 'file'}><Code2 className="h-3.5 w-3.5"/>Edit</Button><Button size="sm" variant="ghost" onClick={() => void remoteAction('chmod')} disabled={!selectedRemote}><KeyRound className="h-3.5 w-3.5"/>Permissions</Button><Button size="sm" variant="danger" onClick={() => void remoteAction('remove')} disabled={!selectedRemote}><Trash2 className="h-3.5 w-3.5"/>Delete</Button></div>

      <div className="min-h-0 flex-1 bg-[radial-gradient(circle_at_70%_0%,rgba(20,184,166,.055),transparent_38%)] p-3"><div className="grid h-full min-h-0" style={{ gridTemplateColumns: `minmax(0,${paneSplit}fr) 9px minmax(0,${100 - paneSplit}fr)` }}><FilePane title="Local files" subtitle="This computer" path={localPath} entries={localEntries} selected={selectedLocal} onSelect={setSelectedLocal} onRefresh={() => void refreshLocal()} onUp={() => void refreshLocal(parentPath(localPath))} onOpen={(entry) => entry.type === 'directory' && void refreshLocal(entry.path)}/><div className="resize-handle group relative cursor-col-resize" onPointerDown={beginPaneResize}><span className="absolute inset-y-4 left-1/2 w-px -translate-x-1/2 bg-white/[.08] transition group-hover:w-0.5 group-hover:bg-cyan-400/50"/></div><FilePane title={activeSession?.profileName ?? 'Remote files'} subtitle={activeProfile ? `${activeProfile.protocol.toUpperCase()} · ${activeProfile.host}` : undefined} path={activeSession?.currentPath ?? 'Not connected'} entries={remoteEntries} selected={selectedRemote} remote disabled={!activeId} onSelect={setSelectedRemote} onRefresh={() => void refreshRemote()} onUp={() => activeSession && void changeRemoteDirectory(parentPath(activeSession.currentPath))} onOpen={(entry) => entry.type === 'directory' && void changeRemoteDirectory(entry.path)}/></div></div>

      <TransferPanel transfers={transfers} activities={activities} collapsed={activityCollapsed} height={activityHeight} onCollapsedChange={setActivityCollapsed} onResizeStart={beginActivityResize}/>
    </main>

    <ProfileDialog open={Boolean(dialogProfile)} profile={dialogProfile === 'new' ? undefined : dialogProfile} onOpenChange={(open) => !open && setDialogProfile(undefined)} onSaved={() => void refreshProfiles()}/>
    {editor && <EditorModal value={editor} onChange={setEditor} onClose={() => setEditor(undefined)} onSave={() => void saveEditor()}/>}
    <ApprovalDialog request={approval?.request} passwordRequired={security.passwordConfigured} onCancel={() => { approval?.resolve(undefined); setApproval(undefined) }} onApprove={async (password) => { if (!approval) return; const token = await api.approval.authorize(approval.sessionId, approval.request.detail, password); approval.resolve(token); setApproval(undefined) }}/>
    <SecuritySettingsDialog open={securitySettingsOpen} state={security} onOpenChange={setSecuritySettingsOpen} onChanged={setSecurity}/>
    {notice && <div className={cn('fixed bottom-5 right-5 z-[70] flex max-w-md items-center gap-3 rounded-xl border px-4 py-3 text-xs shadow-2xl backdrop-blur', notice.tone === 'success' ? 'border-emerald-400/20 bg-emerald-950/90 text-emerald-200' : 'border-rose-400/20 bg-rose-950/90 text-rose-200')}><CheckCircle2 className="h-4 w-4 shrink-0"/><span>{notice.message}</span><button onClick={() => setNotice(undefined)}><X className="h-3.5 w-3.5"/></button></div>}
  </div>
}

function ServerCard({ profile, connected, connecting, onConnect, onEdit, onDelete }: { profile: ConnectionProfile; connected: boolean; connecting: boolean; onConnect(): void; onEdit(): void; onDelete(): void }) {
  return <div className="group flex items-center rounded-xl border border-transparent px-2 py-2 transition hover:border-white/[.06] hover:bg-white/[.035]"><button className="flex min-w-0 flex-1 items-center gap-2.5 text-left" onClick={onConnect} disabled={connecting}><div className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-lg border', connected ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300' : connecting ? 'border-cyan-400/20 bg-cyan-400/10 text-cyan-300' : 'border-white/[.07] bg-white/[.035] text-slate-500')}>{connecting ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <Server className="h-4 w-4"/>}</div><span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="truncate text-xs font-medium text-slate-200">{profile.name}</span>{connected && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-300 shadow-[0_0_7px_#6ee7b7]"/>}</span><span className="mt-0.5 block truncate text-[10px] text-slate-600">{connecting ? 'Connecting…' : `${profile.host}:${profile.port}`}</span></span></button><DropdownMenu.Root><DropdownMenu.Trigger asChild><Button size="icon" variant="ghost" className="opacity-0 group-hover:opacity-100"><MoreHorizontal className="h-4 w-4"/></Button></DropdownMenu.Trigger><DropdownMenu.Portal><DropdownMenu.Content sideOffset={5} align="end" className="z-[80] min-w-36 rounded-lg border border-white/10 bg-slate-900 p-1 text-xs text-slate-300 shadow-xl"><DropdownMenu.Item className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 outline-none hover:bg-white/[.06]" onSelect={onEdit}><Edit3 className="h-3.5 w-3.5"/>Edit</DropdownMenu.Item><DropdownMenu.Item className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-rose-300 outline-none hover:bg-rose-500/10" onSelect={onDelete}><Trash2 className="h-3.5 w-3.5"/>Delete</DropdownMenu.Item></DropdownMenu.Content></DropdownMenu.Portal></DropdownMenu.Root></div>
}

function EditorModal({ value, onChange, onClose, onSave }: { value: EditorState; onChange(value: EditorState): void; onClose(): void; onSave(): void }) {
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/80 p-6 backdrop-blur-sm"><div className="flex h-[78vh] w-[min(980px,94vw)] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#101722] shadow-2xl"><div className="flex h-14 shrink-0 items-center justify-between border-b border-white/[.07] px-4"><div className="flex min-w-0 items-center gap-2.5"><div className="grid h-8 w-8 place-items-center rounded-lg bg-amber-400/10 text-amber-300"><Code2 className="h-4 w-4"/></div><div className="min-w-0"><div className="truncate text-sm font-medium text-white">{baseName(value.path)}</div><div className="truncate font-mono text-[10px] text-slate-600">{value.path}</div></div></div><Button variant="ghost" size="icon" onClick={onClose}><X className="h-4 w-4"/></Button></div><textarea className="min-h-0 flex-1 resize-none bg-[#090e16] p-5 font-mono text-xs leading-6 text-slate-300 outline-none" value={value.content} onChange={(event) => onChange({ ...value, content: event.target.value })}/><div className="flex h-14 shrink-0 items-center justify-between border-t border-white/[.07] px-4"><span className="text-[10px] text-slate-600">UTF-8 · {value.content.length.toLocaleString()} characters</span><div className="flex gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={onSave}>Review & save</Button></div></div></div></div>
}

createRoot(document.getElementById('root')!).render(<App/>)
