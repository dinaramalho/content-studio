import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { decryptToken, encryptToken, fromBytea, parseKey, toBytea } from '@/lib/token-crypto'

describe('Encriptação dos tokens', () => {
  const key = randomBytes(32)

  it('encripta e desencripta (ida e volta pelo formato bytea do Postgres)', () => {
    const { ciphertext, iv } = encryptToken('EAAB-token-secreto', key)
    expect(ciphertext.toString('utf8')).not.toContain('EAAB')
    expect(decryptToken(fromBytea(toBytea(ciphertext)), fromBytea(toBytea(iv)), key)).toBe('EAAB-token-secreto')
  })

  it('usa um IV novo de cada vez', () => {
    const a = encryptToken('x', key)
    const b = encryptToken('x', key)
    expect(a.iv.equals(b.iv)).toBe(false)
    expect(a.ciphertext.equals(b.ciphertext)).toBe(false)
  })

  it('recusa chave errada e dados adulterados', () => {
    const { ciphertext, iv } = encryptToken('EAAB', key)
    expect(() => decryptToken(ciphertext, iv, randomBytes(32))).toThrow()
    const tampered = Buffer.from(ciphertext)
    tampered[0] ^= 1
    expect(() => decryptToken(tampered, iv, key)).toThrow()
  })

  it('valida o tamanho da chave', () => {
    expect(() => parseKey(randomBytes(16).toString('base64'))).toThrow(/32 bytes/)
    expect(parseKey(key.toString('base64')).length).toBe(32)
  })
})
