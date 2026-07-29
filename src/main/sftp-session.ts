import { Client, type SFTPWrapper, type ConnectConfig } from 'ssh2'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import type { ConnectionProfile, RemoteEntry } from '../shared/types'
import type { RemoteSession } from './remote-session'

export interface SftpConnectResult { session: SftpSession; fingerprint?: string }
export const legacyAlgorithms: ConnectConfig['algorithms'] = {
  serverHostKey: ['ssh-ed25519', 'ecdsa-sha2-nistp256', 'rsa-sha2-512', 'rsa-sha2-256', 'ssh-rsa', 'ssh-dss'],
  kex: ['curve25519-sha256', 'ecdh-sha2-nistp256', 'diffie-hellman-group14-sha256', 'diffie-hellman-group14-sha1', 'diffie-hellman-group1-sha1'],
  cipher: ['aes256-gcm@openssh.com', 'aes256-ctr', 'aes128-ctr', 'aes256-cbc', 'aes128-cbc'],
  hmac: ['hmac-sha2-512', 'hmac-sha2-256', 'hmac-sha1']
}

export function algorithmsForProfile(profile: ConnectionProfile): ConnectConfig['algorithms'] | undefined {
  if (!profile.legacySsh) return undefined
  if (!profile.legacyHostKey || profile.legacyHostKey === 'auto') return legacyAlgorithms
  return { ...legacyAlgorithms, serverHostKey: [profile.legacyHostKey] }
}

export class SftpSession implements RemoteSession {
  currentPath = '/'
  private constructor(private client: Client, private sftp: SFTPWrapper) {}
  static async connect(profile: ConnectionProfile, password: string | null, passphrase: string | null): Promise<SftpConnectResult> {
    const client = new Client(); let observedFingerprint: string | undefined
    const config: ConnectConfig = {
      host: profile.host, port: profile.port, username: profile.username,
      password: profile.authMethod === 'password' ? password ?? undefined : undefined,
      privateKey: profile.authMethod === 'privateKey' && profile.privateKeyPath ? await fs.readFile(profile.privateKeyPath) : undefined,
      passphrase: profile.authMethod === 'privateKey' ? passphrase ?? undefined : undefined,
      algorithms: algorithmsForProfile(profile),
      hostHash: 'sha256',
      hostVerifier: (hashed) => {
        observedFingerprint = `SHA256:${Buffer.from(hashed, 'hex').toString('base64').replace(/=+$/, '')}`
        return !profile.hostFingerprint || profile.hostFingerprint === observedFingerprint
      }
    }
    const sftp = await new Promise<SFTPWrapper>((resolve, reject) => {
      client.on('ready', () => client.sftp((error, channel) => error ? reject(error) : resolve(channel)))
      client.on('error', reject).connect(config)
    })
    const session = new SftpSession(client, sftp)
    if (profile.initialPath && profile.initialPath !== '/') await session.changeDirectory(profile.initialPath)
    return { session, fingerprint: profile.hostFingerprint ? undefined : observedFingerprint }
  }
  private call<T>(method: string, ...args: unknown[]): Promise<T> { return new Promise((resolve, reject) => (this.sftp as unknown as Record<string, Function>)[method](...args, (error: Error | undefined, value: T) => error ? reject(error) : resolve(value))) }
  async list(remotePath = this.currentPath): Promise<RemoteEntry[]> {
    const items = await this.call<Array<{ filename: string; longname: string; attrs: { size: number; mtime?: number; mode?: number } }>>('readdir', remotePath)
    return items.filter((item) => item.filename !== '.' && item.filename !== '..').map((item) => ({ name: item.filename, path: path.posix.join(remotePath, item.filename), type: item.longname.startsWith('d') ? 'directory' : item.longname.startsWith('l') ? 'link' : 'file', size: item.attrs.size ?? 0, modifiedAt: item.attrs.mtime ? new Date(item.attrs.mtime * 1000).toISOString() : undefined, permissions: item.attrs.mode ? (item.attrs.mode & 0o777).toString(8) : undefined }))
  }
  async changeDirectory(remotePath: string): Promise<string> { const stat = await this.call<{ isDirectory: () => boolean }>('stat', remotePath); if (!stat.isDirectory()) throw new Error('That remote path is not a directory.'); return this.currentPath = path.posix.resolve(this.currentPath, remotePath) }
  async upload(localPath: string, remotePath: string, onProgress: (transferred: number, total: number) => void): Promise<void> { const total = (await fs.stat(localPath)).size; await this.call<void>('fastPut', localPath, remotePath, { step: (transferred: number) => onProgress(transferred, total) }) }
  async download(remotePath: string, localPath: string, onProgress: (transferred: number, total: number) => void): Promise<void> { const total = (await this.call<{ size: number }>('stat', remotePath)).size; await fs.mkdir(path.dirname(localPath), { recursive: true }); await this.call<void>('fastGet', remotePath, localPath, { step: (transferred: number) => onProgress(transferred, total) }) }
  mkdir(remotePath: string): Promise<void> { return this.call<void>('mkdir', remotePath) }
  rename(oldPath: string, newPath: string): Promise<void> { return this.call<void>('rename', oldPath, newPath) }
  remove(remotePath: string, recursive = false): Promise<void> { return recursive ? this.removeDirectory(remotePath) : this.call<void>('unlink', remotePath) }
  private async removeDirectory(remotePath: string): Promise<void> { for (const item of await this.list(remotePath)) await this.remove(item.path, item.type === 'directory'); await this.call<void>('rmdir', remotePath) }
  chmod(remotePath: string, mode: string): Promise<void> { return this.call<void>('chmod', remotePath, parseInt(mode, 8)) }
  async readText(remotePath: string): Promise<string> { const stat = await this.call<{ size: number }>('stat', remotePath); if (stat.size > 2 * 1024 * 1024) throw new Error('Text editor is limited to 2 MiB.'); const chunks: Buffer[] = []; await new Promise<void>((resolve, reject) => { const stream = this.sftp.createReadStream(remotePath); stream.on('data', (chunk: Buffer) => chunks.push(chunk)); stream.on('error', reject); stream.on('end', resolve) }); return Buffer.concat(chunks).toString('utf8') }
  writeText(remotePath: string, content: string): Promise<void> { return new Promise((resolve, reject) => { const stream = this.sftp.createWriteStream(remotePath); stream.on('error', reject); stream.on('close', resolve); Readable.from([content]).pipe(stream) }) }
  async close(): Promise<void> { this.client.end() }
}
