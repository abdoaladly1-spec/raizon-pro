import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { Search, Printer, X, Check, Info, AlertCircle, RefreshCw, Plus, ShoppingCart, Filter, Tag, FileText, Smartphone, Download } from '../components/Icons';
import { Card, Button, ModalShell, EmptyState } from '../components/ui';
import { Invoice, PaymentPart, ReturnRecord } from '../types';
import { remainingRefundable, validateReturn, paidForMethod, refundedForMethod, buildReturnItems, type RemainingItem } from '../lib/returns';
import { round2 } from '../lib/payments';
import { escapeHtml } from '../lib/escapeHtml';
import { ReturnReceipt, openReturnWhatsApp } from '../components/ReturnReceipt';
import { printReceipt as printBridgeReceipt, saveReceiptPdf } from '../lib/printBridge';
import { normalizePrintDesign } from '../lib/printDesign';
import { AdminApprovalModal } from '../components/AdminApprovalModal';
import { exportToCSV } from '../lib/exportUtils';

const METHODS: PaymentPart['method'][] = ['cash', 'card', 'wallet', 'instapay'];

const statusTone = (status: ReturnRecord['status']) =>
    status === 'approved'
        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
        : status === 'cancelled'
            ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
            : status === 'pending'
                ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300';

type SortMode = 'newest' | 'oldest' | 'lowest_count' | 'highest_count' | 'lowest_price' | 'highest_price';
const SORT_KEYS: SortMode[] = ['newest', 'oldest', 'lowest_count', 'highest_count', 'lowest_price', 'highest_price'];

const REASONS_KEY = 'procashier_return_reasons';
const loadReasons = (): { reason: string; count: number }[] => {
    try { return JSON.parse(localStorage.getItem(REASONS_KEY) || '[]'); } catch { return []; }
};
const saveReasons = (list: { reason: string; count: number }[]) => {
    try { localStorage.setItem(REASONS_KEY, JSON.stringify(list)); } catch { /* ignore */ }
};

export const ReturnsPage = () => {
    const { state, t, language, createReturn, cancelReturn, addToast, formatNumber, currentUser, addAuditLog } = useApp();
    const [cancelTarget, setCancelTarget] = useState<ReturnRecord | null>(null);

    // --- نافذة موافقة المدير بالـ PIN لحماية المرتجعات ---
    const [showApprovalForReturn, setShowApprovalForReturn] = useState(false);
    const [showApprovalForCancel, setShowApprovalForCancel] = useState(false);

    // --- نافذة إضافة مرتجع ---
    const [addOpen, setAddOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [selectedUid, setSelectedUid] = useState('');
    const [quantities, setQuantities] = useState<Record<string, number>>({});
    const [parts, setParts] = useState<Record<PaymentPart['method'], number>>({ cash: 0, card: 0, wallet: 0, instapay: 0, credit: 0 });
    const [confirmed, setConfirmed] = useState(false);
    const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
    const [reason, setReason] = useState('');
    const [suggestions, setSuggestions] = useState<{ reason: string; count: number }[]>(loadReasons);
    const [suggestionToDelete, setSuggestionToDelete] = useState<string | null>(null);

    // --- سجل المرتجعات ---
    const [statusFilter, setStatusFilter] = useState<'all' | ReturnRecord['status']>('all');
    const [expanded, setExpanded] = useState('');
    const [sortMode, setSortMode] = useState<SortMode>('newest');
    const [logQuery, setLogQuery] = useState('');

    const activeLocationId = String(state.settings.currentLocationId || state.locations[0]?.id || '1');
    const invoice = useMemo(
        () => state.invoices.find(i => (i.uid === selectedUid || String(i.id) === selectedUid) && String(i.locationId || '1') === activeLocationId),
        [state.invoices, selectedUid, activeLocationId]
    );
    const remaining = useMemo(() => remainingRefundable(invoice, state.returns), [invoice, state.returns]);
    const selections = useMemo(
        () => Object.entries(quantities).map(([itemId, quantity]) => ({ itemId, quantity: Number(quantity) || 0 })),
        [quantities]
    );
    const refundParts: PaymentPart[] = METHODS
        .map(m => ({ method: m, amount: round2(Number(parts[m]) || 0) }))
        .filter(p => p.amount > 0);

    const refundPreview = useMemo(() => {
        if (!invoice) return 0;
        const its = buildReturnItems(invoice, selections, state.returns, state.items);
        return round2(its.reduce((a, i) => a + i.refundAmount, 0));
    }, [invoice, selections, state.returns, state.items]);

    const validation = useMemo(() => validateReturn({
        invoice,
        returns: state.returns,
        selections,
        refundParts,
        catalog: state.items,
    }), [invoice, state.returns, selections, refundParts, state.items]);

    // توزيع افتراضي لرد المبلغ على الطرق حسب ما دفعه العميل فعلياً
    useEffect(() => {
        if (!invoice) return;
        const refund = refundPreview;
        const next: Record<PaymentPart['method'], number> = { cash: 0, card: 0, wallet: 0, instapay: 0, credit: 0 };
        let left = refund;
        for (const m of METHODS) {
            const allowed = Math.max(0, round2(paidForMethod(invoice, m) - refundedForMethod(invoice, state.returns, m)));
            const take = Math.min(left, allowed);
            if (take > 0) {
                next[m] = round2(take);
                left = round2(round2(left) - round2(take));
            }
        }
        if (left > 0 && refund > 0) next.cash = round2(next.cash + left);
        setParts(next);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedUid, refundPreview, invoice?.uid]);

    // هاتف/اسم العميل للبحث داخل النافذة
    const customerPhones = useMemo(() => {
        const m = new Map<number, { phone: string; name: string }>();
        for (const c of state.customers || []) m.set(c.id, { phone: c.phone || '', name: c.name || '' });
        return m;
    }, [state.customers]);

    // الفواتير المعروضة في النافذة: الأحدث أولاً (10) أو نتائج البحث
    const listInvoices = useMemo(() => {
        const q = query.trim().toLowerCase();
        const pool = [...(state.invoices || [])]
            .filter(i => i.status !== 'void' && i.status !== 'held')
            .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        if (!q) return pool.slice(0, 10);
        return pool.filter(i => {
            const c = customerPhones.get(i.customerId);
            return String(i.id).includes(q) ||
                (i.uid || '').toLowerCase().includes(q) ||
                (i.customerName || '').toLowerCase().includes(q) ||
                String(i.customerId || '').includes(q) ||
                (c?.phone || '').includes(q) ||
                (c?.name || '').toLowerCase().includes(q);
        }).slice(0, 15);
    }, [state.invoices, query, customerPhones]);

    // --- إحصائيات اليوم ---
    const isToday = (ts: number) => {
        const d = new Date(ts || 0);
        const n = new Date();
        return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
    };
    const todayReturnsAll = useMemo(
        () => (state.returns || []).filter(r => !r.deleted && isToday(r.timestamp) && String(r.locationId || '1') === activeLocationId),
        [state.returns, activeLocationId]
    );
    const todayReturnsTotal = useMemo(
        () => round2(todayReturnsAll.filter(r => r.status === 'approved').reduce((a, r) => a + round2(r.refundAmount), 0)),
        [todayReturnsAll]
    );
    const totalApprovedReturns = useMemo(
        () => (state.returns || []).filter(r => !r.deleted && r.status === 'approved' && String(r.locationId || '1') === activeLocationId),
        [state.returns, activeLocationId]
    );
    const totalApprovedAmount = useMemo(
        () => round2(totalApprovedReturns.reduce((a, r) => a + round2(r.refundAmount), 0)),
        [totalApprovedReturns]
    );

    const logRows = useMemo(() => {
        const q = logQuery.trim().toLowerCase();
        let rows = (state.returns || []).filter(r => 
            String(r.locationId || '1') === activeLocationId &&
            (statusFilter === 'all' || r.status === statusFilter)
        );
        if (q) {
            rows = rows.filter(r =>
                String(r.invoiceId).includes(q) ||
                (r.customerName || '').toLowerCase().includes(q) ||
                String(r.date || '').includes(q) ||
                String(r.refundAmount).includes(q) ||
                String(r.cashRefund).includes(q) ||
                (r.status || '').toLowerCase().includes(q) ||
                (r.reason || '').toLowerCase().includes(q)
            );
        }
        const sorted = [...rows];
        const countOf = (r: ReturnRecord) => (r.items || []).reduce((a, i) => a + (Number(i.quantity) || 0), 0);
        switch (sortMode) {
            case 'oldest': sorted.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0)); break;
            case 'lowest_count': sorted.sort((a, b) => countOf(a) - countOf(b)); break;
            case 'highest_count': sorted.sort((a, b) => countOf(b) - countOf(a)); break;
            case 'lowest_price': sorted.sort((a, b) => round2(a.refundAmount) - round2(b.refundAmount)); break;
            case 'highest_price': sorted.sort((a, b) => round2(b.refundAmount) - round2(a.refundAmount)); break;
            default: sorted.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        }
        return sorted;
    }, [state.returns, statusFilter, sortMode, logQuery, activeLocationId]);

    const resetAll = () => {
        setQuery('');
        setSelectedUid('');
        setQuantities({});
        setParts({ cash: 0, card: 0, wallet: 0, instapay: 0, credit: 0 });
        setConfirmed(false);
        setReason('');
    };

    const closeModal = () => {
        setAddOpen(false);
        resetAll();
    };

    // زر X / الإغلاق: مع فاتورة مختارة يظهر تأكيد التجاهل
    const requestClose = () => {
        if (selectedUid) { setShowDiscardConfirm(true); return; }
        closeModal();
    };

    const doDiscard = () => {
        setShowDiscardConfirm(false);
        closeModal();
    };

    const toggleItem = (li: RemainingItem) => {
        if (confirmed) return;
        setQuantities(prev => {
            const next = { ...prev };
            if ((Number(next[li.itemId]) || 0) > 0) delete next[li.itemId];
            else next[li.itemId] = Math.max(1, li.quantity);
            return next;
        });
    };

    const handleConfirm = () => {
        if (!invoice) { addToast(t('return_no_invoice'), 'error'); return; }
        if (!validation.ok) { addToast(t(validation.error || '') || t('return_error'), 'error'); return; }
        if (!reason.trim()) { addToast(t('return_reason_required'), 'error'); return; }
        setConfirmed(true);
    };

    const executeSaveReturn = (approverName?: string) => {
        if (!invoice) { addToast(t('return_no_invoice'), 'error'); return; }
        if (!reason.trim()) { addToast(t('return_reason_required'), 'error'); return; }
        const res = createReturn({ invoice, selections, refundParts, reason: reason.trim(), notes: undefined, locationId: activeLocationId } as any);
        if (!res.ok) {
            addToast(t(res.error || '') || t('return_error'), 'error');
            return;
        }
        if (approverName) {
            addAuditLog('Return', `Return approved by manager: ${approverName}`, `تم تسجيل واعتماد مرتجع فاتورة #${invoice.id} بقيمة ${round2(res.record?.refundAmount || 0)} ج.م بموافقة المدير: ${approverName}`);
        }
        // حفظ السبب في الاقتراحات (مرة واحدة + عدّاد تكرار)
        const trimmed = reason.trim();
        const prev = loadReasons();
        const found = prev.find(x => x.reason.toLowerCase() === trimmed.toLowerCase());
        const next = found
            ? prev.map(x => x.reason.toLowerCase() === trimmed.toLowerCase() ? { ...x, count: x.count + 1 } : x)
            : [...prev, { reason: trimmed, count: 1 }];
        saveReasons(next);
        setSuggestions(next);
        addToast(`${t('return_created')} — ${round2(res.record!.refundAmount)} ${t('egp')} (${t(`return_status_${res.record!.status}`)})`, 'success');
        const rec = res.record!;
        const target = invoice;
        closeModal();
        setPrintTarget({ rec, inv: target });
    };

    const handleSave = () => {
        if (!invoice) { addToast(t('return_no_invoice'), 'error'); return; }
        if (!reason.trim()) { addToast(t('return_reason_required'), 'error'); return; }
        // الكاشير يتطلب موافقة وتفويض المدير بالـ PIN لحماية الإيرادات
        if (currentUser?.role !== 'admin') {
            setShowApprovalForReturn(true);
            return;
        }
        executeSaveReturn();
    };

    const executeCancelReturn = (approverName?: string) => {
        if (!cancelTarget) return;
        const res = cancelReturn(cancelTarget.uid);
        if (!res.ok) {
            addToast(t(res.error || 'return_error') || 'فشل إلغاء المرتجع', 'error');
            return;
        }
        if (approverName) {
            addAuditLog('Return', `Return cancellation approved by manager: ${approverName}`, `تم إلغاء المرتجع #${cancelTarget.uid} بموافقة وتفويض المدير: ${approverName}`);
        }
        addToast(language === 'ar' ? 'تم إلغاء المرتجع ورفع الإيرادات مجدداً وإعادة الأصناف لفاتورة العميل' : 'Return cancelled and items restored to invoice', 'success');
        setCancelTarget(null);
    };

    // تأكيد إلغاء المرتجع وإعادة الأصناف لفاتورة العميل
    const handleConfirmCancelReturn = () => {
        if (!cancelTarget) return;
        // الكاشير يتطلب موافقة وتفويض المدير بالـ PIN لإلغاء المرتجع
        if (currentUser?.role !== 'admin') {
            setShowApprovalForCancel(true);
            return;
        }
        executeCancelReturn();
    };

    // حذف اقتراح سبب
    const confirmDeleteSuggestion = () => {
        if (!suggestionToDelete) return;
        const next = loadReasons().filter(x => x.reason !== suggestionToDelete);
        saveReasons(next);
        setSuggestions(next);
        setSuggestionToDelete(null);
    };

    const [printTarget, setPrintTarget] = useState<{ rec: ReturnRecord; inv?: Invoice } | null>(null);

    const handlePrintReceipt = async () => {
        if (!printTarget) return;
        const design = normalizePrintDesign(state.settings.printDesign);
        const printerName = state.settings.printerName || 'Default';
        try {
            const res = await printBridgeReceipt(design, printerName);
            if (res.success) {
                addToast(language === 'ar' ? 'تم إرسال إيصال المرتجع إلى الطابعة بنجاح' : 'Receipt sent to printer', 'success');
            } else if (res.errorReason) {
                addToast(res.errorReason, 'error');
            }
        } catch (e: any) {
            addToast(e?.message || (language === 'ar' ? 'خطأ أثناء الطباعة' : 'Print error'), 'error');
        }
    };

    const handleSavePdf = async () => {
        try {
            const res = await saveReceiptPdf();
            if (res.ok && res.filePath) {
                addToast(`${language === 'ar' ? 'تم حفظ ملف PDF بنجاح' : 'PDF saved'}: ${res.filePath}`, 'success');
            } else if (res.fallback) {
                window.print();
            }
        } catch (e: any) {
            addToast(e?.message || (language === 'ar' ? 'خطأ أثناء تصدير PDF' : 'PDF export error'), 'error');
        }
    };

    const handleWhatsApp = () => {
        if (!printTarget) return;
        const customerPhone = customerPhones.get(printTarget.rec.customerId || 0)?.phone || '';
        openReturnWhatsApp(printTarget.rec, customerPhone, {
            shopName: state.settings.shopName,
            phone: state.settings.phone,
            address: state.settings.address,
        });
    };

    const selectedCustPhone = invoice ? (customerPhones.get(invoice.customerId)?.phone || '') : '';

    const handleExportExcel = () => {
        if (logRows.length === 0) {
            addToast(language === 'ar' ? 'لا توجد مرتجعات لتصديرها' : 'No returns to export', 'info');
            return;
        }
        const headers = language === 'ar'
            ? ['م', 'رقم المرتجع', 'رقم الفاتورة', 'التاريخ', 'العميل', 'عدد الأصناف', 'المبلغ المسترد (ج.م)', 'المسترد نقداً', 'الحالة', 'السبب']
            : ['#', 'Return ID', 'Invoice #', 'Date', 'Customer', 'Items Qty', 'Refund Amount', 'Cash Refund', 'Status', 'Reason'];
        const rows = logRows.map((r, idx) => {
            const qty = (r.items || []).reduce((a, i) => a + (Number(i.quantity) || 0), 0);
            const statusText = r.status === 'approved'
                ? (language === 'ar' ? 'معتمد' : 'Approved')
                : r.status === 'pending'
                ? (language === 'ar' ? 'قيد المراجعة' : 'Pending')
                : r.status === 'cancelled'
                ? (language === 'ar' ? 'ملغي' : 'Cancelled')
                : (r.status || '—');
            return [
                idx + 1,
                r.id,
                `#${r.invoiceId}`,
                r.date || (r.timestamp ? new Date(r.timestamp).toLocaleDateString('en-GB') : '—'),
                r.customerName || '—',
                qty,
                round2(r.refundAmount),
                round2(r.cashRefund || 0),
                statusText,
                r.reason || '—',
            ];
        });
        const todayStr = new Date().toISOString().slice(0, 10);
        exportToCSV(`سجل_المرتجعات_${todayStr}`, headers, rows);
        addToast(language === 'ar' ? 'تم تصدير سجل المرتجعات بصيغة Excel بنجاح' : 'Returns exported to Excel', 'success');
    };

    return (
        <div className="space-y-5">
            {/* الهيدر الموحد + زر إضافة مرتجع */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-primary-600/10 dark:bg-primary-500/15 border border-primary-500/20 text-primary-600 dark:text-primary-400 flex items-center justify-center shrink-0">
                        <RefreshCw size={22} />
                    </div>
                    <div>
                        <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                            {t('returns_title')}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
                            {t('returns_subtitle')}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={handleExportExcel}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition-colors cursor-pointer"
                    >
                        <Download size={16} />
                        <span>{language === 'ar' ? 'تصدير Excel' : 'Export Excel'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => { resetAll(); setAddOpen(true); }}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-bold shadow-sm transition-colors cursor-pointer"
                    >
                        <Plus size={18} />
                        <span>{t('add_return')}</span>
                    </button>
                </div>
            </div>

            {/* بطاقات الملخص المنظمة */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl bg-white dark:bg-slate-800/80 p-4 border border-slate-200 dark:border-slate-700/70">
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                        {t('returns_today_total')}
                    </div>
                    <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 font-mono tabular-nums tracking-tight">
                        {formatNumber(todayReturnsTotal)}{' '}
                        <span className="text-xs font-semibold text-slate-400">{t('egp')}</span>
                    </div>
                </div>

                <div className="rounded-2xl bg-white dark:bg-slate-800/80 p-4 border border-slate-200 dark:border-slate-700/70">
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                        {t('returns_today_count')}
                    </div>
                    <div className="text-2xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums tracking-tight">
                        {todayReturnsAll.length}{' '}
                        <span className="text-xs font-semibold text-slate-400">{language === 'ar' ? 'مرتجع' : 'returns'}</span>
                    </div>
                </div>

                <div className="rounded-2xl bg-white dark:bg-slate-800/80 p-4 border border-slate-200 dark:border-slate-700/70">
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                        {language === 'ar' ? 'إجمالي المرتجعات المعتمدة' : 'Total Approved Returns'}
                    </div>
                    <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-extrabold text-primary-600 dark:text-primary-400 font-mono tabular-nums tracking-tight">
                            {formatNumber(totalApprovedAmount)}
                        </span>
                        <span className="text-xs font-semibold text-slate-400">
                            {t('egp')} ({totalApprovedReturns.length})
                        </span>
                    </div>
                </div>
            </div>

            {/* --- نافذة إضافة مرتجع --- */}
            {addOpen && (
                <ModalShell
                    title={t('add_return')}
                    onClose={requestClose}
                    maxWidth="max-w-4xl"
                >
                    {/* مؤشر الخطوات المنظّم */}
                    <div className="flex items-center justify-between gap-2 text-xs font-bold mb-4 pb-3 border-b border-slate-200 dark:border-slate-700/70">
                        <div className="flex items-center gap-2 flex-wrap">
                            <button
                                type="button"
                                disabled={!selectedUid || confirmed}
                                onClick={() => { if (selectedUid && !confirmed) { setSelectedUid(''); setQuantities({}); setReason(''); } }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-colors ${
                                    !selectedUid
                                        ? 'bg-primary-600 text-white shadow-xs'
                                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/25 cursor-pointer disabled:cursor-default'
                                }`}
                            >
                                <span className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center ${!selectedUid ? 'bg-white/20 text-white' : 'bg-emerald-500 text-white'}`}>
                                    {selectedUid ? <Check size={10} /> : '1'}
                                </span>
                                <span>{language === 'ar' ? 'اختيار الفاتورة' : 'Select Invoice'}</span>
                            </button>
                            <span className="text-slate-400">›</span>
                            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl ${
                                selectedUid && !confirmed
                                    ? 'bg-primary-600 text-white shadow-xs'
                                    : confirmed
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            }`}>
                                <span className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center ${
                                    selectedUid && !confirmed ? 'bg-white/20 text-white' : confirmed ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-slate-700'
                                }`}>
                                    {confirmed ? <Check size={10} /> : '2'}
                                </span>
                                <span>{language === 'ar' ? 'الأصناف والسبب' : 'Items & Reason'}</span>
                            </span>
                            <span className="text-slate-400">›</span>
                            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl ${
                                confirmed
                                    ? 'bg-primary-600 text-white shadow-xs'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            }`}>
                                <span className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center ${confirmed ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700'}`}>3</span>
                                <span>{language === 'ar' ? 'تأكيد وحفظ' : 'Confirm & Save'}</span>
                            </span>
                        </div>
                    </div>

                    {!selectedUid ? (
                            /* --- مرحلة 1: اختيار فاتورة --- */
                            <div className="space-y-3 overflow-auto flex-1">
                                <div className="relative">
                                    <Search className="absolute right-3.5 rtl:right-3.5 ltr:left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                                    <input
                                        type="text"
                                        placeholder={t('return_search')}
                                        value={query}
                                        onChange={e => setQuery(e.target.value)}
                                        autoFocus
                                        className="rtl:pr-10 rtl:pl-9 ltr:pl-10 ltr:pr-9 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/90 w-full outline-none focus:ring-2 focus:ring-primary-500 transition-all text-sm"
                                    />
                                    {query && (
                                        <button
                                            type="button"
                                            onClick={() => setQuery('')}
                                            className="absolute left-3 rtl:left-3 ltr:right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                        >
                                            <X size={15} />
                                        </button>
                                    )}
                                </div>
                                {listInvoices.length === 0 ? (
                                    <div className="text-sm text-slate-500 dark:text-slate-400 py-10 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                                        {query.trim() ? t('return_no_match') : t('no_data')}
                                    </div>
                                ) : (
                                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700/80 rounded-xl overflow-hidden max-h-[380px] overflow-y-auto">
                                        {listInvoices.map(i => {
                                            const c = customerPhones.get(i.customerId);
                                            const itemsCount = (i.items || []).reduce((s, it) => s + (Number(it.quantity) || 0), 0);
                                            return (
                                                <button
                                                    key={i.uid || i.id}
                                                    onClick={() => { setSelectedUid(i.uid || String(i.id)); setQuantities({}); setConfirmed(false); setQuery(''); }}
                                                    className="w-full text-right px-4 py-3 hover:bg-primary-50/60 dark:hover:bg-slate-800/80 flex justify-between items-center gap-3 transition-colors cursor-pointer"
                                                >
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <span className="font-extrabold text-sm text-slate-900 dark:text-white">{t('return_invoice_no')}#{i.id}</span>
                                                            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">{i.customerName}</span>
                                                            <span className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                                                                {itemsCount} {language === 'ar' ? 'صنف' : 'items'}
                                                            </span>
                                                        </div>
                                                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                                            {i.date}
                                                            {c?.phone ? ` · ${c.phone}` : ''}
                                                        </div>
                                                    </div>
                                                    <div className="text-left whitespace-nowrap">
                                                        <div className="font-extrabold font-mono text-sm text-emerald-600 dark:text-emerald-400">{round2(i.total)} {t('egp')}</div>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        ) : (
                            /* --- مرحلة 2/3: الفاتورة كاملة + اختيار البنود ثم حفظ/تجاهل --- */
                            invoice ? (
                                <div className="space-y-4 overflow-auto flex-1">
                                    {/* بطاقة ملخص الفاتورة المختارة */}
                                    <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80">
                                        <div className="space-y-0.5">
                                            <div className="flex items-center gap-2.5 flex-wrap">
                                                <span className="font-extrabold text-base text-slate-900 dark:text-white">{t('return_invoice_no')}#{invoice.id}</span>
                                                {!confirmed && (
                                                    <button
                                                        type="button"
                                                        onClick={() => { setSelectedUid(''); setQuantities({}); setReason(''); }}
                                                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-700/80 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:border-primary-500 hover:text-primary-600 dark:hover:text-primary-400 transition-colors cursor-pointer"
                                                    >
                                                        <RefreshCw size={11} />
                                                        {language === 'ar' ? 'تغيير الفاتورة' : 'Change'}
                                                    </button>
                                                )}
                                            </div>
                                            <div className="text-xs text-slate-500 dark:text-slate-400">
                                                {invoice.customerName}
                                                {selectedCustPhone ? ` · ${selectedCustPhone}` : ''} · {invoice.date}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-4 text-left">
                                            <div className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/70">
                                                <div className="text-[11px] text-slate-500 dark:text-slate-400">{t('return_already')}</div>
                                                <div className="font-bold font-mono text-xs text-slate-700 dark:text-slate-300">{round2(remaining.returnedAmount)} {t('egp')}</div>
                                            </div>
                                            <div className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                                                <div className="text-[11px] text-emerald-700 dark:text-emerald-300">{t('return_remaining_amount')}</div>
                                                <div className="font-extrabold font-mono text-sm text-emerald-600 dark:text-emerald-400">{round2(remaining.amount)} {t('egp')}</div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* شريط التحديد السريع */}
                                    {!confirmed && remaining.items.some(li => li.quantity > 0) && (
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                                                {language === 'ar' ? 'حدد الأصناف والكميات المراد استرجاعها:' : 'Select items & quantities to return:'}
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const all: Record<string, number> = {};
                                                        remaining.items.forEach(li => {
                                                            if (li.quantity > 0) all[li.itemId] = li.quantity;
                                                        });
                                                        setQuantities(all);
                                                    }}
                                                    className="px-3 py-1 rounded-lg text-xs font-bold bg-primary-500/10 hover:bg-primary-500/20 text-primary-700 dark:text-primary-300 border border-primary-500/25 transition-colors cursor-pointer"
                                                >
                                                    {language === 'ar' ? 'استرجاع الكل' : 'Return All'}
                                                </button>
                                                {Object.keys(quantities).length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setQuantities({})}
                                                        className="px-3 py-1 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                                                    >
                                                        {language === 'ar' ? 'تصفير' : 'Clear'}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    {/* جدول الأصناف */}
                                    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700/80">
                                        <table className="w-full text-sm">
                                            <thead className="text-xs bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300">
                                                <tr>
                                                    <th className="px-3 py-2.5 w-12 text-center">{language === 'ar' ? 'تحديد' : 'Pick'}</th>
                                                    <th className="px-3 py-2.5 text-left rtl:text-right">{t('items')}</th>
                                                    <th className="px-3 py-2.5 text-center">{t('price')}</th>
                                                    <th className="px-3 py-2.5 text-center">{language === 'ar' ? 'المُشترى' : 'Sold'}</th>
                                                    <th className="px-3 py-2.5 text-center">{t('return_already')}</th>
                                                    <th className="px-3 py-2.5 text-center">{language === 'ar' ? 'كمية المرتجع' : 'Return Qty'}</th>
                                                    <th className="px-3 py-2.5 text-left">{t('return_refund_amount')}</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                {remaining.items.map(li => {
                                                    const line = (invoice.items || []).find(x => x.itemId === li.itemId);
                                                    const sold = Number(line?.quantity) || 0;
                                                    const chosen = Number(quantities[li.itemId]) || 0;
                                                    const checked = chosen > 0;
                                                    const amountForQty = validation.items.find(x => x.itemId === li.itemId);
                                                    const updateQty = (nextVal: number) => {
                                                        const v = Math.max(0, Math.min(li.quantity, Math.round(nextVal)));
                                                        setQuantities(prev => {
                                                            const next = { ...prev };
                                                            if (v > 0) next[li.itemId] = v;
                                                            else delete next[li.itemId];
                                                            return next;
                                                        });
                                                    };
                                                    return (
                                                        <tr key={li.itemId} className={checked ? 'bg-primary-50/40 dark:bg-primary-950/15' : ''}>
                                                            <td className="px-3 py-2.5 text-center">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => toggleItem(li)}
                                                                    disabled={li.quantity <= 0 || confirmed}
                                                                    aria-pressed={checked}
                                                                    title={t('return_qty')}
                                                                    className={`w-7 h-7 mx-auto rounded-lg flex items-center justify-center transition disabled:opacity-30 border cursor-pointer ${
                                                                        checked
                                                                            ? 'bg-primary-600 text-white border-primary-600'
                                                                            : 'bg-white dark:bg-slate-800 text-transparent border-slate-300 dark:border-slate-600 hover:border-primary-500'
                                                                    }`}
                                                                >
                                                                    <Check size={14} />
                                                                </button>
                                                            </td>
                                                            <td className="px-3 py-2.5 font-bold text-slate-900 dark:text-slate-100">{li.name}</td>
                                                            <td className="px-3 py-2.5 font-mono text-center text-slate-600 dark:text-slate-300">{round2(li.price || Number(line?.price) || 0)}</td>
                                                            <td className="px-3 py-2.5 font-mono text-center font-semibold">{sold}</td>
                                                            <td className="px-3 py-2.5 font-mono text-center text-slate-400">{li.returnedQuantity}</td>
                                                            <td className="px-3 py-2.5">
                                                                <div className="flex items-center justify-center gap-1.5">
                                                                    <button
                                                                        type="button"
                                                                        disabled={li.quantity <= 0 || confirmed || chosen <= 0}
                                                                        onClick={() => updateQty(chosen - 1)}
                                                                        className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-35 font-bold text-sm flex items-center justify-center cursor-pointer"
                                                                        aria-label="إنقاص"
                                                                    >
                                                                        −
                                                                    </button>
                                                                    <input
                                                                        type="number"
                                                                        min={0}
                                                                        max={li.quantity}
                                                                        step={1}
                                                                        value={chosen || ''}
                                                                        placeholder="0"
                                                                        onChange={e => updateQty(Number(e.target.value) || 0)}
                                                                        disabled={li.quantity <= 0 || confirmed}
                                                                        className="w-14 px-1.5 py-1 text-center rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-40 font-mono text-sm font-bold"
                                                                    />
                                                                    <button
                                                                        type="button"
                                                                        disabled={li.quantity <= 0 || confirmed || chosen >= li.quantity}
                                                                        onClick={() => updateQty(chosen + 1)}
                                                                        className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-35 font-bold text-sm flex items-center justify-center cursor-pointer"
                                                                        aria-label="زيادة"
                                                                    >
                                                                        +
                                                                    </button>
                                                                    <span className="text-xs text-slate-400 font-mono">/ {li.quantity}</span>
                                                                </div>
                                                                {li.quantity <= 0 && <div className="text-[11px] text-emerald-600 text-center mt-1">{t('return_full')}</div>}
                                                            </td>
                                                            <td className="px-3 py-2.5 font-extrabold font-mono text-left text-rose-600 dark:text-rose-400 whitespace-nowrap">
                                                                {amountForQty ? `${round2(amountForQty.refundAmount)} ${t('egp')}` : '—'}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>

                                    {!confirmed ? (
                                        /* --- مرحلة 2: سبب + زر تأكيد --- */
                                        <>
                                            <div className="border-t border-slate-200 dark:border-slate-700/80 pt-3.5 space-y-2.5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <label className="text-sm font-bold text-slate-700 dark:text-slate-200">
                                                        {t('return_reason')} <span className="text-rose-500">*</span>
                                                    </label>
                                                    <span className="text-[11px] text-slate-400">
                                                        {language === 'ar' ? 'اختر سبباً سريعاً أو اكتب السبب' : 'Pick a quick reason or type'}
                                                    </span>
                                                </div>

                                                {/* أسباب سريعة جاهزة + الاقتراحات المحفوظة */}
                                                <div className="flex flex-wrap gap-1.5">
                                                    {(language === 'ar'
                                                        ? ['رغبة العميل', 'تعديل فاتورة', 'تغيير خدمة', 'خطأ كاشير', 'منتج تالف']
                                                        : ['Customer Request', 'Invoice Edit', 'Service Change', 'Cashier Mistake', 'Damaged Item']
                                                    ).map(quick => (
                                                        <button
                                                            key={quick}
                                                            type="button"
                                                            onClick={() => setReason(quick)}
                                                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                                                reason.trim() === quick
                                                                    ? 'bg-primary-600 text-white border-primary-600'
                                                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-primary-500'
                                                            }`}
                                                        >
                                                            {quick}
                                                        </button>
                                                    ))}
                                                    {suggestions.map(s => (
                                                        <span key={s.reason} className="inline-flex items-center gap-1 pl-1 pr-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                                                            <button
                                                                type="button"
                                                                onClick={() => setReason(s.reason)}
                                                                className="hover:underline cursor-pointer font-semibold"
                                                                title={t('return_suggestions')}
                                                            >
                                                                {s.reason}
                                                                <span className="text-slate-400 mr-1">({s.count})</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setSuggestionToDelete(s.reason)}
                                                                aria-label={t('delete_suggestion')}
                                                                className="w-4 h-4 rounded-full bg-rose-500/80 text-white flex items-center justify-center hover:bg-rose-600 cursor-pointer"
                                                            >
                                                                <X size={10} />
                                                            </button>
                                                        </span>
                                                    ))}
                                                </div>

                                                <input
                                                    type="text"
                                                    value={reason}
                                                    onChange={e => setReason(e.target.value)}
                                                    placeholder={t('return_reason_hint')}
                                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/90 outline-none focus:ring-2 focus:ring-primary-500 text-sm"
                                                />
                                            </div>

                                            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-700/80 pt-3.5">
                                                <div className="space-y-0.5">
                                                    <div className="flex items-center gap-2 text-sm">
                                                        <span className="text-slate-500 dark:text-slate-400 font-semibold">{t('return_refund_amount')}:</span>
                                                        <b className="font-mono text-base text-rose-600 dark:text-rose-400">{round2(refundPreview)} {t('egp')}</b>
                                                    </div>
                                                    {!validation.ok && refundPreview > 0 && validation.error && (
                                                        <div className="text-xs text-rose-500 flex items-center gap-1">
                                                            <AlertCircle size={13} /> {t(validation.error) || t('return_error')}
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <Button variant="secondary" onClick={() => { setSelectedUid(''); setQuantities({}); setReason(''); }}>
                                                        {language === 'ar' ? 'السابق' : 'Back'}
                                                    </Button>
                                                    <button
                                                        type="button"
                                                        onClick={handleConfirm}
                                                        disabled={!validation.ok || !reason.trim()}
                                                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 disabled:opacity-40 text-white text-sm font-bold transition-colors cursor-pointer"
                                                    >
                                                        <Check size={16} /> {language === 'ar' ? 'مراجعة وتأكيد' : 'Review & Confirm'}
                                                    </button>
                                                </div>
                                            </div>
                                        </>
                                    ) : (
                                        /* --- مرحلة 3: مراجعة + حفظ/تجاهل --- */
                                        <>
                                            <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-sm space-y-2.5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="font-extrabold flex items-center gap-1.5 text-slate-900 dark:text-white">
                                                        <Check size={16} className="text-emerald-500" />
                                                        {language === 'ar' ? 'مراجعة نهائية قبل الحفظ' : 'Final Review'}
                                                    </div>
                                                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
                                                        {validation.type === 'full' ? t('return_full') : t('return_partial')}
                                                    </span>
                                                </div>
                                                <div className="space-y-1.5 pt-1">
                                                    {validation.items.map(it => (
                                                        <div key={it.itemId} className="flex justify-between text-slate-700 dark:text-slate-300">
                                                            <span>{it.name} <span className="text-slate-400 font-mono">× {it.quantity}</span></span>
                                                            <span className="font-bold font-mono">{round2(it.refundAmount)} {t('egp')}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                                <div className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                                                    {t('return_reason')}: <span className="font-semibold text-slate-700 dark:text-slate-200">{reason}</span>
                                                </div>
                                                <div className="flex justify-between items-center border-t border-slate-200 dark:border-slate-700 pt-2.5 font-extrabold">
                                                    <span>{t('return_refund_amount')}</span>
                                                    <span className="font-mono text-base text-rose-600 dark:text-rose-400">{round2(validation.refundAmount)} {t('egp')}</span>
                                                </div>
                                                <div className="flex flex-wrap gap-2 text-xs text-slate-500 dark:text-slate-400">
                                                    {refundParts.map(p => (
                                                        <span key={p.method} className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700">
                                                            {t(p.method)}: <b className="font-mono text-slate-800 dark:text-slate-200">{round2(p.amount)}</b> {t('egp')}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                            <div className="flex items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-700/80 pt-3.5">
                                                <div className="flex items-center gap-2">
                                                    <Button variant="secondary" onClick={() => setConfirmed(false)}>
                                                        {language === 'ar' ? 'تعديل' : 'Edit'}
                                                    </Button>
                                                    <Button variant="secondary" onClick={() => setShowDiscardConfirm(true)}>
                                                        <X size={15} className="ml-1" /> {t('discard')}
                                                    </Button>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={handleSave}
                                                    disabled={!validation.ok}
                                                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-sm font-bold transition-colors cursor-pointer"
                                                >
                                                    <Check size={16} /> {language === 'ar' ? 'تأكيد وحفظ المرتجع' : t('save')}
                                                </button>
                                            </div>
                                        </>
                                    )}
                                </div>
                            ) : (
                                <div className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">{t('return_no_invoice')}</div>
                            )
                        )}

                        {/* --- تأكيد التجاهل --- */}
                        {showDiscardConfirm && (
                            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
                                <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl p-6 w-full max-w-sm space-y-4 animate-scale-in">
                                    <div className="flex items-center gap-2 font-bold text-lg">
                                        <AlertCircle size={22} className="text-rose-500" /> {t('discard_confirm_title')}
                                    </div>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">{t('discard_confirm_msg')}</p>
                                    <div className="flex items-center justify-between gap-2 pt-2">
                                        <Button variant="danger" onClick={doDiscard}>
                                            {t('discard')}
                                        </Button>
                                        <Button variant="secondary" onClick={() => setShowDiscardConfirm(false)}>
                                            {t('keep_editing')}
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* --- تأكيد حذف اقتراح السبب --- */}
                        {suggestionToDelete && (
                            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
                                <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl p-6 w-full max-w-sm space-y-4 animate-scale-in">
                                    <div className="flex items-center gap-2 font-bold text-lg">
                                        <AlertCircle size={22} className="text-[#EF4444]" /> {t('delete_suggestion')}
                                    </div>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">{t('delete_suggestion_confirm')}</p>
                                    <div className="flex items-center justify-between gap-2 pt-2">
                                        <Button variant="danger" onClick={confirmDeleteSuggestion}>
                                            {t('delete')}
                                        </Button>
                                        <Button variant="secondary" onClick={() => setSuggestionToDelete(null)}>
                                            {t('cancel')}
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        )}
                </ModalShell>
            )}

            {/* --- سجل المرتجعات --- */}
            <Card className="p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                        <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
                        <input
                            type="text"
                            placeholder={language === 'ar' ? 'بحث برقم الفاتورة، العميل، التاريخ، أو السبب...' : t('return_search_hint')}
                            value={logQuery}
                            onChange={e => setLogQuery(e.target.value)}
                            className="w-full pr-10 pl-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition"
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700/70">
                            {(['all', 'approved', 'cancelled'] as const).map(f => (
                                <button
                                    key={f}
                                    type="button"
                                    onClick={() => setStatusFilter(f)}
                                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                                        statusFilter === f
                                            ? 'bg-primary-600 text-white shadow-xs'
                                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                                    }`}
                                >
                                    {f === 'all' ? t('filter_all') : t(`return_status_${f}`)}
                                </button>
                            ))}
                        </div>

                        <div className="relative">
                            <select
                                value={sortMode}
                                onChange={e => setSortMode(e.target.value as SortMode)}
                                aria-label={t('filter_sort')}
                                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/70 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-primary-500 cursor-pointer"
                            >
                                {SORT_KEYS.map(k => (
                                    <option key={k} value={k}>
                                        {t(`sort_${k}`)}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                {logRows.length === 0 ? (
                    <EmptyState
                        icon={RefreshCw}
                        title={language === 'ar' ? 'سجل المرتجعات نظيف تماماً' : 'No returns found'}
                        description={language === 'ar' ? 'لم يتم تسجيل أي عمليات استرجاع أو استبدال فواتير حتى الآن.' : 'No return or refund operations have been recorded yet.'}
                    />
                ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700/70">
                        <table className="w-full text-sm">
                            <thead className="text-xs font-bold uppercase bg-slate-100 dark:bg-slate-700/80 text-slate-600 dark:text-slate-200 border-b border-slate-200 dark:border-slate-600">
                                <tr>
                                    <th className="px-3.5 py-3 text-right">#</th>
                                    <th className="px-3.5 py-3 text-right">{t('return_invoice_no')}</th>
                                    <th className="px-3.5 py-3 text-center">{t('date')}</th>
                                    <th className="px-3.5 py-3 text-center">{t('return_refund_amount')}</th>
                                    <th className="px-3.5 py-3 text-center">{t('cash_refunds')}</th>
                                    <th className="px-3.5 py-3 text-center">{t('status')}</th>
                                    <th className="px-3.5 py-3 text-center">{t('created_by')}</th>
                                    <th className="px-3.5 py-3 text-center">{t('actions')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 font-medium">
                                {logRows.map(rec => (
                                    <React.Fragment key={rec.uid}>
                                        <tr
                                            className={`cursor-pointer transition-colors ${expanded === rec.uid ? 'bg-primary-50/40 dark:bg-primary-950/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
                                            onClick={() => setExpanded(expanded === rec.uid ? '' : rec.uid)}
                                        >
                                            <td className="px-3.5 py-3 text-right font-mono font-bold text-slate-400">{rec.id}</td>
                                            <td className="px-3.5 py-3 text-right font-bold text-slate-800 dark:text-slate-100">
                                                <span>#{rec.invoiceId}</span>
                                                <span className="text-slate-400 mx-1.5">•</span>
                                                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                                                    {rec.type === 'full' ? t('return_full') : t('return_partial')}
                                                </span>
                                            </td>
                                            <td className="px-3.5 py-3 text-center font-mono text-xs text-slate-600 dark:text-slate-300">{rec.date}</td>
                                            <td className="px-3.5 py-3 text-center font-mono font-black text-rose-600 dark:text-rose-400">{round2(rec.refundAmount)} {t('egp')}</td>
                                            <td className="px-3.5 py-3 text-center font-mono font-bold text-slate-700 dark:text-slate-200">{round2(rec.cashRefund)}</td>
                                            <td className="px-3.5 py-3 text-center">
                                                <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold ${statusTone(rec.status)}`}>
                                                    {t(`return_status_${rec.status}`)}
                                                </span>
                                                {rec.error && <div className="text-[11px] text-red-500 mt-1">{rec.error}</div>}
                                            </td>
                                            <td className="px-3.5 py-3 text-center text-slate-600 dark:text-slate-300 font-semibold">{rec.staffName || rec.createdBy}</td>
                                            <td className="px-3.5 py-3 text-center">
                                                <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                                    <button
                                                        onClick={e => { e.stopPropagation(); setPrintTarget({ rec, inv: state.invoices.find(i => i.uid === rec.invoiceUid) }); }}
                                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-primary-600 dark:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-950/40 text-xs font-bold transition cursor-pointer"
                                                        title={t('return_receipt')}
                                                    >
                                                        <Printer size={13} /> <span>{t('return_receipt')}</span>
                                                    </button>
                                                    {rec.status === 'approved' && (
                                                        <button
                                                            onClick={e => { e.stopPropagation(); setCancelTarget(rec); }}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-xs font-bold transition cursor-pointer"
                                                            title={language === 'ar' ? 'إلغاء المرتجع وإعادة الأصناف للفاتورة' : 'Cancel Return'}
                                                        >
                                                            <X size={13} /> <span>{language === 'ar' ? 'إلغاء المرتجع' : 'Cancel'}</span>
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                        {expanded === rec.uid && (
                                            <tr className="bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700">
                                                <td colSpan={8} className="p-4">
                                                    <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 shadow-xs">
                                                        {/* سبب المرتجع ومعلومات العمولة */}
                                                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-700/60 text-xs">
                                                            <div className="flex items-center gap-2">
                                                                <span className="font-bold text-slate-500 dark:text-slate-400">{t('return_reason')}:</span>
                                                                <span className="font-black text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-700 px-2.5 py-0.5 rounded-md">
                                                                    {rec.reason || '-'}
                                                                </span>
                                                                {rec.notes && <span className="text-slate-500 dark:text-slate-400">• {rec.notes}</span>}
                                                            </div>
                                                            <div className="flex items-center gap-2.5 text-xs">
                                                                {Boolean(rec.pointsReversed) && (
                                                                    <span className="bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 px-2.5 py-1 rounded-md font-bold border border-rose-200/50">
                                                                        نقاط معكوسة: {rec.pointsReversed}
                                                                    </span>
                                                                )}
                                                                {Boolean(rec.commissionReversed) && (
                                                                    <span className="bg-primary-50 text-primary-700 dark:bg-primary-950/50 dark:text-primary-300 px-2.5 py-1 rounded-md font-bold border border-primary-200/50">
                                                                        عمولة معكوسة: {round2(rec.commissionReversed)} ج.م
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>

                                                        {/* جدول الأصناف المرتجعة متناسق الأعمدة بالكامل */}
                                                        <div className="overflow-x-auto rounded-lg border border-slate-100 dark:border-slate-700/60">
                                                            <table className="w-full text-xs">
                                                                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-100 dark:border-slate-700">
                                                                    <tr>
                                                                        <th className="text-right py-2.5 px-3">{t('items')}</th>
                                                                        <th className="text-center py-2.5 px-3">{t('return_qty')}</th>
                                                                        <th className="text-center py-2.5 px-3">{t('return_refund_amount')}</th>
                                                                        <th className="text-center py-2.5 px-3">{t('return_restocked')}</th>
                                                                    </tr>
                                                                </thead>
                                                                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                                                                    {(rec.items || []).map(it => (
                                                                        <tr key={it.itemId} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                                                                            <td className="py-2.5 px-3 font-bold text-slate-800 dark:text-slate-200 text-right">{it.name}</td>
                                                                            <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300">{it.quantity}</td>
                                                                            <td className="py-2.5 px-3 text-center font-mono font-black text-rose-600 dark:text-rose-400">{round2(it.refundAmount)} ج.م</td>
                                                                            <td className="py-2.5 px-3 text-center">
                                                                                {it.restocked ? (
                                                                                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full text-[11px]">
                                                                                        <Check size={12} /> أُعيد للمخزون
                                                                                    </span>
                                                                                ) : (
                                                                                    <span className="text-slate-400">-</span>
                                                                                )}
                                                                            </td>
                                                                        </tr>
                                                                    ))}
                                                                </tbody>
                                                            </table>
                                                        </div>

                                                        {/* تفاصيل طرق الدفع المستردة */}
                                                        {(rec.refundParts || []).length > 0 && (
                                                            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-600 dark:text-slate-300">
                                                                <span className="font-bold text-slate-500">طريقة استرداد المبلغ:</span>
                                                                {(rec.refundParts || []).map(p => (
                                                                    <span key={p.method} className="bg-slate-100 dark:bg-slate-700/80 px-2.5 py-1 rounded-md font-mono font-bold text-slate-800 dark:text-slate-200">
                                                                        {t(p.method)}: {round2(p.amount)} ج.م
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

            {/* نافذة تأكيد احترافية لإلغاء المرتجع وإعادة الأصناف لفاتورة العميل */}
            {cancelTarget && (
                <ModalShell
                    title={language === 'ar' ? 'تأكيد إلغاء المرتجع' : 'Confirm Return Cancellation'}
                    onClose={() => setCancelTarget(null)}
                    maxWidth="max-w-md"
                >
                    <div className="space-y-4 text-right" dir={language === 'ar' ? 'rtl' : 'ltr'}>
                        {/* رسالة التأكيد الاحترافية البارزة */}
                        <div className="flex items-start gap-3 p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-900 dark:text-rose-200">
                            <AlertCircle size={26} className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                            <div>
                                <h3 className="text-sm font-black leading-snug">
                                    {language === 'ar'
                                        ? 'هل أنت متأكد من إلغاء المرتجع وإعادته إلى فاتورة العميل؟'
                                        : 'Are you sure you want to cancel this return and restore it to the customer invoice?'}
                                </h3>
                                <p className="text-xs text-rose-700 dark:text-rose-300 mt-1.5 leading-relaxed">
                                    {language === 'ar'
                                        ? 'عند التأكيد: سيتم رفع الإيرادات مجدداً بالقيمة المستردة، إعادة المنتجات والخدمات لحساب فاتورة العميل، وتسجيل العمليتين في سجل النظام.'
                                        : 'Upon confirmation: Revenue will be restored, products/services will be re-added to the invoice, and both actions will be logged.'}
                                </p>
                            </div>
                        </div>

                        {/* ملخص بيانات المرتجع */}
                        <div className="p-4 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700/80 space-y-2.5 text-xs">
                            <div className="flex justify-between items-center text-slate-700 dark:text-slate-200">
                                <span className="text-slate-500 dark:text-slate-400 font-bold">{language === 'ar' ? 'رقم المرتجع:' : 'Return #:'}</span>
                                <span className="font-mono font-bold">#{cancelTarget.id}</span>
                            </div>
                            <div className="flex justify-between items-center text-slate-700 dark:text-slate-200">
                                <span className="text-slate-500 dark:text-slate-400 font-bold">{language === 'ar' ? 'الفاتورة الأصلية:' : 'Original Invoice:'}</span>
                                <span className="font-bold">فاتورة #{cancelTarget.invoiceId}</span>
                            </div>
                            <div className="flex justify-between items-center text-slate-700 dark:text-slate-200">
                                <span className="text-slate-500 dark:text-slate-400 font-bold">{language === 'ar' ? 'اسم العميل:' : 'Customer Name:'}</span>
                                <span className="font-bold">{cancelTarget.customerName || (language === 'ar' ? 'عميل نقدي' : 'Cash Customer')}</span>
                            </div>
                            <div className="flex justify-between items-center border-t border-slate-200 dark:border-slate-700 pt-2 font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                                <span>{language === 'ar' ? 'المبلغ المعاد للإيرادات:' : 'Restored Revenue:'}</span>
                                <span className="font-mono font-black">+{round2(cancelTarget.refundAmount)} {t('egp')}</span>
                            </div>

                            {/* الأصناف المستعادة */}
                            <div className="border-t border-slate-200 dark:border-slate-700 pt-2">
                                <span className="text-slate-500 dark:text-slate-400 font-bold block mb-1.5">
                                    {language === 'ar' ? 'الأصناف والخدمات المستعادة للفاتورة:' : 'Items restored to invoice:'}
                                </span>
                                <div className="space-y-1">
                                    {(cancelTarget.items || []).map((it, idx) => (
                                        <div key={idx} className="flex justify-between text-[11px] text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-700/60 p-2 rounded-xl border border-slate-200 dark:border-slate-600">
                                            <span>• {it.name} (×{it.quantity})</span>
                                            <span className="font-mono font-bold">{round2(it.refundAmount)} ج.م</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* زري التأكيد والإلغاء */}
                        <div className="flex gap-2.5 pt-2">
                            <Button
                                variant="danger"
                                className="flex-1 justify-center py-2.5 font-bold text-xs gap-1.5 cursor-pointer shadow-sm active:scale-95 transition-all"
                                onClick={handleConfirmCancelReturn}
                            >
                                <Check size={16} />
                                <span>{language === 'ar' ? 'تأكيد' : 'Confirm'}</span>
                            </Button>
                            <Button
                                variant="secondary"
                                className="flex-1 justify-center py-2.5 font-bold text-xs cursor-pointer shadow-sm active:scale-95 transition-all"
                                onClick={() => setCancelTarget(null)}
                            >
                                <span>{language === 'ar' ? 'إلغاء' : 'Cancel'}</span>
                            </Button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {/* نافذة معاينة وطباعة إيصال المرتجع الحراري الاحترافي */}
            {printTarget && (
                <ModalShell
                    title={`${t('return_receipt')} #RET-${printTarget.rec.id}`}
                    onClose={() => setPrintTarget(null)}
                    maxWidth="max-w-2xl"
                >
                    <div className="overflow-auto flex justify-center p-6 bg-slate-900 rounded-2xl">
                        <ReturnReceipt record={printTarget.rec} invoice={printTarget.inv} />
                    </div>
                    <div className="no-print flex flex-wrap gap-2.5 justify-end px-4 py-3 border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-b-2xl">
                        <button
                            type="button"
                            onClick={handlePrintReceipt}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs shadow-sm transition-all cursor-pointer active:scale-95"
                        >
                            <Printer size={15} />
                            <span>{language === 'ar' ? 'طباعة حراري' : 'Print Thermal'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={handleSavePdf}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs shadow-sm transition-all cursor-pointer active:scale-95"
                        >
                            <FileText size={15} />
                            <span>{language === 'ar' ? 'حفظ PDF' : 'Save PDF'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={handleWhatsApp}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-all cursor-pointer active:scale-95"
                        >
                            <Smartphone size={15} />
                            <span>{language === 'ar' ? 'واتساب' : 'WhatsApp'}</span>
                        </button>
                        <Button variant="secondary" onClick={() => setPrintTarget(null)}>
                            {t('cancel')}
                        </Button>
                    </div>
                </ModalShell>
            )}

            {/* تفويض المدير لاعتماد مرتجع الفاتورة للكاشير */}
            <AdminApprovalModal
                isOpen={showApprovalForReturn}
                onClose={() => setShowApprovalForReturn(false)}
                actionTitle={language === 'ar' ? 'اعتماد مرتجع فاتورة' : 'Approve Return'}
                actionDescription={language === 'ar' 
                    ? 'يتطلب تسجيل مرتجع مالي وإخراج أموال من الدرج موافقة وتفويض المدير بالـ PIN لحماية الإيرادات والمخزون'
                    : 'Manager PIN authorization required to process refund from register'}
                targetDetails={invoice ? `فاتورة #${invoice.id} - إجمالي المرتجع: ${refundPreview} ج.م | العميل: ${invoice.customerName || 'عميل نقدي'}` : undefined}
                onApproved={(adminUser) => {
                    setShowApprovalForReturn(false);
                    executeSaveReturn(adminUser.name);
                }}
            />

            {/* تفويض المدير لإلغاء مرتجع سابق للكاشير */}
            <AdminApprovalModal
                isOpen={showApprovalForCancel}
                onClose={() => setShowApprovalForCancel(false)}
                actionTitle={language === 'ar' ? 'اعتماد إلغاء المرتجع' : 'Approve Return Cancellation'}
                actionDescription={language === 'ar'
                    ? 'يتطلب إلغاء المرتجع وإعادة احتساب الفاتورة تفويض واعتماد المدير بالـ PIN'
                    : 'Manager PIN authorization required to cancel return record'}
                targetDetails={cancelTarget ? `مرتجع #${cancelTarget.uid} بقيمة ${cancelTarget.refundAmount} ج.م` : undefined}
                onApproved={(adminUser) => {
                    setShowApprovalForCancel(false);
                    executeCancelReturn(adminUser.name);
                }}
            />

            </Card>
        </div>
    );
};
