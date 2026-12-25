import { describe, expect, it } from 'vitest';
import {
  canonicalSet,
  collageImages,
  isValidUsername,
  selectColumns,
  toPublicProfile,
  type CardRow,
  type ProfileRow,
} from '../_lib/publicProfile';

const RATE = 0.2;

const profile = (over: Partial<ProfileRow> = {}): ProfileRow => ({
  username: 'jay',
  enabled: true,
  display_name: 'Jay',
  bio: 'hi',
  avatar_path: null,
  featured_ids: [],
  show_total_value: false,
  show_card_cost: false,
  ...over,
});

// A row carrying every private column the service-role key could read, as if a
// careless SELECT had pulled them in. None of them may reach the output.
const leakyRow = (over: Record<string, unknown> = {}): CardRow =>
  ({
    id: 'a',
    name: 'ピカチュウ',
    set_name: 'メガブレイブ',
    series: 'MEGA',
    card_number: '001/063',
    rarity: 'SAR',
    item_type: 'single',
    edition: 'ja',
    is_graded: true,
    grading_company: 'psa',
    grade: '10',
    quantity: 2,
    acquired_date: '2026-01-01',
    image_url: 'https://img/a.png',
    created_at: '2026-01-01T00:00:00Z',
    is_public: true,
    market_price: 10000,
    market_price_currency: 'JPY',
    purchase_price: 5000,
    current_value: 4321,
    notes: '賣家 Bob，NT$900',
    grading_cert: '12345678',
    owner: 'jay',
    deleted_at: null,
    ...over,
  }) as CardRow;

const PRIVATE = ['purchase_price', 'current_value', 'notes', 'grading_cert', 'owner', 'deleted_at', 'Bob', '12345678', '4321'];

const CARD_KEYS = [
  'id', 'name', 'setName', 'series', 'cardNumber', 'rarity', 'edition',
  'grading', 'quantity', 'acquiredDate', 'imageUrl',
].sort();

describe('selectColumns', () => {
  it('never asks for a private column', () => {
    for (const showTotalValue of [false, true]) {
      for (const showCardCost of [false, true]) {
        const cols = selectColumns({ showTotalValue, showCardCost }).split(',');
        for (const c of ['current_value', 'notes', 'grading_cert', 'owner', 'deleted_at']) {
          expect(cols).not.toContain(c);
        }
        expect(cols.includes('market_price')).toBe(showTotalValue);
        expect(cols.includes('purchase_price')).toBe(showCardCost);
      }
    }
  });
});

describe('toPublicProfile', () => {
  it('with every setting off, emits exactly the whitelist', () => {
    const out = toPublicProfile(profile(), [leakyRow()], RATE, null);
    expect(Object.keys(out.cards[0]).sort()).toEqual(CARD_KEYS);
    expect(Object.keys(out.stats).sort()).toEqual(['gradedCards', 'totalCards']);
    expect(Object.keys(out).sort()).toEqual(['avatarUrl', 'bio', 'cards', 'displayName', 'stats', 'username']);
  });

  it('drops private columns even when the row carries them', () => {
    const json = JSON.stringify(toPublicProfile(profile(), [leakyRow()], RATE, null));
    for (const p of PRIVATE) expect(json).not.toContain(p);
    expect(json).not.toContain('market');
    expect(json).not.toContain('cost');
  });

  it('keeps notes, current_value and the cert out with every setting on', () => {
    const out = toPublicProfile(profile({ show_total_value: true, show_card_cost: true }), [leakyRow()], RATE, null);
    const json = JSON.stringify(out);
    for (const p of PRIVATE.filter(p => p !== 'purchase_price')) expect(json).not.toContain(p);
    expect(out.cards[0].marketTwd).toBe(2000);
    expect(out.cards[0].costTwd).toBe(1000);
    expect(out.stats.totalValueTwd).toBe(4000); // 2000 × quantity 2
  });

  it('leaves hidden cards out of the grid and the stats', () => {
    const out = toPublicProfile(
      profile({ show_total_value: true }),
      [leakyRow(), leakyRow({ id: 'b', is_public: false, quantity: 5 })],
      RATE,
      null,
    );
    expect(out.cards.map(c => c.id)).toEqual(['a']);
    expect(out.stats.totalCards).toBe(2);
    expect(out.stats.gradedCards).toBe(2);
    expect(out.stats.totalValueTwd).toBe(4000);
  });

  it('never folds current_value into the public total', () => {
    const out = toPublicProfile(
      profile({ show_total_value: true }),
      [leakyRow({ market_price: null })],
      RATE,
      null,
    );
    expect(out.stats.totalValueTwd).toBe(0);
    expect(out.cards[0].marketTwd).toBeUndefined();
  });
});

describe('singles only, one name per set', () => {
  it('leaves sealed boxes out of the grid and the stats', () => {
    const out = toPublicProfile(profile(), [leakyRow(), leakyRow({ id: 'box', item_type: 'box', quantity: 3 })], RATE, null);
    expect(out.cards.map(c => c.id)).toEqual(['a']);
    expect(out.stats.totalCards).toBe(2);
  });

  it('folds a Chinese set name onto the catalog name and fills its series', () => {
    expect(canonicalSet('超級進化夢想ex', '')).toEqual({ setName: 'MEGAドリームex', series: 'ポケモンカードゲーム MEGA' });
    expect(canonicalSet('MEGAドリームex', 'ポケモンカードゲーム MEGA').setName).toBe('MEGAドリームex');
    expect(canonicalSet('其他', '')).toEqual({ setName: '其他', series: '' });
  });
});

describe('collageImages', () => {
  it('puts featured cards first and tops up with the rest', () => {
    const p = profile({ featured_ids: ['c'] });
    const rows = ['a', 'b', 'c'].map(id => leakyRow({ id, image_url: `https://img/${id}.png` }));
    const cards = toPublicProfile(p, rows, RATE, null).cards;
    expect(collageImages(p, cards, 2)).toEqual(['https://img/c.png', 'https://img/a.png']);
  });
});

describe('isValidUsername', () => {
  it('allows lowercase letters, digits and underscores, 3–20 long', () => {
    expect(isValidUsername('jay_94')).toBe(true);
    expect(isValidUsername('Jay')).toBe(false);
    expect(isValidUsername('ab')).toBe(false);
    expect(isValidUsername('a-b')).toBe(false);
  });
});
