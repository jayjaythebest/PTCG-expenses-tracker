// Which cards one run of the price cron should look up.
//
// Every card gets a new price about once a week, spread evenly: the daily run
// takes a sixth of the collection, longest-waiting first. A sixth rather than a
// seventh so one missed run still keeps every card inside the week. The quota
// follows the collection's size, so new cards need no change here.
//
// Doing all of them daily is what broke before: Huca allows about 60 requests a
// minute per IP, then answers 429, and the Japanese singles past that point
// silently kept months-old prices (found 2026-12-13).

const CYCLE_DAYS = 6;

// Under Huca's limit with room for cards that need a second request. Caps one
// run, so the weekly cycle holds up to about 300 Japanese singles.
export const HUCA_LOOKUPS_PER_RUN = 50;

export interface RefreshCandidate {
  edition: string | null;
  item_type: string | null;
  market_price_updated_at: string | null;
}

export const usesHuca = (r: RefreshCandidate): boolean =>
  (r.edition ?? 'ja') !== 'zh-tw' && r.item_type !== 'box';

const updatedAt = (r: RefreshCandidate): number =>
  (r.market_price_updated_at && Date.parse(r.market_price_updated_at)) || 0;

// `quota` counts cards actually priced. A card with no findable price stays the
// longest-waiting one forever, so the run works down `queue` past it instead of
// letting it use up a slot every day.
export function planRefresh<T extends RefreshCandidate>(rows: T[]): { queue: T[]; quota: number } {
  let huca = 0;
  const queue = [...rows]
    .sort((a, b) => updatedAt(a) - updatedAt(b))
    .filter(r => !usesHuca(r) || ++huca <= HUCA_LOOKUPS_PER_RUN);
  return { queue, quota: Math.ceil(rows.length / CYCLE_DAYS) };
}

// Cards that missed their weekly turn: a lookup that keeps failing leaves the
// old price standing, which looks exactly like a steady price.
export function staleRows<T extends RefreshCandidate>(rows: T[], days = 8, now = Date.now()): T[] {
  return rows.filter(r => now - updatedAt(r) > days * 24 * 60 * 60 * 1000);
}
