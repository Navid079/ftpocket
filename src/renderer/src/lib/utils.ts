import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export const cn = (...values: ClassValue[]) => twMerge(clsx(values))
export const formatSize = (size: number) => size < 1024 ? `${size} B` : size < 1024 ** 2 ? `${(size / 1024).toFixed(1)} KB` : size < 1024 ** 3 ? `${(size / 1024 ** 2).toFixed(1)} MB` : `${(size / 1024 ** 3).toFixed(1)} GB`
export const parentPath = (value: string) => value === '/' ? '/' : value.split('/').slice(0, -1).join('/') || '/'
export const baseName = (value: string) => value.split('/').filter(Boolean).at(-1) ?? value
export const joinRemote = (directory: string, name: string) => `${directory.replace(/\/$/, '')}/${name}` || `/${name}`
