import type { PublicCard } from '../../api/_lib/publicProfile';

// Filtering for the public profile page. One dimension at a time (全部 / 系列 /
// 稀有度 / 語言 / 鑑定卡), plus a name search that applies on top of any of them.

export type FilterMode = 'all' | 'set' | 'rarity' | 'edition' | 'graded';

export interface PublicFilter {
  mode: FilterMode;
  value: string; // the chosen set / rarity / edition; '' = any
  q: string;
}

export const EMPTY_FILTER: PublicFilter = { mode: 'all', value: '', q: '' };

function keyOf(c: PublicCard, mode: FilterMode): string {
  if (mode === 'set') return c.setName;
  if (mode === 'rarity') return c.rarity ?? '';
  if (mode === 'edition') return c.edition;
  return '';
}

export function applyFilter(cards: PublicCard[], f: PublicFilter): PublicCard[] {
  const q = f.q.trim().toLowerCase();
  return cards.filter(c => {
    if (f.mode === 'graded' && !c.grading) return false;
    if (f.value && (f.mode === 'set' || f.mode === 'rarity' || f.mode === 'edition') && keyOf(c, f.mode) !== f.value) {
      return false;
    }
    return !q || c.name.toLowerCase().includes(q);
  });
}

// The values one dimension can take, with how many cards each covers. `order`
// ranks known values first (e.g. the rarity ladder); the rest go by count.
export function facetValues(
  cards: PublicCard[],
  mode: 'set' | 'rarity' | 'edition',
  order: readonly string[] = [],
): { value: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const c of cards) {
    const k = keyOf(c, mode);
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const rank = (v: string) => {
    const i = order.indexOf(v);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  return [...counts]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => rank(a.value) - rank(b.value) || b.count - a.count || a.value.localeCompare(b.value));
}
