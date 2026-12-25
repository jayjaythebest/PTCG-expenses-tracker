import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ImageResponse } from '@vercel/og';
import sharp from 'sharp';
import { supabaseUrl, serviceRoleKey } from './_lib/env.js';
import { jpyToTwd } from './_lib/fx.js';
import {
  collageImages,
  isValidUsername,
  selectColumns,
  settingsOf,
  toPublicProfile,
  type CardRow,
  type ProfileRow,
  type PublicProfile,
} from './_lib/publicProfile.js';
import { fetchWithTimeout } from '../src/lib/fetchTimeout.js';

// The public profile page, /u/<username>. No sign-in: this is the one route
// under api/ that answers strangers, so it spends no AI quota and calls no
// rate-limited price source. It reads with the service-role key, and
// api/_lib/publicProfile.ts decides — by whitelist — what leaves the server.
//
//   GET /api/u?username=x               → profile JSON (what the page renders)
//   GET /api/u?username=x&format=html   → index.html with OG tags; vercel.json
//                                         rewrites /u/:username here, because
//                                         link-preview crawlers don't run JS
//   GET /api/u?username=x&format=og     → 1200×630 PNG share-preview collage
//
// An unknown username and a page that is switched off answer the SAME 404, so
// the route can't be used to find out which usernames exist. 404s are no-store:
// a cached one would keep a freshly enabled page dark for the whole TTL.

const PROFILE_COLUMNS =
  'owner, username, enabled, display_name, bio, avatar_path, featured_ids, show_total_value, show_card_cost';

export type Loaded = { profile: PublicProfile; row: ProfileRow } | null;

async function load(sb: SupabaseClient, username: string): Promise<Loaded> {
  if (!isValidUsername(username)) return null;
  const { data: row, error } = await sb
    .from('collection_profiles')
    .select(PROFILE_COLUMNS)
    .eq('username', username)
    .eq('enabled', true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) return null;

  const p = row as ProfileRow & { owner: string };
  const settings = settingsOf(p);
  const { data: items, error: itemsError } = await sb
    .from('collection_items')
    .select(selectColumns(settings))
    .eq('owner', p.owner)
    .eq('is_public', true)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });
  if (itemsError) throw new Error(itemsError.message);

  const rate = settings.showTotalValue || settings.showCardCost ? await jpyToTwd() : 0;
  const avatarUrl = p.avatar_path ? sb.storage.from('avatars').getPublicUrl(p.avatar_path).data.publicUrl : null;
  return { profile: toPublicProfile(p, (items ?? []) as unknown as CardRow[], rate, avatarUrl), row: p };
}

function origin(req: VercelRequest): string {
  const proto = String(req.headers['x-forwarded-proto'] ?? 'https').split(',')[0];
  return `${proto}://${req.headers['x-forwarded-host'] ?? req.headers.host}`;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function describe(p: PublicProfile): string {
  if (p.bio) return p.bio;
  const graded = p.stats.gradedCards ? `，其中 ${p.stats.gradedCards} 張鑑定卡` : '';
  const boxes = p.stats.totalBoxes ? `，另有 ${p.stats.totalBoxes} 盒整盒` : '';
  return `${p.stats.totalCards} 張寶可夢卡收藏${graded}${boxes}。`;
}

// The <head> tags for /u/<username>: link-preview tags when the page is public,
// a noindex title when it isn't.
export function headTags(loaded: Loaded, base: string, username: string): string {
  if (loaded) {
    const p = loaded.profile;
    const title = `${p.displayName} 的寶可夢卡收藏 · J Vault`;
    const desc = describe(p);
    const url = `${base}/u/${username}`;
    const image = `${base}/api/u?username=${encodeURIComponent(username)}&format=og`;
    return [
      `<title>${esc(title)}</title>`,
      `<meta name="description" content="${esc(desc)}" />`,
      `<meta property="og:type" content="profile" />`,
      `<meta property="og:site_name" content="J Vault" />`,
      `<meta property="og:title" content="${esc(title)}" />`,
      `<meta property="og:description" content="${esc(desc)}" />`,
      `<meta property="og:url" content="${esc(url)}" />`,
      `<meta property="og:image" content="${esc(image)}" />`,
      `<meta property="og:image:width" content="1200" />`,
      `<meta property="og:image:height" content="630" />`,
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:title" content="${esc(title)}" />`,
      `<meta name="twitter:description" content="${esc(desc)}" />`,
      `<meta name="twitter:image" content="${esc(image)}" />`,
    ].join('\n    ');
  }
  return `<title>此頁面未公開 · J Vault</title>\n    <meta name="robots" content="noindex" />`;
}

export function injectHead(html: string, head: string): string {
  return html.replace(/<title>[\s\S]*?<\/title>/i, '').replace(/<head>/i, () => `<head>\n    ${head}`);
}

async function sendHtml(req: VercelRequest, res: VercelResponse, loaded: Loaded, username: string) {
  const base = origin(req);
  let html: string;
  try {
    const r = await fetchWithTimeout(`${base}/index.html`, {}, 5000);
    html = r.ok ? await r.text() : '';
  } catch {
    html = '';
  }
  if (!html) html = '<!doctype html><html lang="zh-Hant"><head><title>J Vault</title></head><body><div id="root"></div></body></html>';

  res.setHeader('Cache-Control', loaded ? 'public, s-maxage=60, stale-while-revalidate=300' : 'no-store');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(loaded ? 200 : 404).send(injectHead(html, headTags(loaded, base, username)));
}

// ---------- OG image ----------

type El = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, children?: unknown, extra: Record<string, unknown> = {}): El => ({
  type,
  props: { style, children, ...extra },
});

// satori renders PNG/JPEG only — most stored art is webp, which comes out blank —
// so every picture is fetched here, shrunk and re-encoded. A picture that fails
// is skipped rather than failing the whole preview.
async function toPngDataUri(url: string, width: number): Promise<string | null> {
  try {
    const r = await fetchWithTimeout(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PTCGTracker/1.0)' } }, 6000);
    if (!r.ok) return null;
    // trim(): background-removed art (most snkrdunk images) carries wide
    // transparent margins that would shrink the card to a speck in its tile.
    const png = await sharp(Buffer.from(await r.arrayBuffer()))
      .trim()
      .resize({ width, withoutEnlargement: true })
      .png()
      .toBuffer();
    return `data:image/png;base64,${png.toString('base64')}`;
  } catch {
    return null;
  }
}

// Noto Sans TC, subset to exactly the characters drawn, so a Chinese or
// Japanese display name doesn't render as boxes. Without a browser User-Agent
// Google Fonts answers with TrueType, which satori needs (it can't read woff2).
async function loadFont(text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await (await fetchWithTimeout(
      `https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@700&text=${encodeURIComponent(text)}`,
      {},
      5000,
    )).text();
    const src = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    if (!src) return null;
    const r = await fetchWithTimeout(src, {}, 5000);
    return r.ok ? await r.arrayBuffer() : null;
  } catch {
    return null;
  }
}

export async function renderOgPng(loaded: NonNullable<Loaded>): Promise<Buffer> {
  const p = loaded.profile;
  const urls = collageImages(loaded.row, p.cards, 9);
  const [cards, avatar] = await Promise.all([
    Promise.all(urls.map(u => toPngDataUri(u, 260))),
    p.avatarUrl ? toPngDataUri(p.avatarUrl, 192) : Promise.resolve(null),
  ]);
  const art = cards.filter((c): c is string => !!c);

  const name = p.displayName;
  const statLine = [
    `${p.stats.totalCards} 張卡`,
    p.stats.gradedCards ? `${p.stats.gradedCards} 張鑑定` : '',
    p.stats.totalBoxes ? `${p.stats.totalBoxes} 盒` : '',
  ].filter(Boolean).join(' · ');
  const font = await loadFont(`${name}@${p.username}${statLine}J Vault寶可夢卡收藏`);

  // 1200×630 with 48px padding leaves 534px of height: three rows of 166px
  // cards with 18px gaps. Every box has a fixed size — satori's flex-wrap
  // otherwise lets the grid push past the right edge.
  const PAD = 48;
  const GAP = 18;
  const CARD_H = 166;
  const CARD_W = Math.round(CARD_H * 63 / 88);
  const GRID_W = CARD_W * 3 + GAP * 2;
  const grid = h(
    'div',
    { display: 'flex', flexWrap: 'wrap', width: GRID_W, height: CARD_H * 3 + GAP * 2, gap: GAP, flexShrink: 0, alignContent: 'center' },
    art.length
      ? art.map(src =>
          h('div', { display: 'flex', width: CARD_W, height: CARD_H, alignItems: 'center', justifyContent: 'center' },
            h('img', { width: CARD_W, height: CARD_H, objectFit: 'contain', borderRadius: 8 }, undefined, { src, width: CARD_W, height: CARD_H })))
      : h('div', { display: 'flex', width: GRID_W, justifyContent: 'center', color: '#475569', fontSize: 28 }, '還沒有公開的卡片'),
  );

  const LEFT_W = 1200 - PAD * 2 - GRID_W - 40;
  const left = h('div', { display: 'flex', flexDirection: 'column', width: LEFT_W, height: '100%', flexShrink: 0, marginRight: 40 }, [
    avatar
      ? h('img', { width: 112, height: 112, borderRadius: 56, border: '3px solid rgba(91,155,217,0.6)', marginTop: 24 }, undefined, { src: avatar, width: 112, height: 112 })
      : h('div', { display: 'flex', width: 112, height: 112, borderRadius: 56, background: '#2A75BB', marginTop: 24, alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 52 }, name.slice(0, 1).toUpperCase()),
    h('div', { display: 'flex', fontSize: 64, color: '#f1f5f9', lineHeight: 1.1, marginTop: 32 }, name),
    h('div', { display: 'flex', fontSize: 30, color: '#5b9bd9', marginTop: 10 }, `@${p.username}`),
    h('div', { display: 'flex', fontSize: 32, color: '#94a3b8', marginTop: 32 }, statLine),
    h('div', { display: 'flex', flexGrow: 1 }),
    h('div', { display: 'flex', fontSize: 24, color: '#475569', marginBottom: 8 }, 'J Vault · 寶可夢卡收藏'),
  ]);

  // No padding on the root: satori sizes boxes content-box, so height 100% plus
  // padding overflows the canvas. A fixed inner box is centred instead.
  const root = h(
    'div',
    {
      display: 'flex',
      width: 1200,
      height: 630,
      alignItems: 'center',
      justifyContent: 'center',
      background: 'linear-gradient(135deg, #0d1220 0%, #161d2e 60%, #1f2941 100%)',
      fontFamily: font ? 'Noto Sans TC' : 'sans-serif',
    },
    h('div', { display: 'flex', width: 1200 - PAD * 2, height: 630 - PAD * 2, alignItems: 'center' }, [left, grid]),
  );

  const img = new ImageResponse(root as never, {
    width: 1200,
    height: 630,
    fonts: font ? [{ name: 'Noto Sans TC', data: font, weight: 700, style: 'normal' }] : undefined,
  });
  return Buffer.from(await img.arrayBuffer());
}

async function sendOg(res: VercelResponse, loaded: NonNullable<Loaded>) {
  const buf = await renderOgPng(loaded);
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800');
  return res.status(200).send(buf);
}

// ---------- handler ----------

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const username = String(req.query.username ?? '').trim().toLowerCase();
  const format = String(req.query.format ?? 'json');

  const url = supabaseUrl();
  const key = serviceRoleKey();
  if (!url || !key) {
    console.error('[u] missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({ error: 'Supabase not configured' });
  }

  let loaded: Loaded;
  try {
    loaded = await load(createClient(url, key, { auth: { persistSession: false } }), username);
  } catch (e) {
    console.error('[u] load failed', e instanceof Error ? e.message : e);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(500).json({ error: 'Failed to load profile' });
  }

  if (format === 'html') return sendHtml(req, res, loaded, username);

  if (!loaded) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(404).json({ error: 'Not found' });
  }

  if (format === 'og') return sendOg(res, loaded);

  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  return res.status(200).json(loaded.profile);
}
