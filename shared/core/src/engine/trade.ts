import { getItem, isUnique, isUpgrade, type ItemId } from './catalog.js';

/** Items swapped between two players: what is given, or what is asked for. */
export type Bundle = Partial<Record<ItemId, number>>;

export const TRADE_LIMITS = {
  /** Different items on one side of a trade. */
  maxKinds: 4,
  /** Of one item (an accessory or a piece of decoration is kept once: one only). */
  maxQuantity: 10,
  /** Coins on one side of a trade. */
  maxCoins: 1000,
  /** Items on a wishlist. */
  maxWishlist: 12,
} as const;

export type TradeProblem =
  | 'unknown_item'
  /** An upgrade stays with the player who bought it. */
  | 'not_tradeable'
  | 'bad_quantity'
  | 'too_many_kinds'
  | 'empty_offer'
  | 'bad_coins'
  /** Coins on both sides: swap the difference instead. */
  | 'coins_both_sides'
  /** The same item on both sides: nothing would change hands. */
  | 'same_item';

/** The items of a bundle, in a stable order. */
export function bundleEntries(bundle: Bundle): [ItemId, number][] {
  return (Object.entries(bundle) as [ItemId, number][])
    .filter(([, quantity]) => quantity !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
}

function bundleProblem(bundle: Bundle): TradeProblem | null {
  const entries = bundleEntries(bundle);
  if (entries.length > TRADE_LIMITS.maxKinds) return 'too_many_kinds';
  for (const [id, quantity] of entries) {
    if (!getItem(id)) return 'unknown_item';
    if (isUpgrade(id)) return 'not_tradeable';
    const max = isUnique(id) ? 1 : TRADE_LIMITS.maxQuantity;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > max) return 'bad_quantity';
  }
  return null;
}

const validCoins = (coins: number) =>
  Number.isInteger(coins) && coins >= 0 && coins <= TRADE_LIMITS.maxCoins;

/**
 * Whether a trade of `offer` (and `offerCoins`) against `request` (and `requestCoins`) is allowed
 * at all (null: it is). Coins are part of the bundle: something must be given, items or coins.
 */
export function tradeProblem(
  offer: Bundle,
  request: Bundle,
  offerCoins = 0,
  requestCoins = 0,
): TradeProblem | null {
  const mine = bundleProblem(offer) ?? bundleProblem(request);
  if (mine) return mine;
  if (!validCoins(offerCoins) || !validCoins(requestCoins)) return 'bad_coins';
  if (offerCoins > 0 && requestCoins > 0) return 'coins_both_sides';
  if (bundleEntries(offer).length === 0 && offerCoins === 0) return 'empty_offer';
  const asked = new Set(bundleEntries(request).map(([id]) => id));
  if (bundleEntries(offer).some(([id]) => asked.has(id))) return 'same_item';
  return null;
}
