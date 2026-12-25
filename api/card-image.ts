import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireUser } from './_lib/auth.js';
import { handleJpCardImage } from './_lib/jpCardImage.js';
import { handleTwCardImage } from './_lib/twCardImage.js';

// One function for both artwork proxies. They used to be api/jp-card-image.ts
// and api/tw-card-image.ts; merging them freed the Vercel Hobby function slot
// that api/u.ts (the public profile page) now uses.
//
//   GET /api/card-image?lang=ja&…     → see api/_lib/jpCardImage.ts
//   GET /api/card-image?lang=zh-tw&…  → see api/_lib/twCardImage.ts

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!(await requireUser(req, res))) return;

  const lang = String(req.query.lang ?? '');
  if (lang !== 'ja' && lang !== 'zh-tw') {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(400).json({ imageUrl: null, error: 'lang must be ja or zh-tw' });
  }

  res.setHeader('Access-Control-Allow-Origin', '*');
  // Resolved image URLs are stable — cache hard at the edge and in the browser.
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800');

  return lang === 'ja' ? handleJpCardImage(req, res) : handleTwCardImage(req, res);
}
