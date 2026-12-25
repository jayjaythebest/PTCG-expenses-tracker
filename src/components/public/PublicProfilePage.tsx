import { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, Sparkles } from 'lucide-react';
import type { PublicCard, PublicProfile } from '../../../api/_lib/publicProfile';
import { fetchWithTimeout } from '../../lib/fetchTimeout';
import { applyFilter, EMPTY_FILTER, type PublicFilter } from '../../lib/publicFilter';
import { cn } from '../../lib/utils';
import { HoloCard } from './HoloCard';
import { PublicCardCarousel } from './PublicCardCarousel';
import { CardCaption, CardFrame } from './PublicCardTile';
import { PublicCardModal } from './PublicCardModal';
import { PublicFilters } from './PublicFilters';

// /u/<username> — the public, read-only collection page. Mounted by App.tsx
// outside AuthProvider: no session, no Supabase client. Everything it shows
// comes from /api/u, which has already dropped every private field, so there
// is nothing here to hide.
//
// Unlike the dark app behind the sign-in, this page is white: a gallery
// layout (centred hero, hairline tabs, two-column grid with captions), Inter
// with Noto Sans TC, and a rainbow holo frame reserved for graded cards.

type State =
  | { kind: 'loading' }
  | { kind: 'notfound' }
  | { kind: 'error' }
  | { kind: 'ok'; profile: PublicProfile };

type View = 'grid' | 'swipe';

const GRID = 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-5 sm:gap-x-8 gap-y-9 sm:gap-y-12';
const FONT = { fontFamily: "Inter, 'Noto Sans TC', ui-sans-serif, system-ui, sans-serif" };
const PAGE_BG = '#FAF9F6';
const FONTS_HREF = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Noto+Sans+TC:wght@400;500;700&display=swap';

// The rest of the app is dark and ships no web fonts, so this page brings its
// own: the fonts load only here, and the body turns white while it is mounted
// (otherwise iOS rubber-band scrolling flashes the app's navy behind it).
function usePageChrome() {
  useEffect(() => {
    if (!document.querySelector(`link[href="${FONTS_HREF}"]`)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = FONTS_HREF;
      document.head.appendChild(link);
    }
    const prev = document.body.style.background;
    document.body.style.background = PAGE_BG;
    return () => { document.body.style.background = prev; };
  }, []);
}

function Shell({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="relative isolate min-h-screen text-neutral-900 pb-20 overflow-x-clip" style={{ ...FONT, backgroundColor: PAGE_BG }}>
      {/* Backdrop: a faint dot grid over warm off-white, and a soft wash of
          the holo frame's colours behind the hero that fades out before the
          cards start. Decoration only, behind everything. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          backgroundImage: 'radial-gradient(rgba(23,23,23,0.07) 1px, transparent 1.2px)',
          backgroundSize: '22px 22px',
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[560px] -z-10"
        style={{
          background:
            'radial-gradient(40% 55% at 22% 18%, rgba(249,168,212,0.45), transparent 70%),' +
            'radial-gradient(38% 50% at 78% 12%, rgba(125,211,252,0.45), transparent 70%),' +
            'radial-gradient(45% 45% at 55% 42%, rgba(253,230,138,0.40), transparent 70%),' +
            'radial-gradient(35% 45% at 88% 48%, rgba(196,181,253,0.35), transparent 70%)',
          maskImage: 'linear-gradient(to bottom, black 55%, transparent)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 55%, transparent)',
        }}
      />
      <header className="border-b border-neutral-900/10 bg-white/50 backdrop-blur">
        <div className="max-w-5xl mx-auto px-5 h-14 flex items-center justify-between gap-3">
          <span className="text-[13px] font-semibold tracking-[0.24em] text-neutral-900">J VAULT</span>
          {right}
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-5">{children}</main>
    </div>
  );
}

function Skeleton() {
  return (
    <Shell>
      <div className="pt-12 flex flex-col items-center animate-pulse">
        <div className="w-16 h-16 rounded-full bg-neutral-100" />
        <div className="mt-6 h-3 w-28 rounded bg-neutral-100" />
        <div className="mt-3 h-8 w-40 rounded bg-neutral-100" />
        <div className="mt-8 h-10 w-64 rounded bg-neutral-100" />
      </div>
      <div className="mt-12 h-12 border-y border-neutral-200" />
      <div className={cn(GRID, 'mt-8')}>
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i}>
            <div className="aspect-[63/88] rounded-[10px] bg-neutral-100 animate-pulse" />
            <div className="mt-3 h-3.5 w-3/4 rounded bg-neutral-100" />
            <div className="mt-1.5 h-3 w-1/2 rounded bg-neutral-100" />
          </div>
        ))}
      </div>
    </Shell>
  );
}

function Message({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="max-w-sm mx-auto mt-24 text-center">
      <div className="w-12 h-12 mx-auto mb-5 rounded-full bg-neutral-100 flex items-center justify-center text-neutral-500">{icon}</div>
      <h1 className="m-0 text-xl font-semibold text-neutral-900">{title}</h1>
      <p className="mt-2 text-sm text-neutral-500 leading-relaxed">{body}</p>
    </div>
  );
}

function CopyLinkButton() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Older in-app browsers (LINE, IG) may block the clipboard API.
      window.prompt('複製這個連結', url);
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="h-11 px-1 text-[13px] font-medium text-neutral-600 underline underline-offset-4 decoration-neutral-300 hover:text-neutral-900 hover:decoration-neutral-900"
    >
      {copied ? '已複製連結' : '複製連結'}
    </button>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="text-center min-w-0">
      <div className="text-2xl sm:text-[28px] font-semibold text-neutral-900 tabular-nums">{value}</div>
      <div className="mt-0.5 text-xs tracking-[0.12em] text-neutral-500">{label}</div>
    </div>
  );
}

function ProfileHeader({ p, setCount }: { p: PublicProfile; setCount: number }) {
  const stats = [
    { value: p.stats.totalCards.toLocaleString('zh-TW'), label: '張卡片' },
    { value: p.stats.gradedCards.toLocaleString('zh-TW'), label: '張鑑定' },
    { value: String(setCount), label: '個彈別' },
  ];
  if (p.stats.totalValueTwd != null) {
    stats.push({ value: `NT$${p.stats.totalValueTwd.toLocaleString('zh-TW')}`, label: '市價總值' });
  }
  return (
    <section className="pt-12 sm:pt-16 pb-10 sm:pb-12 text-center">
      {p.avatarUrl ? (
        <img src={p.avatarUrl} alt="" className="w-16 h-16 sm:w-20 sm:h-20 mx-auto rounded-full object-cover ring-4 ring-white shadow-[0_4px_16px_-6px_rgba(0,0,0,0.2)]" />
      ) : (
        <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto rounded-full bg-white shadow-[0_4px_16px_-6px_rgba(0,0,0,0.2)] flex items-center justify-center text-2xl font-bold text-neutral-900">
          {p.displayName.slice(0, 1).toUpperCase()}
        </div>
      )}
      <p className="mt-6 text-[11px] tracking-[0.28em] text-neutral-500">THE COLLECTION OF</p>
      <h1 className="mt-2 mb-0 text-3xl sm:text-4xl font-bold tracking-tight text-neutral-900">{p.displayName}</h1>
      <p className="mt-1 text-sm text-neutral-500">@{p.username}</p>
      {p.bio && <p className="mt-3 max-w-md mx-auto text-[15px] leading-relaxed text-neutral-600">{p.bio}</p>}
      <div className="mt-8 flex justify-center items-stretch gap-6 sm:gap-10">
        {stats.map((s, i) => (
          <div key={s.label} className="flex items-stretch gap-6 sm:gap-10">
            {i > 0 && <div className="w-px bg-neutral-900/10" aria-hidden />}
            <Stat value={s.value} label={s.label} />
          </div>
        ))}
      </div>
    </section>
  );
}

function ViewToggle({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  const opt = (v: View, label: string) => (
    <button
      type="button"
      onClick={() => onChange(v)}
      aria-pressed={view === v}
      className={cn(
        'h-8 px-3.5 rounded-full text-[13px] transition-colors',
        view === v ? 'bg-white text-neutral-900 font-semibold shadow-sm' : 'text-neutral-500 hover:text-neutral-900',
      )}
    >
      {label}
    </button>
  );
  return (
    <div className="inline-flex p-1 rounded-full bg-neutral-900/5">
      {opt('grid', '陳列')}
      {opt('swipe', '單張')}
    </div>
  );
}

export function PublicProfilePage({ username }: { username: string }) {
  usePageChrome();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [filter, setFilter] = useState<PublicFilter>(EMPTY_FILTER);
  const [open, setOpen] = useState<PublicCard | null>(null);
  const [view, setView] = useState<View>('grid');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetchWithTimeout(`/api/u?username=${encodeURIComponent(username.toLowerCase())}`);
        if (!alive) return;
        if (res.status === 404) return setState({ kind: 'notfound' });
        if (!res.ok) return setState({ kind: 'error' });
        const profile = (await res.json()) as PublicProfile;
        if (alive) setState({ kind: 'ok', profile });
      } catch {
        if (alive) setState({ kind: 'error' });
      }
    })();
    return () => { alive = false; };
  }, [username]);

  useEffect(() => {
    if (state.kind === 'ok') document.title = `${state.profile.displayName} 的寶可夢卡收藏 · J Vault`;
    if (state.kind === 'notfound') document.title = '此頁面未公開 · J Vault';
  }, [state]);

  // Newest first, as the API sends them — but cards with artwork lead, so a
  // showcase doesn't open on a row of name plates.
  const cards = useMemo(() => {
    const all = state.kind === 'ok' ? state.profile.cards : [];
    return [...all.filter(c => c.imageUrl), ...all.filter(c => !c.imageUrl)];
  }, [state]);
  const setCount = useMemo(
    () => new Set(cards.map(c => c.setName).filter(s => s && s !== '其他')).size,
    [cards],
  );
  const shown = useMemo(() => applyFilter(cards, filter), [cards, filter]);
  const close = useCallback(() => setOpen(null), []);

  if (state.kind === 'loading') return <Skeleton />;
  if (state.kind === 'notfound') {
    return (
      <Shell>
        <Message icon={<Lock className="w-5 h-5" />} title="此頁面未公開" body="這個收藏頁不存在，或主人目前沒有開放公開瀏覽。" />
      </Shell>
    );
  }
  if (state.kind === 'error') {
    return (
      <Shell>
        <Message icon={<Lock className="w-5 h-5" />} title="暫時無法載入" body="請稍後重新整理再試一次。" />
      </Shell>
    );
  }

  const p = state.profile;
  return (
    <Shell right={<CopyLinkButton />}>
      <ProfileHeader p={p} setCount={setCount} />

      {cards.length === 0 ? (
        <Message icon={<Sparkles className="w-5 h-5" />} title="還沒有公開任何卡片" body="收藏整理中，之後再回來看看吧。" />
      ) : (
        <>
          <PublicFilters cards={cards} filter={filter} onChange={setFilter} />
          <div className="mt-6 mb-6 flex items-center justify-between gap-3">
            <p className="m-0 text-[13px] text-neutral-500">
              {shown.length === cards.length ? `共 ${cards.length} 張` : `顯示 ${shown.length} / ${cards.length} 張`}
            </p>
            <ViewToggle view={view} onChange={setView} />
          </div>
          {shown.length === 0 ? (
            <div className="py-16 text-center">
              <p className="m-0 text-sm text-neutral-500">沒有符合條件的卡片</p>
              <button
                onClick={() => setFilter(EMPTY_FILTER)}
                className="mt-4 h-11 px-5 rounded-full border border-neutral-200 text-sm text-neutral-900 hover:border-neutral-400"
              >
                清除篩選
              </button>
            </div>
          ) : view === 'swipe' ? (
            <PublicCardCarousel cards={shown} />
          ) : (
            <div className={GRID}>
              {shown.map(c => (
                <HoloCard key={c.id} onClick={() => setOpen(c)} label={c.name} caption={<CardCaption card={c} />}>
                  <CardFrame card={c} />
                </HoloCard>
              ))}
            </div>
          )}
        </>
      )}

      {open && <PublicCardModal card={open} onClose={close} />}
    </Shell>
  );
}
