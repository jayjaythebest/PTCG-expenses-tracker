import { useState } from 'react';
import type { PublicCard } from '../../../api/_lib/publicProfile';
import { cn } from '../../lib/utils';
import { setLabel } from '../collection/constants';

export function gradeLabel(g: NonNullable<PublicCard['grading']>): string {
  return [g.company, g.grade].filter(Boolean).join(' ');
}

// The card's stored artwork, or a name plate when there is none / it fails to
// load. The public page only ever shows stored art: the in-app fallback chain
// (GalleryImage) calls sign-in-only endpoints, which would 401 for a visitor.
// snkrdunk's background-removed shots park the card in the middle of a
// transparent canvas, in one of two fixed layouts (card 610px tall on 1000×730,
// 800px on 1000×1000), so next to edge-to-edge art they render at about half
// size. A fixed zoom per layout makes the card fill the frame; the zoom runs a
// hair over so the card's own width (428–441px / 564–574px) still reaches both
// edges. The canvas is cross-origin, so trimming it client-side isn't an option.
const PADDED = 'cdn.snkrdunk.com/upload_bg_removed/';
function paddedZoom(img: HTMLImageElement): number | null {
  if (!img.currentSrc.includes(PADDED) || !img.naturalHeight) return null;
  const ratio = img.naturalWidth / img.naturalHeight;
  if (Math.abs(ratio - 1000 / 730) < 0.03) return 1.22;
  if (Math.abs(ratio - 1) < 0.03) return 1.27;
  return null;
}

export function CardArt({ card, className, eager = false }: { card: PublicCard; className?: string; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  if (card.imageUrl && !failed) {
    return (
      <img
        src={card.imageUrl}
        alt={card.name}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        onLoad={e => {
          setZoom(paddedZoom(e.currentTarget));
          setLoaded(true);
        }}
        onError={() => setFailed(true)}
        style={zoom ? { transform: `scale(${zoom})` } : undefined}
        className={cn(
          'w-full h-full object-cover transition-opacity duration-300',
          loaded ? 'opacity-100' : 'opacity-0',
          className,
        )}
      />
    );
  }
  return (
    <div className={cn('w-full h-full flex flex-col items-center justify-center gap-1 p-3 text-center bg-neutral-100', className)}>
      <span className="text-xs font-semibold text-neutral-700 line-clamp-3">{card.name}</span>
      <span className="text-[11px] text-neutral-500 line-clamp-2">{setLabel(card.setName)}</span>
    </div>
  );
}

// The card itself, framed. A graded card gets the rainbow holo frame with its
// grade on a white pill hanging off the bottom edge; any other card sits on a
// soft drop shadow. `size` scales the pill for the modal / swipe view.
export function CardFrame({ card, eager, size = 'sm' }: { card: PublicCard; eager?: boolean; size?: 'sm' | 'lg' }) {
  const art = (
    <div className={cn('relative aspect-[63/88] overflow-hidden bg-neutral-100', card.grading ? 'rounded-[9px]' : 'rounded-[10px]')}>
      <CardArt card={card} eager={eager} />
      {card.quantity > 1 && (
        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-white/90 text-[11px] font-semibold text-neutral-900 shadow-sm">
          ×{card.quantity}
        </span>
      )}
    </div>
  );
  if (!card.grading) {
    return <div className="rounded-[10px] shadow-[0_12px_24px_-12px_rgba(0,0,0,0.35)]">{art}</div>;
  }
  return (
    <div className={cn('holo-frame relative rounded-xl shadow-[0_8px_20px_-8px_rgba(99,102,241,0.55)]', size === 'lg' ? 'p-1' : 'p-[3px]')}>
      {art}
      <span
        className={cn(
          'absolute left-1/2 -translate-x-1/2 rounded-full bg-white font-extrabold whitespace-nowrap shadow-[0_2px_8px_rgba(0,0,0,0.18)]',
          size === 'lg' ? '-bottom-3 px-3 py-1 text-xs' : '-bottom-2.5 px-2 py-0.5 text-[10px]',
          card.grading.company === 'PSA' ? 'text-red-600' : 'text-neutral-900',
        )}
      >
        {gradeLabel(card.grading)}
      </span>
    </div>
  );
}

// Name and set · rarity under a grid tile. A graded card's pill hangs below
// its frame, so its caption starts lower.
export function CardCaption({ card }: { card: PublicCard }) {
  const sub = [setLabel(card.setName), card.rarity].filter(Boolean).join(' · ');
  return (
    <div className={cn('text-left', card.grading ? 'mt-5' : 'mt-3')}>
      <p className="m-0 text-sm font-medium text-neutral-900 truncate">{card.name}</p>
      {sub && <p className="m-0 mt-0.5 text-xs text-neutral-500 truncate">{sub}</p>}
    </div>
  );
}
