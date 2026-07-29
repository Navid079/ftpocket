import { app } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { AppSettings } from '../shared/types'

const defaults: AppSettings = {
  version: 1,
  theme: 'dark',
  appLockEnabled: false,
  notificationsEnabled: true
}

export class SettingsStore {
  private get file(): string { return path.join(app.getPath('userData'), 'settings.json') }

  async get(): Promise<AppSettings> {
    try {
      return { ...defaults, ...JSON.parse(await fs.readFile(this.file, 'utf8')) }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { ...defaults }
      throw new Error('Application settings could not be read.')
    }
  }

  async update(changes: Partial<Omit<AppSettings, 'version'>>): Promise<AppSettings> {
    const value = { ...await this.get(), ...changes, version: 1 as const }
    await fs.mkdir(path.dirname(this.file), { recursive: true })
    const temporary = `${this.file}.tmp`
    await fs.writeFile(temporary, JSON.stringify(value, null, 2), { mode: 0o600 })
    await fs.rename(temporary, this.file)
    return value
  }
}
