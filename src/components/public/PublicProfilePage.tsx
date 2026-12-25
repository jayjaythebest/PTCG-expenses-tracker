import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, GalleryHorizontal, LayoutGrid, Link2, Lock, Sparkles, Zap } from 'lucide-react';
import type { PublicCard, PublicProfile } from '../../../api/_lib/publicProfile';
import { fetchWithTimeout } from '../../lib/fetchTimeout';
import { applyFilter, EMPTY_FILTER, type PublicFilter } from '../../lib/publicFilter';
import { HoloCard } from './HoloCard';
import { PublicCardCarousel } from './PublicCardCarousel';
import { PublicCardTile } from './PublicCardTile';
import { PublicCardModal } from './PublicCardModal';
import { PublicFilters } from './PublicFilters';

// /u/<username> — the public, read-only collection page. Mounted by App.tsx
// outside AuthProvider: no session, no Supabase client. Everything it shows
// comes from /api/u, which has already dropped every private field, so there
// is nothing here to hide.

type State =
  | { kind: 'loading' }
  | { kind: 'notfound' }
  | { kind: 'error' }
  | { kind: 'ok'; profile: PublicProfile };

type View = 'grid' | 'swipe';

function ViewToggle({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  const opt = (v: View, label: string, Icon: typeof LayoutGrid) => (
    <button
      type="button"
      onClick={() => onChange(v)}
      aria-pressed={view === v}
      className={
        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-black transition-colors ' +
        (view === v ? 'bg-poke-blue text-white' : 'text-slate-400 hover:text-slate-200')
      }
    >
      <Icon className="w-4 h-4" />
      {label}
    </button>
  );
  return (
    <div className="inline-flex p-0.5 rounded-lg bg-white/5 border border-white/10">
      {opt('grid', '陳列', LayoutGrid)}
      {opt('swipe', '單張', GalleryHorizontal)}
    </div>
  );
}

const GRID = 'grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4';

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-ink pb-16">
      <header className="border-b border-white/10 bg-surface/60 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center gap-2">
          <div className="w-7 h-7 bg-poke-blue rounded-full flex items-center justify-center shadow-sm">
            <Zap className="w-4 h-4 text-white fill-white" />
          </div>
          <span className="font-black text-lg text-slate-100 tracking-tight">J Vault</span>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">{children}</main>
    </div>
  );
}

function Skeleton() {
  return (
    <Shell>
      <div className="poke-card p-5 sm:p-6 animate-pulse">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-white/10" />
          <div className="flex-1 space-y-2">
            <div className="h-5 w-40 rounded bg-white/10" />
            <div className="h-3 w-64 max-w-full rounded bg-white/5" />
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-3">
          {[0, 1, 2].map(i => <div key={i} className="h-16 rounded-xl bg-white/5" />)}
        </div>
      </div>
      <div className="h-10 rounded-lg bg-white/5 animate-pulse" />
      <div className={GRID}>
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="aspect-[63/88] rounded-xl bg-white/5 animate-pulse" />
        ))}
      </div>
    </Shell>
  );
}

function Message({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="poke-card max-w-md mx-auto mt-10 p-8 text-center">
      <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-white/5 flex items-center justify-center text-slate-400">{icon}</div>
      <h1 className="font-black text-lg text-slate-100">{title}</h1>
      <p className="mt-2 text-sm text-slate-400 leading-relaxed">{body}</p>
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
      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-black bg-white/5 border border-white/10 text-slate-200 hover:bg-white/10 transition-colors"
    >
      {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Link2 className="w-4 h-4" />}
      {copied ? '已複製' : '複製連結'}
    </button>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2.5">
      <div className="text-[11px] font-bold text-slate-500">{label}</div>
      <div className="mt-0.5 text-lg sm:text-xl font-black text-slate-100 tabular-nums">{value}</div>
    </div>
  );
}

function ProfileHeader({ p }: { p: PublicProfile }) {
  return (
    <section className="poke-card p-5 sm:p-6">
      <div className="flex items-start gap-4">
        {p.avatarUrl ? (
          <img src={p.avatarUrl} alt="" className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border-2 border-poke-accent/50 shrink-0" />
        ) : (
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-poke-blue flex items-center justify-center text-2xl font-black text-white shrink-0">
            {p.displayName.slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-black text-xl sm:text-2xl text-slate-100 truncate">{p.displayName}</h1>
              <p className="text-xs font-bold text-poke-accent">@{p.username}</p>
            </div>
            <CopyLinkButton />
          </div>
          {p.bio && <p className="mt-2 text-sm text-slate-300 leading-relaxed">{p.bio}</p>}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-3">
        <Stat label="收藏卡片" value={`${p.stats.totalCards.toLocaleString('zh-TW')} 張`} />
        <Stat label="鑑定卡" value={`${p.stats.gradedCards.toLocaleString('zh-TW')} 張`} />
        {p.stats.totalBoxes > 0 && <Stat label="整盒" value={`${p.stats.totalBoxes.toLocaleString('zh-TW')} 盒`} />}
        {p.stats.totalValueTwd != null && (
          <Stat label="市價總值" value={`NT$${p.stats.totalValueTwd.toLocaleString('zh-TW')}`} />
        )}
      </div>
    </section>
  );
}

export function PublicProfilePage({ username }: { username: string }) {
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
  const shown = useMemo(() => applyFilter(cards, filter), [cards, filter]);
  const close = useCallback(() => setOpen(null), []);

  if (state.kind === 'loading') return <Skeleton />;
  if (state.kind === 'notfound') {
    return (
      <Shell>
        <Message icon={<Lock className="w-6 h-6" />} title="此頁面未公開" body="這個收藏頁不存在，或主人目前沒有開放公開瀏覽。" />
      </Shell>
    );
  }
  if (state.kind === 'error') {
    return (
      <Shell>
        <Message icon={<Lock className="w-6 h-6" />} title="暫時無法載入" body="請稍後重新整理再試一次。" />
      </Shell>
    );
  }

  const p = state.profile;
  return (
    <Shell>
      <ProfileHeader p={p} />

      {cards.length === 0 ? (
        <Message icon={<Sparkles className="w-6 h-6" />} title="還沒有公開任何卡片" body="收藏整理中，之後再回來看看吧。" />
      ) : (
        <>
          <PublicFilters cards={cards} filter={filter} onChange={setFilter} />
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-bold text-slate-500">
              {shown.length === cards.length ? `共 ${cards.length} 項` : `顯示 ${shown.length} / ${cards.length} 項`}
            </p>
            <ViewToggle view={view} onChange={setView} />
          </div>
          {shown.length === 0 ? (
            <div className="poke-card p-8 text-center">
              <p className="text-sm text-slate-400">沒有符合條件的卡片</p>
              <button onClick={() => setFilter(EMPTY_FILTER)} className="mt-3 poke-button-secondary text-sm">清除篩選</button>
            </div>
          ) : view === 'swipe' ? (
            <PublicCardCarousel cards={shown} />
          ) : (
            <div className={GRID}>
              {shown.map(c => (
                <HoloCard key={c.id} onClick={() => setOpen(c)} label={c.name}>
                  <PublicCardTile card={c} />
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
