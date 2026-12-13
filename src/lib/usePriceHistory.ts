import { useState, useEffect, useRef } from 'react';
import { supabase } from './supabase';
import { CollectionItem, ItemPricePoint } from '../types';
import { estValue, toTwd } from './collectionValue';
import { historySource } from './slabEstimate';

// Per-card daily price history. collection_value_snapshots tracks the collection
// TOTAL, which moves both when prices change and when cards are bought — this
// series is per card, so the home screen can say which cards actually moved.
//
// Written by the daily cron (/api/snapshot-collection) and refreshed here on
// load, both upserting on (item_id, snapshot_date). The client write matters
// because it keeps history accruing on days the cron is late or failing, and it
// captures cards added since the last cron run.

// How far back the screens ever look: the 30-day mover window plus a few days of
// slack so a missed cron day still leaves a baseline on/before the cutoff.
const WINDOW_DAYS = 35;

// PostgREST caps every response at 1000 rows. One row per card per day blows
// past that within a week (~180 cards), and the cap fails silently: ascending
// order meant only the OLDEST days came back, so "近 7 日" was measured against
// a baseline 51 days old (2026-11-08). Page through instead.
const PAGE = 1000;

function isoDaysAgo(days: number): string {
  const d = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function todayIso(): string {
  return isoDaysAgo(0);
}

function mapRow(row: Record<string, unknown>): ItemPricePoint {
  return {
    itemId:  row.item_id as string,
    date:    (row.snapshot_date as string).slice(0, 10),
    unitTwd: Number(row.unit_twd ?? 0),
    price:   Number(row.price ?? 0),
    currency: (row.currency as string | null) ?? 'JPY',
    source:  row.source as string | null,
  };
}

// The migration in supabase/collection_schema.sql may not have been run yet.
// Postgres reports an unknown table as 42P01; treat that as "feature not enabled
// yet" rather than an error worth shouting about on every page load.
function isMissingTable(code?: string): boolean {
  return code === '42P01';
}

export function usePriceHistory() {
  const [points, setPoints] = useState<ItemPricePoint[]>([]);
  const [loading, setLoading] = useState(true);
  // false once we learn the table isn't there, so the UI can explain itself.
  const [available, setAvailable] = useState(true);
  const recordedRef = useRef(false);

  async function fetchPoints() {
    const page = (from: number, count = false) =>
      supabase
        .from('collection_price_history')
        .select('item_id, snapshot_date, unit_twd, price, currency, source', count ? { count: 'exact' } : undefined)
        .gte('snapshot_date', isoDaysAgo(WINDOW_DAYS))
        // A total order, so pages neither overlap nor skip rows.
        .order('snapshot_date', { ascending: true })
        .order('item_id', { ascending: true })
        .range(from, from + PAGE - 1);

    const first = await page(0, true);
    let error = first.error;
    const rows: Record<string, unknown>[] = [...(first.data ?? [])];
    if (!error && (first.count ?? 0) > PAGE) {
      const rest = await Promise.all(
        Array.from({ length: Math.ceil((first.count ?? 0) / PAGE) - 1 }, (_, k) => page((k + 1) * PAGE)),
      );
      for (const r of rest) {
        if (r.error) { error = r.error; break; }
        rows.push(...(r.data ?? []));
      }
    }

    if (error) {
      if (isMissingTable(error.code)) {
        setAvailable(false);
      } else {
        console.error('Supabase price history error:', error);
      }
    } else {
      setPoints(rows.map(mapRow));
    }
    setLoading(false);
  }

  useEffect(() => {
    fetchPoints();
  }, []);

  // Record today's price for every priced card, once per session. Idempotent via
  // the (item_id, snapshot_date) primary key, so re-running just overwrites
  // today's row with the latest figure.
  const recordToday = async (items: CollectionItem[], rate: number) => {
    if (recordedRef.current || !available) return;
    const date = todayIso();
    const payload = items
      .map(i => ({ i, est: estValue(i) }))
      .filter((x): x is { i: CollectionItem; est: { amount: number; currency: 'JPY' | 'TWD' } } => x.est != null)
      .map(({ i, est }) => ({
        item_id: i.id,
        snapshot_date: date,
        price: est.amount,
        currency: est.currency,
        unit_twd: toTwd(est.amount, est.currency, rate),
        quantity: i.quantity,
        source: i.marketPrice != null ? historySource(i.marketPriceSource, i.marketPriceCondition) : 'estimate',
      }))
      // A zero would poison a future baseline (division by zero / fake −100%).
      .filter(r => r.unit_twd > 0);

    if (!payload.length) return;
    recordedRef.current = true;

    const { error } = await supabase
      .from('collection_price_history')
      .upsert(payload, { onConflict: 'item_id,snapshot_date' });

    if (error) {
      if (isMissingTable(error.code)) {
        setAvailable(false);
      } else {
        console.error('price history upsert failed:', error);
        recordedRef.current = false; // allow a retry on the next mount
      }
      return;
    }
    fetchPoints();
  };

  return { points, loading, available, recordToday };
}
