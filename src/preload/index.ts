import { contextBridge, ipcRenderer } from 'electron'
import type { AppSettings, ProfileInput } from '../shared/types'

const invoke = <T>(channel: string, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args) as Promise<T>
const api = {
  profiles: {
    list: () => invoke('profiles:list'),
    save: (input: ProfileInput & { id?: string }) => invoke('profiles:save', input),
    remove: (id: string) => invoke('profiles:remove', id),
    trust: (id: string, fingerprint: string) => invoke('profiles:trust', id, fingerprint)
  },
  sessions: {
    list: () => invoke('sessions:list'),
    connect: (id: string) => invoke('sessions:connect', id),
    disconnect: (id: string) => invoke('sessions:disconnect', id)
  },
  remote: {
    list: (id: string, remotePath?: string) => invoke('remote:list', id, remotePath),
    cd: (id: string, remotePath: string) => invoke('remote:cd', id, remotePath),
    operation: (sessionId: string, action: string, args: string[], approvalToken?: string) => invoke('remote:operation', { sessionId, action, args, approvalToken }),
    readText: (id: string, remotePath: string) => invoke('remote:readText', id, remotePath),
    writeText: (sessionId: string, remotePath: string, content: string, approvalToken?: string) => invoke('remote:writeText', { sessionId, remotePath, content, approvalToken })
  },
  transfers: {
    list: () => invoke('transfers:list'),
    upload: (sessionId: string, localPath: string, remotePath: string, approvalToken?: string) => invoke('transfers:upload', { sessionId, localPath, remotePath, approvalToken }),
    download: (sessionId: string, remotePath: string, localPath: string, size: number) => invoke('transfers:download', sessionId, remotePath, localPath, size),
    cancel: (id: string) => invoke('transfers:cancel', id),
    retry: (id: string) => invoke('transfers:retry', id)
  },
  activity: { list: () => invoke('activity:list') },
  approval: { authorize: (sessionId: string, detail: string, password?: string) => invoke('approval:authorize', { sessionId, detail, password }) },
  security: {
    status: () => invoke('security:status'),
    unlock: (password: string) => invoke('security:unlock', password),
    lock: () => invoke('security:lock'),
    configure: (input: { currentPassword?: string; newPassword?: string; removePassword?: boolean; appLockEnabled: boolean; notificationsEnabled: boolean }) => invoke('security:configure', input)
  },
  localFiles: {
    list: (directory: string) => invoke('local:list', directory),
    chooseFiles: () => invoke('dialog:openFiles'),
    chooseDirectory: () => invoke('dialog:openDirectory')
  },
  settings: {
    get: () => invoke('settings:get'),
    theme: (theme: AppSettings['theme']) => invoke('settings:theme', theme)
  },
  on: (channel: 'transfers:changed' | 'sessions:changed' | 'activity:event' | 'settings:changed' | 'security:locked' | 'ui:command', callback: (value: unknown) => void) => {
    const listener = (_: unknown, value: unknown) => callback(value)
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
  }
}

contextBridge.exposeInMainWorld('ftpocket', api)
