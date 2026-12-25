/** A contest value out of `max`, in whole percent, rounded down: 100 only for the maximum itself. */
export function scorePercent(value: number, max: number): number {
  return Math.floor((Math.min(Math.max(value, 0), max) * 100) / max);
}
