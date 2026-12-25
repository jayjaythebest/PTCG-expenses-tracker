import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PublicCard } from '../../../api/_lib/publicProfile';
import { cn } from '../../lib/utils';
import { CardDetails } from './PublicCardModal';
import { CardArt, GradeBadge } from './PublicCardTile';

// 單張瀏覽: one card per screen, swiped sideways. Native scroll-snap does the
// swiping (momentum, rubber-banding, trackpads) so there is no gesture code;
// the index is read back from scrollLeft. Arrows and ←/→ cover desktop.
export function PublicCardCarousel({ cards }: { cards: PublicCard[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  // A new filter is a new list: start it from the first card.
  useEffect(() => {
    track.current?.scrollTo({ left: 0 });
    setIndex(0);
  }, [cards]);

  const go = useCallback((i: number) => {
    const el = track.current;
    if (!el) return;
    const next = Math.max(0, Math.min(cards.length - 1, i));
    el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' });
  }, [cards.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowLeft') go(index - 1);
      if (e.key === 'ArrowRight') go(index + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, index]);

  const onScroll = () => {
    const el = track.current;
    if (el && el.clientWidth) setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };

  const arrow = 'hidden sm:flex absolute top-[38%] -translate-y-1/2 z-10 w-11 h-11 items-center justify-center rounded-full bg-black/60 border border-white/10 text-slate-100 hover:bg-black/80 disabled:opacity-0 transition-opacity';

  return (
    <section aria-roledescription="carousel" aria-label="單張瀏覽">
      <p className="mb-3 text-center text-xs font-black text-slate-400 tabular-nums">
        {index + 1} / {cards.length}
        <span className="sm:hidden font-bold text-slate-600"> · 左右滑動</span>
      </p>
      <div className="relative">
        <button type="button" aria-label="上一張" className={cn(arrow, 'left-0')} disabled={index === 0} onClick={() => go(index - 1)}>
          <ChevronLeft className="w-6 h-6" />
        </button>
        <button type="button" aria-label="下一張" className={cn(arrow, 'right-0')} disabled={index >= cards.length - 1} onClick={() => go(index + 1)}>
          <ChevronRight className="w-6 h-6" />
        </button>

        <div
          ref={track}
          onScroll={onScroll}
          className="flex overflow-x-auto snap-x snap-mandatory overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {cards.map((c, i) => (
            <article
              key={c.id}
              aria-roledescription="slide"
              aria-label={`${i + 1} / ${cards.length}：${c.name}`}
              className="w-full shrink-0 snap-center snap-always px-1 sm:px-14"
            >
              <div className="max-w-3xl mx-auto grid sm:grid-cols-2 gap-5 sm:gap-8 items-start">
                {/* Height-capped so the card and the start of its details share
                    the first screen on a phone. */}
                <div className="relative mx-auto aspect-[63/88] h-[min(62dvh,calc((100vw-2.5rem)*88/63))] sm:h-auto sm:w-full rounded-2xl overflow-hidden bg-surface border border-white/10 shadow-xl shadow-black/40">
                  {/* Only the neighbours load eagerly; the rest wait until
                      they are scrolled near. */}
                  <CardArt card={c} eager={Math.abs(i - index) <= 1} />
                  {c.grading && <GradeBadge grading={c.grading} className="absolute top-2 right-2 text-xs" />}
                </div>
                <CardDetails card={c} className="poke-card px-4 py-2" />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
