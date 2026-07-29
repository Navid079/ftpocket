import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import keytar from 'keytar'

const SERVICE = 'com.ftpocket.client'
const ACCOUNT = 'application-password'

export class SecurityStore {
  async hasPassword(): Promise<boolean> { return Boolean(await keytar.getPassword(SERVICE, ACCOUNT)) }

  async setPassword(password: string): Promise<void> {
    if (password.length < 6) throw new Error('The application password must contain at least 6 characters.')
    const salt = randomBytes(16)
    const hash = scryptSync(password, salt, 32)
    await keytar.setPassword(SERVICE, ACCOUNT, `${salt.toString('base64')}:${hash.toString('base64')}`)
  }

  async verify(password?: string): Promise<boolean> {
    const encoded = await keytar.getPassword(SERVICE, ACCOUNT)
    if (!encoded) return true
    if (!password) return false
    const [saltValue, hashValue] = encoded.split(':')
    if (!saltValue || !hashValue) return false
    const expected = Buffer.from(hashValue, 'base64')
    const actual = scryptSync(password, Buffer.from(saltValue, 'base64'), expected.length)
    return timingSafeEqual(actual, expected)
  }

  async removePassword(password?: string): Promise<void> {
    if (!await this.verify(password)) throw new Error('The current application password is incorrect.')
    await keytar.deletePassword(SERVICE, ACCOUNT)
  }
}
