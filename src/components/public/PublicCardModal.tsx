import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { PublicCard } from '../../../api/_lib/publicProfile';
import { EDITION_LABELS, ITEM_TYPE_LABELS, setLabel, seriesLabel } from '../collection/constants';
import { CardArt, GradeBadge, gradeLabel } from './PublicCardTile';

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  if (value == null || value === '') return null;
  return (
    <div className="flex items-baseline justify-between gap-3 py-2 border-b border-white/5 last:border-0">
      <dt className="text-xs font-bold text-slate-500 shrink-0">{label}</dt>
      <dd className="text-sm font-bold text-slate-200 text-right break-all">{value}</dd>
    </div>
  );
}

const twd = (n: number) => `NT$${n.toLocaleString('zh-TW')}`;

export function CardDetails({ card, className }: { card: PublicCard; className?: string }) {
  return (
    <dl className={className}>
      <Row label="卡名" value={card.name} />
      <Row label="系列" value={card.series ? seriesLabel(card.series) : null} />
      <Row label="彈別" value={setLabel(card.setName)} />
      <Row label="編號" value={card.cardNumber} />
      <Row label="語言" value={EDITION_LABELS[card.edition]} />
      <Row label="類型" value={ITEM_TYPE_LABELS[card.itemType]} />
      <Row label="稀有度" value={card.rarity} />
      <Row label="鑑定等級" value={card.grading ? gradeLabel(card.grading) : '未鑑定'} />
      <Row label="數量" value={card.quantity > 1 ? `${card.quantity} 張` : null} />
      <Row label="入手日期" value={card.acquiredDate?.replace(/-/g, '/')} />
      {card.marketTwd != null && <Row label="市價（單張）" value={twd(card.marketTwd)} />}
      {card.costTwd != null && <Row label="買入價（單張）" value={twd(card.costTwd)} />}
    </dl>
  );
}

export function PublicCardModal({ card, onClose }: { card: PublicCard; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  // dvh, not vh: on iOS Safari 100vh includes the area under the address and
  // tool bars, so a vh-capped sheet hangs off both ends of the screen. Not
  // .poke-card either — it is unlayered CSS with overflow-hidden, which beats
  // the overflow-y-auto utility and leaves the sheet unscrollable.
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={card.name}
    >
      <div
        className="w-full sm:max-w-3xl max-h-[90dvh] overflow-y-auto overscroll-contain bg-surface border border-white/10 shadow-lg shadow-black/40 rounded-t-2xl sm:rounded-2xl pb-[env(safe-area-inset-bottom)]"
        onClick={e => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 py-3 bg-surface/95 backdrop-blur border-b border-white/10">
          <h2 className="font-black text-slate-100 truncate">{card.name}</h2>
          <button onClick={onClose} aria-label="關閉" className="p-2 -mr-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/5">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-5 p-4 sm:p-6">
          <div className="relative mx-auto w-full max-w-[260px] sm:max-w-[300px] aspect-[63/88] rounded-xl overflow-hidden bg-ink border border-white/10">
            <CardArt card={card} eager />
            {card.grading && <GradeBadge grading={card.grading} className="absolute top-2 right-2 text-xs" />}
          </div>
          <CardDetails card={card} />
        </div>
      </div>
    </div>
  );
}
