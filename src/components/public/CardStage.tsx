import type { ReactNode } from 'react';
import type { PublicCard } from '../../../api/_lib/publicProfile';
import { PTCG_PRODUCTS } from '../../data/ptcg-products';
import { cn } from '../../lib/utils';
import { setLabel } from '../collection/constants';

// The stage a single card stands on in the detail sheet and the swipe view:
// the card's own art blown up and blurred into a wash of its colours, the
// set's code set huge as a watermark along the bottom, and the set's name as
// a small label. Japanese sets have no official logo or key art from any
// source this app can rely on (TCGdex ships logos for English sets only),
// so the set is carried by type rather than a picture.

const CODE_BY_NAME = new Map(PTCG_PRODUCTS.map(p => [p.name, p.code]));

// As printed on the card: leading letters upper-case (m2a → M2a, sv5K → SV5K).
function printedCode(code: string): string {
  return code.replace(/^[a-z]+/i, m => m.toUpperCase());
}

export function CardStage({ card, children, active = true, className }: {
  card: PublicCard;
  children: ReactNode;
  // Off-screen slides skip the blur layer: a large blur on dozens of images
  // at once is what makes a carousel stutter.
  active?: boolean;
  className?: string;
}) {
  const code = CODE_BY_NAME.get(card.setName);
  const name = setLabel(card.setName);
  return (
    <div className={cn('relative isolate overflow-hidden rounded-3xl bg-neutral-100', className)}>
      {active && card.imageUrl && (
        <img
          src={card.imageUrl}
          alt=""
          aria-hidden
          className="absolute inset-0 -z-10 w-full h-full object-cover scale-150 blur-2xl saturate-[1.8] opacity-90"
        />
      )}
      {/* A white veil keeps the wash pastel, so it sits with the page. */}
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-white/20 via-transparent to-white/35" />
      {code && (
        <span
          aria-hidden
          className="absolute -z-10 left-1/2 -translate-x-1/2 -bottom-[0.18em] text-[clamp(7rem,30vw,11rem)] leading-none font-black tracking-tighter text-white/55 mix-blend-overlay select-none whitespace-nowrap"
        >
          {printedCode(code)}
        </span>
      )}
      {name && (
        <p className="absolute top-4 left-5 right-5 m-0 text-[11px] font-semibold tracking-[0.2em] text-neutral-900/60 truncate">
          {name}
          {code && <span className="ml-2 font-medium text-neutral-900/40">{printedCode(code)}</span>}
        </p>
      )}
      <div className="relative px-8 pt-12 pb-10">{children}</div>
    </div>
  );
}
