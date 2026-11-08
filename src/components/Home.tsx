import { useEffect, useMemo, useState } from 'react';
import { useExpenses } from '../lib/useExpenses';
import { useCollection } from '../lib/useCollection';
import { useValueSnapshots } from '../lib/useValueSnapshots';
import { useFxRateWithMeta } from '../lib/useFxRate';
import {
  totalCurrentTwd, totalItemCount,
  gainersLosers, type MoverPeriod, type PeriodMover, type ItemChange,
} from '../lib/collectionValue';
import { usePriceHistory } from '../lib/usePriceHistory';
import { ValueChart } from './ValueChart';
import { MarketTrends } from './MarketTrends';
import { PRIMARY_OWNER, ownerOf } from '../data/collectionOwners';
import { inMonth, relativeTime } from '../lib/utils';
import { Expense } from '../types';
import {
  TrendingUp, TrendingDown, Wallet, Clock, Sparkles,
  ClipboardList, BarChart2, Star, ChevronRight, Layers, ArrowUpDown,
} from 'lucide-react';
import { cn } from '../lib/utils';

type Tab = 'record' | 'analysis' | 'collection';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

function greeting(h: number): string {
  if (h < 5) return '夜深了';
  if (h < 12) return '早安';
  if (h < 18) return '午安';
  return '晚安';
}

function nt(n: number): string {
  return `NT$${Math.round(n).toLocaleString()}`;
}

function yen(n: number): string {
  return `¥${Math.round(n).toLocaleString()}`;
}

function isExpense(e: Expense): boolean {
  return e.type === 'Expense' || !e.type;
}

export function Home({ onNavigate }: { onNavigate: (tab: Tab) => void }) {
  const { expenses } = useExpenses();
  const { items: allItems, loading: colLoading } = useCollection();
  const { snapshots, recordToday } = useValueSnapshots();
  const { points: pricePoints, recordToday: recordPrices } = usePriceHistory();
  const { rate: fxRate, updatedAt: fxUpdatedAt } = useFxRateWithMeta();

  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const dateLabel = `${now.getFullYear()} 年 ${now.getMonth() + 1} 月 ${now.getDate()} 日 · 週${WEEKDAYS[now.getDay()]}`;

  // ---- Collection value (TWD) ----
  // The account is shared with other collectors, who file cards under their own
  // tab in the collection view. This screen is the account holder's summary —
  // his value, his P&L, his movers — so everything below works off HIS cards
  // only. Folding a friend's cards in here would silently restate his net worth,
  // and worse, the snapshot written at the bottom of this block is the history
  // the value chart is drawn from.
  const items = useMemo(
    () => allItems.filter(i => ownerOf(i) === PRIMARY_OWNER),
    [allItems],
  );

  const liveTotalTwd = useMemo(() => totalCurrentTwd(items, fxRate), [items, fxRate]);
  const itemCount = useMemo(() => totalItemCount(items), [items]);
  // 漲跌榜 off the per-card daily price history. The ranking period is a toggle;
  // every row shows both windows either way.
  const [moverBy, setMoverBy] = useState<MoverPeriod>('week');
  const movers = useMemo(
    () => gainersLosers(items, pricePoints, fxRate, { by: moverBy, limit: 5 }),
    [items, pricePoints, fxRate, moverBy],
  );

  // Record/refresh today's snapshot once the live value is known, so history
  // accrues even between daily cron runs and reflects newly added cards.
  useEffect(() => {
    if (!colLoading && liveTotalTwd > 0) recordToday(liveTotalTwd, itemCount);
  }, [colLoading, liveTotalTwd, itemCount, recordToday]);

  // Same idea per card, so tomorrow's comparison has a baseline even if the
  // daily cron never ran.
  useEffect(() => {
    if (!colLoading && items.length > 0) recordPrices(items, fxRate);
  }, [colLoading, items, fxRate, recordPrices]);

  // ---- This-month expenses (¥, matching the record/analysis pages) ----
  const monthExpenses = expenses.filter(e => inMonth(e.date, thisMonth));
  const monthExpenseTotal = monthExpenses
    .filter(isExpense)
    .reduce((s, e) => s + Number(e.amount) * (e.quantity ?? 1), 0);
  const monthIncomeTotal = monthExpenses
    .filter(e => e.type === 'Income')
    .reduce((s, e) => s + Number(e.amount) * (e.quantity ?? 1), 0);
  const monthPending = monthExpenses
    .filter(e => isExpense(e) && e.paymentStatus === 'pending')
    .reduce((s, e) => s + Number(e.amount) * (e.quantity ?? 1), 0);
  const monthCount = monthExpenses.length;


  return (
    <div className="space-y-5 mb-8 max-w-lg mx-auto">
      {/* Greeting */}
      <div className="pt-1">
        <h1 className="text-2xl font-black text-slate-100">{greeting(now.getHours())}，歡迎回來 👋</h1>
        <p className="text-sm text-slate-400 mt-0.5">{dateLabel}</p>
      </div>

      {/* Collection value hero — stock-ticker style. A div, not a button: it
          holds its own controls (the range toggle, the chart's readout). */}
      <div className="rounded-2xl p-5 bg-gradient-to-br from-poke-blue to-poke-dark-blue text-white shadow-lg shadow-poke-blue/20">
        <button
          onClick={() => onNavigate('collection')}
          className="w-full flex items-center justify-between text-left hover:opacity-90"
        >
          <span className="text-xs font-black uppercase tracking-widest text-white/70 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" /> 收藏現估總值
          </span>
          <ChevronRight className="w-4 h-4 text-white/60" />
        </button>
        <p className="text-4xl font-black mt-1 tracking-tight">{nt(liveTotalTwd)}</p>

        <ValueChart
          snapshots={snapshots}
          items={items}
          liveTotalTwd={liveTotalTwd}
          itemCount={itemCount}
          fxRate={fxRate}
        />

        <div className="mt-3 pt-3 border-t border-white/15 text-xs text-white/70">
          收藏 <b className="text-white font-black">{itemCount}</b> 張
        </div>

        {/* FX rate used for TWD conversion + when it was fetched */}
        <p className="mt-2 text-[10px] text-white/50">
          JPY→TWD {fxRate.toFixed(4)}
          {fxUpdatedAt ? `（更新於 ${relativeTime(fxUpdatedAt)}）` : ''}
        </p>
      </div>

      {/* Biggest risers and fallers, from the per-card price history */}
      {movers && (movers.gainers.length > 0 || movers.losers.length > 0) && (
        <div className="poke-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-100 flex items-center gap-1.5">
              <ArrowUpDown className="w-4 h-4 text-poke-accent" /> 價值變動
            </h2>
            <div className="flex items-center gap-2">
              <div className="flex rounded-lg bg-white/5 border border-white/10 p-0.5 text-[11px] font-black">
                {(['week', 'month'] as const).map(p => (
                  <button
                    key={p}
                    onClick={() => setMoverBy(p)}
                    className={cn(
                      'px-2 py-0.5 rounded-md transition-colors',
                      moverBy === p ? 'bg-poke-accent text-slate-900' : 'text-slate-400 hover:text-slate-200',
                    )}
                  >
                    {p === 'week' ? '週' : '月'}
                  </button>
                ))}
              </div>
              <button
                onClick={() => onNavigate('collection')}
                className="text-xs font-bold text-poke-accent flex items-center gap-0.5 hover:opacity-80"
              >
                收藏庫 <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            依{moverBy === 'week' ? `近 ${movers.weekDays ?? 7} 日` : `近 ${movers.monthDays ?? 30} 日`}市價漲跌幅排序 · 右側為週 / 月變動
          </p>

          <MoverList title="漲幅 TOP 5" up rows={movers.gainers} by={moverBy} />
          <MoverList title="跌幅 TOP 5" up={false} rows={movers.losers} by={moverBy} />
        </div>
      )}

      <MarketTrends />

      {/* This-month expense summary */}
      <div className="poke-card p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-slate-100 flex items-center gap-1.5">
            <Wallet className="w-4 h-4 text-poke-accent" /> 本月支出
          </h2>
          <button
            onClick={() => onNavigate('analysis')}
            className="text-xs font-bold text-poke-accent flex items-center gap-0.5 hover:opacity-80"
          >
            看分析 <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <p className="text-3xl font-black text-slate-100 mt-1">{yen(monthExpenseTotal)}</p>
        <p className="text-xs text-slate-400 mt-0.5">本月共 {monthCount} 筆記錄</p>

        <div className="grid grid-cols-2 gap-3 mt-4">
          <div className="rounded-xl bg-poke-accent/10 border border-poke-accent/20 p-3">
            <div className="flex items-center gap-1.5 text-poke-accent mb-0.5">
              <TrendingUp className="w-3.5 h-3.5" />
              <span className="text-[10px] font-black uppercase tracking-wider">本月收入</span>
            </div>
            <p className="text-lg font-black text-poke-accent">{yen(monthIncomeTotal)}</p>
          </div>
          <div className={cn(
            'rounded-xl p-3 border',
            monthPending > 0
              ? 'bg-amber-500/10 border-amber-500/20'
              : 'bg-white/5 border-white/10',
          )}>
            <div className={cn('flex items-center gap-1.5 mb-0.5', monthPending > 0 ? 'text-amber-300' : 'text-slate-400')}>
              <Clock className="w-3.5 h-3.5" />
              <span className="text-[10px] font-black uppercase tracking-wider">待報銷</span>
            </div>
            <p className={cn('text-lg font-black', monthPending > 0 ? 'text-amber-300' : 'text-slate-400')}>
              {yen(monthPending)}
            </p>
          </div>
        </div>
      </div>

      {/* Quick actions */}
      <div>
        <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest px-1 mb-2">快速功能</h3>
        <div className="grid grid-cols-3 gap-3">
          <QuickAction icon={<ClipboardList className="w-5 h-5" />} label="記帳" onClick={() => onNavigate('record')} />
          <QuickAction icon={<BarChart2 className="w-5 h-5" />} label="支出分析" onClick={() => onNavigate('analysis')} />
          <QuickAction icon={<Star className="w-5 h-5" />} label="收藏庫" onClick={() => onNavigate('collection')} />
        </div>
      </div>

      {/* Empty-state nudge */}
      {items.length === 0 && expenses.length === 0 && (
        <div className="text-center py-6 text-slate-400 text-sm bg-surface rounded-xl border-2 border-dashed border-white/10">
          <Sparkles className="w-5 h-5 mx-auto mb-1.5 text-poke-accent" />
          還沒有任何記錄，點「記帳」或「收藏庫」開始吧！
        </div>
      )}
    </div>
  );
}

function MoverList({ title, up, rows, by }: { title: string; up: boolean; rows: PeriodMover[]; by: MoverPeriod }) {
  return (
    <div className="mt-3">
      <h3 className={cn('text-[11px] font-black mb-1.5 flex items-center gap-1', up ? 'text-emerald-400' : 'text-red-400')}>
        {up ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />} {title}
      </h3>
      {rows.length === 0 ? (
        <p className="text-xs text-slate-500 px-1">這段期間沒有{up ? '上漲' : '下跌'}的卡</p>
      ) : (
        <ol className="space-y-1.5">
          {rows.map((m, idx) => <MoverRow key={m.id} mover={m} rank={idx + 1} by={by} />)}
        </ol>
      )}
    </div>
  );
}

// Both windows side by side, the ranked one emphasised. The money amount sits
// under each percentage — the percent alone would make a ¥50 card look as
// important as a ¥5,000 one.
function MoverRow({ mover, rank, by }: { mover: PeriodMover; rank: number; by: MoverPeriod }) {
  return (
    <li className="flex items-center gap-2.5 rounded-xl bg-white/5 border border-white/10 p-2">
      <span className="shrink-0 w-4 text-center text-xs font-black text-slate-500">{rank}</span>

      {mover.imageUrl ? (
        <img
          src={mover.imageUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="shrink-0 w-8 h-11 rounded object-cover bg-white/5"
        />
      ) : (
        <span className="shrink-0 w-8 h-11 rounded bg-white/5 border border-white/10 flex items-center justify-center">
          <Layers className="w-3.5 h-3.5 text-slate-500" />
        </span>
      )}

      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-slate-100 truncate">{mover.name}</p>
        <p className="text-[11px] text-slate-400 truncate">
          {mover.setName || '未知系列'}
          {mover.quantity > 1 ? ` · ${mover.quantity} 張` : ''}
        </p>
      </div>

      <ChangeCell label="週" change={mover.week} strong={by === 'week'} />
      <ChangeCell label="月" change={mover.month} strong={by === 'month'} />
    </li>
  );
}

function ChangeCell({ label, change, strong }: { label: string; change: ItemChange | null; strong: boolean }) {
  if (!change) {
    return (
      <div className="shrink-0 w-[4.25rem] text-right">
        <p className="text-[10px] text-slate-500">{label}</p>
        <p className="text-xs font-bold text-slate-500">—</p>
      </div>
    );
  }
  const up = change.diff >= 0;
  const sign = change.diff === 0 ? '' : up ? '+' : '−';
  const color = change.diff === 0 ? 'text-slate-400' : up ? 'text-emerald-400' : 'text-red-400';
  return (
    <div className={cn('shrink-0 w-[4.25rem] text-right', !strong && 'opacity-70')}>
      <p className={cn('font-black', strong ? 'text-sm' : 'text-xs', color)}>
        {sign}{Math.abs(change.pct).toFixed(1)}%
      </p>
      <p className="text-[10px] font-bold text-slate-400">
        {label} {sign}{nt(Math.abs(change.diff))}
      </p>
    </div>
  );
}

function QuickAction({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex flex-col items-center justify-center gap-2 py-4 rounded-2xl bg-surface border border-white/10 text-slate-300 hover:border-poke-accent/50 hover:text-poke-accent active:scale-95 transition-all"
    >
      <span className="text-poke-accent">{icon}</span>
      <span className="text-xs font-black">{label}</span>
    </button>
  );
}
