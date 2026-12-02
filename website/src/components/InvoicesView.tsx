import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  Receipt,
  ChevronLeft,
  Printer,
  Share2,
  X,
  CheckCircle2,
  User as UserIcon,
  Scissors,
  MapPin,
  Clock,
  Banknote,
  CreditCard,
  Wallet,
  Copy,
  SlidersHorizontal,
  Calendar,
  CalendarDays,
  Layers,
  ArrowUpDown,
  Check,
  RotateCcw,
  Building2,
  BarChart3,
  CalendarRange,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Invoice } from '../types';
import {
  fmtInvoiceDay,
  fmtMoney,
  formatPaymentMethodLabel,
  getPaymentKind,
  invoiceAmount,
  parseInvoiceDate,
  parseInvoiceItems,
} from '../lib/formatters';
import { AnimatedNumber, POS_EASE, PosSegmentedTabs } from './PosMotionPrimitives';

interface InvoicesViewProps {
  invoices: Invoice[];
  selectedInvoice: Invoice | null;
  managedBranchLabel?: string;
  salonName?: string;
  isCustomerView?: boolean;
  onSelectInvoice: (inv: Invoice | null) => void;
  onNotify: (msg: string, tone?: 'success' | 'info') => void;
}

export type PaymentFilter = 'all' | 'cash' | 'bank' | 'wallet';
export type InvoicePeriod = 'all' | 'today' | 'week' | 'month' | 'custom';
export type InvoiceSort = 'newest' | 'oldest' | 'highest' | 'lowest';

function getPaymentVisual(kind: 'cash' | 'bank' | 'wallet') {
  if (kind === 'bank') {
    return {
      label: 'إنستا / فيزا',
      icon: CreditCard,
      accentText: 'text-sky-600 dark:text-sky-400',
      surfaceBg: 'bg-sky-500/10 border-sky-500/25',
    };
  }
  if (kind === 'wallet') {
    return {
      label: 'محافظ',
      icon: Wallet,
      accentText: 'text-amber-600 dark:text-amber-400',
      surfaceBg: 'bg-amber-500/10 border-amber-500/25',
    };
  }
  return {
    label: 'كاش',
    icon: Banknote,
    accentText: 'text-emerald-600 dark:text-emerald-400',
    surfaceBg: 'bg-emerald-500/10 border-emerald-500/25',
  };
}

export const InvoicesView: React.FC<InvoicesViewProps> = ({
  invoices,
  selectedInvoice,
  managedBranchLabel,
  salonName,
  isCustomerView = false,
  onSelectInvoice,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<PaymentFilter>('all');
  const [periodFilter, setPeriodFilter] = useState<InvoicePeriod>('all');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const [sortBy, setSortBy] = useState<InvoiceSort>('newest');
  const [showFilterModal, setShowFilterModal] = useState<boolean>(false);
  const [localSelectedInvoice, setLocalSelectedInvoice] = useState<Invoice | null>(null);

  const activeInvoice = selectedInvoice ?? localSelectedInvoice;

  const handleOpenInvoice = (inv: Invoice) => {
    setLocalSelectedInvoice(inv);
    onSelectInvoice(inv);
  };

  const handleCloseInvoice = () => {
    setLocalSelectedInvoice(null);
    onSelectInvoice(null);
  };

  // --- Extract Unique Branches from Invoices ---
  const availableBranches = useMemo(() => {
    const map = new Map<string, string>();
    for (const inv of invoices) {
      const bId = inv.branch_id ? String(inv.branch_id) : '';
      const bName = inv.branch_name || (bId ? `فرع ${bId}` : '');
      if (bName) {
        map.set(bId || bName, bName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [invoices]);

  // --- Metrics for the 4 Summary Cards (Today, Week, Month, All-Time) ---
  const { todayMetrics, weekMetrics, monthMetrics, allTimeMetrics } = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = todayStart - 6 * 86400000;
    const thirtyDaysAgo = todayStart - 29 * 86400000;

    let todayCount = 0;
    let todayTotal = 0;
    let weekCount = 0;
    let weekTotal = 0;
    let monthCount = 0;
    let monthTotal = 0;
    let allCount = 0;
    let allTotal = 0;

    for (const inv of invoices) {
      const amt = invoiceAmount(inv);
      const d = parseInvoiceDate(inv);
      const time = d ? d.getTime() : 0;

      allCount += 1;
      allTotal += amt;

      if (time >= todayStart) {
        todayCount += 1;
        todayTotal += amt;
      }
      if (time >= sevenDaysAgo) {
        weekCount += 1;
        weekTotal += amt;
      }
      if (time >= thirtyDaysAgo) {
        monthCount += 1;
        monthTotal += amt;
      }
    }

    return {
      todayMetrics: { count: todayCount, total: todayTotal },
      weekMetrics: { count: weekCount, total: weekTotal },
      monthMetrics: { count: monthCount, total: monthTotal },
      allTimeMetrics: { count: allCount, total: allTotal },
    };
  }, [invoices]);

  // --- Multi-criteria Filtering & Sorting ---
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = todayStart - 6 * 86400000;
    const thirtyDaysAgo = todayStart - 29 * 86400000;

    let customStartMs = 0;
    let customEndMs = Infinity;
    if (periodFilter === 'custom') {
      if (customStartDate) {
        const parts = customStartDate.split('-');
        customStartMs = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 0, 0, 0).getTime();
      }
      if (customEndDate) {
        const parts = customEndDate.split('-');
        customEndMs = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 23, 59, 59, 999).getTime();
      }
    }

    const result = invoices.filter((inv) => {
      // 1. Payment method filter
      if (filter !== 'all' && getPaymentKind(inv.payment_method) !== filter) {
        return false;
      }

      // 2. Branch filter
      if (selectedBranch !== 'all') {
        const bId = inv.branch_id ? String(inv.branch_id) : '';
        const bName = inv.branch_name || '';
        if (bId !== selectedBranch && bName !== selectedBranch) {
          return false;
        }
      }

      // 3. Period filter
      const d = parseInvoiceDate(inv);
      const time = d ? d.getTime() : 0;
      if (periodFilter === 'today' && time < todayStart) {
        return false;
      }
      if (periodFilter === 'week' && time < sevenDaysAgo) {
        return false;
      }
      if (periodFilter === 'month' && time < thirtyDaysAgo) {
        return false;
      }
      if (periodFilter === 'custom') {
        if (time < customStartMs || time > customEndMs) {
          return false;
        }
      }

      // 4. Search query
      if (!q) return true;
      const num = String(inv.invoice_number || inv.id || '').toLowerCase();
      const cust = String(inv.customer_name || '').toLowerCase();
      const phone = String(inv.customer_phone || inv.phone || '').toLowerCase();
      const staff = String(inv.staff_name || inv.barber_name || inv.created_by || '').toLowerCase();
      const branch = String(inv.branch_name || '').toLowerCase();
      return (
        num.includes(q) ||
        cust.includes(q) ||
        phone.includes(q) ||
        staff.includes(q) ||
        branch.includes(q)
      );
    });

    // 5. Sorting
    return result.sort((a, b) => {
      const amtA = invoiceAmount(a);
      const amtB = invoiceAmount(b);
      const timeA = parseInvoiceDate(a)?.getTime() || 0;
      const timeB = parseInvoiceDate(b)?.getTime() || 0;

      if (sortBy === 'highest') return amtB - amtA;
      if (sortBy === 'lowest') return amtA - amtB;
      if (sortBy === 'oldest') return timeA - timeB;
      return timeB - timeA; // 'newest' default
    });
  }, [invoices, query, filter, periodFilter, customStartDate, customEndDate, selectedBranch, sortBy]);

  const filteredSummary = useMemo(() => {
    const total = filtered.reduce((acc, inv) => acc + invoiceAmount(inv), 0);
    const avg = filtered.length > 0 ? Math.round(total / filtered.length) : 0;
    return { total, avg };
  }, [filtered]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (periodFilter !== 'all') count += 1;
    if (selectedBranch !== 'all') count += 1;
    if (sortBy !== 'newest') count += 1;
    return count;
  }, [periodFilter, selectedBranch, sortBy]);

  const hasAnyFilterActive = activeFilterCount > 0 || filter !== 'all' || query.trim().length > 0;

  const resetAllFilters = () => {
    setQuery('');
    setFilter('all');
    setPeriodFilter('all');
    setSelectedBranch('all');
    setSortBy('newest');
    setCustomStartDate('');
    setCustomEndDate('');
  };

  const handleCopyShareSummary = (inv: Invoice) => {
    const dateStr = (inv.created_at || '').substring(0, 16).replace('T', ' ');
    const items = parseInvoiceItems(inv.items);
    const itemsBlock =
      items.length > 0
        ? `\nالأصناف:\n${items
            .map(
              (it) =>
                `- ${it.name || it.name_ar || 'صنف'} (×${it.quantity || 1}): ${fmtMoney((it.price || 0) * (it.quantity || 1))} ج.م`,
            )
            .join('\n')}`
        : '';

    const summary = `فاتورة ${salonName || inv.branch_name || 'الصالون'} (Flare One POS)\nرقم الفاتورة: #${inv.invoice_number || inv.id}\nالعميل: ${inv.customer_name || 'عميل نقدي'}\nالحلاق: ${inv.staff_name || inv.barber_name || inv.created_by || 'فريق الصالون'}${itemsBlock}\nالإجمالي: ${fmtMoney(invoiceAmount(inv))} ج.م\nطريقة الدفع: ${formatPaymentMethodLabel(inv.payment_method)}\nالتاريخ: ${dateStr || '—'}`;

    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(summary)
        .then(() => onNotify('نسخنا تفاصيل الفاتورة علشان تبعتها واتساب', 'success'))
        .catch(() => onNotify('جهّزنا نص الفاتورة', 'info'));
    } else {
      onNotify('جهّزنا نص الفاتورة', 'info');
    }
  };

  const handleCopyInvoiceNumber = (num: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(num)
        .then(() => onNotify(`نسخنا رقم الفاتورة #${num}`, 'success'))
        .catch(() => {});
    }
  };

  const selectedItems = activeInvoice ? parseInvoiceItems(activeInvoice.items) : [];
  const selectedKind = activeInvoice ? getPaymentKind(activeInvoice.payment_method) : 'cash';
  const selectedPayVis = getPaymentVisual(selectedKind);
  const SelectedPayIcon = selectedPayVis.icon;
  const selectedDateObj = activeInvoice ? parseInvoiceDate(activeInvoice) : null;
  const selectedTotalQty = selectedItems.reduce((acc, it) => acc + (Number(it.quantity) || 1), 0);

  return (
    <div className="space-y-5">
      {/* Header & Live Filtered Ledger Metrics */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {isCustomerView
              ? 'فواتيرك الشخصية المسجّلة برقم موبايلك أو كود العميل'
              : `دفتر المبيعات · ${managedBranchLabel || 'كل الفروع'}`}
          </p>
          <h1 className="font-display text-2xl sm:text-[1.75rem] font-extrabold tracking-tight text-zinc-950 dark:text-white mt-0.5">
            {isCustomerView ? 'فواتيري' : 'سجل الفواتير'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
          <span>
            العدد{' '}
            <strong className="font-numeric text-zinc-950 dark:text-white">
              <AnimatedNumber value={filtered.length} />
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            الإجمالي{' '}
            <strong className="font-numeric text-[#EA4E15] dark:text-[#FF5A1F]">
              <AnimatedNumber value={filteredSummary.total} /> ج.م
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            متوسط التذكرة{' '}
            <strong className="font-numeric text-zinc-950 dark:text-white">
              <AnimatedNumber value={filteredSummary.avg} /> ج.م
            </strong>
          </span>
        </div>
      </div>

      {/* 4 Summary Cards: Today, Last 7 Days, Last 30 Days, All-Time */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          {
            key: 'today',
            title: 'فواتير اليوم',
            subtitle: 'خلال 24 ساعة',
            count: todayMetrics.count,
            total: todayMetrics.total,
            icon: Clock,
            iconColor: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
          },
          {
            key: 'week',
            title: 'آخر أسبوع',
            subtitle: 'آخر 7 أيام',
            count: weekMetrics.count,
            total: weekMetrics.total,
            icon: CalendarDays,
            iconColor: 'text-sky-500 bg-sky-500/10 border-sky-500/20',
          },
          {
            key: 'month',
            title: 'آخر شهر',
            subtitle: 'آخر 30 يوماً',
            count: monthMetrics.count,
            total: monthMetrics.total,
            icon: Calendar,
            iconColor: 'text-purple-500 bg-purple-500/10 border-purple-500/20',
          },
          {
            key: 'all',
            title: 'المدة كاملة',
            subtitle: 'من بداية استخدام الكاشير',
            count: allTimeMetrics.count,
            total: allTimeMetrics.total,
            icon: Layers,
            iconColor: 'text-[#FF5A1F] bg-[#FF5A1F]/10 border-[#FF5A1F]/20',
          },
        ].map((card) => {
          const Icon = card.icon;
          const isSelected = periodFilter === card.key;
          return (
            <motion.button
              key={card.key}
              type="button"
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                setPeriodFilter((prev) => (prev === card.key && card.key !== 'all' ? 'all' : (card.key as InvoicePeriod)));
              }}
              className={`p-4 sm:p-5 rounded-2xl border text-right transition-all flex flex-col justify-between cursor-pointer relative overflow-hidden group min-h-[110px] ${
                isSelected
                  ? 'bg-orange-500/[0.07] dark:bg-[#FF5A1F]/[0.08] border-[#FF5A1F] shadow-[0_4px_20px_rgba(255,90,31,0.18)]'
                  : 'bg-white dark:bg-[#0B0D12] border-zinc-200/90 dark:border-white/[0.08] hover:border-zinc-300 dark:hover:border-white/20 shadow-xs'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">
                  {card.title}
                </span>
                <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${card.iconColor}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>

              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-numeric text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
                    <AnimatedNumber value={card.count} />
                  </span>
                  <span className="text-xs font-bold text-zinc-400 dark:text-zinc-500">
                    فاتورة
                  </span>
                </div>
                <div className="flex items-center justify-between mt-1 pt-1.5 border-t border-zinc-100 dark:border-white/[0.05]">
                  <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                    {card.subtitle}
                  </span>
                  <span className="font-numeric text-xs font-bold text-[#EA4E15] dark:text-[#FF5A1F]">
                    {fmtMoney(card.total)} ج.م
                  </span>
                </div>
              </div>

              {isSelected && (
                <div className="absolute top-0 right-0 left-0 h-1 bg-[#FF5A1F]" />
              )}
            </motion.button>
          );
        })}
      </div>

      {/* Search & Spring-Animated Filter Toolbar with Filter Button Beside Search */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
        <div className="flex items-center gap-2 flex-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isCustomerView
                  ? 'دوّر برقم الفاتورة أو اسم الحلاق...'
                  : 'دوّر برقم الفاتورة أو اسم العميل أو الحلاق أو الفرع...'
              }
              className="w-full h-11 rounded-xl bg-white dark:bg-[#0B0D12] border border-zinc-200/90 dark:border-white/[0.08] pr-10 pl-8 text-sm text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-[#FF5A1F] transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                aria-label="مسح البحث"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter button beside search input */}
          <button
            type="button"
            onClick={() => setShowFilterModal(true)}
            className={`h-11 px-3.5 sm:px-4 rounded-xl border flex items-center gap-2 text-xs font-bold transition-all shrink-0 cursor-pointer shadow-xs ${
              activeFilterCount > 0
                ? 'bg-[#FF5A1F] text-white border-[#FF5A1F] shadow-sm shadow-[#FF5A1F]/30'
                : 'bg-white dark:bg-[#0B0D12] border-zinc-200/90 dark:border-white/[0.08] text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-white/20'
            }`}
            title="تصفية الفواتير حسب الفترة، الفرع، والترتيب"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>فلتر</span>
            {activeFilterCount > 0 && (
              <span
                className={`w-5 h-5 rounded-full text-[11px] font-bold font-numeric flex items-center justify-center ${
                  activeFilterCount > 0 ? 'bg-white text-[#FF5A1F]' : 'bg-[#FF5A1F] text-white'
                }`}
              >
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        <PosSegmentedTabs
          id="pos-invoices-filter"
          options={[
            { key: 'all', label: 'الكل' },
            { key: 'cash', label: 'كاش' },
            { key: 'bank', label: 'إنستا / فيزا' },
            { key: 'wallet', label: 'محافظ' },
          ]}
          value={filter}
          onChange={(next) => setFilter(next as PaymentFilter)}
        />
      </div>

      {/* Active Filter Badges Row */}
      {hasAnyFilterActive && (
        <div className="flex flex-wrap items-center gap-2 text-xs pt-0.5">
          <span className="text-zinc-400 dark:text-zinc-500 font-semibold">تصفية حسب:</span>

          {periodFilter !== 'all' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FF5A1F]/10 border border-[#FF5A1F]/25 text-[#EA4E15] dark:text-[#FF5A1F] font-bold">
              <span>
                {periodFilter === 'today'
                  ? 'اليوم'
                  : periodFilter === 'week'
                  ? 'آخر أسبوع'
                  : periodFilter === 'month'
                  ? 'آخر 30 يوم'
                  : `مخصص: ${customStartDate || '—'} إلى ${customEndDate || '—'}`}
              </span>
              <button
                type="button"
                onClick={() => setPeriodFilter('all')}
                className="hover:opacity-75 cursor-pointer"
                title="إلغاء فلتر الفترة"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}

          {selectedBranch !== 'all' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/10 border border-sky-500/25 text-sky-700 dark:text-sky-400 font-bold">
              <span>الفرع: {availableBranches.find((b) => b.id === selectedBranch)?.name || selectedBranch}</span>
              <button
                type="button"
                onClick={() => setSelectedBranch('all')}
                className="hover:opacity-75 cursor-pointer"
                title="إلغاء فلتر الفرع"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}

          {sortBy !== 'newest' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-500/10 border border-purple-500/25 text-purple-700 dark:text-purple-400 font-bold">
              <span>
                الترتيب:{' '}
                {sortBy === 'oldest'
                  ? 'الأقدم أولاً'
                  : sortBy === 'highest'
                  ? 'الأعلى قيمة'
                  : 'الأقل قيمة'}
              </span>
              <button
                type="button"
                onClick={() => setSortBy('newest')}
                className="hover:opacity-75 cursor-pointer"
                title="إلغاء الترتيب المخصص"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}

          {filter !== 'all' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 font-bold">
              <span>الدفع: {formatPaymentMethodLabel(filter)}</span>
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="hover:opacity-75 cursor-pointer"
                title="إلغاء فلتر طريقة الدفع"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}

          {query && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-200/70 dark:bg-white/[0.08] text-zinc-800 dark:text-zinc-200 font-bold">
              <span>البحث: «{query}»</span>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="hover:opacity-75 cursor-pointer"
                title="مسح كلمة البحث"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}

          <button
            type="button"
            onClick={resetAllFilters}
            className="text-xs text-rose-500 hover:text-rose-600 font-bold underline underline-offset-2 mr-2 cursor-pointer"
          >
            مسح الكل
          </button>
        </div>
      )}

      {/* Invoices Ledger */}
      <div className="rounded-2xl bg-white dark:bg-[#0B0D12] border border-zinc-200/90 dark:border-white/[0.08] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-16 text-center px-4">
            <Receipt className="w-7 h-7 text-zinc-400 mx-auto mb-3" />
            <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              {isCustomerView && invoices.length === 0
                ? 'لسه مفيش فواتير متسجلة على حسابك'
                : 'مفيش فواتير مطابقة للبحث'}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              {isCustomerView && invoices.length === 0
                ? 'في زيارتك الجاية ادّي للكاشير رقم موبايلك أو كود العميل وهتظهرلك كل فواتيرك هنا.'
                : 'جرّب تغيّر كلمة البحث أو فلتر طريقة الدفع.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200/70 dark:divide-white/[0.06]">
            {filtered.slice(0, 80).map((inv) => {
              const kind = getPaymentKind(inv.payment_method);
              const payVis = getPaymentVisual(kind);
              const d = parseInvoiceDate(inv);

              return (
                <motion.button
                  key={inv.id}
                  type="button"
                  whileTap={{ scale: 0.996 }}
                  transition={{ duration: 0.14, ease: POS_EASE }}
                  onClick={() => handleOpenInvoice(inv)}
                  className="group w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-zinc-50/90 dark:hover:bg-white/[0.025] transition-colors text-right cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-zinc-100/90 dark:bg-[#131722] border border-zinc-200/70 dark:border-white/[0.07] flex items-center justify-center text-zinc-500 dark:text-zinc-400 group-hover:text-[#EA4E15] dark:group-hover:text-[#FF5A1F] group-hover:border-[#FF5A1F]/30 transition-colors shrink-0">
                      <Receipt className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-zinc-950 dark:text-zinc-100 truncate">
                        فاتورة{' '}
                        <span dir="ltr" className="font-numeric">
                          #{inv.invoice_number || inv.id}
                        </span>
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                        {inv.customer_name || 'عميل نقدي'} ·{' '}
                        <span className={`font-semibold ${payVis.accentText}`}>{payVis.label}</span> ·{' '}
                        {fmtInvoiceDay(d)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-numeric text-base font-extrabold text-zinc-950 dark:text-white">
                      {fmtMoney(invoiceAmount(inv))}{' '}
                      <span className="text-xs font-medium text-zinc-400 dark:text-zinc-500">ج.م</span>
                    </span>
                    <ChevronLeft className="w-4 h-4 text-zinc-400 group-hover:-translate-x-0.5 group-hover:text-[#FF5A1F] transition-all" />
                  </div>
                </motion.button>
              );
            })}
          </div>
        )}
      </div>

      {/* Upgraded Invoice Details / Receipt Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {activeInvoice && (
              <motion.div
                key={`invoice-modal-${activeInvoice.id || activeInvoice.invoice_number || 'current'}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                style={{ zIndex: 99999 }}
                className="fixed inset-0 flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-4 md:p-6 overscroll-contain"
                onClick={handleCloseInvoice}
              >
                <motion.div
                  initial={{ opacity: 0, y: 16, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 12, scale: 0.98 }}
                  transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                  className="w-full max-w-lg my-auto max-h-[92vh] sm:max-h-[88vh] flex flex-col rounded-2xl sm:rounded-3xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.1] shadow-2xl text-right overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                  dir="rtl"
                >
                  {/* Modal Top Bar */}
                  <div className="px-5 pt-3 sm:pt-4 pb-3.5 border-b border-zinc-200/80 dark:border-white/[0.07] shrink-0 bg-white/95 dark:bg-[#0B0D11]/95">
                    <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto mb-3 sm:hidden" />
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-zinc-950 dark:bg-[#14171F] border border-zinc-800 dark:border-white/10 p-1.5 flex items-center justify-center shrink-0">
                          <img src="/icon.png" alt="Flare One" className="w-full h-full object-contain" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-bold text-zinc-900 dark:text-white">تفاصيل الفاتورة</h3>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyInvoiceNumber(String(activeInvoice.invoice_number || activeInvoice.id))
                              }
                              className="inline-flex items-center gap-1 text-xs font-numeric font-bold text-[#EA4E15] dark:text-[#FF5A1F] hover:underline cursor-pointer"
                              title="نسخ رقم الفاتورة"
                            >
                              <span dir="ltr">#{activeInvoice.invoice_number || activeInvoice.id}</span>
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                            {fmtInvoiceDay(selectedDateObj)} · {salonName || activeInvoice.branch_name || 'Flare One POS'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleCloseInvoice}
                        className="min-w-[38px] min-h-[38px] rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer shrink-0"
                        aria-label="اقفل"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Scrollable Receipt Body */}
                  <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.18)_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-zinc-700/60 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent">
                  <div
                    id="printable-receipt"
                    className="rounded-2xl bg-zinc-50/90 dark:bg-[#0B0E15] border border-zinc-200/90 dark:border-zinc-800 overflow-hidden"
                  >
                    {/* Total Paid Hero Section */}
                    <div className="p-5 bg-white dark:bg-[#141824] border-b border-dashed border-zinc-200 dark:border-zinc-800">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                            الإجمالي المدفوع
                          </p>
                          <div className="flex items-baseline gap-1.5 mt-1">
                            <span className="font-numeric text-3xl sm:text-4xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
                              {fmtMoney(invoiceAmount(activeInvoice))}
                            </span>
                            <span className="text-sm font-semibold text-zinc-500 dark:text-zinc-400">ج.م</span>
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 font-numeric">
                            {selectedItems.length > 0
                              ? `${selectedTotalQty} بند في الفاتورة`
                              : 'إيصال مبيعات معتمد'}
                          </p>
                        </div>

                        <div
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold shrink-0 ${selectedPayVis.surfaceBg} ${selectedPayVis.accentText}`}
                        >
                          <SelectedPayIcon className="w-3.5 h-3.5" />
                          <span>{formatPaymentMethodLabel(activeInvoice.payment_method)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Metadata Tiles */}
                    <div className="p-4 grid grid-cols-2 gap-2.5 border-b border-dashed border-zinc-200 dark:border-zinc-800">
                      <div className="rounded-xl bg-white dark:bg-[#11141C] border border-zinc-200/70 dark:border-zinc-800/80 p-3 flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-[#171B26] text-zinc-500 dark:text-zinc-400 flex items-center justify-center shrink-0">
                          <UserIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">العميل</p>
                          <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate mt-0.5">
                            {activeInvoice.customer_name || 'عميل نقدي'}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-xl bg-white dark:bg-[#0B0D11] border border-zinc-200/70 dark:border-white/[0.07] p-3 flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[#FF5A1F]/12 text-[#EA4E15] dark:text-[#FF5A1F] flex items-center justify-center shrink-0">
                          <Scissors className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">الحلاق / الكاشير</p>
                          <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate mt-0.5">
                            {activeInvoice.staff_name ||
                              activeInvoice.barber_name ||
                              activeInvoice.created_by ||
                              'فريق الصالون'}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-xl bg-white dark:bg-[#11141C] border border-zinc-200/70 dark:border-zinc-800/80 p-3 flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-[#171B26] text-zinc-500 dark:text-zinc-400 flex items-center justify-center shrink-0">
                          <MapPin className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">الفرع</p>
                          <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate mt-0.5">
                            {activeInvoice.branch_name &&
                            String(activeInvoice.branch_name).toLowerCase() !== 'main store'
                              ? String(activeInvoice.branch_name)
                              : 'الفرع الرئيسي'}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-xl bg-white dark:bg-[#11141C] border border-zinc-200/70 dark:border-zinc-800/80 p-3 flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-[#171B26] text-zinc-500 dark:text-zinc-400 flex items-center justify-center shrink-0">
                          <Clock className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">التاريخ والوقت</p>
                          <p dir="ltr" className="text-xs font-bold font-numeric text-zinc-900 dark:text-zinc-100 truncate text-right mt-0.5">
                            {(activeInvoice.created_at || '').replace('T', ' ').substring(0, 16) || '—'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Itemized Breakdown */}
                    <div className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 px-1">
                        <span>الخدمة / الصنف</span>
                        <span>السعر</span>
                      </div>

                      {selectedItems.length === 0 ? (
                        <div className="py-5 text-center text-xs text-zinc-400 rounded-xl bg-white dark:bg-[#11141C] border border-zinc-200/60 dark:border-zinc-800/60">
                          مفيش تفاصيل أصناف متسجلة على الفاتورة دي
                        </div>
                      ) : (
                        <div className="rounded-xl bg-white dark:bg-[#11141C] border border-zinc-200/70 dark:border-zinc-800/80 divide-y divide-zinc-100 dark:divide-zinc-800/70">
                          {selectedItems.map((it, idx) => {
                            const qty = Number(it.quantity) || 1;
                            const unitPrice = Number(it.price) || 0;
                            const lineTotal = unitPrice * qty;
                            return (
                              <div
                                key={idx}
                                className="px-3.5 py-3 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                    {it.name || it.name_ar || 'صنف'}
                                  </p>
                                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-numeric mt-0.5">
                                    {fmtMoney(unitPrice)} ج.م × {qty}
                                  </p>
                                </div>
                                <span className="font-numeric text-sm font-bold text-zinc-900 dark:text-white shrink-0">
                                  {fmtMoney(lineTotal)} <span className="text-[11px] font-normal text-zinc-500">ج.م</span>
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Totals Footer */}
                    <div className="px-4 pb-4 pt-1">
                      <div className="rounded-xl bg-white dark:bg-[#11141C] border border-zinc-200/70 dark:border-zinc-800/80 p-3.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
                          <span>المجموع</span>
                          <span className="font-numeric font-semibold text-zinc-900 dark:text-zinc-100">
                            {fmtMoney(activeInvoice.subtotal || invoiceAmount(activeInvoice))} ج.م
                          </span>
                        </div>
                        {Boolean(activeInvoice.discount) && (
                          <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
                            <span>الخصم</span>
                            <span className="font-numeric font-semibold">-{fmtMoney(activeInvoice.discount)} ج.م</span>
                          </div>
                        )}
                        {Boolean(activeInvoice.tax) && (
                          <div className="flex items-center justify-between text-zinc-500 dark:text-zinc-400">
                            <span>الضريبة</span>
                            <span className="font-numeric font-semibold">+{fmtMoney(activeInvoice.tax)} ج.م</span>
                          </div>
                        )}
                        <div className="pt-2 border-t border-dashed border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-sm">
                          <span className="font-bold text-zinc-900 dark:text-white flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            <span>الصافي المدفوع</span>
                          </span>
                          <span className="font-numeric text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                            {fmtMoney(invoiceAmount(activeInvoice))} ج.م
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Pinned Action Bar */}
                <div className="px-5 py-3.5 border-t border-zinc-200/80 dark:border-white/[0.07] bg-white dark:bg-[#0B0D11] flex shrink-0">
                  <button
                    type="button"
                    onClick={handleCloseInvoice}
                    className="w-full min-h-[44px] rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-100 text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs active:scale-[0.99]"
                  >
                    <X className="w-4 h-4 stroke-[2.5]" />
                    <span>إغلاق</span>
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Advanced Filter Modal Portaled to Body */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {showFilterModal && (
              <motion.div
                key="invoices-filter-modal"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                style={{ zIndex: 99999 }}
                className="fixed inset-0 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-4 overscroll-contain"
                onClick={() => setShowFilterModal(false)}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 12 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                  className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#0B0D12] border border-zinc-200 dark:border-white/[0.1] p-5 sm:p-6 shadow-2xl text-right space-y-5"
                  onClick={(e) => e.stopPropagation()}
                  dir="rtl"
                >
                  {/* Top Bar */}
                  <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-white/[0.08]">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-2xl bg-[#FF5A1F]/15 text-[#FF5A1F] flex items-center justify-center shrink-0">
                        <SlidersHorizontal className="w-5 h-5 stroke-[2.2]" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-zinc-950 dark:text-white">
                          تصفية وفلترة الفواتير
                        </h3>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          تخصيص عرض الفواتير حسب الفترة، الفرع، وطريقة الترتيب
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowFilterModal(false)}
                      className="min-w-[36px] min-h-[36px] rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                      aria-label="إغلاق"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Section 1: Period Filter */}
                  <div className="space-y-2">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-200">
                      <Calendar className="w-4 h-4 text-[#FF5A1F]" />
                      <span>الفترة الزمنية</span>
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {[
                        { key: 'all', label: 'المدة كاملة', sub: 'منذ البداية' },
                        { key: 'today', label: 'اليوم', sub: 'خلال 24 ساعة' },
                        { key: 'week', label: 'آخر أسبوع', sub: 'آخر 7 أيام' },
                        { key: 'month', label: 'آخر شهر', sub: 'آخر 30 يوماً' },
                        { key: 'custom', label: 'تاريخ مخصص', sub: 'تحديد فترة' },
                      ].map((item) => {
                        const isSelected = periodFilter === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => setPeriodFilter(item.key as InvoicePeriod)}
                            className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-[#FF5A1F] text-white border-[#FF5A1F] shadow-sm shadow-[#FF5A1F]/25 font-bold'
                                : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/[0.08] text-zinc-700 dark:text-zinc-300 hover:border-zinc-300'
                            }`}
                          >
                            <span className="block text-xs font-bold">{item.label}</span>
                            <span className={`block text-[10px] mt-0.5 ${isSelected ? 'text-white/80' : 'text-zinc-400 dark:text-zinc-500'}`}>
                              {item.sub}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Custom Date Inputs */}
                    {periodFilter === 'custom' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 p-3 rounded-2xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.08]">
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-400">من تاريخ</label>
                          <input
                            type="date"
                            value={customStartDate}
                            onChange={(e) => setCustomStartDate(e.target.value)}
                            className="w-full h-10 rounded-xl bg-white dark:bg-[#121622] border border-zinc-200 dark:border-white/[0.08] px-3 text-xs font-numeric text-zinc-900 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-zinc-600 dark:text-zinc-400">إلى تاريخ</label>
                          <input
                            type="date"
                            value={customEndDate}
                            onChange={(e) => setCustomEndDate(e.target.value)}
                            className="w-full h-10 rounded-xl bg-white dark:bg-[#121622] border border-zinc-200 dark:border-white/[0.08] px-3 text-xs font-numeric text-zinc-900 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Section 2: Sorting Order */}
                  <div className="space-y-2">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-200">
                      <ArrowUpDown className="w-4 h-4 text-[#FF5A1F]" />
                      <span>طريقة الترتيب</span>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { key: 'newest', label: 'الأحدث أولاً', sub: 'تنازلياً حسب التاريخ' },
                        { key: 'oldest', label: 'الأقدم أولاً', sub: 'تصاعدياً حسب التاريخ' },
                        { key: 'highest', label: 'الأعلى قيمة', sub: 'الفواتير الأكبر سعراً' },
                        { key: 'lowest', label: 'الأقل قيمة', sub: 'الفواتير الأقل سعراً' },
                      ].map((item) => {
                        const isSelected = sortBy === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => setSortBy(item.key as InvoiceSort)}
                            className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-[#FF5A1F] text-white border-[#FF5A1F] shadow-sm shadow-[#FF5A1F]/25 font-bold'
                                : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/[0.08] text-zinc-700 dark:text-zinc-300 hover:border-zinc-300'
                            }`}
                          >
                            <span className="block text-xs font-bold">{item.label}</span>
                            <span className={`block text-[10px] mt-0.5 ${isSelected ? 'text-white/80' : 'text-zinc-400 dark:text-zinc-500'}`}>
                              {item.sub}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Section 3: Branch Filter (if multiple branches available) */}
                  {availableBranches.length > 0 && (
                    <div className="space-y-2">
                      <label className="flex items-center gap-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-200">
                        <Building2 className="w-4 h-4 text-[#FF5A1F]" />
                        <span>الفرع</span>
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedBranch('all')}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                            selectedBranch === 'all'
                              ? 'bg-[#FF5A1F] text-white border-[#FF5A1F]'
                              : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/[0.08] text-zinc-700 dark:text-zinc-300 hover:border-zinc-300'
                          }`}
                        >
                          كل الفروع
                        </button>
                        {availableBranches.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setSelectedBranch(b.id)}
                            className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                              selectedBranch === b.id
                                ? 'bg-[#FF5A1F] text-white border-[#FF5A1F]'
                                : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/[0.08] text-zinc-700 dark:text-zinc-300 hover:border-zinc-300'
                            }`}
                          >
                            {b.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Section 4: Payment Method Quick Selector */}
                  <div className="space-y-2">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-200">
                      <Banknote className="w-4 h-4 text-[#FF5A1F]" />
                      <span>طريقة الدفع</span>
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        { key: 'all', label: 'الكل' },
                        { key: 'cash', label: 'كاش' },
                        { key: 'bank', label: 'إنستا / فيزا' },
                        { key: 'wallet', label: 'محافظ' },
                      ].map((item) => {
                        const isSelected = filter === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => setFilter(item.key as PaymentFilter)}
                            className={`py-2 px-3 rounded-xl border text-center text-xs font-bold transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-[#FF5A1F] text-white border-[#FF5A1F]'
                                : 'bg-zinc-50 dark:bg-white/[0.04] border-zinc-200 dark:border-white/[0.08] text-zinc-700 dark:text-zinc-300 hover:border-zinc-300'
                            }`}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Footer Buttons */}
                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-zinc-200 dark:border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setShowFilterModal(false)}
                      className="min-h-[44px] rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md shadow-[#FF5A1F]/25"
                    >
                      <Check className="w-4 h-4 stroke-[2.5]" />
                      <span>عرض النتائج ({filtered.length} فاتورة)</span>
                    </button>
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#171B26] text-zinc-700 dark:text-zinc-200 text-xs font-bold hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>إعادة ضبط الفلاتر</span>
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};
