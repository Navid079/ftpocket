export type Protocol = 'ftp' | 'ftps-explicit' | 'ftps-implicit' | 'sftp'
export type AuthMethod = 'password' | 'privateKey'

export interface ConnectionProfile {
  id: string
  name: string
  protocol: Protocol
  host: string
  port: number
  username: string
  initialPath: string
  passive: boolean
  rejectUnauthorized: boolean
  authMethod: AuthMethod
  privateKeyPath?: string
  legacySsh: boolean
  legacyHostKey?: 'auto' | 'ssh-rsa' | 'ssh-dss'
  approveOnChange?: boolean
  hostFingerprint?: string
  createdAt: string
  updatedAt: string
}

export interface ProfileInput extends Omit<ConnectionProfile, 'id' | 'createdAt' | 'updatedAt' | 'hostFingerprint'> {
  password?: string
  passphrase?: string
}

export interface RemoteEntry {
  name: string
  path: string
  type: 'file' | 'directory' | 'link'
  size: number
  modifiedAt?: string
  permissions?: string
}

export interface TransferItem {
  id: string
  sessionId: string
  direction: 'upload' | 'download'
  localPath: string
  remotePath: string
  name: string
  totalBytes: number
  transferredBytes: number
  status: 'queued' | 'transferring' | 'completed' | 'failed' | 'cancelled'
  error?: string
  startedAt?: string
  completedAt?: string
}

export interface SessionInfo {
  id: string
  profileId: string
  profileName: string
  protocol: Protocol
  currentPath: string
  connectedAt: string
}

export interface TrustChallenge { profileId: string; fingerprint: string }

export type ActivityKind =
  | 'connecting'
  | 'connected'
  | 'disconnecting'
  | 'disconnected'
  | 'navigation'
  | 'approval'
  | 'upload'
  | 'download'
  | 'change'
  | 'error'
  | 'system'

export interface ActivityEvent {
  id: string
  kind: ActivityKind
  severity: 'info' | 'success' | 'warning' | 'error'
  message: string
  detail?: string
  sessionId?: string
  profileId?: string
  createdAt: string
}

export interface AppSettings {
  version: 1
  theme: 'dark' | 'light' | 'system'
  appLockEnabled: boolean
  notificationsEnabled: boolean
}

export interface SecurityState {
  passwordConfigured: boolean
  appLockEnabled: boolean
  locked: boolean
  theme: AppSettings['theme']
  notificationsEnabled: boolean
}

export interface ApprovalRequest {
  sessionId: string
  password?: string
}
