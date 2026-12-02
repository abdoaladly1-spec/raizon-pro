import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, Package, Scissors, Minus, Plus, X, Check, RefreshCw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { InventoryItem } from '../types';
import { fmtMoney } from '../lib/formatters';
import { AnimatedNumber, POS_EASE, PosSegmentedTabs } from './PosMotionPrimitives';

interface StockViewProps {
  allItems: InventoryItem[];
  lowStockItems: InventoryItem[];
  managedBranchLabel?: string;
  syncSource: 'local_pos' | 'cloud' | 'invoices';
  isSyncing: boolean;
  onSync: () => void;
  onSaveItem: (updated: InventoryItem) => Promise<void>;
}

type StockFilter = 'low' | 'all' | 'products' | 'services';

export const StockView: React.FC<StockViewProps> = ({
  allItems,
  lowStockItems,
  managedBranchLabel,
  syncSource,
  isSyncing,
  onSync,
  onSaveItem,
}) => {
  const [filter, setFilter] = useState<StockFilter>('low');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [editQty, setEditQty] = useState(0);
  const [editMin, setEditMin] = useState(3);
  const [editPrice, setEditPrice] = useState(0);
  const [editCost, setEditCost] = useState(0);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = filter === 'low' ? [...lowStockItems] : [...allItems];
    if (filter === 'products') {
      list = list.filter((it) => it.type === 'product' || it.track_stock !== false);
    } else if (filter === 'services') {
      list = list.filter((it) => it.type === 'service' || it.track_stock === false);
    }
    if (!q) return list;
    return list.filter((it) => {
      const name = (it.name_ar || it.name || it.name_en || '').toLowerCase();
      const barcode = String(it.barcode || it.sku || '').toLowerCase();
      return name.includes(q) || barcode.includes(q);
    });
  }, [allItems, lowStockItems, filter, query]);

  const inventoryMetrics = useMemo(() => {
    let units = 0;
    let retailValue = 0;
    allItems.forEach((it) => {
      const isService = it.type === 'service' || it.track_stock === false;
      if (isService) return;
      const qty = Math.max(0, Number(it.quantity ?? it.stock ?? 0));
      units += qty;
      retailValue += qty * Math.max(0, Number(it.price || 0));
    });
    return { totalSkus: allItems.length, units, retailValue };
  }, [allItems]);

  const openEditor = (item: InventoryItem) => {
    setEditing(item);
    setEditQty(Number(item.quantity ?? item.stock ?? 0));
    setEditMin(Number(item.min_stock ?? item.alert_threshold ?? 3));
    setEditPrice(Number(item.price || 0));
    setEditCost(Number(item.cost ?? item.purchase_price ?? 0));
  };

  const handleSave = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      const isService = editing.type === 'service' || editing.track_stock === false;
      const updated: InventoryItem = {
        ...editing,
        price: Math.max(0, editPrice),
        cost: Math.max(0, editCost),
        ...(isService
          ? {}
          : {
              quantity: Math.max(0, editQty),
              stock: Math.max(0, editQty),
              min_stock: Math.max(0, editMin),
              alert_threshold: Math.max(0, editMin),
            }),
      };
      await onSaveItem(updated);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const sourceLabel =
    syncSource === 'local_pos'
      ? 'متزامن لحظياً مع سيستم الكاشير المحلي والسحابة'
      : syncSource === 'cloud'
        ? 'متزامن مع سحابة الكاشير'
        : 'متزامن من فواتير سيستم الكاشير';

  return (
    <div className="space-y-5">
      {/* Header & Live Inventory Valuation Strip */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {managedBranchLabel ? `${managedBranchLabel} · ` : 'المخزن · '}
            {sourceLabel}
          </p>
          <h1 className="font-display text-2xl sm:text-[1.75rem] font-extrabold tracking-tight text-zinc-950 dark:text-white mt-0.5">
            المخزن والأصناف
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
          <span>
            الأصناف{' '}
            <strong className="font-numeric text-zinc-950 dark:text-white">
              <AnimatedNumber value={inventoryMetrics.totalSkus} />
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            قيمة المخزون{' '}
            <strong className="font-numeric text-zinc-950 dark:text-white">
              <AnimatedNumber value={inventoryMetrics.retailValue} /> ج.م
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          {lowStockItems.length > 0 ? (
            <span className="text-amber-600 dark:text-amber-400 font-bold">
              <span className="font-numeric">{lowStockItems.length}</span> نواقص
            </span>
          ) : (
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
              لا توجد نواقص
            </span>
          )}
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={onSync}
            disabled={isSyncing}
            className="min-h-[38px] px-3.5 rounded-xl border border-zinc-200/90 dark:border-white/[0.08] bg-white dark:bg-[#0B0D12] text-xs font-bold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 hover:border-[#FF5A1F]/50 hover:text-[#FF5A1F] cursor-pointer shrink-0 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-[#FF5A1F]' : ''}`} />
            <span>مزامنة</span>
          </motion.button>
        </div>
      </div>

      {/* Search & Spring-Animated Segmented Filters */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="دوّر باسم الصنف أو الكود أو الباركود..."
            className="w-full h-11 rounded-xl bg-white dark:bg-[#0B0D12] border border-zinc-200/90 dark:border-white/[0.08] pr-10 pl-4 text-sm text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-[#FF5A1F] transition-colors"
          />
        </div>

        <PosSegmentedTabs
          id="pos-stock-filter"
          options={[
            { key: 'low', label: 'النواقص', count: lowStockItems.length },
            { key: 'all', label: 'كل الأصناف' },
            { key: 'products', label: 'المنتجات' },
            { key: 'services', label: 'الخدمات' },
          ]}
          value={filter}
          onChange={(next) => setFilter(next as StockFilter)}
        />
      </div>

      {/* Items Architectural Ledger */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#0B0D12] border border-zinc-200/90 dark:border-white/[0.08] py-16 text-center px-4">
          <Package className="w-7 h-7 text-zinc-400 mx-auto mb-3" />
          <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            {query
              ? 'مفيش أصناف مطابقة للبحث'
              : filter === 'low'
                ? 'المخزن تمام ومفيش نواقص دلوقتي'
                : 'مفيش أصناف متسجلة'}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            {filter === 'low' && !query
              ? 'كل المنتجات كميتها فوق الحد الأدنى.'
              : 'جرّب تختار تبويب تاني أو تمسح كلمة البحث.'}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#0B0D12] border border-zinc-200/90 dark:border-white/[0.08] overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y divide-zinc-200/70 dark:divide-white/[0.06]">
            {filtered.map((item, idx) => {
              const isService = item.type === 'service' || item.track_stock === false;
              const qty = Number(item.quantity ?? item.stock ?? 0);
              const min = Number(item.min_stock ?? item.alert_threshold ?? 3);
              const isZero = !isService && qty <= 0;
              const isLow = !isService && qty <= min;
              const name = item.name_ar || item.name || item.name_en || 'صنف';
              const ratio = isService
                ? 100
                : Math.max(4, Math.min(100, Math.round((qty / Math.max(min * 2, 1)) * 100)));

              const statusText = isService
                ? 'خدمة صالون'
                : isZero
                  ? 'نفد من المخزن'
                  : isLow
                    ? 'قرب يخلص'
                    : 'متوفر';

              const statusColor = isService
                ? 'text-sky-600 dark:text-sky-400'
                : isZero
                  ? 'text-rose-600 dark:text-rose-400'
                  : isLow
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400';

              const barColor = isZero ? 'bg-rose-500' : isLow ? 'bg-amber-500' : 'bg-emerald-500';

              return (
                <motion.button
                  key={item.id}
                  type="button"
                  whileTap={{ scale: 0.994 }}
                  onClick={() => openEditor(item)}
                  className={`group p-4 sm:p-5 flex items-center justify-between gap-4 text-right hover:bg-zinc-50/90 dark:hover:bg-white/[0.025] transition-colors cursor-pointer ${
                    idx % 2 === 1 ? 'md:border-r md:border-zinc-200/70 md:dark:border-white/[0.06]' : ''
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-xl bg-zinc-100/90 dark:bg-[#131722] border border-zinc-200/70 dark:border-white/[0.07] flex items-center justify-center text-zinc-500 dark:text-zinc-400 group-hover:text-[#EA4E15] dark:group-hover:text-[#FF5A1F] group-hover:border-[#FF5A1F]/30 transition-colors shrink-0 mt-0.5">
                      {isService ? <Scissors className="w-4 h-4" /> : <Package className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-zinc-950 dark:text-zinc-100 truncate">
                        {name}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                        <span className={`font-semibold ${statusColor}`}>{statusText}</span>
                        {!isService && <span> · الحد الأدنى {min}</span>}
                        {item.barcode && (
                          <span dir="ltr" className="font-numeric">
                            {' '}
                            · {item.barcode}
                          </span>
                        )}
                      </p>
                      {!isService && (
                        <div className="mt-2.5 h-1.5 w-full max-w-[180px] rounded-full bg-zinc-100 dark:bg-white/[0.06] overflow-hidden">
                          <motion.div
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: ratio / 100 }}
                            transition={{ duration: 0.4, ease: POS_EASE }}
                            style={{ transformOrigin: 'right' }}
                            className={`h-full w-full rounded-full ${barColor}`}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="text-left shrink-0">
                    <p className="font-numeric text-base font-extrabold text-zinc-950 dark:text-white">
                      {isService ? '—' : qty}{' '}
                      {!isService && (
                        <span className="text-xs font-medium text-zinc-400 dark:text-zinc-500">
                          قطعة
                        </span>
                      )}
                    </p>
                    <p className="font-numeric text-xs font-semibold text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {fmtMoney(item.price)} ج.م
                    </p>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
      )}

      {/* Stock Item Editor Modal Portaled to Body (Escapes transformed container) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {editing && (
              <motion.div
                key={`stock-item-modal-${editing.id || editing.name}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                style={{ zIndex: 99999 }}
                className="fixed inset-0 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4 overscroll-contain"
                onClick={() => setEditing(null)}
              >
                <motion.div
                  initial={{ opacity: 0, y: 16, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 16, scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                  className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0B0D12] border border-zinc-200 dark:border-white/[0.1] p-5 sm:p-6 shadow-2xl text-right space-y-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-white/[0.07]">
                    <div>
                      <h3 className="text-base font-bold text-zinc-900 dark:text-white">
                        {editing.name_ar || editing.name || 'تعديل الصنف'}
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        التعديل بيتحفظ تلقائي في الكاشير المحلي والسحابة
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditing(null)}
                      className="min-w-[36px] min-h-[36px] rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                      aria-label="اقفل"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {editing.type !== 'service' && editing.track_stock !== false && (
                    <div className="space-y-4">
                      <div className="rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.07] p-4">
                        <div className="flex items-center justify-between mb-3 text-xs">
                          <span className="font-semibold text-zinc-700 dark:text-zinc-300">الكمية الموجودة في المخزن</span>
                          <span className="font-numeric text-emerald-600 dark:text-emerald-400 font-bold">
                            {editQty} قطعة
                          </span>
                        </div>
                        <div className="flex items-center justify-center gap-3">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.92 }}
                            onClick={() => setEditQty((q) => Math.max(0, q - 1))}
                            className="w-11 h-11 rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#131720] flex items-center justify-center text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.08] cursor-pointer"
                            aria-label="نقص الكمية"
                          >
                            <Minus className="w-4 h-4" />
                          </motion.button>
                          <input
                            type="number"
                            min={0}
                            value={editQty}
                            onChange={(e) => setEditQty(Math.max(0, parseInt(e.target.value, 10) || 0))}
                            className="w-24 h-11 rounded-xl bg-white dark:bg-[#0B0D12] border border-zinc-200 dark:border-white/[0.1] text-center font-numeric font-bold text-lg text-zinc-900 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                          />
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.92 }}
                            onClick={() => setEditQty((q) => q + 1)}
                            className="w-11 h-11 rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#131720] flex items-center justify-center text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.08] cursor-pointer"
                            aria-label="زود الكمية"
                          >
                            <Plus className="w-4 h-4" />
                          </motion.button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                          نبهني لما الكمية توصل لـ
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={editMin}
                          onChange={(e) => setEditMin(Math.max(0, parseInt(e.target.value, 10) || 0))}
                          className="w-full h-11 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.08] px-3.5 font-numeric text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">سعر البيع (ج.م)</label>
                      <input
                        type="number"
                        min={0}
                        value={editPrice}
                        onChange={(e) => setEditPrice(Math.max(0, parseFloat(e.target.value) || 0))}
                        className="w-full h-11 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.08] px-3.5 font-numeric text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">سعر الشراء / التكلفة (ج.م)</label>
                      <input
                        type="number"
                        min={0}
                        value={editCost}
                        onChange={(e) => setEditCost(Math.max(0, parseFloat(e.target.value) || 0))}
                        className="w-full h-11 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.08] px-3.5 font-numeric text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={saving}
                      className="min-h-[44px] rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Check className="w-4 h-4" />
                      <span>{saving ? 'بنحفظ...' : 'احفظ التعديل'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(null)}
                      className="min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#171B26] text-zinc-700 dark:text-zinc-200 text-sm font-semibold cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
};
