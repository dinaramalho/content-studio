import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseManualMetrics } from '@/lib/types'
import { crc32, createZip } from '@/lib/zip'

describe('ZIP dos slides', () => {
  it('CRC-32 bate com o valor de referência', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })

  it('gera um ZIP que o unzip lê e valida', () => {
    const files = [
      { name: 'slide-01.jpg', data: new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]) },
      { name: 'slide-02.jpg', data: new Uint8Array(5000).fill(7) },
    ]
    const dir = mkdtempSync(join(tmpdir(), 'zip-test-'))
    const path = join(dir, 'slides.zip')
    writeFileSync(path, createZip(files))
    const out = execFileSync('unzip', ['-t', path]).toString()
    expect(out).toContain('slide-01.jpg')
    expect(out).toContain('slide-02.jpg')
    expect(out).toContain('No errors detected')
  })
})

describe('Métricas registadas à mão', () => {
  const form = (o: Record<string, string>) => (k: string) => o[k] ?? null

  it('campo vazio fica de fora ("sem dados"), nunca 0', () => {
    expect(parseManualMetrics(form({ views: '1.234', reach: '', saved: '0', shares: ' 12 ' }))).toEqual({ views: 1234, saved: 0, shares: 12 })
  })

  it('tudo vazio devolve null', () => {
    expect(parseManualMetrics(form({}))).toBeNull()
  })

  it('recusa valores que não são inteiros', () => {
    expect(() => parseManualMetrics(form({ likes: '12,5' }))).toThrow(/Gostos/)
    expect(() => parseManualMetrics(form({ reach: '-3' }))).toThrow(/Alcance/)
  })
})
