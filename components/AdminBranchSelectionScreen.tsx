import React, { useState, useMemo, useEffect } from 'react';
import {
  Building, MapPin, Phone, ArrowLeft, Plus, Search,
  TrendingUp, Users, Wallet, FileText,
  LogOut, Sun, Moon, X, Download
} from './Icons';
import { Button, ModalShell } from './ui';
import { Location, Invoice } from '../types';
import { useApp } from '../context/AppContext';
import { isMainBranch, getStockForBranch } from '../lib/branchUtils';
import {
  countableInvoice,
  calcBranchDrawerState,
  belongsToBranch,
  byPaymentMethod
} from '../lib/analytics';
import { toIsoDate, localIsoToday } from '../lib/dates';
import { round2 } from '../lib/payments';
import { exportToCSV } from '../lib/exportUtils';
import { FLARE_ONE_LOGO_URI } from '../lib/logoData';

interface AdminBranchSelectionScreenProps {
  locations: Location[];
  onSelectBranch: (loc: Location) => void;
  onAddBranch: (name: string, address?: string, phone?: string) => void;
  userName: string;
  onLogout: () => void;
}

type PeriodKey = 'day' | 'week' | 'month' | 'year';
type FilterTab = 'all' | 'main' | 'staff';
type SortMetric = 'sales' | 'inv' | 'cust' | 'svc';

const PERIOD_META: Record<PeriodKey, { label: string; sub: string }> = {
  day: { label: 'اليوم', sub: 'إجمالي كافة الفروع لليوم الحالي' },
  week: { label: 'الأسبوع', sub: 'إجمالي كافة الفروع للأسبوع الحالي' },
  month: { label: 'الشهر', sub: 'إجمالي كافة الفروع للشهر الحالي' },
  year: { label: 'السنة', sub: 'إجمالي كافة الفروع للسنة الحالية' },
};

const BRANCH_COLORS = ['#10b981', '#64748b', '#0284c7', '#d97706', '#475569', '#0f766e'];

const getPaymentMethodLabelAr = (method?: string): string => {
  const m = String(method || 'cash').toLowerCase().trim();
  if (m === 'cash' || m === 'نقدي' || m === 'نقدية' || m === 'كاش') return 'نقدي';
  if (m === 'credit' || m === 'آجل' || m === 'اجل' || m === 'دين') return 'آجل';
  if (m === 'instapay' || m === 'card' || m === 'visa' || m === 'bank') return 'تحويل / إنستاباي';
  if (m === 'wallet' || m === 'محفظة' || m === 'محافظ') return 'محفظة إلكترونية';
  if (m === 'split' || m === 'mixed' || m === 'مقسم') return 'دفع مقسم';
  return method || 'نقدي';
};

const getWeekStartIso = (todayIso: string): string => {
  const [y, m, d] = todayIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  // الأسبوع في مصر يبدأ السبت (day 6)
  const day = dt.getDay();
  const diffToSat = (day + 1) % 7;
  dt.setDate(dt.getDate() - diffToSat);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
};

export const AdminBranchSelectionScreen: React.FC<AdminBranchSelectionScreenProps> = ({
  locations,
  onSelectBranch,
  onAddBranch,
  userName,
  onLogout
}) => {
  const { state, formatNumber, formatDate, formatTime, theme, toggleTheme, addToast } = useApp();

  const [period, setPeriod] = useState<PeriodKey>('day');
  const [filterType, setFilterType] = useState<FilterTab>('all');
  const [sortBy, setSortBy] = useState<SortMetric>('sales');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [inspectBranch, setInspectBranch] = useState<Location | null>(null);
  const [activatingBranchId, setActivatingBranchId] = useState<string | null>(null);

  // New branch form state
  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchAddress, setNewBranchAddress] = useState('');
  const [newBranchPhone, setNewBranchPhone] = useState('');
  const [addError, setAddError] = useState('');

  const todayStr = useMemo(() => localIsoToday(), []);
  const weekStartStr = useMemo(() => getWeekStartIso(todayStr), [todayStr]);
  const thisMonthStr = useMemo(() => todayStr.slice(0, 7), [todayStr]);
  const thisYearStr = useMemo(() => todayStr.slice(0, 4), [todayStr]);

  const isInSelectedPeriod = (isoDate: string) => {
    if (!isoDate) return false;
    if (period === 'day') return isoDate === todayStr;
    if (period === 'week') return isoDate >= weekStartStr && isoDate <= todayStr;
    if (period === 'month') return isoDate.startsWith(thisMonthStr);
    return isoDate.startsWith(thisYearStr);
  };

  const formattedArabicDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(new Date());
    } catch {
      return formatDate(new Date());
    }
  }, [todayStr]);

  // Compute live stats for a specific branch
  const getBranchData = (loc: Location) => {
    const locId = String(loc.id);
    const isMain = isMainBranch(locId, locations);

    const branchInvoices = (state.invoices || []).filter(i =>
      countableInvoice(i) && belongsToBranch(i, locId, loc.name)
    );

    const periodInvoices = branchInvoices.filter(i => {
      const d = i.date ? toIsoDate(i.date, i.timestamp) : '';
      return isInSelectedPeriod(d);
    });

    const todayInvoices = branchInvoices.filter(i => {
      const d = i.date ? toIsoDate(i.date, i.timestamp) : '';
      return d === todayStr;
    });

    const monthInvoices = branchInvoices.filter(i => {
      const d = i.date ? toIsoDate(i.date, i.timestamp) : '';
      return d.startsWith(thisMonthStr);
    });

    const periodSales = round2(periodInvoices.reduce((sum, i) => sum + (Number(i.total) || 0), 0));
    const todaySales = round2(todayInvoices.reduce((sum, i) => sum + (Number(i.total) || 0), 0));
    const monthSales = round2(monthInvoices.reduce((sum, i) => sum + (Number(i.total) || 0), 0));
    const allTimeSales = round2(branchInvoices.reduce((sum, i) => sum + (Number(i.total) || 0), 0));

    const drawerState = calcBranchDrawerState({
      closingReports: state.closingReports,
      settings: state.settings,
      drawerMovements: state.drawerMovements,
      invoices: state.invoices,
      customerPayments: state.customerPayments,
      expenses: state.expenses,
      returns: state.returns,
      staffPayments: state.staffPayments,
      currentDate: todayStr,
      locationId: locId,
      branchName: loc.name,
    });

    const periodPay = byPaymentMethod(periodInvoices);
    let periodCash = periodPay.cash;
    let periodBankInstapay = round2(periodPay.card + periodPay.instapay);
    let periodWallet = periodPay.wallet;
    const periodCredit = periodPay.credit;

    (state.customerPayments || [])
      .filter(cp => belongsToBranch(cp, locId, loc.name) && isInSelectedPeriod(cp.date ? toIsoDate(cp.date, cp.timestamp) : ''))
      .forEach(cp => {
        const amt = Number(cp.amount) || 0;
        if (!cp.paymentMethod || cp.paymentMethod === 'cash') periodCash += amt;
        else if (cp.paymentMethod === 'card' || cp.paymentMethod === 'instapay') periodBankInstapay += amt;
        else if (cp.paymentMethod === 'wallet') periodWallet += amt;
      });

    periodCash = round2(periodCash);
    periodBankInstapay = round2(periodBankInstapay);
    periodWallet = round2(periodWallet);

    const branchUsers = (state.users || []).filter(u => {
      if (u.active === false) return false;
      if (u.locationId) return String(u.locationId) === locId;
      if (u.role === 'admin' || u.role === 'manager') return true;
      return isMain;
    });

    const cashierUsers = branchUsers.filter(u => u.role === 'cashier');
    const managerUsers = branchUsers.filter(u => u.role === 'admin' || u.role === 'manager');

    const branchStaff = (state.staff || []).filter(s => {
      if (!s.active) return false;
      if (!s.locationIds || s.locationIds.length === 0) return true;
      return s.locationIds.map(String).includes(locId);
    });

    const staffCashiers = branchStaff.filter(s => {
      const r = String(s.role || '').toLowerCase();
      return r.includes('كاشير') || r === 'cashier';
    });
    const staffManagers = branchStaff.filter(s => {
      const r = String(s.role || '').toLowerCase();
      return r.includes('مدير') || r === 'manager' || r === 'admin';
    });

    const cashierCount = Math.max(cashierUsers.length, staffCashiers.length);
    const managerCount = Math.max(managerUsers.length, staffManagers.length, 1);

    let stockItemsCount = 0;
    let lowStockAlertCount = 0;
    (state.items || []).forEach(item => {
      const qty = getStockForBranch(item, locId);
      if (qty > 0) stockItemsCount++;
      if (item.trackStock && qty <= (item.minStockAlert || 5)) lowStockAlertCount++;
    });

    const sortedInvoices = branchInvoices.slice().sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

    return {
      loc,
      locId,
      isMain,
      periodSales,
      periodInvoicesCount: periodInvoices.length,
      todaySales,
      todayInvoicesCount: todayInvoices.length,
      monthSales,
      allTimeSales,
      allTimeInvoicesCount: branchInvoices.length,
      periodCash,
      periodBankInstapay,
      periodWallet,
      periodCredit,
      todayCash: periodCash,
      todayBankInstapay: periodBankInstapay,
      todayWallet: periodWallet,
      todayCredit: periodCredit,
      todayExpensesTotal: drawerState.totalExpenses,
      todayReturnsTotal: drawerState.totalRefunds,
      estimatedCash: Math.max(0, drawerState.expectedCash),
      availableTransfer: Math.max(0, round2(drawerState.instapayTotal + drawerState.cardTotal)),
      availableWallet: Math.max(0, round2(drawerState.walletTotal)),
      branchStaff,
      cashierCount,
      managerCount,
      stockItemsCount,
      lowStockAlertCount,
      recentInvoices: sortedInvoices.slice(0, 10),
    };
  };

  const branchesData = useMemo(() => {
    return locations.map((loc, idx) => ({
      ...getBranchData(loc),
      color: isMainBranch(String(loc.id), locations) ? BRANCH_COLORS[0] : BRANCH_COLORS[(idx + 1) % BRANCH_COLORS.length]
    }));
  }, [locations, state.invoices, state.staff, state.users, state.items, state.expenses, state.returns, state.customerPayments, state.closingReports, period]);

  const corporateTotals = useMemo(() => {
    let sales = 0;
    let invoices = 0;
    let cash = 0;
    let transfer = 0;
    let wallet = 0;
    let totalCashInDrawers = 0;
    let totalTransferInBranches = 0;
    let totalWalletInBranches = 0;

    branchesData.forEach(b => {
      sales += b.periodSales;
      invoices += b.periodInvoicesCount;
      cash += b.periodCash;
      transfer += b.periodBankInstapay;
      wallet += b.periodWallet;
      totalCashInDrawers += b.estimatedCash;
      totalTransferInBranches += b.availableTransfer;
      totalWalletInBranches += b.availableWallet;
    });

    const avgInvoice = invoices > 0 ? round2(sales / invoices) : 0;
    const totalStaffCount = (state.staff || []).filter(s => s.active).length;
    const totalCatalogItems = (state.items || []).length;
    const topBranch = [...branchesData].sort((a, b) => b.periodSales - a.periodSales)[0];
    const totalAvailableLiquidity = round2(totalCashInDrawers + totalTransferInBranches + totalWalletInBranches);

    return {
      sales: round2(sales),
      invoices,
      avgInvoice,
      cash: round2(cash),
      transfer: round2(transfer),
      wallet: round2(wallet),
      totalCashInDrawers: round2(totalCashInDrawers),
      totalTransferInBranches: round2(totalTransferInBranches),
      totalWalletInBranches: round2(totalWalletInBranches),
      totalAvailableLiquidity,
      totalStaffCount,
      totalCatalogItems,
      topBranch
    };
  }, [branchesData, state.staff, state.items]);

  // Staff leaderboard for selected period
  const staffLeaderboard = useMemo(() => {
    const activeStaff = (state.staff || []).filter(s => s.active);
    const periodInvoices = (state.invoices || []).filter(i => {
      if (!countableInvoice(i)) return false;
      const d = i.date ? toIsoDate(i.date, i.timestamp) : '';
      return isInSelectedPeriod(d);
    });

    const rows = activeStaff.map(s => {
      const sName = String(s.name || '').trim().toLowerCase();
      const sId = String(s.id || '');
      const matchedInvoices = periodInvoices.filter(inv => {
        if (inv.staffId && String(inv.staffId) === sId) return true;
        if (inv.staffName && String(inv.staffName).trim().toLowerCase() === sName) return true;
        if (Array.isArray(inv.items) && inv.items.some((it: any) =>
          (it.staffId && String(it.staffId) === sId) ||
          (it.staffName && String(it.staffName).trim().toLowerCase() === sName)
        )) return true;
        return false;
      });

      const sales = round2(matchedInvoices.reduce((sum, i) => sum + (Number(i.total) || 0), 0));
      const inv = matchedInvoices.length;
      const custSet = new Set(matchedInvoices.map(i => i.customerPhone || i.customerName || String(i.id)));
      const svc = matchedInvoices.reduce((sum, i) => sum + (Array.isArray(i.items) ? i.items.reduce((q, it) => q + (Number(it.quantity) || 1), 0) : 0), 0);

      const branchLoc = locations.find(l => s.locationIds?.map(String).includes(String(l.id))) || locations[0];
      const branchMeta = branchesData.find(b => b.locId === String(branchLoc?.id)) || branchesData[0];

      return {
        id: s.id,
        name: s.name,
        branchName: branchMeta?.loc.name || 'الفرع الرئيسي',
        branchColor: branchMeta?.color || BRANCH_COLORS[0],
        sales,
        inv,
        cust: custSet.size,
        svc
      };
    });

    const q = searchQuery.trim().toLowerCase();
    return rows
      .filter(r => !q || r.name.toLowerCase().includes(q) || r.branchName.toLowerCase().includes(q))
      .sort((a, b) => (b[sortBy] - a[sortBy]) || (b.sales - a.sales));
  }, [state.staff, state.invoices, locations, branchesData, period, searchQuery, sortBy]);

  const filteredBranches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return branchesData.filter(b => {
      const matchesSearch = !q ||
        b.loc.name.toLowerCase().includes(q) ||
        (b.loc.address && b.loc.address.toLowerCase().includes(q)) ||
        (b.loc.phone && b.loc.phone.toLowerCase().includes(q));
      if (!matchesSearch) return false;
      if (filterType === 'main') return b.isMain;
      return true;
    });
  }, [branchesData, searchQuery, filterType]);

  const activateBranch = (loc: Location) => {
    if (activatingBranchId) return;
    setActivatingBranchId(loc.id);
    setTimeout(() => {
      onSelectBranch(loc);
    }, 350);
  };

  const handleCreateBranch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newBranchName.trim();
    if (!trimmed) {
      setAddError('يرجى كتابة اسم الفرع');
      return;
    }
    onAddBranch(trimmed, newBranchAddress.trim() || undefined, newBranchPhone.trim() || undefined);
    setNewBranchName('');
    setNewBranchAddress('');
    setNewBranchPhone('');
    setShowAddModal(false);
    setAddError('');
  };

  const handleExportReport = () => {
    const periodLabel = PERIOD_META[period].label;
    const headers = [
      'الفرع',
      'العنوان',
      `مبيعات ${periodLabel}`,
      'الفواتير',
      'نقدية الدرج',
      'نقدي',
      'تحويل / إنستاباي',
      'محافظ إلكترونية',
      'المديرون',
      'الكاشير',
      'المخزون المتوفر',
    ];
    const rows: (string | number)[][] = branchesData.map(b => [
      b.loc.name,
      b.loc.address || 'العنوان غير محدد',
      b.periodSales,
      b.periodInvoicesCount,
      b.estimatedCash,
      b.periodCash,
      b.periodBankInstapay,
      b.periodWallet,
      b.managerCount,
      b.cashierCount,
      b.stockItemsCount,
    ]);
    exportToCSV(`flare-one-overview-${period}-${todayStr}`, headers, rows);
    addToast(`تم تصدير تقرير ${periodLabel} بنجاح`, 'success');
  };

  // Keyboard shortcuts (1-9 enter branch, N add branch, Esc close modal)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((document.activeElement as HTMLElement)?.tagName)) {
        if (e.key === 'Escape') {
          setShowAddModal(false);
          setInspectBranch(null);
        }
        return;
      }
      if (e.key === 'Escape') {
        setShowAddModal(false);
        setInspectBranch(null);
        return;
      }
      const num = parseInt(e.key, 10);
      if (!isNaN(num) && num >= 1 && num <= locations.length) {
        e.preventDefault();
        const selected = locations[num - 1];
        if (selected) activateBranch(selected);
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setShowAddModal(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [locations, activatingBranchId]);

  const activeInspectData = useMemo(() => {
    if (!inspectBranch) return null;
    return getBranchData(inspectBranch);
  }, [inspectBranch, branchesData]);

  const periodLabel = PERIOD_META[period].label;
  const userInitial = (userName || 'A').trim().charAt(0).toUpperCase();

  return (
    <div
      className="min-h-screen bg-[#f4f6f9] dark:bg-[#0b111b] text-[#0f172a] dark:text-[#f1f5f9] font-cairo transition-colors selection:bg-[#12a875]/20"
      style={{ fontFamily: "'Cairo', Tahoma, sans-serif" }}
      dir="rtl"
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-7 pb-16">

        {/* 1. TOP BAR */}
        <header className="rz-no-override relative flex items-center gap-4 h-16 border-b border-slate-200/90 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center p-1.5 shrink-0">
              <img src={FLARE_ONE_LOGO_URI} alt="فلير وان" className="w-full h-full object-contain" />
            </span>
            <div>
              <b className="block text-[15px] font-bold leading-tight">فلير وان</b>
              <small className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400">مركز الفروع الموحد</small>
            </div>
          </div>

          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-cairo text-[18px] sm:text-[20px] font-bold text-slate-900 dark:text-slate-100 leading-none whitespace-nowrap pointer-events-none">
            نظرة عامة
          </span>

          <div className="flex-1" />

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="تبديل المظهر"
            title={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
            className="w-8 h-8 rounded-lg grid place-items-center text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          <div className="flex items-center gap-2.5 ps-4 border-s border-[#e3e8ee] dark:border-[#1f2b3c] text-[13px]">
            <span className="w-9 h-9 rounded-full bg-[#f7f9fb] dark:bg-[#162030] border border-[#d3dae3] dark:border-[#2b394d] grid place-items-center font-semibold text-[13px] text-[#0d8f62] dark:text-[#2fd39a]" aria-hidden="true">
              {userInitial}
            </span>
            <div className="hidden sm:block">
              <b className="block leading-tight">{userName}</b>
              <small className="text-[11px] text-[#5d6b7c] dark:text-[#93a0b2]">مدير النظام العام</small>
            </div>
            <button
              type="button"
              onClick={onLogout}
              aria-label="تسجيل الخروج"
              title="تسجيل الخروج"
              className="w-9 h-9 rounded-[10px] grid place-items-center text-[#5d6b7c] dark:text-[#93a0b2] border border-[#e3e8ee] dark:border-[#1f2b3c] hover:bg-rose-500/10 hover:text-rose-500 hover:border-rose-500/30 transition-colors cursor-pointer"
            >
              <LogOut size={15} />
            </button>
          </div>
        </header>

        {/* 2. PAGE HEAD */}
        <section className="flex items-end justify-between gap-6 pt-9 pb-7 flex-wrap">
          <div>
            <div className="text-[12px] text-[#5d6b7c] dark:text-[#93a0b2] flex items-center gap-2 mb-2">
              <i className="w-[7px] h-[7px] rounded-full bg-[#0d8f62] dark:bg-[#2fd39a] shadow-[0_0_0_4px_rgba(13,143,98,0.12)] dark:shadow-[0_0_0_4px_rgba(18,168,117,0.14)]" aria-hidden="true" />
              <span>{formattedArabicDate}</span>
              <span>· محدّث الآن</span>
            </div>
            <h1 className="text-[24px] sm:text-[26px] font-bold font-cairo">المؤشرات الشاملة للمؤسسة</h1>
            <p className="text-[#5d6b7c] dark:text-[#93a0b2] mt-1 text-[14px]">{PERIOD_META[period].sub}</p>
          </div>

          <div className="flex gap-2 items-center flex-wrap">
            <div className="flex gap-0.5 p-1 bg-white dark:bg-[#111925] border border-[#e3e8ee] dark:border-[#1f2b3c] rounded-[10px]" role="group" aria-label="الفترة الزمنية">
              {(['day', 'week', 'month', 'year'] as PeriodKey[]).map((pKey) => {
                const active = period === pKey;
                return (
                  <button
                    key={pKey}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPeriod(pKey)}
                    className={`h-[30px] min-w-[56px] px-3 rounded-[7px] text-[13px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#f7f9fb] dark:bg-[#162030] text-[#0d8f62] dark:text-[#2fd39a] ring-1 ring-inset ring-[#d3dae3] dark:ring-[#2b394d]'
                        : 'text-[#5d6b7c] dark:text-[#93a0b2] hover:text-[#14202e] dark:hover:text-[#e8edf3] hover:bg-[#eef2f6] dark:hover:bg-[#1a2537]'
                    }`}
                  >
                    {PERIOD_META[pKey].label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleExportReport}
              className="h-10 px-4 rounded-[10px] inline-flex items-center justify-center gap-2 text-[13px] font-semibold border border-[#d3dae3] dark:border-[#2b394d] bg-white dark:bg-[#111925] hover:bg-[#eef2f6] dark:hover:bg-[#1a2537] hover:border-[#95a1b0] dark:hover:border-[#617085] transition-colors cursor-pointer"
            >
              <Download size={15} />
              <span>تصدير التقرير</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="h-10 px-4 rounded-[10px] inline-flex items-center justify-center gap-2 text-[13px] font-semibold bg-[#0d8f62] dark:bg-[#12a875] hover:bg-[#0b7a53] dark:hover:bg-[#0f9468] text-white transition-colors cursor-pointer"
            >
              <Plus size={15} />
              <span>إضافة فرع جديد</span>
            </button>
          </div>
        </section>

        {/* 3. KPI SUMMARY ROW — 4 clearly separated, color-coded cards in Cairo font */}
        <section
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          aria-label="المؤشرات الرئيسية"
        >
          {/* KPI 1: Available Liquidity */}
          <article className="bg-white dark:bg-[#111925] border border-slate-200/90 dark:border-slate-800/80 border-t-2 border-t-[#0d8f62] dark:border-t-[#10b981] rounded-2xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13.5px] font-bold text-slate-700 dark:text-slate-200">السيولة المتاحة</h3>
              <span className="w-8 h-8 rounded-lg bg-emerald-500/10 dark:bg-emerald-500/15 text-[#0d8f62] dark:text-[#34d399] grid place-items-center shrink-0">
                <Wallet size={15} />
              </span>
            </div>
            <div className={`mt-3.5 flex items-baseline gap-1.5 ${corporateTotals.totalAvailableLiquidity === 0 ? 'text-slate-400 dark:text-slate-400' : 'text-[#0d8f62] dark:text-[#34d399]'}`}>
              <strong className="text-[28px] font-extrabold leading-none tabular-nums" dir="ltr">
                {formatNumber(corporateTotals.totalAvailableLiquidity)}
              </strong>
              <span className="text-[13px] font-semibold text-slate-500 dark:text-slate-400">ج.م</span>
            </div>
            <div className="flex h-1.5 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 mt-4">
              {branchesData.map(b => {
                const branchLiq = round2(b.estimatedCash + b.availableTransfer + b.availableWallet);
                const pct = corporateTotals.totalAvailableLiquidity > 0
                  ? Math.round((branchLiq / corporateTotals.totalAvailableLiquidity) * 100)
                  : (b.isMain ? 100 : 0);
                return (
                  <i
                    key={b.locId}
                    className="block h-full"
                    style={{ width: `${pct}%`, backgroundColor: b.color }}
                  />
                );
              })}
            </div>
            <div className="mt-2.5 text-[12px] text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-3.5 gap-y-1">
              {branchesData.map(b => {
                const branchLiq = round2(b.estimatedCash + b.availableTransfer + b.availableWallet);
                const pct = corporateTotals.totalAvailableLiquidity > 0
                  ? Math.round((branchLiq / corporateTotals.totalAvailableLiquidity) * 100)
                  : 0;
                return (
                  <span key={b.locId} className="inline-flex items-center gap-1.5">
                    <i className="inline-block w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: b.color }} />
                    <span>{b.loc.name}</span>
                    <b className="text-slate-800 dark:text-white font-bold tabular-nums" dir="ltr">{pct}%</b>
                  </span>
                );
              })}
            </div>
          </article>

          {/* KPI 2: Sales for Selected Period */}
          <article className="bg-white dark:bg-[#111925] border border-slate-200/90 dark:border-slate-800/80 border-t-2 border-t-sky-500 rounded-2xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13.5px] font-bold text-slate-700 dark:text-slate-200">مبيعات {periodLabel}</h3>
              <span className="w-8 h-8 rounded-lg bg-sky-500/10 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 grid place-items-center shrink-0">
                <TrendingUp size={15} />
              </span>
            </div>
            <div className={`mt-3.5 flex items-baseline gap-1.5 ${corporateTotals.sales === 0 ? 'text-slate-400 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`}>
              <strong className="text-[28px] font-extrabold leading-none tabular-nums" dir="ltr">
                {formatNumber(corporateTotals.sales)}
              </strong>
              <span className="text-[13px] font-semibold text-slate-500 dark:text-slate-400">ج.م</span>
            </div>
            <div className="mt-3.5 text-[12px] text-slate-600 dark:text-slate-300">
              <b className="text-slate-800 dark:text-white font-bold tabular-nums" dir="ltr">{corporateTotals.invoices}</b> فاتورة معتمدة
              {corporateTotals.sales > 0 && corporateTotals.topBranch ? ` · الأعلى: ${corporateTotals.topBranch.loc.name}` : ''}
            </div>
          </article>

          {/* KPI 3: Average Invoice */}
          <article className="bg-white dark:bg-[#111925] border border-slate-200/90 dark:border-slate-800/80 border-t-2 border-t-indigo-500 rounded-2xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13.5px] font-bold text-slate-700 dark:text-slate-200">متوسط الفاتورة</h3>
              <span className="w-8 h-8 rounded-lg bg-indigo-500/10 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 grid place-items-center shrink-0">
                <FileText size={15} />
              </span>
            </div>
            <div className={`mt-3.5 flex items-baseline gap-1.5 ${corporateTotals.avgInvoice === 0 ? 'text-slate-400 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`}>
              <strong className="text-[28px] font-extrabold leading-none tabular-nums" dir="ltr">
                {formatNumber(corporateTotals.avgInvoice)}
              </strong>
              <span className="text-[13px] font-semibold text-slate-500 dark:text-slate-400">ج.م</span>
            </div>
            <div className="mt-3.5 text-[12px] text-slate-600 dark:text-slate-300">
              {corporateTotals.invoices > 0 ? (
                <>على <b className="text-slate-800 dark:text-white font-bold tabular-nums" dir="ltr">{corporateTotals.invoices}</b> فاتورة خلال {periodLabel}</>
              ) : (
                `لا توجد فواتير خلال ${periodLabel}`
              )}
            </div>
          </article>

          {/* KPI 4: Branches & Staff */}
          <article className="bg-white dark:bg-[#111925] border border-slate-200/90 dark:border-slate-800/80 border-t-2 border-t-amber-500 rounded-2xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13.5px] font-bold text-slate-700 dark:text-slate-200">الفروع والكوادر</h3>
              <span className="w-8 h-8 rounded-lg bg-amber-500/10 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 grid place-items-center shrink-0">
                <Users size={15} />
              </span>
            </div>
            <div className="mt-3.5 flex items-center gap-4 text-slate-900 dark:text-white">
              <div className="flex items-baseline gap-1.5">
                <strong className="text-[26px] font-extrabold leading-none tabular-nums" dir="ltr">{locations.length}</strong>
                <span className="text-[13px] font-semibold text-slate-600 dark:text-slate-300">فرع</span>
              </div>
              <span className="w-px h-5 bg-slate-200 dark:bg-slate-700" />
              <div className="flex items-baseline gap-1.5">
                <strong className="text-[26px] font-extrabold leading-none tabular-nums" dir="ltr">{corporateTotals.totalStaffCount}</strong>
                <span className="text-[13px] font-semibold text-slate-600 dark:text-slate-300">موظف</span>
              </div>
            </div>
            <div className="mt-3.5 text-[12px] text-slate-600 dark:text-slate-300">
              <b className="text-slate-800 dark:text-white font-bold tabular-nums" dir="ltr">{corporateTotals.totalCatalogItems}</b> صنف مسجل بالكتالوج
            </div>
          </article>
        </section>

        {/* 4. MAIN 2-COLUMN LAYOUT — Clearly separated section */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-8 mt-8 pt-7 border-t border-slate-200/80 dark:border-slate-800/80 items-start">

          {/* Main Column: Branches or Staff Leaderboard */}
          <section>
            <div className="flex items-center justify-between gap-4 mb-5 flex-wrap">
              <h2 className="text-[17px] font-bold flex items-center gap-2 font-cairo">
                <span>{filterType === 'staff' ? 'أفضل الموظفين' : 'الفروع'}</span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#f7f9fb] dark:bg-[#162030] text-[#5d6b7c] dark:text-[#93a0b2] tabular-nums" dir="ltr">
                  {filterType === 'staff' ? staffLeaderboard.length : filteredBranches.length}
                </span>
              </h2>

              <div className="flex gap-1 p-1 bg-white dark:bg-[#111925] border border-[#e3e8ee] dark:border-[#1f2b3c] rounded-[10px] sm:ms-auto" role="group" aria-label="تصفية الفروع">
                {([
                  ['all', 'كل الفروع'],
                  ['main', 'الرئيسي'],
                  ['staff', 'أفضل موظف']
                ] as [FilterTab, string][]).map(([key, label]) => {
                  const active = filterType === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilterType(key)}
                      className={`h-[30px] px-3 rounded-[7px] text-[12px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0d8f62] dark:bg-[#12a875] text-white'
                          : 'text-[#5d6b7c] dark:text-[#93a0b2] hover:text-[#14202e] dark:hover:text-[#e8edf3]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center gap-2 h-10 px-3 border border-[#e3e8ee] dark:border-[#1f2b3c] rounded-[10px] bg-white dark:bg-[#111925] text-[#95a1b0] dark:text-[#617085] w-full sm:w-[240px] focus-within:border-[#0d8f62] dark:focus-within:border-[#12a875]">
                <Search size={15} />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={filterType === 'staff' ? 'بحث باسم الحلاق أو الفرع' : 'بحث باسم الفرع أو العنوان'}
                  aria-label="بحث في الفروع"
                  className="bg-transparent border-0 outline-none flex-1 min-w-0 text-[13px] text-[#14202e] dark:text-[#e8edf3] placeholder-[#95a1b0] dark:placeholder-[#617085]"
                />
              </label>
            </div>

            {filterType === 'staff' ? (
              <section className="bg-white dark:bg-[#111925] border border-[#e3e8ee] dark:border-[#1f2b3c] rounded-[12px] overflow-hidden" aria-label="ترتيب الموظفين">
                <div className="flex items-center justify-between gap-3 px-4.5 py-3.5 border-b border-[#e3e8ee] dark:border-[#1f2b3c] flex-wrap">
                  <small className="text-[12px] text-[#5d6b7c] dark:text-[#93a0b2]">ترتيب الحلاقين خلال {periodLabel}</small>
                  <div className="flex gap-1 flex-wrap" role="group" aria-label="ترتيب حسب">
                    {([
                      ['sales', 'المبيعات'],
                      ['inv', 'الفواتير'],
                      ['cust', 'الزبائن'],
                      ['svc', 'الخدمات']
                    ] as [SortMetric, string][]).map(([k, lbl]) => {
                      const active = sortBy === k;
                      return (
                        <button
                          key={k}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSortBy(k)}
                          className={`h-7 px-2.5 rounded-full text-[12px] font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'text-[#0d8f62] dark:text-[#2fd39a] border-[#0d8f62]/50 dark:border-[#12a875]/50 bg-[#0d8f62]/10 dark:bg-[#12a875]/12'
                              : 'text-[#5d6b7c] dark:text-[#93a0b2] border-[#e3e8ee] dark:border-[#1f2b3c] hover:text-[#14202e] dark:hover:text-[#e8edf3]'
                          }`}
                        >
                          {lbl}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {staffLeaderboard.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-[13px]">
                      <thead>
                        <tr className="bg-[#f7f9fb] dark:bg-[#162030]">
                          <th className="text-[11px] font-medium text-[#95a1b0] dark:text-[#617085] text-start px-4.5 py-2.5">#</th>
                          <th className="text-[11px] font-medium text-[#95a1b0] dark:text-[#617085] text-start px-4.5 py-2.5">الحلاق / الفرع</th>
                          {([
                            ['sales', 'المبيعات'],
                            ['inv', 'الفواتير'],
                            ['cust', 'الزبائن'],
                            ['svc', 'الخدمات']
                          ] as [SortMetric, string][]).map(([k, lbl]) => (
                            <th
                              key={k}
                              className={`text-[11px] font-medium text-end px-4.5 py-2.5 ${sortBy === k ? 'text-[#0d8f62] dark:text-[#2fd39a]' : 'text-[#95a1b0] dark:text-[#617085]'}`}
                            >
                              {lbl}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {staffLeaderboard.map((s, idx) => {
                          const anyHasValue = staffLeaderboard.some(r => r[sortBy] > 0);
                          const initials = s.name.split(' ').map(w => w[0]).slice(0, 2).join(' ');
                          return (
                            <tr key={s.id} className="border-t border-[#e3e8ee] dark:border-[#1f2b3c] hover:bg-[#eef2f6] dark:hover:bg-[#1a2537] transition-colors">
                              <td className="px-4.5 py-3">
                                <span className={`w-[26px] h-[26px] rounded-[8px] grid place-items-center text-[12px] font-bold tabular-nums ${
                                  idx === 0 && anyHasValue
                                    ? 'bg-[#a87512]/10 dark:bg-[#e2b04a]/15 text-[#a87512] dark:text-[#e2b04a]'
                                    : 'bg-[#f7f9fb] dark:bg-[#162030] text-[#5d6b7c] dark:text-[#93a0b2]'
                                }`}>
                                  {idx + 1}
                                </span>
                              </td>
                              <td className="px-4.5 py-3">
                                <div className="flex items-center gap-2.5">
                                  <span className="w-[34px] h-[34px] rounded-full bg-[#f7f9fb] dark:bg-[#162030] border border-[#d3dae3] dark:border-[#2b394d] grid place-items-center font-semibold text-[12px] text-[#0d8f62] dark:text-[#2fd39a]" aria-hidden="true">
                                    {initials}
                                  </span>
                                  <div>
                                    <b className="block font-semibold leading-snug">{s.name}</b>
                                    <small className="inline-flex items-center gap-1.5 text-[11px] text-[#5d6b7c] dark:text-[#93a0b2]">
                                      <i className="inline-block w-2 h-2 rounded-full" style={{ backgroundColor: s.branchColor }} aria-hidden="true" />
                                      <span>{s.branchName}</span>
                                    </small>
                                  </div>
                                </div>
                              </td>
                              {(['sales', 'inv', 'cust', 'svc'] as SortMetric[]).map((k) => {
                                const val = s[k];
                                const isSorted = sortBy === k;
                                return (
                                  <td key={k} className="px-4.5 py-3 text-end">
                                    <b className={`tabular-nums ${
                                      isSorted
                                        ? 'text-[#0d8f62] dark:text-[#2fd39a] font-bold'
                                        : val === 0
                                        ? 'text-[#95a1b0] dark:text-[#617085] font-medium'
                                        : 'font-semibold'
                                    }`} dir="ltr">
                                      {k === 'sales' ? formatNumber(val) : val}
                                    </b>
                                    {k === 'sales' && (
                                      <small className="text-[#95a1b0] dark:text-[#617085] text-[11px] ms-1">ج.م</small>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="px-4.5 py-3 border-t border-[#e3e8ee] dark:border-[#1f2b3c] text-[12px] text-[#95a1b0] dark:text-[#617085]">
                    لا نتائج مطابقة.
                  </p>
                )}

                {staffLeaderboard.length > 0 && !staffLeaderboard.some(r => r[sortBy] > 0) && (
                  <p className="px-4.5 py-3 border-t border-[#e3e8ee] dark:border-[#1f2b3c] text-[12px] text-[#95a1b0] dark:text-[#617085]">
                    لا توجد حركة خلال {periodLabel} بعد — سيتحدّث الترتيب مع أول فاتورة.
                  </p>
                )}
              </section>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredBranches.length > 0 ? filteredBranches.map((b) => {
                  const isActivating = activatingBranchId === b.locId;
                  return (
                    <article
                      key={b.locId}
                      className="bg-white dark:bg-[#111925] border border-slate-200/90 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700 rounded-2xl flex flex-col transition-colors"
                    >
                      {/* Branch Header */}
                      <div className="flex items-start gap-3.5 p-5 pb-4">
                        <span className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 grid place-items-center shrink-0">
                          <Building size={18} />
                        </span>

                        <div className="min-w-0">
                          <h3 className="text-[15.5px] font-bold flex items-center gap-2 leading-snug text-slate-900 dark:text-slate-100">
                            <span className="truncate">{b.loc.name}</span>
                            {b.isMain && b.loc.name.trim() !== 'الفرع الرئيسي' && (
                              <span className="text-[10.5px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                                الرئيسي
                              </span>
                            )}
                          </h3>
                          <div className="text-[12px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                            <MapPin size={12} className="shrink-0 opacity-70" />
                            <span className="truncate">{b.loc.address || 'العنوان غير محدد'}</span>
                          </div>
                        </div>

                        <div className="ms-auto flex items-center gap-2 text-[11.5px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 pt-0.5">
                          <span>{b.managerCount} مدير</span>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <span>{b.cashierCount} كاشير</span>
                        </div>
                      </div>

                      {/* Separated Financial Block (Sales & Liquidity) vs Operational Row (Invoices & Stock) */}
                      <div className="px-5 pb-4 space-y-3.5">
                        {/* Financial Highlight Box */}
                        <dl className="grid grid-cols-2 gap-4 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800/80">
                          <div>
                            <dt className="text-[12px] font-semibold text-slate-600 dark:text-slate-300">مبيعات {periodLabel}</dt>
                            <dd className="mt-1 flex items-baseline gap-1">
                              <strong className={`text-[20px] font-extrabold tabular-nums ${b.periodSales === 0 ? 'text-slate-400 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`} dir="ltr">
                                {formatNumber(b.periodSales)}
                              </strong>
                              <span className="text-[11.5px] font-semibold text-slate-500 dark:text-slate-400">ج.م</span>
                            </dd>
                          </div>

                          {(() => {
                            const branchLiquidity = round2(b.estimatedCash + b.availableTransfer + b.availableWallet);
                            return (
                              <div className="border-s border-slate-200/80 dark:border-slate-800 ps-4">
                                <dt className="text-[12px] font-semibold text-slate-600 dark:text-slate-300">السيولة المتاحة</dt>
                                <dd className="mt-1 flex items-baseline gap-1">
                                  <strong className={`text-[20px] font-extrabold tabular-nums ${
                                    branchLiquidity > 0 ? 'text-[#0d8f62] dark:text-[#34d399]' : 'text-slate-400 dark:text-slate-400'
                                  }`} dir="ltr">
                                    {formatNumber(branchLiquidity)}
                                  </strong>
                                  <span className="text-[11.5px] font-semibold text-slate-500 dark:text-slate-400">ج.م</span>
                                </dd>
                              </div>
                            );
                          })()}
                        </dl>

                        {/* Operational Counts Row */}
                        <dl className="grid grid-cols-2 gap-4 px-1">
                          <div>
                            <dt className="text-[12px] font-semibold text-slate-500 dark:text-slate-400">الفواتير</dt>
                            <dd className="mt-0.5 flex items-baseline gap-1">
                              <strong className={`text-[17px] font-extrabold tabular-nums ${b.periodInvoicesCount === 0 ? 'text-slate-400 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`} dir="ltr">
                                {b.periodInvoicesCount}
                              </strong>
                              <span className="text-[12px] text-slate-500 dark:text-slate-400">فاتورة</span>
                            </dd>
                          </div>

                          <div className="ps-4">
                            <dt className="text-[12px] font-semibold text-slate-500 dark:text-slate-400">المخزون المتوفر</dt>
                            <dd className="mt-0.5 flex items-baseline justify-between gap-1">
                              <span className="flex items-baseline gap-1">
                                <strong className={`text-[17px] font-extrabold tabular-nums ${b.stockItemsCount === 0 ? 'text-slate-400 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`} dir="ltr">
                                  {b.stockItemsCount}
                                </strong>
                                <span className="text-[12px] text-slate-500 dark:text-slate-400">صنف</span>
                              </span>
                              {b.lowStockAlertCount > 0 && (
                                <span className="text-[11.5px] font-bold text-amber-600 dark:text-amber-400">
                                  {b.lowStockAlertCount} نقص
                                </span>
                              )}
                            </dd>
                          </div>
                        </dl>
                      </div>

                      {/* Soft Channel Summary Strip */}
                      <div className="mx-5 mb-4 px-3.5 py-2.5 rounded-xl border border-slate-200/70 dark:border-slate-800/70 flex items-center justify-between gap-2 text-[12px] text-slate-600 dark:text-slate-300">
                        <span>نقدي <b className="text-slate-900 dark:text-white font-bold tabular-nums ms-1" dir="ltr">{formatNumber(b.periodCash)}</b></span>
                        <span>انستا <b className="text-slate-900 dark:text-white font-bold tabular-nums ms-1" dir="ltr">{formatNumber(b.periodBankInstapay)}</b></span>
                        <span>محافظ <b className="text-slate-900 dark:text-white font-bold tabular-nums ms-1" dir="ltr">{formatNumber(b.periodWallet)}</b></span>
                      </div>

                      {/* Card Actions */}
                      <div className="grid grid-cols-[1fr_1.4fr] gap-2.5 px-5 pb-5 mt-auto">
                        <button
                          type="button"
                          onClick={() => setInspectBranch(b.loc)}
                          className="h-9.5 px-3.5 rounded-xl inline-flex items-center justify-center gap-1.5 text-[12.5px] font-semibold border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/70 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                        >
                          <FileText size={14} />
                          <span>تقرير الفرع</span>
                        </button>
                        <button
                          type="button"
                          disabled={isActivating}
                          onClick={() => activateBranch(b.loc)}
                          className="h-9.5 px-3.5 rounded-xl inline-flex items-center justify-center gap-1.5 text-[12.5px] font-semibold bg-[#0d8f62] dark:bg-[#10b981] hover:bg-[#0b7a53] dark:hover:bg-[#059669] text-white transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <span>{isActivating ? 'جاري الدخول...' : 'دخول للفرع'}</span>
                          <ArrowLeft size={14} />
                        </button>
                      </div>
                    </article>
                  );
                }) : (
                  <div className="col-span-full text-center text-[#5d6b7c] dark:text-[#93a0b2] p-12 border border-dashed border-[#d3dae3] dark:border-[#2b394d] rounded-[12px]">
                    لا نتائج مطابقة.
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Side Column: Available Liquidity */}
          <aside className="rz-no-override flex flex-col gap-5">
            <section className="bg-white dark:bg-[#111925] border border-slate-200/90 dark:border-slate-800/80 rounded-2xl" aria-labelledby="pt">
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/70 dark:border-slate-800/70">
                <h2 id="pt" className="text-[14.5px] font-bold font-cairo">السيولة المتاحة</h2>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  كل الفروع
                </span>
              </div>
              <div className="px-5 py-4 space-y-4">
                {[
                  { label: 'نقدي (الدرج)', val: corporateTotals.totalCashInDrawers, color: '#10b981' },
                  { label: 'انستا / تحويل بنكي', val: corporateTotals.totalTransferInBranches, color: '#64748b' },
                  { label: 'محافظ إلكترونية', val: corporateTotals.totalWalletInBranches, color: '#94a3b8' },
                ].map((row) => {
                  const totalLiq = corporateTotals.totalAvailableLiquidity;
                  const pct = totalLiq > 0 ? Math.round((row.val / totalLiq) * 100) : 0;
                  return (
                    <div key={row.label} className="space-y-1.5">
                      <div className="flex items-center gap-2 text-[13px]">
                        <span className="text-slate-700 dark:text-slate-200 font-semibold flex-1">{row.label}</span>
                        {totalLiq > 0 && (
                          <small className="text-slate-500 dark:text-slate-400 text-[12px] font-bold tabular-nums" dir="ltr">{pct}%</small>
                        )}
                        <b className="font-extrabold text-slate-900 dark:text-white tabular-nums" dir="ltr">{formatNumber(row.val)}</b>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${pct}%`, backgroundColor: row.color }}
                        />
                      </div>
                    </div>
                  );
                })}
                {corporateTotals.totalAvailableLiquidity > 0 ? (
                  <div className="pt-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[13.5px]">
                    <span className="font-bold text-slate-700 dark:text-slate-200">الإجمالي المتاح</span>
                    <b className="font-extrabold text-[#0d8f62] dark:text-[#34d399] tabular-nums" dir="ltr">
                      {formatNumber(corporateTotals.totalAvailableLiquidity)} ج.م
                    </b>
                  </div>
                ) : (
                  <p className="text-[12px] text-slate-400 pt-1">
                    لا توجد سيولة مسجلة حالياً.
                  </p>
                )}
              </div>
            </section>
          </aside>

        </div>
      </div>

      {/* MODAL 1: BRANCH INSPECTOR (تقرير ومراجعة الفرع) */}
      {inspectBranch && activeInspectData && (
        <ModalShell
          title={`تقرير ومراجعة الفرع: ${activeInspectData.loc.name}`}
          onClose={() => setInspectBranch(null)}
          maxWidth="max-w-3xl"
        >
          <div className="space-y-4 p-1 text-slate-800 dark:text-slate-200">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold ${
                  activeInspectData.isMain
                    ? 'bg-rose-500/15 text-rose-500 border border-rose-500/30'
                    : 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                }`}>
                  <Building size={20} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-cairo font-bold text-base text-slate-900 dark:text-white">{activeInspectData.loc.name}</span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                    <span className="flex items-center gap-1">
                      <MapPin size={11} />
                      <span>{activeInspectData.loc.address || 'العنوان غير محدد'}</span>
                    </span>
                    {activeInspectData.loc.phone && (
                      <span className="flex items-center gap-1 font-mono">
                        <Phone size={10} />
                        <span>{activeInspectData.loc.phone}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="text-left">
                <span className="text-[11px] text-slate-400 block">إجمالي مبيعات الفرع</span>
                <span className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400">
                  {formatNumber(activeInspectData.allTimeSales)} ج.م
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span className="text-[11px] text-slate-400 block">مبيعات اليوم</span>
                <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">{formatNumber(activeInspectData.todaySales)} ج.م</span>
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span className="text-[11px] text-slate-400 block">مبيعات الشهر</span>
                <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">{formatNumber(activeInspectData.monthSales)} ج.م</span>
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span className="text-[11px] text-slate-400 block">نقدية الدرج</span>
                <span className="font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">{formatNumber(activeInspectData.estimatedCash)} ج.م</span>
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span className="text-[11px] text-slate-400 block">مصروفات اليوم</span>
                <span className="font-mono font-bold text-sm text-rose-500">{formatNumber(activeInspectData.todayExpensesTotal)} ج.م</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 text-xs font-bold">
                أحدث فواتير الفرع
              </div>
              {activeInspectData.recentInvoices.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50/70 dark:bg-slate-900/50 text-slate-500 text-[11px]">
                      <tr>
                        <th className="p-2.5"># الفاتورة</th>
                        <th className="p-2.5">العميل</th>
                        <th className="p-2.5">المبلغ</th>
                        <th className="p-2.5">طريقة الدفع</th>
                        <th className="p-2.5">الوقت</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {activeInspectData.recentInvoices.map((inv: Invoice) => (
                        <tr key={inv.id}>
                          <td className="p-2.5 font-mono font-bold">#{inv.id}</td>
                          <td className="p-2.5">{inv.customerName || 'عميل نقدي'}</td>
                          <td className="p-2.5 font-mono font-bold text-emerald-600 dark:text-emerald-400">{formatNumber(inv.total)} ج.م</td>
                          <td className="p-2.5">{getPaymentMethodLabelAr(inv.paymentMethod)}</td>
                          <td className="p-2.5 text-[11px] text-slate-400 font-mono">{formatTime(new Date(inv.timestamp || inv.date))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-6 text-center text-slate-400 text-xs">لا توجد فواتير مسجلة في هذا الفرع بعد</div>
              )}
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800">
              <span className="text-[11px] text-slate-400">يمكنك الاطلاع على كافة العمليات هنا دون الحاجة لتغيير الفرع الحالي.</span>
              <div className="flex items-center gap-2">
                <Button variant="secondary" onClick={() => setInspectBranch(null)}>إغلاق التقرير</Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    const loc = activeInspectData.loc;
                    setInspectBranch(null);
                    activateBranch(loc);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <span>دخول للنظام بهذا الفرع</span>
                  <ArrowLeft size={13} />
                </Button>
              </div>
            </div>
          </div>
        </ModalShell>
      )}

      {/* MODAL 2: ADD NEW BRANCH MODAL */}
      {showAddModal && (
        <ModalShell
          title="إضافة فرع تجاري جديد للنظام"
          onClose={() => setShowAddModal(false)}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleCreateBranch} className="space-y-4 p-1">
            {addError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold">
                {addError}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                اسم الفرع <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                autoFocus
                placeholder="مثال: فرع المعادي، فرع التجمع، فرع الإسكندرية..."
                value={newBranchName}
                onChange={(e) => setNewBranchName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                العنوان والموقع الجغرافي
              </label>
              <input
                type="text"
                placeholder="مثال: شارع النصر، المعادي، القاهرة"
                value={newBranchAddress}
                onChange={(e) => setNewBranchAddress(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                رقم هاتف الفرع
              </label>
              <input
                type="tel"
                dir="ltr"
                placeholder="010XXXXXXXX"
                value={newBranchPhone}
                onChange={(e) => setNewBranchPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 text-right font-mono"
              />
            </div>

            <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
              <Button type="button" variant="secondary" onClick={() => setShowAddModal(false)}>
                إلغاء
              </Button>
              <Button type="submit" variant="primary">
                حفظ وتفعيل الفرع
              </Button>
            </div>
          </form>
        </ModalShell>
      )}
    </div>
  );
};
