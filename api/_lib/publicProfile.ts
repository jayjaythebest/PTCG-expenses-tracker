// THE PRIVACY BOUNDARY of the public profile page (/u/<username>).
//
// api/u.ts reads with the service-role key, which bypasses RLS, so nothing in
// the database stops a private column from reaching a visitor — this file does.
// It works by whitelist, twice:
//
//   1. selectColumns() is the only column list api/u.ts may query. Private
//      columns are never selected, so they never enter the function's memory.
//   2. toPublicCard() builds each card from named fields. It never spreads or
//      copies a row, so a column added to the SELECT by mistake still can't
//      ride along into the response.
//
// Never public, whatever the settings say: current_value (Jay's own estimate,
// the P&L baseline), notes (free text — sellers, prices, people), grading_cert
// (ties back to a submission record), owner, deleted_at, and anything from the
// expenses or acquisitions tables. Adding a field here is a privacy decision.
//
// Sealed boxes are not part of the showcase at all — singles only.

import { PTCG_PRODUCTS } from '../../src/data/ptcg-products.js';

export interface PublicSettings {
  // The collection's total AND every card's market price. They go together:
  // per-card prices alone let anyone add the total up.
  showTotalValue: boolean;
  // purchase_price per card.
  showCardCost: boolean;
}

export interface ProfileRow {
  username: string | null;
  enabled: boolean;
  display_name: string | null;
  bio: string | null;
  avatar_path: string | null;
  featured_ids: string[] | null;
  show_total_value: boolean;
  show_card_cost: boolean;
}

// Shape of a collection_items row as selectColumns() asks for it. Every field
// past the base set is optional because it is only selected when allowed.
export interface CardRow {
  id: string;
  name: string;
  set_name: string | null;
  series: string | null;
  card_number: string | null;
  rarity: string | null;
  item_type: string | null;
  edition: string | null;
  is_graded: boolean | null;
  grading_company: string | null;
  grade: string | null;
  quantity: number | null;
  acquired_date: string | null;
  image_url: string | null;
  created_at: string;
  is_public?: boolean | null;
  market_price?: number | null;
  market_price_currency?: string | null;
  purchase_price?: number | null;
}

const BASE_COLUMNS = [
  'id', 'name', 'set_name', 'series', 'card_number', 'rarity', 'item_type',
  'edition', 'is_graded', 'grading_company', 'grade', 'quantity',
  'acquired_date', 'image_url', 'created_at',
] as const;
const VALUE_COLUMNS = ['market_price', 'market_price_currency'] as const;
const COST_COLUMNS = ['purchase_price'] as const;

export function selectColumns(s: PublicSettings): string {
  return [
    ...BASE_COLUMNS,
    ...(s.showTotalValue ? VALUE_COLUMNS : []),
    ...(s.showCardCost ? COST_COLUMNS : []),
  ].join(',');
}

export type PublicEdition = 'ja' | 'zh-tw' | 'en';

export interface PublicCard {
  id: string;
  name: string;
  setName: string;
  series: string;
  cardNumber: string | null;
  rarity: string | null;
  edition: PublicEdition;
  grading: { company: string; grade: string } | null;
  quantity: number;
  acquiredDate: string | null;
  imageUrl: string | null;
  // Present only when the matching setting is on.
  marketTwd?: number;
  costTwd?: number;
}

export interface PublicProfile {
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  stats: {
    totalCards: number;  // single cards, counting copies
    gradedCards: number;
    totalValueTwd?: number;
  };
  cards: PublicCard[];
}

export function settingsOf(p: ProfileRow): PublicSettings {
  return { showTotalValue: p.show_total_value === true, showCardCost: p.show_card_cost === true };
}

const GRADERS: Record<string, string> = { psa: 'PSA', bgs: 'BGS', other: '' };

function editionOf(e: string | null): PublicEdition {
  return e === 'zh-tw' || e === 'en' ? e : 'ja';
}

function twd(amount: number, currency: string | null | undefined, rate: number): number {
  return Math.round(currency === 'TWD' ? amount : amount * rate);
}

// Rows of a Taiwanese printing often store the set's Chinese name
// (超級進化夢想ex) where Japanese ones store the catalog name (MEGAドリームex).
// It is the same set — one code, one card list — so both are folded onto the
// catalog name, and its series is filled in when the row left it blank.
const BY_NAME = new Map(PTCG_PRODUCTS.map(p => [p.name, p]));
const BY_NAME_ZH = new Map(PTCG_PRODUCTS.filter(p => p.nameZh).map(p => [p.nameZh!, p]));
export function canonicalSet(name: string, series: string): { setName: string; series: string } {
  const p = BY_NAME.get(name) ?? BY_NAME_ZH.get(name);
  return p ? { setName: p.name, series: series || p.series } : { setName: name, series };
}

export function toPublicCard(r: CardRow, s: PublicSettings, rate: number): PublicCard {
  const graded = r.is_graded === true && !!r.grade;
  const card: PublicCard = {
    id: r.id,
    name: r.name,
    ...canonicalSet(r.set_name ?? '', r.series ?? ''),
    cardNumber: r.card_number || null,
    rarity: r.rarity || null,
    edition: editionOf(r.edition),
    grading: graded ? { company: GRADERS[r.grading_company ?? ''] ?? '', grade: String(r.grade) } : null,
    quantity: Math.max(1, r.quantity ?? 1),
    acquiredDate: r.acquired_date || null,
    imageUrl: r.image_url || null,
  };
  if (s.showTotalValue && r.market_price != null) card.marketTwd = twd(r.market_price, r.market_price_currency, rate);
  // purchase_price carries no currency column; like current_value it is JPY.
  if (s.showCardCost && r.purchase_price != null) card.costTwd = twd(r.purchase_price, 'JPY', rate);
  return card;
}

// Visible cards only: a card switched to not-public is left out of the grid and
// out of every stat, so the page can't be used to infer it exists.
export function toPublicProfile(
  p: ProfileRow,
  rows: CardRow[],
  rate: number,
  avatarUrl: string | null,
): PublicProfile {
  const s = settingsOf(p);
  const cards = rows
    .filter(r => r.is_public !== false && r.item_type === 'single')
    .map(r => toPublicCard(r, s, rate));

  const stats: PublicProfile['stats'] = {
    totalCards: cards.reduce((n, c) => n + c.quantity, 0),
    gradedCards: cards.reduce((n, c) => n + (c.grading ? c.quantity : 0), 0),
  };
  // Market prices only. The in-app total falls back to current_value for
  // unpriced cards; that is a private estimate, so it never feeds this figure.
  if (s.showTotalValue) stats.totalValueTwd = cards.reduce((n, c) => n + (c.marketTwd ?? 0) * c.quantity, 0);

  return {
    username: p.username ?? '',
    displayName: p.display_name || p.username || '',
    bio: p.bio ?? '',
    avatarUrl,
    stats,
    cards,
  };
}

// Images for the share-preview collage: the featured cards in their saved order
// when there are any, topped up with the newest public cards that have art.
export function collageImages(p: ProfileRow, cards: PublicCard[], limit = 9): string[] {
  const byId = new Map(cards.map(c => [c.id, c]));
  const featured = (p.featured_ids ?? []).map(id => byId.get(id)).filter((c): c is PublicCard => !!c);
  const rest = cards.filter(c => !featured.includes(c));
  return [...featured, ...rest]
    .map(c => c.imageUrl)
    .filter((u): u is string => !!u)
    .slice(0, limit);
}

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
export function isValidUsername(u: string): boolean {
  return USERNAME_RE.test(u);
}
