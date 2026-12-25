import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Globe, ImagePlus, Loader2, Search, Star } from 'lucide-react';
import { cn } from '../lib/utils';
import { useCollection } from '../lib/useCollection';
import { ownerOf, PRIMARY_OWNER } from '../data/collectionOwners';
import {
  avatarPublicUrl,
  EMPTY_PUBLIC_PROFILE,
  usePublicProfile,
  usernameProblem,
  UsernameTakenError,
  type PublicProfileSettings,
} from '../lib/usePublicProfile';

function Toggle({ checked, onChange, label, hint }: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex items-start justify-between gap-4 py-3 cursor-pointer select-none">
      <span>
        <span className="block text-sm font-bold text-slate-200">{label}</span>
        {hint && <span className="block mt-0.5 text-xs text-slate-500 leading-relaxed">{hint}</span>}
      </span>
      <span className="relative shrink-0 mt-0.5">
        <input type="checkbox" className="peer sr-only" checked={checked} onChange={e => onChange(e.target.checked)} />
        <span className="block w-10 h-6 rounded-full bg-white/10 border border-white/10 peer-checked:bg-poke-blue peer-checked:border-poke-blue transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-poke-accent" />
        <span className="absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-black text-slate-400 mb-1.5">{label}</label>
      {children}
      {error ? <p className="mt-1 text-xs font-bold text-red-400">{error}</p> : hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

// 設定 → 公開展示. Everything is saved in one go with 儲存, so a half-typed
// username never goes live.
export function Settings() {
  const { settings, loading, loadError, save, uploadAvatar, removeAvatar } = usePublicProfile();
  const { items } = useCollection();
  const [draft, setDraft] = useState<PublicProfileSettings>(EMPTY_PUBLIC_PROFILE);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pickerQ, setPickerQ] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (!loading) setDraft(settings); }, [loading, settings]);

  const set = <K extends keyof PublicProfileSettings>(k: K, v: PublicProfileSettings[K]) => {
    setDraft(d => ({ ...d, [k]: v }));
    setMsg(null);
  };

  const mine = useMemo(() => items.filter(i => ownerOf(i) === PRIMARY_OWNER), [items]);
  const publicCards = useMemo(() => mine.filter(i => i.isPublic !== false), [mine]);
  const withCost = useMemo(() => publicCards.filter(i => i.purchasePrice != null).length, [publicCards]);
  const pickable = useMemo(() => {
    const q = pickerQ.trim().toLowerCase();
    return publicCards.filter(i => i.imageUrl && (!q || i.name.toLowerCase().includes(q)));
  }, [publicCards, pickerQ]);

  const savedUrl = settings.username ? `${window.location.origin}/u/${settings.username}` : '';
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);

  const onSave = async () => {
    const problem = usernameProblem(draft.username);
    if (problem && (draft.enabled || draft.username)) {
      setUsernameError(problem);
      return;
    }
    setUsernameError(null);
    setSaving(true);
    const oldAvatar = settings.avatarPath;
    try {
      await save(draft);
      if (oldAvatar && oldAvatar !== draft.avatarPath) await removeAvatar(oldAvatar);
      setMsg({ ok: true, text: draft.enabled ? '已儲存，公開頁已開啟' : '已儲存' });
    } catch (e) {
      if (e instanceof UsernameTakenError) setUsernameError(e.message);
      else setMsg({ ok: false, text: `儲存失敗：${e instanceof Error ? e.message : ''}` });
    } finally {
      setSaving(false);
    }
  };

  const onPickAvatar = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setMsg(null);
    try {
      const path = await uploadAvatar(file);
      // A replaced-but-unsaved upload is dropped right away; the saved one waits for 儲存.
      if (draft.avatarPath && draft.avatarPath !== settings.avatarPath) await removeAvatar(draft.avatarPath);
      set('avatarPath', path);
    } catch (e) {
      setMsg({ ok: false, text: `頭像上傳失敗：${e instanceof Error ? e.message : ''}` });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const toggleFeatured = (id: string) => {
    const has = draft.featuredIds.includes(id);
    if (!has && draft.featuredIds.length >= 9) return;
    set('featuredIds', has ? draft.featuredIds.filter(x => x !== id) : [...draft.featuredIds, id]);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(savedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('複製這個連結', savedUrl);
    }
  };

  if (loading) {
    return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-poke-accent" /></div>;
  }
  if (loadError) {
    return <div className="poke-card p-6 text-sm text-red-400">讀取設定失敗：{loadError}</div>;
  }

  const avatarUrl = avatarPublicUrl(draft.avatarPath);

  return (
    <div className="space-y-6 max-w-2xl">
      <section className="poke-card p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Globe className="w-5 h-5 text-poke-accent" />
          <h2 className="font-black text-lg text-slate-100">公開展示</h2>
        </div>
        <p className="text-sm text-slate-400 leading-relaxed -mt-2">
          開啟後，任何拿到連結的人都能不用登入瀏覽你的收藏。帳目、備註、鑑定編號、自己的估價永遠不會公開；
          價格類資訊預設全部隱藏，可以在下面逐項開啟。
        </p>

        <div className="divide-y divide-white/5">
          <Toggle
            checked={draft.enabled}
            onChange={v => set('enabled', v)}
            label="啟用公開頁"
            hint="關閉後連結會顯示「此頁面未公開」。因為快取，開關變更最多約 1 分鐘後生效。"
          />
        </div>

        {savedUrl && (
          <div className="flex items-center gap-2 rounded-xl bg-white/5 border border-white/10 px-3 py-2">
            <span className={cn('text-sm font-bold truncate flex-1', settings.enabled ? 'text-slate-200' : 'text-slate-500 line-through')}>
              {savedUrl}
            </span>
            <button onClick={copy} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/5" title="複製連結">
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </button>
            {settings.enabled && (
              <a href={savedUrl} target="_blank" rel="noreferrer" className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/5" title="開啟公開頁">
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>
        )}

        <Field label="Username" hint="連結會是 /u/你的名稱。只能用英文小寫、數字和底線，3–20 字。" error={usernameError}>
          <div className="flex items-center rounded-lg bg-white/5 border border-white/10 focus-within:border-poke-accent">
            <span className="pl-3 text-sm text-slate-500">/u/</span>
            <input
              value={draft.username}
              onChange={e => { set('username', e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '')); setUsernameError(null); }}
              maxLength={20}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="flex-1 bg-transparent px-1 py-2 text-base sm:text-sm text-slate-100 focus:outline-none"
              placeholder="jay_cards"
            />
          </div>
        </Field>

        <div className="flex items-center gap-4">
          {avatarUrl ? (
            <img src={avatarUrl} alt="" className="w-16 h-16 rounded-full object-cover border border-white/10" />
          ) : (
            <div className="w-16 h-16 rounded-full bg-poke-blue flex items-center justify-center text-xl font-black text-white">
              {(draft.displayName || draft.username || '?').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="poke-button-secondary text-sm inline-flex items-center gap-1.5">
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
              {draft.avatarPath ? '更換頭像' : '上傳頭像'}
            </button>
            {draft.avatarPath && (
              <button type="button" onClick={() => set('avatarPath', null)} className="poke-button-secondary text-sm">移除</button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => onPickAvatar(e.target.files?.[0])} />
        </div>

        <Field label="顯示名稱">
          <input value={draft.displayName} onChange={e => set('displayName', e.target.value)} maxLength={40} className="poke-input text-base sm:text-sm" placeholder="Jay" />
        </Field>

        <Field label="一句話介紹" hint={`${draft.bio.length}/80`}>
          <input value={draft.bio} onChange={e => set('bio', e.target.value)} maxLength={80} className="poke-input text-base sm:text-sm" placeholder="收集 MEGA 系列 SAR 中" />
        </Field>

        <div>
          <h3 className="text-xs font-black text-slate-400 mb-1">價格資訊（預設全關）</h3>
          <div className="divide-y divide-white/5">
            <Toggle
              checked={draft.showTotalValue}
              onChange={v => set('showTotalValue', v)}
              label="市價總值與單卡市價"
              hint="兩者綁在一起：只公開單卡市價也能被加總出總值。只用自動抓取／手動填寫的市價，不含你的估價。"
            />
            <Toggle
              checked={draft.showCardCost}
              onChange={v => set('showCardCost', v)}
              label="單卡買入價"
              hint={withCost ? `${withCost} 張公開卡片有買入價。` : '目前沒有任何卡片填寫買入價，開啟也不會顯示內容。'}
            />
          </div>
        </div>
      </section>

      <section className="poke-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Star className="w-5 h-5 text-poke-accent" />
            <h2 className="font-black text-lg text-slate-100">分享預覽精選卡</h2>
          </div>
          <span className="text-xs font-bold text-slate-500">{draft.featuredIds.length}/9</span>
        </div>
        <p className="text-sm text-slate-400 -mt-2">
          貼到 LINE／Threads 時預覽圖裡的卡。沒選滿的話，用最新的卡補上。單張卡要不要公開，在卡片的編輯表單裡設定。
        </p>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input value={pickerQ} onChange={e => setPickerQ(e.target.value)} placeholder="搜尋卡名" className="poke-input pl-9! text-base sm:text-sm" />
        </div>
        <div className="grid grid-cols-5 sm:grid-cols-7 gap-2 max-h-80 overflow-y-auto pr-1">
          {pickable.map(i => {
            const idx = draft.featuredIds.indexOf(i.id);
            return (
              <button
                key={i.id}
                type="button"
                onClick={() => toggleFeatured(i.id)}
                title={i.name}
                className={cn(
                  'relative aspect-[63/88] rounded-lg overflow-hidden border bg-ink',
                  idx >= 0 ? 'border-poke-accent ring-2 ring-poke-accent' : 'border-white/10 opacity-70 hover:opacity-100',
                )}
              >
                <img src={i.imageUrl} alt={i.name} loading="lazy" className="w-full h-full object-contain" />
                {idx >= 0 && (
                  <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-poke-blue text-[10px] font-black text-white flex items-center justify-center">
                    {idx + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <div className="sticky bottom-4 flex items-center gap-3">
        <button onClick={onSave} disabled={saving || !dirty} className="poke-button-primary inline-flex items-center gap-2 shadow-lg shadow-black/40">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          儲存
        </button>
        {msg && <span className={cn('text-sm font-bold', msg.ok ? 'text-emerald-400' : 'text-red-400')}>{msg.text}</span>}
      </div>
    </div>
  );
}
