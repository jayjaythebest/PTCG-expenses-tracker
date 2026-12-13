import { describe, it, expect } from 'vitest';
import {
  estimateSlab, estimateCondition, parseEstimateCondition, historySource, isEstimateSource, type SlabListing,
} from './slabEstimate';

const NOW = Date.parse('2026-12-13T00:00:00Z');
const slab = (grade: string, price: number, sold: boolean, daysAgo: number): SlabListing =>
  ({ grade, price, sold, at: NOW - daysAgo * 86_400_000 });

describe('estimateSlab', () => {
  it('scales the raw price when the card has no slab listings', () => {
    const e = estimateSlab(1800, 'PSA10', [], NOW)!;
    expect(e.price).toBe(5580);
    expect(e.low).toBeLessThan(e.price);
    expect(e.high).toBeGreaterThan(e.price);
  });

  it('never values a cheaper raw card above a dearer one', () => {
    const prices = Array.from({ length: 100 }, (_, i) => estimateSlab(100 + i * 100, 'PSA10', [], NOW)!.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  it('pulls toward slab sales of other grades, ignoring ones over a year old', () => {
    const plain = estimateSlab(1395, 'BGS9.5', [], NOW)!.price;
    expect(estimateSlab(1395, 'BGS9.5', [slab('PSA10', 3600, true, 260)], NOW)!.price).toBeLessThan(plain);
    expect(estimateSlab(1395, 'BGS9.5', [slab('PSA10', 100, true, 400)], NOW)!.price).toBe(plain);
  });

  it('is capped by an unsold slab of the same or a better grade', () => {
    const e = estimateSlab(1395, 'BGS9.5', [slab('BGS9.5', 2000, false, 180), slab('PSA9', 1500, false, 5)], NOW)!;
    expect(e.price).toBe(2000);
    expect(e.high).toBe(2000);
  });

  it('gives nothing for a grade it has no data on', () => {
    expect(estimateSlab(1000, 'BGS7', [], NOW)).toBeNull();
    expect(estimateSlab(1000, 'OTHER10', [], NOW)).toBeNull();
  });
});

describe('estimate condition', () => {
  it('round-trips and leaves ordinary conditions alone', () => {
    const c = estimateCondition('BGS9.5', { price: 2400, low: 2050, high: 2900, raw: 1395 });
    expect(parseEstimateCondition(c)).toEqual({ grade: 'BGS9.5', low: 2050, high: 2900, raw: 1395 });
    expect(parseEstimateCondition('PSA10')).toBeNull();
    expect(isEstimateSource(historySource('kapaipai', c))).toBe(true);
    expect(historySource('kapaipai', null)).toBe('kapaipai');
  });
});
