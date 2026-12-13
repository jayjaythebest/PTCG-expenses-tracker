// Which cards one run of the price cron should look up.
//
// Huca allows about 60 requests a minute per IP and answers 429 for the next 60
// seconds after that. Every Japanese single costs at least one Huca request, so
// a single daily run could never reach them all: the same cards kept falling
// past the limit and 93 of 125 went months without a new price, silently
// (found 2026-12-13). Instead vercel.json runs the cron several times a day, and
// each run takes the cards that have waited longest.

// Under the limit with room for cards that need a second request.
export const HUCA_LOOKUPS_PER_RUN = 50;

// A card priced within this window is done for today. Longer than the spread of
// the day's runs, shorter than the gap back to yesterday's.
const FRESH_MS = 12 * 60 * 60 * 1000;

export interface RefreshCandidate {
  edition: string | null;
  item_type: string | null;
  market_price_updated_at: string | null;
}

export const usesHuca = (r: RefreshCandidate): boolean =>
  (r.edition ?? 'ja') !== 'zh-tw' && r.item_type !== 'box';

const updatedAt = (r: RefreshCandidate): number =>
  (r.market_price_updated_at && Date.parse(r.market_price_updated_at)) || 0;

export function planRefresh<T extends RefreshCandidate>(
  rows: T[],
  now = Date.now(),
): { todo: T[]; deferred: T[] } {
  const due = rows
    .filter(r => now - updatedAt(r) > FRESH_MS)
    .sort((a, b) => updatedAt(a) - updatedAt(b));
  const todo: T[] = [];
  const deferred: T[] = [];
  let huca = 0;
  for (const r of due) {
    if (usesHuca(r) && ++huca > HUCA_LOOKUPS_PER_RUN) deferred.push(r);
    else todo.push(r);
  }
  return { todo, deferred };
}

// Cards no run has managed to price for a while: a lookup that keeps failing
// leaves the old price standing, which looks exactly like a steady price.
export function staleRows<T extends RefreshCandidate>(rows: T[], days = 3, now = Date.now()): T[] {
  return rows.filter(r => now - updatedAt(r) > days * 24 * 60 * 60 * 1000);
}
