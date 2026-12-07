import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { Activity, TrendingUp, TrendingDown, Search, FileText, Calendar, Clock, User, X, Package, Printer } from '../components/Icons';
import { Card, Button, SimpleBarChart } from '../components/ui';
import { exportToCSV } from '../lib/exportUtils';
import { printTableReport } from '../lib/printBridge';

const TYPE_META: Record<string, { ar: string; en: string; badge: string }> = {
  purchase: {
    ar: 'شراء / توريد',
    en: 'Purchase',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700/60',
  },
  sale: {
    ar: 'بيع / فاتورة',
    en: 'Sale',
    badge: 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-700/60',
  },
  adjustment: {
    ar: 'تسوية / هالك',
    en: 'Adjustment',
    badge: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700/60',
  },
  transfer: {
    ar: 'تحويل مخزني',
    en: 'Transfer',
    badge: 'bg-violet-100 text-violet-800 border-violet-300 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-700/60',
  },
  refund: {
    ar: 'مرتجع',
    en: 'Refund',
    badge: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700/60',
  },
};

export const InventoryHistoryPage = () => {
  const { state, t, language, addToast } = useApp();
  const isAr = language === 'ar';
  const [typeFilter, setTypeFilter] = useState('');
  const [itemFilter, setItemFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [visibleCount, setVisibleCount] = useState(60);

  const activeLocationId = String(state.settings.currentLocationId || state.locations?.[0]?.id || '1');

  // فهرسة سريعة للأصناف O(1) بدلاً من البحث المتكرر داخل كل صف
  const itemMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const i of state.items || []) {
      map.set(i.id, i.nameAr || i.nameEn || i.id);
    }
    return map;
  }, [state.items]);

  const getItemName = (id: string) => itemMap.get(id) || id;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (state.inventoryHistory || [])
      .filter(h => {
        if (h.locationId && h.locationId !== 'default' && String(h.locationId) !== activeLocationId) return false;
        if (typeFilter && h.type !== typeFilter) return false;
        if (itemFilter && h.itemId !== itemFilter) return false;
        const d = new Date(h.timestamp).toISOString().split('T')[0];
        if (dateFrom && d < dateFrom) return false;
        if (dateTo && d > dateTo) return false;
        if (q) {
          const iName = (itemMap.get(h.itemId) || h.itemId || '').toLowerCase();
          const note = `${h.reason || ''} ${h.invoiceId || ''} ${h.purchaseOrderId || ''} ${h.userId || ''}`.toLowerCase();
          if (!iName.includes(q) && !note.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [state.inventoryHistory, activeLocationId, typeFilter, itemFilter, dateFrom, dateTo, searchQuery, itemMap]);

  const summary = useMemo(() => {
    let inboundVal = 0;
    let outboundVal = 0;
    let inboundQty = 0;
    let outboundQty = 0;
    for (const h of filtered) {
      if (h.quantityChange > 0) {
        inboundVal += h.totalValue || 0;
        inboundQty += h.quantityChange;
      } else {
        outboundVal += Math.abs(h.totalValue || 0);
        outboundQty += Math.abs(h.quantityChange);
      }
    }
    return {
      count: filtered.length,
      inboundVal,
      outboundVal,
      inboundQty,
      outboundQty,
      net: inboundVal - outboundVal,
    };
  }, [filtered]);

  const chartData = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const h of filtered) {
      const d = new Date(h.timestamp).toISOString().split('T')[0];
      byDate.set(d, (byDate.get(d) || 0) + h.quantityChange);
    }
    return Array.from(byDate.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-14)
      .map(([label, value]) => ({ label: label.slice(5), value }));
  }, [filtered]);

  const applyQuickRange = (range: 'today' | 'week' | 'month' | 'all') => {
    const now = new Date();
    const fmt = (d: Date) => d.toISOString().split('T')[0];
    setVisibleCount(60);
    if (range === 'all') {
      setDateFrom('');
      setDateTo('');
    } else if (range === 'today') {
      const today = fmt(now);
      setDateFrom(today);
      setDateTo(today);
    } else if (range === 'week') {
      const start = new Date(now.getTime() - 6 * 86400000);
      setDateFrom(fmt(start));
      setDateTo(fmt(now));
    } else {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      setDateFrom(fmt(start));
      setDateTo(fmt(now));
    }
  };

  const hasActiveFilters = !!(typeFilter || itemFilter || searchQuery.trim() || dateFrom || dateTo);

  const clearFilters = () => {
    setTypeFilter('');
    setItemFilter('');
    setSearchQuery('');
    setDateFrom('');
    setDateTo('');
    setVisibleCount(60);
  };

  const handleExportExcel = () => {
    const headers = isAr
      ? ['م', 'التاريخ والوقت', 'الصنف', 'نوع الحركة', 'الكمية', 'سعر الوحدة', 'إجمالي القيمة', 'السبب / المرجع', 'بواسطة']
      : ['#', 'Date & Time', 'Item', 'Movement Type', 'Qty', 'Unit Price', 'Total Value', 'Reason / Ref', 'Recorded By'];
    const rows = filtered.map((h, idx) => {
      const meta = TYPE_META[h.type];
      return [
        idx + 1,
        new Date(h.timestamp).toLocaleString(isAr ? 'ar-EG' : 'en-US'),
        getItemName(h.itemId),
        meta ? (isAr ? meta.ar : meta.en) : h.type,
        h.quantityChange,
        h.unitPrice ?? 0,
        h.totalValue ?? 0,
        h.reason || h.invoiceId || h.purchaseOrderId || '—',
        h.userId || '—',
      ];
    });
    exportToCSV(`سجل_حركات_المخزون_${new Date().toISOString().split('T')[0]}`, headers, rows);
    addToast(isAr ? 'تم تصدير سجل الحركات إلى Excel بنجاح' : 'Movement history exported to Excel', 'success');
  };

  const handlePrintHistory = () => {
    printTableReport({
      title: isAr ? 'سجل حركات المخزون' : 'Inventory Movement History',
      shopName: state.settings.shopName || 'Flare One',
      rtl: isAr,
      headers: isAr
        ? ['م', 'التاريخ والوقت', 'الصنف', 'نوع الحركة', 'الكمية', 'سعر الوحدة', 'الإجمالي', 'السبب / المرجع', 'بواسطة']
        : ['#', 'Date & Time', 'Item', 'Type', 'Qty', 'Unit Price', 'Total', 'Reason / Ref', 'User'],
      rows: filtered.map((h, idx) => {
        const meta = TYPE_META[h.type];
        return [
          idx + 1,
          new Date(h.timestamp).toLocaleString(isAr ? 'ar-EG' : 'en-US'),
          getItemName(h.itemId),
          meta ? (isAr ? meta.ar : meta.en) : h.type,
          h.quantityChange > 0 ? `+${h.quantityChange}` : String(h.quantityChange),
          h.unitPrice ?? 0,
          h.totalValue ?? 0,
          h.reason || h.invoiceId || h.purchaseOrderId || '—',
          h.userId || '—',
        ];
      }),
      summary: [
        { label: isAr ? 'إجمالي الحركات' : 'Total Movements', value: String(summary.count) },
        { label: isAr ? 'الوارد' : 'Inbound', value: `+${summary.inboundQty}` },
        { label: isAr ? 'المنصرف' : 'Outbound', value: `-${summary.outboundQty}` },
      ],
    });
  };

  return (
    <div className="space-y-5">
      {/* الترويسة الرئيسية */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-500/30 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Activity size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                {isAr ? 'سجل حركات المخزون' : t('inventory_history')}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                {summary.count} {isAr ? 'حركة' : 'records'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isAr ? 'متابعة دقيقة لكل عمليات التوريد والبيع والتسويات والهالك والمرتجعات بالفرع الحالي' : 'Track all inbound, sales, adjustments, transfers, and refunds for the active branch'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {hasActiveFilters && (
            <Button variant="secondary" onClick={clearFilters} className="text-xs py-2 px-3 flex items-center gap-1.5">
              <X size={14} />
              <span>{isAr ? 'مسح الفلاتر' : 'Clear Filters'}</span>
            </Button>
          )}
          <Button variant="secondary" onClick={handlePrintHistory} className="text-xs py-2 px-3.5 flex items-center gap-1.5 font-bold">
            <Printer size={14} className="text-primary-600 dark:text-primary-400" />
            <span>{isAr ? 'طباعة' : 'Print'}</span>
          </Button>
          <Button variant="secondary" onClick={handleExportExcel} className="text-xs py-2 px-3.5 flex items-center gap-1.5 font-bold">
            <FileText size={14} className="text-emerald-600 dark:text-emerald-400" />
            <span>{isAr ? 'تصدير Excel' : 'Export Excel'}</span>
          </Button>
        </div>
      </div>

      {/* بطاقات المؤشرات الأربع */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{isAr ? 'إجمالي الحركات' : 'Total Movements'}</p>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">{summary.count.toLocaleString('en-US')}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              +{summary.inboundQty} / -{summary.outboundQty} {isAr ? 'قطعة' : 'units'}
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-violet-500/15 border border-violet-500/25 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
            <Package size={20} />
          </div>
        </Card>

        <Card className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{t('total_inbound')}</p>
            <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
              {summary.inboundVal.toLocaleString('en-US')} <span className="text-xs font-bold">{t('egp')}</span>
            </p>
            <p className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80 mt-0.5">
              +{summary.inboundQty} {isAr ? 'وحدة مضافة' : 'units in'}
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <TrendingUp size={20} />
          </div>
        </Card>

        <Card className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{t('total_outbound')}</p>
            <p className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
              {summary.outboundVal.toLocaleString('en-US')} <span className="text-xs font-bold">{t('egp')}</span>
            </p>
            <p className="text-[11px] text-rose-600/80 dark:text-rose-400/80 mt-0.5">
              -{summary.outboundQty} {isAr ? 'وحدة منصرفة' : 'units out'}
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-rose-500/15 border border-rose-500/25 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <TrendingDown size={20} />
          </div>
        </Card>

        <Card className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{t('net_movement')}</p>
            <p className={`text-2xl font-black mt-1 tabular-nums ${summary.net >= 0 ? 'text-sky-600 dark:text-sky-400' : 'text-amber-600 dark:text-amber-400'}`}>
              {summary.net >= 0 ? '+' : ''}{summary.net.toLocaleString('en-US')} <span className="text-xs font-bold">{t('egp')}</span>
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {isAr ? 'الفرق بين الوارد والصادر' : 'Inbound minus outbound'}
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-500/25 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Activity size={20} />
          </div>
        </Card>
      </div>

      {/* شريط الفلاتر السريعة والبحث */}
      <Card className="p-4 space-y-3.5">
        {/* تبويبات نوع الحركة + اختصارات التاريخ */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => { setTypeFilter(''); setVisibleCount(60); }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                typeFilter === ''
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-emerald-500'
              }`}
            >
              {isAr ? 'الكل' : 'All'}
            </button>
            {Object.entries(TYPE_META).map(([key, meta]) => (
              <button
                key={key}
                type="button"
                onClick={() => { setTypeFilter(key); setVisibleCount(60); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  typeFilter === key
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-emerald-500'
                }`}
              >
                {isAr ? meta.ar : meta.en}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {([
              { id: 'today', label: isAr ? 'اليوم' : 'Today' },
              { id: 'week', label: isAr ? '7 أيام' : '7 Days' },
              { id: 'month', label: isAr ? 'هذا الشهر' : 'This Month' },
              { id: 'all', label: isAr ? 'الكل' : 'All' },
            ] as const).map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyQuickRange(p.id)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* صف البحث وفلتر الصنف والتواريخ */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => { setSearchQuery(e.target.value); setVisibleCount(60); }}
              placeholder={isAr ? 'بحث باسم الصنف أو السبب أو المرجع...' : 'Search item, reason, or ref...'}
              className="w-full py-2 ps-9 pe-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold outline-none focus:border-emerald-500"
            />
          </div>

          <select
            className="py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold outline-none focus:border-emerald-500 cursor-pointer"
            value={itemFilter}
            onChange={e => { setItemFilter(e.target.value); setVisibleCount(60); }}
          >
            <option value="">{isAr ? 'كل الأصناف والمنتجات' : t('all_items')}</option>
            {(state.items || []).map(i => (
              <option key={i.id} value={i.id}>{i.nameAr || i.nameEn}</option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 shrink-0">{isAr ? 'من:' : 'From:'}</span>
            <input
              type="date"
              className="w-full py-2 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold outline-none focus:border-emerald-500"
              value={dateFrom}
              onChange={e => { setDateFrom(e.target.value); setVisibleCount(60); }}
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 shrink-0">{isAr ? 'إلى:' : 'To:'}</span>
            <input
              type="date"
              className="w-full py-2 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold outline-none focus:border-emerald-500"
              value={dateTo}
              onChange={e => { setDateTo(e.target.value); setVisibleCount(60); }}
            />
          </div>
        </div>
      </Card>

      {/* رسم بياني لحركة المخزون */}
      {chartData.length > 1 && (
        <Card className="p-4">
          <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100 mb-3 flex items-center gap-2">
            <Activity size={16} className="text-sky-500" />
            <span>{isAr ? 'مؤشر حركة المخزون (آخر 14 يوماً)' : t('stock_trend')}</span>
          </h3>
          <SimpleBarChart data={chartData} color="#0ea5e9" />
        </Card>
      )}

      {/* جدول الحركات بحدود وخطوط واضحة */}
      {filtered.length === 0 ? (
        <Card className="text-center py-14 space-y-2">
          <Activity size={36} className="mx-auto text-slate-400 opacity-50" />
          <p className="text-sm font-bold text-slate-600 dark:text-slate-300">{isAr ? 'لا توجد حركات مخزون مطابقة للبحث' : t('no_history')}</p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-2 px-4 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
            >
              {isAr ? 'عرض كل الحركات' : 'Show all movements'}
            </button>
          )}
        </Card>
      ) : (
        <Card className="overflow-hidden border-[1.5px] border-slate-300 dark:border-slate-600/80 p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm border-collapse">
              <thead className="bg-slate-100 dark:bg-slate-800/95 text-slate-700 dark:text-slate-200 border-b-2 border-slate-300 dark:border-slate-600 select-none">
                <tr className="divide-x divide-slate-300/80 dark:divide-slate-700 rtl:divide-x-reverse">
                  <th className="text-right px-3.5 py-3.5 font-extrabold whitespace-nowrap">{isAr ? 'التاريخ والوقت' : t('date')}</th>
                  <th className="text-right px-3.5 py-3.5 font-extrabold">{isAr ? 'الصنف' : t('item')}</th>
                  <th className="text-center px-3 py-3.5 font-extrabold whitespace-nowrap">{isAr ? 'نوع الحركة' : t('movement_type')}</th>
                  <th className="text-center px-3 py-3.5 font-extrabold whitespace-nowrap">{isAr ? 'الكمية' : t('quantity')}</th>
                  <th className="text-center px-3 py-3.5 font-extrabold whitespace-nowrap">{isAr ? 'سعر الوحدة' : t('unit_price')}</th>
                  <th className="text-center px-3 py-3.5 font-extrabold whitespace-nowrap">{isAr ? 'إجمالي القيمة' : t('total_value')}</th>
                  <th className="text-right px-3.5 py-3.5 font-extrabold">{isAr ? 'السبب / المرجع' : t('notes')}</th>
                  <th className="text-right px-3.5 py-3.5 font-extrabold whitespace-nowrap">{isAr ? 'بواسطة' : t('recorded_by')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700/80">
                {filtered.slice(0, visibleCount).map(h => {
                  const dt = new Date(h.timestamp);
                  const meta = TYPE_META[h.type];
                  const isPositive = h.quantityChange > 0;
                  return (
                    <tr
                      key={h.id}
                      className="divide-x divide-slate-200/80 dark:divide-slate-700/60 rtl:divide-x-reverse odd:bg-transparent even:bg-slate-100/50 dark:even:bg-slate-800/35 hover:bg-emerald-50/50 dark:hover:bg-slate-700/45 transition-colors"
                    >
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5 font-mono text-[11px]">
                          <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1">
                            <Calendar size={11} className="text-slate-400 shrink-0" />
                            <span>{dt.toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}</span>
                          </span>
                          <span className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                            <Clock size={10} className="text-emerald-500 shrink-0" />
                            <span>{dt.toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
                          </span>
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 font-bold text-slate-900 dark:text-white">
                        {getItemName(h.itemId)}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border ${meta?.badge || 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'}`}>
                          {meta ? (isAr ? meta.ar : meta.en) : t(h.type)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        <span className={`inline-flex items-center justify-center min-w-[44px] px-2 py-0.5 rounded-lg font-mono font-black text-xs border ${
                          isPositive
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                        }`} dir="ltr">
                          {isPositive ? '+' : ''}{h.quantityChange}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {h.unitPrice != null ? h.unitPrice.toLocaleString('en-US') : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                        {h.totalValue != null ? `${h.totalValue.toLocaleString('en-US')} ${t('egp')}` : '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300 max-w-[220px] truncate" title={String(h.reason || h.invoiceId || h.purchaseOrderId || '—')}>
                        {h.reason || (h.invoiceId ? `${isAr ? 'فاتورة' : 'Invoice'} #${h.invoiceId}` : h.purchaseOrderId ? `${isAr ? 'أمر شراء' : 'PO'} #${h.purchaseOrderId}` : '—')}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          <User size={12} className="text-slate-400 shrink-0" />
                          <span>{h.userId || '—'}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {filtered.length > visibleCount && (
            <div className="p-3 text-center border-t border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/40">
              <button
                type="button"
                onClick={() => setVisibleCount(v => v + 60)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
              >
                {isAr
                  ? `عرض المزيد (${filtered.length - visibleCount} حركة متبقية)`
                  : `Load more (${filtered.length - visibleCount} remaining)`}
              </button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
