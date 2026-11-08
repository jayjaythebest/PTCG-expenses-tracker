import { useEffect, useState } from 'react';
import { Flame, CalendarDays, Package, Layers } from 'lucide-react';
import { apiFetch } from '../lib/apiFetch';
import { cn } from '../lib/utils';

// Home's 市場動態 card, fed by /api/market (SNKRDUNK 人気ランキング + the
// official product list). Read-only market context — nothing here touches the
// collection.

interface HotItem {
  rank: number;
  id: string;
  name: string;
  priceJpy: number | null;
  imageUrl: string | null;
  url: string;
}

interface Release {
  title: string;
  type: string;
  releaseDate: string;
  price: string;
  imageUrl: string | null;
  url: string | null;
}

interface MarketData {
  hot: { singles: HotItem[]; boxes: HotItem[] };
  releases: Release[];
}

type HotTab = 'singles' | 'boxes';

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysUntil(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  const now = new Date();
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
}

export function MarketTrends() {
  const [data, setData] = useState<MarketData | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<HotTab>('singles');

  useEffect(() => {
    let alive = true;
    apiFetch('/api/market')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: MarketData) => { if (alive) setData(d); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);

  if (failed) return null;

  const hot = data?.hot[tab] ?? [];
  const today = todayIso();

  return (
    <div className="poke-card p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-black text-slate-100 flex items-center gap-1.5">
          <Flame className="w-4 h-4 text-poke-accent" /> 市場動態
        </h2>
        <div className="flex rounded-lg bg-white/5 border border-white/10 p-0.5 text-[11px] font-black">
          {(['singles', 'boxes'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                'px-2 py-0.5 rounded-md transition-colors',
                tab === t ? 'bg-poke-accent text-slate-900' : 'text-slate-400 hover:text-slate-200',
              )}
            >
              {t === 'singles' ? '單卡' : '盒裝'}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-slate-400 mt-0.5">SNKRDUNK 人氣排行</p>

      {!data ? (
        <div className="mt-3 space-y-1.5">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-12 rounded-xl bg-white/5 animate-pulse" />
          ))}
        </div>
      ) : hot.length === 0 ? (
        <p className="mt-3 text-xs text-slate-500">暫時抓不到排行</p>
      ) : (
        <ol className="mt-3 space-y-1.5">
          {hot.map(h => (
            <li key={h.id}>
              <a
                href={h.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2.5 rounded-xl bg-white/5 border border-white/10 p-2 hover:border-white/20"
              >
                <span className={cn(
                  'shrink-0 w-4 text-center text-xs font-black',
                  h.rank <= 3 ? 'text-amber-300' : 'text-slate-500',
                )}>
                  {h.rank}
                </span>
                {h.imageUrl ? (
                  <img
                    src={h.imageUrl}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="shrink-0 w-11 h-9 object-contain"
                  />
                ) : (
                  <span className="shrink-0 w-11 h-9 rounded bg-white/5 flex items-center justify-center">
                    {tab === 'singles' ? <Layers className="w-3.5 h-3.5 text-slate-500" /> : <Package className="w-3.5 h-3.5 text-slate-500" />}
                  </span>
                )}
                <p className="min-w-0 flex-1 text-xs font-bold text-slate-100 line-clamp-2">{h.name}</p>
                <span className="shrink-0 text-xs font-black text-slate-200">
                  {h.priceJpy != null ? `¥${h.priceJpy.toLocaleString()}` : '—'}
                </span>
              </a>
            </li>
          ))}
        </ol>
      )}

      {data && data.releases.length > 0 && (
        <>
          <h3 className="mt-4 mb-1.5 text-[11px] font-black text-slate-300 flex items-center gap-1">
            <CalendarDays className="w-3.5 h-3.5 text-poke-accent" /> 新品發售（官方）
          </h3>
          <ul className="space-y-1.5">
            {data.releases.map(r => {
              const upcoming = r.releaseDate >= today;
              const left = daysUntil(r.releaseDate);
              const body = (
                <>
                  {r.imageUrl ? (
                    <img src={r.imageUrl} alt="" loading="lazy" className="shrink-0 w-11 h-11 rounded object-cover bg-white/5" />
                  ) : (
                    <span className="shrink-0 w-11 h-11 rounded bg-white/5 flex items-center justify-center">
                      <Package className="w-3.5 h-3.5 text-slate-500" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-100 truncate">{r.title}</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {r.releaseDate.replace(/-/g, '/')}{r.price ? ` · ${r.price}` : ''}
                    </p>
                  </div>
                  <span className={cn(
                    'shrink-0 text-[10px] font-black px-1.5 py-0.5 rounded-full',
                    upcoming ? 'text-amber-200 bg-amber-500/15' : 'text-slate-400 bg-white/10',
                  )}>
                    {upcoming ? (left === 0 ? '今天發售' : `${left} 天後`) : '已發售'}
                  </span>
                </>
              );
              const cls = 'flex items-center gap-2.5 rounded-xl bg-white/5 border border-white/10 p-2';
              return (
                <li key={`${r.title}-${r.releaseDate}`}>
                  {r.url ? (
                    <a href={r.url} target="_blank" rel="noreferrer" className={cn(cls, 'hover:border-white/20')}>{body}</a>
                  ) : (
                    <div className={cls}>{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
