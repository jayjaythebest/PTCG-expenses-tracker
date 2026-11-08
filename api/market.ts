import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireUser } from './_lib/auth.js';
import { fetchWithTimeout } from '../src/lib/fetchTimeout.js';

// Home's 市場動態 card: what's hot on SNKRDUNK right now, and what the official
// site lists as coming out next.
//
//   GET /api/market → { hot: { singles, boxes }, releases, fetchedAt }
//
// SNKRDUNK's 人気ランキング (sort=hottest) has no JSON API — the search page is
// server-rendered, and each tile's aria-label carries "name - ¥price" in rank
// order, which is what gets parsed. The official product list IS JSON
// (topList.php, what pokemon-card.com/products/ renders from). Neither sends a
// CORS header, hence the proxy. Each source fails on its own: a broken one
// comes back empty and the card shows what's left.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const SNKRDUNK_SEARCH = 'https://snkrdunk.com/search?brandIds=pokemon&sort=hottest&page=1&searchCategoryIds=';
const SINGLES = '6%2F33';
const BOXES = '6%2F26';
const OFFICIAL = 'https://www.pokemon-card.com';
const LIMIT = 5;

export interface HotItem {
  rank: number;
  id: string;
  name: string;
  priceJpy: number | null;
  imageUrl: string | null;
  url: string;
}

export interface Release {
  title: string;
  type: string;
  releaseDate: string; // YYYY-MM-DD
  price: string;
  imageUrl: string | null;
  url: string | null;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

// Tiles appear in rank order. The same product can be linked twice on a page
// (ranking strip + grid), so ids are de-duplicated keeping the first.
export function parseSnkrdunkRanking(html: string, limit = LIMIT): HotItem[] {
  const re = /<a href="[^"]*\/apparels\/(\d+)"[^>]*aria-label="([^"]*)"[^>]*>[\s\S]*?<img[^>]*?src="([^"]+)"/g;
  const out: HotItem[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(re)) {
    const [, id, rawLabel, src] = m;
    if (seen.has(id)) continue;
    seen.add(id);
    const label = decodeEntities(rawLabel);
    const priced = label.match(/^(.*) - ¥([\d,]+)$/);
    out.push({
      rank: out.length + 1,
      id,
      name: (priced ? priced[1] : label.replace(/ - ¥.*$/, '')).trim(),
      priceJpy: priced ? Number(priced[2].replace(/,/g, '')) : null,
      imageUrl: src.startsWith('http') ? decodeEntities(src) : null,
      url: `https://snkrdunk.com/apparels/${id}`,
    });
    if (out.length >= limit) break;
  }
  return out;
}

// "2026年11月27日（金）" / "2026年 9月16日（水）" → "2026-11-27".
export function parseJaDate(s: string): string | null {
  const m = s.match(/(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日/);
  if (!m) return null;
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
}

interface OfficialProduct {
  productTitle?: string;
  productType?: string;
  tumbsImg?: string;
  releaseDate?: string;
  priceTxt?: string;
  link_detailPage?: string;
}

// Supplies (sleeves, deck cases…) aren't collectibles worth a line here.
const SUPPLY = /デッキシールド|デッキケース|スリーブ|プレイマット|ローダー|ファイル/;

const absolute = (u?: string): string | null =>
  !u ? null : u.startsWith('http') ? u : `${OFFICIAL}${u.startsWith('/') ? '' : '/'}${u}`;

// Upcoming releases first (soonest first), then the most recent ones.
export function toReleases(products: OfficialProduct[], today: string, limit = 4): Release[] {
  const rows: Release[] = [];
  for (const p of products) {
    const date = parseJaDate(p.releaseDate ?? '');
    if (!date || !p.productTitle || SUPPLY.test(p.productTitle)) continue;
    rows.push({
      title: p.productTitle,
      type: p.productType ?? '',
      releaseDate: date,
      price: p.priceTxt ?? '',
      imageUrl: absolute(p.tumbsImg),
      url: absolute(p.link_detailPage),
    });
  }
  const upcoming = rows.filter(r => r.releaseDate >= today).sort((a, b) => a.releaseDate.localeCompare(b.releaseDate));
  const past = rows.filter(r => r.releaseDate < today).sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
  return [...upcoming, ...past].slice(0, limit);
}

async function hot(category: string): Promise<HotItem[]> {
  try {
    const res = await fetchWithTimeout(SNKRDUNK_SEARCH + category, { headers: { 'User-Agent': UA, Accept: 'text/html' } });
    if (!res.ok) return [];
    return parseSnkrdunkRanking(await res.text());
  } catch {
    return [];
  }
}

async function releases(today: string): Promise<Release[]> {
  try {
    const res = await fetchWithTimeout(`${OFFICIAL}/products/topList.php`, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return toReleases(Array.isArray(data?.products) ? data.products : [], today);
  } catch {
    return [];
  }
}

// Release dates are Japanese calendar days.
function todayJst(): string {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!(await requireUser(req, res))) return;

  const [singles, boxes, rel] = await Promise.all([hot(SINGLES), hot(BOXES), releases(todayJst())]);
  // Rankings shift through the day, not by the minute.
  res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=3600, stale-while-revalidate=7200');
  res.status(200).json({ hot: { singles, boxes }, releases: rel, fetchedAt: new Date().toISOString() });
}
