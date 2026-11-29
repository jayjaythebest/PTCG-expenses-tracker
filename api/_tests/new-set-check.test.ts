import { describe, it, expect } from 'vitest';
import { nextMegaCodes, officialPacks } from '../new-set-check';

describe('nextMegaCodes', () => {
  it('proposes the sub-set and the next main set after the newest MEGA code', () => {
    expect(nextMegaCodes(['m6', 'm6a', 'MF', 'm7', 'sv11B'])).toEqual(['m7a', 'm7b', 'm8', 'm8a']);
  });

  it('skips codes the catalog already has', () => {
    expect(nextMegaCodes(['m7', 'm7a'])).toEqual(['m7b', 'm8', 'm8a']);
  });

  it('returns nothing without a MEGA set to count from', () => {
    expect(nextMegaCodes(['sv9', 's12a'])).toEqual([]);
  });
});

describe('officialPacks', () => {
  it('keeps booster packs with their date and drops decks and supplies', () => {
    expect(officialPacks([
      { productTitle: '拡張パック「ハドウシーカー」', releaseDate: '2026年11月27日（金）' },
      { productTitle: 'ハイクラスパック「MEGAドリームex」', releaseDate: '2025年11月28日（金）' },
      { productTitle: 'スターターセットex イーブイex', releaseDate: '2026年 7月31日（金）' },
      { productTitle: 'デッキシールド プレミアム・グロス 30th CELEBRATION', releaseDate: '2026年 9月16日（水）' },
    ])).toEqual([
      { name: 'ハドウシーカー', releaseDate: '2026-11-27' },
      { name: 'MEGAドリームex', releaseDate: '2025-11-28' },
    ]);
  });
});
