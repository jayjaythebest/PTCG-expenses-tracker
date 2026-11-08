import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { Flame } from 'lucide-react';
import { apiFetch } from '../lib/apiFetch';
import { relativeTime } from '../lib/utils';

// Home's 市場動態 card: a short written brief from /api/market — what releases
// next in Japan and Taiwan, how to pre-order, what's hot and why. The endpoint
// has Gemini (with Google Search) write it; when no model answers, the card
// words the raw lists itself so it still says something.

interface HotItem { rank: number; name: string; priceJpy: number | null }
interface Release { title: string; releaseDate: string }
interface TwRelease { name: string; releaseDate: string }

interface MarketData {
  brief: { text: string; sources: { title: string; url: string }[] } | null;
  hot: { singles: HotItem[]; boxes: HotItem[] };
  releases: Release[];
  twReleases: TwRelease[];
  fetchedAt: string;
}

function daysUntil(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  const now = new Date();
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
}

const md = (iso: string) => iso.slice(5).replace('-', '/');

// The same three sections the model writes, built from the lists alone.
function fallbackText(d: MarketData): string {
  const soon = (rows: { name: string; date: string }[], where: string) =>
    rows
      .filter(r => daysUntil(r.date) >= 0)
      .map(r => `- **${daysUntil(r.date)} 天後（${md(r.date)}）**${where}發售 ${r.name}`);
  const lines = [
    '### 即將發售',
    ...soon(d.releases.map(r => ({ name: r.title, date: r.releaseDate })), '日本'),
    ...soon(d.twReleases.map(r => ({ name: r.name, date: r.releaseDate })), '台灣'),
    '### 現在什麼最夯',
    ...d.hot.boxes.slice(0, 2).map(h => `- 盒裝：${h.name}${h.priceJpy ? `（¥${h.priceJpy.toLocaleString()}）` : ''}`),
    ...d.hot.singles.slice(0, 3).map(h => `- 單卡：${h.name}${h.priceJpy ? `（¥${h.priceJpy.toLocaleString()}）` : ''}`),
  ];
  return lines.join('\n');
}

// **bold** only — the prompt asks for nothing richer.
function inline(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**')
      ? <b key={i} className="font-black text-slate-100">{part.slice(2, -2)}</b>
      : <Fragment key={i}>{part}</Fragment>,
  );
}

function Brief({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (!bullets.length) return;
    blocks.push(
      <ul key={blocks.length} className="space-y-1">
        {bullets.map((b, i) => (
          <li key={i} className="flex gap-1.5">
            <span className="mt-[7px] shrink-0 w-1 h-1 rounded-full bg-poke-accent/70" />
            <span>{inline(b)}</span>
          </li>
        ))}
      </ul>,
    );
    bullets = [];
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (/^#{1,4}\s/.test(line)) {
      flush();
      blocks.push(
        <h3 key={blocks.length} className="pt-1 text-[12px] font-black text-poke-accent">
          {line.replace(/^#+\s*/, '')}
        </h3>,
      );
    } else if (/^[-*•]\s/.test(line)) {
      bullets.push(line.replace(/^[-*•]\s+/, ''));
    } else {
      flush();
      blocks.push(<p key={blocks.length}>{inline(line)}</p>);
    }
  }
  flush();
  return <div className="mt-3 space-y-2 text-[13px] leading-relaxed text-slate-300">{blocks}</div>;
}

export function MarketTrends() {
  const [data, setData] = useState<MarketData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    apiFetch('/api/market')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: MarketData) => { if (alive) setData(d); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);

  if (failed) return null;

  return (
    <div className="poke-card p-5">
      <h2 className="text-sm font-black text-slate-100 flex items-center gap-1.5">
        <Flame className="w-4 h-4 text-poke-accent" /> 市場動態
      </h2>

      {!data ? (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-slate-500">整理日本／台灣市場資訊中…</p>
          {[90, 75, 85, 60].map(w => (
            <div key={w} className="h-3 rounded bg-white/5 animate-pulse" style={{ width: `${w}%` }} />
          ))}
        </div>
      ) : (
        <>
          <Brief text={data.brief?.text ?? fallbackText(data)} />
          <p className="mt-3 text-[10px] text-slate-500">
            {data.brief ? 'AI 整理自 SNKRDUNK 排行、官方商品資訊與網路搜尋' : 'SNKRDUNK 排行與官方發售資訊'}
            {' · '}{relativeTime(data.fetchedAt)}
            {data.brief?.sources.length ? (
              <>
                {' · 來源：'}
                {data.brief.sources.slice(0, 3).map((s, i) => (
                  <Fragment key={s.url}>
                    {i > 0 && '、'}
                    <a href={s.url} target="_blank" rel="noreferrer" className="underline hover:text-slate-300">{s.title}</a>
                  </Fragment>
                ))}
              </>
            ) : null}
          </p>
        </>
      )}
    </div>
  );
}
