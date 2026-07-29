import type { ActivityEvent, ConnectionProfile, ProfileInput, RemoteEntry, SessionInfo, TransferItem } from '../../../shared/types'

export type AppApi = Window['ftpocket']

const now = new Date().toISOString()
const mockProfiles: ConnectionProfile[] = [
  { id: 'local-sftp', name: 'Local SFTP', protocol: 'sftp', host: 'localhost', port: 22, username: 'demo-user', initialPath: '/srv/files', passive: true, rejectUnauthorized: true, authMethod: 'password', legacySsh: false, approveOnChange: true, createdAt: now, updatedAt: now },
  { id: 'local-ftps', name: 'Local FTPS', protocol: 'ftps-explicit', host: 'localhost', port: 21, username: 'demo-user', initialPath: '/srv/files', passive: true, rejectUnauthorized: true, authMethod: 'password', legacySsh: false, createdAt: now, updatedAt: now },
  { id: 'local-ftp', name: 'Local FTP', protocol: 'ftp', host: 'localhost', port: 2121, username: 'anonymous', initialPath: '/', passive: true, rejectUnauthorized: true, authMethod: 'password', legacySsh: false, createdAt: now, updatedAt: now }
]
const session: SessionInfo = { id: 'preview-session', profileId: 'local-sftp', profileName: 'Local SFTP', protocol: 'sftp', currentPath: '/srv/files', connectedAt: now }
const localEntries: RemoteEntry[] = [
  { name: 'Documents', path: '/home/user/Documents', type: 'directory', size: 0, modifiedAt: now },
  { name: 'Downloads', path: '/home/user/Downloads', type: 'directory', size: 0, modifiedAt: now },
  ...Array.from({ length: 28 }, (_, index) => ({ name: `sample-${String(index + 1).padStart(3, '0')}.dat`, path: `/home/user/Documents/sample-${String(index + 1).padStart(3, '0')}.dat`, type: 'file' as const, size: 1_200_000 + index * 81_322, modifiedAt: new Date(Date.now() - index * 3_600_000).toISOString() }))
]
const remoteEntries: RemoteEntry[] = [
  { name: 'documents', path: '/srv/files/documents', type: 'directory', size: 0, modifiedAt: now, permissions: '755' },
  { name: 'uploads', path: '/srv/files/uploads', type: 'directory', size: 0, modifiedAt: now, permissions: '755' },
  ...Array.from({ length: 32 }, (_, index) => ({ name: `document-${String(index + 1).padStart(3, '0')}.txt`, path: `/srv/files/document-${String(index + 1).padStart(3, '0')}.txt`, type: 'file' as const, size: 2_100_000 + index * 38_714, modifiedAt: new Date(Date.now() - index * 7_200_000).toISOString(), permissions: '644' }))
]
const transfers: TransferItem[] = [
  { id: 'transfer-active', sessionId: session.id, direction: 'upload', localPath: '/home/user/Documents/report.pdf', remotePath: '/srv/files/report.pdf', name: 'report.pdf', totalBytes: 18_900_000, transferredBytes: 12_663_000, status: 'transferring', startedAt: now },
  { id: 'transfer-queued', sessionId: session.id, direction: 'upload', localPath: '/home/user/Documents/photo.jpg', remotePath: '/srv/files/photo.jpg', name: 'photo.jpg', totalBytes: 14_400_000, transferredBytes: 0, status: 'queued' },
  { id: 'transfer-done', sessionId: session.id, direction: 'download', localPath: '/home/user/Downloads/archive.zip', remotePath: '/srv/files/archive.zip', name: 'archive.zip', totalBytes: 5_800_000, transferredBytes: 5_800_000, status: 'completed', startedAt: now, completedAt: now }
]
const activities: ActivityEvent[] = [
  { id: 'event-1', kind: 'connected', severity: 'success', message: 'Connected to Local SFTP', detail: 'SFTP session established', sessionId: session.id, profileId: 'local-sftp', createdAt: now },
  { id: 'event-2', kind: 'upload', severity: 'info', message: 'Uploading report.pdf', detail: '/srv/files/report.pdf', sessionId: session.id, profileId: 'local-sftp', createdAt: new Date(Date.now() - 15_000).toISOString() },
  { id: 'event-3', kind: 'approval', severity: 'success', message: 'Remote change approved', detail: 'Upload 2 sample files', sessionId: session.id, profileId: 'local-sftp', createdAt: new Date(Date.now() - 30_000).toISOString() },
  { id: 'event-4', kind: 'connecting', severity: 'info', message: 'Connecting to Local SFTP', detail: 'demo-user@localhost:22', profileId: 'local-sftp', createdAt: new Date(Date.now() - 45_000).toISOString() }
]

function createMockApi(): AppApi {
  let savedProfiles = [...mockProfiles]
  return {
    profiles: { list: async () => savedProfiles, save: async (input: ProfileInput & { id?: string }) => { const existing = savedProfiles.find((profile) => profile.id === input.id); const value = { ...input, id: input.id ?? crypto.randomUUID(), createdAt: existing?.createdAt ?? now, updatedAt: now, hostFingerprint: existing?.hostFingerprint } as ConnectionProfile; savedProfiles = existing ? savedProfiles.map((item) => item.id === value.id ? value : item) : [...savedProfiles, value]; return value }, remove: async (id) => { savedProfiles = savedProfiles.filter((profile) => profile.id !== id) }, trust: async () => undefined },
    sessions: { list: async () => [session], connect: async () => ({ session }), disconnect: async () => undefined },
    remote: { list: async () => remoteEntries, cd: async () => session.currentPath, operation: async () => undefined, readText: async () => '{\n  "status": "ready",\n  "source": "browser preview"\n}\n', writeText: async () => undefined },
    transfers: { list: async () => transfers, upload: async () => transfers[1], download: async () => transfers[1], cancel: async () => undefined, retry: async () => undefined },
    activity: { list: async () => activities },
    approval: { authorize: async () => crypto.randomUUID() },
    security: { status: async () => ({ passwordConfigured: true, appLockEnabled: true, locked: false, theme: 'dark', notificationsEnabled: true }), unlock: async () => ({ passwordConfigured: true, appLockEnabled: true, locked: false, theme: 'dark', notificationsEnabled: true }), lock: async () => undefined, configure: async (input) => ({ passwordConfigured: true, appLockEnabled: input.appLockEnabled, locked: false, theme: 'dark', notificationsEnabled: input.notificationsEnabled }) },
    localFiles: { list: async () => localEntries, chooseFiles: async () => [], chooseDirectory: async () => '/home/user/Documents' },
    settings: { get: async () => ({ version: 1, theme: 'dark', appLockEnabled: true, notificationsEnabled: true }), theme: async () => undefined },
    on: () => () => undefined
  }
}

export const api: AppApi = typeof window !== 'undefined' && 'ftpocket' in window ? window.ftpocket : createMockApi()
export const isBrowserPreview = typeof window !== 'undefined' && !('ftpocket' in window)
