import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { LogOut, Printer, Award, Clock, Wallet, Plus, Trash2, AlertCircle, AlertTriangle, ArrowUp, ArrowDown, Check, RefreshCw, FileText, History, Download, Eye } from '../components/Icons';
import { ClosingReport } from '../types';
import { cashOfInvoice, isCashExpense, paymentOf, round2 } from '../lib/payments';
import { getDrawerOpeningBalance, isAfterClosing, countableInvoice, calcBranchDrawerState } from '../lib/analytics';
import { toIsoDate, localIsoToday } from '../lib/dates';
import { cashReturnsFor } from '../lib/returns';
import { Card, ConfirmModal, ModalShell } from '../components/ui';
import { printClosingReportThermal, printClosingReportA4Pdf, printXReportThermal } from '../lib/thermalPrinter';
import { printReportElement } from '../lib/printBridge';
import { exportToCSV } from '../lib/exportUtils';
import { DrawerMovementsPage } from './DrawerMovementsPage';

interface ClosingPageProps {
    onNavigate?: (tab: string) => void;
}

export const ClosingPage: React.FC<ClosingPageProps> = ({ onNavigate }) => {
    const {
        state, t, addClosingReport, addDrawerMovement, deleteDrawerMovement,
        currentUser, logout, updateSettings, formatTime, formatDateTime, addToast, language, triggerOpenCashDrawer
    } = useApp();

    const activeLocationId = String(state.settings.currentLocationId || state.locations[0]?.id || '1');
    const activeBranch = state.locations.find(l => String(l.id) === activeLocationId) || state.locations[0];

    const localDate = (d: Date = new Date()) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const today = localDate();
    const todayLegacy = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });

    const isToday = (dateStr: string) => {
        if (!dateStr) return false;
        if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) return dateStr.slice(0, 10) === today;
        const [d, m, y] = dateStr.split('/');
        if (d && m && y) return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` === today;
        return dateStr === todayLegacy;
    };

    // =========================================================================
    // 1-3. محرك الدرج الموحّد للفرع والوردية المفتوحة بدقة 100% (بدون أي ازدواج)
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
            items: state.items,
            currentDate: today,
            locationId: activeLocationId,
            branchName: activeBranch?.name,
        });
    }, [state.closingReports, state.settings, state.drawerMovements, state.invoices, state.customerPayments, state.expenses, state.returns, state.staffPayments, state.items, today, activeLocationId, activeBranch?.name]);

    const drawerOpeningInfo = drawerState.openingInfo;
    const baseOpeningBalance = drawerState.openingBalance;
    const yesterdayRemainingInDrawer = drawerOpeningInfo.yesterdayRemaining;
    const hasManualOverrideToday = drawerOpeningInfo.hasManualOverride;
    const previousClosingReport = drawerState.previousClosingReport;

    const todayMovements = drawerState.shiftMovements;
    const withdrawals = drawerState.withdrawals;
    const deposits = drawerState.manualDeposits;
    const netStartingDrawerCash = round2(baseOpeningBalance + deposits - withdrawals);

    const todayInvoices = drawerState.shiftInvoices;
    const paymentBreakdown = useMemo(() => ({
        cash: drawerState.cashSales,
        card: drawerState.cardSales,
        wallet: round2(drawerState.walletSales + drawerState.instapaySales),
        credit: drawerState.creditSales,
    }), [drawerState.cashSales, drawerState.cardSales, drawerState.walletSales, drawerState.instapaySales, drawerState.creditSales]);

    const todayCustomerPayments = drawerState.shiftCustomerPayments;
    const customerPaymentsCash = drawerState.customerPaymentsCash;
    const customerPaymentsWallet = round2(drawerState.customerPaymentsWallet + drawerState.customerPaymentsInstapay);
    const customerPaymentsCard = drawerState.customerPaymentsCard;

    // الكاش المضاف للدرج من المبيعات والتحصيلات
    const cashSales = round2(drawerState.cashSales + customerPaymentsCash);

    // رصيد المحافظ الإلكترونية (مستمر وتراكمي لا يتصفر بالتقفيل)
    const walletTotal = drawerState.walletTotal;

    // رصيد إنستاباي والبطاقات البنكية (مستمر وتراكمي لا يتصفر بالتقفيل)
    const cardTotal = round2(drawerState.cardTotal + drawerState.instapayTotal);

    // إجمالي مديونيات العملاء للمدة الكاملة (جميع الأرصدة المدينة المستحقة على العملاء)
    const totalAllCustomersDebt = useMemo(() => {
        return round2((state.customers || [])
            .filter(c => (c.balance || 0) > 0)
            .reduce((sum, c) => sum + (Number(c.balance) || 0), 0));
    }, [state.customers]);

    // المديونيات الجديدة المسجلة في فواتير الوردية الحالية
    const todayCreditSales = paymentBreakdown.credit;

    // رصيد المديونيات المعتمد في التقفيل: المدة الكاملة
    const creditTotal = totalAllCustomersDebt;

    const totalSales = drawerState.totalSales;

    const cashInvoices = useMemo(() => {
        return todayInvoices.filter(i => cashOfInvoice(i) > 0);
    }, [todayInvoices]);

    const todayExpenses = useMemo(() => {
        return drawerState.shiftExpenses.filter(e => isCashExpense(e));
    }, [drawerState.shiftExpenses]);

    const totalExpensesAmount = drawerState.cashExpenses;
    const cashRefunds = drawerState.cashRefunds;
    const staffCashPayouts = drawerState.staffCashPayouts;

    // إجمالي المصروفات والمرتجعات النقدية المخصومة من الدرج
    const totalCashDeductions = drawerState.totalCashDeductions;

    // رصيد الدرج المتوقع الموحد
    const expectedCash = drawerState.expectedCash;

    // حالة طريقة التقفيل: تفعيل أو تعطيل حساب المديونيات مع التقفيل
    const [includeDebtsInClosing, setIncludeDebtsInClosing] = useState<boolean>(() => {
        try {
            const saved = localStorage.getItem('closing_include_debts');
            return saved !== null ? saved === 'true' : true;
        } catch {
            return true;
        }
    });

    const toggleIncludeDebts = () => {
        setIncludeDebtsInClosing(prev => {
            const next = !prev;
            try { localStorage.setItem('closing_include_debts', String(next)); } catch {}
            return next;
        });
    };

    // المديونيات المحتسبة في التقفيل حسب زر طريقة التقفيل
    const effectiveCreditForClosing = includeDebtsInClosing ? creditTotal : 0;

    // المبلغ النهائي المتوقع للتقفيل الشامل
    const expectedTotalClosing = expectedCash + walletTotal + cardTotal + effectiveCreditForClosing;

    // =========================================================================
    // 4. حالة الإدخال والجرد الفعلي
    // =========================================================================
    const [actualCash, setActualCash] = useState('');
    const [notes, setNotes] = useState('');
    const [adjustDrawerToActual, setAdjustDrawerToActual] = useState(false);
    const [editingDigitalOpening, setEditingDigitalOpening] = useState(false);
    const [walletOpeningInput, setWalletOpeningInput] = useState('');
    const [instapayOpeningInput, setInstapayOpeningInput] = useState('');
    const [showCashCounter, setShowCashCounter] = useState(false);
    const [showMovementForm, setShowMovementForm] = useState(false);
    const [movementType, setMovementType] = useState<'withdrawal' | 'deposit'>('deposit');
    const [movementChannel, setMovementChannel] = useState<'drawer' | 'wallet' | 'instapay'>('drawer');
    const [movementAmount, setMovementAmount] = useState('');
    const [movementReason, setMovementReason] = useState('');
    const [formError, setFormError] = useState('');
    const [showClosingConfirm, setShowClosingConfirm] = useState(false);
    const [showStatementModal, setShowStatementModal] = useState(false);
    const [viewedHistoryReport, setViewedHistoryReport] = useState<ClosingReport | null>(null);
    const [movementToDelete, setMovementToDelete] = useState<string | null>(null);
    const [remoteCloseNotice, setRemoteCloseNotice] = useState<string | null>(null);
    const [closingViewTab, setClosingViewTab] = useState<'close' | 'history' | 'movements'>('close');

    // آلية منع تضارب الإقفال بين كاشيرين أو نوافذ متزامنة (BroadcastChannel API Lock Guard)
    useEffect(() => {
        if (typeof BroadcastChannel === 'undefined') return;
        try {
            const bc = new BroadcastChannel('raizon_closing_events');
            bc.onmessage = (ev) => {
                if (ev.data?.type === 'SHIFT_CLOSED' && String(ev.data?.locationId) === String(activeLocationId)) {
                    const msg = language === 'ar'
                        ? `تنبيه فوري: تم إقفال الوردية الحالية للتو في نافذة أو جهاز آخر بواسطة «${ev.data.performedBy}». تجنباً للتضارب، يرجى تحديث الصفحة لمتابعة الوردية الجديدة.`
                        : `Shift was just closed by ${ev.data.performedBy} in another session. Please reload to avoid conflict.`;
                    setRemoteCloseNotice(msg);
                    addToast(msg, 'warning');
                }
            };
            return () => {
                bc.close();
            };
        } catch {}
    }, [activeLocationId, language, addToast]);

    // تعديل الرصيد الافتتاحي
    const [editingOpening, setEditingOpening] = useState(false);
    const [openingInput, setOpeningInput] = useState('');

    const [billCounts, setBillCounts] = useState<{ [key: number]: number }>({
        200: 0,
        100: 0,
        50: 0,
        20: 0,
        10: 0,
        5: 0
    });

    const updateBillCount = (denom: number, count: number) => {
        const next = { ...billCounts, [denom]: Math.max(0, count) };
        setBillCounts(next);
        const cashSum = Object.entries(next).reduce((acc, [d, c]) => acc + (Number(d) * Number(c)), 0);
        setActualCash(String(round2(cashSum + nonCashTotal)));
    };

    const resetBillCounts = () => {
        setBillCounts({ 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, 5: 0 });
        setActualCash('');
    };

    const billCounterTotal = Object.entries(billCounts).reduce((acc, [d, c]) => acc + (Number(d) * Number(c)), 0);

    // إجمالي وسائل الدفع الإلكترونية والمديونيات المحتسبة (بدون نقدية الدرج)
    const nonCashTotal = round2(walletTotal + cardTotal + effectiveCreditForClosing);

    // المستخدم يقوم بإدخال المبلغ الفعلي الشامل (الدرج + المحافظ + إنستاباي/فيزا)
    const actualComprehensiveVal = parseFloat(actualCash || '0');
    const actualTotalClosing = actualCash !== ''
        ? round2(Number.isFinite(actualComprehensiveVal) ? actualComprehensiveVal : expectedTotalClosing)
        : expectedTotalClosing;
    const diff = actualCash === '' ? 0 : round2(actualTotalClosing - expectedTotalClosing);
    const actualCashNum = round2(actualTotalClosing - nonCashTotal);
    const finalClosingAmount = actualTotalClosing;
    const status: ClosingReport['status'] = actualCash === ''
        ? 'matched'
        : (Math.abs(diff) < 0.01 ? 'matched' : diff < 0 ? 'shortage' : 'surplus');

    const retainedInDrawer = adjustDrawerToActual ? actualCashNum : expectedCash;
    const transferredToSafe = 0;

    const branchClosingReports = useMemo(() => {
        return (state.closingReports || []).filter(r => !r.locationId || String(r.locationId) === activeLocationId);
    }, [state.closingReports, activeLocationId]);
    const alreadyClosedToday = branchClosingReports.some(r => isToday(r.date));
    const [report, setReport] = useState<ClosingReport | null>(null);

    // =========================================================================
    // 5. إجراءات الدرج وتعديل الرصيد
    // =========================================================================
    const handleSaveOpening = () => {
        const val = parseFloat(openingInput);
        if (isNaN(val) || val < 0) {
            addToast(language === 'ar' ? 'يرجى إدخال مبلغ صحيح' : 'Please enter a valid amount', 'error');
            return;
        }
        updateSettings({
            ...state.settings,
            cashDrawerOpening: val,
            manualOpeningDate: today
        });
        setEditingOpening(false);
        setOpeningInput('');
        addToast(language === 'ar' ? 'تم تحديث الرصيد الافتتاحي لليوم' : 'Opening balance updated', 'success');
    };

    const handleResetToYesterday = () => {
        updateSettings({
            ...state.settings,
            manualOpeningDate: undefined
        });
        setEditingOpening(false);
        setOpeningInput('');
        addToast(language === 'ar' ? 'تمت استعادة رصيد إقفال الأمس تلقائياً' : 'Restored yesterday balance', 'info');
    };

    const handleAddMovement = (e: React.FormEvent) => {
        e.preventDefault();
        const amount = parseFloat(movementAmount);
        if (isNaN(amount) || amount <= 0) {
            setFormError(language === 'ar' ? 'يرجى إدخال مبلغ صحيح أكبر من الصفر' : 'Please enter a valid amount');
            return;
        }
        const availableByChannel = {
            drawer: Math.max(0, round2(expectedCash)),
            wallet: Math.max(0, round2(walletTotal)),
            instapay: Math.max(0, round2(cardTotal)),
        };
        if (movementType === 'withdrawal' && amount > availableByChannel[movementChannel]) {
            const labelMap = { drawer: 'الدرج', wallet: 'المحفظة', instapay: 'إنستاباي / بنكي' };
            setFormError(`المبلغ المطلوب أكبر من المتاح للسحب في ${labelMap[movementChannel]} (${availableByChannel[movementChannel].toLocaleString('en-US')} ج.م)`);
            return;
        }
        if (!movementReason.trim()) {
            setFormError(language === 'ar' ? 'يرجى كتابة سبب الحركة (مثل: فكة إضافية أو سحب للمصاريف)' : 'Please enter reason');
            return;
        }
        addDrawerMovement({
            type: movementType,
            channel: movementType === 'withdrawal' ? movementChannel : 'drawer',
            amount,
            reason: movementReason.trim()
        });
        setMovementAmount('');
        setMovementReason('');
        setFormError('');
        setShowMovementForm(false);
        addToast(
            movementType === 'deposit'
                ? (language === 'ar' ? `تم إضافة ${amount.toLocaleString('en-US')} ج.م للدرج بنجاح` : 'Deposit added')
                : (language === 'ar' ? `تم تسجيل سحب ${amount.toLocaleString('en-US')} ج.م من الدرج بنجاح` : 'Withdrawal recorded'),
            'success'
        );
    };

    // =========================================================================
    // 6. تنفيذ إقفال الوردية
    // =========================================================================
    const handleClose = () => {
        if (actualCash === '') {
            addToast(language === 'ar' ? 'يرجى إدخال المبلغ الفعلي الموجود في الدرج' : 'Please enter actual cash', 'error');
            return;
        }
        setShowClosingConfirm(true);
    };

    const handleSaveDigitalOpening = () => {
        const wVal = parseFloat(walletOpeningInput || '0');
        const iVal = parseFloat(instapayOpeningInput || '0');
        if (isNaN(wVal) || wVal < 0 || isNaN(iVal) || iVal < 0) {
            addToast(language === 'ar' ? 'يرجى إدخال أرصدة صحيحة (0 أو أكبر)' : 'Please enter valid balances', 'error');
            return;
        }
        const prevMap = state.settings.branchDrawerOpenings || {};
        const curBranchRec = prevMap[activeLocationId] || {};
        updateSettings({
            ...state.settings,
            walletOpening: wVal,
            instapayOpening: iVal,
            branchDrawerOpenings: {
                ...prevMap,
                [activeLocationId]: {
                    ...curBranchRec,
                    walletOpening: wVal,
                    instapayOpening: iVal,
                },
            },
        });
        setEditingDigitalOpening(false);
        addToast(language === 'ar' ? 'تم حفظ الأرصدة الافتتاحية للمحافظ وإنستاباي' : 'Digital opening balances saved', 'success');
    };

    const executeClose = () => {
        const effectiveRetained = retainedInDrawer;
        const effectiveTransferred = transferredToSafe;

        const newReport: ClosingReport = {
            id: crypto.randomUUID(),
            locationId: activeLocationId,
            date: today,
            timestamp: Date.now(),
            totalSales,
            totalExpenses: totalExpensesAmount,
            expectedCash,
            actualCash: actualCashNum,
            difference: diff,
            notes,
            performedBy: currentUser?.name || t('unknown_staff'),
            status,
            cashSales,
            openingBalance: baseOpeningBalance,
            withdrawals,
            deposits,
            staffCashPayouts,
            retainedInDrawer: effectiveRetained,
            transferredToSafe: effectiveTransferred,
            walletSales: walletTotal,
            cardSales: cardTotal,
            creditSales: effectiveCreditForClosing,
            totalClosingAmount: actualTotalClosing,
            netProfit: drawerState.shiftNetProfit,
            cogs: drawerState.shiftCogs,
            adjustedToActual: adjustDrawerToActual,
        };

        addClosingReport(newReport);
        setReport(newReport);
        setShowClosingConfirm(false);
        setAdjustDrawerToActual(false);

        // إشعار فوري لجميع النوافذ والأجهزة المتصلة لمنع التضارب
        if (typeof BroadcastChannel !== 'undefined') {
            try {
                const bc = new BroadcastChannel('raizon_closing_events');
                bc.postMessage({
                    type: 'SHIFT_CLOSED',
                    locationId: activeLocationId,
                    performedBy: currentUser?.name || 'الكاشير',
                    timestamp: Date.now()
                });
                bc.close();
            } catch {}
        }

        // تحديث الرصيد الافتتاحي للدرج بناءً على اختيار المستخدم (إبقاء كما هو أو التسوية على الفعلي، بعد خصم أي توريد للخزينة)
        updateSettings({
            ...state.settings,
            cashDrawerOpening: effectiveRetained,
            manualOpeningDate: undefined
        });

        // إرسال إشعار فوري للمدير على الإيميل
        const sUrl = (state.settings.serverUrl || 'http://127.0.0.1:8087').trim().replace(/\/+$/, '');
        if (sUrl) {
            fetch(`${sUrl}/api/closing`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(state.settings.serverApiKey ? { 'X-API-Key': state.settings.serverApiKey } : {})
                },
                body: JSON.stringify(newReport)
            }).catch(err => console.log('Closing email notification:', err));

            // حفظ نسخة احتياطية تلقائياً عند الإقفال
            if (state.settings.autoBackupOnClosing ?? true) {
                fetch(`${sUrl}/api/backup?send_email=true`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(state.settings.serverApiKey ? { 'X-API-Key': state.settings.serverApiKey } : {})
                    },
                    body: JSON.stringify({ ...state, closingReports: [newReport, ...state.closingReports] })
                }).catch(err => console.log('Closing backup sync:', err));
            }
        }
    };

    // =========================================================================
    // عرض شاشة نتيجة الإقفال والطباعة بعد الانتهاء
    // =========================================================================
    if (report) {
        return (
            <div className="max-w-2xl mx-auto space-y-6 animate-fade-in pb-16">
                <Card className="p-8 text-center border-2 border-emerald-500/35 bg-white dark:bg-slate-900/90 shadow-xl dark:shadow-2xl">
                    <div className="w-20 h-20 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-3xl flex items-center justify-center mx-auto mb-4 border border-emerald-200 dark:border-emerald-500/30">
                        <Award size={42} />
                    </div>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-1">{language === 'ar' ? 'تم حفظ إقفال الوردية بنجاح' : 'Shift Closing Completed'}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">{formatDateTime(new Date())}</p>

                    <div className="grid grid-cols-2 gap-3 text-right mb-6 bg-slate-50 dark:bg-slate-800/80 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/60 text-xs">
                        <div className="text-slate-600 dark:text-slate-400">{language === 'ar' ? 'الرصيد الافتتاحي (أمس):' : 'Opening:'}</div>
                        <div className="text-left font-bold text-slate-900 dark:text-slate-200">{report.openingBalance?.toLocaleString('en-US') || 0} {t('egp')}</div>

                        <div className="text-slate-600 dark:text-slate-400">{language === 'ar' ? 'إجمالي الإيرادات:' : 'Total Revenue:'}</div>
                        <div className="text-left font-bold text-emerald-600 dark:text-emerald-400">+{report.cashSales?.toLocaleString('en-US') || 0} {t('egp')}</div>

                        <div className="text-slate-600 dark:text-slate-400">{language === 'ar' ? 'إيداعات نقدية للدرج:' : 'Deposits:'}</div>
                        <div className="text-left font-bold text-primary-600 dark:text-primary-400">+{report.deposits?.toLocaleString('en-US') || 0} {t('egp')}</div>

                        <div className="text-slate-600 dark:text-slate-400">{language === 'ar' ? 'مسحوبات من الدرج:' : 'Withdrawals:'}</div>
                        <div className="text-left font-bold text-rose-600 dark:text-rose-400">-{report.withdrawals?.toLocaleString('en-US') || 0} {t('egp')}</div>

                        <div className="text-slate-600 dark:text-slate-400">{language === 'ar' ? 'مصروفات ومرتجعات نقدية:' : 'Expenses & Refunds:'}</div>
                        <div className="text-left font-bold text-rose-600 dark:text-rose-400">-{report.totalExpenses.toLocaleString('en-US')} {t('egp')}</div>

                        <div className="text-slate-800 dark:text-slate-200 pt-3 border-t border-slate-200 dark:border-slate-700 font-bold">{language === 'ar' ? 'رصيد الدرج:' : 'Drawer Balance:'}</div>
                        <div className="text-left font-bold text-slate-900 dark:text-slate-100 pt-3 border-t border-slate-200 dark:border-slate-700">{report.expectedCash.toLocaleString('en-US')} {t('egp')}</div>

                        <div className="text-slate-600 dark:text-slate-400">{language === 'ar' ? 'رصيد المحافظ الإلكترونية:' : 'Wallets:'}</div>
                        <div className="text-left font-bold text-primary-600 dark:text-primary-400">+{report.walletSales?.toLocaleString('en-US') || 0} {t('egp')}</div>

                        <div className="text-slate-600 dark:text-slate-400">{language === 'ar' ? 'رصيد البطاقات (فيزا):' : 'Cards:'}</div>
                        <div className="text-left font-bold text-primary-600 dark:text-primary-400">+{report.cardSales?.toLocaleString('en-US') || 0} {t('egp')}</div>

                        <div className="text-slate-600 dark:text-slate-400">{language === 'ar' ? 'المديونيات (المدة كاملة):' : 'Debts (All-Time):'}</div>
                        <div className="text-left font-bold text-rose-600 dark:text-rose-400">+{report.creditSales?.toLocaleString('en-US') || 0} {t('egp')}</div>

                        <div className="text-rose-700 dark:text-rose-300 pt-2 border-t border-slate-200 dark:border-slate-700 font-extrabold text-sm">{language === 'ar' ? 'المبلغ النهائي للتقفيل الشامل:' : 'Final Closing Total:'}</div>
                        <div className="text-left font-extrabold text-rose-700 dark:text-rose-300 pt-2 border-t border-slate-200 dark:border-slate-700 text-sm">{(report.totalClosingAmount || (report.actualCash + (report.walletSales || 0) + (report.cardSales || 0) + (report.creditSales || 0))).toLocaleString('en-US')} {t('egp')}</div>

                        <div className="text-slate-800 dark:text-slate-200 font-bold">{language === 'ar' ? 'المبلغ الفعلي المستلم:' : 'Actual Cash:'}</div>
                        <div className="text-left font-bold text-rose-700 dark:text-rose-300">{report.actualCash.toLocaleString('en-US')} {t('egp')}</div>

                        <div className="text-slate-800 dark:text-slate-200 font-bold pt-3 border-t border-slate-200 dark:border-slate-700">{language === 'ar' ? 'حالة الدرج (الفارق):' : 'Difference:'}</div>
                        <div className={`text-left font-bold pt-3 border-t border-slate-200 dark:border-slate-700 ${report.difference === 0 ? 'text-emerald-600 dark:text-emerald-400' : report.difference < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-primary-600 dark:text-primary-400'}`}>
                            {report.difference > 0 ? '+' : ''}{report.difference.toLocaleString('en-US')} {t('egp')}
                            <span className="block text-[10px] font-normal opacity-80">{t(report.status)}</span>
                        </div>

                        {typeof report.retainedInDrawer === 'number' && (
                            <>
                                <div className="text-emerald-700 dark:text-emerald-300 font-bold pt-3 border-t border-slate-200 dark:border-slate-700">{language === 'ar' ? 'المتبقي بالدرج لوردية الغد:' : 'Retained in Drawer:'}</div>
                                <div className="text-left font-bold text-emerald-700 dark:text-emerald-300 pt-3 border-t border-slate-200 dark:border-slate-700">{report.retainedInDrawer.toLocaleString('en-US')} {t('egp')}</div>
                            </>
                        )}

                        {typeof report.transferredToSafe === 'number' && (
                            <>
                                <div className="text-primary-300 font-bold">{language === 'ar' ? 'المبلغ المورّد للخزينة/الإدارة:' : 'To Safe / Manager:'}</div>
                                <div className="text-left font-bold text-primary-300">{report.transferredToSafe.toLocaleString('en-US')} {t('egp')}</div>
                            </>
                        )}
                    </div>

                    <div className="flex gap-3">
                        <button
                            onClick={() => {
                                printClosingReportThermal(
                                    {
                                        openingBalance: report.openingBalance || 0,
                                        cashSales: report.cashSales || 0,
                                        deposits: report.deposits || 0,
                                        withdrawals: report.withdrawals || 0,
                                        totalExpenses: report.totalExpenses || 0,
                                        expectedCash: report.expectedCash || 0,
                                        walletSales: report.walletSales || 0,
                                        cardSales: report.cardSales || 0,
                                        creditSales: report.creditSales || 0,
                                        includeDebts: includeDebtsInClosing,
                                        totalClosingAmount: report.totalClosingAmount || 0,
                                        actualCash: report.actualCash || 0,
                                        difference: report.difference || 0,
                                        status: report.status || '',
                                        retainedInDrawer: report.retainedInDrawer,
                                        transferredToSafe: report.transferredToSafe,
                                        cashierName: currentUser?.name,
                                    },
                                    {
                                        shopName: state.settings.shopName,
                                        phone: state.settings.phone,
                                        address: state.settings.address,
                                    },
                                    currentUser?.name
                                );
                            }}
                            className="flex-1 py-3.5 rounded-xl border border-emerald-600 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-md transition-all active:scale-95"
                        >
                            <Printer size={16} />
                            <span>{language === 'ar' ? 'طباعة بون الوردية الحراري (Z-Report)' : 'Print Z-Report Thermal'}</span>
                        </button>
                        <button
                            onClick={() => setReport(null)}
                            className="flex-1 py-3 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs cursor-pointer shadow-md transition-all active:scale-95"
                        >
                            {language === 'ar' ? 'العودة لصفحة الإقفال' : 'Back to Closing'}
                        </button>
                    </div>
                </Card>
            </div>
        );
    }

    // =========================================================================
    // الصفحة الرئيسية لإقفال الوردية
    // =========================================================================
    return (
        <div className="max-w-6xl mx-auto space-y-6 animate-fade-in pb-20">
            {/* تنبيه تضارب الوردية اللحظي */}
            {remoteCloseNotice && (
                <div className="p-4 rounded-2xl bg-rose-500/15 border-2 border-rose-500/50 text-rose-600 dark:text-rose-300 flex items-center justify-between gap-3 shadow-md animate-scale-in">
                    <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-500 flex items-center justify-center font-bold text-sm shrink-0"><AlertTriangle size={16} /></span>
                        <p className="text-xs font-bold leading-relaxed">{remoteCloseNotice}</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="px-3.5 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-black text-xs transition-all cursor-pointer shrink-0"
                    >
                        {language === 'ar' ? 'تحديث الآن ↻' : 'Reload'}
                    </button>
                </div>
            )}

            {/* شريط القيادة الموحد: التبويبات + إجراءات الدرج السريعة + معلومات الوردية */}
            <div className="p-3 rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-300 dark:border-slate-700/80 shadow-xs flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/70">
                    <button
                        type="button"
                        onClick={() => setClosingViewTab('close')}
                        className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                            closingViewTab === 'close'
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        <Award size={15} />
                        <span>{language === 'ar' ? 'تقفيل الوردية' : 'Close Shift'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setClosingViewTab('movements')}
                        className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                            closingViewTab === 'movements'
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        <Wallet size={15} />
                        <span>{language === 'ar' ? 'الإيداعات والسحوبات' : 'Drawer Movements'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setClosingViewTab('history')}
                        className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                            closingViewTab === 'history'
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        <History size={15} />
                        <span>{language === 'ar' ? `سجل الإقفال (${branchClosingReports.length})` : `History (${branchClosingReports.length})`}</span>
                    </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {closingViewTab !== 'movements' && (
                        <>
                            <button
                                type="button"
                                onClick={() => {
                                    setClosingViewTab('close');
                                    setMovementType('deposit');
                                    setShowMovementForm(true);
                                }}
                                className="px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs flex items-center gap-1 transition-colors cursor-pointer"
                            >
                                <span>+ إيداع</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setClosingViewTab('close');
                                    setMovementType('withdrawal');
                                    setShowMovementForm(true);
                                }}
                                className="px-3 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-xs flex items-center gap-1 transition-colors cursor-pointer"
                            >
                                <span>− سحب</span>
                            </button>
                        </>
                    )}
                    <button
                        type="button"
                        onClick={() => setShowStatementModal(true)}
                        className="px-3 py-2 rounded-xl text-xs font-extrabold bg-sky-600 hover:bg-sky-700 text-white shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        title="عرض كشف حساب الوردية بالتفاصيل الكاملة مع إمكانية الطباعة"
                    >
                        <FileText size={14} />
                        <span>{language === 'ar' ? 'كشف حساب' : 'Account Statement'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => triggerOpenCashDrawer()}
                        className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        title="فتح درج النقدية مباشرة لجرد الأموال (F7)"
                    >
                        <Wallet size={14} className="text-emerald-600 dark:text-emerald-400" />
                        <span>فتح الدرج (F7)</span>
                    </button>
                    <span className="text-xs font-bold px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700/80 flex items-center gap-1.5 font-mono">
                        <Clock size={13} className="text-sky-500" />
                        <span>{today}</span>
                    </span>
                </div>
            </div>

            {alreadyClosedToday && closingViewTab === 'close' && (
                <div className="flex items-center gap-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/40 text-rose-800 dark:text-rose-200 px-4 py-3 rounded-xl text-xs font-bold shadow-xs">
                    <AlertCircle size={18} className="text-rose-600 dark:text-rose-400 shrink-0" />
                    <span>{language === 'ar' ? 'تنبيه: تم تسجيل إقفال وردية لهذا اليوم مسبقاً. يمكنك إجراء إقفال إضافي جديد إذا دعت الحاجة.' : 'Notice: A closing report was already recorded today.'}</span>
                </div>
            )}

            {/* =========================================================================
                التبويب 1: تقفيل الوردية الحالية في 30 ثانية
               ========================================================================= */}
            {closingViewTab === 'close' && (
                <div className="space-y-6 animate-fade-in">
                    {/* 1. المؤشرات المالية للوردية بتصميم منظم وواضح */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-300 dark:border-slate-700/80 border-t-2 border-t-slate-500 space-y-1.5 shadow-xs">
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                                {language === 'ar' ? 'إجمالي المبيعات' : 'Total Sales'}
                            </span>
                            <div className="text-xl font-black text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                                {totalSales.toLocaleString('en-US')} <span className="text-xs font-bold text-slate-400">{t('egp')}</span>
                            </div>
                        </div>

                        <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-400/60 dark:border-emerald-500/45 border-t-2 border-t-emerald-500 space-y-1.5 shadow-xs">
                            <span className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 block">
                                {language === 'ar' ? 'كاش الدرج المتوقع' : 'Expected Cash'}
                            </span>
                            <div className="text-xl font-black text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                                {expectedCash.toLocaleString('en-US')} <span className="text-xs font-bold text-emerald-600/70 dark:text-emerald-400/70">{t('egp')}</span>
                            </div>
                        </div>

                        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-300 dark:border-slate-700/80 border-t-2 border-t-sky-500 space-y-1.5 shadow-xs">
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                                {language === 'ar' ? 'إنستاباي وفيزا' : 'InstaPay & Visa'}
                            </span>
                            <div className="text-xl font-black text-sky-600 dark:text-sky-400 font-mono tabular-nums">
                                {cardTotal.toLocaleString('en-US')} <span className="text-xs font-bold text-slate-400">{t('egp')}</span>
                            </div>
                        </div>

                        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-300 dark:border-slate-700/80 border-t-2 border-t-amber-500 space-y-1.5 shadow-xs">
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                                {language === 'ar' ? 'المحافظ الإلكترونية' : 'E-Wallets'}
                            </span>
                            <div className="text-xl font-black text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                                {walletTotal.toLocaleString('en-US')} <span className="text-xs font-bold text-slate-400">{t('egp')}</span>
                            </div>
                        </div>

                        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-300 dark:border-slate-700/80 border-t-2 border-t-rose-500 space-y-1.5 col-span-2 sm:col-span-1 shadow-xs">
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                                {language === 'ar' ? 'مصروفات ومسحوبات' : 'Expenses'}
                            </span>
                            <div className="text-xl font-black text-rose-600 dark:text-rose-400 font-mono tabular-nums flex items-baseline gap-1">
                                <span dir="ltr">{totalCashDeductions > 0 ? `-${totalCashDeductions.toLocaleString('en-US')}` : '0'}</span>
                                <span className="text-xs font-bold text-slate-400">{t('egp')}</span>
                            </div>
                        </div>
                    </div>

                    {/* 2. بطاقة الجرد الفعلي + الأدوات التكميلية بارتفاع متطابق */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                        {/* عمود إدخال الجرد الشامل الرئيسي */}
                        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 shadow-xs flex flex-col gap-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                                <h3 className="font-extrabold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
                                    <Wallet size={18} className="text-primary-500 shrink-0" />
                                    <span>{language === 'ar' ? 'جرد التقفيل الشامل' : 'Comprehensive Closing'}</span>
                                </h3>

                                <button
                                    type="button"
                                    onClick={() => setActualCash(String(round2(expectedTotalClosing)))}
                                    className="px-3 py-1.5 rounded-xl bg-primary-500/10 hover:bg-primary-500/20 text-primary-600 dark:text-primary-400 border border-primary-500/25 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                >
                                    {language === 'ar' ? `مطابقة تلقائية (${round2(expectedTotalClosing).toLocaleString('en-US')} ج.م)` : 'Autofill Match'}
                                </button>
                            </div>

                            {/* شريط توضيح مكونات التقفيل الشامل الثلاثة */}
                            <div className="grid grid-cols-3 gap-2.5">
                                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 text-center">
                                    <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 block">
                                        {language === 'ar' ? 'الدرج (كاش)' : 'Drawer Cash'}
                                    </span>
                                    <span className="text-sm font-black font-mono text-emerald-600 dark:text-emerald-400 mt-0.5 block">
                                        {expectedCash.toLocaleString('en-US')} <span className="text-[10px] font-bold opacity-75">{t('egp')}</span>
                                    </span>
                                </div>
                                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 text-center">
                                    <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 block">
                                        {language === 'ar' ? 'المحافظ' : 'Wallets'}
                                    </span>
                                    <span className="text-sm font-black font-mono text-amber-600 dark:text-amber-400 mt-0.5 block">
                                        {walletTotal.toLocaleString('en-US')} <span className="text-[10px] font-bold opacity-75">{t('egp')}</span>
                                    </span>
                                </div>
                                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 text-center">
                                    <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 block">
                                        {language === 'ar' ? 'إنستاباي وفيزا' : 'InstaPay & Visa'}
                                    </span>
                                    <span className="text-sm font-black font-mono text-sky-600 dark:text-sky-400 mt-0.5 block">
                                        {cardTotal.toLocaleString('en-US')} <span className="text-[10px] font-bold opacity-75">{t('egp')}</span>
                                    </span>
                                </div>
                            </div>

                            {/* حقل إدخال المبلغ الفعلي الشامل */}
                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                        {language === 'ar' ? 'المبلغ الفعلي الشامل (الدرج + المحافظ + إنستاباي/فيزا):' : 'Actual Comprehensive Total (Drawer + Wallets + Card):'}
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setShowCashCounter(p => !p)}
                                        className="text-xs font-bold text-primary-500 hover:text-primary-400 flex items-center gap-1 cursor-pointer transition-colors"
                                    >
                                        <span>{showCashCounter ? (language === 'ar' ? 'إخفاء عداد الفئات ▲' : 'Hide Bill Counter') : (language === 'ar' ? 'عداد الفئات الورقية ▼' : 'Bill Counter')}</span>
                                    </button>
                                </div>

                                {showCashCounter && (
                                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 mb-3 space-y-3 animate-fade-in">
                                        <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-200/80 dark:border-slate-700/70">
                                            <span className="font-bold text-slate-600 dark:text-slate-300">
                                                {language === 'ar' ? 'إجمالي الفئات المعدودة:' : 'Bills Total:'}{' '}
                                                <span className="font-mono font-extrabold text-primary-600 dark:text-primary-400">
                                                    {billCounterTotal.toLocaleString('en-US')} {t('egp')}
                                                </span>
                                            </span>
                                            {billCounterTotal > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={resetBillCounts}
                                                    className="text-[11px] font-bold text-rose-500 hover:text-rose-400 px-2 py-0.5 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                                                >
                                                    {language === 'ar' ? 'تصفير الكل' : 'Reset All'}
                                                </button>
                                            )}
                                        </div>

                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                            {[200, 100, 50, 20, 10, 5].map(denom => {
                                                const count = billCounts[denom] || 0;
                                                const subtotal = denom * count;
                                                return (
                                                    <div
                                                        key={denom}
                                                        className={`p-2.5 rounded-xl border transition-colors space-y-2 ${
                                                            count > 0
                                                                ? 'bg-primary-50/70 dark:bg-primary-950/25 border-primary-400/50 dark:border-primary-500/40'
                                                                : 'bg-white dark:bg-slate-900/80 border-slate-200 dark:border-slate-700/80'
                                                        }`}
                                                    >
                                                        <div className="flex items-center justify-between">
                                                            <span className="font-extrabold text-xs text-slate-800 dark:text-slate-100 font-mono">
                                                                {denom} <span className="text-[10px] font-semibold text-slate-400">{t('egp')}</span>
                                                            </span>
                                                            <span className={`font-mono text-[11px] font-bold tabular-nums ${
                                                                subtotal > 0 ? 'text-primary-600 dark:text-primary-400' : 'text-slate-400 dark:text-slate-500'
                                                            }`}>
                                                                {subtotal.toLocaleString('en-US')}
                                                            </span>
                                                        </div>

                                                        <div className="flex items-center gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={() => updateBillCount(denom, count + 1)}
                                                                className="w-7 h-7 rounded-lg bg-primary-600/10 hover:bg-primary-600 text-primary-600 dark:text-primary-400 hover:text-white font-bold text-sm flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                                                aria-label={`+${denom}`}
                                                            >
                                                                +
                                                            </button>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                value={count || ''}
                                                                onChange={e => updateBillCount(denom, parseInt(e.target.value) || 0)}
                                                                placeholder="0"
                                                                className="w-full h-7 px-1.5 text-center font-bold text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-none focus:border-primary-500 font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                                            />
                                                            <button
                                                                type="button"
                                                                onClick={() => updateBillCount(denom, count - 1)}
                                                                disabled={count <= 0}
                                                                className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold text-sm flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
                                                                aria-label={`-${denom}`}
                                                            >
                                                                −
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                <div className="relative">
                                    <input
                                        type="number"
                                        step="any"
                                        value={actualCash}
                                        onChange={(e) => setActualCash(e.target.value)}
                                        className="w-full px-5 py-4 pl-16 text-3xl font-black rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:border-primary-500 outline-none transition-colors font-mono tracking-tight [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                        placeholder={expectedTotalClosing > 0 ? round2(expectedTotalClosing).toFixed(2) : "0.00"}
                                        autoFocus
                                    />
                                    <span className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm pointer-events-none">
                                        {t('egp')}
                                    </span>
                                </div>
                            </div>

                            {/* مؤشر الفرق الفوري */}
                            <div className={`p-3.5 rounded-xl border transition-all flex items-center justify-between ${
                                status === 'matched'
                                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
                                    : status === 'shortage'
                                    ? 'bg-rose-500/10 border-rose-500/25 text-rose-600 dark:text-rose-400'
                                    : 'bg-primary-500/10 border-primary-500/25 text-primary-600 dark:text-primary-400'
                            }`}>
                                <div className="space-y-0.5">
                                    <span className="text-xs font-bold block">
                                        {status === 'matched' && (language === 'ar' ? 'التقفيل الشامل مطابق للمتوقع' : 'Comprehensive Total Matches')}
                                        {status === 'shortage' && (language === 'ar' ? 'يوجد عجز في التقفيل الشامل' : 'Closing Shortage')}
                                        {status === 'surplus' && (language === 'ar' ? 'يوجد فائض في التقفيل الشامل' : 'Closing Surplus')}
                                    </span>
                                    <span className="text-[11px] opacity-80">
                                        {language === 'ar' ? `المتوقع الشامل: ${round2(expectedTotalClosing).toLocaleString('en-US')} ج.م • الفعلي الشامل: ${actualTotalClosing.toLocaleString('en-US')} ج.م` : `Expected Total: ${round2(expectedTotalClosing)} • Actual Total: ${actualTotalClosing}`}
                                    </span>
                                </div>

                                <div className="text-xl font-black font-mono">
                                    {diff > 0 ? `+${diff.toLocaleString('en-US')}` : diff.toLocaleString('en-US')} {t('egp')}
                                </div>
                            </div>

                            {/* خيار تسوية الدرج على الفعلي (يظهر عند وجود عجز أو زيادة لمنع تكرار الفارق بالوردية القادمة) */}
                            {Math.abs(diff) >= 0.01 && (
                                <label className="flex items-center justify-between gap-2.5 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-300/70 dark:border-amber-500/35 cursor-pointer">
                                    <div className="text-xs">
                                        <span className="font-bold text-slate-900 dark:text-white block">
                                            {language === 'ar' ? 'تسوية رصيد الدرج على الفعلي للوردية القادمة' : 'Adjust next shift opening to actual cash'}
                                        </span>
                                        <span className="text-[11px] text-slate-600 dark:text-slate-400">
                                            {language === 'ar' ? 'فعّله لمنع تكرار نفس العجز/الزيادة على الكاشير في الوردية القادمة' : 'Prevents repeating the same discrepancy on next shift'}
                                        </span>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={adjustDrawerToActual}
                                        onChange={e => setAdjustDrawerToActual(e.target.checked)}
                                        className="w-4 h-4 rounded accent-primary-600 cursor-pointer shrink-0"
                                    />
                                </label>
                            )}

                            {/* زر تأكيد الإقفال */}
                            <button
                                type="button"
                                onClick={handleClose}
                                className="mt-auto w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-md shadow-emerald-900/20 transition-colors cursor-pointer flex items-center justify-center gap-2"
                            >
                                <Check size={18} className="stroke-[2.5]" />
                                <span>{language === 'ar' ? 'اعتماد الإقفال وطباعة تقرير الوردية' : 'Confirm Closing & Print Report'}</span>
                            </button>
                        </div>

                        {/* العمود الأيسر: ملخص المعادلة + الرصيد الافتتاحي + الملاحظات + X-Report */}
                        <div className="lg:col-span-5 rounded-2xl border border-slate-300 dark:border-slate-700/80 bg-white dark:bg-slate-900/95 p-5 shadow-xs flex flex-col justify-between gap-4">
                            {/* الرصيد الافتتاحي + معادلة الدرج المختصرة */}
                            <div className="space-y-3 pb-3.5 border-b border-slate-200 dark:border-slate-800">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                                        {language === 'ar' ? 'الرصيد الافتتاحي للدرج' : 'Opening Balance'}
                                    </span>
                                    {editingOpening ? (
                                        <div className="flex items-center gap-1.5">
                                            <input
                                                type="number"
                                                value={openingInput}
                                                onChange={e => setOpeningInput(e.target.value)}
                                                className="w-24 px-2 py-1 rounded-lg border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold text-xs outline-none font-mono"
                                                placeholder="0.00"
                                            />
                                            <button
                                                type="button"
                                                onClick={handleSaveOpening}
                                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-xs cursor-pointer"
                                            >
                                                حفظ
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => { setEditingOpening(false); setOpeningInput(''); }}
                                                className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400 text-xs cursor-pointer"
                                            >
                                                إلغاء
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm font-black font-mono text-slate-900 dark:text-slate-100">
                                                {baseOpeningBalance.toLocaleString('en-US')} {t('egp')}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => { setOpeningInput(String(baseOpeningBalance)); setEditingOpening(true); }}
                                                className="px-2.5 py-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold cursor-pointer transition-colors"
                                            >
                                                تعديل
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* ملخص سريع لمعادلة حساب الدرج */}
                                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 space-y-1.5 text-[11.5px]">
                                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                                        <span>{language === 'ar' ? '(+) مبيعات الكاش والإيداعات' : '(+) Cash Sales & Deposits'}</span>
                                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400" dir="ltr">
                                            +{(expectedCash + totalCashDeductions - baseOpeningBalance).toLocaleString('en-US')}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                                        <span>{language === 'ar' ? '(−) المصروفات والسحوبات' : '(−) Expenses & Withdrawals'}</span>
                                        <span className="font-mono font-bold text-rose-600 dark:text-rose-400" dir="ltr">
                                            -{totalCashDeductions.toLocaleString('en-US')}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 dark:border-slate-700 font-extrabold text-slate-900 dark:text-white">
                                        <span>{language === 'ar' ? '(=) الصافي المتوقع بالدرج' : '(=) Expected in Drawer'}</span>
                                        <span className="font-mono text-emerald-600 dark:text-emerald-400">
                                            {expectedCash.toLocaleString('en-US')} {t('egp')}
                                        </span>
                                    </div>
                                </div>

                                {/* بطاقة حساب الناتج الشامل للوردية (الدرج + المحافظ + إنستاباي/فيزا) */}
                                <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-300/70 dark:border-emerald-500/35 space-y-1.5 text-[11.5px]">
                                    <div className="flex items-center justify-between text-slate-700 dark:text-slate-200 font-semibold">
                                        <span>{language === 'ar' ? 'حساب الدرج (الكاش)' : 'Drawer Cash'}</span>
                                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                                            {expectedCash.toLocaleString('en-US')} {t('egp')}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between text-slate-700 dark:text-slate-200 font-semibold">
                                        <span>{language === 'ar' ? '(+) حساب المحافظ الإلكترونية' : '(+) E-Wallets'}</span>
                                        <span className="font-mono font-bold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                                            <span dir="ltr">+{walletTotal.toLocaleString('en-US')}</span>
                                            <span>{t('egp')}</span>
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between text-slate-700 dark:text-slate-200 font-semibold">
                                        <span>{language === 'ar' ? '(+) حساب إنستاباي وفيزا' : '(+) InstaPay & Visa'}</span>
                                        <span className="font-mono font-bold text-sky-600 dark:text-sky-400 inline-flex items-center gap-1">
                                            <span dir="ltr">+{cardTotal.toLocaleString('en-US')}</span>
                                            <span>{t('egp')}</span>
                                        </span>
                                    </div>
                                    {effectiveCreditForClosing > 0 && (
                                        <div className="flex items-center justify-between text-slate-700 dark:text-slate-200 font-semibold">
                                            <span>{language === 'ar' ? '(+) المديونيات المحتسبة' : '(+) Included Debts'}</span>
                                            <span className="font-mono font-bold text-violet-600 dark:text-violet-400 inline-flex items-center gap-1">
                                                <span dir="ltr">+{effectiveCreditForClosing.toLocaleString('en-US')}</span>
                                                <span>{t('egp')}</span>
                                            </span>
                                        </div>
                                    )}
                                    <div className="flex items-center justify-between pt-1.5 border-t border-emerald-300/70 dark:border-emerald-500/35 font-black text-slate-900 dark:text-white text-xs">
                                        <span>{language === 'ar' ? '(=) الناتج الشامل للتقفيل للوردية' : '(=) Comprehensive Shift Total'}</span>
                                        <span className="font-mono text-emerald-700 dark:text-emerald-400 text-sm">
                                            {round2(expectedTotalClosing).toLocaleString('en-US')} {t('egp')}
                                        </span>
                                    </div>
                                    {currentUser?.role === 'admin' && (
                                        <div className="flex items-center justify-between pt-1.5 border-t border-emerald-300/50 dark:border-emerald-500/25 text-[11.5px] font-extrabold">
                                            <span className="text-slate-700 dark:text-slate-300">
                                                {language === 'ar' ? 'صافي ربح الوردية الفعلي (بعد التكلفة والمصروفات)' : 'Net Shift Profit'}
                                            </span>
                                            <span className={`font-mono inline-flex items-center gap-1 ${drawerState.shiftNetProfit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                                <span dir="ltr">{drawerState.shiftNetProfit > 0 ? '+' : ''}{drawerState.shiftNetProfit.toLocaleString('en-US')}</span>
                                                <span>{t('egp')}</span>
                                            </span>
                                        </div>
                                    )}
                                </div>

                                {/* ضبط الأرصدة الافتتاحية للمحافظ وإنستاباي */}
                                <div className="pt-1">
                                    {editingDigitalOpening ? (
                                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                                            <div className="grid grid-cols-2 gap-2">
                                                <div>
                                                    <label className="block text-[10px] font-bold text-slate-500 mb-1">افتتاحي المحافظ</label>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        value={walletOpeningInput}
                                                        onChange={e => setWalletOpeningInput(e.target.value)}
                                                        className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono font-bold text-xs"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-[10px] font-bold text-slate-500 mb-1">افتتاحي إنستاباي</label>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        value={instapayOpeningInput}
                                                        onChange={e => setInstapayOpeningInput(e.target.value)}
                                                        className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono font-bold text-xs"
                                                    />
                                                </div>
                                            </div>
                                            <div className="flex items-center justify-end gap-1.5">
                                                <button type="button" onClick={() => setEditingDigitalOpening(false)} className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-600 text-[11px] font-bold cursor-pointer">إلغاء</button>
                                                <button type="button" onClick={handleSaveDigitalOpening} className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer">حفظ الأرصدة</button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                                            <span>
                                                {language === 'ar'
                                                    ? `افتتاحي المحافظ: ${drawerState.walletOpening.toLocaleString('en-US')} | إنستاباي: ${drawerState.instapayOpening.toLocaleString('en-US')}`
                                                    : `Opening Wallets: ${drawerState.walletOpening} | InstaPay: ${drawerState.instapayOpening}`}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setWalletOpeningInput(String(drawerState.walletOpening || 0));
                                                    setInstapayOpeningInput(String(drawerState.instapayOpening || 0));
                                                    setEditingDigitalOpening(true);
                                                }}
                                                className="text-primary-600 dark:text-primary-400 hover:underline font-bold cursor-pointer"
                                            >
                                                {language === 'ar' ? 'ضبط افتتاحي الإلكتروني' : 'Edit Digital Opening'}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* ملاحظات الإقفال */}
                            <div className="flex-1 flex flex-col">
                                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                                    {language === 'ar' ? 'ملاحظات الإقفال (اختياري):' : 'Closing Notes (Optional):'}
                                </label>
                                <textarea
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    className="w-full flex-1 min-h-[110px] px-3.5 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-200 outline-none focus:border-primary-500 resize-none"
                                    placeholder={language === 'ar' ? 'أضف أي ملاحظات خاصة بوردية اليوم...' : 'Notes...'}
                                />
                            </div>

                            {/* زر طباعة تقرير جرد مؤقت X-Report */}
                            <button
                                type="button"
                                onClick={() => {
                                    printXReportThermal(
                                        {
                                            openingBalance: baseOpeningBalance || 0,
                                            cashSales: cashSales || 0,
                                            deposits: deposits || 0,
                                            withdrawals: withdrawals || 0,
                                            totalExpenses: totalCashDeductions || 0,
                                            expectedCash: expectedCash || 0,
                                            walletSales: walletTotal || 0,
                                            cardSales: cardTotal || 0,
                                            creditSales: effectiveCreditForClosing || 0,
                                            includeDebts: includeDebtsInClosing,
                                            totalClosingAmount: finalClosingAmount || 0,
                                            actualCash: actualCashNum || 0,
                                            difference: diff || 0,
                                            status: status || 'matched',
                                            retainedInDrawer: retainedInDrawer,
                                            transferredToSafe: transferredToSafe,
                                            cashierName: currentUser?.name,
                                        },
                                        {
                                            shopName: state.settings.shopName,
                                            phone: state.settings.phone,
                                            address: state.settings.address,
                                        },
                                        currentUser?.name
                                    );
                                }}
                                className="w-full py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                            >
                                <Printer size={15} className="text-primary-500" />
                                <span>{language === 'ar' ? 'طباعة تقرير جرد مؤقت' : 'Print Mid-Shift Report'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* =========================================================================
                التبويب 2: سجل الإقفال والأرشيف التاريخي
               ========================================================================= */}
            {closingViewTab === 'history' && (
                <div className="space-y-4 animate-fade-in">
                    <div className="flex items-center justify-between">
                        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                            <Clock size={18} className="text-primary-600 dark:text-primary-400" />
                            <span>{language === 'ar' ? 'سجل تقارير الإقفال السابقة' : 'Closing Reports History'}</span>
                        </h3>
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                            {branchClosingReports.length} {language === 'ar' ? 'تقرير مسجل' : 'reports'}
                        </span>
                    </div>

                    <Card className="overflow-hidden p-0 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80">
                        <div className="overflow-x-auto">
                            <table className="w-full text-right text-xs">
                                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-700 whitespace-nowrap">
                                    <tr>
                                        <th className="px-5 py-3">{language === 'ar' ? 'التاريخ والوقت' : 'Date'}</th>
                                        <th className="px-5 py-3">{language === 'ar' ? 'المتوقع' : 'Expected'}</th>
                                        <th className="px-5 py-3">{language === 'ar' ? 'الفعلي' : 'Actual'}</th>
                                        <th className="px-5 py-3">{language === 'ar' ? 'الفارق' : 'Diff'}</th>
                                        <th className="px-5 py-3">{language === 'ar' ? 'المتبقي لغداً' : 'Next Float'}</th>
                                        <th className="px-5 py-3">{language === 'ar' ? 'الحالة' : 'Status'}</th>
                                        <th className="px-5 py-3">{language === 'ar' ? 'المسؤول' : 'User'}</th>
                                        <th className="px-5 py-3 text-center">{language === 'ar' ? 'إجراءات' : 'Actions'}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {branchClosingReports && branchClosingReports.length > 0 ? (
                                        branchClosingReports.map((r) => (
                                            <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors whitespace-nowrap">
                                                <td className="px-5 py-3 font-mono text-slate-600 dark:text-slate-300">{r.date}</td>
                                                <td className="px-5 py-3 font-bold text-slate-800 dark:text-slate-200">{r.expectedCash.toLocaleString('en-US')} {t('egp')}</td>
                                                <td className="px-5 py-3 font-bold text-rose-600 dark:text-rose-300">{r.actualCash.toLocaleString('en-US')} {t('egp')}</td>
                                                <td className={`px-5 py-3 font-bold ${r.difference === 0 ? 'text-emerald-600 dark:text-emerald-400' : r.difference < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-primary-600 dark:text-primary-400'}`}>
                                                    {r.difference > 0 ? '+' : ''}{r.difference.toLocaleString('en-US')} {t('egp')}
                                                </td>
                                                <td className="px-5 py-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                                    {typeof r.retainedInDrawer === 'number' ? `${r.retainedInDrawer.toLocaleString('en-US')} ${t('egp')}` : '—'}
                                                </td>
                                                <td className="px-5 py-3">
                                                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                                                        r.status === 'matched' ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/30' :
                                                        r.status === 'shortage' ? 'bg-rose-950 text-rose-300 border border-rose-500/30' :
                                                        'bg-primary-950 text-primary-300 border border-primary-500/30'
                                                    }`}>
                                                        {t(r.status)}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-3 text-slate-400">{r.performedBy}</td>
                                                <td className="px-5 py-3 text-center">
                                                    <div className="inline-flex items-center justify-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => setViewedHistoryReport(r)}
                                                            className="px-2.5 py-1 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/30 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                                            title="عرض تفاصيل تقرير الإقفال"
                                                        >
                                                            <Eye size={13} />
                                                            <span>عرض</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                printClosingReportThermal(
                                                                    {
                                                                        openingBalance: r.openingBalance || 0,
                                                                        cashSales: r.cashSales || 0,
                                                                        deposits: r.deposits || 0,
                                                                        withdrawals: r.withdrawals || 0,
                                                                        totalExpenses: r.totalExpenses || 0,
                                                                        expectedCash: r.expectedCash || 0,
                                                                        walletSales: r.walletSales || 0,
                                                                        cardSales: r.cardSales || 0,
                                                                        creditSales: r.creditSales || 0,
                                                                        includeDebts: true,
                                                                        totalClosingAmount: r.totalClosingAmount || 0,
                                                                        actualCash: r.actualCash || 0,
                                                                        difference: r.difference || 0,
                                                                        status: r.status || '',
                                                                        retainedInDrawer: r.retainedInDrawer,
                                                                        transferredToSafe: r.transferredToSafe,
                                                                        cashierName: r.performedBy,
                                                                    },
                                                                    {
                                                                        shopName: state.settings.shopName,
                                                                        phone: state.settings.phone,
                                                                        address: state.settings.address,
                                                                    },
                                                                    currentUser?.name
                                                                );
                                                            }}
                                                            className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                                            title="طباعة تقرير الإقفال"
                                                        >
                                                            <Printer size={12} />
                                                            <span>طباعة</span>
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={8} className="px-5 py-8 text-center text-slate-500">
                                                {language === 'ar' ? 'لا توجد تقارير إقفال سابقة بعد.' : 'No closing reports yet.'}
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </Card>
                </div>
            )}

            {closingViewTab === 'movements' && (
                <div className="animate-fade-in">
                    <DrawerMovementsPage />
                </div>
            )}

            {/* نافذة سحب وإيداع الدرج */}
            {showMovementForm && (
                <ModalShell
                    title={movementType === 'deposit' ? 'تسجيل إيداع بالدرج' : `تسجيل سحب من ${movementChannel === 'drawer' ? 'الدرج' : movementChannel === 'wallet' ? 'المحفظة' : 'إنستاباي / بنكي'}`}
                    onClose={() => { setShowMovementForm(false); setFormError(''); }}
                    maxWidth="max-w-md"
                >
                    <form onSubmit={handleAddMovement} className="space-y-4 text-xs" dir="rtl">
                        {movementType === 'withdrawal' && (
                            <div className="space-y-2">
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">جهة السحب</label>
                                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                                    {([
                                        ['drawer', 'الدرج'],
                                        ['wallet', 'المحفظة'],
                                        ['instapay', 'إنستاباي / بنكي'],
                                    ] as const).map(([ch, lbl]) => (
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
                                            {lbl}
                                        </button>
                                    ))}
                                </div>
                                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[11px]">
                                    <span className="text-slate-500 dark:text-slate-400 font-semibold">
                                        المتاح للسحب في {movementChannel === 'drawer' ? 'الدرج' : movementChannel === 'wallet' ? 'المحفظة' : 'إنستاباي / بنكي'}:
                                    </span>
                                    <strong className="font-mono font-bold text-emerald-600 dark:text-emerald-400" dir="ltr">
                                        {Math.max(0, movementChannel === 'drawer' ? expectedCash : movementChannel === 'wallet' ? walletTotal : cardTotal).toLocaleString('en-US')} ج.م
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
                                {[50, 100, 200, 500, 1000].map(val => (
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

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">السبب أو البيان</label>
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
                                onClick={() => { setShowMovementForm(false); setFormError(''); }}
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

            {/* نافذة كشف حساب الوردية بالتفاصيل مع إمكانية الطباعة */}
            {showStatementModal && (
                <ModalShell
                    title={language === 'ar' ? `كشف حساب الوردية التفصيلي — ${activeBranch?.name || state.settings.shopName || 'Flare One'}` : 'Detailed Shift Account Statement'}
                    onClose={() => setShowStatementModal(false)}
                    maxWidth="max-w-4xl"
                >
                    <div className="space-y-4" dir={language === 'ar' ? 'rtl' : 'ltr'}>
                        {/* المنطقة القابلة للطباعة */}
                        <div
                            id="printable-shift-statement"
                            className="printable-area p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 space-y-5 text-slate-900 dark:text-slate-100"
                        >
                            {/* ترويسة الكشف */}
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-slate-300 dark:border-slate-700 pb-3">
                                <div>
                                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                                        {language === 'ar' ? 'كشف حساب الوردية والدرج التفصيلي' : 'Detailed Shift Account Statement'} — {activeBranch?.name || state.settings.shopName || 'Flare One'}
                                    </h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        {language === 'ar' ? 'الكاشير:' : 'Cashier:'} <strong className="text-slate-800 dark:text-slate-200">{currentUser?.name || currentUser?.username || '—'}</strong> • {language === 'ar' ? 'التاريخ:' : 'Date:'} <span className="font-mono">{today}</span> • {language === 'ar' ? 'وقت الطباعة:' : 'Time:'} <span className="font-mono">{new Date().toLocaleTimeString(language === 'ar' ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
                                    </p>
                                </div>
                                <div className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-black font-mono">
                                    {language === 'ar' ? 'المتوقع بالدرج:' : 'Expected Cash:'} {expectedCash.toLocaleString('en-US')} {t('egp')}
                                </div>
                            </div>

                            {/* 1. تفاصيل فواتير الوردية */}
                            <div>
                                <h4 className="text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-2">
                                    {language === 'ar' ? `أولاً: فواتير الوردية الحالية (${todayInvoices.length} فاتورة)` : `1. Shift Invoices (${todayInvoices.length})`}
                                </h4>
                                <div className="overflow-x-auto max-h-56 overflow-y-auto">
                                    <table className="w-full text-xs border-collapse border border-slate-300 dark:border-slate-700">
                                        <thead>
                                            <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                                                <th className="p-2 border border-slate-300 dark:border-slate-700 text-right">#</th>
                                                <th className="p-2 border border-slate-300 dark:border-slate-700 text-right">{language === 'ar' ? 'العميل' : 'Customer'}</th>
                                                <th className="p-2 border border-slate-300 dark:border-slate-700 text-center">{language === 'ar' ? 'طريقة الدفع' : 'Payment'}</th>
                                                <th className="p-2 border border-slate-300 dark:border-slate-700 text-center">{language === 'ar' ? 'الوقت' : 'Time'}</th>
                                                <th className="p-2 border border-slate-300 dark:border-slate-700 text-center">{language === 'ar' ? 'الإجمالي' : 'Total'}</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {todayInvoices.length === 0 ? (
                                                <tr>
                                                    <td colSpan={5} className="p-4 text-center text-slate-400 border border-slate-300 dark:border-slate-700">
                                                        {language === 'ar' ? 'لا توجد فواتير مسجلة في الوردية الحالية' : 'No invoices in current shift'}
                                                    </td>
                                                </tr>
                                            ) : (
                                                todayInvoices.map((inv) => (
                                                    <tr key={inv.id} className="odd:bg-transparent even:bg-slate-50/70 dark:even:bg-slate-800/35">
                                                        <td className="p-2 border border-slate-300 dark:border-slate-700 font-mono font-bold">#{inv.id}</td>
                                                        <td className="p-2 border border-slate-300 dark:border-slate-700 font-bold">{inv.customerName || '—'}</td>
                                                        <td className="p-2 border border-slate-300 dark:border-slate-700 text-center">{t(inv.paymentMethod || 'cash')}</td>
                                                        <td className="p-2 border border-slate-300 dark:border-slate-700 text-center font-mono">{(inv as any).time || (inv.timestamp ? new Date(inv.timestamp).toLocaleTimeString(language === 'ar' ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit', hour12: true }) : inv.date?.includes('T') ? new Date(inv.date).toLocaleTimeString(language === 'ar' ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit', hour12: true }) : '—')}</td>
                                                        <td className="p-2 border border-slate-300 dark:border-slate-700 text-center font-mono font-extrabold">{Number(inv.total || 0).toLocaleString('en-US')} {t('egp')}</td>
                                                    </tr>
                                                ))
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* 2. تحصيلات مديونيات العملاء بالوردية */}
                            {todayCustomerPayments.length > 0 && (
                                <div>
                                    <h4 className="text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-2">
                                        {language === 'ar' ? `ثانياً: تحصيلات مديونيات العملاء (${todayCustomerPayments.length})` : `2. Customer Debt Collections (${todayCustomerPayments.length})`}
                                    </h4>
                                    <div className="overflow-x-auto max-h-44 overflow-y-auto">
                                        <table className="w-full text-xs border-collapse border border-slate-300 dark:border-slate-700">
                                            <thead>
                                                <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                                                    <th className="p-2 border border-slate-300 dark:border-slate-700 text-right">{language === 'ar' ? 'العميل' : 'Customer'}</th>
                                                    <th className="p-2 border border-slate-300 dark:border-slate-700 text-center">{language === 'ar' ? 'وسيلة التحصيل' : 'Method'}</th>
                                                    <th className="p-2 border border-slate-300 dark:border-slate-700 text-right">{language === 'ar' ? 'ملاحظات' : 'Notes'}</th>
                                                    <th className="p-2 border border-slate-300 dark:border-slate-700 text-center">{language === 'ar' ? 'المبلغ المحصّل' : 'Amount'}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {todayCustomerPayments.map((cp, idx) => {
                                                    const cust = (state.customers || []).find(c => c.id === cp.customerId);
                                                    return (
                                                        <tr key={cp.id || idx} className="odd:bg-transparent even:bg-slate-50/70 dark:even:bg-slate-800/35">
                                                            <td className="p-2 border border-slate-300 dark:border-slate-700 font-bold">{cust?.name || (cp as any).customerName || `#${cp.customerId}`}</td>
                                                            <td className="p-2 border border-slate-300 dark:border-slate-700 text-center">{t(cp.paymentMethod || 'cash')}</td>
                                                            <td className="p-2 border border-slate-300 dark:border-slate-700">{cp.notes || '—'}</td>
                                                            <td className="p-2 border border-slate-300 dark:border-slate-700 text-center font-mono font-bold text-emerald-700 dark:text-emerald-400" dir="ltr">+{Number(cp.amount || 0).toLocaleString('en-US')} {t('egp')}</td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}

                            {/* 3. أجور ورواتب وعمولات وسلف الموظفين بالوردية */}
                            {(drawerState.shiftStaffPayments || []).length > 0 && (
                                <div>
                                    <h4 className="text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-2">
                                        {language === 'ar' ? `أجور ورواتب وسلف الموظفين (${drawerState.shiftStaffPayments.length})` : `Staff Wages, Commissions & Advances (${drawerState.shiftStaffPayments.length})`}
                                    </h4>
                                    <div className="overflow-x-auto max-h-44 overflow-y-auto">
                                        <table className="w-full text-xs border-collapse border border-slate-300 dark:border-slate-700">
                                            <thead>
                                                <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                                                    <th className="p-2 border border-slate-300 dark:border-slate-700 text-right">{language === 'ar' ? 'الموظف' : 'Staff'}</th>
                                                    <th className="p-2 border border-slate-300 dark:border-slate-700 text-center">{language === 'ar' ? 'النوع' : 'Type'}</th>
                                                    <th className="p-2 border border-slate-300 dark:border-slate-700 text-right">{language === 'ar' ? 'البيان' : 'Notes'}</th>
                                                    <th className="p-2 border border-slate-300 dark:border-slate-700 text-center">{language === 'ar' ? 'المبلغ' : 'Amount'}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {drawerState.shiftStaffPayments.map((sp, idx) => {
                                                    const stName = (state.staff || []).find(s => s.id === sp.staffId)?.name || (sp as any).staffName || '—';
                                                    const typeLbl = sp.type === 'advance' ? 'سلفة' : sp.type === 'salary' ? 'راتب / أجر' : sp.type === 'commission' ? 'عمولة' : sp.type === 'bonus' ? 'مكافأة' : (sp.type || 'صرف موظف');
                                                    return (
                                                        <tr key={sp.id || idx} className="odd:bg-transparent even:bg-slate-50/70 dark:even:bg-slate-800/35">
                                                            <td className="p-2 border border-slate-300 dark:border-slate-700 font-bold">{stName}</td>
                                                            <td className="p-2 border border-slate-300 dark:border-slate-700 text-center">{typeLbl}</td>
                                                            <td className="p-2 border border-slate-300 dark:border-slate-700">{sp.notes || '—'}</td>
                                                            <td className="p-2 border border-slate-300 dark:border-slate-700 text-center font-mono font-bold text-rose-700 dark:text-rose-400" dir="ltr">-{Number(sp.amount || 0).toLocaleString('en-US')} {t('egp')}</td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}

                            {/* 4. المرتجعات المسجلة بالوردية */}
                            {(drawerState.shiftReturns || []).length > 0 && (
                                <div>
                                    <h4 className="text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-2">
                                        {language === 'ar' ? `المرتجعات بالوردية (${drawerState.shiftReturns.length})` : `Shift Returns (${drawerState.shiftReturns.length})`}
                                    </h4>
                                    <div className="overflow-x-auto max-h-44 overflow-y-auto">
                                        <table className="w-full text-xs border-collapse border border-slate-300 dark:border-slate-700">
                                            <thead>
                                                <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                                                    <th className="p-2 border border-slate-300 dark:border-slate-700 text-right">{language === 'ar' ? 'رقم الفاتورة' : 'Invoice #'}</th>
                                                    <th className="p-2 border border-slate-300 dark:border-slate-700 text-right">{language === 'ar' ? 'العميل' : 'Customer'}</th>
                                                    <th className="p-2 border border-slate-300 dark:border-slate-700 text-right">{language === 'ar' ? 'سبب الإرجاع' : 'Reason'}</th>
                                                    <th className="p-2 border border-slate-300 dark:border-slate-700 text-center">{language === 'ar' ? 'المبلغ المسترد' : 'Refunded'}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {drawerState.shiftReturns.map((ret, idx) => (
                                                    <tr key={ret.id || idx} className="odd:bg-transparent even:bg-slate-50/70 dark:even:bg-slate-800/35">
                                                        <td className="p-2 border border-slate-300 dark:border-slate-700 font-mono font-bold">#{ret.invoiceId}</td>
                                                        <td className="p-2 border border-slate-300 dark:border-slate-700 font-bold">{ret.customerName || '—'}</td>
                                                        <td className="p-2 border border-slate-300 dark:border-slate-700">{ret.reason || '—'}</td>
                                                        <td className="p-2 border border-slate-300 dark:border-slate-700 text-center font-mono font-bold text-rose-700 dark:text-rose-400" dir="ltr">-{Number(ret.refundAmount ?? ret.total ?? 0).toLocaleString('en-US')} {t('egp')}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}

                            {/* 5. المصروفات النقدية وحركات الدرج اليدوية */}
                            {(todayExpenses.length > 0 || todayMovements.length > 0) && (
                                <div>
                                    <h4 className="text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-2">
                                        {language === 'ar' ? `المصروفات النقدية وحركات الدرج (${todayExpenses.length + todayMovements.length})` : 'Cash Expenses & Drawer Movements'}
                                    </h4>
                                    <div className="overflow-x-auto max-h-48 overflow-y-auto">
                                        <table className="w-full text-xs border-collapse border border-slate-300 dark:border-slate-700">
                                            <thead>
                                                <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                                                    <th className="p-2 border border-slate-300 dark:border-slate-700 text-right">{language === 'ar' ? 'النوع' : 'Type'}</th>
                                                    <th className="p-2 border border-slate-300 dark:border-slate-700 text-right">{language === 'ar' ? 'البيان / السبب' : 'Details'}</th>
                                                    <th className="p-2 border border-slate-300 dark:border-slate-700 text-center">{language === 'ar' ? 'المبلغ' : 'Amount'}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {todayExpenses.map((ex) => (
                                                    <tr key={`exp-${ex.id}`} className="odd:bg-transparent even:bg-slate-50/70 dark:even:bg-slate-800/35">
                                                        <td className="p-2 border border-slate-300 dark:border-slate-700 font-bold text-rose-600 dark:text-rose-400">{language === 'ar' ? 'مصروف نقدي' : 'Cash Expense'}</td>
                                                        <td className="p-2 border border-slate-300 dark:border-slate-700">{ex.title}{ex.description ? ` — ${ex.description}` : ''}</td>
                                                        <td className="p-2 border border-slate-300 dark:border-slate-700 text-center font-mono font-bold text-rose-600 dark:text-rose-400" dir="ltr">-{Number(ex.amount || 0).toLocaleString('en-US')} {t('egp')}</td>
                                                    </tr>
                                                ))}
                                                {todayMovements.map((mv) => (
                                                    <tr key={`mv-${mv.id}`} className="odd:bg-transparent even:bg-slate-50/70 dark:even:bg-slate-800/35">
                                                        <td className={`p-2 border border-slate-300 dark:border-slate-700 font-bold ${mv.type === 'deposit' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                                            {mv.type === 'deposit' ? (language === 'ar' ? 'إيداع بالدرج' : 'Deposit') : (language === 'ar' ? 'سحب من الدرج' : 'Withdrawal')}
                                                        </td>
                                                        <td className="p-2 border border-slate-300 dark:border-slate-700">{mv.reason || '—'}</td>
                                                        <td className={`p-2 border border-slate-300 dark:border-slate-700 text-center font-mono font-bold ${mv.type === 'deposit' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`} dir="ltr">
                                                            {mv.type === 'deposit' ? '+' : '-'}{Number(mv.amount || 0).toLocaleString('en-US')} {t('egp')}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}

                            {/* 6. الملخص النهائي الشامل في آخر كشف الحساب */}
                            <div className="pt-2 border-t-2 border-slate-300 dark:border-slate-700">
                                <h4 className="text-xs font-black text-slate-900 dark:text-white mb-2">
                                    {language === 'ar' ? 'الملخص النهائي الشامل لحساب الوردية والدرج' : 'Final Shift Account & Drawer Summary'}
                                </h4>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-xs border-collapse border border-slate-300 dark:border-slate-700">
                                        <thead>
                                            <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                                                <th className="p-2.5 text-right border border-slate-300 dark:border-slate-700 font-extrabold">{language === 'ar' ? 'البند المحاسبي' : 'Account Item'}</th>
                                                <th className="p-2.5 text-center border border-slate-300 dark:border-slate-700 font-extrabold w-44">{language === 'ar' ? 'المبلغ' : 'Amount'}</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            <tr>
                                                <td className="p-2 border border-slate-300 dark:border-slate-700 font-bold">{language === 'ar' ? 'الرصيد الافتتاحي للدرج' : 'Opening Drawer Balance'}</td>
                                                <td className="p-2 text-center border border-slate-300 dark:border-slate-700 font-mono font-bold">{baseOpeningBalance.toLocaleString('en-US')} {t('egp')}</td>
                                            </tr>
                                            <tr className="bg-slate-50/70 dark:bg-slate-800/35">
                                                <td className="p-2 border border-slate-300 dark:border-slate-700 font-bold text-emerald-700 dark:text-emerald-400">{language === 'ar' ? '(+) مبيعات الكاش وتحصيلات العملاء نقداً' : '(+) Cash Sales & Collections'}</td>
                                                <td className="p-2 text-center border border-slate-300 dark:border-slate-700 font-mono font-bold text-emerald-700 dark:text-emerald-400" dir="ltr">+{cashSales.toLocaleString('en-US')} {t('egp')}</td>
                                            </tr>
                                            <tr>
                                                <td className="p-2 border border-slate-300 dark:border-slate-700 font-bold text-emerald-700 dark:text-emerald-400">{language === 'ar' ? '(+) إيداعات الدرج اليدوية' : '(+) Manual Deposits'}</td>
                                                <td className="p-2 text-center border border-slate-300 dark:border-slate-700 font-mono font-bold text-emerald-700 dark:text-emerald-400" dir="ltr">+{deposits.toLocaleString('en-US')} {t('egp')}</td>
                                            </tr>
                                            <tr className="bg-slate-50/70 dark:bg-slate-800/35">
                                                <td className="p-2 border border-slate-300 dark:border-slate-700 font-bold text-rose-700 dark:text-rose-400">{language === 'ar' ? '(−) المصروفات النقدية من الدرج' : '(−) Cash Expenses'}</td>
                                                <td className="p-2 text-center border border-slate-300 dark:border-slate-700 font-mono font-bold text-rose-700 dark:text-rose-400" dir="ltr">-{totalExpensesAmount.toLocaleString('en-US')} {t('egp')}</td>
                                            </tr>
                                            <tr>
                                                <td className="p-2 border border-slate-300 dark:border-slate-700 font-bold text-rose-700 dark:text-rose-400">{language === 'ar' ? '(−) أجور ورواتب وسلف الموظفين (نقداً من الدرج)' : '(−) Staff Wages & Advances (Cash)'}</td>
                                                <td className="p-2 text-center border border-slate-300 dark:border-slate-700 font-mono font-bold text-rose-700 dark:text-rose-400" dir="ltr">-{staffCashPayouts.toLocaleString('en-US')} {t('egp')}</td>
                                            </tr>
                                            <tr className="bg-slate-50/70 dark:bg-slate-800/35">
                                                <td className="p-2 border border-slate-300 dark:border-slate-700 font-bold text-rose-700 dark:text-rose-400">{language === 'ar' ? '(−) المرتجعات النقدية' : '(−) Cash Refunds'}</td>
                                                <td className="p-2 text-center border border-slate-300 dark:border-slate-700 font-mono font-bold text-rose-700 dark:text-rose-400" dir="ltr">-{cashRefunds.toLocaleString('en-US')} {t('egp')}</td>
                                            </tr>
                                            <tr>
                                                <td className="p-2 border border-slate-300 dark:border-slate-700 font-bold text-rose-700 dark:text-rose-400">{language === 'ar' ? '(−) سحوبات الدرج اليدوية' : '(−) Manual Withdrawals'}</td>
                                                <td className="p-2 text-center border border-slate-300 dark:border-slate-700 font-mono font-bold text-rose-700 dark:text-rose-400" dir="ltr">-{withdrawals.toLocaleString('en-US')} {t('egp')}</td>
                                            </tr>
                                            <tr className="bg-emerald-50 dark:bg-emerald-950/40 font-black">
                                                <td className="p-2.5 border border-slate-300 dark:border-slate-700 text-emerald-800 dark:text-emerald-300">{language === 'ar' ? '(=) صافي الكاش المتوقع في الدرج حالياً' : '(=) Net Expected Cash in Drawer'}</td>
                                                <td className="p-2.5 text-center border border-slate-300 dark:border-slate-700 font-mono text-sm text-emerald-800 dark:text-emerald-300">{expectedCash.toLocaleString('en-US')} {t('egp')}</td>
                                            </tr>
                                            <tr>
                                                <td className="p-2 border border-slate-300 dark:border-slate-700 text-sky-700 dark:text-sky-400 font-bold">{language === 'ar' ? 'تحصيلات إنستاباي وفيزا (خارج الدرج)' : 'InstaPay & Visa'}</td>
                                                <td className="p-2 text-center border border-slate-300 dark:border-slate-700 font-mono font-bold text-sky-700 dark:text-sky-400">{cardTotal.toLocaleString('en-US')} {t('egp')}</td>
                                            </tr>
                                            <tr className="bg-slate-50/70 dark:bg-slate-800/35">
                                                <td className="p-2 border border-slate-300 dark:border-slate-700 text-amber-700 dark:text-amber-400 font-bold">{language === 'ar' ? 'تحصيلات المحافظ الإلكترونية (خارج الدرج)' : 'E-Wallets'}</td>
                                                <td className="p-2 text-center border border-slate-300 dark:border-slate-700 font-mono font-bold text-amber-700 dark:text-amber-400">{walletTotal.toLocaleString('en-US')} {t('egp')}</td>
                                            </tr>
                                            <tr>
                                                <td className="p-2 border border-slate-300 dark:border-slate-700 text-violet-700 dark:text-violet-400 font-bold">{language === 'ar' ? 'مبيعات آجلة جديدة بالوردية (على الحساب)' : 'New Credit Sales (Shift)'}</td>
                                                <td className="p-2 text-center border border-slate-300 dark:border-slate-700 font-mono font-bold text-violet-700 dark:text-violet-400">{todayCreditSales.toLocaleString('en-US')} {t('egp')}</td>
                                            </tr>
                                            <tr className="bg-slate-50/70 dark:bg-slate-800/35">
                                                <td className="p-2 border border-slate-300 dark:border-slate-700 font-bold">{language === 'ar' ? 'إجمالي مديونيات العملاء القائمة بالنظام' : 'Total Outstanding Customer Debts'}</td>
                                                <td className="p-2 text-center border border-slate-300 dark:border-slate-700 font-mono font-bold">{totalAllCustomersDebt.toLocaleString('en-US')} {t('egp')}</td>
                                            </tr>
                                            <tr className="bg-slate-100 dark:bg-slate-800 font-black">
                                                <td className="p-2.5 border border-slate-300 dark:border-slate-700">{language === 'ar' ? 'إجمالي مبيعات الوردية الكلي' : 'Total Shift Sales'}</td>
                                                <td className="p-2.5 text-center border border-slate-300 dark:border-slate-700 font-mono text-sm">{totalSales.toLocaleString('en-US')} {t('egp')}</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>

                        {/* أزرار الطباعة والتصدير والإغلاق */}
                        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                            <button
                                type="button"
                                onClick={() => setShowStatementModal(false)}
                                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
                            >
                                {language === 'ar' ? 'إغلاق' : 'Close'}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    const headers = language === 'ar'
                                        ? ['القسم', 'المرجع / الطرف', 'التفاصيل / الوسيلة', 'الوقت / النوع', 'المبلغ (ج.م)']
                                        : ['Section', 'Reference / Party', 'Details / Method', 'Time / Type', 'Amount'];
                                    const rows: (string | number)[][] = [];

                                    todayInvoices.forEach(inv => {
                                        const tm = (inv as any).time || (inv.timestamp ? new Date(inv.timestamp).toLocaleTimeString(language === 'ar' ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit', hour12: true }) : '—');
                                        rows.push([
                                            language === 'ar' ? 'فاتورة مبيعات' : 'Sales Invoice',
                                            `#${inv.id} — ${inv.customerName || '—'}`,
                                            t(inv.paymentMethod || 'cash'),
                                            tm,
                                            Number(inv.total || 0),
                                        ]);
                                    });
                                    todayCustomerPayments.forEach(cp => {
                                        const cust = (state.customers || []).find(c => c.id === cp.customerId);
                                        rows.push([
                                            language === 'ar' ? 'تحصيل مديونية عميل' : 'Customer Debt Collection',
                                            cust?.name || (cp as any).customerName || `#${cp.customerId}`,
                                            cp.notes || t(cp.paymentMethod || 'cash'),
                                            t(cp.paymentMethod || 'cash'),
                                            Number(cp.amount || 0),
                                        ]);
                                    });
                                    (drawerState.shiftStaffPayments || []).forEach(sp => {
                                        const stName = (state.staff || []).find(s => s.id === sp.staffId)?.name || (sp as any).staffName || '—';
                                        const typeLbl = sp.type === 'advance' ? 'سلفة' : sp.type === 'salary' ? 'راتب / أجر' : sp.type === 'commission' ? 'عمولة' : sp.type === 'bonus' ? 'مكافأة' : (sp.type || 'صرف موظف');
                                        rows.push([
                                            language === 'ar' ? 'أجور وسلف الموظفين' : 'Staff Payroll / Advance',
                                            stName,
                                            sp.notes || '—',
                                            typeLbl,
                                            -Number(sp.amount || 0),
                                        ]);
                                    });
                                    (drawerState.shiftReturns || []).forEach(ret => {
                                        rows.push([
                                            language === 'ar' ? 'مرتجع فاتورة' : 'Return',
                                            `#${ret.invoiceId} — ${ret.customerName || '—'}`,
                                            ret.reason || '—',
                                            language === 'ar' ? 'استرداد' : 'Refund',
                                            -Number(ret.refundAmount ?? ret.total ?? 0),
                                        ]);
                                    });
                                    todayExpenses.forEach(ex => {
                                        rows.push([
                                            language === 'ar' ? 'مصروف نقدي' : 'Cash Expense',
                                            ex.title || '—',
                                            ex.description || '—',
                                            language === 'ar' ? 'مصروف' : 'Expense',
                                            -Number(ex.amount || 0),
                                        ]);
                                    });
                                    todayMovements.forEach(mv => {
                                        const mvTime = mv.timestamp ? new Date(mv.timestamp).toLocaleTimeString(language === 'ar' ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit', hour12: true }) : '—';
                                        rows.push([
                                            mv.type === 'deposit' ? (language === 'ar' ? 'إيداع بالدرج' : 'Drawer Deposit') : (language === 'ar' ? 'سحب من الدرج' : 'Drawer Withdrawal'),
                                            mv.user || '—',
                                            mv.reason || '—',
                                            mvTime,
                                            mv.type === 'deposit' ? Number(mv.amount || 0) : -Number(mv.amount || 0),
                                        ]);
                                    });

                                    rows.push(['', '', '', '', '']);
                                    rows.push([language === 'ar' ? 'الملخص النهائي' : 'Final Summary', language === 'ar' ? 'الرصيد الافتتاحي للدرج' : 'Opening Drawer Balance', '', '', baseOpeningBalance]);
                                    rows.push([language === 'ar' ? 'الملخص النهائي' : 'Final Summary', language === 'ar' ? '(+) مبيعات الكاش وتحصيلات العملاء نقداً' : '(+) Cash Sales & Collections', '', '', cashSales]);
                                    rows.push([language === 'ar' ? 'الملخص النهائي' : 'Final Summary', language === 'ar' ? '(+) إيداعات الدرج اليدوية' : '(+) Manual Deposits', '', '', deposits]);
                                    rows.push([language === 'ar' ? 'الملخص النهائي' : 'Final Summary', language === 'ar' ? '(−) المصروفات النقدية من الدرج' : '(-) Cash Expenses', '', '', -totalExpensesAmount]);
                                    rows.push([language === 'ar' ? 'الملخص النهائي' : 'Final Summary', language === 'ar' ? '(−) أجور ورواتب وسلف الموظفين (نقداً)' : '(-) Staff Cash Payouts', '', '', -staffCashPayouts]);
                                    rows.push([language === 'ar' ? 'الملخص النهائي' : 'Final Summary', language === 'ar' ? '(−) المرتجعات النقدية' : '(-) Cash Refunds', '', '', -cashRefunds]);
                                    rows.push([language === 'ar' ? 'الملخص النهائي' : 'Final Summary', language === 'ar' ? '(−) سحوبات الدرج اليدوية' : '(-) Manual Withdrawals', '', '', -withdrawals]);
                                    rows.push([language === 'ar' ? 'الملخص النهائي' : 'Final Summary', language === 'ar' ? '(=) صافي الكاش المتوقع في الدرج حالياً' : '(=) Expected Cash in Drawer', '', '', expectedCash]);
                                    rows.push([language === 'ar' ? 'الملخص النهائي' : 'Final Summary', language === 'ar' ? 'تحصيلات إنستاباي وفيزا (خارج الدرج)' : 'InstaPay & Visa', '', '', cardTotal]);
                                    rows.push([language === 'ar' ? 'الملخص النهائي' : 'Final Summary', language === 'ar' ? 'تحصيلات المحافظ الإلكترونية (خارج الدرج)' : 'E-Wallets', '', '', walletTotal]);
                                    rows.push([language === 'ar' ? 'الملخص النهائي' : 'Final Summary', language === 'ar' ? 'مبيعات آجلة جديدة بالوردية' : 'New Credit Sales', '', '', todayCreditSales]);
                                    rows.push([language === 'ar' ? 'الملخص النهائي' : 'Final Summary', language === 'ar' ? 'إجمالي مديونيات العملاء القائمة' : 'Total Outstanding Debts', '', '', totalAllCustomersDebt]);
                                    rows.push([language === 'ar' ? 'الملخص النهائي' : 'Final Summary', language === 'ar' ? 'إجمالي مبيعات الوردية الكلي' : 'Total Shift Sales', '', '', totalSales]);

                                    exportToCSV(`كشف_حساب_الوردية_${today}`, headers, rows);
                                    addToast(language === 'ar' ? 'تم تصدير كشف حساب الوردية بصيغة Excel بنجاح' : 'Shift statement exported to Excel', 'success');
                                }}
                                className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
                            >
                                <Download size={15} />
                                <span>{language === 'ar' ? 'تصدير Excel' : 'Export Excel'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() =>
                                    printReportElement(
                                        'printable-shift-statement',
                                        language === 'ar' ? `كشف حساب الوردية — ${today}` : `Shift Statement - ${today}`,
                                        { pageSize: 'A4', rtl: language === 'ar' }
                                    )
                                }
                                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
                            >
                                <Printer size={15} />
                                <span>{language === 'ar' ? 'طباعة كشف الحساب' : 'Print Statement'}</span>
                            </button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* نافذة عرض تفاصيل تقرير إقفال سابق */}
            {viewedHistoryReport && (
                <ModalShell
                    title={`تفاصيل تقرير الإقفال — ${viewedHistoryReport.date}`}
                    onClose={() => setViewedHistoryReport(null)}
                    maxWidth="max-w-xl"
                >
                    <div className="space-y-4 text-right" dir="rtl">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold block">المتوقع بالدرج</span>
                                <span className="text-sm font-black font-mono text-slate-900 dark:text-white">{Number(viewedHistoryReport.expectedCash || 0).toLocaleString('en-US')} {t('egp')}</span>
                            </div>
                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold block">الفعلي المستلم</span>
                                <span className="text-sm font-black font-mono text-amber-600 dark:text-amber-400">{Number(viewedHistoryReport.actualCash || 0).toLocaleString('en-US')} {t('egp')}</span>
                            </div>
                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold block">الفارق</span>
                                <span className={`text-sm font-black font-mono ${viewedHistoryReport.difference === 0 ? 'text-emerald-600 dark:text-emerald-400' : viewedHistoryReport.difference < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-sky-600 dark:text-sky-400'}`} dir="ltr">
                                    {viewedHistoryReport.difference > 0 ? '+' : ''}{Number(viewedHistoryReport.difference || 0).toLocaleString('en-US')} {t('egp')}
                                </span>
                            </div>
                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold block">التقفيل الشامل</span>
                                <span className="text-sm font-black font-mono text-emerald-600 dark:text-emerald-400">{Number(viewedHistoryReport.totalClosingAmount || 0).toLocaleString('en-US')} {t('egp')}</span>
                            </div>
                        </div>

                        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                            <table className="w-full text-xs">
                                <tbody>
                                    <tr>
                                        <td className="px-3 py-2 font-bold text-slate-600 dark:text-slate-300">الكاشير المسؤول</td>
                                        <td className="px-3 py-2 font-extrabold text-left text-slate-900 dark:text-white">{viewedHistoryReport.performedBy || '—'}</td>
                                    </tr>
                                    <tr>
                                        <td className="px-3 py-2 font-bold text-slate-600 dark:text-slate-300">الرصيد الافتتاحي</td>
                                        <td className="px-3 py-2 font-mono font-bold text-left">{Number(viewedHistoryReport.openingBalance || 0).toLocaleString('en-US')} {t('egp')}</td>
                                    </tr>
                                    <tr>
                                        <td className="px-3 py-2 font-bold text-slate-600 dark:text-slate-300">إجمالي الإيرادات النقدية</td>
                                        <td className="px-3 py-2 font-mono font-bold text-left text-emerald-600 dark:text-emerald-400" dir="ltr">+{Number(viewedHistoryReport.cashSales || 0).toLocaleString('en-US')} {t('egp')}</td>
                                    </tr>
                                    <tr>
                                        <td className="px-3 py-2 font-bold text-slate-600 dark:text-slate-300">إيداعات الدرج</td>
                                        <td className="px-3 py-2 font-mono font-bold text-left text-emerald-600 dark:text-emerald-400" dir="ltr">+{Number(viewedHistoryReport.deposits || 0).toLocaleString('en-US')} {t('egp')}</td>
                                    </tr>
                                    <tr>
                                        <td className="px-3 py-2 font-bold text-slate-600 dark:text-slate-300">مسحوبات الدرج</td>
                                        <td className="px-3 py-2 font-mono font-bold text-left text-rose-600 dark:text-rose-400" dir="ltr">-{Number(viewedHistoryReport.withdrawals || 0).toLocaleString('en-US')} {t('egp')}</td>
                                    </tr>
                                    <tr>
                                        <td className="px-3 py-2 font-bold text-slate-600 dark:text-slate-300">المصروفات النقدية</td>
                                        <td className="px-3 py-2 font-mono font-bold text-left text-rose-600 dark:text-rose-400" dir="ltr">-{Number(viewedHistoryReport.totalExpenses || 0).toLocaleString('en-US')} {t('egp')}</td>
                                    </tr>
                                    <tr>
                                        <td className="px-3 py-2 font-bold text-slate-600 dark:text-slate-300">رصيد المحافظ الإلكترونية</td>
                                        <td className="px-3 py-2 font-mono font-bold text-left text-amber-600 dark:text-amber-400">{Number(viewedHistoryReport.walletSales || 0).toLocaleString('en-US')} {t('egp')}</td>
                                    </tr>
                                    <tr>
                                        <td className="px-3 py-2 font-bold text-slate-600 dark:text-slate-300">رصيد البطاقات (فيزا / إنستاباي)</td>
                                        <td className="px-3 py-2 font-mono font-bold text-left text-sky-600 dark:text-sky-400">{Number(viewedHistoryReport.cardSales || 0).toLocaleString('en-US')} {t('egp')}</td>
                                    </tr>
                                    <tr>
                                        <td className="px-3 py-2 font-bold text-slate-600 dark:text-slate-300">المديونيات</td>
                                        <td className="px-3 py-2 font-mono font-bold text-left">{Number(viewedHistoryReport.creditSales || 0).toLocaleString('en-US')} {t('egp')}</td>
                                    </tr>
                                    <tr>
                                        <td className="px-3 py-2 font-bold text-slate-600 dark:text-slate-300">المتبقي بالدرج للوردية القادمة</td>
                                        <td className="px-3 py-2 font-mono font-black text-left text-emerald-600 dark:text-emerald-400">{Number(viewedHistoryReport.retainedInDrawer ?? viewedHistoryReport.expectedCash ?? 0).toLocaleString('en-US')} {t('egp')}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>

                        {viewedHistoryReport.notes && (
                            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/50 text-xs text-amber-900 dark:text-amber-200">
                                <strong>ملاحظات:</strong> {viewedHistoryReport.notes}
                            </div>
                        )}

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700/70">
                            <button
                                type="button"
                                onClick={() => setViewedHistoryReport(null)}
                                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
                            >
                                إغلاق
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    const r = viewedHistoryReport;
                                    printClosingReportA4Pdf(
                                        {
                                            reportId: r.id,
                                            date: r.date,
                                            branchName: activeBranch?.name,
                                            openingBalance: r.openingBalance || 0,
                                            cashSales: r.cashSales || 0,
                                            deposits: r.deposits || 0,
                                            withdrawals: r.withdrawals || 0,
                                            totalExpenses: r.totalExpenses || 0,
                                            expectedCash: r.expectedCash || 0,
                                            walletSales: r.walletSales || 0,
                                            cardSales: r.cardSales || 0,
                                            creditSales: r.creditSales || 0,
                                            includeDebts: true,
                                            totalClosingAmount: r.totalClosingAmount || 0,
                                            actualCash: r.actualCash || 0,
                                            difference: r.difference || 0,
                                            status: r.status || '',
                                            retainedInDrawer: r.retainedInDrawer,
                                            transferredToSafe: r.transferredToSafe,
                                            notes: r.notes,
                                            cashierName: r.performedBy,
                                        },
                                        {
                                            shopName: state.settings.shopName,
                                            phone: state.settings.phone,
                                            address: state.settings.address,
                                        },
                                        currentUser?.name
                                    );
                                }}
                                className="px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                            >
                                <FileText size={14} />
                                <span>تقرير PDF</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    const r = viewedHistoryReport;
                                    printClosingReportThermal(
                                        {
                                            openingBalance: r.openingBalance || 0,
                                            cashSales: r.cashSales || 0,
                                            deposits: r.deposits || 0,
                                            withdrawals: r.withdrawals || 0,
                                            totalExpenses: r.totalExpenses || 0,
                                            expectedCash: r.expectedCash || 0,
                                            walletSales: r.walletSales || 0,
                                            cardSales: r.cardSales || 0,
                                            creditSales: r.creditSales || 0,
                                            includeDebts: true,
                                            totalClosingAmount: r.totalClosingAmount || 0,
                                            actualCash: r.actualCash || 0,
                                            difference: r.difference || 0,
                                            status: r.status || '',
                                            retainedInDrawer: r.retainedInDrawer,
                                            transferredToSafe: r.transferredToSafe,
                                            cashierName: r.performedBy,
                                        },
                                        {
                                            shopName: state.settings.shopName,
                                            phone: state.settings.phone,
                                            address: state.settings.address,
                                        },
                                        currentUser?.name
                                    );
                                }}
                                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                            >
                                <Printer size={14} />
                                <span>طباعة</span>
                            </button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* نافذة تأكيد إقفال الوردية الفاخرة */}
            <ConfirmModal
                isOpen={showClosingConfirm}
                title={alreadyClosedToday ? (language === 'ar' ? 'تأكيد إقفال وردية جديدة اليوم' : 'Confirm Additional Closing Today') : (language === 'ar' ? 'تأكيد إقفال الوردية اليومية' : 'Confirm Daily Shift Closing')}
                message={language === 'ar'
                    ? `${alreadyClosedToday ? 'تم تسجيل تقرير إقفال مسبقاً لهذا اليوم. هل تريد إنشاء إقفال إضافي للوردية الحالية؟\n\n' : ''}• مبيعات اليوم: ${totalSales.toLocaleString('en-US')} ج.م\n• النقدية الفعلية بالدرج: ${actualCashNum.toLocaleString('en-US')} ج.م\n• الفارق (عجز/زيادة): ${diff === 0 ? 'مطابق تماماً' : `${diff > 0 ? '+' : ''}${diff.toLocaleString('en-US')} ج.م`}\n\nهل ترغب بالتأكيد وحفظ الإقفال؟`
                    : `Confirm closing shift with actual cash: ${actualCashNum.toLocaleString('en-US')} EGP?`}
                confirmText={language === 'ar' ? 'نعم، إقفال الوردية' : 'Close Shift'}
                cancelText={t('cancel')}
                variant={diff < 0 ? 'warning' : 'primary'}
                onConfirm={executeClose}
                onCancel={() => setShowClosingConfirm(false)}
            />

            {/* نافذة تأكيد حذف حركة الدرج */}
            <ConfirmModal
                isOpen={!!movementToDelete}
                title={language === 'ar' ? 'حذف حركة درج' : 'Delete Drawer Movement'}
                message={language === 'ar' ? 'هل أنت متأكد من حذف حركة السحب/الإيداع هذه من سجل الدرج؟' : 'Are you sure you want to delete this drawer movement?'}
                confirmText={language === 'ar' ? 'نعم، احذف الحركة' : 'Delete'}
                cancelText={t('cancel')}
                variant="danger"
                onConfirm={() => {
                    if (movementToDelete) {
                        deleteDrawerMovement(movementToDelete);
                        setMovementToDelete(null);
                        addToast(language === 'ar' ? 'تم حذف حركة الدرج' : 'Movement deleted', 'info');
                    }
                }}
                onCancel={() => setMovementToDelete(null)}
            />
        </div>
    );
};
