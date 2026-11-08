import { describe, it, expect } from 'vitest';
import { parseSnkrdunkRanking, parseJaDate, toReleases, toTwReleases } from '../market';

const tile = (id: string, label: string, src = `https://cdn.snkrdunk.com/upload_bg_removed/${id}.webp?size=m`) =>
  `<a href="https://snkrdunk.com/apparels/${id}" class="x_productTile" aria-label="${label}"><div><img alt="" width="95" src="${src}"/></div></a>`;

describe('parseSnkrdunkRanking', () => {
  it('reads name, price and image in rank order', () => {
    const html = tile('886017', 'ルギア [M6a 142/103](拡張パック「30th CELEBRATION」) - ¥14,000')
      + tile('671486', 'ピカチュウ P [M-P 020] - ¥1,500');
    expect(parseSnkrdunkRanking(html)).toEqual([
      {
        rank: 1, id: '886017', name: 'ルギア [M6a 142/103](拡張パック「30th CELEBRATION」)', priceJpy: 14000,
        imageUrl: 'https://cdn.snkrdunk.com/upload_bg_removed/886017.webp?size=m', url: 'https://snkrdunk.com/apparels/886017',
      },
      expect.objectContaining({ rank: 2, id: '671486', priceJpy: 1500 }),
    ]);
  });

  it('skips repeated ids, decodes entities and caps the list', () => {
    const html = tile('1', 'A &amp; B - ¥100') + tile('1', 'A &amp; B - ¥100') + tile('2', 'C - ¥200') + tile('3', 'D - ¥300');
    const out = parseSnkrdunkRanking(html, 2);
    expect(out.map(r => r.id)).toEqual(['1', '2']);
    expect(out[0].name).toBe('A & B');
  });

  it('keeps an unpriced tile with a null price', () => {
    expect(parseSnkrdunkRanking(tile('9', 'Box'))[0]).toMatchObject({ name: 'Box', priceJpy: null });
  });
});

describe('parseJaDate', () => {
  it('handles the padded and unpadded month forms', () => {
    expect(parseJaDate('2026年11月27日（金）')).toBe('2026-11-27');
    expect(parseJaDate('2026年 9月16日（水）')).toBe('2026-09-16');
    expect(parseJaDate('近日発売')).toBeNull();
  });
});

describe('toReleases', () => {
  const products = [
    { productTitle: '拡張パック「ストームエメラルダ」', releaseDate: '2026年 7月31日（金）', link_detailPage: '/ex/m6/' },
    { productTitle: '拡張パック「ハドウシーカー」', releaseDate: '2026年11月27日（金）', tumbsImg: '/products/2026/images/h.jpg' },
    { productTitle: 'デッキケース 30th CELEBRATION', releaseDate: '2026年 9月16日（水）' },
    { productTitle: '拡張パック「30th CELEBRATION」', releaseDate: '2026年 9月16日（水）', link_detailPage: 'https://www.30th.pokemon-card.com/product/m6a' },
  ];

  it('puts upcoming first, then newest past, without supplies', () => {
    const r = toReleases(products, '2026-11-08');
    expect(r.map(x => x.releaseDate)).toEqual(['2026-11-27', '2026-09-16', '2026-07-31']);
    expect(r[0].imageUrl).toBe('https://www.pokemon-card.com/products/2026/images/h.jpg');
    expect(r[1].url).toBe('https://www.30th.pokemon-card.com/product/m6a');
    expect(r[2].url).toBe('https://www.pokemon-card.com/ex/m6/');
  });
});

describe('toTwReleases', () => {
  it('keeps recent and upcoming sealed product, oldest first', () => {
    const r = toTwReleases([
      { packId: 'M7', packName: '波導探求者', category: '擴充包', publishDate: '20261204' },
      { packId: 'PKST', packName: '集郵商品', category: '周邊道具', publishDate: '20261120' },
      { packId: 'M6a', packName: '30th擴充包', category: '擴充包', publishDate: '20260916' },
      { packId: 'M6', packName: '舊彈', category: '擴充包', publishDate: '20260801' },
    ], '2026-11-08');
    expect(r.map(x => x.code)).toEqual(['M6a', 'M7']);
    expect(r[1].releaseDate).toBe('2026-12-04');
  });
});
