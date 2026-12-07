/* صفحة إدارة ومتابعة المصروفات اليومية وحركة النقدية — فلير وان Flare One */
import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { LayoutDashboard, FileText, Users, Calendar, Package, Settings, LogOut, Plus, Trash2, Printer, Globe, DollarSign, TrendingUp, AlertCircle, Clock, Sun, Moon, Flask, Sparkles, Search, HelpCircle, Keyboard, Award, PauseCircle, X, CreditCard, Scissors, Eye, EyeOff, Keypad, User, ArrowLeft, ChevronRight, Wallet, Banknote, PieChart, Activity, Fingerprint, WifiOff, Wifi, Check, Info, ArrowUp, ArrowDown, Filter, Tag, MapPin, BarChart2, RefreshCw, Smartphone } from '../components/Icons';
import { Invoice, Item, Reservation, Expense, Note, User as UserType, ClosingReport, Category, Location, Supplier } from '../types';
import { Card, Button, Input, ModalShell, ToastContainer, SimpleBarChart, useSound, useLiveTick, EmptyState, ConfirmModal } from '../components/ui';
import { FilterModal } from '../components/FilterModal';
import { isCashExpense, round2 } from '../lib/payments';
import { calcBranchDrawerState, belongsToBranch, countableInvoice, calcPeriod } from '../lib/analytics';
import { localIsoToday, toIsoDate } from '../lib/dates';
import { exportToCSV } from '../lib/exportUtils';
import { printTableReport } from '../lib/printBridge';
import { CreateInvoice } from './CreateInvoicePage';
import { AuditLogs } from './AuditLogsPage';
import { AdminUsers } from './AdminUsersPage';
import { testConnection, onSyncStatus, flushQueue, getSyncStatus, pushBackup, fetchBackup, type SyncStatus } from '../lib/serverSync';

const QUICK_EXPENSE_PRESETS = [
    { title: 'بوفيه ومشروبات', category: 'بوفيه' },
    { title: 'مستلزمات ونظافة', category: 'نظافة' },
    { title: 'صيانة دورية', category: 'صيانة' },
    { title: 'فواتير وكهرباء', category: 'فواتير' },
    { title: 'نثريات ومواصلات', category: 'نثريات' },
    { title: 'سحب نقدي للمالك', category: 'مسحوبات' },
];

const QUICK_AMOUNTS = [20, 50, 100, 200, 500];

export const ExpensesPage = () => {
    const { state, addExpense, deleteExpense, t, addToast, currentUser, language } = useApp();
    const [showAddModal, setShowAddModal] = useState(false);
    // تمت إزالة التحديث الدوري غير المستخدم لتسريع الأداء
    const [searchFilter, setSearchFilter] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('');
    const [newExpense, setNewExpense] = useState({
        title: '',
        amount: 0,
        category: '',
        date: new Date().toISOString().split('T')[0],
        description: '',
        method: 'cash'
    } as any);

    const [showExtraFields, setShowExtraFields] = useState(false);

    const handleAdd = () => {
        if (!newExpense.title?.trim() || !Number(newExpense.amount)) {
            addToast(t('fill_required_fields'), 'error');
            return;
        }
        
        const expense: Expense = {
            id: Date.now().toString(),
            locationId: state.settings.currentLocationId || '',
            title: newExpense.title.trim(),
            amount: Number(newExpense.amount),
            category: newExpense.category?.trim() || (language === 'ar' ? 'عام' : 'General'),
            date: newExpense.date || new Date().toISOString().split('T')[0],
            description: newExpense.description,
            // طريقة السداد: النقدية فقط تُخصم من درج النقدية عند الإغلاق
            method: (newExpense.method || 'cash') as Expense['method'],
            recordedBy: currentUser?.name || t('unknown_staff')
        };

        addExpense(expense);
        addToast(t('expense_added'), 'success');
        setShowAddModal(false);
        setShowExtraFields(false);
        setNewExpense({
            title: '',
            amount: 0,
            category: '',
            date: new Date().toISOString().split('T')[0],
            description: '',
            method: 'cash'
        });
    };

    const [expenseToDeleteTarget, setExpenseToDeleteTarget] = useState<Expense | null>(null);
    const [visibleCount, setVisibleCount] = useState(60);

    const handleConfirmDelete = () => {
        if (!expenseToDeleteTarget) return;
        const exp = expenseToDeleteTarget;
        deleteExpense(exp.id);
        addToast(
            language === 'ar'
                ? `تم حذف مصروف «${exp.title}» (${exp.amount.toLocaleString('en-US')} ج.م) وتم إشعار المدير فوراً`
                : `Expense "${exp.title}" deleted and manager notified`,
            'info',
            {
                label: t('undo_action'),
                onClick: () => {
                    addExpense(exp);
                    addToast(t('expense_restored'), 'success');
                }
            }
        );
        setExpenseToDeleteTarget(null);
    };

    const activeLocationId = String(state.settings.currentLocationId || state.locations[0]?.id || '1');
    const branchExpenses = useMemo(() => {
        return state.expenses.filter(e => !e.locationId || String(e.locationId) === activeLocationId);
    }, [state.expenses, activeLocationId]);

    const todayStr = localIsoToday();

    // فلتر المدة: يوم | أسبوع | شهر | سنة | المدة كاملة | مدة مخصصة
    type ExpensesRange = 'day' | 'week' | 'month' | 'year' | 'all' | 'custom';
    const [range, setRange] = useState<ExpensesRange>('day');
    const [customFrom, setCustomFrom] = useState(todayStr);
    const [customTo, setCustomTo] = useState(todayStr);

    const rangeLabels: { key: ExpensesRange; label: string }[] = [
        { key: 'day', label: language === 'ar' ? 'يوم' : 'Day' },
        { key: 'week', label: language === 'ar' ? 'أسبوع' : 'Week' },
        { key: 'month', label: language === 'ar' ? 'شهر' : 'Month' },
        { key: 'year', label: language === 'ar' ? 'سنة' : 'Year' },
        { key: 'all', label: language === 'ar' ? 'المدة كاملة' : 'All Time' },
        { key: 'custom', label: language === 'ar' ? 'مدة مخصصة' : 'Custom' },
    ];

    const currentPeriod = useMemo(() => {
        const preset = range === 'day' ? 'today' : range === 'all' ? 'all' : range;
        return calcPeriod(preset as any, customFrom, customTo);
    }, [range, customFrom, customTo]);

    const selectedPeriodLabel = useMemo(() => {
        if (range === 'day') return language === 'ar' ? `اليوم (${todayStr})` : `Today (${todayStr})`;
        if (range === 'week') return language === 'ar' ? 'آخر أسبوع' : 'This Week';
        if (range === 'month') return language === 'ar' ? 'هذا الشهر' : 'This Month';
        if (range === 'year') return language === 'ar' ? 'هذا العام' : 'This Year';
        if (range === 'all') return language === 'ar' ? 'المدة كاملة' : 'All Time';
        if (customFrom && customTo) return `${customFrom} → ${customTo}`;
        if (customFrom) return language === 'ar' ? `من ${customFrom}` : `From ${customFrom}`;
        if (customTo) return language === 'ar' ? `حتى ${customTo}` : `Until ${customTo}`;
        return language === 'ar' ? 'مدة مخصصة' : 'Custom Range';
    }, [range, language, todayStr, customFrom, customTo]);

    const isDateInPeriod = useCallback((dateStr: string) => {
        if (!dateStr) return true;
        const cleanDate = toIsoDate(dateStr);
        if (range === 'day') return cleanDate === todayStr;
        if (range === 'all') return true;
        if (range === 'custom') {
            if (customFrom && cleanDate < customFrom) return false;
            if (customTo && cleanDate > customTo) return false;
            return true;
        }
        const t = new Date(cleanDate + 'T12:00:00').getTime();
        return t >= currentPeriod.from && t <= currentPeriod.to;
    }, [range, todayStr, customFrom, customTo, currentPeriod]);

    // مصروفات الفترة
    const periodExpenses = useMemo(() => {
        return branchExpenses.filter(e => isDateInPeriod(e.date));
    }, [branchExpenses, isDateInPeriod]);

    const totalPeriodExpenses = useMemo(() => {
        return periodExpenses.reduce((acc, curr) => acc + curr.amount, 0);
    }, [periodExpenses]);

    // المصروفات النقدية فقط للفرع بالفترة (تلك التي تُخصم من درج نقدية الفرع)
    const periodCashExpenses = useMemo(() => {
        return periodExpenses
            .filter(e => isCashExpense(e))
            .reduce((acc, curr) => acc + curr.amount, 0);
    }, [periodExpenses]);

    // فواتير الفرع بالفترة
    const activeBranchName = state.locations.find(l => String(l.id) === activeLocationId)?.name;
    const branchInvoices = useMemo(() => {
        return state.invoices.filter(inv => countableInvoice(inv) && belongsToBranch(inv, activeLocationId, activeBranchName));
    }, [state.invoices, activeLocationId, activeBranchName]);

    const periodInvoices = useMemo(() => {
        return branchInvoices.filter(inv => isDateInPeriod(inv.date));
    }, [branchInvoices, isDateInPeriod]);

    // مدفوعات ديون العملاء بالفترة
    const periodCustomerPayments = useMemo(() => {
        return (state.customerPayments || []).filter(cp => belongsToBranch(cp, activeLocationId, activeBranchName) && isDateInPeriod(cp.date));
    }, [state.customerPayments, activeLocationId, activeBranchName, isDateInPeriod]);

    // رصيد بنكي / انستا
    const bankInstaBreakdown = useMemo(() => {
        let card = 0;
        let instapay = 0;
        periodInvoices.forEach(inv => {
            if (inv.paymentParts && inv.paymentParts.length > 0) {
                inv.paymentParts.forEach(p => {
                    if (p.method === 'card') card += (p.amount || 0);
                    else if (p.method === 'instapay') instapay += (p.amount || 0);
                });
            } else {
                if (inv.paymentMethod === 'card' || inv.paymentMethod === 'visa') card += (inv.total || 0);
                else if (inv.paymentMethod === 'instapay') instapay += (inv.total || 0);
            }
        });

        periodCustomerPayments.forEach(cp => {
            if (cp.paymentMethod === 'card') card += (cp.amount || 0);
            else if (cp.paymentMethod === 'instapay') instapay += (cp.amount || 0);
        });

        return {
            card: round2(card),
            instapay: round2(instapay),
            total: round2(card + instapay)
        };
    }, [periodInvoices, periodCustomerPayments]);

    // المحافظ الإلكترونية بالفترة
    const walletBreakdown = useMemo(() => {
        let wallet = 0;
        periodInvoices.forEach(inv => {
            if (inv.paymentParts && inv.paymentParts.length > 0) {
                inv.paymentParts.forEach(p => {
                    if (p.method === 'wallet') wallet += (p.amount || 0);
                });
            } else if (inv.paymentMethod === 'wallet') {
                wallet += (inv.total || 0);
            }
        });

        periodCustomerPayments.forEach(cp => {
            if (cp.paymentMethod === 'wallet') wallet += (cp.amount || 0);
        });

        return {
            total: round2(wallet)
        };
    }, [periodInvoices, periodCustomerPayments]);

    // المدينون (الديون والآجل)
    const debtors = useMemo(() => {
        return state.customers.filter(c => (c.balance || 0) > 0);
    }, [state.customers]);

    const totalCurrentDebts = useMemo(() => {
        return round2(debtors.reduce((s, c) => s + (c.balance || 0), 0));
    }, [debtors]);

    const periodCreditSales = useMemo(() => {
        return round2(periodInvoices.reduce((s, inv) => {
            if (inv.paymentParts && inv.paymentParts.length > 0) {
                return s + inv.paymentParts.filter(p => p.method === 'credit').reduce((ps, p) => ps + p.amount, 0);
            }
            return s + (inv.paymentMethod === 'credit' ? (inv.total || 0) : 0);
        }, 0));
    }, [periodInvoices]);

    const periodDebtCollected = useMemo(() => {
        return round2(periodCustomerPayments.reduce((s, cp) => s + (cp.amount || 0), 0));
    }, [periodCustomerPayments]);

    // =========================================================================
    // حسابات حركة الدرج اليومية والمبلغ المتوقع والرصيد الافتتاحي بدقة 100% (محرك الدرج الموحد)
    // =========================================================================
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
            locationId: activeLocationId,
            branchName: activeBranchName,
        });
    }, [state.closingReports, state.settings, state.drawerMovements, state.invoices, state.customerPayments, state.expenses, state.returns, state.staffPayments, todayStr, activeLocationId, activeBranchName]);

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

    const [methodFilter, setMethodFilter] = useState<'all' | 'cash' | 'card' | 'wallet'>('all');

    // إحصائيات التصنيفات بالعدادات الحية للفترة المحددة
    const categoryStats = useMemo(() => {
        const counts: Record<string, number> = {};
        for (const exp of periodExpenses) {
            const cat = exp.category || (language === 'ar' ? 'عام' : 'General');
            counts[cat] = (counts[cat] || 0) + 1;
        }
        return counts;
    }, [periodExpenses, language]);

    const displayedExpenses = useMemo(() => {
        return periodExpenses.filter(e => {
            if (categoryFilter && e.category !== categoryFilter) return false;
            if (methodFilter !== 'all' && (e.method || 'cash') !== methodFilter) return false;
            if (searchFilter) {
                const q = searchFilter.toLowerCase();
                const matches =
                    e.title.toLowerCase().includes(q) ||
                    (e.category && e.category.toLowerCase().includes(q)) ||
                    (e.description && e.description.toLowerCase().includes(q)) ||
                    (e.recordedBy && e.recordedBy.toLowerCase().includes(q));
                if (!matches) return false;
            }
            return true;
        });
    }, [periodExpenses, categoryFilter, methodFilter, searchFilter]);

    return (
        <div className="space-y-5 animate-fade-in pb-24">
            {/* الهيدر الموحد */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-primary-600/10 dark:bg-primary-500/15 border border-primary-500/20 text-primary-600 dark:text-primary-400 flex items-center justify-center shrink-0">
                        <TrendingUp size={22} />
                    </div>
                    <div>
                        <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                            {t('expenses')}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
                            {language === 'ar'
                                ? 'متابعة المصروفات اليومية وحركة النقدية بالدرج'
                                : 'Track daily expenses and drawer cash flow'}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                    <button
                        type="button"
                        onClick={() => {
                            const totalDisplayed = round2(displayedExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0));
                            printTableReport({
                                title: language === 'ar' ? 'تقرير المصروفات' : 'Expenses Report',
                                subtitle: selectedPeriodLabel,
                                shopName: state.settings.shopName || 'Flare One',
                                rtl: language === 'ar',
                                headers: language === 'ar'
                                    ? ['م', 'المصروف', 'التصنيف', 'التاريخ', 'طريقة الدفع', 'بواسطة', 'المبلغ (ج.م)']
                                    : ['#', 'Expense', 'Category', 'Date', 'Method', 'Recorded By', 'Amount'],
                                rows: displayedExpenses.map((e, idx) => [
                                    idx + 1,
                                    e.title,
                                    e.category || '—',
                                    e.date,
                                    t(e.method || 'cash'),
                                    e.recordedBy || '—',
                                    Number(e.amount || 0).toLocaleString('en-US'),
                                ]),
                                summary: [
                                    { label: language === 'ar' ? 'عدد المصروفات' : 'Count', value: String(displayedExpenses.length) },
                                    { label: language === 'ar' ? 'إجمالي المصروفات' : 'Total', value: `${totalDisplayed.toLocaleString('en-US')} ${t('egp')}` },
                                    { label: language === 'ar' ? 'مصروفات نقدية (الدرج)' : 'Cash Expenses', value: `${periodCashExpenses.toLocaleString('en-US')} ${t('egp')}` },
                                ],
                            });
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors cursor-pointer border border-slate-200 dark:border-slate-700"
                        title={language === 'ar' ? 'طباعة تقرير المصروفات' : 'Print Expenses'}
                    >
                        <Printer size={15} className="text-primary-600 dark:text-primary-400" />
                        <span>{language === 'ar' ? 'طباعة' : 'Print'}</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            const headers = ['المصروف', 'التصنيف', 'التاريخ', 'طريقة الدفع', 'المسجل بواسطة', 'المبلغ (ج.م)'];
                            const rows = displayedExpenses.map(e => [
                                e.title,
                                e.category || '-',
                                e.date,
                                t(e.method || 'cash'),
                                e.recordedBy || '-',
                                e.amount
                            ]);
                            exportToCSV(`مصروفات_${range}_${new Date().toISOString().slice(0, 10)}`, headers, rows);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors cursor-pointer border border-slate-200 dark:border-slate-700"
                        title="تصدير إكسل Excel"
                    >
                        <FileText size={15} className="text-emerald-600 dark:text-emerald-400" />
                        <span>Excel</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setShowAddModal(true)}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-bold shadow-sm transition-colors cursor-pointer"
                    >
                        <Plus size={18} />
                        <span>{t('add_expense')}</span>
                    </button>
                </div>
            </div>

            {/* شريط الفترة الزمنية */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/70 rounded-2xl p-2.5">
                <div className="flex items-center gap-2 px-1.5">
                    <Filter size={15} className="text-slate-400 shrink-0" />
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                        {language === 'ar' ? 'الفترة الزمنية' : 'Time Period'}
                    </span>
                </div>

                <div className="inline-flex bg-slate-100 dark:bg-slate-900/70 p-1 rounded-xl border border-slate-200 dark:border-slate-700/70 gap-1 flex-wrap w-full md:w-auto">
                    {rangeLabels.map(item => (
                        <button
                            key={item.key}
                            type="button"
                            onClick={() => setRange(item.key)}
                            className={`flex-1 md:flex-none px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer text-center ${
                                range === item.key
                                    ? 'bg-primary-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                            }`}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* حقول المدة المخصصة */}
            {range === 'custom' && (
                <div className="flex items-center gap-3 p-3.5 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/70 rounded-2xl flex-wrap animate-fade-in">
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300">من تاريخ:</span>
                        <input
                            type="date"
                            value={customFrom}
                            onChange={e => setCustomFrom(e.target.value)}
                            className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 text-slate-800 dark:text-slate-200 outline-none focus:border-primary-500 font-mono"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300">إلى تاريخ:</span>
                        <input
                            type="date"
                            value={customTo}
                            onChange={e => setCustomTo(e.target.value)}
                            className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 text-slate-800 dark:text-slate-200 outline-none focus:border-primary-500 font-mono"
                        />
                    </div>
                </div>
            )}

            {/* 4 بطاقات ملخص منظمة */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* 1. إجمالي المصروفات */}
                <button
                    type="button"
                    onClick={() => { setCategoryFilter(''); setMethodFilter('all'); }}
                    className={`text-right p-4 rounded-2xl border transition-colors cursor-pointer bg-white dark:bg-slate-800/80 ${
                        !categoryFilter && methodFilter === 'all'
                            ? 'border-primary-500/60 ring-1 ring-primary-500/20'
                            : 'border-slate-200 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {t('total_expenses')}
                        </span>
                        <span className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                            <DollarSign size={16} />
                        </span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-1.5">
                        <span className="text-2xl font-extrabold font-mono tabular-nums text-rose-600 dark:text-rose-400">
                            {totalPeriodExpenses.toLocaleString('en-US')}
                        </span>
                        <span className="text-xs font-semibold text-slate-400">{t('egp')}</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{periodExpenses.length} {language === 'ar' ? 'مصروف' : 'expenses'}</span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300 font-semibold font-mono truncate max-w-[140px]" title={selectedPeriodLabel}>
                            {selectedPeriodLabel}
                        </span>
                    </div>
                </button>

                {/* 2. مصروفات نقدية من الدرج */}
                <button
                    type="button"
                    onClick={() => setMethodFilter(prev => prev === 'cash' ? 'all' : 'cash')}
                    className={`text-right p-4 rounded-2xl border transition-colors cursor-pointer bg-white dark:bg-slate-800/80 ${
                        methodFilter === 'cash'
                            ? 'border-primary-500/60 ring-1 ring-primary-500/20'
                            : 'border-slate-200 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {language === 'ar' ? 'مصروفات نقدية (من الدرج)' : 'Cash Expenses (Drawer)'}
                        </span>
                        <span className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                            <Wallet size={16} />
                        </span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-1.5">
                        <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                            {periodCashExpenses.toLocaleString('en-US')}
                        </span>
                        <span className="text-xs font-semibold text-slate-400">{t('egp')}</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{language === 'ar' ? 'تُخصم من الدرج' : 'From drawer'}</span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300 font-semibold font-mono truncate max-w-[140px]" title={selectedPeriodLabel}>
                            {selectedPeriodLabel}
                        </span>
                    </div>
                </button>

                {/* 3. رصيد إلكتروني وبنكي */}
                <button
                    type="button"
                    onClick={() => setMethodFilter(prev => prev === 'card' ? 'all' : 'card')}
                    className={`text-right p-4 rounded-2xl border transition-colors cursor-pointer bg-white dark:bg-slate-800/80 ${
                        methodFilter === 'card'
                            ? 'border-primary-500/60 ring-1 ring-primary-500/20'
                            : 'border-slate-200 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {language === 'ar' ? 'بنك وإنستا ومحافظ' : 'Bank, InstaPay & Wallets'}
                        </span>
                        <span className="w-8 h-8 rounded-lg bg-primary-500/10 text-primary-600 dark:text-primary-400 flex items-center justify-center">
                            <CreditCard size={16} />
                        </span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-1.5">
                        <span className="text-2xl font-extrabold font-mono tabular-nums text-primary-600 dark:text-primary-400">
                            {round2(bankInstaBreakdown.total + walletBreakdown.total).toLocaleString('en-US')}
                        </span>
                        <span className="text-xs font-semibold text-slate-400">{t('egp')}</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>إنستا: {bankInstaBreakdown.instapay} | بطاقة: {bankInstaBreakdown.card}</span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300 font-semibold font-mono truncate max-w-[120px]" title={selectedPeriodLabel}>
                            {selectedPeriodLabel}
                        </span>
                    </div>
                </button>

                {/* 4. رصيد النقدية المتوقع بالدرج */}
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700/70 bg-white dark:bg-slate-800/80">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {language === 'ar' ? 'المبلغ المتوقع في الدرج' : 'Expected Drawer Cash'}
                        </span>
                        <span className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                            <Banknote size={16} />
                        </span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-1.5">
                        <span className="text-2xl font-extrabold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                            {expectedDrawerCash.toLocaleString('en-US')}
                        </span>
                        <span className="text-xs font-semibold text-slate-400">{t('egp')}</span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        الافتتاحي: {drawerOpeningBalance.toLocaleString('en-US')} {t('egp')}
                    </div>
                </div>
            </div>

            {/* شريط فلاتر التصنيفات (يظهر فقط عند وجود مصروفات مصنفة) */}
            {Object.keys(categoryStats).length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none text-xs font-bold">
                    <button
                        type="button"
                        onClick={() => setCategoryFilter('')}
                        className={`px-3.5 py-1.5 rounded-xl border flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap text-xs font-bold ${
                            !categoryFilter
                                ? 'bg-primary-600 text-white border-primary-600'
                                : 'bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-primary-500/40'
                        }`}
                    >
                        <span>{language === 'ar' ? 'كل التصنيفات' : 'All Categories'}</span>
                        <span className={`px-2 py-0.5 rounded-full font-mono text-[10px] ${
                            !categoryFilter
                                ? 'bg-white/20 text-white'
                                : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                        }`}>
                            {periodExpenses.length}
                        </span>
                    </button>
                    {Object.entries(categoryStats).map(([catName, count]) => {
                        const isActive = categoryFilter === catName;
                        return (
                            <button
                                key={catName}
                                type="button"
                                onClick={() => setCategoryFilter(isActive ? '' : catName)}
                                className={`px-3.5 py-1.5 rounded-xl border flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap text-xs font-bold ${
                                    isActive
                                        ? 'bg-primary-600 text-white border-primary-600'
                                        : 'bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-primary-500/40'
                                }`}
                            >
                                <Tag size={12} className={isActive ? 'text-white' : 'text-slate-400'} />
                                <span>{catName}</span>
                                <span className={`px-2 py-0.5 rounded-full font-mono text-[10px] ${
                                    isActive
                                        ? 'bg-white/20 text-white'
                                        : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                }`}>
                                    {count}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}

            {/* جدول سجل المصروفات */}
            <Card className="overflow-hidden">
                {/* شريط البحث والفلترة */}
                <div className="p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700/70">
                    <div className="relative flex-1 max-w-md">
                        <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
                        <input
                            type="text"
                            placeholder={language === 'ar' ? 'بحث في المصروفات، الوصف، الموظف...' : 'Search expenses, description, staff...'}
                            value={searchFilter}
                            onChange={(e) => setSearchFilter(e.target.value)}
                            className="w-full pr-10 pl-8 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 transition"
                        />
                        {searchFilter && (
                            <button
                                type="button"
                                onClick={() => setSearchFilter('')}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2.5">
                        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900/70 rounded-xl border border-slate-200 dark:border-slate-700/70 text-xs font-bold">
                            {[
                                { key: 'all', label: language === 'ar' ? 'كل الطرق' : 'All' },
                                { key: 'cash', label: language === 'ar' ? 'درج (كاش)' : 'Cash' },
                                { key: 'card', label: language === 'ar' ? 'انستا / تحويل بنكي' : 'InstaPay / Bank' },
                                { key: 'wallet', label: language === 'ar' ? 'محافظ' : 'Wallet' },
                            ].map((m) => (
                                <button
                                    key={m.key}
                                    type="button"
                                    onClick={() => setMethodFilter(m.key as any)}
                                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                                        methodFilter === m.key
                                            ? 'bg-primary-600 text-white shadow-xs'
                                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                                    }`}
                                >
                                    {m.label}
                                </button>
                            ))}
                        </div>

                        <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400 px-3 py-1.5 bg-slate-100 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-700/70">
                            {displayedExpenses.length} {language === 'ar' ? 'مصروف' : 'items'}
                            {categoryFilter ? ` · ${categoryFilter}` : ''}
                        </span>
                    </div>
                </div>

                {/* Table View (Desktop & Tablet) */}
                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-xs text-right">
                        <thead className="bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700/70 text-slate-500 dark:text-slate-400 uppercase font-bold text-[11px]">
                            <tr>
                                <th className="px-5 py-3.5">{t('expense_title')}</th>
                                <th className="px-4 py-3.5 text-center">{t('expense_category')}</th>
                                <th className="px-4 py-3.5 text-center">{t('date')}</th>
                                <th className="px-4 py-3.5 text-center">{t('paid_by')}</th>
                                <th className="px-4 py-3.5 text-center">{t('recorded_by')}</th>
                                <th className="px-5 py-3.5 text-center">{t('expense_amount')}</th>
                                <th className="px-4 py-3.5 text-center">{t('actions')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                            {displayedExpenses.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="py-10">
                                        <EmptyState
                                            icon={TrendingUp}
                                            title={language === 'ar' ? 'لا توجد مصروفات مطابقة' : 'No matching expenses'}
                                            description={language === 'ar'
                                                ? `لم يتم العثور على أي مصروفات للفترة المحددة (${rangeLabels.find(r => r.key === range)?.label}).`
                                                : 'No expenses match the selected filters.'}
                                            action={
                                                <button
                                                    type="button"
                                                    onClick={() => setShowAddModal(true)}
                                                    className="inline-flex items-center gap-1.5 text-xs py-2.5 px-5 font-bold bg-primary-600 hover:bg-primary-700 text-white rounded-xl transition-colors cursor-pointer"
                                                >
                                                    <Plus size={15} /> {language === 'ar' ? 'تسجيل مصروف جديد' : 'Add Expense'}
                                                </button>
                                            }
                                        />
                                    </td>
                                </tr>
                            ) : (
                                displayedExpenses.slice().reverse().slice(0, visibleCount).map((expense) => {
                                    const isCash = (expense.method || 'cash') === 'cash';
                                    const isCard = (expense.method || 'cash') === 'card';
                                    return (
                                        <tr key={expense.id} className="hover:bg-slate-800/40 transition-colors">
                                            <td className="px-5 py-3.5">
                                                <div className="font-bold text-slate-100 text-sm">{expense.title}</div>
                                                {expense.description && (
                                                    <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">{expense.description}</div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3.5 text-center">
                                                <span className="inline-block px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800/80 text-slate-300 border border-slate-700/60">
                                                    {expense.category || (language === 'ar' ? 'عام' : 'General')}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3.5 text-center font-mono text-slate-300 text-[11px]">
                                                {expense.date}
                                            </td>
                                            <td className="px-4 py-3.5 text-center">
                                                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-black ${
                                                    isCash
                                                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                                        : isCard
                                                        ? 'bg-primary-500/10 text-primary-400 border border-primary-500/20'
                                                        : 'bg-primary-500/10 text-primary-400 border border-primary-500/20'
                                                }`}>
                                                    {isCash && <Wallet size={12} />}
                                                    {isCard && <CreditCard size={12} />}
                                                    {t(expense.method || 'cash')}
                                                    {isCash && <span className="text-[9px] text-emerald-500/70">({t('from_drawer')})</span>}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3.5 text-center text-slate-300 font-semibold">
                                                <span className="inline-flex items-center gap-1 text-[11px] bg-slate-950/40 px-2 py-0.5 rounded-md border border-slate-800">
                                                    <User size={11} className="text-slate-500" />
                                                    {expense.recordedBy}
                                                </span>
                                            </td>
                                            <td className="px-5 py-3.5 text-center font-mono font-black text-rose-400 text-sm">
                                                {expense.amount.toLocaleString('en-US')} <span className="text-[10px] text-rose-500/80 font-normal">{t('egp')}</span>
                                            </td>
                                            <td className="px-4 py-3.5 text-center">
                                                <button
                                                    onClick={() => setExpenseToDeleteTarget(expense)}
                                                    className="text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 p-2 rounded-xl transition-all cursor-pointer"
                                                    title={language === 'ar' ? 'حذف المصروف' : 'Delete Expense'}
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                    {displayedExpenses.length > visibleCount && (
                        <div className="p-3 text-center border-t border-slate-800/60">
                            <button
                                type="button"
                                onClick={() => setVisibleCount(c => c + 60)}
                                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-colors cursor-pointer"
                            >
                                {language === 'ar'
                                    ? `عرض المزيد (${displayedExpenses.length - visibleCount} مصروف متبقٍ)`
                                    : `Load more (${displayedExpenses.length - visibleCount} remaining)`}
                            </button>
                        </div>
                    )}
                </div>

                {/* Mobile Cards View */}
                <div className="block md:hidden divide-y divide-slate-800/60 p-3 space-y-2.5">
                    {displayedExpenses.length === 0 ? (
                        <div className="py-8 text-center text-slate-400 text-xs">
                            {language === 'ar' ? 'لا توجد مصروفات مسجلة' : 'No expenses recorded'}
                        </div>
                    ) : (
                        displayedExpenses.slice().reverse().slice(0, visibleCount).map((expense) => {
                            const isCash = (expense.method || 'cash') === 'cash';
                            return (
                                <div key={expense.id} className="p-3 bg-slate-950/60 rounded-2xl border border-slate-800/80 space-y-2">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <h4 className="font-bold text-white text-sm">{expense.title}</h4>
                                            <div className="flex items-center gap-2 mt-1">
                                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                                                    {expense.category}
                                                </span>
                                                <span className="text-[10px] font-mono text-slate-400">
                                                    {expense.date}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <div className="font-mono font-black text-rose-400 text-base">
                                                {expense.amount.toLocaleString('en-US')} {t('egp')}
                                            </div>
                                        </div>
                                    </div>
                                    {expense.description && (
                                        <p className="text-xs text-slate-400">{expense.description}</p>
                                    )}
                                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/60 text-xs">
                                        <div className="flex items-center gap-1.5 text-slate-400 text-[11px]">
                                            <span className={`px-2 py-0.5 rounded font-bold ${
                                                isCash ? 'bg-emerald-500/10 text-emerald-400' : 'bg-primary-500/10 text-primary-400'
                                            }`}>
                                                {t(expense.method || 'cash')}
                                            </span>
                                            <span>· {expense.recordedBy}</span>
                                        </div>
                                        <button
                                            onClick={() => setExpenseToDeleteTarget(expense)}
                                            className="text-rose-400 p-1.5 rounded-lg hover:bg-rose-500/10"
                                        >
                                            <Trash2 size={15} />
                                        </button>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </Card>

            {/* Add Expense Modal */}
            {showAddModal && (
                <ModalShell
                    title={t('add_expense')}
                    onClose={() => { setShowAddModal(false); setShowExtraFields(false); }}
                    maxWidth="max-w-md"
                >
                    <div className="space-y-4">
                        {/* اختيارات سريعة منظمة في شبكة 3×2 */}
                        <div>
                            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2">
                                {language === 'ar' ? 'اختيار سريع' : 'Quick Presets'}
                            </label>
                            <div className="grid grid-cols-3 gap-1.5">
                                {QUICK_EXPENSE_PRESETS.map((preset, idx) => {
                                    const active = newExpense.title === preset.title;
                                    return (
                                        <button
                                            key={idx}
                                            type="button"
                                            onClick={() => setNewExpense((prev: any) => ({ ...prev, title: preset.title, category: preset.category }))}
                                            className={`px-2.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer truncate ${
                                                active
                                                    ? 'bg-primary-600 text-white border-primary-600'
                                                    : 'bg-slate-100 hover:bg-primary-50 dark:bg-slate-800/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                            }`}
                                        >
                                            {preset.title}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* عنوان المصروف */}
                        <Input
                            label={`${t('expense_title')} *`}
                            value={newExpense.title}
                            onChange={(e: any) => setNewExpense({ ...newExpense, title: e.target.value })}
                            placeholder={language === 'ar' ? 'مثال: فاتورة كهرباء، مستلزمات...' : 'e.g. Electricity bill...'}
                        />

                        {/* قيمة المصروف + أزرار المبالغ السريعة في صف واحد متناسق */}
                        <div>
                            <Input
                                label={`${t('expense_amount')} (${t('egp')}) *`}
                                type="number"
                                value={newExpense.amount || ''}
                                onChange={(e: any) => setNewExpense({ ...newExpense, amount: e.target.value })}
                                placeholder="0"
                            />
                            <div className="grid grid-cols-6 gap-1.5 mt-2">
                                {QUICK_AMOUNTS.map((amt) => (
                                    <button
                                        key={amt}
                                        type="button"
                                        onClick={() => setNewExpense((prev: any) => ({ ...prev, amount: (Number(prev.amount) || 0) + amt }))}
                                        className="py-1.5 rounded-lg bg-primary-500/10 hover:bg-primary-600 text-primary-600 dark:text-primary-400 hover:text-white text-xs font-mono font-bold border border-primary-500/20 transition-colors cursor-pointer"
                                    >
                                        +{amt}
                                    </button>
                                ))}
                                <button
                                    type="button"
                                    onClick={() => setNewExpense((prev: any) => ({ ...prev, amount: 0 }))}
                                    disabled={!Number(newExpense.amount)}
                                    className="py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-500/15 text-slate-500 hover:text-rose-500 text-xs font-bold border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                                    title={language === 'ar' ? 'تصفير' : 'Clear'}
                                >
                                    {language === 'ar' ? 'تصفير' : '0'}
                                </button>
                            </div>
                        </div>

                        {/* طريقة الدفع كأزرار سريعة */}
                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                                {t('paid_by')}
                            </label>
                            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700">
                                {[
                                    { key: 'cash', label: language === 'ar' ? 'نقدي (الدرج)' : 'Cash' },
                                    { key: 'card', label: language === 'ar' ? 'انستا / تحويل بنكي' : 'InstaPay / Bank' },
                                    { key: 'wallet', label: language === 'ar' ? 'محفظة' : 'Wallet' },
                                ].map((m) => (
                                    <button
                                        key={m.key}
                                        type="button"
                                        onClick={() => setNewExpense({ ...newExpense, method: m.key })}
                                        className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                                            newExpense.method === m.key
                                                ? 'bg-primary-600 text-white shadow-xs'
                                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                        }`}
                                    >
                                        {m.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* تفاصيل إضافية قابلة للطي */}
                        <div className="border-t border-slate-200 dark:border-slate-700/70 pt-3">
                            <button
                                type="button"
                                onClick={() => setShowExtraFields(p => !p)}
                                className="text-xs font-bold text-primary-600 dark:text-primary-400 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                                <span>
                                    {showExtraFields
                                        ? (language === 'ar' ? '− إخفاء التفاصيل الإضافية' : '− Hide extra details')
                                        : (language === 'ar' ? '+ تفاصيل إضافية (التصنيف، التاريخ، ملاحظات)' : '+ Extra details (category, date, notes)')}
                                </span>
                            </button>

                            {showExtraFields && (
                                <div className="space-y-3 mt-3 animate-fade-in">
                                    <div className="grid grid-cols-2 gap-3">
                                        <Input
                                            label={t('expense_category')}
                                            value={newExpense.category}
                                            onChange={(e: any) => setNewExpense({ ...newExpense, category: e.target.value })}
                                            placeholder={language === 'ar' ? 'عام' : 'General'}
                                        />
                                        <Input
                                            label={t('date')}
                                            type="date"
                                            value={newExpense.date}
                                            onChange={(e: any) => setNewExpense({ ...newExpense, date: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                                            {t('expense_description')}
                                        </label>
                                        <textarea
                                            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500 outline-none transition resize-none h-16 text-sm"
                                            value={newExpense.description}
                                            onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })}
                                            placeholder={language === 'ar' ? 'ملاحظات إضافية اختيارية...' : 'Optional notes...'}
                                        ></textarea>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex gap-2.5 mt-5 pt-3 border-t border-slate-200 dark:border-slate-700/70">
                        <button
                            type="button"
                            onClick={handleAdd}
                            className="flex-1 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-bold transition-colors cursor-pointer"
                        >
                            {t('save')}
                        </button>
                        <Button
                            variant="secondary"
                            onClick={() => { setShowAddModal(false); setShowExtraFields(false); }}
                            className="px-5 justify-center"
                        >
                            {t('cancel')}
                        </Button>
                    </div>
                </ModalShell>
            )}

            {/* نافذة تأكيد حذف المصروف وإشعار الإدارة */}
            <ConfirmModal
                isOpen={!!expenseToDeleteTarget}
                title={language === 'ar' ? 'تأكيد حذف المصروف' : 'Confirm Delete Expense'}
                message={expenseToDeleteTarget ? (language === 'ar'
                    ? `هل أنت متأكد من حذف مصروف «${expenseToDeleteTarget.title}» بقيمة ${expenseToDeleteTarget.amount.toLocaleString('en-US')} ج.م؟\nسيتم تسجيل عملية الحذف هذه وإرسال إشعار فوري لمدير النظام.`
                    : `Are you sure you want to delete expense "${expenseToDeleteTarget.title}" for ${expenseToDeleteTarget.amount} EGP? This action will be logged and notified to the manager immediately.`) : ''}
                confirmText={language === 'ar' ? 'نعم، حذف المصروف' : 'Delete Expense'}
                cancelText={language === 'ar' ? 'إلغاء' : 'Cancel'}
                variant="danger"
                onConfirm={handleConfirmDelete}
                onCancel={() => setExpenseToDeleteTarget(null)}
            />
        </div>
    );
};

