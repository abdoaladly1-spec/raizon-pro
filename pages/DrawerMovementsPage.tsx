import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  Wallet, Plus, ArrowUp, ArrowDown, Search, Trash2, Calendar, Clock, X, Download, Printer, RefreshCw
} from '../components/Icons';
import { exportToCSV } from '../lib/exportUtils';
import { printTableReport } from '../lib/printBridge';
import { Card, ConfirmModal, ModalShell } from '../components/ui';
import { belongsToBranch, calcBranchDrawerState } from '../lib/analytics';
import { localIsoToday, toIsoDate } from '../lib/dates';
import { round2 } from '../lib/payments';
import {
  calculateFeeByPer1000,
  DEFAULT_FEE_PER_1000,
} from '../lib/paymentFees';

const CHANNEL_LABELS: Record<'drawer' | 'wallet' | 'instapay', string> = {
  drawer: 'الدرج',
  wallet: 'المحفظة',
  instapay: 'إنستاباي / بنكي',
};
const QUICK_AMOUNTS = [50, 100, 200, 500, 1000];

const getArabicDayName = (dateStr?: string, timestamp?: number) => {
  try {
    const dt = timestamp ? new Date(timestamp) : dateStr ? new Date(dateStr) : new Date();
    if (isNaN(dt.getTime())) return '';
    return new Intl.DateTimeFormat('ar-EG', { weekday: 'long' }).format(dt);
  } catch {
    return '';
  }
};

export const DrawerMovementsPage: React.FC = () => {
  const {
    state,
    addDrawerMovement,
    deleteDrawerMovement,
    formatNumber,
    formatDate,
    formatTime,
    language,
    addToast,
    currentUser
  } = useApp();

  const isAr = language === 'ar';
  const todayStr = useMemo(() => localIsoToday(), []);
  const thisMonthStr = useMemo(() => todayStr.slice(0, 7), [todayStr]);

  const currentLocId = String(state.settings.currentLocationId || state.locations?.[0]?.id || '1');
  const currentBranchName = useMemo(
    () => state.locations?.find(l => String(l.id) === String(currentLocId))?.name,
    [state.locations, currentLocId]
  );

  const [typeFilter, setTypeFilter] = useState<'all' | 'deposit' | 'withdrawal'>('all');
  const [channelFilter, setChannelFilter] = useState<'all' | 'drawer' | 'wallet' | 'instapay'>('all');
  const [periodFilter, setPeriodFilter] = useState<'all' | 'today' | 'week' | 'month' | 'year' | 'custom'>('all');
  const [customFrom, setCustomFrom] = useState(todayStr);
  const [customTo, setCustomTo] = useState(todayStr);
  const [searchQuery, setSearchQuery] = useState('');

  // Add movement modal state
  const [showModal, setShowModal] = useState(false);
  const [movementType, setMovementType] = useState<'deposit' | 'withdrawal'>('deposit');
  const [movementChannel, setMovementChannel] = useState<'drawer' | 'wallet' | 'instapay'>('drawer');
  const [movementAmount, setMovementAmount] = useState('');
  const [movementReason, setMovementReason] = useState('');
  const [formError, setFormError] = useState('');

  // Internal channel transfer modal state (درج ↔ محفظة ↔ إنستاباي)
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferFrom, setTransferFrom] = useState<'drawer' | 'wallet' | 'instapay'>('drawer');
  const [transferTo, setTransferTo] = useState<'drawer' | 'wallet' | 'instapay'>('wallet');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNotes, setTransferNotes] = useState('');
  const [transferError, setTransferError] = useState('');

  const drawerState = useMemo(() => {
    return calcBranchDrawerState({
      closingReports: state.closingReports,
      settings: state.settings,
      drawerMovements: state.drawerMovements,
      invoices: state.invoices,
      customerPayments: state.customerPayments,
      expenses: state.expenses,
      returns: state.returns,
      staffPayments: state.staffPayments,
      currentDate: todayStr,
      locationId: currentLocId,
      branchName: currentBranchName,
    });
  }, [
    state.closingReports, state.settings, state.drawerMovements, state.invoices,
    state.customerPayments, state.expenses, state.returns, state.staffPayments,
    todayStr, currentLocId, currentBranchName
  ]);

  const availableBalances = useMemo(() => ({
    drawer: Math.max(0, round2(drawerState.expectedCash)),
    wallet: Math.max(0, round2(drawerState.walletTotal)),
    instapay: Math.max(0, round2(drawerState.instapayTotal + drawerState.cardTotal)),
  }), [drawerState]);

  // Delete confirmation
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(60);

  const branchMovements = useMemo(() => {
    return (state.drawerMovements || [])
      .filter(m => belongsToBranch(m, currentLocId, currentBranchName))
      .slice()
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  }, [state.drawerMovements, currentLocId, currentBranchName]);

  const filteredMovements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const thisYearStr = todayStr.slice(0, 4);
    const weekAgoDate = new Date();
    weekAgoDate.setDate(weekAgoDate.getDate() - 6);
    const weekStartIso = `${weekAgoDate.getFullYear()}-${String(weekAgoDate.getMonth() + 1).padStart(2, '0')}-${String(weekAgoDate.getDate()).padStart(2, '0')}`;

    return branchMovements.filter(m => {
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      const ch = (m.channel || 'drawer') as 'drawer' | 'wallet' | 'instapay';
      if (channelFilter !== 'all' && ch !== channelFilter) return false;
      const iso = m.date ? toIsoDate(m.date, m.timestamp) : '';
      if (periodFilter === 'today' && iso !== todayStr) return false;
      if (periodFilter === 'week' && (!iso || iso < weekStartIso || iso > todayStr)) return false;
      if (periodFilter === 'month' && !iso.startsWith(thisMonthStr)) return false;
      if (periodFilter === 'year' && !iso.startsWith(thisYearStr)) return false;
      if (periodFilter === 'custom') {
        if (customFrom && (!iso || iso < customFrom)) return false;
        if (customTo && (!iso || iso > customTo)) return false;
      }
      if (q) {
        const hay = `${m.reason || ''} ${m.user || ''} ${m.amount || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [branchMovements, typeFilter, channelFilter, periodFilter, customFrom, customTo, searchQuery, todayStr, thisMonthStr]);

  const totals = useMemo(() => {
    let deposits = 0;
    let withdrawals = 0;
    filteredMovements.forEach(m => {
      const amt = Number(m.amount) || 0;
      if (m.type === 'deposit') deposits += amt;
      else withdrawals += amt;
    });
    return {
      deposits: round2(deposits),
      withdrawals: round2(withdrawals),
      net: round2(deposits - withdrawals)
    };
  }, [filteredMovements]);

  const handleOpenAdd = (type: 'deposit' | 'withdrawal') => {
    setMovementType(type);
    setMovementChannel('drawer');
    setMovementAmount('');
    setMovementReason('');
    setFormError('');
    setShowModal(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(movementAmount);
    if (isNaN(amount) || amount <= 0) {
      setFormError(isAr ? 'يرجى إدخال مبلغ صحيح أكبر من الصفر' : 'Please enter a valid amount');
      return;
    }
    if (movementType === 'withdrawal' && amount > availableBalances[movementChannel]) {
      setFormError(`المبلغ المطلوب أكبر من المتاح للسحب في ${CHANNEL_LABELS[movementChannel]} (${formatNumber(availableBalances[movementChannel])} ج.م)`);
      return;
    }
    if (!movementReason.trim()) {
      setFormError(isAr ? 'يرجى كتابة سبب الإيداع أو السحب' : 'Please enter a reason');
      return;
    }
    addDrawerMovement({
      type: movementType,
      channel: movementType === 'withdrawal' ? movementChannel : 'drawer',
      amount,
      reason: movementReason.trim()
    });
    setShowModal(false);
    setMovementAmount('');
    setMovementReason('');
    setFormError('');
    addToast(
      movementType === 'deposit'
        ? (isAr ? `تم تسجيل إيداع ${formatNumber(amount)} ج.م بنجاح` : 'Deposit recorded')
        : (isAr ? `تم تسجيل سحب ${formatNumber(amount)} ج.م بنجاح` : 'Withdrawal recorded'),
      'success'
    );
  };

  const handleExportExcel = () => {
    if (filteredMovements.length === 0) {
      addToast(isAr ? 'لا توجد حركات درج لتصديرها' : 'No drawer movements to export', 'info');
      return;
    }
    const headers = isAr
      ? ['م', 'النوع', 'القناة', 'التاريخ', 'اليوم', 'الوقت', 'المبلغ (ج.م)', 'السبب / البيان', 'المسؤول']
      : ['#', 'Type', 'Channel', 'Date', 'Day', 'Time', 'Amount', 'Reason', 'User'];
    const rows = filteredMovements.map((m, idx) => {
      const ch = (m.channel || 'drawer') as 'drawer' | 'wallet' | 'instapay';
      const amt = Number(m.amount) || 0;
      return [
        idx + 1,
        m.type === 'deposit' ? (isAr ? 'إيداع' : 'Deposit') : (isAr ? 'سحب' : 'Withdrawal'),
        CHANNEL_LABELS[ch] || ch,
        m.date || (m.timestamp ? toIsoDate('', m.timestamp) : '—'),
        getArabicDayName(m.date, m.timestamp) || '—',
        m.timestamp ? new Date(m.timestamp).toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit', hour12: true }) : '—',
        m.type === 'deposit' ? amt : -amt,
        m.reason || '—',
        m.user || '—',
      ];
    });
    exportToCSV(`حركات_الدرج_${todayStr}`, headers, rows);
    addToast(isAr ? 'تم تصدير حركات الدرج بصيغة Excel بنجاح' : 'Drawer movements exported to Excel', 'success');
  };

  const handlePrintMovements = () => {
    printTableReport({
      title: isAr ? 'تقرير حركات الدرج (الإيداعات والسحوبات)' : 'Drawer Movements Report',
      subtitle: currentBranchName,
      shopName: state.settings.shopName || 'Flare One',
      rtl: isAr,
      headers: isAr
        ? ['م', 'النوع', 'القناة', 'التاريخ', 'الوقت', 'المبلغ (ج.م)', 'السبب / البيان', 'المسؤول']
        : ['#', 'Type', 'Channel', 'Date', 'Time', 'Amount', 'Reason', 'User'],
      rows: filteredMovements.map((m, idx) => {
        const ch = (m.channel || 'drawer') as 'drawer' | 'wallet' | 'instapay';
        const amt = Number(m.amount) || 0;
        return [
          idx + 1,
          m.type === 'deposit' ? (isAr ? 'إيداع' : 'Deposit') : (isAr ? 'سحب' : 'Withdrawal'),
          CHANNEL_LABELS[ch] || ch,
          m.date || (m.timestamp ? toIsoDate('', m.timestamp) : '—'),
          m.timestamp ? new Date(m.timestamp).toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit', hour12: true }) : '—',
          `${m.type === 'deposit' ? '+' : '-'}${amt.toLocaleString('en-US')}`,
          m.reason || '—',
          m.user || '—',
        ];
      }),
      summary: [
        { label: isAr ? 'إجمالي الإيداعات' : 'Total Deposits', value: `+${formatNumber(totals.deposits)} ج.م` },
        { label: isAr ? 'إجمالي السحوبات' : 'Total Withdrawals', value: `-${formatNumber(totals.withdrawals)} ج.م` },
        { label: isAr ? 'صافي الحركة' : 'Net', value: `${totals.net >= 0 ? '+' : ''}${formatNumber(totals.net)} ج.م` },
      ],
    });
  };

  const handleOpenSafeDrop = () => {
    setMovementType('withdrawal');
    setMovementChannel('drawer');
    setMovementAmount('');
    setMovementReason('توريد للخزينة / الإدارة');
    setFormError('');
    setShowModal(true);
  };

  const handleTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = round2(parseFloat(transferAmount || '0'));
    if (isNaN(amt) || amt <= 0) {
      setTransferError(isAr ? 'يرجى إدخال مبلغ صحيح أكبر من الصفر' : 'Enter a valid amount');
      return;
    }
    if (transferFrom === transferTo) {
      setTransferError(isAr ? 'يجب اختيار قناتين مختلفتين للتحويل' : 'Select two different channels');
      return;
    }
    const maxAvail = availableBalances[transferFrom];
    if (amt > maxAvail + 0.01) {
      setTransferError(
        isAr
          ? `الرصيد المتاح في ${CHANNEL_LABELS[transferFrom]} (${formatNumber(maxAvail)} ج.م) أقل من مبلغ التحويل`
          : `Insufficient balance in ${CHANNEL_LABELS[transferFrom]}`
      );
      return;
    }
    const noteSuffix = transferNotes.trim() ? ` — ${transferNotes.trim()}` : '';
    addDrawerMovement({
      type: 'withdrawal',
      channel: transferFrom,
      amount: amt,
      reason: `تحويل داخلي إلى ${CHANNEL_LABELS[transferTo]}${noteSuffix}`,
      date: todayStr,
      user: currentUser?.name || 'Admin',
      locationId: currentLocId,
    });
    addDrawerMovement({
      type: 'deposit',
      channel: transferTo,
      amount: amt,
      reason: `تحويل داخلي من ${CHANNEL_LABELS[transferFrom]}${noteSuffix}`,
      date: todayStr,
      user: currentUser?.name || 'Admin',
      locationId: currentLocId,
    });
    addToast(
      isAr
        ? `تم تحويل ${formatNumber(amt)} ج.م من ${CHANNEL_LABELS[transferFrom]} إلى ${CHANNEL_LABELS[transferTo]} بنجاح`
        : `Transferred ${amt} EGP successfully`,
      'success'
    );
    setShowTransferModal(false);
    setTransferAmount('');
    setTransferNotes('');
    setTransferError('');
  };

  return (
    <div className="space-y-5 animate-fade-in" dir="rtl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-primary-600 text-white flex items-center justify-center shadow-xs shrink-0">
            <Wallet size={22} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {isAr ? 'الإيداعات والسحوبات' : 'Deposits & Withdrawals'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isAr
                ? `سجل كامل لحركات الإيداع والسحب والتحويل بين القنوات • إجمالي المورّد للإدارة: ${formatNumber(drawerState.totalTransferredToSafe)} ج.م`
                : `Complete log of deposits, withdrawals & transfers • Total Safe Drops: ${formatNumber(drawerState.totalTransferredToSafe)} EGP`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTransferError('');
              setTransferAmount('');
              setTransferNotes('');
              setShowTransferModal(true);
            }}
            className="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw size={14} />
            <span>{isAr ? 'تحويل بين القنوات' : 'Channel Transfer'}</span>
          </button>
          <button
            type="button"
            onClick={handleOpenSafeDrop}
            className="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowUp size={14} />
            <span>{isAr ? 'توريد للإدارة' : 'Safe Drop'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrintMovements}
            className="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer size={15} className="text-primary-600 dark:text-primary-400" />
            <span>{isAr ? 'طباعة' : 'Print'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download size={15} />
            <span>{isAr ? 'تصدير Excel' : 'Export Excel'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenAdd('deposit')}
            className="px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus size={15} />
            <span>{isAr ? 'تسجيل إيداع' : 'Add Deposit'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenAdd('withdrawal')}
            className="px-4 py-2.5 rounded-xl text-xs font-bold bg-rose-700 hover:bg-rose-800 text-white shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowDown size={15} />
            <span>{isAr ? 'تسجيل سحب' : 'Add Withdrawal'}</span>
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-1">
            {isAr ? 'إجمالي الإيداعات' : 'Total Deposits'}
          </span>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums" dir="ltr">
            +{formatNumber(totals.deposits)} <span className="text-xs font-normal text-slate-400">ج.م</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-1">
            {isAr ? 'صافي الحركات' : 'Net Movements'}
          </span>
          <div
            className={`text-2xl font-bold font-mono tabular-nums ${
              totals.net > 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : totals.net < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-700 dark:text-slate-200'
            }`}
            dir="ltr"
          >
            {totals.net > 0 ? `+${formatNumber(totals.net)}` : formatNumber(totals.net)} <span className="text-xs font-normal text-slate-400">ج.م</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-1">
            {isAr ? 'إجمالي السحوبات' : 'Total Withdrawals'}
          </span>
          <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 font-mono tabular-nums" dir="ltr">
            -{formatNumber(totals.withdrawals)} <span className="text-xs font-normal text-slate-400">ج.م</span>
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 rounded-2xl shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            {([
              ['all', isAr ? 'الكل' : 'All'],
              ['deposit', isAr ? 'الإيداعات' : 'Deposits'],
              ['withdrawal', isAr ? 'السحوبات' : 'Withdrawals']
            ] as ['all' | 'deposit' | 'withdrawal', string][]).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTypeFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  typeFilter === key
                    ? 'bg-primary-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            {([
              ['all', isAr ? 'الكل' : 'All'],
              ['drawer', isAr ? 'نقدي' : 'Cash'],
              ['wallet', isAr ? 'محفظة' : 'Wallet'],
              ['instapay', isAr ? 'إنستاباي' : 'InstaPay'],
            ] as ['all' | 'drawer' | 'wallet' | 'instapay', string][]).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setChannelFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  channelFilter === key
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            {([
              ['all', isAr ? 'كل الأوقات' : 'All Time'],
              ['today', isAr ? 'اليوم' : 'Today'],
              ['week', isAr ? 'أسبوع' : 'Week'],
              ['month', isAr ? 'هذا الشهر' : 'Month'],
              ['year', isAr ? 'عام' : 'Year'],
              ['custom', isAr ? 'مخصص' : 'Custom'],
            ] as ['all' | 'today' | 'week' | 'month' | 'year' | 'custom', string][]).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriodFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  periodFilter === key
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {periodFilter === 'custom' && (
            <div className="inline-flex flex-wrap items-center gap-2 text-xs">
              <label className="inline-flex items-center gap-1.5 font-bold text-slate-600 dark:text-slate-300">
                <span>{isAr ? 'من:' : 'From:'}</span>
                <input
                  type="date"
                  value={customFrom}
                  onChange={e => setCustomFrom(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white outline-none focus:border-primary-500"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 font-bold text-slate-600 dark:text-slate-300">
                <span>{isAr ? 'إلى:' : 'To:'}</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={e => setCustomTo(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white outline-none focus:border-primary-500"
                />
              </label>
            </div>
          )}
        </div>

        <div className="relative w-full sm:w-64">
          <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isAr ? 'بحث بالسبب أو المسؤول...' : 'Search by reason or user...'}
            className="w-full pr-9 pl-8 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-primary-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <Card className="overflow-hidden border border-slate-200 dark:border-slate-800 rounded-2xl p-0!">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold">
              <tr>
                <th className="py-3.5 px-4">{isAr ? 'النوع (إيداع / سحب)' : 'Type'}</th>
                <th className="py-3.5 px-4">{isAr ? 'اليوم والتاريخ' : 'Day & Date'}</th>
                <th className="py-3.5 px-4">{isAr ? 'المبلغ' : 'Amount'}</th>
                <th className="py-3.5 px-4">{isAr ? 'السبب' : 'Reason'}</th>
                <th className="py-3.5 px-4">{isAr ? 'المسؤول' : 'By'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredMovements.length > 0 ? (
                filteredMovements.slice(0, visibleCount).map(m => {
                  const isDeposit = m.type === 'deposit';
                  const dayName = getArabicDayName(m.date, m.timestamp);
                  const dateLabel = m.timestamp ? formatDate(new Date(m.timestamp)) : m.date;
                  const timeLabel = m.timestamp ? formatTime(new Date(m.timestamp)) : '';
                  return (
                    <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                              isDeposit
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
                                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25'
                            }`}
                          >
                            {isDeposit ? <ArrowUp size={13} /> : <ArrowDown size={13} />}
                            <span>{isDeposit ? (isAr ? 'إيداع' : 'Deposit') : (isAr ? 'سحب' : 'Withdrawal')}</span>
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            {CHANNEL_LABELS[m.channel || 'drawer']}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex flex-col">
                          <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            <Calendar size={12} className="text-slate-400" />
                            <span>{dayName ? `${dayName} · ` : ''}{dateLabel}</span>
                          </span>
                          {timeLabel && (
                            <span className="text-[11px] text-slate-400 font-mono flex items-center gap-1 mt-0.5">
                              <Clock size={11} />
                              <span>{timeLabel}</span>
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`font-mono font-bold text-sm tabular-nums inline-flex items-center gap-1 ${
                            isDeposit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          <span dir="ltr">{isDeposit ? '+' : '-'}{formatNumber(m.amount)}</span>
                          <span className="text-xs font-bold">ج.م</span>
                        </span>
                      </td>

                      <td className="py-3 px-4 text-slate-700 dark:text-slate-200 font-medium max-w-xs">
                        {m.reason || '-'}
                      </td>

                      <td className="py-3 px-4 text-slate-500 dark:text-slate-400 font-semibold">
                        {m.user || '-'}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400 text-xs">
                    {isAr ? 'لا توجد حركات إيداع أو سحب مسجلة حالياً' : 'No drawer movements recorded'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          {filteredMovements.length > visibleCount && (
            <div className="p-3 text-center border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setVisibleCount(v => v + 60)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
              >
                {isAr
                  ? `عرض المزيد (${filteredMovements.length - visibleCount} حركة متبقية)`
                  : `Load more (${filteredMovements.length - visibleCount} remaining)`}
              </button>
            </div>
          )}
        </div>
      </Card>

      {/* Add Modal */}
      {showModal && (
        <ModalShell
          title={movementType === 'deposit' ? 'تسجيل إيداع بالدرج' : `تسجيل سحب من ${CHANNEL_LABELS[movementChannel]}`}
          onClose={() => { setShowModal(false); setFormError(''); }}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleSubmit} className="space-y-4 text-xs" dir="rtl">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => { setMovementType('deposit'); setFormError(''); }}
                className={`py-2 rounded-lg font-bold transition-colors cursor-pointer ${
                  movementType === 'deposit'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                + إيداع بالدرج
              </button>
              <button
                type="button"
                onClick={() => { setMovementType('withdrawal'); setFormError(''); }}
                className={`py-2 rounded-lg font-bold transition-colors cursor-pointer ${
                  movementType === 'withdrawal'
                    ? 'bg-rose-700 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                - سحب
              </button>
            </div>

            {movementType === 'withdrawal' && (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">جهة السحب</label>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {(['drawer', 'wallet', 'instapay'] as const).map(ch => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => { setMovementChannel(ch); setFormError(''); }}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                        movementChannel === ch
                          ? 'bg-primary-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {CHANNEL_LABELS[ch]}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400 font-semibold">
                    المتاح للسحب في {CHANNEL_LABELS[movementChannel]}:
                  </span>
                  <strong className="font-mono font-bold text-emerald-600 dark:text-emerald-400" dir="ltr">
                    {formatNumber(availableBalances[movementChannel])} ج.م
                  </strong>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">المبلغ (ج.م)</label>
              <input
                type="number"
                min="0.1"
                step="any"
                value={movementAmount}
                onChange={e => setMovementAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-bold outline-none focus:border-primary-500 font-mono"
                autoFocus
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {QUICK_AMOUNTS.map(val => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => { setMovementAmount(String(val)); setFormError(''); }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                      movementAmount === String(val)
                        ? 'bg-primary-600 text-white border-primary-600'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {val} ج.م
                  </button>
                ))}
              </div>
            </div>

            {state.settings?.paymentFeeMode === 'tiered' && Number(movementAmount) > 0 && (() => {
              const per1000 = movementType === 'deposit'
                ? (state.settings?.depositFeePer1000 ?? DEFAULT_FEE_PER_1000)
                : (state.settings?.withdrawalFeePer1000 ?? DEFAULT_FEE_PER_1000);
              const fee = calculateFeeByPer1000(Number(movementAmount), per1000);
              if (fee <= 0) return null;
              return (
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-blue-500/10 border border-blue-500/25 text-xs">
                  <span className="font-bold text-blue-700 dark:text-blue-300">
                    {movementType === 'deposit' ? 'رسوم الإيداع المقررة:' : 'رسوم السحب المقررة:'}
                  </span>
                  <div className="flex items-center gap-2">
                    <strong className="font-mono font-black text-emerald-600 dark:text-emerald-400">+{fee} ج.م</strong>
                    <button
                      type="button"
                      onClick={() => {
                        const base = Number(movementAmount) || 0;
                        setMovementAmount(String(round2(base + fee)));
                        if (!movementReason.trim()) {
                          setMovementReason(`${movementType === 'deposit' ? 'إيداع' : 'سحب'} شامل رسوم ${fee} ج.م`);
                        }
                      }}
                      className="px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold cursor-pointer"
                    >
                      إضافة للمبلغ
                    </button>
                  </div>
                </div>
              );
            })()}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">السبب</label>
              <input
                value={movementReason}
                onChange={e => setMovementReason(e.target.value)}
                placeholder={movementType === 'deposit' ? 'مثال: إيداع فكة إضافية للدرج' : 'مثال: سحب مصروفات أو توريد للخزينة'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs outline-none focus:border-primary-500"
              />
            </div>

            {formError && <p className="text-rose-600 dark:text-rose-400 text-xs font-bold">{formError}</p>}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => { setShowModal(false); setFormError(''); }}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className={`px-5 py-2 rounded-xl text-white font-bold text-xs cursor-pointer transition-colors ${
                  movementType === 'deposit'
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-rose-700 hover:bg-rose-800'
                }`}
              >
                {movementType === 'deposit' ? 'تأكيد الإيداع' : 'تأكيد السحب'}
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Channel Transfer Modal (تحويل داخلي بين الدرج والمحفظة وإنستاباي) */}
      {showTransferModal && (
        <ModalShell
          title={isAr ? 'تحويل داخلي بين القنوات (درج ↔ محفظة ↔ إنستاباي)' : 'Internal Channel Transfer'}
          onClose={() => { setShowTransferModal(false); setTransferError(''); }}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleTransferSubmit} className="space-y-4 text-right" dir="rtl">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">من قناة (الخصم)</label>
                <select
                  value={transferFrom}
                  onChange={e => setTransferFrom(e.target.value as any)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-bold"
                >
                  <option value="drawer">الدرج ({formatNumber(availableBalances.drawer)} ج.م)</option>
                  <option value="wallet">المحفظة ({formatNumber(availableBalances.wallet)} ج.م)</option>
                  <option value="instapay">إنستاباي / بنكي ({formatNumber(availableBalances.instapay)} ج.م)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">إلى قناة (الإضافة)</label>
                <select
                  value={transferTo}
                  onChange={e => setTransferTo(e.target.value as any)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-bold"
                >
                  <option value="drawer">الدرج ({formatNumber(availableBalances.drawer)} ج.م)</option>
                  <option value="wallet">المحفظة ({formatNumber(availableBalances.wallet)} ج.م)</option>
                  <option value="instapay">إنستاباي / بنكي ({formatNumber(availableBalances.instapay)} ج.م)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">المبلغ المحوّل (ج.م) *</label>
              <input
                type="number"
                min="1"
                step="any"
                required
                value={transferAmount}
                onChange={e => setTransferAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono font-black text-base text-center outline-none focus:border-primary-500"
                autoFocus
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">ملاحظات (اختياري)</label>
              <input
                type="text"
                value={transferNotes}
                onChange={e => setTransferNotes(e.target.value)}
                placeholder="مثال: تحويل كاش إلى فودافون كاش"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs outline-none focus:border-primary-500"
              />
            </div>

            {transferError && <p className="text-xs font-bold text-rose-600 dark:text-rose-400">{transferError}</p>}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => { setShowTransferModal(false); setTransferError(''); }}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs cursor-pointer"
              >
                تأكيد التحويل
              </button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* Delete Confirm */}
      <ConfirmModal
        isOpen={!!deleteId}
        title={isAr ? 'حذف حركة درج' : 'Delete Drawer Movement'}
        message={isAr ? 'هل أنت متأكد من حذف هذه الحركة من سجل الإيداعات والسحوبات؟' : 'Are you sure you want to delete this movement?'}
        confirmText={isAr ? 'نعم، احذف' : 'Delete'}
        cancelText={isAr ? 'إلغاء' : 'Cancel'}
        variant="danger"
        onConfirm={() => {
          if (deleteId) {
            deleteDrawerMovement(deleteId);
            setDeleteId(null);
            addToast(isAr ? 'تم حذف الحركة' : 'Movement deleted', 'info');
          }
        }}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
};
