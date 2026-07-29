import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { ActivityEvent, ActivityKind, ConnectionProfile, RemoteEntry, SessionInfo, TransferItem } from '../shared/types'
import { CredentialStore } from './credential-store'
import { FtpSession } from './ftp-session'
import type { RemoteSession } from './remote-session'
import { SftpSession } from './sftp-session'

type ManagedSession = { info: SessionInfo; remote: RemoteSession }

export class SessionManager {
  private sessions = new Map<string, ManagedSession>()
  private transfers: TransferItem[] = []
  private activities: ActivityEvent[] = []
  private working = false

  constructor(private credentials: CredentialStore, private notify: (channel: string, payload: unknown) => void) {}

  list(): SessionInfo[] { return [...this.sessions.values()].map(({ info }) => info) }
  getTransfers(): TransferItem[] { return this.transfers }
  getActivities(): ActivityEvent[] { return this.activities }
  hasActiveConnections(): boolean { return this.sessions.size > 0 }
  getProfileId(sessionId: string): string { return this.require(sessionId).info.profileId }
  recordApproval(sessionId: string, detail: string): void {
    const session = this.require(sessionId)
    this.activity('approval', 'success', 'Remote change approved', detail, sessionId, session.info.profileId)
  }

  async connect(profile: ConnectionProfile): Promise<{ session: SessionInfo; trustFingerprint?: string }> {
    this.activity('connecting', 'info', `Connecting to ${profile.name}`, `${profile.username}@${profile.host}:${profile.port}`, undefined, profile.id)
    const password = await this.credentials.getPassword(profile.id)
    let remote: RemoteSession
    let trustFingerprint: string | undefined
    try {
      if (profile.protocol === 'sftp') {
        const result = await SftpSession.connect(profile, password, await this.credentials.getPassphrase(profile.id))
        remote = result.session
        trustFingerprint = result.fingerprint
      } else {
        remote = await FtpSession.connect(profile, password ?? '')
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Connection failed.'
      const friendly = message.includes('signature verification failed')
        ? 'The server sent an invalid SSH host-key signature. Enable Legacy SSH compatibility and force ssh-rsa or ssh-dss for this profile.'
        : message
      this.activity('error', 'error', `Could not connect to ${profile.name}`, friendly, undefined, profile.id)
      throw new Error(friendly)
    }
    const info: SessionInfo = {
      id: randomUUID(),
      profileId: profile.id,
      profileName: profile.name,
      protocol: profile.protocol,
      currentPath: remote.currentPath,
      connectedAt: new Date().toISOString()
    }
    this.sessions.set(info.id, { info, remote })
    this.activity('connected', 'success', `Connected to ${profile.name}`, `${profile.protocol.toUpperCase()} session established`, info.id, profile.id)
    this.notify('sessions:changed', this.list())
    return { session: info, trustFingerprint }
  }

  async disconnect(sessionId: string): Promise<void> {
    const session = this.require(sessionId)
    this.activity('disconnecting', 'info', `Disconnecting from ${session.info.profileName}`, undefined, sessionId, session.info.profileId)
    await session.remote.close()
    this.sessions.delete(sessionId)
    this.notify('sessions:changed', this.list())
    this.activity('disconnected', 'warning', `Disconnected from ${session.info.profileName}`, undefined, sessionId, session.info.profileId)
  }

  async disconnectAll(): Promise<void> {
    await Promise.all([...this.sessions.keys()].map((id) => this.disconnect(id).catch(() => undefined)))
  }

  async listRemote(sessionId: string, remotePath?: string): Promise<RemoteEntry[]> {
    return this.require(sessionId).remote.list(remotePath)
  }

  async changeDirectory(sessionId: string, remotePath: string): Promise<string> {
    const session = this.require(sessionId)
    const currentPath = await session.remote.changeDirectory(remotePath)
    session.info.currentPath = currentPath
    this.notify('sessions:changed', this.list())
    this.activity('navigation', 'info', `Opened ${currentPath}`, session.info.profileName, sessionId, session.info.profileId)
    return currentPath
  }

  async operation(sessionId: string, action: 'mkdir' | 'rename' | 'remove' | 'chmod', ...args: string[]): Promise<void> {
    const session = this.require(sessionId)
    if (action === 'mkdir') await session.remote.mkdir(args[0])
    else if (action === 'rename') await session.remote.rename(args[0], args[1])
    else if (action === 'remove') await session.remote.remove(args[0], args[1] === 'true')
    else await session.remote.chmod(args[0], args[1])
    const labels = { mkdir: 'Created remote folder', rename: 'Renamed remote item', remove: 'Deleted remote item', chmod: 'Changed remote permissions' }
    this.activity('change', 'success', labels[action], args.filter((value) => value !== 'true' && value !== 'false').join(' → '), sessionId, session.info.profileId)
  }

  async readText(sessionId: string, remotePath: string): Promise<string> {
    return this.require(sessionId).remote.readText(remotePath)
  }

  async writeText(sessionId: string, remotePath: string, content: string): Promise<void> {
    const session = this.require(sessionId)
    await session.remote.writeText(remotePath, content)
    this.activity('change', 'success', 'Saved remote text file', remotePath, sessionId, session.info.profileId)
  }

  queueUpload(sessionId: string, localPath: string, remotePath: string): TransferItem {
    return this.enqueue(sessionId, 'upload', localPath, remotePath)
  }

  queueDownload(sessionId: string, remotePath: string, localPath: string, size = 0): TransferItem {
    return this.enqueue(sessionId, 'download', localPath, remotePath, size)
  }

  cancel(id: string): void {
    const item = this.transfers.find((transfer) => transfer.id === id)
    if (item && item.status === 'queued') {
      item.status = 'cancelled'
      this.emitTransfers()
      this.activity(item.direction, 'warning', `${item.direction === 'upload' ? 'Upload' : 'Download'} cancelled`, item.name, item.sessionId)
    }
  }

  retry(id: string): void {
    const item = this.transfers.find((transfer) => transfer.id === id)
    if (item && ['failed', 'cancelled'].includes(item.status)) {
      item.status = 'queued'
      item.error = undefined
      item.transferredBytes = 0
      this.emitTransfers()
      this.activity(item.direction, 'info', `${item.direction === 'upload' ? 'Upload' : 'Download'} queued again`, item.name, item.sessionId)
      void this.process()
    }
  }

  private enqueue(sessionId: string, direction: TransferItem['direction'], localPath: string, remotePath: string, totalBytes = 0): TransferItem {
    const session = this.require(sessionId)
    const item: TransferItem = {
      id: randomUUID(),
      sessionId,
      direction,
      localPath,
      remotePath,
      name: path.basename(direction === 'upload' ? localPath : remotePath),
      totalBytes,
      transferredBytes: 0,
      status: 'queued'
    }
    this.transfers.unshift(item)
    this.emitTransfers()
    this.activity(direction, 'info', `${direction === 'upload' ? 'Upload' : 'Download'} queued`, item.name, sessionId, session.info.profileId)
    void this.process()
    return item
  }

  private async process(): Promise<void> {
    if (this.working) return
    this.working = true
    while (true) {
      const item = this.transfers.find((transfer) => transfer.status === 'queued')
      if (!item) break
      const session = this.sessions.get(item.sessionId)
      if (!session) {
        item.status = 'failed'
        item.error = 'Connection is no longer active.'
        this.emitTransfers()
        this.activity('error', 'error', 'Transfer failed', `${item.name}: connection is no longer active`, item.sessionId)
        continue
      }
      item.status = 'transferring'
      item.startedAt = new Date().toISOString()
      this.emitTransfers()
      this.activity(item.direction, 'info', `${item.direction === 'upload' ? 'Uploading' : 'Downloading'} ${item.name}`, item.direction === 'upload' ? item.remotePath : item.localPath, item.sessionId, session.info.profileId)
      try {
        if (item.direction === 'upload') {
          item.totalBytes = (await fs.stat(item.localPath)).size
          await session.remote.upload(item.localPath, item.remotePath, (transferred, total) => {
            item.transferredBytes = transferred
            item.totalBytes = total
            this.emitTransfers()
          })
        } else {
          await session.remote.download(item.remotePath, item.localPath, (transferred, total) => {
            item.transferredBytes = transferred
            item.totalBytes = total
            this.emitTransfers()
          })
        }
        item.status = 'completed'
        item.completedAt = new Date().toISOString()
        this.activity(item.direction, 'success', `${item.direction === 'upload' ? 'Uploaded' : 'Downloaded'} ${item.name}`, item.direction === 'upload' ? item.remotePath : item.localPath, item.sessionId, session.info.profileId)
      } catch (error) {
        item.status = 'failed'
        item.error = error instanceof Error ? error.message : 'Transfer failed.'
        this.activity('error', 'error', `${item.direction === 'upload' ? 'Upload' : 'Download'} failed`, `${item.name}: ${item.error}`, item.sessionId, session.info.profileId)
      }
      this.emitTransfers()
    }
    this.working = false
  }

  private activity(kind: ActivityKind, severity: ActivityEvent['severity'], message: string, detail?: string, sessionId?: string, profileId?: string): void {
    const value: ActivityEvent = { id: randomUUID(), kind, severity, message, detail, sessionId, profileId, createdAt: new Date().toISOString() }
    this.activities.unshift(value)
    this.activities = this.activities.slice(0, 500)
    this.notify('activity:event', value)
  }

  private emitTransfers(): void { this.notify('transfers:changed', this.transfers) }
  private require(id: string): ManagedSession {
    const session = this.sessions.get(id)
    if (!session) throw new Error('Connection session not found.')
    return session
  }
}
