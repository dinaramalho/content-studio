import { describe, expect, it } from 'vitest'
import { lisbonLocalToUtc, suggestSlots, utcToLisbonLocal } from '@/lib/time'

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

describe('horas sugeridas para agendar', () => {
  it('de manhã: hoje 19:00 e 21:00, amanhã 12:30', () => {
    const slots = suggestSlots(new Date('2026-12-04T10:00:00Z'))
    expect(slots.map((s) => s.value)).toEqual(['2026-12-04T19:00', '2026-12-04T21:00', '2026-12-05T12:30'])
    expect(slots.map((s) => s.day)).toEqual(['Hoje', 'Hoje', 'Amanhã'])
  })
  it('salta horas a menos de 30 min e usa o dia da semana depois de amanhã', () => {
    const slots = suggestSlots(new Date('2026-12-04T20:45:00Z'))
    expect(slots.map((s) => s.value)).toEqual(['2026-12-05T12:30', '2026-12-05T19:00', '2026-12-06T12:30'])
    expect(slots[2].day).toBe('Dom.')
  })
  it('usa o dia de Lisboa, não o de UTC (verão, perto da meia-noite)', () => {
    // 23:30 UTC de 10 jul = 00:30 de 11 jul em Lisboa
    const slots = suggestSlots(new Date('2026-07-10T23:30:00Z'))
    expect(slots[0]).toEqual({ value: '2026-07-11T19:00', day: 'Hoje', time: '19:00' })
  })
})
