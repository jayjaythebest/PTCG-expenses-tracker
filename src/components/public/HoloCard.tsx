import { useRef, type ReactNode } from 'react';
import { cn } from '../../lib/utils';

// Tilt + holo sheen on hover. Pointer position is written straight into CSS
// variables on the element, so moving the mouse never re-renders React. Only
// real hover devices get it (a tap on a phone would leave a card stuck tilted),
// and it stays off for prefers-reduced-motion.
const canHover = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// `children` is the framed card, which tilts; `caption` sits under it, still.
export function HoloCard({ children, caption, className, onClick, label }: {
  children: ReactNode;
  caption?: ReactNode;
  className?: string;
  onClick: () => void;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const move = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el || e.pointerType !== 'mouse' || !canHover()) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--rx', `${(0.5 - y) * 16}deg`);
    el.style.setProperty('--ry', `${(x - 0.5) * 16}deg`);
    el.style.setProperty('--mx', `${x * 100}%`);
    el.style.setProperty('--my', `${y * 100}%`);
    el.dataset.active = 'true';
  };

  const leave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    delete el.dataset.active;
  };

  return (
    <button
      type="button"
      onClick={onClick}
      onPointerMove={move}
      onPointerLeave={leave}
      aria-label={label}
      className={cn('group block w-full text-left rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-4', className)}
    >
      <div
        ref={ref}
        className={cn(
          'relative rounded-xl transition-transform duration-200 ease-out will-change-transform',
          '[transform:perspective(800px)_rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))]',
          'data-[active=true]:[transform:perspective(800px)_rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))_scale(1.04)]',
          'data-[active=true]:z-10',
        )}
      >
        {children}
        {/* Sheen: a light spot that follows the pointer, plus a rainbow band
            blended over the art. Invisible until hovered. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity duration-200 [[data-active=true]>&]:opacity-100 mix-blend-soft-light"
          style={{
            background:
              'radial-gradient(circle at var(--mx,50%) var(--my,50%), rgba(255,255,255,0.7), rgba(255,255,255,0) 45%),' +
              'linear-gradient(115deg, rgba(255,0,128,0) 20%, rgba(255,119,0,0.3) 35%, rgba(0,255,170,0.3) 50%, rgba(0,153,255,0.3) 65%, rgba(170,0,255,0) 80%)',
            backgroundSize: '100% 100%, 200% 200%',
            backgroundPosition: 'center, var(--mx,50%) var(--my,50%)',
          }}
        />
      </div>
      {caption}
    </button>
  );
}
