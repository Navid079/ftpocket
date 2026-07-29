import { Client, type FileInfo } from 'basic-ftp'
import { PassThrough, Readable } from 'node:stream'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { ConnectionProfile, RemoteEntry } from '../shared/types'
import type { RemoteSession } from './remote-session'

const toEntry = (file: FileInfo, parent: string): RemoteEntry => ({
  name: file.name,
  path: path.posix.join(parent, file.name),
  type: file.isDirectory ? 'directory' : file.isSymbolicLink ? 'link' : 'file',
  size: file.size,
  modifiedAt: file.modifiedAt?.toISOString(),
  permissions: file.permissions ? String(file.permissions) : undefined
})

export class FtpSession implements RemoteSession {
  private client = new Client(30_000)
  currentPath = '/'
  private constructor() {}
  static async connect(profile: ConnectionProfile, password: string): Promise<FtpSession> {
    const session = new FtpSession()
    await session.client.access({
      host: profile.host, port: profile.port, user: profile.username, password,
      secure: profile.protocol === 'ftps-implicit' ? 'implicit' : profile.protocol === 'ftps-explicit',
      secureOptions: { rejectUnauthorized: profile.rejectUnauthorized }
    })
    session.currentPath = await session.client.pwd()
    if (profile.initialPath && profile.initialPath !== '/') await session.changeDirectory(profile.initialPath)
    return session
  }
  async list(remotePath = this.currentPath): Promise<RemoteEntry[]> { return (await this.client.list(remotePath)).map((f) => toEntry(f, remotePath)) }
  async changeDirectory(remotePath: string): Promise<string> { await this.client.cd(remotePath); return this.currentPath = await this.client.pwd() }
  async upload(localPath: string, remotePath: string, onProgress: (transferred: number, total: number) => void): Promise<void> {
    const total = (await fs.stat(localPath)).size
    this.client.trackProgress((info) => onProgress(info.bytesOverall, total))
    await this.client.uploadFrom(localPath, remotePath)
  }
  async download(remotePath: string, localPath: string, onProgress: (transferred: number, total: number) => void): Promise<void> {
    const total = await this.client.size(remotePath)
    this.client.trackProgress((info) => onProgress(info.bytesOverall, total))
    await fs.mkdir(path.dirname(localPath), { recursive: true })
    await this.client.downloadTo(localPath, remotePath)
  }
  mkdir(remotePath: string): Promise<void> { return this.client.ensureDir(remotePath).then(() => undefined) }
  async rename(oldPath: string, newPath: string): Promise<void> { await this.client.rename(oldPath, newPath) }
  async remove(remotePath: string, recursive = false): Promise<void> { if (recursive) await this.client.removeDir(remotePath); else await this.client.remove(remotePath) }
  async chmod(remotePath: string, mode: string): Promise<void> { await this.client.send(`SITE CHMOD ${mode} ${remotePath}`) }
  async readText(remotePath: string): Promise<string> {
    const stream = new PassThrough(); const chunks: Buffer[] = []
    stream.on('data', (chunk: Buffer) => { chunks.push(chunk); if (Buffer.concat(chunks).length > 2 * 1024 * 1024) stream.destroy(new Error('Text editor is limited to 2 MiB.')) })
    await this.client.downloadTo(stream, remotePath)
    return Buffer.concat(chunks).toString('utf8')
  }
  async writeText(remotePath: string, content: string): Promise<void> { await this.client.uploadFrom(Readable.from([content]), remotePath) }
  async close(): Promise<void> { this.client.close() }
}
