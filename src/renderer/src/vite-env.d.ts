/// <reference types="vite/client" />
import type { ActivityEvent, AppSettings, ConnectionProfile, ProfileInput, RemoteEntry, SecurityState, SessionInfo, TransferItem } from '../../shared/types'

declare global {
  interface Window {
    ftpocket: {
      profiles: { list(): Promise<ConnectionProfile[]>; save(input: ProfileInput & { id?: string }): Promise<ConnectionProfile>; remove(id: string): Promise<void>; trust(id: string, fingerprint: string): Promise<void> }
      sessions: { list(): Promise<SessionInfo[]>; connect(id: string): Promise<{ session: SessionInfo; trustFingerprint?: string }>; disconnect(id: string): Promise<void> }
      remote: { list(id: string, path?: string): Promise<RemoteEntry[]>; cd(id: string, path: string): Promise<string>; operation(id: string, action: string, args: string[], approvalToken?: string): Promise<void>; readText(id: string, path: string): Promise<string>; writeText(id: string, path: string, content: string, approvalToken?: string): Promise<void> }
      transfers: { list(): Promise<TransferItem[]>; upload(sessionId: string, localPath: string, remotePath: string, approvalToken?: string): Promise<TransferItem>; download(sessionId: string, remotePath: string, localPath: string, size: number): Promise<TransferItem>; cancel(id: string): Promise<void>; retry(id: string): Promise<void> }
      activity: { list(): Promise<ActivityEvent[]> }
      approval: { authorize(sessionId: string, detail: string, password?: string): Promise<string> }
      security: { status(): Promise<SecurityState>; unlock(password: string): Promise<SecurityState>; lock(): Promise<void>; configure(input: { currentPassword?: string; newPassword?: string; removePassword?: boolean; appLockEnabled: boolean; notificationsEnabled: boolean }): Promise<SecurityState> }
      localFiles: { list(directory: string): Promise<RemoteEntry[]>; chooseFiles(): Promise<string[]>; chooseDirectory(): Promise<string | undefined> }
      settings: { get(): Promise<AppSettings>; theme(theme: AppSettings['theme']): Promise<void> }
      on(channel: 'transfers:changed' | 'sessions:changed' | 'activity:event' | 'settings:changed' | 'security:locked' | 'ui:command', callback: (value: unknown) => void): () => void
    }
  }
}
