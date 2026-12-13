import { describe, it, expect } from 'vitest';
import { planRefresh, staleRows, HUCA_LOOKUPS_PER_RUN } from '../_lib/refreshPlan';

const NOW = Date.parse('2026-12-14T12:00:00Z');
const row = (id: string, hoursAgo: number | null, over = {}) => ({
  id, edition: 'ja', item_type: 'single',
  market_price_updated_at: hoursAgo == null ? null : new Date(NOW - hoursAgo * 3_600_000).toISOString(),
  ...over,
});

describe('planRefresh', () => {
  it('takes the longest-waiting cards first, never-priced ones before all', () => {
    const { todo } = planRefresh([row('a', 24), row('b', 900), row('c', null)], NOW);
    expect(todo.map(r => r.id)).toEqual(['c', 'b', 'a']);
  });

  it('leaves out cards an earlier run already priced today', () => {
    expect(planRefresh([row('a', 1), row('b', 20)], NOW).todo.map(r => r.id)).toEqual(['b']);
  });

  it('caps Huca lookups but not zh-tw cards or boxes', () => {
    const ja = Array.from({ length: 60 }, (_, i) => row(`j${i}`, 100 - i));
    const rest = [row('zh', 20, { edition: 'zh-tw' }), row('box', 20, { item_type: 'box' })];
    const { todo, deferred } = planRefresh([...ja, ...rest], NOW);
    expect(todo).toHaveLength(HUCA_LOOKUPS_PER_RUN + 2);
    expect(deferred.map(r => r.id)).toEqual(ja.slice(HUCA_LOOKUPS_PER_RUN).map(r => r.id));
  });

  it('covers a 130-card collection within the four daily runs', () => {
    let rows = Array.from({ length: 130 }, (_, i) => row(`j${i}`, 24));
    for (let run = 0; run < 4; run++) {
      const now = NOW + run * 3_600_000;
      const done = new Set(planRefresh(rows, now).todo.map(r => r.id));
      rows = rows.map(r => (done.has(r.id) ? { ...r, market_price_updated_at: new Date(now).toISOString() } : r));
    }
    expect(planRefresh(rows, NOW + 4 * 3_600_000).todo).toEqual([]);
  });
});

describe('staleRows', () => {
  it('flags cards nothing has priced for days', () => {
    expect(staleRows([row('a', 24), row('b', 100), row('c', null)], 3, NOW).map(r => r.id)).toEqual(['b', 'c']);
  });
});
