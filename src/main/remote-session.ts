import type { RemoteEntry } from '../shared/types'

export interface RemoteSession {
  readonly currentPath: string
  list(remotePath?: string): Promise<RemoteEntry[]>
  changeDirectory(remotePath: string): Promise<string>
  upload(localPath: string, remotePath: string, onProgress: (transferred: number, total: number) => void): Promise<void>
  download(remotePath: string, localPath: string, onProgress: (transferred: number, total: number) => void): Promise<void>
  mkdir(remotePath: string): Promise<void>
  rename(oldPath: string, newPath: string): Promise<void>
  remove(remotePath: string, recursive?: boolean): Promise<void>
  chmod(remotePath: string, mode: string): Promise<void>
  readText(remotePath: string): Promise<string>
  writeText(remotePath: string, content: string): Promise<void>
  close(): Promise<void>
}
