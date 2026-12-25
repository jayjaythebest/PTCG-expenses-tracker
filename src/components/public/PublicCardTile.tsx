import { useState } from 'react';
import type { PublicCard } from '../../../api/_lib/publicProfile';
import { cn } from '../../lib/utils';
import { setLabel } from '../collection/constants';

export function gradeLabel(g: NonNullable<PublicCard['grading']>): string {
  return [g.company, g.grade].filter(Boolean).join(' ');
}

export function GradeBadge({ grading, className }: { grading: NonNullable<PublicCard['grading']>; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-black tracking-wide shadow-md shadow-black/40',
        grading.company === 'PSA' && 'bg-red-600 text-white',
        grading.company === 'BGS' && 'bg-slate-900 text-amber-300 border border-amber-300/40',
        grading.company !== 'PSA' && grading.company !== 'BGS' && 'bg-slate-100 text-slate-900',
        className,
      )}
    >
      {gradeLabel(grading)}
    </span>
  );
}

// The card's stored artwork, or a name plate when there is none / it fails to
// load. The public page only ever shows stored art: the in-app fallback chain
// (GalleryImage) calls sign-in-only endpoints, which would 401 for a visitor.
export function CardArt({ card, className, eager = false }: { card: PublicCard; className?: string; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (card.imageUrl && !failed) {
    return (
      <img
        src={card.imageUrl}
        alt={card.name}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        onError={() => setFailed(true)}
        className={cn('w-full h-full object-contain', className)}
      />
    );
  }
  return (
    <div className={cn('w-full h-full flex flex-col items-center justify-center gap-1 p-3 text-center bg-gradient-to-br from-surface-hi to-ink', className)}>
      <span className="text-xs font-black text-slate-200 line-clamp-3">{card.name}</span>
      <span className="text-[10px] font-bold text-slate-500 line-clamp-2">{setLabel(card.setName)}</span>
    </div>
  );
}

export function PublicCardTile({ card }: { card: PublicCard }) {
  return (
    <div className="relative aspect-[63/88] rounded-xl overflow-hidden bg-surface border border-white/10 shadow-lg shadow-black/30">
      <CardArt card={card} />
      {card.grading && <GradeBadge grading={card.grading} className="absolute top-1.5 right-1.5" />}
      {card.quantity > 1 && (
        <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/70 text-[10px] font-black text-slate-100">
          ×{card.quantity}
        </span>
      )}
      {card.itemType === 'box' && (
        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/70 text-[10px] font-black text-slate-200">
          整盒
        </span>
      )}
    </div>
  );
}
