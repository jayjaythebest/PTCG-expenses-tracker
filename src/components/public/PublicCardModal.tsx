import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { PublicCard } from '../../../api/_lib/publicProfile';
import { cn } from '../../lib/utils';
import { EDITION_LABELS, setLabel, seriesLabel } from '../collection/constants';
import { CardStage } from './CardStage';
import { CardFrame, gradeLabel } from './PublicCardTile';

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  if (value == null || value === '') return null;
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 border-b border-neutral-100 last:border-0">
      <dt className="text-[13px] text-neutral-500 shrink-0">{label}</dt>
      <dd className="text-sm font-medium text-neutral-900 text-right break-all">{value}</dd>
    </div>
  );
}

const twd = (n: number) => `NT$${n.toLocaleString('zh-TW')}`;

export function CardDetails({ card, className }: { card: PublicCard; className?: string }) {
  return (
    <dl className={cn('m-0', className)}>
      <Row label="卡名" value={card.name} />
      <Row label="系列" value={card.series ? seriesLabel(card.series) : null} />
      <Row label="彈別" value={setLabel(card.setName)} />
      <Row label="編號" value={card.cardNumber} />
      <Row label="語言" value={EDITION_LABELS[card.edition]} />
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
  // tool bars, so a vh-capped sheet hangs off both ends of the screen.
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-neutral-900/40 backdrop-blur-sm sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={card.name}
    >
      <div
        className="w-full sm:max-w-3xl max-h-[90dvh] overflow-y-auto overscroll-contain bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl pb-[env(safe-area-inset-bottom)]"
        onClick={e => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-3 bg-white/95 backdrop-blur border-b border-neutral-100">
          <h2 className="m-0 text-base font-semibold text-neutral-900 truncate">{card.name}</h2>
          <button onClick={onClose} aria-label="關閉" className="w-11 h-11 -mr-2 flex items-center justify-center rounded-full text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-6 sm:gap-8 p-4 sm:p-6 items-start">
          <CardStage card={card}>
            <div className="mx-auto w-full max-w-[230px] sm:max-w-[260px]">
              <CardFrame card={card} eager size="lg" />
            </div>
          </CardStage>
          <CardDetails card={card} className="sm:pt-2 px-1" />
        </div>
      </div>
    </div>
  );
}
