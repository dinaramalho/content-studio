export function median(values: number[]): number | null {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b)
  if (v.length === 0) return null
  const mid = Math.floor(v.length / 2)
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2
}

export type PostMetrics = { reach: number | null; saves: number | null; shares: number | null; comments: number | null; likes: number | null }

/** Interações que mais pesam no algoritmo (guardados e partilhas valem o dobro) por cada 100 pessoas alcançadas. */
export function weightedEngagement(m: PostMetrics): number | null {
  if (!m.reach) return null
  const score = 2 * (m.saves ?? 0) + 2 * (m.shares ?? 0) + (m.comments ?? 0) + 0.5 * (m.likes ?? 0)
  return (score / m.reach) * 100
}

/** Candidato a boost: acima de 1,25× a mediana da marca, com uma amostra mínima. */
export function isBoostCandidate(value: number | null, brandMedian: number | null, sampleSize: number): boolean {
  if (value === null || brandMedian === null || sampleSize < 5) return false
  return value >= brandMedian * 1.25
}
