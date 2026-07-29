import { app } from 'electron'
import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { ConnectionProfile, ProfileInput } from '../shared/types'

const FILE_VERSION = 1

export class ProfileStore {
  private get file(): string { return path.join(app.getPath('userData'), 'profiles.json') }

  async list(): Promise<ConnectionProfile[]> {
    try {
      const parsed = JSON.parse(await fs.readFile(this.file, 'utf8')) as { version: number; profiles: ConnectionProfile[] }
      return parsed.profiles ?? []
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw new Error('Saved connection profiles could not be read.')
    }
  }

  async get(id: string): Promise<ConnectionProfile> {
    const profile = (await this.list()).find((item) => item.id === id)
    if (!profile) throw new Error('Connection profile not found.')
    return profile
  }

  async save(input: ProfileInput & { id?: string }): Promise<ConnectionProfile> {
    this.validate(input)
    const profiles = await this.list()
    const now = new Date().toISOString()
    const previous = input.id ? profiles.find((item) => item.id === input.id) : undefined
    const profile: ConnectionProfile = {
      ...input,
      id: input.id ?? randomUUID(),
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
      hostFingerprint: previous?.hostFingerprint
    }
    delete (profile as Partial<ProfileInput>).password
    delete (profile as Partial<ProfileInput>).passphrase
    const next = previous ? profiles.map((item) => item.id === profile.id ? profile : item) : [...profiles, profile]
    await this.write(next)
    return profile
  }

  async remove(id: string): Promise<void> { await this.write((await this.list()).filter((item) => item.id !== id)) }
  async trustHost(id: string, fingerprint: string): Promise<void> {
    const profiles = await this.list()
    const profile = profiles.find((item) => item.id === id)
    if (!profile) throw new Error('Connection profile not found.')
    profile.hostFingerprint = fingerprint
    profile.updatedAt = new Date().toISOString()
    await this.write(profiles)
  }

  private async write(profiles: ConnectionProfile[]): Promise<void> {
    await fs.mkdir(path.dirname(this.file), { recursive: true })
    const temporary = `${this.file}.tmp`
    await fs.writeFile(temporary, JSON.stringify({ version: FILE_VERSION, profiles }, null, 2), { mode: 0o600 })
    await fs.rename(temporary, this.file)
  }

  private validate(input: ProfileInput): void {
    if (!input.name.trim() || !input.host.trim() || !input.username.trim()) throw new Error('Name, host, and username are required.')
    if (!Number.isInteger(input.port) || input.port < 1 || input.port > 65535) throw new Error('Port must be between 1 and 65535.')
    if (input.protocol !== 'sftp' && input.authMethod === 'privateKey') throw new Error('Private keys are only available for SFTP.')
    if (input.authMethod === 'privateKey' && !input.privateKeyPath) throw new Error('Choose an OpenSSH private key file.')
  }
}
