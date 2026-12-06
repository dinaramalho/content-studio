import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

/**
 * Encriptação dos tokens da Meta guardados em public.accounts (AES-256-GCM).
 * O ciphertext guardado é `dados || tag` (tag de 16 bytes no fim); o IV (12 bytes) vai à parte.
 * A chave (TOKEN_ENC_KEY) são 32 bytes em base64 e só existe no servidor.
 */

const ALGO = 'aes-256-gcm'
const IV_BYTES = 12
const TAG_BYTES = 16

export function parseKey(base64: string): Buffer {
  const key = Buffer.from(base64, 'base64')
  if (key.length !== 32) throw new Error('TOKEN_ENC_KEY tem de ter 32 bytes em base64 (gera com: openssl rand -base64 32).')
  return key
}

export function encryptToken(plain: string, key: Buffer): { ciphertext: Buffer; iv: Buffer } {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv(ALGO, key, iv)
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return { ciphertext: Buffer.concat([data, cipher.getAuthTag()]), iv }
}

export function decryptToken(ciphertext: Buffer, iv: Buffer, key: Buffer): string {
  if (ciphertext.length <= TAG_BYTES) throw new Error('Token encriptado inválido.')
  const decipher = createDecipheriv(ALGO, key, iv)
  decipher.setAuthTag(ciphertext.subarray(ciphertext.length - TAG_BYTES))
  return Buffer.concat([decipher.update(ciphertext.subarray(0, ciphertext.length - TAG_BYTES)), decipher.final()]).toString('utf8')
}

/** Postgres devolve bytea pela API REST como texto hex `\x…`; para escrever usa-se o mesmo formato. */
export function toBytea(buf: Buffer): string {
  return `\\x${buf.toString('hex')}`
}

export function fromBytea(value: string): Buffer {
  if (!value.startsWith('\\x')) throw new Error('Formato bytea inesperado.')
  return Buffer.from(value.slice(2), 'hex')
}
