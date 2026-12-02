/* تم فصل هذا الملف من App.tsx (نظام ProCashier) */
import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import {
    Clock, DollarSign, TrendingDown, AlertCircle, Banknote,
    FileText, Calendar, Award, PieChart, Activity, Plus,
    Package, ChevronRight, TrendingUp, ShoppingCart, Sparkles,
    CreditCard, Printer, X, Check, ArrowUp, ArrowDown, User, Users,
    Phone, Building, Wallet, Info, Filter, History, Settings, RefreshCw, BarChart2
} from '../components/Icons';
import { Card, Button, SimpleBarChart, ModalShell } from '../components/ui';
import { parseInvoiceDate, localIsoToday, toIsoDate } from '../lib/dates';
import { round2, isCashExpense, paymentOf, getAutoShrinkNumberClass } from '../lib/payments';
export { getAutoShrinkNumberClass };
import { 
    sumRevenue, sumReturns, sumExpenses, sumCOGS, countableInvoice, calcPeriod, 
    periodInvoices, periodExpenses, periodReturns, byStaff, byPaymentMethod, profitBreakdown,
    openReportPreview, ReportDoc, Period, getDrawerOpeningBalance, isAfterClosing,
    calcBranchDrawerState, belongsToBranch
} from '../lib/analytics';
import { Customer, Invoice, Expense, ReturnRecord } from '../types';

export type DashboardRange = 'today' | 'day' | 'week' | 'month' | 'year' | 'all';
type DetailModalType = 'revenue' | 'profit' | 'expenses' | 'debts' | 'invoices' | 'visitors' | 'avg' | 'returns' | 'staff' | 'drawer' | 'opening' | null;

export type KpiCardId = 'revenue' | 'profit' | 'expenses' | 'customers' | 'drawer' | 'invoices' | 'avg' | 'returns' | 'debts' | 'opening';

const DEFAULT_KPI_CARDS: KpiCardId[] = ['revenue', 'profit', 'expenses', 'customers'];
const KPI_CARDS_STORAGE_KEY = 'raizon_dashboard_kpi_cards_v1';

const KPI_CARDS_CATALOG: { id: KpiCardId; titleAr: string; titleEn: string; descAr: string; icon: any; color: string }[] = [
  { id: 'revenue', titleAr: 'إجمالي الإيرادات', titleEn: 'Total Revenue', descAr: 'مبيعات وفواتير الفترة المحددة وطرق الدفع', icon: DollarSign, color: 'text-emerald-500' },
  { id: 'profit', titleAr: 'صافي الأرباح', titleEn: 'Net Profit', descAr: 'الأرباح الحقيقية بعد خصم تكلفة البضاعة والمصروفات', icon: TrendingUp, color: 'text-blue-500' },
  { id: 'expenses', titleAr: 'المصروفات', titleEn: 'Expenses', descAr: 'المصروفات التشغيلية والنثرية والرواتب', icon: PieChart, color: 'text-rose-500' },
  { id: 'customers', titleAr: 'العملاء والنشاط', titleEn: 'Customers & Activity', descAr: 'عدد العملاء المسجلين والديون وحالة نواقص المخزون', icon: Users, color: 'text-sky-500' },
  { id: 'drawer', titleAr: 'المتوقع بالدرج', titleEn: 'Expected Drawer Cash', descAr: 'المبلغ النقدي المحسوب بالدرج وفق المعادلة المعتمدة', icon: Wallet, color: 'text-rose-500' },
  { id: 'invoices', titleAr: 'الفواتير والزوار', titleEn: 'Invoices & Visitors', descAr: 'إجمالي عدد الفواتير وعدد الزوار بالفرع', icon: FileText, color: 'text-blue-500' },
  { id: 'returns', titleAr: 'المرتجعات', titleEn: 'Returns', descAr: 'سجل المبالغ المستردة وقيمة المرتجعات', icon: RefreshCw, color: 'text-rose-500' },
  { id: 'debts', titleAr: 'الديون والآجل', titleEn: 'Debts & Receivables', descAr: 'المبالغ المستحقة على العملاء في الحساب الآجل', icon: CreditCard, color: 'text-red-500' },
  { id: 'opening', titleAr: 'الرصيد الافتتاحي', titleEn: 'Opening Balance', descAr: 'رصيد بداية اليومية أو الوردية المعتمد للدرج', icon: Banknote, color: 'text-teal-500' },
];

const formatAppointmentDate = (dateStr: string): string => {
    if (!dateStr) return '-';
    try {
        const parts = dateStr.split('-');
        if (parts.length === 3) {
            const y = parts[0];
            const m = parseInt(parts[1], 10);
            const d = parseInt(parts[2], 10);
            return `${d}/${m}/${y}`;
        }
    } catch {}
    return dateStr;
};

const formatAppointmentTime = (timeStr: string): string => {
    if (!timeStr) return '-';
    let s = timeStr.trim();
    s = s.replace(/\s*م\s*$/, ' PM').replace(/\s*ص\s*$/, ' AM');
    if (s.includes(' | ')) return s;
    const m = s.match(/^(\d{1,2}:\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
    if (m) {
        const hhmm = m[1];
        const period = m[2] ? m[2].toUpperCase() : '';
        return period ? `${hhmm} | ${period}` : hhmm;
    }
    if (/[\s]+[Pp][Mm]/.test(s)) return s.replace(/[\s]+[Pp][Mm]/, ' | PM');
    if (/[\s]+[Aa][Mm]/.test(s)) return s.replace(/[\s]+[Aa][Mm]/, ' | AM');
    return s;
};

export const Dashboard = ({ onNavigate, showStats }: { onNavigate: (tab: any) => void, showStats: boolean }) => {
    const { state, t, language, formatDate, formatTime, currentUser, formatNumber, addToast, updateReservation } = useApp();
    const isNonAdminDash = currentUser?.role !== 'admin';
    const dashLoc = state.locations.find(l => String(l.id) === String(state.settings.currentLocationId)) || state.locations[0];
    const dashCashierBranch = currentUser?.locationId ? state.locations.find(l => l.id === currentUser.locationId)?.name : null;
    const dashBranchName = isNonAdminDash ? dashCashierBranch : (dashLoc ? dashLoc.name : null);
    const dashLocId = String(dashLoc?.id || state.settings.currentLocationId || '1');

    const todayIsoStr = useMemo(() => localIsoToday(), []);
    const todayReservationsList = useMemo(() => {
        const list = (state.reservations || []).filter(r =>
            r.date === todayIsoStr &&
            r.status !== 'cancelled' &&
            belongsToBranch(r, dashLocId, dashBranchName || undefined)
        );
        return list.sort((a, b) => {
            const aPending = a.status === 'pending' ? 1 : 0;
            const bPending = b.status === 'pending' ? 1 : 0;
            if (aPending !== bPending) return bPending - aPending;
            return (b.time || '').localeCompare(a.time || '');
        });
    }, [state.reservations, todayIsoStr, dashLocId, dashBranchName]);
    const [range, setRange] = useState<DashboardRange>('today');
    const [dashboardTab, setDashboardTab] = useState<'daily' | 'analytics'>('analytics');

    const todayInvoicesList = useMemo(() => {
        return state.invoices.filter(inv =>
            countableInvoice(inv) &&
            toIsoDate(inv.date, inv.timestamp) === todayIsoStr &&
            belongsToBranch(inv, dashLocId, dashBranchName || undefined)
        );
    }, [state.invoices, todayIsoStr, dashLocId, dashBranchName]);

    const todaySalesTotal = useMemo(() => {
        return round2(todayInvoicesList.reduce((s, inv) => s + (inv.total || 0), 0));
    }, [todayInvoicesList]);

    const pendingReservationsCount = useMemo(() => {
        return todayReservationsList.filter(r => r.status === 'pending').length;
    }, [todayReservationsList]);
    
    // نافذة التفاصيل المنبثقة عند الضغط على أي بطاقة
    const [activeModal, setActiveModal] = useState<DetailModalType>(null);
    // إمكانية تبديل فترة أفضل موظف من داخل النافذة
    const [staffModalRange, setStaffModalRange] = useState<DashboardRange>('today');
    // معيار ترتيب الموظفين (إجمالي المبيعات / عدد الفواتير / إجمالي الخدمات)
    const [staffSortCriteria, setStaffSortCriteria] = useState<'revenue' | 'invoices' | 'services'>('revenue');
    // نمط العرض التنفيذي الفاخر أو التفصيلي الكامل
    const [executiveView, setExecutiveView] = useState(true);
    // تخصيص بطاقات العرض المباشر (الافتراضي: إجمالي الإيرادات - صافي الأرباح - المصروفات - العملاء والنشاط)
    const [activeKpiCards, setActiveKpiCards] = useState<KpiCardId[]>(() => {
        try {
            const saved = localStorage.getItem(KPI_CARDS_STORAGE_KEY);
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            }
        } catch {}
        return DEFAULT_KPI_CARDS;
    });
    const [showCustomizeModal, setShowCustomizeModal] = useState(false);
    const [tempSelectedKpiCards, setTempSelectedKpiCards] = useState<KpiCardId[]>(activeKpiCards);
    // نوع الإحصائية المعروضة في الرسم البياني: المبيعات / الفواتير / الزوار / المصاريف
    const [chartMetric, setChartMetric] = useState<'sales' | 'invoices' | 'visitors' | 'expenses'>('sales');

    // بطاقة الفاتورة الحديثة الموحدة والمصممة وفق أرقى معايير فلير وان
    const renderRecentInvoiceCard = (inv: Invoice | any, showDate: boolean = false) => {
        const isCredit = inv.paymentMethod === 'credit';
        const isCard = inv.paymentMethod === 'card';
        const isWallet = inv.paymentMethod === 'wallet' || inv.paymentMethod === 'instapay';
        const isMixed = inv.paymentMethod === 'mixed';
        const rawCustomerName = (inv.customerName || '').trim();
        const displayCustomerName = rawCustomerName || (language === 'ar' ? 'عميل نقدي' : 'Cash Customer');
        const formattedAmount = (inv.total || 0).toLocaleString('en-US');

        return (
            <div
                key={inv.id}
                onClick={() => onNavigate('invoices')}
                className="group flex justify-between items-center p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100/90 dark:hover:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/60 hover:border-primary-500/40 dark:hover:border-primary-500/40 cursor-pointer transition-all shadow-xs"
            >
                <div className="min-w-0 flex-1 pl-2.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-slate-800 dark:text-slate-100 text-xs sm:text-sm truncate">
                            {displayCustomerName}
                        </span>
                        {isCredit && (
                            <span className="text-[10px] bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 px-2 py-0.5 rounded-md font-black tracking-wide">
                                {language === 'ar' ? 'آجل' : 'Credit'}
                            </span>
                        )}
                        {isCard && (
                            <span className="text-[10px] bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30 px-2 py-0.5 rounded-md font-black tracking-wide">
                                {language === 'ar' ? 'فيزا' : 'Card'}
                            </span>
                        )}
                        {isWallet && (
                            <span className="text-[10px] bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30 px-2 py-0.5 rounded-md font-black tracking-wide">
                                {language === 'ar' ? 'إنستاباي' : 'Wallet'}
                            </span>
                        )}
                        {isMixed && (
                            <span className="text-[10px] bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30 px-2 py-0.5 rounded-md font-black tracking-wide">
                                {language === 'ar' ? 'مجزأ' : 'Split'}
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono mt-1 flex-wrap">
                        <span className="bg-slate-200 dark:bg-slate-700/90 text-slate-700 dark:text-slate-300 px-1.5 py-0.5 rounded font-black">
                            #{inv.id}
                        </span>
                        {showDate && inv.date && (
                            <span className="flex items-center gap-1">
                                <Calendar size={11} className="text-slate-400" />
                                <span>{inv.date}</span>
                            </span>
                        )}
                        {inv.staffName && (
                            <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400 font-sans font-medium">
                                <span>•</span>
                                <User size={11} className="text-slate-400" />
                                <span>{inv.staffName}</span>
                            </span>
                        )}
                    </div>
                </div>
                <div className={`shrink-0 font-mono font-black text-xs sm:text-sm px-2.5 py-1 rounded-lg border transition-all ${
                    isCredit
                        ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25 group-hover:bg-rose-500/20'
                        : isCard
                        ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25 group-hover:bg-sky-500/20'
                        : isWallet
                        ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25 group-hover:bg-blue-500/20'
                        : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25 group-hover:bg-emerald-500/20'
                }`}>
                    {isCredit ? '' : '+'}{formattedAmount} {t('egp')}
                </div>
            </div>
        );
    };

    // الساعة الحية
    const [currentTime, setCurrentTime] = useState(new Date());
    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const isNonAdmin = currentUser?.role !== 'admin';
    const activeLocation = state.locations.find(l => String(l.id) === String(state.settings.currentLocationId)) || state.locations[0];
    const cashierBranch = currentUser?.locationId ? state.locations.find(l => l.id === currentUser.locationId)?.name : null;
    const activeBranchName = isNonAdmin ? cashierBranch : (activeLocation ? activeLocation.name : null);

    // حساب نافذة الفترة الزمنية المختارة بدقة
    const activePeriod: Period = useMemo(() => {
        if (range === 'all') {
            return { from: 0, to: Date.now() + 100 * 365 * 24 * 60 * 60 * 1000 };
        }
        if (range === 'day' || range === 'today') {
            return calcPeriod('today');
        }
        if (range === 'week') return calcPeriod('week');
        if (range === 'month') return calcPeriod('month');
        return calcPeriod('year');
    }, [range]);

    // خريطة التكلفة التجارية للمنتجات والخدمات
    const itemsMap = useMemo(() => {
        const map = new Map<string, { cost: number; name: string; type: string }>();
        state.items.forEach(it => {
            map.set(it.id, { cost: it.cost || 0, name: it.nameAr || it.nameEn, type: it.type });
        });
        return map;
    }, [state.items]);

    const activeLocId = String(activeLocation?.id || state.settings.currentLocationId || '1');

    // 1. الفواتير المعتمدة خلال الفترة المحددة والفرع (عزل تام للفرع)
    const periodFilteredInvoices = useMemo(() => {
        return state.invoices.filter(inv => {
            if (!countableInvoice(inv)) return false;
            const matchesLoc = String(inv.locationId || '1') === activeLocId || 
                (activeBranchName && (inv.branchName || 'الرئيسي') === activeBranchName);
            if (!matchesLoc) return false;
            const t = inv.timestamp || (inv.date ? parseInvoiceDate(inv.date).getTime() : 0);
            return t >= activePeriod.from && t <= activePeriod.to;
        });
    }, [state.invoices, activePeriod, activeBranchName, activeLocId]);

    // 2. المصروفات خلال الفترة المحددة والفرع (عزل تام للفرع)
    const periodFilteredExpenses = useMemo(() => {
        return state.expenses.filter(e => {
            const matchesLoc = String(e.locationId || '1') === activeLocId || 
                (activeBranchName && e.branchName === activeBranchName);
            if (!matchesLoc) return false;
            const t = (e as any).timestamp || (e.date ? parseInvoiceDate(e.date).getTime() : 0);
            return t >= activePeriod.from && t <= activePeriod.to;
        });
    }, [state.expenses, activePeriod, activeBranchName, activeLocId]);

    // 3. المرتجعات المعتمدة خلال الفترة المحددة والفرع
    const periodFilteredReturns = useMemo(() => {
        return (state.returns || []).filter(r => {
            if (r.status !== 'approved' || r.deleted) return false;
            if (String(r.locationId || '1') !== activeLocId) return false;
            const t = r.timestamp || (r.date ? parseInvoiceDate(r.date).getTime() : 0);
            return t >= activePeriod.from && t <= activePeriod.to;
        });
    }, [state.returns, activePeriod, activeLocId]);

    // 4. تحصيلات الديون خلال الفترة المحددة والفرع
    const periodDebtPayments = useMemo(() => {
        return (state.customerPayments || []).filter(cp => {
            if (!belongsToBranch(cp, activeLocId, activeBranchName || undefined)) return false;
            const t = cp.timestamp || (cp.date ? parseInvoiceDate(cp.date).getTime() : 0);
            return t >= activePeriod.from && t <= activePeriod.to;
        });
    }, [state.customerPayments, activePeriod, activeLocId, activeBranchName]);

    // 5. الحسابات المالية الدقيقة 100%
    const totalRevenue = useMemo(() => sumRevenue(periodFilteredInvoices), [periodFilteredInvoices]);
    const totalExpenses = useMemo(() => sumExpenses(periodFilteredExpenses), [periodFilteredExpenses]);
    const periodCashExpenses = useMemo(() => {
        return round2(periodFilteredExpenses.reduce((acc, curr) => {
            const pm = ((curr as any).paymentMethod || 'cash').toLowerCase();
            return pm === 'cash' ? acc + (curr.amount || 0) : acc;
        }, 0));
    }, [periodFilteredExpenses]);
    const totalReturns = useMemo(() => sumReturns(periodFilteredReturns), [periodFilteredReturns]);
    const totalInvoicesCount = periodFilteredInvoices.length;
    const totalVisitorsCount = useMemo(() => {
        const uniqueVisitors = new Set<string>();
        periodFilteredInvoices.forEach(inv => {
            if (inv.customerId) uniqueVisitors.add(`id_${inv.customerId}`);
            else if (inv.customerName && inv.customerName !== 'عميل نقدي' && inv.customerName.trim()) uniqueVisitors.add(`name_${inv.customerName.trim()}`);
            else uniqueVisitors.add(`inv_${inv.id}`);
        });
        return uniqueVisitors.size;
    }, [periodFilteredInvoices]);
    const averageInvoice = totalInvoicesCount > 0 ? round2(totalRevenue / totalInvoicesCount) : 0;

    // حساب التكلفة التجارية للبضائع المباعة (COGS) مع طرح المرتجعات وتجاهل الخدمات
    const totalCOGS = useMemo(() => {
        return sumCOGS(periodFilteredInvoices, state.items, periodFilteredReturns);
    }, [periodFilteredInvoices, state.items, periodFilteredReturns]);

    // تفصيل طرق الدفع للمبيعات (موحد عبر byPaymentMethod لمنع تضارب Split/Single)
    const paymentBreakdown = useMemo(() => {
        const p = byPaymentMethod(periodFilteredInvoices);
        return {
            ...p,
            totalCollected: round2(p.cash + p.card + p.wallet + p.instapay)
        };
    }, [periodFilteredInvoices]);

    // ديون العملاء المرتبطة بالفرع أو العامة
    const debtors = useMemo(() => {
        return state.customers.filter(c => {
            if ((c.balance || 0) <= 0) return false;
            const belongs = !c.locationId
                ? (activeLocId === '1' ||
                   state.invoices.some(inv => inv.customerId === c.id && belongsToBranch(inv, activeLocId, activeBranchName || undefined)) ||
                   (state.customerPayments || []).some(cp => cp.customerId === c.id && belongsToBranch(cp, activeLocId, activeBranchName || undefined)))
                : String(c.locationId) === activeLocId;
            return belongs;
        });
    }, [state.customers, state.invoices, state.customerPayments, activeLocId, activeBranchName]);
    const totalCurrentDebts = useMemo(() => {
        return round2(debtors.reduce((s, c) => s + (c.balance || 0), 0));
    }, [debtors]);
    const periodDebtCollected = useMemo(() => {
        return round2(periodDebtPayments.reduce((s, cp) => s + (cp.amount || 0), 0));
    }, [periodDebtPayments]);

    // تكلفة العمالة في الفترة (معزولة بالفرع)
    const periodStaffPayments = useMemo(() => {
        return (state.staffPayments || []).filter(sp => {
            if (!belongsToBranch(sp, activeLocId, activeBranchName || undefined)) return false;
            const t = sp.timestamp || (sp.date ? parseInvoiceDate(sp.date).getTime() : 0);
            return t >= activePeriod.from && t <= activePeriod.to;
        });
    }, [state.staffPayments, activePeriod, activeLocId, activeBranchName]);
    const periodStaffCosts = useMemo(() => {
        const COST_TYPES = ['salary', 'commission', 'bonus'];
        return round2(periodStaffPayments.filter(sp => COST_TYPES.includes(sp.type)).reduce((s, sp) => s + (sp.amount || 0), 0));
    }, [periodStaffPayments]);

    // صافي الربح الدفتري (Accrual Profit) الموحد مع التقارير
    const accrualNetProfit = useMemo(() => {
        return round2(totalRevenue - totalCOGS - totalExpenses - totalReturns - periodStaffCosts);
    }, [totalRevenue, totalCOGS, totalExpenses, totalReturns, periodStaffCosts]);

    // الربح النقدي الفعلي المحصل = المقبوضات النقدية (الإيراد بدون الآجل + سداد الديون) - التكلفة - المصروفات - المرتجعات - أجور الموظفين
    const cashNetProfit = useMemo(() => {
        const cashIn = paymentBreakdown.totalCollected + periodDebtCollected;
        return round2(cashIn - totalCOGS - totalExpenses - totalReturns - periodStaffCosts);
    }, [paymentBreakdown.totalCollected, periodDebtCollected, totalCOGS, totalExpenses, totalReturns, periodStaffCosts]);

    // إحصائيات الموظفين للفترة المحددة
    const staffRows = useMemo(() => {
        return byStaff(periodFilteredInvoices, t('unknown_staff'));
    }, [periodFilteredInvoices, t]);
    const topStaff = staffRows.length ? [staffRows[0].name, staffRows[0].revenue] as [string, number] : undefined;

    // إحصائيات الموظفين داخل النافذة المنبثقة المستقلة (يمكن تبديل فترتها)
    const staffModalPeriod: Period = useMemo(() => {
        if (staffModalRange === 'all') return { from: 0, to: Date.now() + 100 * 365 * 24 * 60 * 60 * 1000 };
        if (staffModalRange === 'day' || staffModalRange === 'today') return calcPeriod('today');
        if (staffModalRange === 'week') return calcPeriod('week');
        if (staffModalRange === 'month') return calcPeriod('month');
        return calcPeriod('year');
    }, [staffModalRange]);

    const staffModalInvoices = useMemo(() => {
        return state.invoices.filter(inv => {
            if (!countableInvoice(inv)) return false;
            if (!belongsToBranch(inv, activeLocId, activeBranchName || undefined)) return false;
            const t = inv.timestamp || (inv.date ? parseInvoiceDate(inv.date).getTime() : 0);
            return t >= staffModalPeriod.from && t <= staffModalPeriod.to;
        });
    }, [state.invoices, staffModalPeriod, activeLocId, activeBranchName]);

    const staffModalRows = useMemo(() => {
        const rows = byStaff(staffModalInvoices, t('unknown_staff'));
        return [...rows].sort((a, b) => {
            if (staffSortCriteria === 'invoices') {
                return (b.invoices - a.invoices) || (b.revenue - a.revenue);
            }
            if (staffSortCriteria === 'services') {
                return (b.services - a.services) || (b.revenue - a.revenue);
            }
            return (b.revenue - a.revenue) || (b.invoices - a.invoices);
        });
    }, [staffModalInvoices, staffSortCriteria, t]);

    // =========================================================================
    // حسابات حركة الدرج اليومية والمبلغ المتوقع والرصيد الافتتاحي عبر المحرك الموحد (صفر ازدواج)
    // =========================================================================
    const todayStr = localIsoToday();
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
            locationId: activeLocId,
            branchName: activeBranchName || undefined,
        });
    }, [state.closingReports, state.settings, state.drawerMovements, state.invoices, state.customerPayments, state.expenses, state.returns, state.staffPayments, todayStr, activeLocId, activeBranchName]);

    const drawerOpeningInfo = drawerState.openingInfo;
    const drawerOpeningBalance = drawerState.openingBalance;
    const yesterdayRemainingInDrawer = drawerOpeningInfo.yesterdayRemaining;
    const hasManualOverrideToday = drawerOpeningInfo.hasManualOverride;
    const previousClosingReport = drawerState.previousClosingReport;
    const todayDrawerMovements = drawerState.shiftMovements;
    const todayDrawerDeposits = drawerState.manualDeposits;
    const todayDrawerWithdrawals = drawerState.withdrawals;
    const todayCashSales = drawerState.cashSales;
    const todayCustomerDebtCash = drawerState.customerPaymentsCash;
    const todayCashExpensesDeducted = drawerState.cashExpenses;
    const todayCashReturnsDeducted = drawerState.cashRefunds;
    const todayStaffCashPayouts = drawerState.staffCashPayouts;
    const expectedDrawerCash = drawerState.expectedCash;

    // حساب ساعة الذروة في الفترة المحددة
    const peakHour = useMemo(() => {
        const hours = new Array(24).fill(0);
        periodFilteredInvoices.forEach(inv => {
            const date = new Date(inv.timestamp || inv.date);
            const h = date.getHours();
            if (!isNaN(h)) hours[h]++;
        });
        const max = Math.max(...hours);
        const hour = hours.indexOf(max);
        return { hour, count: max };
    }, [periodFilteredInvoices]);

    const formatHourDisplay = (h: number) => {
        if (peakHour.count === 0) return language === 'ar' ? 'لا توجد بيانات' : 'No data';
        const is24h = state.settings?.timeFormat === '24h';
        if (is24h) return `${String(h).padStart(2, '0')}:00`;
        const isPm = h >= 12;
        const hour12 = h % 12 || 12;
        const padHour = String(hour12).padStart(2, '0');
        return language === 'ar' ? `${padHour}:00 ${isPm ? 'م' : 'ص'}` : `${padHour}:00 ${isPm ? 'PM' : 'AM'}`;
    };

    // الأصناف والخدمات الأكثر طلباً ومبيعاً خلال الفترة المحددة
    const topSellingItems = useMemo(() => {
        const map: Record<string, { name: string; count: number; total: number; cost: number; profit: number }> = {};
        periodFilteredInvoices.forEach(inv => {
            (inv.items || []).forEach(it => {
                const name = it.name || (language === 'ar' ? 'صنف غير مسمى' : 'Unnamed Item');
                if (!map[name]) {
                    map[name] = { name, count: 0, total: 0, cost: 0, profit: 0 };
                }
                const qty = it.quantity || 1;
                const price = it.price || 0;
                const unitCost = it.cost !== undefined ? it.cost : (itemsMap.get(it.itemId)?.cost || 0);
                const total = Math.max(0, (price * qty) - (it.discount || 0));
                const itemCost = unitCost * qty;
                map[name].count += qty;
                map[name].total += total;
                map[name].cost += itemCost;
                map[name].profit += (total - itemCost);
            });
        });
        return Object.values(map).sort((a, b) => b.count - a.count).slice(0, 5);
    }, [periodFilteredInvoices, itemsMap, language]);

    // بيانات الرسم البياني متوافقة تماماً مع الفترة المختارة ونوع الإحصائية (مبيعات / فواتير / زوار / مصاريف)
    const chartData = useMemo(() => {
        const locale = language === 'ar' ? 'ar-EG' : 'en-US';
        const toYmd = (d: Date) => {
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            return `${y}-${m}-${day}`;
        };

        const computeMetricValue = (invList: typeof periodFilteredInvoices, expList: typeof periodFilteredExpenses): number => {
            if (chartMetric === 'sales') {
                return round2(invList.reduce((acc, curr) => acc + (curr.total || 0), 0));
            }
            if (chartMetric === 'invoices') {
                return invList.length;
            }
            if (chartMetric === 'visitors') {
                const uniqueVisitors = new Set<string>();
                invList.forEach(inv => {
                    if (inv.customerId) uniqueVisitors.add(`id_${inv.customerId}`);
                    else if (inv.customerName && inv.customerName !== 'عميل نقدي' && inv.customerName.trim()) uniqueVisitors.add(`name_${inv.customerName.trim()}`);
                    else uniqueVisitors.add(`inv_${inv.id}`);
                });
                return uniqueVisitors.size;
            }
            if (chartMetric === 'expenses') {
                return round2(expList.reduce((acc, curr) => acc + (curr.amount || 0), 0));
            }
            return 0;
        };

        const result: { label: string; value: number; isToday?: boolean }[] = [];
        const todayDate = new Date();
        const todayYmd = toYmd(todayDate);

        if (range === 'day' || range === 'today') {
            const currentHour = todayDate.getHours();
            for (let i = 0; i < 24; i++) {
                const hourInvoices = periodFilteredInvoices.filter(inv => {
                    const h = inv.timestamp ? new Date(inv.timestamp).getHours() : 12;
                    return h === i;
                });
                const hourExpenses = periodFilteredExpenses.filter(e => {
                    const t = (e as any).timestamp || (e.date ? parseInvoiceDate(e.date).getTime() : 0);
                    return new Date(t).getHours() === i;
                });
                result.push({ 
                    label: `${String(i).padStart(2, '0')}:00`, 
                    value: computeMetricValue(hourInvoices, hourExpenses),
                    isToday: i === currentHour
                });
            }
        } else if (range === 'week') {
            for (let i = 6; i >= 0; i--) {
                const d = new Date(todayDate);
                d.setDate(d.getDate() - i);
                const targetYmd = toYmd(d);
                const dayInvoices = periodFilteredInvoices.filter(inv => toYmd(parseInvoiceDate(inv.date)) === targetYmd);
                const dayExpenses = periodFilteredExpenses.filter(e => toYmd(parseInvoiceDate(e.date)) === targetYmd);
                result.push({ 
                    label: d?.toLocaleDateString ? d.toLocaleDateString(locale, { weekday: 'short' }) : '', 
                    value: computeMetricValue(dayInvoices, dayExpenses),
                    isToday: targetYmd === todayYmd
                });
            }
        } else if (range === 'month') {
            for (let i = 29; i >= 0; i--) {
                const d = new Date(todayDate);
                d.setDate(d.getDate() - i);
                const targetYmd = toYmd(d);
                const dayInvoices = periodFilteredInvoices.filter(inv => toYmd(parseInvoiceDate(inv.date)) === targetYmd);
                const dayExpenses = periodFilteredExpenses.filter(e => toYmd(parseInvoiceDate(e.date)) === targetYmd);
                result.push({ 
                    label: String(d.getDate()).padStart(2, '0'), 
                    value: computeMetricValue(dayInvoices, dayExpenses),
                    isToday: targetYmd === todayYmd
                });
            }
        } else {
            // سنة أو المدة الكاملة: عرض شهور السنة بالترتيب الصحيح من يناير (1) إلى ديسمبر (12)
            const currentYear = todayDate.getFullYear();
            const currentMonthIdx = todayDate.getMonth(); // 0-based: 0=يناير ... 10=نوفمبر, 11=ديسمبر
            const monthNames = language === 'ar'
                ? ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
                : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

            for (let m = 0; m < 12; m++) {
                const targetYm = `${currentYear}-${String(m + 1).padStart(2, '0')}`;
                const monthInvoices = periodFilteredInvoices.filter(inv => {
                    const invD = parseInvoiceDate(inv.date);
                    return `${invD.getFullYear()}-${String(invD.getMonth() + 1).padStart(2, '0')}` === targetYm;
                });
                const monthExpenses = periodFilteredExpenses.filter(e => {
                    const expD = parseInvoiceDate(e.date);
                    return `${expD.getFullYear()}-${String(expD.getMonth() + 1).padStart(2, '0')}` === targetYm;
                });
                result.push({ 
                    label: monthNames[m], 
                    value: computeMetricValue(monthInvoices, monthExpenses),
                    isToday: m === currentMonthIdx
                });
            }
        }
        return result;
    }, [periodFilteredInvoices, periodFilteredExpenses, range, language, chartMetric]);

    // تفاصيل ملخص الإحصائية المعروضة في زاوية كارت الرسم البياني
    const chartMetricSummary = useMemo(() => {
        if (chartMetric === 'sales') {
            return {
                label: language === 'ar' ? 'إجمالي المبيعات:' : 'Total Sales:',
                value: `${totalRevenue.toLocaleString('en-US')} ${t('egp')}`,
                unit: 'ج.م'
            };
        }
        if (chartMetric === 'invoices') {
            return {
                label: language === 'ar' ? 'إجمالي عدد الفواتير:' : 'Total Invoices:',
                value: `${totalInvoicesCount} ${language === 'ar' ? 'فاتورة' : 'invoices'}`,
                unit: language === 'ar' ? 'فاتورة' : 'inv'
            };
        }
        if (chartMetric === 'visitors') {
            return {
                label: language === 'ar' ? 'إجمالي عدد الزوار:' : 'Total Visitors:',
                value: `${totalVisitorsCount} ${language === 'ar' ? 'زائر' : 'visitors'}`,
                unit: language === 'ar' ? 'زائر' : 'visitors'
            };
        }
        // expenses
        return {
            label: language === 'ar' ? 'إجمالي المصروفات:' : 'Total Expenses:',
            value: `${totalExpenses.toLocaleString('en-US')} ${t('egp')}`,
            unit: 'ج.م'
        };
    }, [chartMetric, totalRevenue, totalInvoicesCount, totalExpenses, periodFilteredInvoices, language, t]);

    // خريطة الساعات الأكثر نشاطاً والذروة (Peak Hours Heatmap) لقرارات التشغيل وتوزيع الموظفين
    const hourlyHeatmapData = useMemo(() => {
        const hours = Array.from({ length: 24 }, (_, i) => {
            const h12 = i === 0 ? 12 : i > 12 ? i - 12 : i;
            const ampm = i >= 12 ? (language === 'ar' ? 'م' : 'PM') : (language === 'ar' ? 'ص' : 'AM');
            return {
                hour: i,
                label: `${h12} ${ampm}`,
                count: 0,
                total: 0
            };
        });

        periodFilteredInvoices.forEach(inv => {
            let h = 12;
            if (inv.timestamp) {
                h = new Date(inv.timestamp).getHours();
            } else if ((inv as any).time) {
                const parts = String((inv as any).time).split(':');
                h = parseInt(parts[0], 10);
            }
            if (h >= 0 && h < 24) {
                hours[h].count += 1;
                hours[h].total += (inv.total || 0);
            }
        });

        const maxCount = Math.max(1, ...hours.map(h => h.count));
        const activeHours = hours.filter(h => h.count > 0);
        const peakHour = hours.reduce((max, h) => (h.count > max.count ? h : max), hours[0]);
        const totalVisits = hours.reduce((acc, h) => acc + h.count, 0);

        return { hours, maxCount, peakHour, totalVisits, activeHoursCount: activeHours.length };
    }, [periodFilteredInvoices, language]);

    const profitMargin = totalRevenue > 0 ? Math.round((accrualNetProfit / totalRevenue) * 100) : 0;
    const lowStockCount = useMemo(() => (state.items || []).filter(i => i.type === 'product' && i.trackStock && (i.quantity <= (i.alertThreshold || 5))).length, [state.items]);

    // وظائف طباعة التقارير لكل بطاقة
    const handlePrintCard = (type: DetailModalType) => {
        const periodTitle = range === 'today' ? 'إحصائيات اليوم' :
            range === 'day' ? 'يوم' :
            range === 'week' ? 'أسبوع' :
            range === 'month' ? 'شهر' :
            range === 'year' ? 'سنة' : 'المدة الكاملة';

        if (type === 'expenses') {
            const doc: ReportDoc = {
                title: `تقرير المصروفات التفصيلي - ${periodTitle}`,
                subtitle: `تاريخ التقرير: ${new Date().toLocaleDateString('ar-EG')} - الفرع: ${activeBranchName || 'كل الفروع'}`,
                headers: ['#', 'التاريخ والوقت', 'التصنيف', 'البيان والملاحظات', 'المسؤول', 'المبلغ (ج.م)'],
                rows: periodFilteredExpenses.map((e, idx) => [
                    idx + 1,
                    `${e.date} ${e.time || ''}`,
                    e.category || 'عام',
                    e.note || e.title || '-',
                    e.recordedBy || 'المسؤول',
                    Number(e.amount).toLocaleString('en-US')
                ]),
                totals: [
                    { label: 'عدد بنود المصروفات', value: `${periodFilteredExpenses.length}` },
                    { label: 'إجمالي المصروفات', value: `${totalExpenses.toLocaleString('en-US')} ج.م` }
                ],
                notes: [
                    `العملية الحسابية: مجموع كافة بنود المصروفات خلال ${periodTitle} = ${totalExpenses.toLocaleString('en-US')} ج.م`
                ]
            };
            openReportPreview(doc, { autoPrint: false, hint: 'يمكنك اختيار حفظ كـ PDF أو طباعة فورية للمستند' });
        } else if (type === 'debts') {
            const doc: ReportDoc = {
                title: `كشف مديونيات وحسابات العملاء - ${periodTitle}`,
                subtitle: `تاريخ التقرير: ${new Date().toLocaleDateString('ar-EG')}`,
                headers: ['#', 'اسم العميل', 'رقم الهاتف', 'آخر زيارة', 'المديونية المستحقة (ج.م)'],
                rows: debtors.map((c, idx) => [
                    idx + 1,
                    c.name,
                    c.phone || '-',
                    c.lastVisit && !isNaN(new Date(c.lastVisit).getTime()) ? new Date(c.lastVisit).toLocaleDateString('ar-EG') : '-',
                    Number(c.balance || 0).toLocaleString('en-US')
                ]),
                totals: [
                    { label: 'عدد العملاء المدينين', value: `${debtors.length} عميل` },
                    { label: 'إجمالي المديونيات القائمة', value: `${totalCurrentDebts.toLocaleString('en-US')} ج.م` },
                    { label: 'فواتير آجلة في الفترة', value: `${paymentBreakdown.credit.toLocaleString('en-US')} ج.م` },
                    { label: 'تحصيلات الديون في الفترة', value: `${periodDebtCollected.toLocaleString('en-US')} ج.م` }
                ]
            };
            openReportPreview(doc, { autoPrint: false });
        } else if (type === 'profit') {
            const doc: ReportDoc = {
                title: `تقرير الأرباح والتحليل المالي الدقيق - ${periodTitle}`,
                subtitle: `المعادلة المحاسبية المعتمدة بنسبة 100% - تاريخ: ${new Date().toLocaleDateString('ar-EG')}`,
                headers: ['البند المالي', 'المبلغ (ج.م)', 'النوع المحاسبي', 'ملاحظات وتفاصيل البند'],
                rows: [
                    ['[+] إجمالي الإيرادات والمبيعات', totalRevenue.toLocaleString('en-US'), 'إيراد', 'شامل كل الفواتير المعتمدة خلال الفترة'],
                    ['[-] تكلفة البضائع والخدمات (المبلغ التجاري / COGS)', totalCOGS.toLocaleString('en-US'), 'تكلفة مباشرة', 'مجموع تكلفة شراء المنتجات والمستلزمات التجارية للخدمات'],
                    ['[-] المصروفات التشغيلية', totalExpenses.toLocaleString('en-US'), 'مصروف', 'فواتير كهرباء، مياه، إيجار، ضيافة، وغيرها'],
                    ['[-] المرتجعات المعتمدة', totalReturns.toLocaleString('en-US'), 'استرداد', 'مبالغ مردودة للعملاء بفواتير مرتجعة'],
                    ['[-] رواتب وعمولات الموظفين', periodStaffCosts.toLocaleString('en-US'), 'تكلفة عمالة', 'الرواتب والعمولات المسددة خلال الفترة'],
                    ['[=] صافي الربح الدفتري (Accrual)', accrualNetProfit.toLocaleString('en-US'), 'صافي الأرباح', 'الربح المحاسبي الفعلي الناتج عن النشاط'],
                    ['[!] مبيعات آجلة غير محصلة (ديون عملاء)', paymentBreakdown.credit.toLocaleString('en-US'), 'مديونية مؤجلة', 'مبالغ مقيدة على حسابات العملاء'],
                    ['صافي الربح النقدي المحصل فعلياً (Cash)', cashNetProfit.toLocaleString('en-US'), 'سيولة نقدية', 'الربح المحصل باليد بعد خصم الآجل وإضافة التحصيلات']
                ],
                totals: [
                    { label: 'صافي الربح الفعلي', value: `${accrualNetProfit.toLocaleString('en-US')} ج.م` },
                    { label: 'هامش الربح الإجمالي', value: totalRevenue > 0 ? `${round2(((totalRevenue - totalCOGS) / totalRevenue) * 100)}%` : '0%' }
                ]
            };
            openReportPreview(doc, { autoPrint: false });
        } else if (type === 'revenue') {
            const doc: ReportDoc = {
                title: `تقرير المبيعات والإيرادات - ${periodTitle}`,
                subtitle: `تاريخ التقرير: ${new Date().toLocaleDateString('ar-EG')}`,
                headers: ['طريقة الدفع', 'المبلغ المحصل (ج.م)', 'النسبة من الإجمالي'],
                rows: [
                    ['نقدي', paymentBreakdown.cash.toLocaleString('en-US'), totalRevenue > 0 ? `${round2((paymentBreakdown.cash / totalRevenue) * 100)}%` : '0%'],
                    ['بطاقة ائتمان / فيزا', paymentBreakdown.card.toLocaleString('en-US'), totalRevenue > 0 ? `${round2((paymentBreakdown.card / totalRevenue) * 100)}%` : '0%'],
                    ['محافظ إلكترونية (فودافون كاش وغيرها)', paymentBreakdown.wallet.toLocaleString('en-US'), totalRevenue > 0 ? `${round2((paymentBreakdown.wallet / totalRevenue) * 100)}%` : '0%'],
                    ['تحويل بنكي (انستا)', paymentBreakdown.instapay.toLocaleString('en-US'), totalRevenue > 0 ? `${round2((paymentBreakdown.instapay / totalRevenue) * 100)}%` : '0%'],
                    ['آجل (على الحساب)', paymentBreakdown.credit.toLocaleString('en-US'), totalRevenue > 0 ? `${round2((paymentBreakdown.credit / totalRevenue) * 100)}%` : '0%']
                ],
                totals: [
                    { label: 'إجمالي المبيعات', value: `${totalRevenue.toLocaleString('en-US')} ج.م` },
                    { label: 'عدد الفواتير', value: `${totalInvoicesCount}` }
                ]
            };
            openReportPreview(doc, { autoPrint: false });
        } else if (type === 'staff') {
            const pTitle = staffModalRange === 'today' ? 'إحصائيات اليوم' :
                staffModalRange === 'day' ? 'يوم' :
                staffModalRange === 'week' ? 'أسبوع' :
                staffModalRange === 'month' ? 'شهر' :
                staffModalRange === 'year' ? 'سنة' : 'المدة الكاملة';
            const criteriaTitle = staffSortCriteria === 'invoices' ? 'عدد الفواتير' : staffSortCriteria === 'services' ? 'إجمالي الخدمات' : 'إجمالي المبيعات';
            const totalStaffRev = staffModalRows.reduce((s, r) => s + r.revenue, 0);
            const doc: ReportDoc = {
                title: `كشف أداء وإنتاجية الموظفين - ${pTitle} (ترتيب بحسب ${criteriaTitle})`,
                subtitle: `تاريخ التقرير: ${new Date().toLocaleDateString('ar-EG')}`,
                headers: ['الترتيب', 'اسم الموظف', 'عدد الفواتير', 'الخدمات المنفذة', 'إجمالي المبيعات (ج.م)', 'النسبة'],
                rows: staffModalRows.map((st, idx) => [
                    `#${idx + 1}`,
                    st.name,
                    st.invoices,
                    st.services,
                    st.revenue.toLocaleString('en-US'),
                    totalStaffRev > 0 ? `${round2((st.revenue / totalStaffRev) * 100)}%` : '0%'
                ]),
                totals: [
                    { label: 'معيار الترتيب', value: criteriaTitle },
                    { label: 'عدد الموظفين المشاركين', value: `${staffModalRows.length}` },
                    { label: 'إجمالي مبيعات الموظفين', value: `${totalStaffRev.toLocaleString('en-US')} ج.م` }
                ]
            };
            openReportPreview(doc, { autoPrint: false });
        } else if (type === 'invoices') {
            const doc: ReportDoc = {
                title: `سجل الفواتير المعتمدة - ${periodTitle}`,
                subtitle: `تاريخ التقرير: ${new Date().toLocaleDateString('ar-EG')}`,
                headers: ['رقم الفاتورة', 'التاريخ والوقت', 'اسم العميل', 'الموظف', 'طريقة الدفع', 'الإجمالي (ج.م)'],
                rows: periodFilteredInvoices.slice(0, 100).map(inv => [
                    `#${inv.id}`,
                    inv.date,
                    inv.customerName || 'عميل نقدي',
                    inv.staffName || '-',
                    inv.paymentMethod === 'credit' ? 'آجل' : inv.paymentMethod === 'cash' ? 'نقدي' : inv.paymentMethod,
                    inv.total.toLocaleString('en-US')
                ]),
                totals: [
                    { label: 'عدد الفواتير', value: `${totalInvoicesCount}` },
                    { label: 'إجمالي قيمة الفواتير', value: `${totalRevenue.toLocaleString('en-US')} ج.م` },
                    { label: 'عدد الزوار', value: `${totalVisitorsCount} زائر` }
                ]
            };
            openReportPreview(doc, { autoPrint: false });
        } else if (type === 'visitors' || (type as string) === 'avg') {
            const doc: ReportDoc = {
                title: `تقرير إجمالي عدد الزوار - ${periodTitle}`,
                subtitle: `تاريخ التقرير: ${new Date().toLocaleDateString('ar-EG')}`,
                headers: ['#', 'العميل / الزائر', 'رقم الفاتورة', 'الموظف / الحلاق', 'طريقة الدفع', 'المبلغ (ج.م)'],
                rows: periodFilteredInvoices.map((inv, idx) => [
                    idx + 1,
                    inv.customerName || 'عميل نقدي',
                    `#${inv.id}`,
                    inv.staffName || '-',
                    inv.paymentMethod === 'credit' ? 'آجل' : inv.paymentMethod === 'cash' ? 'نقدي' : inv.paymentMethod,
                    inv.total.toLocaleString('en-US')
                ]),
                totals: [
                    { label: 'إجمالي عدد الزوار', value: `${totalVisitorsCount} زائر` },
                    { label: 'عدد الفواتير المنفذة', value: `${totalInvoicesCount} فاتورة` },
                    { label: 'إجمالي قيمة المبيعات', value: `${totalRevenue.toLocaleString('en-US')} ج.م` }
                ]
            };
            openReportPreview(doc, { autoPrint: false });
        } else if (type === 'returns') {
            const doc: ReportDoc = {
                title: `تقرير المرتجعات المعتمدة - ${periodTitle}`,
                subtitle: `تاريخ التقرير: ${new Date().toLocaleDateString('ar-EG')}`,
                headers: ['#', 'رقم الفاتورة الأصلية', 'التاريخ', 'اسم العميل', 'السبب والملاحظات', 'المبلغ المسترد (ج.م)'],
                rows: periodFilteredReturns.map((r, idx) => [
                    idx + 1,
                    `#${r.invoiceId}`,
                    r.date,
                    r.customerName || 'عميل نقدي',
                    r.reason || r.notes || 'طلب العميل',
                    r.refundAmount.toLocaleString('en-US')
                ]),
                totals: [
                    { label: 'عدد عمليات الإرجاع', value: `${periodFilteredReturns.length}` },
                    { label: 'إجمالي المبالغ المستردة', value: `${totalReturns.toLocaleString('en-US')} ج.م` }
                ]
            };
            openReportPreview(doc, { autoPrint: false });
        }
    };

    // نصوص الفترات لعرضها في الشريط
    const rangeLabels: { key: DashboardRange; label: string }[] = [
        { key: 'today', label: language === 'ar' ? 'اليوم' : 'Today' },
        { key: 'week', label: language === 'ar' ? 'أسبوع' : 'Week' },
        { key: 'month', label: language === 'ar' ? 'شهر' : 'Month' },
        { key: 'year', label: language === 'ar' ? 'سنة' : 'Year' },
        { key: 'all', label: language === 'ar' ? 'المدة الكاملة' : 'All Time' }
    ];

    const getRangeLabel = (rKey: DashboardRange): string => {
        if (rKey === 'day' || rKey === 'today') return language === 'ar' ? 'اليوم' : 'Today';
        return rangeLabels.find(r => r.key === rKey)?.label || (language === 'ar' ? 'اليوم' : 'Today');
    };

    const renderExecutiveCard = (cardId: KpiCardId) => {
        switch (cardId) {
            case 'revenue':
                return (
                    <div 
                        key="revenue"
                        onClick={() => setActiveModal('revenue')}
                        className="rounded-2xl p-5 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                        title="انقر لعرض تفاصيل المبيعات وطباعة التقرير"
                    >
                        <div className="flex items-center justify-between gap-1.5 mb-3 min-h-[22px]">
                            <span className="text-xs font-black text-slate-700 dark:text-slate-300 truncate">
                                {t('total_revenue')} ({getRangeLabel(range)})
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0 font-mono">
                                {periodFilteredInvoices.length} فاتورة
                            </span>
                        </div>
                        <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                                <DollarSign size={24} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h3 className={`${getAutoShrinkNumberClass(totalRevenue, 'kpi-exec')} font-black text-emerald-600 dark:text-emerald-400 font-mono tracking-tight flex items-baseline gap-1 truncate`} dir="ltr" title={`${totalRevenue.toLocaleString('en-US')} ${t('egp')}`}>
                                    <span className="truncate">{totalRevenue.toLocaleString('en-US')}</span> <span className="text-xs font-bold text-slate-400 shrink-0">{t('egp')}</span>
                                </h3>
                                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                                    <span>نقدي: <b className="text-emerald-600 dark:text-emerald-400 font-mono">{paymentBreakdown.cash.toLocaleString('en-US')}</b></span>
                                    <span className="text-primary-500 font-bold group-hover:-translate-x-0.5 transition-transform text-[11px]">تفاصيل ←</span>
                                </div>
                            </div>
                        </div>
                    </div>
                );

            case 'profit':
                return (
                    <div 
                        key="profit"
                        onClick={() => setActiveModal('profit')}
                        className="rounded-2xl p-5 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                        title="انقر لعرض تفاصيل العملية الحسابية للأرباح وطباعة التقرير"
                    >
                        <div className="flex items-center justify-between gap-1.5 mb-3 min-h-[22px]">
                            <span className="text-xs font-black text-slate-700 dark:text-slate-300">
                                {t('net_profit')}
                            </span>
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold font-mono shrink-0 ${profitMargin >= 0 ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20' : 'bg-rose-500/10 text-rose-600 border border-rose-500/20'}`}>
                                {profitMargin}% هامش
                            </span>
                        </div>
                        <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                                <TrendingUp size={24} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h3 className={`${getAutoShrinkNumberClass(accrualNetProfit, 'kpi-exec')} font-black font-mono tracking-tight flex items-baseline gap-1 truncate ${accrualNetProfit >= 0 ? 'text-emerald-500' : 'text-rose-500'}`} dir="ltr" title={`${accrualNetProfit.toLocaleString('en-US')} ${t('egp')}`}>
                                    <span className="truncate">{accrualNetProfit.toLocaleString('en-US')}</span> <span className="text-xs font-bold text-slate-400 shrink-0">{t('egp')}</span>
                                </h3>
                                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                                    <span>التكلفة: <b className="font-mono">{totalCOGS.toLocaleString('en-US')}</b></span>
                                    <span className="text-blue-500 font-bold group-hover:-translate-x-0.5 transition-transform text-[11px]">المعادلة ←</span>
                                </div>
                            </div>
                        </div>
                    </div>
                );

            case 'expenses':
                return (
                    <div 
                        key="expenses"
                        onClick={() => setActiveModal('expenses')}
                        className="rounded-2xl p-5 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                        title="انقر لعرض تفاصيل المصروفات وطباعة التقرير"
                    >
                        <div className="flex items-center justify-between gap-1.5 mb-3 min-h-[22px]">
                            <span className="text-xs font-black text-slate-700 dark:text-slate-300 truncate">
                                {t('expenses')} ({getRangeLabel(range)})
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 shrink-0 font-mono">
                                {periodFilteredExpenses.length} مصروف
                            </span>
                        </div>
                        <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 flex items-center justify-center shrink-0">
                                <PieChart size={24} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h3 className={`${getAutoShrinkNumberClass(totalExpenses, 'kpi-exec')} font-black text-rose-500 font-mono tracking-tight flex items-baseline gap-1 truncate`} dir="ltr" title={`${totalExpenses.toLocaleString('en-US')} ${t('egp')}`}>
                                    <span className="truncate">{totalExpenses.toLocaleString('en-US')}</span> <span className="text-xs font-bold text-slate-400 shrink-0">{t('egp')}</span>
                                </h3>
                                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                                    <span>نقدي: <b className="font-mono text-rose-600 dark:text-rose-400">{periodCashExpenses > 0 ? `${periodCashExpenses.toLocaleString('en-US')} ${t('egp')}` : '0 ج.م'}</b></span>
                                    <span className="text-rose-500 font-bold group-hover:-translate-x-0.5 transition-transform text-[11px]">تفاصيل ←</span>
                                </div>
                            </div>
                        </div>
                    </div>
                );

            case 'customers':
                return (
                    <div 
                        key="customers"
                        onClick={() => setActiveModal('debts')}
                        className="rounded-2xl p-5 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                        title="انقر لعرض تفاصيل العملاء والديون"
                    >
                        <div className="flex items-center justify-between gap-1.5 mb-3 min-h-[22px]">
                            <span className="text-xs font-black text-slate-700 dark:text-slate-300 truncate">
                                العملاء والنشاط
                            </span>
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 font-mono ${lowStockCount > 0 ? 'bg-rose-500/10 text-rose-600 border border-rose-500/20' : 'bg-blue-500/10 text-blue-600 border border-blue-500/20'}`}>
                                {lowStockCount > 0 ? `${lowStockCount} نواقص مخزون` : 'المخزون متزن'}
                            </span>
                        </div>
                        <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                                <Users size={24} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h3 className={`${getAutoShrinkNumberClass(state.customers.length, 'kpi-exec')} font-black text-slate-900 dark:text-white tracking-tight flex items-baseline gap-1 truncate`} dir="ltr">
                                    <span className="truncate">{state.customers.length.toLocaleString('en-US')}</span> <span className="text-xs font-bold text-slate-400 shrink-0">عميل مسجل</span>
                                </h3>
                                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                                    <span className="truncate">ديون: <b className="font-mono text-rose-500">{totalCurrentDebts.toLocaleString('en-US')}</b></span>
                                    <span className="text-sky-500 font-bold group-hover:-translate-x-0.5 transition-transform text-[11px] shrink-0">كشف الحساب ←</span>
                                </div>
                            </div>
                        </div>
                    </div>
                );

            case 'drawer':
                return (
                    <div 
                        key="drawer"
                        onClick={() => setActiveModal('drawer')}
                        className="rounded-2xl p-5 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                        title="انقر لعرض تفاصيل النقدية المتوقعة بالدرج"
                    >
                        <div className="flex items-center justify-between gap-1.5 mb-3">
                            <span className="text-xs font-black text-slate-700 dark:text-slate-300">
                                المتوقع بالدرج
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 shrink-0 font-mono">
                                افتتاحي: {drawerOpeningBalance.toLocaleString('en-US')}
                            </span>
                        </div>
                        <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 flex items-center justify-center shrink-0">
                                <Wallet size={24} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h3 className={`${getAutoShrinkNumberClass(expectedDrawerCash, 'kpi-exec')} font-black text-slate-900 dark:text-white font-mono tracking-tight flex items-baseline gap-1 truncate`} dir="ltr" title={`${expectedDrawerCash.toLocaleString('en-US')} ${t('egp')}`}>
                                    <span className="truncate">{expectedDrawerCash.toLocaleString('en-US')}</span> <span className="text-xs font-bold text-slate-400 shrink-0">{t('egp')}</span>
                                </h3>
                                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                                    <span>مبيعات نقدي: <b className="font-mono text-emerald-500">{paymentBreakdown.cash.toLocaleString('en-US')}</b></span>
                                    <span className="text-rose-500 font-bold group-hover:-translate-x-0.5 transition-transform text-[11px]">الجرد ←</span>
                                </div>
                            </div>
                        </div>
                    </div>
                );

            case 'invoices':
                return (
                    <div 
                        key="invoices"
                        onClick={() => setActiveModal('invoices')}
                        className="rounded-2xl p-5 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                        title={language === 'ar' ? 'انقر لعرض سجل الفواتير وعدد الزوار' : 'Click to view invoices & visitors'}
                    >
                        <div className="flex items-center justify-between gap-1.5 mb-3">
                            <span className="text-xs font-black text-slate-700 dark:text-slate-300">
                                {language === 'ar' ? 'عدد الفواتير والزوار' : 'Invoices & Visitors'}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 shrink-0 font-mono">
                                {totalVisitorsCount} {language === 'ar' ? 'زائر' : 'visitors'}
                            </span>
                        </div>
                        <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                                <FileText size={24} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h3 className={`${getAutoShrinkNumberClass(totalInvoicesCount, 'kpi-exec')} font-black text-emerald-600 dark:text-emerald-400 font-mono tracking-tight flex items-baseline gap-1 truncate`} dir="ltr">
                                    <span className="truncate">{totalInvoicesCount.toLocaleString('en-US')}</span> <span className="text-xs font-bold text-slate-400 shrink-0">فاتورة</span>
                                </h3>
                                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                                    <span>فواتير نقدية وآجلة</span>
                                    <span className="text-emerald-500 font-bold group-hover:-translate-x-0.5 transition-transform text-[11px]">تفاصيل ←</span>
                                </div>
                            </div>
                        </div>
                    </div>
                );

            case 'returns':
                return (
                    <div 
                        key="returns"
                        onClick={() => setActiveModal('returns')}
                        className="rounded-2xl p-5 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                        title="انقر لعرض تفاصيل المرتجعات"
                    >
                        <div className="flex items-center justify-between gap-1.5 mb-3">
                            <span className="text-xs font-black text-slate-700 dark:text-slate-300">
                                المرتجعات
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 shrink-0 font-mono">
                                {periodFilteredReturns.length} عملية
                            </span>
                        </div>
                        <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 flex items-center justify-center shrink-0">
                                <History size={24} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h3 className={`${getAutoShrinkNumberClass(totalReturns, 'kpi-exec')} font-black text-rose-600 dark:text-rose-400 font-mono tracking-tight flex items-baseline gap-1 truncate`} dir="ltr" title={`${totalReturns.toLocaleString('en-US')} ${t('egp')}`}>
                                    <span className="truncate">{totalReturns.toLocaleString('en-US')}</span> <span className="text-xs font-bold text-slate-400 shrink-0">{t('egp')}</span>
                                </h3>
                                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                                    <span>مرتجع معتمد</span>
                                    <span className="text-rose-500 font-bold group-hover:-translate-x-0.5 transition-transform text-[11px]">تفاصيل ←</span>
                                </div>
                            </div>
                        </div>
                    </div>
                );

            case 'debts':
                return (
                    <div 
                        key="debts"
                        onClick={() => setActiveModal('debts')}
                        className="rounded-2xl p-5 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                        title="انقر لعرض تفاصيل الديون والعملاء المدينين"
                    >
                        <div className="flex items-center justify-between gap-1.5 mb-3">
                            <span className="text-xs font-black text-slate-700 dark:text-slate-300">
                                الديون والآجل
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 shrink-0 font-mono">
                                {debtors.length} عميل مدين
                            </span>
                        </div>
                        <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 flex items-center justify-center shrink-0">
                                <CreditCard size={24} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h3 className={`${getAutoShrinkNumberClass(totalCurrentDebts, 'kpi-exec')} font-black text-red-500 font-mono tracking-tight flex items-baseline gap-1 truncate`} dir="ltr" title={`${totalCurrentDebts.toLocaleString('en-US')} ${t('egp')}`}>
                                    <span className="truncate">{totalCurrentDebts.toLocaleString('en-US')}</span> <span className="text-xs font-bold text-slate-400 shrink-0">{t('egp')}</span>
                                </h3>
                                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                                    <span>إجمالي مديونيات</span>
                                    <span className="text-red-500 font-bold group-hover:-translate-x-0.5 transition-transform text-[11px]">كشف الحساب ←</span>
                                </div>
                            </div>
                        </div>
                    </div>
                );

            case 'opening':
                return (
                    <div 
                        key="opening"
                        onClick={() => setActiveModal('opening')}
                        className="rounded-2xl p-5 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                        title="انقر لعرض تفاصيل الرصيد الافتتاحي للدرج"
                    >
                        <div className="flex items-center justify-between gap-1.5 mb-3">
                            <span className="text-xs font-black text-slate-700 dark:text-slate-300">
                                الرصيد الافتتاحي
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20 shrink-0 font-mono">
                                بداية اليومية
                            </span>
                        </div>
                        <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                                <Banknote size={24} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h3 className={`${getAutoShrinkNumberClass(drawerOpeningBalance, 'kpi-exec')} font-black text-teal-600 dark:text-teal-400 font-mono tracking-tight flex items-baseline gap-1 truncate`} dir="ltr" title={`${drawerOpeningBalance.toLocaleString('en-US')} ${t('egp')}`}>
                                    <span className="truncate">{drawerOpeningBalance.toLocaleString('en-US')}</span> <span className="text-xs font-bold text-slate-400 shrink-0">{t('egp')}</span>
                                </h3>
                                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                                    <span>رصيد الدرج الأساسي</span>
                                    <span className="text-teal-500 font-bold group-hover:-translate-x-0.5 transition-transform text-[11px]">تفاصيل ←</span>
                                </div>
                            </div>
                        </div>
                    </div>
                );

            default:
                return null;
        }
    };

    return (
        <div className="space-y-6">
            {/* 1. ترويسة بسيطة وهادئة مع أزرار الإجراءات السريعة */}
            <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-4 shadow-xs flex flex-wrap justify-between items-center gap-3 animate-fade-in">
                <div>
                    {(() => {
                        const trimmedName = currentUser?.name?.trim();
                        const isGenericAdmin = !trimmedName || trimmedName.toLowerCase() === 'admin';
                        const effectiveName = !isGenericAdmin 
                            ? trimmedName 
                            : (currentUser?.username || state.settings?.shopName || (language === 'ar' ? 'المستخدم' : 'User'));
                        return (
                            <h2 className="text-lg md:text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                                <span>{t('welcome_user')}</span>
                                <span className="text-primary-600 dark:text-primary-400 font-extrabold">{effectiveName}</span>
                            </h2>
                        );
                    })()}
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5 flex items-center gap-2">
                        <span>{formatDate(currentTime)}</span>
                        <span>•</span>
                        <span className="font-mono">{formatTime(currentTime)}</span>
                        <span>•</span>
                        <span className="text-slate-600 dark:text-slate-300 font-semibold">{state.settings.shopName}</span>
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => onNavigate('create_invoice')}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95 whitespace-nowrap"
                    >
                        <Plus size={15} />
                        <span>{language === 'ar' ? 'فاتورة جديدة' : 'New Invoice'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => onNavigate('closing')}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap"
                    >
                        <Award size={15} className="text-primary-500" />
                        <span>{language === 'ar' ? 'تقفيل الوردية' : 'Close Shift'}</span>
                    </button>
                </div>
            </div>

            {/* شريط التبويب: التحليلات المقارنة (الافتراضي على اليمين) مقابل ملخص اليوم والدرج */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60">
                    <button
                        type="button"
                        onClick={() => setDashboardTab('analytics')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            dashboardTab === 'analytics'
                                ? 'bg-primary-600 text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        <BarChart2 size={15} />
                        <span>{language === 'ar' ? 'التحليلات المقارنة' : 'Comparative Analytics'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setDashboardTab('daily')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            dashboardTab === 'daily'
                                ? 'bg-primary-600 text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        <Wallet size={15} />
                        <span>{language === 'ar' ? 'ملخص اليوم والدرج' : 'Daily Summary & Register'}</span>
                    </button>
                </div>
            </div>

            {/* بطاقة البدء السريع وإعداد المتجر الجديد (تظهر عند عدم وجود أصناف وفواتير) */}
            {state.items.length === 0 && state.invoices.length === 0 && (
                <div className="p-5 md:p-6 rounded-3xl bg-gradient-to-r from-rose-500/10 via-primary-500/10 to-rose-500/10 border border-primary-500/30 text-slate-800 dark:text-slate-100 shadow-sm animate-fade-in relative overflow-hidden">
                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                            <div className="w-12 h-12 rounded-2xl bg-primary-500/20 text-primary-600 dark:text-primary-400 border border-primary-500/30 flex items-center justify-center shrink-0">
                                <Building size={24} />
                            </div>
                            <div>
                                <h3 className="text-base md:text-lg font-black text-slate-900 dark:text-white">
                                    {language === 'ar' ? 'مرحباً بك في Flare One! متجرك الجديد جاهز للبدء' : 'Welcome to Flare One! Your clean store is ready'}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    {language === 'ar' ? 'ابدأ تشغيل نشاطك التجاري في 3 خطوات سريعة ومرنة:' : 'Start your business operations in 3 simple steps:'}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                            <button
                                type="button"
                                onClick={() => onNavigate('inventory')}
                                className="flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary-600 hover:bg-primary-500 text-white text-xs font-black shadow-sm transition-all cursor-pointer active:scale-95"
                            >
                                <Plus size={14} />
                                <span>{language === 'ar' ? '1. إضافة أول صنف بالمخزون' : '1. Add First Item'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => onNavigate('settings')}
                                className="flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition-all cursor-pointer"
                            >
                                <Settings size={14} />
                                <span>{language === 'ar' ? '2. إعدادات المتجر' : '2. Store Settings'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => onNavigate('create_invoice')}
                                className="flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary-600 hover:bg-primary-500 text-white text-xs font-black shadow-sm transition-all cursor-pointer active:scale-95"
                            >
                                <FileText size={14} />
                                <span>{language === 'ar' ? '3. أول فاتورة' : '3. First Invoice'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* =========================================================================
                التبويب 1: ملخص اليوم والدرج (Daily Summary & Register) - الافتراضي
               ========================================================================= */}
            {dashboardTab === 'daily' && (
                <div className="space-y-6 animate-fade-in">
                    {/* الإطار المالي المعماري الموحد */}
                    <div className="rounded-3xl bg-white dark:bg-[#0B0E17] border border-slate-200 dark:border-slate-800/80 p-6 shadow-sm dark:shadow-2xl relative overflow-hidden">
                        <div className="relative z-10 space-y-6">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800/70 pb-5">
                                <div>
                                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1">
                                        {language === 'ar' ? 'إجمالي مبيعات اليوم المحصلة' : "Today's Total Sales"}
                                    </span>
                                    <div className="flex items-baseline gap-2">
                                        <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-slate-900 dark:text-white font-mono tracking-tight" dir="ltr">
                                            {todaySalesTotal.toLocaleString('en-US')}
                                        </h1>
                                        <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-sans">{t('egp')}</span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <div className="px-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-right">
                                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block font-bold">{language === 'ar' ? 'عدد فواتير اليوم' : "Today's Invoices"}</span>
                                        <span className="text-lg font-black text-emerald-600 dark:text-emerald-400 font-mono">{todayInvoicesList.length}</span>
                                    </div>
                                </div>
                            </div>

                            {/* شبكة 2×2 بفواصل دقيقة — هادئة بدون شارات مزدحمة */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200/80 dark:bg-slate-800/60 rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800/70">
                                {/* 1. الدرج النقدي كاش */}
                                <div className="bg-slate-50/70 dark:bg-[#101420] p-4 flex flex-col justify-between">
                                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5 mb-2">
                                        <Wallet size={14} className="text-emerald-600 dark:text-emerald-400" />
                                        <span>{language === 'ar' ? 'الدرج النقدي (كاش)' : 'Drawer Cash'}</span>
                                    </span>
                                    <div>
                                        <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tracking-tight tabular-nums" dir="ltr">
                                            {expectedDrawerCash.toLocaleString('en-US')}
                                        </div>
                                        <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
                                            {language === 'ar' ? `مبيعات كاش: ${paymentBreakdown.cash.toLocaleString('en-US')} ج.م` : `Cash Sales: ${paymentBreakdown.cash}`}
                                        </span>
                                    </div>
                                </div>

                                {/* 2. إنستاباي وفيزا */}
                                <div className="bg-slate-50/70 dark:bg-[#101420] p-4 flex flex-col justify-between">
                                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5 mb-2">
                                        <CreditCard size={14} className="text-blue-600 dark:text-blue-400" />
                                        <span>{language === 'ar' ? 'إنستاباي وفيزا' : 'InstaPay & Cards'}</span>
                                    </span>
                                    <div>
                                        <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 font-mono tracking-tight tabular-nums" dir="ltr">
                                            {round2((paymentBreakdown.instapay || 0) + (paymentBreakdown.card || 0)).toLocaleString('en-US')}
                                        </div>
                                        <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
                                            {language === 'ar' ? `إنستا: ${paymentBreakdown.instapay.toLocaleString('en-US')} • فيزا: ${paymentBreakdown.card.toLocaleString('en-US')}` : `Insta: ${paymentBreakdown.instapay} • Visa: ${paymentBreakdown.card}`}
                                        </span>
                                    </div>
                                </div>

                                {/* 3. المحافظ الإلكترونية */}
                                <div className="bg-slate-50/70 dark:bg-[#101420] p-4 flex flex-col justify-between">
                                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5 mb-2">
                                        <Phone size={14} className="text-primary-600 dark:text-primary-400" />
                                        <span>{language === 'ar' ? 'المحافظ الإلكترونية' : 'E-Wallets'}</span>
                                    </span>
                                    <div>
                                        <div className="text-2xl font-bold text-primary-600 dark:text-primary-400 font-mono tracking-tight tabular-nums" dir="ltr">
                                            {paymentBreakdown.wallet.toLocaleString('en-US')}
                                        </div>
                                        <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
                                            {language === 'ar' ? 'محصل بالمحافظ اليوم' : 'Collected today'}
                                        </span>
                                    </div>
                                </div>

                                {/* 4. المديونيات والآجل */}
                                <div className="bg-slate-50/70 dark:bg-[#101420] p-4 flex flex-col justify-between">
                                    <div className="flex items-center justify-between gap-2 mb-2">
                                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                                            <Users size={14} className="text-rose-600 dark:text-rose-400" />
                                            <span>{language === 'ar' ? 'المديونيات والآجل' : 'Debts & Credit'}</span>
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => onNavigate('debts')}
                                            className="text-[10px] font-bold text-rose-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                                        >
                                            {language === 'ar' ? 'عرض ←' : 'View →'}
                                        </button>
                                    </div>
                                    <div>
                                        <div className="text-2xl font-bold text-rose-400 font-mono tracking-tight tabular-nums" dir="ltr">
                                            {totalCurrentDebts.toLocaleString('en-US')}
                                        </div>
                                        <span className="text-[11px] text-slate-500 mt-1 block">
                                            {language === 'ar' ? `على ${debtors.length} عميل` : `Across ${debtors.length} clients`}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* شريط طلبات الحجز الواردة بقبول/رفض فوري */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-5 shadow-xs">
                        <div className="flex items-center justify-between gap-3 mb-4">
                            <div className="flex items-center gap-2.5">
                                <div className="p-2 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-xl">
                                    <Calendar size={18} />
                                </div>
                                <div>
                                    <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm flex items-center gap-2">
                                        <span>{language === 'ar' ? 'طلبات الحجز الواردة لليوم' : "Today's Booking Requests"}</span>
                                        <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-black bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                                            {todayReservationsList.length}
                                        </span>
                                    </h3>
                                    <p className="text-[11px] text-slate-400 mt-0.5">
                                        {language === 'ar' ? 'قبول أو إلغاء فوري بضغطة واحدة، مع زر التحويل المباشر للفاتورة' : 'Quick 1-click confirmation or direct checkout'}
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => onNavigate('reservations')}
                                className="text-xs font-bold text-primary-600 dark:text-primary-400 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                                <span>{language === 'ar' ? 'عرض جدول الكراسي والمواعيد الكامل ←' : 'Full Appointments Table →'}</span>
                            </button>
                        </div>

                        {todayReservationsList.length === 0 ? (
                            <div className="text-center py-6 text-slate-400 flex flex-col items-center justify-center gap-1.5">
                                <Calendar size={28} className="text-slate-300 dark:text-slate-600" />
                                <p className="text-xs font-bold">{language === 'ar' ? 'لا توجد طلبات حجز مسجلة لليوم حالياً - جدول اليوم منتظم' : 'No bookings for today'}</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {todayReservationsList.slice(0, 6).map(res => {
                                    const isConfirmed = res.status === 'confirmed';
                                    const isPending = res.status === 'pending';
                                    const staffObj = state.staff.find(s => String(s.id) === String(res.staffId));
                                    const barberName = staffObj?.name || res.staffName || (res as any).staff_name || 'مصفف الصالون';
                                    const cName = res.customerName || (res as any).customer_name || '';
                                    const pMatch = cName ? cName.match(/\(([^)]+)\)/) : null;
                                    const rawPhone = (res as any).phone || (pMatch ? pMatch[1] : (state.customers.find(c => c.id === res.customerId)?.phone || ''));
                                    const cleanPhone = (rawPhone || '').replace(/[^0-9+]/g, '');
                                    const cleanCustomerName = cName ? cName.replace(/\s*\([^)]*\)/, '').trim() : 'عميل بدون اسم';

                                    return (
                                        <div
                                            key={res.id}
                                            className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                                                isConfirmed 
                                                    ? 'bg-emerald-500/5 border-emerald-500/20' 
                                                    : isPending 
                                                    ? 'bg-rose-500/5 border-rose-500/25'
                                                    : 'bg-slate-800/40 border-slate-700/60'
                                            }`}
                                        >
                                            <div>
                                                <div className="flex items-start justify-between gap-2 mb-2">
                                                    <div className="flex flex-col gap-0.5">
                                                        <span className="font-mono text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1" dir="ltr">
                                                            <Clock size={12} className="text-emerald-500" />
                                                            <span>{formatAppointmentTime(res.time)}</span>
                                                        </span>
                                                        <span className="font-mono text-[10px] text-slate-400 flex items-center gap-1" dir="ltr">
                                                            <Calendar size={10} className="text-slate-400" />
                                                            <span>{formatAppointmentDate(res.date)}</span>
                                                        </span>
                                                    </div>
                                                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                                                        isConfirmed 
                                                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                                                            : isPending 
                                                            ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                                            : 'bg-slate-700/60 text-slate-300'
                                                    }`}>
                                                        {isConfirmed ? 'مؤكد' : isPending ? 'قيد الانتظار' : res.status}
                                                    </span>
                                                </div>

                                                <h4 className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate">
                                                    {cleanCustomerName}
                                                </h4>

                                                <div className="flex items-center justify-between gap-2 text-xs text-slate-400 mt-1.5">
                                                    <span className="truncate">{barberName}</span>
                                                    {cleanPhone && (
                                                        <span className="font-mono text-[11px] text-emerald-400 font-bold" dir="ltr">
                                                            {cleanPhone}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-1.5 pt-2 border-t border-slate-200/50 dark:border-slate-800">
                                                {res.status === 'completed' ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            onNavigate('invoices');
                                                        }}
                                                        className="flex-1 py-1.5 px-2 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 text-blue-400 font-bold text-xs flex items-center justify-center gap-1 transition-all cursor-pointer"
                                                    >
                                                        <FileText size={13} />
                                                        <span>معاينة الفاتورة</span>
                                                    </button>
                                                ) : isPending ? (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                updateReservation?.({ ...res, status: 'confirmed' });
                                                                addToast?.(`تم تأكيد حجز ${cleanCustomerName}`, 'success');
                                                            }}
                                                            className="flex-1 py-1.5 px-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs flex items-center justify-center gap-1 shadow-xs transition-all cursor-pointer"
                                                            title="قبول وتأكيد الحجز"
                                                        >
                                                            <Check size={14} className="stroke-[2.5]" />
                                                            <span>قبول</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                updateReservation?.({ ...res, status: 'cancelled' });
                                                                addToast?.(`تم رفض حجز ${cleanCustomerName}`, 'info');
                                                            }}
                                                            className="p-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 transition-all cursor-pointer"
                                                            title="رفض الحجز"
                                                        >
                                                            <X size={14} className="stroke-[2.5]" />
                                                        </button>
                                                    </>
                                                ) : (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                sessionStorage.setItem('pending_pos_reservation', JSON.stringify({
                                                                    id: res.id,
                                                                    customerName: cleanCustomerName,
                                                                    phone: cleanPhone,
                                                                    staffId: res.staffId,
                                                                    serviceName: res.serviceName,
                                                                    notes: `حجز موعد ${res.date} ${res.time}`
                                                                }));
                                                                updateReservation?.({ ...res, status: 'completed' });
                                                                addToast?.(`تم تحويل حجز ${cleanCustomerName} لفاتورة وتصنيفه كمكتمل`, 'success');
                                                                onNavigate('create_invoice');
                                                            }}
                                                            className="flex-1 py-1.5 px-2 rounded-xl bg-primary-600 hover:bg-primary-500 text-white font-bold text-xs flex items-center justify-center gap-1 shadow-xs transition-all cursor-pointer"
                                                        >
                                                            <FileText size={13} />
                                                            <span>تحويل لفاتورة</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                updateReservation?.({ ...res, status: 'cancelled' });
                                                                addToast?.(`تم إلغاء حجز ${cleanCustomerName}`, 'info');
                                                            }}
                                                            className="p-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 transition-all cursor-pointer"
                                                            title="إلغاء الحجز"
                                                        >
                                                            <X size={14} className="stroke-[2.5]" />
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* عمودين بالأسفل: أحدث الفواتير + ترتيب أداء الحلاقين */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* العمود 1: أحدث الفواتير */}
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-5 shadow-xs flex flex-col justify-between">
                            <div>
                                <div className="flex justify-between items-center mb-4">
                                    <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 flex items-center gap-2">
                                        <div className="p-1.5 bg-blue-500/10 rounded-lg text-blue-400">
                                            <FileText size={16} />
                                        </div>
                                        <span>أحدث فواتير اليوم</span>
                                    </h3>
                                    <button
                                        type="button"
                                        onClick={() => onNavigate('invoices')}
                                        className="text-xs font-bold text-primary-500 hover:underline flex items-center gap-0.5 cursor-pointer"
                                    >
                                        <span>سجل الفواتير ←</span>
                                    </button>
                                </div>

                                <div className="space-y-2">
                                    {todayInvoicesList.length === 0 ? (
                                        <p className="text-slate-400 text-xs text-center py-8">لم تصدر أي فواتير اليوم حتى الآن</p>
                                    ) : (
                                        todayInvoicesList.slice(0, 5).map(inv => renderRecentInvoiceCard(inv, false))
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* العمود 2: ترتيب أداء الحلاقين بترقيم تحريري 01, 02, 03 */}
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-5 shadow-xs flex flex-col justify-between">
                            <div>
                                <div className="flex justify-between items-center mb-4">
                                    <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 flex items-center gap-2">
                                        <div className="p-1.5 bg-rose-500/10 rounded-lg text-rose-400">
                                            <Award size={16} />
                                        </div>
                                        <span>ترتيب أداء الحلاقين</span>
                                    </h3>
                                    <span className="text-[11px] text-slate-400 font-mono">
                                        {staffRows.length} مصفف
                                    </span>
                                </div>

                                <div className="space-y-2">
                                    {staffRows.length === 0 ? (
                                        <p className="text-slate-400 text-xs text-center py-8">لم تسجل مبيعات حلاقين حتى الآن</p>
                                    ) : (
                                        staffRows.slice(0, 5).map((staff, idx) => (
                                            <div
                                                key={staff.name}
                                                className="flex justify-between items-center p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 transition-all"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <span className="text-xs font-mono font-black text-primary-400 w-5">
                                                        {String(idx + 1).padStart(2, '0')}
                                                    </span>
                                                    <div className="min-w-0">
                                                        <h4 className="font-bold text-xs text-slate-800 dark:text-slate-100 truncate">
                                                            {staff.name}
                                                        </h4>
                                                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                                                            {staff.invoices} {language === 'ar' ? 'فواتير' : 'invoices'} • {staff.services || 0} {language === 'ar' ? 'خدمات' : 'services'}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="text-left font-mono shrink-0 flex items-baseline gap-1" dir="ltr">
                                                    <span className="font-black text-xs text-emerald-500 dark:text-emerald-400">
                                                        {staff.revenue.toLocaleString('en-US')}
                                                    </span>
                                                    <span className="text-[10px] text-slate-400 font-bold">
                                                        {t('egp')}
                                                    </span>
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* =========================================================================
                التبويب 2: التحليلات المقارنة (Comparative Analytics)
               ========================================================================= */}
            {dashboardTab === 'analytics' && (
                <div className="space-y-6 animate-fade-in">
                    {/* شريط فلترة الفترة الزمنية المتطور الشامل */}
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 rounded-xl px-3.5 py-2.5 shadow-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                                <Filter size={13} className="text-primary-500" />
                                <span>الفترة المحددة:</span>
                                <span className="text-slate-800 dark:text-slate-100 font-extrabold">
                                    {getRangeLabel(range)}
                                </span>
                            </span>
                        </div>

                        {/* أزرار اختيار الفترة الشاملة */}
                        <div className="inline-flex items-center p-1 rounded-full bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 gap-1 flex-wrap m3-elevation-0">
                            {rangeLabels.map(item => (
                                <button
                                    key={item.key}
                                    onClick={() => setRange(item.key)}
                                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer m3-state-layer ${
                                        (range === item.key || (range === 'day' && item.key === 'today'))
                                            ? 'bg-primary-600 text-white shadow-xs font-black'
                                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800/80'
                                    }`}
                                >
                                    {item.label}
                                </button>
                            ))}
                        </div>
                    </div>

            {/* 3. شبكة البطاقات الإحصائية التفاعلية (قابلة للنقر لعرض التفاصيل الكاملة والطباعة) */}
            {showStats && (
                <div className="space-y-3.5 animate-fade-in">
                    {/* شريط التبديل بين العرض التنفيذي وتخصيص المؤشرات والعرض التفصيلي الشامل */}
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <Activity size={14} className="text-primary-500" />
                            <span>{executiveView ? `الملخص التنفيذي (${activeKpiCards.length} مؤشرات)` : 'المؤشرات التفصيلية الشاملة (10 بطاقات كاملة)'}</span>
                        </span>
                        <div className="flex items-center gap-2">
                            {executiveView && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setTempSelectedKpiCards(activeKpiCards);
                                        setShowCustomizeModal(true);
                                    }}
                                    className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 flex items-center gap-1.5 transition-all cursor-pointer bg-blue-50/80 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/60 px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800/60 shadow-xs active:scale-95"
                                    title="تخصيص البطاقات المعروضة في شاشة العرض المباشر"
                                >
                                    <Settings size={13} className="text-blue-500" />
                                    <span>{language === 'ar' ? 'تخصيص العرض المباشر' : 'Customize Live Display'}</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setExecutiveView(!executiveView)}
                                className="text-xs font-bold text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 flex items-center gap-1 transition-colors cursor-pointer bg-primary-500/10 hover:bg-primary-500/15 px-3 py-1.5 rounded-xl border border-primary-500/25 active:scale-95"
                            >
                                <Activity size={13} />
                                <span>{executiveView ? 'عرض 10 مؤشرات تفصيلية ↓' : 'عرض الملخص التنفيذي ↑'}</span>
                            </button>
                        </div>
                    </div>

                    {executiveView ? (
                        /* =========================================================================
                           العرض التنفيذي المباشر (مخصص ومباشر - الافتراضي: إيرادات، أرباح، مصروفات، عملاء)
                           ========================================================================= */
                        <div className={`grid grid-cols-1 sm:grid-cols-2 ${activeKpiCards.length >= 4 ? 'lg:grid-cols-4' : activeKpiCards.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'} gap-4`}>
                            {activeKpiCards.map(cardId => renderExecutiveCard(cardId))}
                        </div>
                    ) : (
                        /* =========================================================================
                           العرض التفصيلي الشامل (10 بطاقات KPI متناسقة 5x2 دون أي تداخل)
                           ========================================================================= */
                        <div className="space-y-4">
                            {/* الصف الأول: المؤشرات المالية (المبيعات، الأرباح، المصروفات، المتوقع بالدرج، الرصيد الافتتاحي) */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5">
                                {/* 1. المبيعات */}
                                <div 
                                    onClick={() => setActiveModal('revenue')}
                                    className="rounded-2xl p-4 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                                    title="انقر لعرض تفاصيل المبيعات وطباعة التقرير"
                                >
                                    <div className="flex items-center justify-between gap-1.5 mb-2.5">
                                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                            {t('total_revenue')}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0 whitespace-nowrap">
                                            {getRangeLabel(range)}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                                            <DollarSign size={20} />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <h3 className={`${getAutoShrinkNumberClass(totalRevenue, 'kpi-card')} font-black text-emerald-500 font-mono tracking-tight flex items-baseline gap-1`} dir="ltr" title={`${totalRevenue.toLocaleString('en-US')} ${t('egp')}`}>
                                                <span className="shrink-0">{totalRevenue.toLocaleString('en-US')}</span>
                                                <span className="text-xs font-bold text-slate-400 shrink-0">{t('egp')}</span>
                                            </h3>
                                            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 mt-1 truncate">
                                                <span className="truncate">محصل نقدي: <b className="text-emerald-500 font-mono">{paymentBreakdown.cash.toLocaleString('en-US')}</b></span>
                                                <span className="text-primary-500 group-hover:-translate-x-0.5 transition-transform text-[10px] font-bold shrink-0">تفاصيل ←</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* 2. صافي الأرباح (دقيق 100% مع ربط التكلفة التجارية والديون) */}
                                <div 
                                    onClick={() => setActiveModal('profit')}
                                    className="rounded-2xl p-4 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                                    title="انقر لعرض تفاصيل العملية الحسابية للأرباح وطباعة التقرير"
                                >
                                    <div className="flex items-center justify-between gap-1.5 mb-2.5">
                                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                            {t('net_profit')}
                                        </span>
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 whitespace-nowrap ${accrualNetProfit >= 0 ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20' : 'bg-rose-500/10 text-rose-600 border border-rose-500/20'}`}>
                                            {accrualNetProfit >= 0 ? 'صافي أرباح' : 'عجز'}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200/60 dark:border-blue-800/60 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                                            <Banknote size={20} />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <h3 className={`${getAutoShrinkNumberClass(accrualNetProfit, 'kpi-card')} font-black font-mono tracking-tight flex items-baseline gap-1 ${accrualNetProfit >= 0 ? 'text-emerald-500' : 'text-rose-500'}`} dir="ltr" title={`${accrualNetProfit.toLocaleString('en-US')} ${t('egp')}`}>
                                                <span className="shrink-0">{accrualNetProfit.toLocaleString('en-US')}</span>
                                                <span className="text-xs font-bold text-slate-400 shrink-0">{t('egp')}</span>
                                            </h3>
                                            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 mt-1 truncate">
                                                <span className="truncate">التكلفة (COGS): <b className="font-mono">{totalCOGS.toLocaleString('en-US')}</b></span>
                                                <span className="text-blue-500 group-hover:-translate-x-0.5 transition-transform text-[10px] font-bold shrink-0">المعادلة ←</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* 3. المصروفات التشغيلية */}
                                <div 
                                    onClick={() => setActiveModal('expenses')}
                                    className="rounded-2xl p-4 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                                    title="انقر لعرض العملية الحسابية التفصيلية للمصروفات وطباعة التقرير"
                                >
                                    <div className="flex items-center justify-between gap-1.5 mb-2.5">
                                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                            {t('expenses')}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 shrink-0 whitespace-nowrap">
                                            تشغيلي
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200/60 dark:border-rose-800/60 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                                            <PieChart size={20} />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <h3 className={`${getAutoShrinkNumberClass(totalExpenses, 'kpi-card')} font-black text-rose-500 font-mono tracking-tight flex items-baseline gap-1`} dir="ltr" title={`${totalExpenses.toLocaleString('en-US')} ${t('egp')}`}>
                                                <span className="shrink-0">{totalExpenses.toLocaleString('en-US')}</span>
                                                <span className="text-xs font-bold text-slate-400 shrink-0">{t('egp')}</span>
                                            </h3>
                                            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 mt-1 truncate">
                                                <span className="truncate">المتوقع بالدرج: <b className="text-emerald-500 font-mono">{expectedDrawerCash.toLocaleString('en-US')}</b></span>
                                                <span className="text-rose-500 group-hover:-translate-x-0.5 transition-transform text-[10px] font-bold shrink-0">حساب كامل ←</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* 4. بطاقة المبلغ المتوقع في الدرج */}
                                <div 
                                    onClick={() => setActiveModal('drawer')}
                                    className="rounded-2xl p-4 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                                    title="انقر لعرض العملية الحسابية وتفاصيل المبلغ المتوقع بالدرج"
                                >
                                    <div className="flex items-center justify-between gap-1.5 mb-2.5">
                                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                            المتوقع بالدرج
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600 shrink-0 whitespace-nowrap">
                                            الدرج الآن
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-700/60 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                                            <Wallet size={20} />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <h3 className={`${getAutoShrinkNumberClass(expectedDrawerCash, 'kpi-card')} font-black font-mono tracking-tight text-emerald-500 flex items-baseline gap-1`} dir="ltr" title={`${expectedDrawerCash.toLocaleString('en-US')} ${t('egp')}`}>
                                                <span className="shrink-0">{expectedDrawerCash.toLocaleString('en-US')}</span>
                                                <span className="text-xs font-bold text-slate-400 shrink-0">{t('egp')}</span>
                                            </h3>
                                            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 mt-1 truncate">
                                                <span className="truncate">مبيعات نقدي: <b className="text-emerald-500 font-mono">+{todayCashSales.toLocaleString('en-US')}</b></span>
                                                <span className="text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 group-hover:-translate-x-0.5 transition-transform text-[10px] font-bold shrink-0">الجرد ←</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* 5. بطاقة الرصيد الافتتاحي للدرج */}
                                <div 
                                    onClick={() => setActiveModal('opening')}
                                    className="rounded-2xl p-4 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                                    title="انقر لعرض تفاصيل الرصيد الافتتاحي المعتمد لبداية اليوم"
                                >
                                    <div className="flex items-center justify-between gap-1.5 mb-2.5">
                                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                            الرصيد الافتتاحي
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-600 shrink-0 whitespace-nowrap">
                                            افتتاحي
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-700/60 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                                            <Banknote size={20} />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <h3 className={`${getAutoShrinkNumberClass(drawerOpeningBalance, 'kpi-card')} font-black text-primary-600 dark:text-primary-400 font-mono tracking-tight flex items-baseline gap-1`} dir="ltr" title={`${drawerOpeningBalance.toLocaleString('en-US')} ${t('egp')}`}>
                                                <span className="shrink-0">{drawerOpeningBalance.toLocaleString('en-US')}</span>
                                                <span className="text-xs font-bold text-slate-400 shrink-0">{t('egp')}</span>
                                            </h3>
                                            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 mt-1 truncate">
                                                <span className="truncate">{hasManualOverrideToday ? 'تم تعيينه يدوياً' : (yesterdayRemainingInDrawer !== null ? 'مرحل من الأمس' : 'رصيد الأساس')}</span>
                                                <span className="text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 group-hover:-translate-x-0.5 transition-transform text-[10px] font-bold shrink-0">العهدة ←</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* الصف الثاني: العمليات والعملاء (ديون العملاء، عدد الفواتير، متوسط الفاتورة، المرتجعات، أفضل موظف) */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5">
                                {/* 6. بطاقة ديون العملاء */}
                                <div 
                                    onClick={() => setActiveModal('debts')}
                                    className="rounded-2xl p-4 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                                    title="انقر لعرض كشف حسابات وديون العملاء وطباعة التقرير"
                                >
                                    <div className="flex items-center justify-between gap-1.5 mb-2.5">
                                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                            ديون العملاء
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 shrink-0 whitespace-nowrap">
                                            {debtors.length} عميل
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200/60 dark:border-rose-800/60 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                                            <CreditCard size={20} />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <h3 className={`${getAutoShrinkNumberClass(totalCurrentDebts, 'kpi-card')} font-black text-rose-500 font-mono tracking-tight flex items-baseline gap-1`} dir="ltr" title={`${totalCurrentDebts.toLocaleString('en-US')} ${t('egp')}`}>
                                                <span className="shrink-0">{totalCurrentDebts.toLocaleString('en-US')}</span>
                                                <span className="text-xs font-bold text-slate-400 shrink-0">{t('egp')}</span>
                                            </h3>
                                            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 mt-1 truncate">
                                                <span className="truncate">آجل بالفترة: <b className="font-mono">{paymentBreakdown.credit.toLocaleString('en-US')}</b></span>
                                                <span className="text-rose-500 group-hover:-translate-x-0.5 transition-transform text-[10px] font-bold shrink-0">كشف الحساب ←</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* 7. عدد الفواتير */}
                                <div 
                                    onClick={() => setActiveModal('invoices')}
                                    className="rounded-2xl p-4 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                                    title="انقر لعرض قائمة الفواتير وطباعة التقرير"
                                >
                                    <div className="flex items-center justify-between gap-1.5 mb-2.5">
                                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                            {t('invoices')}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0 whitespace-nowrap">
                                            إجمالي الفترة
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                                            <FileText size={20} />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <h3 className={`${getAutoShrinkNumberClass(totalInvoicesCount, 'kpi-card')} font-black text-emerald-600 dark:text-emerald-400 font-mono tracking-tight flex items-baseline gap-1`} dir="ltr" title={`${totalInvoicesCount.toLocaleString('en-US')} ${language === 'ar' ? 'عدد' : t('invoices')}`}>
                                                <span className="shrink-0">{totalInvoicesCount.toLocaleString('en-US')}</span>
                                                <span className="text-xs font-bold text-slate-400 shrink-0">{language === 'ar' ? 'عدد' : 'Count'}</span>
                                            </h3>
                                            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 mt-1 truncate">
                                                <span className="truncate">فواتير نقدية وآجلة</span>
                                                <span className="text-emerald-500 group-hover:-translate-x-0.5 transition-transform text-[10px] font-bold shrink-0">عرض القائمة ←</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* 8. عدد الزوار */}
                                <div 
                                    onClick={() => setActiveModal('visitors')}
                                    className="rounded-2xl p-4 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                                    title={language === 'ar' ? 'انقر لعرض إحصائيات الزوار وطباعة التقرير' : 'Click to view visitor analytics & report'}
                                >
                                    <div className="flex items-center justify-between gap-1.5 mb-2.5">
                                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                            {language === 'ar' ? 'عدد الزوار' : 'Total Visitors'}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 shrink-0 whitespace-nowrap">
                                            {language === 'ar' ? 'إقبال العملاء' : 'Footfall'}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200/60 dark:border-blue-800/60 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                                            <Users size={20} />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <h3 className={`${getAutoShrinkNumberClass(totalVisitorsCount, 'kpi-card')} font-black text-blue-600 dark:text-blue-400 font-mono tracking-tight flex items-baseline gap-1`} dir="ltr" title={`${totalVisitorsCount.toLocaleString('en-US')} ${language === 'ar' ? 'زائر' : 'visitors'}`}>
                                                <span className="shrink-0">{totalVisitorsCount.toLocaleString('en-US')}</span>
                                                <span className="text-xs font-bold text-slate-400 shrink-0">{language === 'ar' ? 'زائر' : 'visitors'}</span>
                                            </h3>
                                            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 mt-1 truncate">
                                                <span className="truncate">{language === 'ar' ? 'العملاء الوافدون للفرع' : 'Unique branch visitors'}</span>
                                                <span className="text-blue-500 group-hover:-translate-x-0.5 transition-transform text-[10px] font-bold shrink-0">{language === 'ar' ? 'إحصائيات ←' : 'Stats ←'}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* 9. المرتجعات */}
                                <div 
                                    onClick={() => setActiveModal('returns')}
                                    className="rounded-2xl p-4 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                                    title="انقر لعرض سجل المرتجعات وطباعة التقرير"
                                >
                                    <div className="flex items-center justify-between gap-1.5 mb-2.5">
                                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                            {t('returns')}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 shrink-0 whitespace-nowrap">
                                            {periodFilteredReturns.length} عملية
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200/60 dark:border-rose-800/60 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                                            <TrendingDown size={20} />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <h3 className={`${getAutoShrinkNumberClass(totalReturns, 'kpi-card')} font-black text-rose-500 font-mono tracking-tight flex items-baseline gap-1`} dir="ltr" title={`${totalReturns.toLocaleString('en-US')} ${t('egp')}`}>
                                                <span className="shrink-0">{totalReturns.toLocaleString('en-US')}</span>
                                                <span className="text-xs font-bold text-slate-400 shrink-0">{t('egp')}</span>
                                            </h3>
                                            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 mt-1 truncate">
                                                <span className="truncate">مرتجعات الفترة</span>
                                                <span className="text-rose-500 group-hover:-translate-x-0.5 transition-transform text-[10px] font-bold shrink-0">السجل ←</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* 10. أفضل موظف */}
                                <div 
                                    onClick={() => setActiveModal('staff')}
                                    className="rounded-2xl p-4 bg-white dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer group relative overflow-hidden flex flex-col justify-between"
                                    title="انقر لعرض تصنيف وإنتاجية جميع الموظفين مع إمكانية التحديد والطباعة"
                                >
                                    <div className="flex items-center justify-between gap-1.5 mb-2.5">
                                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                            {language === 'ar' ? 'أفضل موظف' : 'Top Staff'}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0 whitespace-nowrap">
                                            الأعلى مبيعاً
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                                            <Award size={20} />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight truncate" title={topStaff ? topStaff[0] : (language === 'ar' ? 'لا يوجد' : 'None')}>
                                                {topStaff ? topStaff[0] : (language === 'ar' ? 'لا يوجد' : 'None')}
                                            </h3>
                                            <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 mt-1 truncate">
                                                <span className="font-mono text-emerald-500 font-extrabold truncate" dir="ltr">
                                                    {topStaff ? `${Number(topStaff[1]).toLocaleString('en-US')} ج.م` : 'لم تسجل مبيعات'}
                                                </span>
                                                <span className="text-emerald-500 group-hover:-translate-x-0.5 transition-transform text-[10px] font-bold shrink-0">الترتيب ←</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* 4. قسم الرسم البياني + الفواتير الأخيرة */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* بطاقة الرسم البياني */}
                <Card className="lg:col-span-2 relative overflow-hidden flex flex-col justify-between">
                    <div>
                        <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
                            <div className="flex flex-wrap items-center gap-3">
                                <h3 className="font-bold text-lg text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
                                    <div className="p-2 bg-blue-50 dark:bg-blue-900/30 rounded-xl text-blue-600 dark:text-blue-400 shadow-xs">
                                        <BarChart2 size={20}/>
                                    </div>
                                    <span className="font-extrabold">{language === 'ar' ? 'رسم بياني' : 'Chart'}</span>
                                </h3>

                                {/* أزرار الإحصائيات: المبيعات (أخضر) - الفواتير (أخضر) - الزوار (أزرق) - المصاريف (أحمر) */}
                                <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800/90 rounded-xl border border-slate-200 dark:border-slate-700/80 gap-1">
                                    <button
                                        type="button"
                                        onClick={() => setChartMetric('sales')}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                                            chartMetric === 'sales'
                                                ? 'bg-emerald-600 text-white shadow-xs'
                                                : 'text-slate-600 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                                        }`}
                                    >
                                        <TrendingUp size={13} className={chartMetric === 'sales' ? 'text-white' : 'text-emerald-500'} />
                                        <span>{language === 'ar' ? 'المبيعات' : 'Sales'}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setChartMetric('invoices')}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                                            chartMetric === 'invoices'
                                                ? 'bg-emerald-600 text-white shadow-xs'
                                                : 'text-slate-600 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                                        }`}
                                    >
                                        <FileText size={13} className={chartMetric === 'invoices' ? 'text-white' : 'text-emerald-500'} />
                                        <span>{language === 'ar' ? 'الفواتير' : 'Invoices'}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setChartMetric('visitors')}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                                            chartMetric === 'visitors'
                                                ? 'bg-blue-600 text-white shadow-xs'
                                                : 'text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30'
                                        }`}
                                    >
                                        <Users size={13} className={chartMetric === 'visitors' ? 'text-white' : 'text-blue-500'} />
                                        <span>{language === 'ar' ? 'الزوار' : 'Visitors'}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setChartMetric('expenses')}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                                            chartMetric === 'expenses'
                                                ? 'bg-rose-600 text-white shadow-xs'
                                                : 'text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                                        }`}
                                    >
                                        <PieChart size={13} className={chartMetric === 'expenses' ? 'text-white' : 'text-rose-500'} />
                                        <span>{language === 'ar' ? 'المصاريف' : 'Expenses'}</span>
                                    </button>
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                                    {chartMetricSummary.label}
                                </span>
                                <span className={`text-xs font-black px-2.5 py-1 rounded-lg border font-mono ${
                                    chartMetric === 'expenses'
                                        ? 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 border-rose-200/50 dark:border-rose-800/50'
                                        : chartMetric === 'visitors'
                                        ? 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 border-blue-200/50 dark:border-blue-800/50'
                                        : 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/50 dark:border-emerald-800/50'
                                }`}>
                                    {chartMetricSummary.value}
                                </span>
                            </div>
                        </div>

                        <SimpleBarChart 
                            data={chartData} 
                            color={
                                chartMetric === 'expenses'
                                    ? '#ef4444'
                                    : chartMetric === 'visitors'
                                    ? '#2563eb'
                                    : '#10b981'
                            }
                            unit={chartMetricSummary.unit} 
                        />
                    </div>
                </Card>
                
                {/* الفواتير الأخيرة في الفترة */}
                <Card className="flex flex-col justify-between">
                    <div>
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="font-bold text-lg text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
                                <div className="p-2 bg-blue-50 dark:bg-blue-900/30 rounded-xl text-blue-600 dark:text-blue-400">
                                    <FileText size={20}/>
                                </div>
                                <span>{t('recent_invoices')}</span>
                            </h3>
                            <button
                                onClick={() => onNavigate('invoices')}
                                className="text-xs font-bold text-primary-600 dark:text-primary-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                            >
                                <span>{t('view_more')}</span>
                                <ChevronRight size={14} />
                            </button>
                        </div>
                        <div className="space-y-2.5">
                            {periodFilteredInvoices.length === 0 ? (
                                <p className="text-slate-400 text-center py-8">{t('no_data')}</p>
                            ) : (
                                periodFilteredInvoices.slice(0, 5).map(inv => renderRecentInvoiceCard(inv, true))
                            )}
                        </div>
                    </div>
                </Card>
            </div>

                    {/* 5. الأصناف والخدمات الأكثر طلباً ومبيعاً خلال الفترة مع حساب الأرباح */}
                    <div className="animate-fade-in">
                        <Card className="relative overflow-hidden">
                            <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
                                <h3 className="font-bold text-lg text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
                                    <div className="p-2 bg-rose-50 dark:bg-rose-900/30 rounded-xl text-rose-600 dark:text-rose-400">
                                        <Award size={20} />
                                    </div>
                                    <span>الأصناف والخدمات الأكثر مبيعاً في {getRangeLabel(range)}</span>
                                </h3>
                                <span className="text-xs text-slate-400 font-medium">
                                    {language === 'ar' ? 'مرتبة بحسب حجم المبيعات والأرباح' : 'Ranked by volume'}
                                </span>
                            </div>

                            {topSellingItems.length === 0 ? (
                                <div className="text-center py-6 text-slate-400 text-sm">
                                    {language === 'ar' ? 'لا توجد مبيعات مسجلة في هذه الفترة' : 'No sales recorded in this period'}
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                                    {topSellingItems.map((item, idx) => {
                                        const rankColors = [
                                            'from-rose-500 to-rose-400 text-rose-950',
                                            'from-slate-300 to-slate-400 text-slate-900',
                                            'from-rose-700 to-rose-600 text-white',
                                            'from-primary-600 to-sky-500 text-white',
                                            'from-teal-600 to-emerald-600 text-white',
                                        ];
                                        return (
                                            <div 
                                                key={item.name} 
                                                className="relative p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/60 hover:shadow-md transition-all duration-200 group"
                                            >
                                                <div className="flex items-center justify-between gap-2 mb-2">
                                                    <span className={`w-6 h-6 rounded-lg bg-gradient-to-br ${rankColors[idx] || rankColors[3]} flex items-center justify-center text-xs font-black shadow-sm`}>
                                                        #{idx + 1}
                                                    </span>
                                                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-700 px-2 py-0.5 rounded-md border border-slate-200/50 dark:border-slate-600 font-mono">
                                                        {item.count} {language === 'ar' ? 'طلب' : 'sold'}
                                                    </span>
                                                </div>
                                                <h4 className="font-bold text-slate-800 dark:text-slate-100 text-sm truncate mb-1" title={item.name}>
                                                    {item.name}
                                                </h4>
                                                <div className="flex items-center justify-between text-xs">
                                                    <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                                                        {item.total.toLocaleString('en-US')} {t('egp')}
                                                    </span>
                                                    {item.cost > 0 && (
                                                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono font-bold" title="ربح الصنف بعد خصم التكلفة">
                                                            +{item.profit.toLocaleString('en-US')} ربح
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </Card>
                    </div>
                </div>
            )}

            {/* ========================================================================= */}
            {/* النوافذ المنبثقة التفصيلية عند الضغط على أي بطاقة مع زر الطباعة         */}
            {/* ========================================================================= */}

            {/* 1. نافذة تفاصيل المصروفات مع المعادلة الحسابية الكاملة */}
            {activeModal === 'expenses' && (
                <ModalShell 
                    title="العملية الحسابية وتفاصيل المصروفات" 
                    onClose={() => setActiveModal(null)}
                    maxWidth="max-w-2xl"
                >
                    <div className="space-y-4">
                        {/* المعادلة الحسابية الواضحة كما طلب المستخدم */}
                        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-xs font-bold text-rose-800 dark:text-rose-300">
                                    المعادلة الحسابية لإجمالي المصروفات ({getRangeLabel(range)}):
                                </span>
                                <span className="font-bold text-rose-600 dark:text-rose-400 font-mono text-base">
                                    الإجمالي = {totalExpenses.toLocaleString('en-US')} {t('egp')}
                                </span>
                            </div>
                            <div className="text-xs font-mono text-rose-900 dark:text-rose-200 bg-white/80 dark:bg-slate-900/60 p-3 rounded-lg border border-rose-200/50 flex flex-wrap gap-2 items-center">
                                {periodFilteredExpenses.length === 0 ? (
                                    <span>لا توجد مصروفات مسجلة في هذه الفترة</span>
                                ) : (
                                    <>
                                        {periodFilteredExpenses.map((exp, idx) => (
                                            <span key={exp.id || idx} className="inline-flex items-center gap-1 bg-rose-100 dark:bg-rose-900/50 px-2 py-0.5 rounded">
                                                <b>{Number(exp.amount).toLocaleString('en-US')}</b>
                                                <span className="text-[10px] text-slate-600 dark:text-slate-300">({exp.category || exp.title || 'بند'})</span>
                                                {idx < periodFilteredExpenses.length - 1 && <span className="text-rose-500 font-black">+</span>}
                                            </span>
                                        ))}
                                        <span className="font-black text-rose-600 dark:text-rose-400">= {totalExpenses.toLocaleString('en-US')} ج.م</span>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* جدول البنود */}
                        <div className="max-h-64 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl">
                            <table className="w-full text-xs text-right">
                                <thead className="bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-300 sticky top-0">
                                    <tr>
                                        <th className="p-2.5">التصنيف</th>
                                        <th className="p-2.5">البيان / الملاحظات</th>
                                        <th className="p-2.5">التاريخ</th>
                                        <th className="p-2.5">المسؤول</th>
                                        <th className="p-2.5 text-left">المبلغ</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {periodFilteredExpenses.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="p-4 text-center text-slate-400">لا توجد مصروفات مسجلة</td>
                                        </tr>
                                    ) : (
                                        periodFilteredExpenses.map(exp => (
                                            <tr key={exp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                <td className="p-2.5 font-bold text-slate-800 dark:text-slate-200">{exp.category}</td>
                                                <td className="p-2.5 text-slate-600 dark:text-slate-400">{exp.note || exp.title || '-'}</td>
                                                <td className="p-2.5 text-slate-500 font-mono">{exp.date}</td>
                                                <td className="p-2.5 text-slate-500">{exp.recordedBy || 'المسؤول'}</td>
                                                <td className="p-2.5 font-bold font-mono text-rose-600 text-left">
                                                    {Number(exp.amount).toLocaleString('en-US')} ج.م
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* زر الطباعة والإغلاق */}
                        <div className="flex justify-between items-center pt-2">
                            <button
                                onClick={() => handlePrintCard('expenses')}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition-all cursor-pointer active:scale-95"
                            >
                                <Printer size={16} />
                                <span>طباعة تقرير المصروفات</span>
                            </button>
                            <button
                                onClick={() => setActiveModal(null)}
                                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 cursor-pointer"
                            >
                                إغلاق
                            </button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* 2. نافذة ديون العملاء وربطها بالأرباح والفواتير الآجلة */}
            {activeModal === 'debts' && (
                <ModalShell 
                    title="كشف حسابات وديون العملاء والربط بالأرباح" 
                    onClose={() => setActiveModal(null)}
                    maxWidth="max-w-2xl"
                >
                    <div className="space-y-4">
                        {/* بطاقات المؤشرات السريعة للديون */}
                        <div className="grid grid-cols-3 gap-2.5 text-center">
                            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
                                <span className="text-[10px] text-rose-700 dark:text-rose-400 block font-bold">إجمالي الديون القائمة</span>
                                <span className="text-base font-black text-rose-600 dark:text-rose-300 font-mono">
                                    {totalCurrentDebts.toLocaleString('en-US')} ج.م
                                </span>
                            </div>
                            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800">
                                <span className="text-[10px] text-blue-700 dark:text-blue-400 block font-bold">فواتير آجلة بالفترة</span>
                                <span className="text-base font-black text-blue-600 dark:text-blue-300 font-mono">
                                    {paymentBreakdown.credit.toLocaleString('en-US')} ج.م
                                </span>
                            </div>
                            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                                <span className="text-[10px] text-emerald-700 dark:text-emerald-400 block font-bold">تحصيلات الديون بالفترة</span>
                                <span className="text-base font-black text-emerald-600 dark:text-emerald-300 font-mono">
                                    {periodDebtCollected.toLocaleString('en-US')} ج.م
                                </span>
                            </div>
                        </div>

                        {/* توضيح الربط بصافي الأرباح */}
                        <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                            <p className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                                <Info size={14} className="text-primary-500" />
                                <span>كيف تؤثر الديون على صافي الأرباح؟</span>
                            </p>
                            <p className="text-[11px] leading-relaxed">
                                الفواتير الآجلة تُحتسب ضمن <b>الأرباح الدفترية</b>، لكنها تُستبعد من <b>السيولة النقدية الفعلية</b> حتى يتم سدادها عبر سندات القبض لضمان دقة الحسابات 100%.
                            </p>
                        </div>

                        {/* قائمة العملاء المدينين */}
                        <div className="max-h-60 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl">
                            <table className="w-full text-xs text-right">
                                <thead className="bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-300 sticky top-0">
                                    <tr>
                                        <th className="p-2.5">العميل</th>
                                        <th className="p-2.5">الهاتف</th>
                                        <th className="p-2.5 text-left">المديونية</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {debtors.length === 0 ? (
                                        <tr>
                                            <td colSpan={3} className="p-4 text-center text-slate-400">لا توجد مديونيات قائمة على أي عميل</td>
                                        </tr>
                                    ) : (
                                        debtors.map(c => (
                                            <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                <td className="p-2.5 font-bold text-slate-800 dark:text-slate-200">{c.name}</td>
                                                <td className="p-2.5 font-mono text-slate-500">{c.phone || '-'}</td>
                                                <td className="p-2.5 font-bold font-mono text-rose-600 text-left">
                                                    {(c.balance || 0).toLocaleString('en-US')} ج.م
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* أزرار التحكم */}
                        <div className="flex justify-between items-center pt-2">
                            <div className="flex gap-2">
                                <button
                                    onClick={() => handlePrintCard('debts')}
                                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition-all cursor-pointer active:scale-95"
                                >
                                    <Printer size={16} />
                                    <span>طباعة كشف الديون</span>
                                </button>
                                <button
                                    onClick={() => { setActiveModal(null); onNavigate('debts'); }}
                                    className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                                >
                                    إدارة الديون بالكامل ←
                                </button>
                            </div>
                            <button
                                onClick={() => setActiveModal(null)}
                                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 cursor-pointer"
                            >
                                إغلاق
                            </button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* 3. نافذة تفاصيل صافي الأرباح مع المعادلة الرياضية الشاملة */}
            {activeModal === 'profit' && (
                <ModalShell 
                    title="التحليل المالي التفصيلي لصافي الأرباح (100% دقيق)" 
                    onClose={() => setActiveModal(null)}
                    maxWidth="max-w-2xl"
                >
                    <div className="space-y-4">
                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3 flex items-center justify-between">
                                <span>المعادلة المحاسبية المعتمدة ({getRangeLabel(range)}):</span>
                                <span className="font-mono text-emerald-600 dark:text-emerald-400 font-extrabold text-base">
                                    صافي الربح = {accrualNetProfit.toLocaleString('en-US')} {t('egp')}
                                </span>
                            </h4>

                            <div className="space-y-2 text-xs font-mono">
                                <div className="flex justify-between items-center p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                                    <span className="text-emerald-700 dark:text-emerald-400 font-bold">[+] إجمالي الإيرادات والمبيعات:</span>
                                    <span className="font-bold text-emerald-600">+{totalRevenue.toLocaleString('en-US')} ج.م</span>
                                </div>
                                <div className="flex justify-between items-center p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                                    <span className="text-rose-700 dark:text-rose-400 font-bold">[-] التكلفة التجارية للمنتجات والخدمات (COGS):</span>
                                    <span className="font-bold text-rose-600">-{totalCOGS.toLocaleString('en-US')} ج.م</span>
                                </div>
                                <div className="flex justify-between items-center p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                                    <span className="text-rose-700 dark:text-rose-400 font-bold">[-] المصروفات التشغيلية:</span>
                                    <span className="font-bold text-rose-600">-{totalExpenses.toLocaleString('en-US')} ج.م</span>
                                </div>
                                <div className="flex justify-between items-center p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                                    <span className="text-rose-700 dark:text-rose-400 font-bold">[-] المرتجعات المعتمدة:</span>
                                    <span className="font-bold text-rose-600">-{totalReturns.toLocaleString('en-US')} ج.م</span>
                                </div>
                                {periodStaffCosts > 0 && (
                                    <div className="flex justify-between items-center p-2 rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                                        <span className="text-rose-700 dark:text-rose-400 font-bold">[-] أجور وعمولات الموظفين:</span>
                                        <span className="font-bold text-rose-600">-{periodStaffCosts.toLocaleString('en-US')} ج.م</span>
                                    </div>
                                )}
                                <div className="flex justify-between items-center p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-sm font-black">
                                    <span className="text-emerald-900 dark:text-emerald-200">[=] صافي الربح الدفتري الفعلي:</span>
                                    <span className={accrualNetProfit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600'}>
                                        {accrualNetProfit.toLocaleString('en-US')} ج.م
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* مقارنة السيولة النقدية المحصلة */}
                        <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                            <span className="font-bold text-slate-800 dark:text-slate-100">تحليل السيولة النقدية والديون:</span>
                            <div className="grid grid-cols-2 gap-2 text-center pt-1 font-mono">
                                <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border">
                                    <span className="text-[10px] text-slate-500 block">فواتير آجلة لم تُسدد بعد</span>
                                    <b className="text-rose-600">{paymentBreakdown.credit.toLocaleString('en-US')} ج.م</b>
                                </div>
                                <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border">
                                    <span className="text-[10px] text-slate-500 block">صافي الأرباح المحصلة نقداً</span>
                                    <b className="text-emerald-600">{cashNetProfit.toLocaleString('en-US')} ج.م</b>
                                </div>
                            </div>
                        </div>

                        {/* زر الطباعة والإغلاق */}
                        <div className="flex justify-between items-center pt-2">
                            <button
                                onClick={() => handlePrintCard('profit')}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-500 text-white text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95"
                            >
                                <Printer size={16} />
                                <span>طباعة التقرير المالي للأرباح</span>
                            </button>
                            <button
                                onClick={() => setActiveModal(null)}
                                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 cursor-pointer"
                            >
                                إغلاق
                            </button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* 4. نافذة تفاصيل المبيعات */}
            {activeModal === 'revenue' && (
                <ModalShell 
                    title="تفاصيل الإيرادات والمبيعات وطرق الدفع" 
                    onClose={() => setActiveModal(null)}
                    maxWidth="max-w-2xl"
                >
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-center">
                            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                                <span className="text-[10px] text-emerald-700 dark:text-emerald-400 block font-bold">نقدي</span>
                                <span className="text-base font-black text-emerald-600 dark:text-emerald-300 font-mono">
                                    {paymentBreakdown.cash.toLocaleString('en-US')} ج.م
                                </span>
                            </div>
                            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800">
                                <span className="text-[10px] text-blue-700 dark:text-blue-400 block font-bold">بطاقة / فيزا</span>
                                <span className="text-base font-black text-blue-600 dark:text-blue-300 font-mono">
                                    {paymentBreakdown.card.toLocaleString('en-US')} ج.م
                                </span>
                            </div>
                            <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800">
                                <span className="text-[10px] text-sky-700 dark:text-sky-400 block font-bold">محافظ إلكترونية</span>
                                <span className="text-base font-black text-sky-600 dark:text-sky-300 font-mono">
                                    {paymentBreakdown.wallet.toLocaleString('en-US')} ج.م
                                </span>
                            </div>
                            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800">
                                <span className="text-[10px] text-blue-700 dark:text-blue-400 block font-bold">تحويل بنكي (انستا)</span>
                                <span className="text-base font-black text-blue-600 dark:text-blue-300 font-mono">
                                    {paymentBreakdown.instapay.toLocaleString('en-US')} ج.م
                                </span>
                            </div>
                            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
                                <span className="text-[10px] text-rose-700 dark:text-rose-400 block font-bold">آجل (على الحساب)</span>
                                <span className="text-base font-black text-rose-600 dark:text-rose-300 font-mono">
                                    {paymentBreakdown.credit.toLocaleString('en-US')} ج.م
                                </span>
                            </div>
                            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700">
                                <span className="text-[10px] text-slate-500 block font-bold">إجمالي المبيعات</span>
                                <span className="text-base font-black text-slate-800 dark:text-slate-100 font-mono">
                                    {totalRevenue.toLocaleString('en-US')} ج.م
                                </span>
                            </div>
                        </div>

                        {/* زر الطباعة والإغلاق */}
                        <div className="flex justify-between items-center pt-2">
                            <button
                                onClick={() => handlePrintCard('revenue')}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-500 text-white text-xs font-bold shadow-sm transition-all cursor-pointer active:scale-95"
                            >
                                <Printer size={16} />
                                <span>طباعة تقرير المبيعات</span>
                            </button>
                            <button
                                onClick={() => setActiveModal(null)}
                                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 cursor-pointer"
                            >
                                إغلاق
                            </button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* 5. نافذة أفضل موظف مع إمكانية التحديد والتبديل من داخل النافذة مباشرة */}
            {activeModal === 'staff' && (
                <ModalShell 
                    title="كشف إنتاجية وترتيب أفضل الموظفين" 
                    onClose={() => setActiveModal(null)}
                    maxWidth="max-w-2xl"
                >
                    <div className="space-y-4">
                        {/* تبديل الفترة من داخل النافذة مباشرة كما طلب المستخدم حرفياً */}
                        <div className="flex items-center justify-between p-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                                تحديد فترة الترتيب من داخل النافذة:
                            </span>
                            <div className="inline-flex bg-white dark:bg-slate-900 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 gap-1 flex-wrap">
                                {rangeLabels.map(item => (
                                    <button
                                        key={item.key}
                                        onClick={() => setStaffModalRange(item.key)}
                                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                                            (staffModalRange === item.key || (staffModalRange === 'day' && item.key === 'today'))
                                                ? 'bg-primary-600 text-white shadow-xs'
                                                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                                        }`}
                                    >
                                        {item.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* فلتر معيار الترتيب (إجمالي المبيعات / عدد الفواتير / إجمالي الخدمات) */}
                        <div className="flex items-center justify-between p-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                                <Filter size={14} className="text-primary-500" />
                                <span>ترتيب وتصنيف الموظفين بحسب:</span>
                            </div>
                            <div className="inline-flex bg-white dark:bg-slate-900 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 gap-1 flex-wrap">
                                <button
                                    type="button"
                                    onClick={() => setStaffSortCriteria('revenue')}
                                    className={`px-3 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                                        staffSortCriteria === 'revenue'
                                            ? 'bg-emerald-600 text-white shadow-xs'
                                            : 'text-slate-600 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400'
                                    }`}
                                >
                                    <DollarSign size={13} />
                                    <span>إجمالي المبيعات</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setStaffSortCriteria('invoices')}
                                    className={`px-3 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                                        staffSortCriteria === 'invoices'
                                            ? 'bg-emerald-600 text-white shadow-xs'
                                            : 'text-slate-600 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400'
                                    }`}
                                >
                                    <FileText size={13} />
                                    <span>عدد الفواتير</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setStaffSortCriteria('services')}
                                    className={`px-3 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                                        staffSortCriteria === 'services'
                                            ? 'bg-blue-600 text-white shadow-xs'
                                            : 'text-slate-600 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400'
                                    }`}
                                >
                                    <Package size={13} />
                                    <span>إجمالي الخدمات</span>
                                </button>
                            </div>
                        </div>

                        {/* جدول ترتيب الموظفين */}
                        <div className="max-h-64 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl">
                            <table className="w-full text-xs text-right">
                                <thead className="bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-300 sticky top-0 select-none">
                                    <tr>
                                        <th className="p-2.5">الترتيب</th>
                                        <th className="p-2.5">اسم الموظف</th>
                                        <th 
                                            onClick={() => setStaffSortCriteria('invoices')}
                                            className={`p-2.5 cursor-pointer transition-colors ${staffSortCriteria === 'invoices' ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10' : 'hover:text-slate-900 dark:hover:text-white'}`}
                                            title="انقر للترتيب بحسب عدد الفواتير"
                                        >
                                            <div className="flex items-center gap-1">
                                                <span>عدد الفواتير</span>
                                                {staffSortCriteria === 'invoices' && <ArrowDown size={12} className="text-emerald-600 dark:text-emerald-400" />}
                                            </div>
                                        </th>
                                        <th 
                                            onClick={() => setStaffSortCriteria('services')}
                                            className={`p-2.5 cursor-pointer transition-colors ${staffSortCriteria === 'services' ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10' : 'hover:text-slate-900 dark:hover:text-white'}`}
                                            title="انقر للترتيب بحسب إجمالي الخدمات"
                                        >
                                            <div className="flex items-center gap-1">
                                                <span>الخدمات</span>
                                                {staffSortCriteria === 'services' && <ArrowDown size={12} className="text-emerald-600 dark:text-emerald-400" />}
                                            </div>
                                        </th>
                                        <th 
                                            onClick={() => setStaffSortCriteria('revenue')}
                                            className={`p-2.5 text-left cursor-pointer transition-colors ${staffSortCriteria === 'revenue' ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10' : 'hover:text-slate-900 dark:hover:text-white'}`}
                                            title="انقر للترتيب بحسب إجمالي المبيعات"
                                        >
                                            <div className="flex items-center justify-end gap-1">
                                                {staffSortCriteria === 'revenue' && <ArrowDown size={12} className="text-emerald-600 dark:text-emerald-400" />}
                                                <span>إجمالي المبيعات</span>
                                            </div>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {staffModalRows.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="p-4 text-center text-slate-400">لا توجد مبيعات للموظفين في هذه الفترة</td>
                                        </tr>
                                    ) : (
                                        staffModalRows.map((st, idx) => (
                                            <tr key={st.name} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                <td className="p-2.5">
                                                    <span className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs font-black ${
                                                        idx === 0 ? 'bg-rose-400 text-rose-950' :
                                                        idx === 1 ? 'bg-slate-300 text-slate-900' :
                                                        idx === 2 ? 'bg-rose-700 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                                                    }`}>
                                                        #{idx + 1}
                                                    </span>
                                                </td>
                                                <td className="p-2.5 font-bold text-slate-800 dark:text-slate-200">{st.name}</td>
                                                <td className={`p-2.5 font-mono ${staffSortCriteria === 'invoices' ? 'font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10' : 'text-slate-600 dark:text-slate-400'}`}>
                                                    {st.invoices} فاتورة
                                                </td>
                                                <td className={`p-2.5 font-mono ${staffSortCriteria === 'services' ? 'font-bold text-blue-600 dark:text-blue-400 bg-blue-500/10' : 'text-slate-600 dark:text-slate-400'}`}>
                                                    {st.services} خدمة
                                                </td>
                                                <td className={`p-2.5 font-bold font-mono text-left ${staffSortCriteria === 'revenue' ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10' : 'text-slate-700 dark:text-slate-300'}`}>
                                                    {st.revenue.toLocaleString('en-US')} ج.م
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* زر الطباعة والإغلاق */}
                        <div className="flex justify-between items-center pt-2">
                            <button
                                onClick={() => handlePrintCard('staff')}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-500 text-white text-xs font-bold shadow-sm transition-all cursor-pointer active:scale-95"
                            >
                                <Printer size={16} />
                                <span>طباعة كشف أداء الموظفين</span>
                            </button>
                            <button
                                onClick={() => setActiveModal(null)}
                                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 cursor-pointer"
                            >
                                إغلاق
                            </button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* 6. نافذة تفاصيل الفواتير */}
            {activeModal === 'invoices' && (
                <ModalShell 
                    title={`سجل فواتير ${getRangeLabel(range)}`} 
                    onClose={() => setActiveModal(null)}
                    maxWidth="max-w-2xl"
                >
                    <div className="space-y-4">
                        <div className="flex justify-between items-center p-3 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs">
                            <span>إجمالي الفواتير: <b>{totalInvoicesCount}</b></span>
                            <span>إجمالي القيمة: <b>{totalRevenue.toLocaleString('en-US')} ج.م</b></span>
                            <span>عدد الزوار: <b>{totalVisitorsCount} زائر</b></span>
                        </div>

                        <div className="max-h-64 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl">
                            <table className="w-full text-xs text-right">
                                <thead className="bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-300 sticky top-0">
                                    <tr>
                                        <th className="p-2.5">رقم الفاتورة</th>
                                        <th className="p-2.5">العميل</th>
                                        <th className="p-2.5">الموظف</th>
                                        <th className="p-2.5">طريقة الدفع</th>
                                        <th className="p-2.5 text-left">الإجمالي</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {periodFilteredInvoices.slice(0, 50).map(inv => (
                                        <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                            <td className="p-2.5 font-mono font-bold text-slate-700 dark:text-slate-300">#{inv.id}</td>
                                            <td className="p-2.5 font-bold text-slate-800 dark:text-slate-200">{inv.customerName || 'عميل نقدي'}</td>
                                            <td className="p-2.5 text-slate-500">{inv.staffName || '-'}</td>
                                            <td className="p-2.5 text-slate-500">
                                                {inv.paymentMethod === 'credit' ? (
                                                    <span className="text-rose-600 font-bold">آجل</span>
                                                ) : inv.paymentMethod}
                                            </td>
                                            <td className="p-2.5 font-bold font-mono text-primary-600 text-left">
                                                {inv.total.toLocaleString('en-US')} ج.م
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="flex justify-between items-center pt-2">
                            <button
                                onClick={() => handlePrintCard('invoices')}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-500 text-white text-xs font-bold shadow-sm transition-all cursor-pointer active:scale-95"
                            >
                                <Printer size={16} />
                                <span>طباعة كشف الفواتير</span>
                            </button>
                            <button
                                onClick={() => setActiveModal(null)}
                                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 cursor-pointer"
                            >
                                إغلاق
                            </button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* 7. نافذة إحصائيات عدد الزوار */}
            {(activeModal === 'visitors' || activeModal === 'avg') && (
                <ModalShell 
                    title={language === 'ar' ? 'إحصائيات وتحليل عدد الزوار' : 'Visitors Analytics'} 
                    onClose={() => setActiveModal(null)}
                    maxWidth="max-w-md"
                >
                    <div className="space-y-4">
                        <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 space-y-3 text-xs">
                            <div className="flex items-center justify-between">
                                <span className="font-bold text-blue-900 dark:text-blue-200">إجمالي عدد الزوار خلال الفترة:</span>
                                <span className="font-mono font-black text-sm text-blue-700 dark:text-blue-300">{totalVisitorsCount} زائر</span>
                            </div>
                            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                                <span>عدد الفواتير المنفذة:</span>
                                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{totalInvoicesCount} فاتورة</span>
                            </div>
                            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                                <span>إجمالي مبيعات الفترة:</span>
                                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{totalRevenue.toLocaleString('en-US')} ج.م</span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-blue-200/60 dark:border-blue-800/60">
                                {language === 'ar' ? 'يتم احتساب الزوار بناءً على العملاء الفريدين والوافدين للصالون خلال الفترة المحددة.' : 'Calculated based on unique visiting clients and customer walk-ins during the period.'}
                            </p>
                        </div>
                        <div className="flex justify-between items-center pt-2">
                            <button
                                onClick={() => handlePrintCard('visitors')}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-500 text-white text-xs font-bold shadow-sm transition-all cursor-pointer active:scale-95"
                            >
                                <Printer size={16} />
                                <span>{language === 'ar' ? 'طباعة التقرير' : 'Print Report'}</span>
                            </button>
                            <button
                                onClick={() => setActiveModal(null)}
                                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 cursor-pointer"
                            >
                                {language === 'ar' ? 'إغلاق' : 'Close'}
                            </button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* 8. نافذة المرتجعات */}
            {activeModal === 'returns' && (
                <ModalShell 
                    title="سجل المرتجعات المعتمدة" 
                    onClose={() => setActiveModal(null)}
                    maxWidth="max-w-xl"
                >
                    <div className="space-y-4">
                        <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 rounded-xl text-xs flex justify-between items-center">
                            <span>إجمالي المرتجعات: <b className="font-mono text-rose-700">{totalReturns.toLocaleString('en-US')} ج.م</b></span>
                            <span>العمليات: <b>{periodFilteredReturns.length}</b></span>
                        </div>
                        <div className="max-h-60 overflow-y-auto border rounded-xl divide-y text-xs">
                            {periodFilteredReturns.length === 0 ? (
                                <p className="p-4 text-center text-slate-400">لا توجد مرتجعات في هذه الفترة</p>
                            ) : (
                                periodFilteredReturns.map(r => (
                                    <div key={r.uid || r.id} className="p-3 flex justify-between items-center">
                                        <div>
                                            <p className="font-bold">فاتورة #{r.invoiceId} - {r.customerName || 'عميل نقدي'}</p>
                                            <p className="text-[10px] text-slate-400">{r.date} • {r.reason || 'طلب العميل'}</p>
                                        </div>
                                        <span className="font-bold font-mono text-rose-600">-{r.refundAmount} ج.م</span>
                                    </div>
                                ))
                            )}
                        </div>
                        <div className="flex justify-between items-center pt-2">
                            <button
                                onClick={() => handlePrintCard('returns')}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-500 text-white text-xs font-bold shadow-sm transition-all cursor-pointer active:scale-95"
                            >
                                <Printer size={16} />
                                <span>طباعة تقرير المرتجعات</span>
                            </button>
                            <button
                                onClick={() => setActiveModal(null)}
                                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 cursor-pointer"
                            >
                                إغلاق
                            </button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* نافذة تفاصيل المبلغ المتوقع بالدرج */}
            {activeModal === 'drawer' && (
                <ModalShell 
                    title="العملية الحسابية وتفاصيل المبلغ المتوقع في الدرج حالياً" 
                    onClose={() => setActiveModal(null)}
                    maxWidth="max-w-xl"
                >
                    <div className="space-y-4 text-right" dir="rtl">
                        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2 text-xs">
                            <p className="font-bold text-emerald-900 dark:text-emerald-200">المعادلة المحاسبية المعتمدة للدرج:</p>
                            <p className="font-mono text-emerald-700 dark:text-emerald-300 leading-relaxed text-[11px]">
                                المبلغ المتوقع = الرصيد الافتتاحي + مبيعات الكاش + سداد ديون العملاء كاش + إيداعات العهدة - المصروفات النقدية - مسحوبات الدرج - المرتجعات النقدية - سلف الموظفين
                            </p>
                        </div>

                        <div className="space-y-2 text-xs border border-slate-100 dark:border-slate-800 rounded-xl p-3 divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                            <div className="flex justify-between py-1.5 font-bold text-slate-800 dark:text-slate-100">
                                <span>[+] الرصيد الافتتاحي المعتمد للدرج:</span>
                                <span className="text-blue-600">{drawerOpeningBalance.toLocaleString('en-US')} ج.م</span>
                            </div>
                            <div className="flex justify-between py-1.5 text-emerald-600 dark:text-emerald-400 font-bold">
                                <span>[+] مبيعات نقدي المحصلة بالدرج اليوم:</span>
                                <span>+{todayCashSales.toLocaleString('en-US')} ج.م</span>
                            </div>
                            {todayCustomerDebtCash > 0 && (
                                <div className="flex justify-between py-1.5 text-emerald-600 dark:text-emerald-400">
                                    <span>[+] سداد ديون العملاء نقداً اليوم:</span>
                                    <span>+{todayCustomerDebtCash.toLocaleString('en-US')} ج.م</span>
                                </div>
                            )}
                            {todayDrawerDeposits > 0 && (
                                <div className="flex justify-between py-1.5 text-sky-600 dark:text-sky-400">
                                    <span>[+] إيداعات نقدية إضافية بالدرج اليوم:</span>
                                    <span>+{todayDrawerDeposits.toLocaleString('en-US')} ج.م</span>
                                </div>
                            )}
                            <div className="flex justify-between py-1.5 text-rose-600 dark:text-rose-400">
                                <span>[-] المصروفات النقدية المسحوبة من الدرج اليوم:</span>
                                <span>-{todayCashExpensesDeducted.toLocaleString('en-US')} ج.م</span>
                            </div>
                            {todayDrawerWithdrawals > 0 && (
                                <div className="flex justify-between py-1.5 text-rose-600 dark:text-rose-400">
                                    <span>[-] مسحوبات عهدة من الدرج اليوم:</span>
                                    <span>-{todayDrawerWithdrawals.toLocaleString('en-US')} ج.م</span>
                                </div>
                            )}
                            {todayCashReturnsDeducted > 0 && (
                                <div className="flex justify-between py-1.5 text-rose-500">
                                    <span>[-] مرتجعات نقدية مردودة اليوم:</span>
                                    <span>-{todayCashReturnsDeducted.toLocaleString('en-US')} ج.م</span>
                                </div>
                            )}
                            {todayStaffCashPayouts > 0 && (
                                <div className="flex justify-between py-1.5 text-rose-500">
                                    <span>[-] سلف وأجور مدفوعة نقداً من الدرج اليوم:</span>
                                    <span>-{todayStaffCashPayouts.toLocaleString('en-US')} ج.م</span>
                                </div>
                            )}
                            <div className="flex justify-between pt-3 font-bold text-base text-slate-900 dark:text-white border-t-2 border-slate-300 dark:border-slate-700">
                                <span>(=) المبلغ المتوقع في الدرج حالياً:</span>
                                <span className="text-emerald-500 text-lg font-mono font-bold">{expectedDrawerCash.toLocaleString('en-US')} ج.م</span>
                            </div>
                        </div>

                        <div className="flex justify-between items-center pt-2 border-t border-slate-100 dark:border-slate-800">
                            <button
                                type="button"
                                onClick={() => {
                                    setActiveModal(null);
                                    onNavigate('closing');
                                }}
                                className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-md cursor-pointer flex items-center gap-2"
                            >
                                <Wallet size={15} />
                                <span>الانتقال لتقفيل الوردية والجرد الفعلي ←</span>
                            </button>
                            <button 
                                onClick={() => setActiveModal(null)}
                                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 cursor-pointer"
                            >
                                إغلاق
                            </button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* نافذة تفاصيل الرصيد الافتتاحي */}
            {activeModal === 'opening' && (
                <ModalShell 
                    title="تفاصيل الرصيد الافتتاحي لدرج الكاشير" 
                    onClose={() => setActiveModal(null)}
                    maxWidth="max-w-md"
                >
                    <div className="space-y-4 text-right" dir="rtl">
                        <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 space-y-2 text-xs">
                            <p className="font-bold text-blue-900 dark:text-blue-200">الرصيد الافتتاحي المعتمد لبداية اليوم:</p>
                            <div className="text-3xl font-bold font-mono text-blue-600 dark:text-blue-400">
                                {drawerOpeningBalance.toLocaleString('en-US')} <span className="text-sm font-normal text-slate-500">ج.م</span>
                            </div>
                            <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed mt-2 pt-2 border-t border-blue-200/50 dark:border-blue-800/50">
                                {hasManualOverrideToday 
                                    ? 'تم تعيين هذا الرصيد يدوياً من إعدادات النظام كبداية لليوم.' 
                                    : (yesterdayRemainingInDrawer !== null 
                                        ? 'تم ترحيل هذا المبلغ تلقائياً من المتبقي بالدرج في تقفيل الأمس.' 
                                        : 'هو الرصيد الأساسي المسجل في إعدادات النظام.')}
                            </p>
                        </div>

                        <div className="flex justify-end pt-2">
                            <button 
                                onClick={() => setActiveModal(null)}
                                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 cursor-pointer"
                            >
                                إغلاق
                            </button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* نافذة تخصيص العرض المباشر للبطاقات */}
            {showCustomizeModal && (
                <ModalShell
                    title={language === 'ar' ? 'تخصيص شاشة العرض المباشر (المؤشرات)' : 'Customize Live Dashboard KPI Cards'}
                    onClose={() => setShowCustomizeModal(false)}
                    maxWidth="max-w-2xl"
                >
                    <div className="space-y-4 text-right" dir="rtl">
                        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 text-xs text-slate-600 dark:text-slate-300 leading-relaxed flex items-start gap-2.5">
                            <Info size={18} className="text-primary-500 shrink-0 mt-0.5" />
                            <div>
                                <p className="font-bold text-slate-800 dark:text-slate-100">
                                    {language === 'ar' 
                                        ? 'حدد المؤشرات والبطاقات التي ترغب في عرضها في الملخص التنفيذي المباشر:' 
                                        : 'Select which KPI cards you want to display in the executive live overview:'}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                    {language === 'ar'
                                        ? 'الافتراضي المعتمد هو: إجمالي الإيرادات، صافي الأرباح، المصروفات، العملاء والنشاط. يمكنك تفعيل أو إلغاء أي بطاقة حسب رغبتك.'
                                        : 'Default is: Revenue, Net Profit, Expenses, Customers. You can toggle any card according to your preference.'}
                                </p>
                            </div>
                        </div>

                        {/* قائمة البطاقات للاختيار */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[50vh] overflow-y-auto p-1 custom-scrollbar">
                            {KPI_CARDS_CATALOG.map((card) => {
                                const isSelected = tempSelectedKpiCards.includes(card.id);
                                const isDefault = DEFAULT_KPI_CARDS.includes(card.id);
                                const IconComp = card.icon;

                                return (
                                    <div
                                        key={card.id}
                                        onClick={() => {
                                            setTempSelectedKpiCards(prev => {
                                                if (prev.includes(card.id)) {
                                                    if (prev.length <= 1) {
                                                        addToast?.('يجب الإبقاء على مؤشر واحد على الأقل في العرض المباشر', 'warning');
                                                        return prev;
                                                    }
                                                    return prev.filter(id => id !== card.id);
                                                } else {
                                                    return [...prev, card.id];
                                                }
                                            });
                                        }}
                                        className={`p-3 rounded-xl border-2 transition-all cursor-pointer flex items-center justify-between gap-3 ${
                                            isSelected 
                                                ? 'border-primary-500 bg-primary-500/10 shadow-xs' 
                                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 opacity-70 hover:opacity-100'
                                        }`}
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                                isSelected ? 'bg-primary-500 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-500'
                                            }`}>
                                                <IconComp size={18} />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                                        {language === 'ar' ? card.titleAr : card.titleEn}
                                                    </span>
                                                    {isDefault && (
                                                        <span className="px-1.5 py-0.5 text-[9px] font-black rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                                                            افتراضي
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                                    {card.descAr}
                                                </p>
                                            </div>
                                        </div>
                                        <div className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                            isSelected ? 'bg-primary-500 border-primary-500 text-white' : 'border-slate-300 dark:border-slate-600 bg-transparent'
                                        }`}>
                                            {isSelected && <Check size={14} className="stroke-[3]" />}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* شريط الإجراءات */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-700">
                            <button
                                type="button"
                                onClick={() => {
                                    setTempSelectedKpiCards(DEFAULT_KPI_CARDS);
                                    addToast?.('تمت استعادة البطاقات الافتراضية (إيرادات، أرباح، مصروفات، عملاء)', 'info');
                                }}
                                className="px-3 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-primary-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer flex items-center gap-1.5 border border-slate-200 dark:border-slate-700"
                            >
                                <RefreshCw size={14} />
                                <span>استعادة الافتراضي (4 بطاقات)</span>
                            </button>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowCustomizeModal(false)}
                                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition-colors"
                                >
                                    إلغاء
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setActiveKpiCards(tempSelectedKpiCards);
                                        try {
                                            localStorage.setItem(KPI_CARDS_STORAGE_KEY, JSON.stringify(tempSelectedKpiCards));
                                        } catch {}
                                        setShowCustomizeModal(false);
                                        addToast?.('تم حفظ وتحديث بطاقات العرض المباشر بنجاح', 'success');
                                    }}
                                    className="px-5 py-2 rounded-xl bg-primary-600 hover:bg-primary-500 text-white text-xs font-bold shadow-md shadow-primary-500/20 cursor-pointer transition-all flex items-center gap-1.5"
                                >
                                    <Check size={14} />
                                    <span>حفظ وتطبيق التخصيص ({tempSelectedKpiCards.length})</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </ModalShell>
            )}
        </div>
    );
};
