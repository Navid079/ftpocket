import { beforeEach, describe, expect, it, vi } from 'vitest'

const secrets = new Map<string, string>()

vi.mock('keytar', () => ({
  default: {
    getPassword: vi.fn(async (service: string, account: string) => secrets.get(`${service}:${account}`) ?? null),
    setPassword: vi.fn(async (service: string, account: string, value: string) => { secrets.set(`${service}:${account}`, value) }),
    deletePassword: vi.fn(async (service: string, account: string) => secrets.delete(`${service}:${account}`))
  }
}))

import { SecurityStore } from './security-store'

describe('SecurityStore', () => {
  beforeEach(() => secrets.clear())

  it('stores a derived secret and validates the application password', async () => {
    const store = new SecurityStore()
    await store.setPassword('correct horse')

    expect(await store.hasPassword()).toBe(true)
    expect(await store.verify('correct horse')).toBe(true)
    expect(await store.verify('wrong password')).toBe(false)
    expect([...secrets.values()][0]).not.toContain('correct horse')
  })

  it('rejects short passwords and requires the current password for removal', async () => {
    const store = new SecurityStore()
    await expect(store.setPassword('short')).rejects.toThrow('at least 6')
    await store.setPassword('secure password')
    await expect(store.removePassword('incorrect')).rejects.toThrow('incorrect')
    await store.removePassword('secure password')
    expect(await store.hasPassword()).toBe(false)
  })
})
