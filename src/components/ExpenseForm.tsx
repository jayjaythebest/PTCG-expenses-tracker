import { useState, useRef } from 'react';
import { useExpenses } from '../lib/useExpenses';
import { ExpenseCategory, ExpenseType, PaymentStatus } from '../types';
import { PlusCircle, Loader2, Camera, X, Minus, Plus, ChevronDown, Sparkles, Wallet, Clock } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { PTCG_PRODUCTS, PtcgProduct, byReleaseDesc, taipeiToday } from '../data/ptcg-products';
import { SPECIAL_PRODUCTS } from '../data/ptcg-special-products';
import { detectPtcgSeries } from '../lib/gemini';

export function ExpenseForm() {
  const { addExpense } = useExpenses();
  const [loading, setLoading] = useState(false);
  const [type, setType] = useState<ExpenseType>('Expense');
  const [title, setTitle] = useState('');
  const [titleQuery, setTitleQuery] = useState('');
  const [showPicker, setShowPicker] = useState(false);
  const [amount, setAmount] = useState('');
  // Kept as text so the field can be blank (placeholder 1) while typing.
  const [quantityText, setQuantityText] = useState('');
  const quantity = Math.max(1, parseInt(quantityText, 10) || 1);
  const [quantityUnit, setQuantityUnit] = useState<'盒' | '包'>('盒');
  const [seriesTag, setSeriesTag] = useState('');
  const [detectingSeries, setDetectingSeries] = useState(false);
  const [category, setCategory] = useState<ExpenseCategory | 'Other'>('Card');
  const [customCategory, setCustomCategory] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('pending');
  const [notes, setNotes] = useState('');
  const [image, setImage] = useState<{ file: File; preview: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Special products first so a new release's sealed items sit at the top.
  const pickerOptions: PickerOption[] = [
    ...SPECIAL_PRODUCTS.map((p, i) => ({
      key: `special-${i}`, group: p.group, code: p.setCode, ja: p.nameJa, zh: p.nameZh,
    })),
    // Newest release first, so a set that just came out is at the top of its
    // series instead of at the bottom of a scrolled list.
    ...[...PTCG_PRODUCTS].sort(byReleaseDesc).map(p => ({
      key: `${p.code}-${p.name}`, group: p.series, code: p.code, ja: p.name, zh: p.nameZh,
      releaseJa: p.releaseJa, releaseZh: p.releaseZh,
    })),
  ];
  const today = taipeiToday();

  const q = titleQuery.toLowerCase();
  const filteredProducts = pickerOptions.filter(o =>
    q === '' ||
    [o.ja, o.zh, o.code, o.group].some(v => v?.toLowerCase().includes(q))
  );

  const grouped = filteredProducts.reduce<Record<string, PickerOption[]>>((acc, o) => {
    if (!acc[o.group]) acc[o.group] = [];
    acc[o.group].push(o);
    return acc;
  }, {});

  const uniqueCodeProducts = Array.from(
    new Map(PTCG_PRODUCTS.map(p => [p.code, p])).values()
  ).sort(byReleaseDesc);
  const codeGroups = uniqueCodeProducts.reduce<Record<string, PtcgProduct[]>>((acc, p) => {
    if (!acc[p.series]) acc[p.series] = [];
    acc[p.series].push(p);
    return acc;
  }, {});

  const selectProduct = (name: string, code: string) => {
    setTitle(name);
    setTitleQuery(name);
    setSeriesTag(code);
    setShowPicker(false);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        alert('圖片太大了，請選擇小於 5MB 的圖片');
        return;
      }
      const preview = URL.createObjectURL(file);
      setImage({ file, preview });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !amount) return;
    if (category === 'Other' && !customCategory) return;

    setLoading(true);
    try {
      await addExpense(
        {
          title,
          amount: Number(amount),
          quantity: category === 'Box' ? quantity : 1,
          quantityUnit: category === 'Box' ? quantityUnit : '個',
          seriesTag: category === 'Box' ? (seriesTag || undefined) : undefined,
          type,
          category: category === 'Other' ? customCategory : category,
          date: new Date(date).toISOString(),
          paymentStatus: type === 'Expense' ? paymentStatus : 'paid',
          notes,
        },
        image?.file,
      );
      setTitle('');
      setTitleQuery('');
      setAmount('');
      setQuantityText('');
      setSeriesTag('');
      setCustomCategory('');
      setPaymentStatus('pending');
      setNotes('');
      if (image) URL.revokeObjectURL(image.preview);
      setImage(null);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="poke-card p-5 sm:p-6 shadow-md">
      <h2 className="text-xl font-bold mb-5 flex items-center gap-2 text-slate-100">
        <PlusCircle className="w-6 h-6" />
        新增記錄
      </h2>

      {/* Type Toggle */}
      <div className="flex p-1 bg-white/5 rounded-xl mb-6">
        <button
          type="button"
          onClick={() => setType('Expense')}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg font-bold text-sm transition-all",
            type === 'Expense'
              ? "bg-surface-hi text-slate-100 shadow-sm"
              : "text-slate-400 hover:text-slate-200"
          )}
        >
          <Minus className="w-4 h-4" />
          支出
        </button>
        <button
          type="button"
          onClick={() => setType('Income')}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg font-bold text-sm transition-all",
            type === 'Income'
              ? "bg-surface-hi text-poke-accent shadow-sm"
              : "text-slate-400 hover:text-slate-200"
          )}
        >
          <Plus className="w-4 h-4" />
          收入 (賣出)
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Title — product combobox */}
        <div>
          <label className="block text-sm font-bold text-slate-300 mb-1.5">商品名稱</label>
          <div className="relative">
            <input
              type="text"
              className="poke-input text-base pr-9"
              placeholder={type === 'Expense' ? "搜尋商品或自行輸入…" : "例如：賣出 噴火龍 VMAX"}
              value={titleQuery}
              onChange={e => { setTitleQuery(e.target.value); setTitle(e.target.value); }}
              onFocus={() => setShowPicker(true)}
              onBlur={() => setTimeout(() => setShowPicker(false), 150)}
              required
            />
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />

            <AnimatePresence>
              {showPicker && filteredProducts.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.12 }}
                  className="absolute z-30 w-full mt-1 bg-surface border border-white/10 rounded-xl shadow-lg overflow-hidden max-h-64 overflow-y-auto"
                >
                  {Object.entries(grouped).map(([series, products]) => (
                    <div key={series}>
                      <div className="px-3 py-1.5 text-[10px] font-black text-slate-400 uppercase tracking-wider bg-surface-hi sticky top-0">
                        {series}
                      </div>
                      {products.map(o => (
                        <div
                          key={o.key}
                          className="px-3 py-2 flex items-center justify-between gap-2 border-b border-white/5 last:border-0"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-slate-100 truncate">{o.zh || o.ja}</div>
                            {o.zh && o.ja && o.zh !== o.ja && (
                              <div className="text-xs text-slate-400 truncate">{o.ja}</div>
                            )}
                            {(o.releaseJa || o.releaseZh) && (
                              <div className="text-[10px] text-slate-500 truncate">
                                {o.releaseJa && <>日 {releaseLabel(o.releaseJa, today)}</>}
                                {o.releaseJa && o.releaseZh && ' · '}
                                {o.releaseZh && <>繁中 {releaseLabel(o.releaseZh, today)}</>}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <span className="text-[10px] text-slate-500 font-mono mr-1">{o.code.toUpperCase()}</span>
                            {o.ja && (
                              <button
                                type="button"
                                onPointerDown={e => e.preventDefault()}
                                onClick={() => selectProduct(o.ja!, o.code)}
                                className="px-2 py-1 rounded-md text-xs font-bold border border-white/10 text-slate-300 hover:border-poke-accent hover:text-poke-accent"
                              >
                                日版
                              </button>
                            )}
                            {o.zh && (
                              <button
                                type="button"
                                onPointerDown={e => e.preventDefault()}
                                onClick={() => selectProduct(o.zh!, o.code)}
                                className="px-2 py-1 rounded-md text-xs font-bold border border-white/10 text-slate-300 hover:border-poke-accent hover:text-poke-accent"
                              >
                                繁中
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Amount */}
        <div>
          <label className="block text-sm font-bold text-slate-300 mb-1.5">
            金額 (¥){category === 'Box' ? ' — 每盒單價' : ''}
          </label>
          <input
            type="number"
            inputMode="numeric"
            className="poke-input text-base"
            placeholder="5500"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </div>

        {/* Date */}
        <div>
          <label className="block text-sm font-bold text-slate-300 mb-1.5">消費日期</label>
          <div className="flex gap-2 mb-2">
            {[
              { label: '今天', offset: 0 },
              { label: '昨天', offset: 1 },
              { label: '前天', offset: 2 },
            ].map(({ label, offset }) => {
              const d = new Date();
              d.setDate(d.getDate() - offset);
              const val = d.toISOString().split('T')[0];
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setDate(val)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-sm font-bold border-2 transition-colors',
                    date === val
                      ? 'border-poke-accent bg-poke-accent/10 text-poke-accent'
                      : 'border-white/10 text-slate-400 hover:border-white/20 hover:text-slate-200',
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <div className="relative">
            <input
              type="date"
              className="poke-input text-base"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
            {(() => {
              const today = new Date().toISOString().split('T')[0];
              if (date === today) return null;
              const diff = Math.round((new Date(today).getTime() - new Date(date).getTime()) / 86400000);
              if (diff <= 0) return null;
              return (
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-amber-400 pointer-events-none">
                  {diff} 天前
                </span>
              );
            })()}
          </div>
        </div>

        {/* Payment status — expense only */}
        {type === 'Expense' && (
          <div>
            <label className="block text-sm font-bold text-slate-300 mb-1.5">付款狀態</label>
            <div className="flex p-1 bg-white/5 rounded-xl">
              <button
                type="button"
                onClick={() => setPaymentStatus('paid')}
                className={cn(
                  'flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg font-bold text-sm transition-all',
                  paymentStatus === 'paid'
                    ? 'bg-surface-hi text-slate-100 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                )}
              >
                <Wallet className="w-4 h-4" />
                Jay 已付
              </button>
              <button
                type="button"
                onClick={() => setPaymentStatus('pending')}
                className={cn(
                  'flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg font-bold text-sm transition-all',
                  paymentStatus === 'pending'
                    ? 'bg-surface-hi text-amber-300 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                )}
              >
                <Clock className="w-4 h-4" />
                待報銷
              </button>
            </div>
          </div>
        )}

        {/* Category */}
        <div>
          <label className="block text-sm font-bold text-slate-300 mb-1.5">類別</label>
          <div className="grid grid-cols-2 gap-2">
            {[
              { value: 'Card', label: '單張卡片' },
              { value: 'Box', label: '整盒/擴充包' },
              { value: 'Tournament', label: '賽事報名費' },
              { value: 'Other', label: '其他' },
            ].map(({ value, label }) => {
              const selected = category === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    setCategory(value as ExpenseCategory | 'Other');
                    if (value !== 'Other') setCustomCategory('');
                    if (value !== 'Box') { setQuantityText(''); setQuantityUnit('盒'); }
                  }}
                  className={cn(
                    'py-2.5 px-3 rounded-lg border-2 text-sm font-bold transition-all text-center',
                    selected
                      ? 'border-poke-accent bg-poke-accent/10 text-poke-accent'
                      : 'border-white/10 bg-white/5 text-slate-400 hover:border-white/20'
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <AnimatePresence>
          {/* Quantity stepper + unit toggle — Box only */}
          {category === 'Box' && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <label className="block text-sm font-bold text-slate-300 mb-1.5">數量</label>
              <div className="flex items-center gap-3">
                {/* Unit toggle */}
                <div className="flex p-0.5 bg-white/5 rounded-lg">
                  {(['盒', '包'] as const).map(u => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setQuantityUnit(u)}
                      className={cn(
                        'px-3 py-1.5 rounded-md text-sm font-bold transition-all',
                        quantityUnit === u
                          ? 'bg-surface-hi text-slate-100 shadow-sm'
                          : 'text-slate-400 hover:text-slate-200'
                      )}
                    >
                      {u}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setQuantityText(String(Math.max(1, quantity - 1)))}
                  className="w-10 h-10 rounded-lg border border-white/10 flex items-center justify-center text-slate-300 hover:border-poke-accent hover:text-poke-accent transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="1"
                  value={quantityText}
                  onChange={e => setQuantityText(e.target.value.replace(/\D/g, ''))}
                  className="w-16 text-center text-xl font-black text-slate-100 bg-white/5 border border-white/10 rounded-lg py-1.5 focus:outline-none focus:border-poke-accent"
                />
                <button
                  type="button"
                  onClick={() => setQuantityText(String(quantity + 1))}
                  className="w-10 h-10 rounded-lg border border-white/10 flex items-center justify-center text-slate-300 hover:border-poke-accent hover:text-poke-accent transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
                {amount && quantity > 1 && (
                  <span className="text-sm text-slate-400 font-bold">
                    = ¥{(Number(amount) * quantity).toLocaleString()}
                  </span>
                )}
              </div>
              {/* Series tag */}
              <div className="mt-3">
                <label className="block text-sm font-bold text-slate-300 mb-1.5">系列/世代</label>
                <div className="flex gap-2">
                  <select
                    className="poke-input text-base flex-1"
                    value={seriesTag}
                    onChange={e => setSeriesTag(e.target.value)}
                  >
                    <option value="">— 請選擇 —</option>
                    {Object.entries(codeGroups).map(([series, products]) => (
                      <optgroup key={series} label={series}>
                        {products.map(p => (
                          <option key={p.code} value={p.code}>{p.code} {p.nameZh ? `${p.nameZh}／${p.name}` : p.name}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!title || detectingSeries}
                    onClick={async () => {
                      setDetectingSeries(true);
                      try {
                        const result = await detectPtcgSeries(title);
                        setSeriesTag(result);
                      } catch { /* ignore */ } finally {
                        setDetectingSeries(false);
                      }
                    }}
                    className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-lg bg-poke-accent/15 text-poke-accent text-sm font-bold hover:bg-poke-accent/25 transition-colors disabled:opacity-40"
                  >
                    {detectingSeries
                      ? <Loader2 className="w-4 h-4 animate-spin" />
                      : <Sparkles className="w-4 h-4" />
                    }
                    AI 判斷
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* Custom category */}
          {category === 'Other' && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <label className="block text-sm font-bold text-slate-300 mb-1.5">自定義類別</label>
              <input
                type="text"
                className="poke-input text-base"
                placeholder="例如：卡套、卡冊"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                required
              />
            </motion.div>
          )}
        </AnimatePresence>

        <div>
          <label className="block text-sm font-bold text-slate-300 mb-1.5">上傳圖片 (選填)</label>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-white/5 text-slate-300 rounded-xl hover:bg-white/10 transition-colors font-bold text-sm"
            >
              <Camera className="w-5 h-5" />
              拍照或選圖
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImageChange}
              accept="image/*"
              className="hidden"
            />
            {image && (
              <div className="relative w-12 h-12 flex-shrink-0">
                <img src={image.preview} alt="Preview" className="w-full h-full object-cover rounded-lg border-2 border-poke-accent" />
                <button
                  type="button"
                  onClick={() => { URL.revokeObjectURL(image.preview); setImage(null); }}
                  className="absolute -top-2 -right-2 bg-white/20 text-white rounded-full p-0.5 shadow-md"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className={cn(
            "w-full py-4 rounded-xl font-black text-lg shadow-lg flex items-center justify-center gap-2 transition-all active:scale-[0.98]",
            type === 'Expense' ? "bg-slate-600 text-white shadow-black/30" : "bg-poke-blue text-white shadow-poke-blue/30"
          )}
        >
          {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : `提交${type === 'Expense' ? '支出' : '收入'}`}
        </button>
      </form>
    </div>
  );
}

interface PickerOption {
  key: string;
  group: string;
  code: string;
  ja?: string;
  zh?: string;
  releaseJa?: string;
  releaseZh?: string;
}

// 2026-12-04 -> "12/4", or "12/4 上市" while it's still in the future.
function releaseLabel(date: string, today: string): string {
  const [, m, d] = date.split('-');
  const md = `${Number(m)}/${Number(d)}`;
  return date > today ? `${md} 上市` : md;
}
