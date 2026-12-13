import { describe, it, expect } from 'vitest';
import { planRefresh, staleRows, HUCA_LOOKUPS_PER_RUN } from '../_lib/refreshPlan';

const NOW = Date.parse('2026-12-14T12:00:00Z');
const DAY = 86_400_000;
const row = (id: string, daysAgo: number | null, over = {}) => ({
  id, edition: 'ja', item_type: 'single',
  market_price_updated_at: daysAgo == null ? null : new Date(NOW - daysAgo * DAY).toISOString(),
  ...over,
});

describe('planRefresh', () => {
  it('queues the longest-waiting cards first, never-priced ones before all', () => {
    const { queue } = planRefresh([row('a', 1), row('b', 40), row('c', null)]);
    expect(queue.map(r => r.id)).toEqual(['c', 'b', 'a']);
  });

  it('caps Huca lookups but not zh-tw cards or boxes', () => {
    const ja = Array.from({ length: 60 }, (_, i) => row(`j${i}`, 100 - i));
    const rest = [row('zh', 1, { edition: 'zh-tw' }), row('box', 1, { item_type: 'box' })];
    const { queue } = planRefresh([...ja, ...rest]);
    expect(queue).toHaveLength(HUCA_LOOKUPS_PER_RUN + 2);
    expect(queue.map(r => r.id)).toEqual(expect.arrayContaining(['zh', 'box', 'j0']));
  });

  it('prices every card weekly, evenly, despite unpriceable cards and a missed day', () => {
    const rows = Array.from({ length: 184 }, (_, i) => row(`j${i}`, 0));
    const broken = new Set(['j3', 'j90']);
    const perDay: number[] = [];
    for (let day = 1; day <= 30; day++) {
      if (day === 10) continue;
      const { queue, quota } = planRefresh(rows);
      const done = queue.filter(r => !broken.has(r.id)).slice(0, quota);
      for (const r of done) r.market_price_updated_at = new Date(NOW + day * DAY).toISOString();
      perDay.push(done.length);
      expect(staleRows(rows.filter(r => !broken.has(r.id)), 7, NOW + day * DAY)).toEqual([]);
    }
    expect(new Set(perDay)).toEqual(new Set([31]));
  });
});

describe('staleRows', () => {
  it('flags cards that missed their weekly turn', () => {
    expect(staleRows([row('a', 6), row('b', 9), row('c', null)], 8, NOW).map(r => r.id)).toEqual(['b', 'c']);
  });
});
