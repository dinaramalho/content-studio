import { describe, expect, it } from 'vitest'
import { lisbonLocalToUtc, utcToLisbonLocal } from '@/lib/time'

describe('hora de Lisboa', () => {
  it('inverno (UTC+0)', () => {
    expect(lisbonLocalToUtc('2026-12-10T19:00').toISOString()).toBe('2026-12-10T19:00:00.000Z')
  })
  it('verão (UTC+1)', () => {
    expect(lisbonLocalToUtc('2026-07-10T19:00').toISOString()).toBe('2026-07-10T18:00:00.000Z')
  })
  it('dia da mudança para hora de verão', () => {
    // 29 mar 2026: às 01:00 passa a 02:00
    expect(lisbonLocalToUtc('2026-03-29T09:00').toISOString()).toBe('2026-03-29T08:00:00.000Z')
    expect(lisbonLocalToUtc('2026-03-29T00:30').toISOString()).toBe('2026-03-29T00:30:00.000Z')
  })
  it('ida e volta', () => {
    for (const local of ['2026-01-05T08:15', '2026-06-21T23:59', '2026-10-25T12:00']) {
      expect(utcToLisbonLocal(lisbonLocalToUtc(local))).toBe(local)
    }
  })
  it('rejeita formatos inválidos', () => {
    expect(() => lisbonLocalToUtc('10/12/2026 19:00')).toThrow()
  })
})
