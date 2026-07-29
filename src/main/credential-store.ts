import keytar from 'keytar'

const SERVICE = 'com.ftpocket.client'
export class CredentialStore {
  async save(profileId: string, password?: string, passphrase?: string): Promise<void> {
    if (password !== undefined) await keytar.setPassword(SERVICE, `${profileId}:password`, password)
    if (passphrase !== undefined) await keytar.setPassword(SERVICE, `${profileId}:passphrase`, passphrase)
  }
  getPassword(profileId: string): Promise<string | null> { return keytar.getPassword(SERVICE, `${profileId}:password`) }
  getPassphrase(profileId: string): Promise<string | null> { return keytar.getPassword(SERVICE, `${profileId}:passphrase`) }
  async remove(profileId: string): Promise<void> {
    await Promise.all([keytar.deletePassword(SERVICE, `${profileId}:password`), keytar.deletePassword(SERVICE, `${profileId}:passphrase`)])
  }
}
