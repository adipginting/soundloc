/**
 * Exponential decay: a perfect guess scores `maxPoints`, and the score falls
 * off with an e-folding distance of `scaleKm`.
 */
export function score(distanceKm: number, maxPoints: number, scaleKm: number): number {
  if (distanceKm <= 0.1) {
    return maxPoints
  }
  const points = maxPoints * Math.exp(-distanceKm / scaleKm)
  return Math.round(Math.max(0, points))
}
