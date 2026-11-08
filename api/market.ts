import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireUser } from './_lib/auth.js';
import { GoogleGenAI } from '@google/genai';
import { fetchWithTimeout } from '../src/lib/fetchTimeout.js';
import { textCompletion } from './_lib/ai.js';

// Home's 市場動態 card: a short written brief — what releases next in Japan and
// Taiwan, how to pre-order each, what's hot on SNKRDUNK and why.
//
//   GET /api/market → { brief, hot: { singles, boxes }, releases, twReleases, fetchedAt }
//
// The facts come from three scraped sources; Gemini, grounded with Google
// Search, turns them into prose and fills in what no source lists (pre-order
// routes, why a card is moving). `brief` is null when every model fails, and
// the client then words the raw lists itself.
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
const LIMIT = 8;
const KP_PACKS = 'https://trade.kapaipai.tw/api/card/getCardPackList?game=pkmtw';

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

export async function hot(category: string): Promise<HotItem[]> {
  try {
    const res = await fetchWithTimeout(SNKRDUNK_SEARCH + category, { headers: { 'User-Agent': UA, Accept: 'text/html' } });
    if (!res.ok) return [];
    return parseSnkrdunkRanking(await res.text());
  } catch {
    return [];
  }
}

export async function releases(today: string): Promise<Release[]> {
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

export interface TwRelease {
  code: string;
  name: string;
  category: string;
  releaseDate: string;
}

// Taiwan's dates: kapaipai lists every zh-tw product with its publishDate
// (YYYYMMDD), usually weeks before sale. Sealed product only — 周邊道具 and
// 特典卡 aren't what a pre-order question is about.
export function toTwReleases(
  packs: { packId?: string; packName?: string; category?: string; publishDate?: string | number }[],
  today: string,
): TwRelease[] {
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - 60 * 86_400_000).toISOString().slice(0, 10);
  const out: TwRelease[] = [];
  for (const p of packs) {
    const m = String(p.publishDate ?? '').match(/^(\d{4})(\d{2})(\d{2})$/);
    if (!m || !p.packName || !/擴充包|特別禮盒|構築牌組|強化包/.test(p.category ?? '')) continue;
    const date = `${m[1]}-${m[2]}-${m[3]}`;
    if (date < from) continue;
    out.push({ code: String(p.packId ?? ''), name: p.packName, category: p.category ?? '', releaseDate: date });
  }
  return out.sort((a, b) => a.releaseDate.localeCompare(b.releaseDate)).slice(0, 8);
}

export async function twReleases(today: string): Promise<TwRelease[]> {
  try {
    const res = await fetchWithTimeout(KP_PACKS, { headers: { 'User-Agent': UA } });
    if (!res.ok) return [];
    const json = await res.json();
    const data = json?.data;
    return toTwReleases((Array.isArray(data) ? data : data?.list) ?? [], today);
  } catch {
    return [];
  }
}

export interface Brief {
  text: string;
  sources: { title: string; url: string }[];
  model: string;
}

export function briefPrompt(today: string, facts: unknown): string {
  return `你是寫給台灣寶可夢卡牌（PTCG）收藏者的市場快報編輯。今天是 ${today}（台北）。

以下是剛抓到的資料（JSON）：
- jpReleases：日本官方商品頁列出的商品與發售日
- twReleases：台灣（繁中版）商品與發售日
- hotSingles / hotBoxes：SNKRDUNK 日本人氣排行（依序為第 1 名起，價格為日圓）

${JSON.stringify(facts)}

請用 Google 搜尋補上資料裡沒有的部分：日本與台灣各自「怎麼預購」（例如寶可夢中心線上抽選、量販店抽選、台灣官方合作卡店預購、各自的預購/抽選時間），以及排行上的商品「為什麼熱門」（話題、強度、稀有度、價格走勢、新彈效應等）。

輸出規則：
- 繁體中文，口語但精準，像給朋友的快訊。總長約 250–400 字。
- 只用這三個標題，每個標題一行，以 "### " 開頭：
  ### 即將發售
  ### 怎麼預購
  ### 現在什麼最夯、為什麼
- 內容用 "- " 開頭的條列，每點一兩句；可用 **粗體** 標商品名或日期。
- 即將發售：寫「X 天後（日期）日本/台灣發售什麼」，日文商品名附中文譯名；已發售的只在值得一提時帶過。
- 怎麼預購：日本、台灣分開寫。查不到確切資訊就寫「尚未公布」，不要編造日期或通路。
- 現在什麼最夯：挑 3–4 個，講原因，不要逐條照抄排行。
- 不要表格、不要網址、不要前言或結語。`;
}

function sourcesOf(res: unknown): { title: string; url: string }[] {
  const chunks = (res as { candidates?: { groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[] } }[] })
    ?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const out: { title: string; url: string }[] = [];
  for (const c of chunks) {
    if (c.web?.uri && !out.some(o => o.title === c.web!.title)) out.push({ title: c.web.title ?? c.web.uri, url: c.web.uri });
  }
  return out.slice(0, 5);
}

// Grounded Gemini first — it's the only provider that can look up pre-order
// routes. If it fails, the shared chain writes from the scraped facts alone.
export async function writeBrief(prompt: string): Promise<Brief | null> {
  if (process.env.GEMINI_API_KEY) {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const model = process.env.GEMINI_TEXT_MODEL || 'gemini-flash-latest';
      const res = await ai.models.generateContent({
        model,
        contents: prompt,
        config: { tools: [{ googleSearch: {} }], abortSignal: AbortSignal.timeout(35_000) },
      });
      const text = (res.text ?? '').trim();
      if (text) return { text, sources: sourcesOf(res), model };
    } catch (e) {
      console.error('[market] grounded brief failed:', e instanceof Error ? e.message : e);
    }
  }
  try {
    const r = await textCompletion({ prompt: prompt + '\n\n（這次無法搜尋：預購資訊若資料裡沒有，一律寫「尚未公布」。）' });
    return { text: r.data, sources: [], model: r.model };
  } catch {
    return null;
  }
}

// Release dates are Japanese calendar days.
function todayJst(): string {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

function todayTaipei(): string {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!(await requireUser(req, res))) return;

  const [singles, boxes, rel, tw] = await Promise.all([
    hot(SINGLES), hot(BOXES), releases(todayJst()), twReleases(todayTaipei()),
  ]);
  const facts = {
    jpReleases: rel.map(r => ({ title: r.title, type: r.type, date: r.releaseDate, price: r.price })),
    twReleases: tw.map(r => ({ name: r.name, code: r.code, category: r.category, date: r.releaseDate })),
    hotSingles: singles.map(h => ({ name: h.name, jpy: h.priceJpy })),
    hotBoxes: boxes.map(h => ({ name: h.name, jpy: h.priceJpy })),
  };
  const brief = await writeBrief(briefPrompt(todayTaipei(), facts));

  // A brief costs a grounded model call; the market doesn't move by the minute.
  // A failed one is cached briefly so the next visit retries.
  res.setHeader(
    'Cache-Control',
    brief
      ? 'public, max-age=3600, s-maxage=21600, stale-while-revalidate=43200'
      : 'public, max-age=300, s-maxage=300',
  );
  res.status(200).json({ brief, hot: { singles, boxes }, releases: rel, twReleases: tw, fetchedAt: new Date().toISOString() });
}
