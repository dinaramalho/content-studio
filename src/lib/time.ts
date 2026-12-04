export const TIMEZONE = 'Europe/Lisbon'

/** Diferença (ms) entre a hora local num fuso e UTC, num dado instante. */
function tzOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'))
  return asUtc - date.getTime()
}

/**
 * Converte "AAAA-MM-DDTHH:mm" (hora de Lisboa, vinda de <input type="datetime-local">) para um Date UTC.
 * Trata corretamente a hora de verão.
 */
export function lisbonLocalToUtc(local: string, timeZone = TIMEZONE): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local)
  if (!m) throw new Error(`Data inválida: ${local}`)
  const [, y, mo, d, h, mi] = m.map(Number)
  const naiveUtc = Date.UTC(y, mo - 1, d, h, mi)
  let guess = naiveUtc - tzOffsetMs(new Date(naiveUtc), timeZone)
  // Segunda passagem para acertar perto das mudanças de hora.
  guess = naiveUtc - tzOffsetMs(new Date(guess), timeZone)
  return new Date(guess)
}

/** Formata um instante para "AAAA-MM-DDTHH:mm" em Lisboa (valor para datetime-local). */
export function utcToLisbonLocal(date: Date, timeZone = TIMEZONE): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(date)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`
}

export function formatLisbon(iso: string | Date, withTime = true): string {
  return new Intl.DateTimeFormat('pt-PT', {
    timeZone: TIMEZONE,
    dateStyle: 'medium',
    ...(withTime ? { timeStyle: 'short' } : {}),
  }).format(new Date(iso))
}

/** ISO de há N dias (fora dos componentes, para manter o render puro). */
export function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString()
}

export type Slot = { value: string; day: string; time: string }

const WEEKDAYS = ['Dom.', 'Seg.', 'Ter.', 'Qua.', 'Qui.', 'Sex.', 'Sáb.']

const SLOT_TIMES = [
  [0, '19:00'],
  [0, '21:00'],
  [1, '12:30'],
  [1, '19:00'],
  [2, '12:30'],
  [2, '19:00'],
] as const

/**
 * Três horas próximas para agendar com um clique (hora de Lisboa), a pelo menos 30 min de agora.
 * `value` vai direto para o formulário, no formato do <input type="datetime-local">.
 */
export function suggestSlots(now: Date, count = 3, timeZone = TIMEZONE): Slot[] {
  const today = utcToLisbonLocal(now, timeZone).slice(0, 10)
  const [y, m, d] = today.split('-').map(Number)
  const minTime = now.getTime() + 30 * 60_000
  const slots: Slot[] = []
  for (const [offset, time] of SLOT_TIMES) {
    const date = new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10)
    const value = `${date}T${time}`
    if (lisbonLocalToUtc(value, timeZone).getTime() < minTime) continue
    const day =
      offset === 0
        ? 'Hoje'
        : offset === 1
          ? 'Amanhã'
          : WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]
    slots.push({ value, day, time })
    if (slots.length === count) break
  }
  return slots
}
