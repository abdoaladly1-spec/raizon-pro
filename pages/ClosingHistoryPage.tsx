/* صفحة سجل تقارير الإقفال والورديات اليومية - نظام فلير وان Flare One */
import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import {
  Clock, Wallet, Printer, FileText, Search, Filter, Download,
  CheckCircle2, AlertCircle, TrendingUp, Calendar, Eye, X, ArrowLeft, RefreshCw, Layers
} from '../components/Icons';
import { Card, Button, Input } from '../components/ui';
import { ClosingReport } from '../types';
import {
  printClosingReportThermal,
  printClosingReportA4Pdf,
  printClosingHistoryReportA4Pdf,
  type ClosingReportData
} from '../lib/thermalPrinter';
import { exportToCSV } from '../lib/exportUtils';
import { toIsoDate, localIsoToday } from '../lib/dates';

interface Props {
  onNavigate?: (tab: string) => void;
}

export const ClosingHistoryPage: React.FC<Props> = ({ onNavigate }) => {
  const { state, language, t, currentUser, addToast, formatNumber, formatDate } = useApp();
  const isAr = language === 'ar';

  const todayIso = localIsoToday();

  // فلاتر البحث والفرز (معزول بالكامل للفرع الحالي فقط)
  const currentBranchId = String(state.settings?.currentLocationId || state.locations?.[0]?.id || '1');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCashier, setSelectedCashier] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [datePreset, setDatePreset] = useState<'all' | 'today' | 'yesterday' | 'week' | 'month' | 'custom'>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  // تفاصيل التقرير المختار للعرض
  const [activeReport, setActiveReport] = useState<ClosingReport | null>(null);
  const [visibleReportsCount, setVisibleReportsCount] = useState(50);

  // قائمة الفروع النشطة
  const activeLocations = useMemo(() => {
    return (state.locations || []).filter(l => l.active !== false);
  }, [state.locations]);

  // حساب التواريخ بحسب الـ Preset
  const dateRange = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const day = 24 * 60 * 60 * 1000;

    switch (datePreset) {
      case 'today':
        return { from: startOfToday, to: Date.now() + day };
      case 'yesterday':
        return { from: startOfToday - day, to: startOfToday - 1 };
      case 'week':
        return { from: startOfToday - 7 * day, to: Date.now() + day };
      case 'month':
        return { from: new Date(now.getFullYear(), now.getMonth(), 1).getTime(), to: Date.now() + day };
      case 'custom': {
        const from = customFrom ? new Date(customFrom + 'T00:00:00').getTime() : 0;
        const to = customTo ? new Date(customTo + 'T23:59:59.999').getTime() : Date.now() + 100 * day;
        return { from: isNaN(from) ? 0 : from, to: isNaN(to) ? Date.now() + 100 * day : to };
      }
      case 'all':
      default:
        return { from: 0, to: Date.now() + 100 * day };
    }
  }, [datePreset, customFrom, customTo]);

  // تصفية وفرز التقارير
  const filteredReports = useMemo(() => {
    const reports = state.closingReports || [];

    return reports.filter(r => {
      // 1. عزل إلزامي للفرع الحالي فقط
      if (String(r.locationId || '1') !== currentBranchId) {
        return false;
      }
      // 2. فلتر الكاشير
      if (selectedCashier !== 'all' && r.performedBy !== selectedCashier) {
        return false;
      }
      // 3. فلتر الحالة
      if (selectedStatus !== 'all' && r.status !== selectedStatus) {
        return false;
      }
      // 4. فلتر التاريخ
      const reportTs = r.timestamp || new Date(r.date || '').getTime() || 0;
      if (reportTs < dateRange.from || reportTs > dateRange.to) {
        return false;
      }
      // 5. البحث بالكلمات
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const branchObj = state.locations.find(l => String(l.id) === String(r.locationId));
        const branchName = (branchObj?.name || '').toLowerCase();
        const dateMatch = (r.date || '').toLowerCase().includes(q);
        const userMatch = (r.performedBy || '').toLowerCase().includes(q);
        const notesMatch = (r.notes || '').toLowerCase().includes(q);
        const idMatch = (r.id || '').toLowerCase().includes(q);
        if (!dateMatch && !userMatch && !notesMatch && !branchName.includes(q) && !idMatch) {
          return false;
        }
      }
      return true;
    }).sort((a, b) => {
      const tb = b.timestamp || new Date(b.date || '').getTime() || 0;
      const ta = a.timestamp || new Date(a.date || '').getTime() || 0;
      return tb - ta;
    });
  }, [state.closingReports, state.locations, currentBranchId, selectedCashier, selectedStatus, dateRange, searchQuery]);

  // إحصائيات وملخصات سريعة
  const summary = useMemo(() => {
    let totalSales = 0;
    let totalExpected = 0;
    let totalActual = 0;
    let totalDiff = 0;
    let shortageCount = 0;
    let surplusCount = 0;
    let matchedCount = 0;

    filteredReports.forEach(r => {
      const sales = r.totalClosingAmount || r.cashSales || r.totalSales || 0;
      totalSales += sales;
      totalExpected += (r.expectedCash || 0);
      totalActual += (r.actualCash || 0);
      totalDiff += (r.difference || 0);
      if (r.status === 'matched') matchedCount++;
      else if (r.status === 'shortage') shortageCount++;
      else if (r.status === 'surplus') surplusCount++;
    });

    return {
      count: filteredReports.length,
      totalSales,
      totalExpected,
      totalActual,
      totalDiff,
      shortageCount,
      surplusCount,
      matchedCount
    };
  }, [filteredReports]);

  // قائمة أسماء المسؤولين في التقارير المتاحة
  const uniqueCashiers = useMemo(() => {
    const set = new Set<string>();
    (state.closingReports || []).forEach(r => {
      if (r.performedBy) set.add(r.performedBy);
    });
    return Array.from(set);
  }, [state.closingReports]);

  // تحويل كائن التقرير إلى صيغة متوافقة مع الطباعة
  const formatReportForPrinting = (r: ClosingReport): ClosingReportData => {
    const branchObj = state.locations.find(l => String(l.id) === String(r.locationId));
    return {
      reportId: r.id,
      date: r.date,
      openingBalance: r.openingBalance || 0,
      openingSource: r.openingSource,
      cashSales: r.cashSales || 0,
      deposits: r.deposits || 0,
      withdrawals: r.withdrawals || 0,
      totalExpenses: r.totalExpenses || 0,
      expectedCash: r.expectedCash || 0,
      walletSales: r.walletSales || 0,
      cardSales: r.cardSales || 0,
      creditSales: r.creditSales || 0,
      totalClosingAmount: r.totalClosingAmount || r.actualCash || 0,
      actualCash: r.actualCash || 0,
      difference: r.difference || 0,
      status: r.status,
      retainedInDrawer: r.retainedInDrawer || r.actualCash || 0,
      transferredToSafe: r.transferredToSafe || 0,
      cashierName: r.performedBy,
      customerDebtCollected: r.customerDebtCollected || 0,
      cashReturns: r.cashReturns || 0,
      branchName: branchObj?.name || 'الفرع الرئيسي',
      notes: r.notes
    };
  };

  // طباعة حرارية 80mm
  const handlePrintThermal = (r: ClosingReport) => {
    const printData = formatReportForPrinting(r);
    const shop = {
      shopName: state.settings?.shopName,
      phone: state.settings?.phone,
      address: state.settings?.address
    };
    printClosingReportThermal(printData, shop, r.performedBy);
    addToast(isAr ? 'تم إرسال إيصال الإقفال للطباعة الحرارية' : 'Thermal receipt sent to printer', 'success');
  };

  // طباعة / تصدير PDF بحجم A4
  const handlePrintA4Pdf = (r: ClosingReport) => {
    const printData = formatReportForPrinting(r);
    const shop = {
      shopName: state.settings?.shopName,
      phone: state.settings?.phone,
      address: state.settings?.address
    };
    printClosingReportA4Pdf(printData, shop, r.performedBy);
    addToast(isAr ? 'تم فتح نافذة الطباعة وحفظ تقرير الإقفال كـ PDF' : 'PDF print preview opened', 'success');
  };

  // تصدير السجل بالكامل كـ PDF مجمع
  const handleExportAllPdf = () => {
    if (filteredReports.length === 0) {
      addToast(isAr ? 'لا توجد تقارير إقفال في الفترة المحددة للتصدير' : 'No reports to export', 'error');
      return;
    }
    const dataList = filteredReports.map(formatReportForPrinting);
    const shop = {
      shopName: state.settings?.shopName,
      phone: state.settings?.phone,
      address: state.settings?.address
    };
    const filterTitle = datePreset === 'today'
      ? 'سجل إقفالات اليوم'
      : datePreset === 'yesterday'
        ? 'سجل إقفالات الأمس'
        : 'سجل تقارير الإقفال والورديات';
    printClosingHistoryReportA4Pdf(dataList, filterTitle, shop);
    addToast(isAr ? 'تم إنشاء تقرير الإقفال المجمّع كـ PDF بنجاح' : 'PDF report generated', 'success');
  };

  // تصدير إلى Excel / CSV
  const handleExportCSV = () => {
    if (filteredReports.length === 0) {
      addToast(isAr ? 'لا توجد بيانات لتصديرها' : 'No data to export', 'error');
      return;
    }
    const headers = [
      '#', 'رقم التقرير', 'التاريخ', 'الفرع', 'المسؤول',
      'الرصيد الافتتاحي', 'المبيعات النقدية', 'المحافظ والبطاقات', 'إجمالي المبيعات',
      'المصروفات والسحوبات', 'المتوقع بالدرج', 'الفعلي المحصي', 'الفارق', 'حالة الجرد', 'المتبقي لغداً', 'الملاحظات'
    ];
    const rows = filteredReports.map((r, i) => {
      const branch = state.locations.find(l => String(l.id) === String(r.locationId))?.name || 'الفرع الرئيسي';
      const nonCash = (r.walletSales || 0) + (r.cardSales || 0) + (r.creditSales || 0);
      const totalSales = r.totalClosingAmount || r.cashSales || 0;
      return [
        i + 1,
        r.id || `CLOSING-${i + 1}`,
        r.date || '',
        branch,
        r.performedBy || '',
        r.openingBalance || 0,
        r.cashSales || 0,
        nonCash,
        totalSales,
        (r.totalExpenses || 0) + (r.withdrawals || 0),
        r.expectedCash || 0,
        r.actualCash || 0,
        r.difference || 0,
        r.status === 'matched' ? 'مطابق' : r.status === 'shortage' ? 'عجز' : 'زيادة',
        r.retainedInDrawer || r.actualCash || 0,
        r.notes || ''
      ];
    });

    exportToCSV(`Closing_Reports_${todayIso}`, headers, rows);
    addToast(isAr ? 'تم تصدير سجل الإقفال إلى Excel بنجاح' : 'Exported to CSV', 'success');
  };

  return (
    <div className="space-y-5 pb-20 animate-fade-in font-sans">
      {/* 1. الهيدر الموحد */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-primary-600/10 dark:bg-primary-500/15 border border-primary-500/20 text-primary-600 dark:text-primary-400 flex items-center justify-center shrink-0">
            <Clock size={22} />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
              {isAr ? 'سجل الإقفال والورديات' : 'Closing Records & Shift History'}
            </h1>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
              {isAr ? `إجمالي الورديات المسجلة: ${summary.count} تقفيل` : `Total registered shifts: ${summary.count}`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportAllPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
            title={isAr ? 'تصدير PDF مجمع للفترة المحددة' : 'Export PDF'}
          >
            <FileText size={15} className="text-primary-500" />
            <span>PDF</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
            title={isAr ? 'تصدير Excel (CSV)' : 'Export CSV'}
          >
            <Download size={15} className="text-emerald-500" />
            <span>Excel</span>
          </button>

          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('closing')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
            >
              <Wallet size={16} />
              <span>{isAr ? 'إقفال الوردية الحالية' : 'Close Current Shift'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. بطاقات الملخص الـ 4 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* إجمالي المبيعات */}
        <button
          type="button"
          onClick={() => setSelectedStatus('all')}
          className={`text-right rounded-2xl p-4 border transition-colors cursor-pointer bg-white dark:bg-slate-800/80 ${
            selectedStatus === 'all'
              ? 'border-primary-500/60 ring-1 ring-primary-500/20'
              : 'border-slate-200 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600'
          }`}
        >
          <div className="flex justify-between items-center">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {isAr ? 'إجمالي المبيعات المقفلة' : 'Total Revenue'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <TrendingUp size={16} />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5 font-mono">
            <span className="text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatNumber(summary.totalSales)}
            </span>
            <span className="text-xs font-semibold text-slate-400">{t('egp')}</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {isAr ? `في ${summary.count} وردية مسجلة` : `in ${summary.count} shifts`}
          </div>
        </button>

        {/* النقدية الفعلية */}
        <div className="rounded-2xl p-4 border border-slate-200 dark:border-slate-700/70 bg-white dark:bg-slate-800/80">
          <div className="flex justify-between items-center">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {isAr ? 'النقدية الفعلية المحصاة' : 'Actual Cash Counted'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-primary-500/10 text-primary-600 dark:text-primary-400 flex items-center justify-center">
              <Wallet size={16} />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5 font-mono">
            <span className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {formatNumber(summary.totalActual)}
            </span>
            <span className="text-xs font-semibold text-slate-400">{t('egp')}</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {isAr ? `المتوقع: ${formatNumber(summary.totalExpected)} ج.م` : `Expected: ${formatNumber(summary.totalExpected)}`}
          </div>
        </div>

        {/* صافي الفروقات */}
        <button
          type="button"
          onClick={() => setSelectedStatus(selectedStatus === 'shortage' ? 'all' : 'shortage')}
          className={`text-right rounded-2xl p-4 border transition-colors cursor-pointer bg-white dark:bg-slate-800/80 ${
            selectedStatus === 'shortage'
              ? 'border-primary-500/60 ring-1 ring-primary-500/20'
              : 'border-slate-200 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600'
          }`}
        >
          <div className="flex justify-between items-center">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {isAr ? 'صافي الفروقات' : 'Net Difference'}
            </span>
            <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${
              summary.totalDiff === 0
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : summary.totalDiff < 0
                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                  : 'bg-primary-500/10 text-primary-600 dark:text-primary-400'
            }`}>
              <Layers size={16} />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5 font-mono">
            <span className={`text-2xl font-extrabold tabular-nums ${
              summary.totalDiff === 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : summary.totalDiff < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-primary-600 dark:text-primary-400'
            }`}>
              {summary.totalDiff > 0 ? '+' : ''}{formatNumber(summary.totalDiff)}
            </span>
            <span className="text-xs font-semibold text-slate-400">{t('egp')}</span>
          </div>
          <div className="mt-1 text-[11px] font-semibold">
            {summary.totalDiff === 0 ? (
              <span className="text-emerald-600 dark:text-emerald-400">{isAr ? 'مطابقة تامة بدون عجز' : 'Perfect match'}</span>
            ) : summary.totalDiff < 0 ? (
              <span className="text-rose-600 dark:text-rose-400">{isAr ? 'عجز نقدي متراكم' : 'Shortage'}</span>
            ) : (
              <span className="text-primary-600 dark:text-primary-400">{isAr ? 'زيادة نقدية متراكمة' : 'Surplus'}</span>
            )}
          </div>
        </button>

        {/* حالة الورديات والجرد */}
        <button
          type="button"
          onClick={() => setSelectedStatus(selectedStatus === 'matched' ? 'all' : 'matched')}
          className={`text-right rounded-2xl p-4 border transition-colors cursor-pointer bg-white dark:bg-slate-800/80 ${
            selectedStatus === 'matched'
              ? 'border-primary-500/60 ring-1 ring-primary-500/20'
              : 'border-slate-200 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600'
          }`}
        >
          <div className="flex justify-between items-center">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {isAr ? 'حالة الورديات والجرد' : 'Shifts Accuracy'}
            </span>
            <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300 flex items-center justify-center">
              <CheckCircle2 size={16} />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5 font-mono">
            <span className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {summary.matchedCount}
            </span>
            <span className="text-xs font-semibold text-slate-400">/ {summary.count} {isAr ? 'مطابق' : 'matched'}</span>
          </div>
          <div className="mt-1 text-[11px] font-semibold">
            {summary.shortageCount > 0 ? (
              <span className="text-rose-600 dark:text-rose-400">{summary.shortageCount} {isAr ? 'وردية بها عجز' : 'with shortage'}</span>
            ) : (
              <span className="text-emerald-600 dark:text-emerald-400">{isAr ? 'جميع الورديات سليمة' : 'All clear'}</span>
            )}
          </div>
        </button>
      </div>

      {/* 3. بطاقة السجل والبحث والفلاتر المدمجة */}
      <Card className="overflow-hidden">
        {/* شريط الفلاتر المدمج */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-700/70 space-y-3">
          {/* الصف الأول: البحث + الكاشير + الفترة */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
              <div className="relative flex-1 max-w-sm">
                <Search size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder={isAr ? 'بحث بالتاريخ، الكاشير، الملاحظات...' : 'Search records...'}
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full pr-10 pl-8 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <select
                value={selectedCashier}
                onChange={e => setSelectedCashier(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none focus:border-primary-500 cursor-pointer"
              >
                <option value="all">{isAr ? 'جميع الكاشيرات' : 'All Staff'}</option>
                {uniqueCashiers.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700/70 overflow-x-auto scrollbar-none">
              {(['all', 'today', 'yesterday', 'week', 'month', 'custom'] as const).map(preset => {
                const labels: Record<string, string> = {
                  all: isAr ? 'الكل' : 'All',
                  today: isAr ? 'اليوم' : 'Today',
                  yesterday: isAr ? 'أمس' : 'Yesterday',
                  week: isAr ? '7 أيام' : '7D',
                  month: isAr ? 'الشهر' : 'Month',
                  custom: isAr ? 'مخصص' : 'Custom'
                };
                const active = datePreset === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDatePreset(preset)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors shrink-0 cursor-pointer ${
                      active
                        ? 'bg-primary-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {labels[preset]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* الصف الثاني: حالة الجرد + نطاق مخصص إذا فُعّل */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {[
                { id: 'all', label: isAr ? 'كل الحالات' : 'All', count: summary.count },
                { id: 'matched', label: isAr ? 'مطابق' : 'Matched', count: summary.matchedCount },
                { id: 'shortage', label: isAr ? 'عجز نقدي' : 'Shortage', count: summary.shortageCount },
                { id: 'surplus', label: isAr ? 'زيادة نقدية' : 'Surplus', count: summary.surplusCount },
              ].map(pill => {
                const active = selectedStatus === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setSelectedStatus(pill.id)}
                    className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-primary-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span className={`px-1.5 py-0.5 rounded-full font-mono text-[10px] ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}>
                      {pill.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {datePreset === 'custom' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="date"
                  value={customFrom}
                  onChange={e => setCustomFrom(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono outline-none focus:border-primary-500"
                />
                <span className="text-slate-400">—</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={e => setCustomTo(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono outline-none focus:border-primary-500"
                />
              </div>
            )}
          </div>
        </div>

        {/* 4. جدول تقارير الإقفال */}
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-700/70 select-none">
              <tr>
                <th className="px-3.5 py-3.5 text-center w-10">#</th>
                <th className="px-3.5 py-3.5">{isAr ? 'التاريخ والوقت' : 'Date & Time'}</th>
                <th className="px-3.5 py-3.5">{isAr ? 'الفرع والكاشير' : 'Branch & Cashier'}</th>
                <th className="px-3.5 py-3.5 text-right">{isAr ? 'الافتتاحي' : 'Opening'}</th>
                <th className="px-3.5 py-3.5 text-right">{isAr ? 'المبيعات' : 'Sales'}</th>
                <th className="px-3.5 py-3.5 text-right">{isAr ? 'المتوقع' : 'Expected'}</th>
                <th className="px-3.5 py-3.5 text-right">{isAr ? 'الفعلي' : 'Actual'}</th>
                <th className="px-3.5 py-3.5 text-right">{isAr ? 'الفارق' : 'Diff'}</th>
                <th className="px-3.5 py-3.5 text-right">{isAr ? 'المتبقي لغداً' : 'Next Float'}</th>
                <th className="px-3.5 py-3.5 text-center">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="px-3.5 py-3.5 text-center">{isAr ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {filteredReports.length > 0 ? (
                filteredReports.slice(0, visibleReportsCount).map((r, index) => {
                  const branch = state.locations.find(l => String(l.id) === String(r.locationId))?.name || (isAr ? 'الفرع الرئيسي' : 'Main Branch');
                  const diff = r.difference || 0;
                  const totalSales = r.totalClosingAmount || r.cashSales || r.totalSales || 0;
                  const nextFloat = r.retainedInDrawer !== undefined ? r.retainedInDrawer : r.actualCash;

                  return (
                    <tr
                      key={r.id || index}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-3.5 py-3.5 text-center font-mono font-bold text-slate-400">
                        {index + 1}
                      </td>

                      <td className="px-3.5 py-3.5">
                        <div className="font-mono font-bold text-slate-900 dark:text-white text-xs">
                          {r.date}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                          {r.timestamp ? new Date(r.timestamp).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : 'نهاية الوردية'}
                        </div>
                      </td>

                      <td className="px-3.5 py-3.5">
                        <div className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                          {branch}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {r.performedBy || '—'}
                        </div>
                      </td>

                      <td className="px-3.5 py-3.5 font-mono font-semibold text-slate-600 dark:text-slate-300 text-right">
                        {formatNumber(r.openingBalance || 0)}
                      </td>

                      <td className="px-3.5 py-3.5 font-mono font-bold text-emerald-600 dark:text-emerald-400 text-right text-sm">
                        +{formatNumber(totalSales)}
                      </td>

                      <td className="px-3.5 py-3.5 font-mono font-semibold text-slate-600 dark:text-slate-300 text-right">
                        {formatNumber(r.expectedCash || 0)}
                      </td>

                      <td className="px-3.5 py-3.5 font-mono font-bold text-slate-900 dark:text-white text-right text-sm">
                        {formatNumber(r.actualCash || 0)}
                      </td>

                      <td className="px-3.5 py-3.5 font-mono font-bold text-right text-sm">
                        <span className={diff === 0 ? 'text-emerald-600 dark:text-emerald-400' : diff < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-primary-600 dark:text-primary-400'}>
                          {diff > 0 ? '+' : ''}{formatNumber(diff)}
                        </span>
                      </td>

                      <td className="px-3.5 py-3.5 font-mono font-bold text-primary-600 dark:text-primary-400 text-right">
                        {formatNumber(nextFloat || 0)}
                      </td>

                      <td className="px-3.5 py-3.5 text-center">
                        <span className={`inline-block px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                          r.status === 'matched'
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                            : r.status === 'shortage'
                              ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60'
                              : 'bg-primary-50 dark:bg-primary-950/50 text-primary-700 dark:text-primary-300 border-primary-200 dark:border-primary-800/60'
                        }`}>
                          {t(r.status)}
                        </span>
                      </td>

                      <td className="px-3.5 py-3.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => setActiveReport(r)}
                            title={isAr ? 'عرض تقرير الإقفال بالتفصيل' : 'View Details'}
                            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-primary-50 dark:bg-slate-800 dark:hover:bg-primary-950/40 text-primary-600 dark:text-primary-400 flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Eye size={16} />
                          </button>

                          <button
                            onClick={() => handlePrintThermal(r)}
                            title={isAr ? 'طباعة بون حراري (80mm)' : 'Print Thermal 80mm'}
                            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Printer size={16} />
                          </button>

                          <button
                            onClick={() => handlePrintA4Pdf(r)}
                            title={isAr ? 'تصدير PDF (A4)' : 'Export A4 PDF'}
                            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-primary-50 dark:bg-slate-800 dark:hover:bg-primary-950/40 text-slate-700 dark:text-slate-300 hover:text-primary-600 dark:hover:text-primary-400 flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <FileText size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={11} className="px-4 py-14 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center">
                        <Clock size={26} />
                      </div>
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                        {isAr ? 'لا توجد تقارير إقفال مطابقة للفترة المحددة' : 'No closing reports found'}
                      </p>
                      <p className="text-xs text-slate-400 max-w-sm">
                        {isAr ? 'يمكنك تعديل فلاتر البحث أو تنفيذ إقفال للوردية الحالية' : 'Adjust filters or close current shift'}
                      </p>
                      {onNavigate && (
                        <button
                          type="button"
                          onClick={() => onNavigate('closing')}
                          className="mt-1 px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs transition-colors cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Wallet size={15} />
                          <span>{isAr ? 'إقفال الوردية الحالية' : 'Close Current Shift'}</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {filteredReports.length > visibleReportsCount && (
            <div className="p-3 text-center border-t border-slate-200 dark:border-slate-700/80">
              <button
                type="button"
                onClick={() => setVisibleReportsCount(v => v + 50)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
              >
                {isAr
                  ? `عرض المزيد (${filteredReports.length - visibleReportsCount} تقرير متبقٍ)`
                  : `Load more (${filteredReports.length - visibleReportsCount} remaining)`}
              </button>
            </div>
          )}
        </div>
      </Card>

      {/* 5. نافذة منبثقة لعرض تفاصيل الإقفال الشاملة (Detailed Modal) */}
      {activeReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-fade-in">
          <div className="max-w-2xl w-full max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5">
            
            {/* ترويسة المودال */}
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary-500/10 border border-primary-500/20 text-primary-600 dark:text-primary-400 flex items-center justify-center">
                  <FileText size={20} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-slate-100">
                    {isAr ? 'تفاصيل إقفال الوردية اليومي' : 'Shift Closing Details'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {activeReport.date} • {activeReport.id || 'CLOSING'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveReport(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* شريط حالة الجرد والفارق */}
            <div className={`p-4 rounded-2xl border flex items-center justify-between ${
              activeReport.status === 'matched'
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                : activeReport.status === 'shortage'
                  ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-300'
                  : 'bg-primary-50 dark:bg-primary-950/30 border-primary-200 dark:border-primary-500/30 text-primary-800 dark:text-primary-300'
            }`}>
              <div>
                <span className="text-xs font-bold block">{isAr ? 'نتيجة مطابقة الخزينة والدرج:' : 'Audit Result:'}</span>
                <span className="text-sm font-black">
                  {activeReport.difference === 0
                    ? (isAr ? 'مطابق تماماً (لا عجز ولا زيادة)' : 'Perfect Match')
                    : activeReport.difference < 0
                      ? (isAr ? `يوجد عجز نقدي بمقدار ${formatNumber(Math.abs(activeReport.difference))} ج.م` : 'Cash shortage')
                      : (isAr ? `يوجد زيادة نقدية بمقدار ${formatNumber(activeReport.difference)} ج.م` : 'Cash surplus')}
                </span>
              </div>
              <div className="text-left font-mono font-black text-lg">
                {activeReport.difference > 0 ? '+' : ''}{formatNumber(activeReport.difference)} {t('egp')}
              </div>
            </div>

            {/* تفاصيل حركة درج النقدية */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 space-y-2.5">
                <h4 className="text-xs font-bold text-primary-600 dark:text-primary-400 border-b border-slate-200 dark:border-slate-700/80 pb-2 mb-3">
                  {isAr ? '1. حركة درج النقدية' : 'Cash Drawer Flow'}
                </h4>
                
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">{isAr ? 'الرصيد الافتتاحي (بداية اليوم):' : 'Opening balance:'}</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{formatNumber(activeReport.openingBalance || 0)} {t('egp')}</span>
                </div>

                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">{isAr ? '(+) مبيعات نقدي المحصلة:' : '(+) Cash Sales:'}</span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">+{formatNumber(activeReport.cashSales || 0)} {t('egp')}</span>
                </div>

                {activeReport.deposits ? (
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">{isAr ? '(+) إيداعات نقدية للدرج:' : '(+) Deposits:'}</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">+{formatNumber(activeReport.deposits)} {t('egp')}</span>
                  </div>
                ) : null}

                {activeReport.withdrawals ? (
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">{isAr ? '(-) مسحوبات من الدرج:' : '(-) Withdrawals:'}</span>
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400">-{formatNumber(activeReport.withdrawals)} {t('egp')}</span>
                  </div>
                ) : null}

                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">{isAr ? '(-) المصروفات النقدية:' : '(-) Expenses:'}</span>
                  <span className="font-mono font-bold text-rose-600 dark:text-rose-400">-{formatNumber(activeReport.totalExpenses || 0)} {t('egp')}</span>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-700/80 flex justify-between text-xs font-bold">
                  <span className="text-slate-700 dark:text-slate-200">{isAr ? '(=) النقدية المتوقعة بالدرج:' : 'Expected in Drawer:'}</span>
                  <span className="font-mono text-primary-600 dark:text-primary-400">{formatNumber(activeReport.expectedCash || 0)} {t('egp')}</span>
                </div>
              </div>

              {/* تفاصيل المبيعات الشاملة والجرد الفعلي */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 space-y-2.5">
                <h4 className="text-xs font-bold text-rose-600 dark:text-rose-400 border-b border-slate-200 dark:border-slate-700/80 pb-2 mb-3">
                  {isAr ? '2. إجمالي المبيعات والجرد الفعلي' : 'Sales & Counted Cash'}
                </h4>

                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">{isAr ? 'المبيعات النقدية:' : 'Cash sales:'}</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{formatNumber(activeReport.cashSales || 0)} {t('egp')}</span>
                </div>

                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">{isAr ? 'مدفوعات الفيزا والبطاقات:' : 'Card payments:'}</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{formatNumber(activeReport.cardSales || 0)} {t('egp')}</span>
                </div>

                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">{isAr ? 'المحافظ والتحويل البنكي (انستا):' : 'Wallets & Bank Transfer (Insta):'}</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{formatNumber(activeReport.walletSales || 0)} {t('egp')}</span>
                </div>

                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">{isAr ? 'المبيعات الآجلة (ديون):' : 'Credit sales:'}</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{formatNumber(activeReport.creditSales || 0)} {t('egp')}</span>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-700/80 flex justify-between text-xs font-bold">
                  <span className="text-slate-700 dark:text-slate-200">{isAr ? 'إجمالي المبيعات الشامل:' : 'Total Sales:'}</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400">+{formatNumber(activeReport.totalClosingAmount || activeReport.cashSales || 0)} {t('egp')}</span>
                </div>

                <div className="p-2.5 bg-rose-50 dark:bg-slate-900/80 rounded-xl border border-rose-300 dark:border-rose-500/20 flex justify-between items-center text-xs">
                  <span className="font-bold text-rose-800 dark:text-rose-300">{isAr ? 'النقدية الفعلية المحصاة:' : 'Actual Cash Counted:'}</span>
                  <span className="font-mono font-black text-rose-700 dark:text-rose-400 text-sm">{formatNumber(activeReport.actualCash || 0)} {t('egp')}</span>
                </div>
              </div>
            </div>

            {/* الملاحظات والمعلومات الإضافية */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/30 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 flex flex-col sm:flex-row justify-between gap-3">
              <div>
                <span className="text-slate-400 dark:text-slate-500 block mb-0.5">{isAr ? 'الكاشير المسؤول عن التقفيل:' : 'Cashier:'}</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{activeReport.performedBy || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 dark:text-slate-500 block mb-0.5">{isAr ? 'المتبقي في الدرج للوردية القادمة:' : 'Retained for next shift:'}</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{formatNumber(activeReport.retainedInDrawer || activeReport.actualCash || 0)} {t('egp')}</span>
              </div>
              {activeReport.notes ? (
                <div className="sm:max-w-xs">
                  <span className="text-slate-400 dark:text-slate-500 block mb-0.5">{isAr ? 'ملاحظات:' : 'Notes:'}</span>
                  <span className="text-slate-800 dark:text-slate-300">{activeReport.notes}</span>
                </div>
              ) : null}
            </div>

            {/* أزرار الإجراءات داخل المودال */}
            <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <Button
                variant="secondary"
                onClick={() => handlePrintThermal(activeReport)}
                className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
              >
                <Printer size={16} />
                <span>{isAr ? 'طباعة إيصال حراري (80mm)' : 'Thermal Receipt'}</span>
              </Button>

              <Button
                variant="primary"
                onClick={() => handlePrintA4Pdf(activeReport)}
                className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white shadow-md shadow-primary-600/20"
              >
                <FileText size={16} />
                <span>{isAr ? 'تصدير / طباعة PDF كاملة (A4)' : 'Export Full A4 PDF'}</span>
              </Button>

              <Button
                variant="secondary"
                onClick={() => setActiveReport(null)}
                className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400"
              >
                {isAr ? 'إغلاق' : 'Close'}
              </Button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};

export default ClosingHistoryPage;
