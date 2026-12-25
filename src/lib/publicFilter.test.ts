import { describe, expect, it } from 'vitest';
import type { PublicCard } from '../../api/_lib/publicProfile';
import { applyFilter, EMPTY_FILTER, facetValues } from './publicFilter';

const card = (over: Partial<PublicCard>): PublicCard => ({
  id: 'x',
  name: 'ピカチュウ',
  setName: 'A',
  series: '',
  cardNumber: null,
  rarity: 'SAR',
  itemType: 'single',
  edition: 'ja',
  grading: null,
  quantity: 1,
  acquiredDate: null,
  imageUrl: null,
  ...over,
});

const cards = [
  card({ id: '1', name: 'Pikachu ex', setName: 'A', rarity: 'SAR', edition: 'ja' }),
  card({ id: '2', name: 'Charizard', setName: 'B', rarity: 'AR', edition: 'zh-tw', grading: { company: 'PSA', grade: '10' } }),
  card({ id: '3', name: 'pikachu', setName: 'B', rarity: 'AR', edition: 'ja' }),
];

const ids = (cs: PublicCard[]) => cs.map(c => c.id);

describe('applyFilter', () => {
  it('shows everything by default', () => {
    expect(ids(applyFilter(cards, EMPTY_FILTER))).toEqual(['1', '2', '3']);
  });

  it('filters by one dimension', () => {
    expect(ids(applyFilter(cards, { mode: 'set', value: 'B', q: '' }))).toEqual(['2', '3']);
    expect(ids(applyFilter(cards, { mode: 'edition', value: 'zh-tw', q: '' }))).toEqual(['2']);
    expect(ids(applyFilter(cards, { mode: 'graded', value: '', q: '' }))).toEqual(['2']);
  });

  it('applies the name search case-insensitively on top', () => {
    expect(ids(applyFilter(cards, { mode: 'all', value: '', q: 'PIKA' }))).toEqual(['1', '3']);
    expect(ids(applyFilter(cards, { mode: 'set', value: 'B', q: 'pika' }))).toEqual(['3']);
  });

  it('treats a chosen mode with no value as "any"', () => {
    expect(ids(applyFilter(cards, { mode: 'rarity', value: '', q: '' }))).toEqual(['1', '2', '3']);
  });
});

describe('facetValues', () => {
  it('counts values and ranks a known order first', () => {
    expect(facetValues(cards, 'rarity', ['SAR', 'AR'])).toEqual([
      { value: 'SAR', count: 1 },
      { value: 'AR', count: 2 },
    ]);
    expect(facetValues(cards, 'set')).toEqual([
      { value: 'B', count: 2 },
      { value: 'A', count: 1 },
    ]);
  });
});
