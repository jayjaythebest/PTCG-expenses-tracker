// Estimating what a graded zh-tw card is worth when no slab of its exact grade
// has sold lately — most of them, since kapaipai sees only a handful of slab
// sales a day. The figures are medians measured over kapaipai's own slab sales
// (2026-12-13: 285 sales across the 600 priciest cards), each divided by the raw
// card's median price in the surrounding 60 days.

// What a PSA 10 sells for as a multiple of the raw price. Cheap cards carry a
// much bigger multiple because grading costs the same whatever the card is.
// [raw price in TWD, multiple], interpolated between points.
const PSA10_MULTIPLE: [number, number][] = [
  [400, 5.7], [850, 3.5], [1800, 3.1], [3800, 2.5], [8000, 2.35],
];

// A grade's price relative to a PSA 10 of the same card. BGS10 had a single
// comparable sale, so it is assumed level with PSA10 rather than measured.
const GRADE_FACTOR: Record<string, number> = {
  PSA10: 1, BGS10: 1, 'BGS9.5': 0.66, CGC10: 0.65, PSA9: 0.48,
};

// How far off the estimate typically is: about half of the back-tested sales
// landed inside these bounds. Tighter when the card has slab sales of its own.
const RANGE_ANCHORED = [0.85, 1.25];
const RANGE_RAW_ONLY = [0.7, 1.2];

const ANCHOR_MAX_AGE_DAYS = 365;

export interface SlabListing {
  grade: string; // 'PSA10', 'BGS9.5' …
  price: number;
  sold: boolean;
  at: number;    // epoch ms
}

export interface SlabEstimate {
  price: number;
  low: number;
  high: number;
  raw: number;
}

function psa10Multiple(raw: number): number {
  const pts = PSA10_MULTIPLE;
  if (raw <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    if (raw > x1) continue;
    const [x0, y0] = pts[i - 1];
    const t = Math.log(raw / x0) / Math.log(x1 / x0);
    return y0 * (y1 / y0) ** t;
  }
  return pts[pts.length - 1][1];
}

function median(values: number[]): number {
  const v = [...values].sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

// Three signals, all from this card:
//  - the raw price times the usual multiple for the grade;
//  - slabs of it in ANY known grade sold within a year, scaled to this grade,
//    averaged in with the above;
//  - the cheapest unsold slab of the same or a better grade, which caps both:
//    nobody has paid that much yet.
// Null for a grade there is no factor for.
export function estimateSlab(
  raw: number,
  wantGrade: string,
  listings: SlabListing[],
  now = Date.now(),
): SlabEstimate | null {
  const factor = GRADE_FACTOR[wantGrade];
  if (!factor || !(raw > 0)) return null;

  let mid = raw * psa10Multiple(raw) * factor;
  // At or below half the raw price is a placeholder listing, not a slab price.
  const sane = listings.filter(l => GRADE_FACTOR[l.grade] && l.price > raw * 0.5);
  const anchors = sane
    .filter(l => l.sold && l.at >= now - ANCHOR_MAX_AGE_DAYS * 86_400_000)
    .map(l => (l.price / GRADE_FACTOR[l.grade]) * factor);
  if (anchors.length) mid = Math.sqrt(mid * median(anchors));

  const asks = sane
    .filter(l => !l.sold && l.price > raw && GRADE_FACTOR[l.grade] >= factor)
    .map(l => l.price);
  const cap = asks.length ? Math.min(...asks) : Infinity;

  const price = Math.min(mid, cap);
  const [lo, hi] = anchors.length ? RANGE_ANCHORED : RANGE_RAW_ONLY;
  const round = (n: number) => Math.round(n / 10) * 10;
  return {
    price: round(price),
    low: round(Math.min(mid * lo, price)),
    high: round(Math.min(mid * hi, cap)),
    raw: Math.round(raw),
  };
}

// An estimate is stored as an ordinary market price whose condition says so:
// 'BGS9.5~2050-2900@1395' is grade ~ low-high @ raw price. Keeping it in that one
// text column means every reader of the row can tell an estimate from a sale.
export function estimateCondition(grade: string, e: SlabEstimate): string {
  return `${grade}~${e.low}-${e.high}@${e.raw}`;
}

export function parseEstimateCondition(
  c: string | null | undefined,
): { grade: string; low: number; high: number; raw: number } | null {
  const m = (c ?? '').match(/^([^~]+)~(\d+)-(\d+)@(\d+)$/);
  return m ? { grade: m[1], low: Number(m[2]), high: Number(m[3]), raw: Number(m[4]) } : null;
}

// Price history keeps estimates under their own source name, so a card switching
// between a raw price, an estimate and a real sale isn't read as a price move.
const ESTIMATE_SUFFIX = '-est';

export function historySource(source: string | null | undefined, condition: string | null | undefined): string | null {
  if (!source) return null;
  return parseEstimateCondition(condition) ? `${source}${ESTIMATE_SUFFIX}` : source;
}

export const isEstimateSource = (source: string | null | undefined): boolean =>
  !!source && source.endsWith(ESTIMATE_SUFFIX);
