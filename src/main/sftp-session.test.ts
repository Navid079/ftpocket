import { describe, expect, it } from 'vitest'
import { algorithmsForProfile, legacyAlgorithms } from './sftp-session'

describe('legacy SSH compatibility', () => {
  it('keeps deprecated algorithms behind an explicit allowlist', () => {
    expect(legacyAlgorithms?.serverHostKey).toContain('ssh-dss')
    expect(legacyAlgorithms?.serverHostKey).toContain('ssh-rsa')
    expect(legacyAlgorithms?.kex).toContain('diffie-hellman-group1-sha1')
    expect(legacyAlgorithms?.cipher).toContain('aes128-cbc')
  })

  it('can pin a profile to a specific old host-key type', () => {
    const result = algorithmsForProfile({ legacySsh: true, legacyHostKey: 'ssh-dss' } as never)
    expect(result?.serverHostKey).toEqual(['ssh-dss'])
  })
})
