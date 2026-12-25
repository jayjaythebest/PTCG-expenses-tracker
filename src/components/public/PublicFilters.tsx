import { useMemo } from 'react';
import { Search, X } from 'lucide-react';
import type { PublicCard } from '../../../api/_lib/publicProfile';
import { cn } from '../../lib/utils';
import { facetValues, type FilterMode, type PublicFilter } from '../../lib/publicFilter';
import { EDITION_LABELS, RARITY_OPTIONS, setLabel } from '../collection/constants';
import { byReleaseDesc, PTCG_PRODUCTS } from '../../data/ptcg-products';

// Newest set first; names outside the catalog (其他, promos) trail, by count.
const SET_ORDER = [...PTCG_PRODUCTS].sort(byReleaseDesc).map(p => p.name);
import type { CardEdition } from '../../types';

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
        'shrink-0 px-3 py-1.5 rounded-full text-xs font-black border transition-colors whitespace-nowrap',
        active
          ? 'bg-poke-blue border-poke-blue text-white'
          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10',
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
    <div className="space-y-3">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
        <input
          type="search"
          value={filter.q}
          onChange={e => onChange({ ...filter, q: e.target.value })}
          placeholder="搜尋卡名"
          aria-label="搜尋卡名"
          className="poke-input pl-9! pr-9! text-base sm:text-sm"
        />
        {filter.q && (
          <button
            type="button"
            onClick={() => onChange({ ...filter, q: '' })}
            aria-label="清除搜尋"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-500 hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 [scrollbar-width:none]">
        {MODES.map(m => (
          <Chip key={m.id} active={filter.mode === m.id} onClick={() => onChange({ ...filter, mode: m.id, value: '' })}>
            {m.label}
          </Chip>
        ))}
      </div>

      {facets.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap [scrollbar-width:none]">
          <Chip active={!filter.value} onClick={() => onChange({ ...filter, value: '' })}>不限</Chip>
          {facets.map(f => (
            <Chip key={f.value} active={filter.value === f.value} onClick={() => onChange({ ...filter, value: f.value })}>
              {labelOf(f.value)} <span className="opacity-60">{f.count}</span>
            </Chip>
          ))}
        </div>
      )}
    </div>
  );
}
