/** The destinations, as message keys of the locales. */
export const DESTINATION_KEYS = [
  'airport.dest_islands',
  'airport.dest_mochi',
  'airport.dest_cuddle',
  'airport.dest_peas',
  'airport.dest_treats',
  'airport.dest_cloud',
] as const;
const DESTINATIONS = DESTINATION_KEYS.length;

function hash(text: string): number {
  let h = 2166136261;
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 16777619) >>> 0;
  return h;
}

/** Cosmetic flight details, derived from the pet id so every viewer reads the same receipt. */
export function flightOf(petId: string): { number: string; destination: number } {
  const h = hash(petId);
  return {
    number: `TM-${String(h % 10000).padStart(4, '0')}`,
    destination: (h >>> 8) % DESTINATIONS,
  };
}

/** Whole days between birth and departure (at least 1). */
export function ageInDays(bornAt: number, endedAt: number): number {
  return Math.max(1, Math.round((endedAt - bornAt) / 86_400_000));
}
