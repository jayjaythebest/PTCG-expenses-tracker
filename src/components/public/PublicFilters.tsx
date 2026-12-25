import { useMemo } from 'react';
import { Search, X } from 'lucide-react';
import type { PublicCard } from '../../../api/_lib/publicProfile';
import { cn } from '../../lib/utils';
import { facetValues, type FilterMode, type PublicFilter } from '../../lib/publicFilter';
import { EDITION_LABELS, RARITY_OPTIONS, setLabel } from '../collection/constants';
import { byReleaseDesc, PTCG_PRODUCTS } from '../../data/ptcg-products';
import type { CardEdition } from '../../types';

// Newest set first; names outside the catalog (其他, promos) trail, by count.
const SET_ORDER = [...PTCG_PRODUCTS].sort(byReleaseDesc).map(p => p.name);

const MODES: { id: FilterMode; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'set', label: '系列' },
  { id: 'rarity', label: '稀有度' },
  { id: 'edition', label: '語言' },
  { id: 'graded', label: '鑑定卡' },
];

const EDITION_ORDER = ['ja', 'zh-tw', 'en'];

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'shrink-0 h-9 px-3.5 rounded-full text-[13px] border transition-colors whitespace-nowrap',
        active
          ? 'bg-neutral-900 border-neutral-900 text-white'
          : 'bg-white border-neutral-200 text-neutral-700 hover:border-neutral-400',
      )}
    >
      {children}
    </button>
  );
}

export function PublicFilters({ cards, filter, onChange }: {
  cards: PublicCard[];
  filter: PublicFilter;
  onChange: (f: PublicFilter) => void;
}) {
  const facets = useMemo(() => {
    if (filter.mode === 'set') return facetValues(cards, 'set', SET_ORDER);
    if (filter.mode === 'rarity') return facetValues(cards, 'rarity', RARITY_OPTIONS);
    if (filter.mode === 'edition') return facetValues(cards, 'edition', EDITION_ORDER);
    return [];
  }, [cards, filter.mode]);

  const labelOf = (v: string) =>
    filter.mode === 'set' ? setLabel(v) : filter.mode === 'edition' ? EDITION_LABELS[v as CardEdition] ?? v : v;

  return (
    <div>
      {/* Gallery-style tab row: a hairline above and below, the chosen one
          underlined. Scrolls sideways on a narrow phone. */}
      <div className="-mx-5 sm:mx-0 px-5 sm:px-0 border-y border-neutral-200 flex items-center gap-6 overflow-x-auto [scrollbar-width:none]">
        {MODES.map(m => {
          const active = filter.mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ ...filter, mode: m.id, value: '' })}
              className={cn(
                'shrink-0 h-12 text-sm border-b-[1.5px] -mb-px transition-colors',
                active ? 'border-neutral-900 text-neutral-900 font-semibold' : 'border-transparent text-neutral-500 hover:text-neutral-900',
              )}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      <div className="relative mt-5">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" aria-hidden />
        <input
          type="search"
          value={filter.q}
          onChange={e => onChange({ ...filter, q: e.target.value })}
          placeholder="搜尋卡名"
          aria-label="搜尋卡名"
          className="w-full h-11 pl-10 pr-10 rounded-full bg-neutral-100 border border-transparent text-base sm:text-sm text-neutral-900 placeholder:text-neutral-500 focus:bg-white focus:border-neutral-300 focus:outline-none transition-colors"
        />
        {filter.q && (
          <button
            type="button"
            onClick={() => onChange({ ...filter, q: '' })}
            aria-label="清除搜尋"
            className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-full text-neutral-500 hover:text-neutral-900"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {facets.length > 0 && (
        <div className="mt-4 flex gap-2 overflow-x-auto pb-1 -mx-5 px-5 sm:mx-0 sm:px-0 sm:flex-wrap [scrollbar-width:none]">
          <Chip active={!filter.value} onClick={() => onChange({ ...filter, value: '' })}>不限</Chip>
          {facets.map(f => (
            <Chip key={f.value} active={filter.value === f.value} onClick={() => onChange({ ...filter, value: f.value })}>
              {labelOf(f.value)} <span className={filter.value === f.value ? 'text-white/70' : 'text-neutral-400'}>{f.count}</span>
            </Chip>
          ))}
        </div>
      )}
    </div>
  );
}
