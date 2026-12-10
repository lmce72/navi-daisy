/** Max probability any single site may take in one weighted draw (0-visit sites hit this cap first). */
export const RANDOM_PICK_MAX_PROBABILITY = 0.4

/**
 * Converts raw weights into probabilities where no single entry exceeds `cap`.
 * Excess mass is redistributed proportionally to uncapped entries (water-filling).
 * When the pool is too small for the cap to be satisfiable (n * cap < 1) it is skipped.
 */
export function cappedProbabilities(weights: number[], cap = RANDOM_PICK_MAX_PROBABILITY): number[] {
  const n = weights.length
  if (n === 0) return []
  const safe = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0))
  const total = safe.reduce((a, b) => a + b, 0)
  if (total <= 0) return safe.map(() => 1 / n)
  if (n * cap < 1) return safe.map((w) => w / total)

  const probs = safe.map(() => 0)
  const capped = new Set<number>()
  let remainingMass = 1
  for (let guard = 0; guard < n + 1; guard++) {
    const freeIdx = safe.map((_, i) => i).filter((i) => !capped.has(i))
    const freeTotal = freeIdx.reduce((sum, i) => sum + safe[i]!, 0)
    if (freeIdx.length === 0 || freeTotal <= 0) break
    let overflow = false
    for (const i of freeIdx) {
      const p = (safe[i]! / freeTotal) * remainingMass
      if (p > cap + 1e-9) {
        capped.add(i)
        probs[i] = cap
        remainingMass -= cap
        overflow = true
      }
    }
    if (!overflow) {
      for (const i of freeIdx) probs[i] = (safe[i]! / freeTotal) * remainingMass
      break
    }
  }
  return probs
}

/** Less-visited sites get a higher weight: weight = 1 / (1 + visits). */
export function visitWeight(clicks: number): number {
  return 1 / (1 + Math.max(0, Math.floor(Number(clicks) || 0)))
}

/**
 * Weighted random sampling WITHOUT replacement. Rarely-visited sites are favoured,
 * but no site ever exceeds `cap` (default 40%) probability in a single draw.
 */
export function pickWeightedRecommendations<T>(
  pool: T[],
  getClicks: (item: T) => number,
  count: number,
  cap = RANDOM_PICK_MAX_PROBABILITY,
  rng: () => number = Math.random,
): T[] {
  const remaining = [...pool]
  const picked: T[] = []
  const target = Math.min(Math.max(0, count), remaining.length)
  while (picked.length < target && remaining.length > 0) {
    const probs = cappedProbabilities(
      remaining.map((it) => visitWeight(getClicks(it))),
      cap,
    )
    let roll = rng()
    let idx = remaining.length - 1
    for (let i = 0; i < probs.length; i++) {
      roll -= probs[i]!
      if (roll <= 0) {
        idx = i
        break
      }
    }
    picked.push(remaining.splice(idx, 1)[0]!)
  }
  return picked
}
