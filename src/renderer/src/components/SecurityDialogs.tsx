import * as Dialog from '@radix-ui/react-dialog'
import { Bell, Check, KeyRound, Lock, ShieldCheck, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { SecurityState } from '../../../shared/types'
import { api } from '../lib/api'
import { Button } from './ui'

const inputClass = 'h-10 w-full rounded-lg border border-white/10 bg-slate-950/60 px-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-cyan-400/50'

export function LockScreen({ onUnlocked }: { onUnlocked(state: SecurityState): void }) {
  const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [working, setWorking] = useState(false)
  const unlock = async () => { setWorking(true); setError(''); try { onUnlocked(await api.security.unlock(password)) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not unlock FTPocket.') } finally { setWorking(false) } }
  return <div className="fixed inset-0 z-[100] grid place-items-center bg-[#080d15] p-6"><div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#111827] p-6 text-center shadow-2xl"><div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-cyan-400/10 text-cyan-300"><Lock className="h-7 w-7"/></div><h1 className="mt-5 text-xl font-semibold text-white">FTPocket is locked</h1><p className="mt-2 text-xs leading-5 text-slate-500">Enter your application password to access connections and transfers.</p><input autoFocus type="password" className={`${inputClass} mt-5`} value={password} onChange={(event) => setPassword(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && void unlock()} placeholder="Application password"/>{error && <p className="mt-3 text-xs text-rose-300">{error}</p>}<Button className="mt-4 w-full" variant="primary" loading={working} onClick={() => void unlock()}><ShieldCheck className="h-4 w-4"/>Unlock FTPocket</Button></div></div>
}

export function SecuritySettingsDialog({ open, state, onOpenChange, onChanged }: { open: boolean; state: SecurityState; onOpenChange(open: boolean): void; onChanged(state: SecurityState): void }) {
  const [currentPassword, setCurrentPassword] = useState(''); const [newPassword, setNewPassword] = useState(''); const [confirmPassword, setConfirmPassword] = useState('')
  const [appLockEnabled, setAppLockEnabled] = useState(state.appLockEnabled); const [notificationsEnabled, setNotificationsEnabled] = useState(state.notificationsEnabled)
  const [removePassword, setRemovePassword] = useState(false); const [error, setError] = useState(''); const [working, setWorking] = useState(false)
  useEffect(() => { setAppLockEnabled(state.appLockEnabled); setNotificationsEnabled(state.notificationsEnabled); setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); setRemovePassword(false); setError('') }, [state, open])
  const save = async () => {
    if (newPassword && newPassword !== confirmPassword) { setError('New passwords do not match.'); return }
    setWorking(true); setError('')
    try {
      const updated = await api.security.configure({ currentPassword: currentPassword || undefined, newPassword: newPassword || undefined, removePassword, appLockEnabled: removePassword ? false : appLockEnabled, notificationsEnabled })
      onChanged(updated); onOpenChange(false)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Security settings could not be saved.') }
    finally { setWorking(false) }
  }
  return <Dialog.Root open={open} onOpenChange={onOpenChange}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-sm"/><Dialog.Content className="fixed left-1/2 top-1/2 z-[81] w-[min(560px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border border-white/10 bg-[#111827] shadow-2xl"><div className="flex items-start justify-between border-b border-white/8 px-5 py-4"><div className="flex gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-400/10 text-cyan-300"><ShieldCheck className="h-5 w-5"/></div><div><Dialog.Title className="text-base font-semibold text-white">Security & background</Dialog.Title><Dialog.Description className="mt-1 text-xs text-slate-500">Configure approval passwords, App Lock, and tray notifications.</Dialog.Description></div></div><Button size="icon" variant="ghost" onClick={() => onOpenChange(false)}><X className="h-4 w-4"/></Button></div>
    <div className="max-h-[70vh] space-y-4 overflow-y-auto p-5 scrollbar-thin"><div className="rounded-xl border border-white/8 bg-white/[.025] p-4"><div className="mb-3 flex items-center gap-2 text-sm font-medium text-slate-200"><KeyRound className="h-4 w-4 text-cyan-300"/>Application password</div>{state.passwordConfigured && <Field label="Current password"><input type="password" className={inputClass} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)}/></Field>}<div className="mt-3 grid grid-cols-2 gap-3"><Field label={state.passwordConfigured ? 'New password (optional)' : 'Set password'}><input type="password" className={inputClass} value={newPassword} onChange={(event) => setNewPassword(event.target.value)}/></Field><Field label="Confirm new password"><input type="password" className={inputClass} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)}/></Field></div>{state.passwordConfigured && <label className="mt-3 flex items-center gap-2 text-xs text-rose-300"><input type="checkbox" checked={removePassword} onChange={(event) => setRemovePassword(event.target.checked)}/>Remove application password and disable App Lock</label>}</div>
      <SettingToggle icon={<Lock className="h-4 w-4"/>} title="App Lock" description="Require the application password at startup and when manually locked." checked={appLockEnabled} onChange={setAppLockEnabled}/>
      <SettingToggle icon={<Bell className="h-4 w-4"/>} title="Background event notifications" description="Notify from the tray when FTPocket is not focused." checked={notificationsEnabled} onChange={setNotificationsEnabled}/>
      {error && <div className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</div>}
    </div><div className="flex justify-end gap-2 border-t border-white/8 px-5 py-4"><Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button><Button variant="primary" loading={working} onClick={() => void save()}><Check className="h-4 w-4"/>Save settings</Button></div></Dialog.Content></Dialog.Portal></Dialog.Root>
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label><span className="mb-1.5 block text-xs text-slate-400">{label}</span>{children}</label> }
function SettingToggle({ icon, title, description, checked, onChange }: { icon: React.ReactNode; title: string; description: string; checked: boolean; onChange(value: boolean): void }) { return <div className="flex items-center justify-between rounded-xl border border-white/8 bg-white/[.025] p-4"><div className="flex gap-3"><span className="mt-0.5 text-cyan-300">{icon}</span><span><span className="block text-sm font-medium text-slate-200">{title}</span><span className="mt-1 block text-xs text-slate-500">{description}</span></span></div><button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={`relative h-6 w-11 rounded-full transition ${checked ? 'bg-cyan-400' : 'bg-slate-700'}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${checked ? 'left-6' : 'left-1'}`}/></button></div> }
