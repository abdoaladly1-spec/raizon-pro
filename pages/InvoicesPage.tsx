/* صفحة سجل الفواتير والمبيعات مع المعاينة التفصيلية ودعم الموبايل — فلير وان Flare One */
import React, { useState, useRef, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { escapeHtml } from '../lib/escapeHtml';
import {
    FileText,
    Users,
    Calendar,
    Package,
    Settings,
    LogOut,
    Plus,
    Trash2,
    Printer,
    DollarSign,
    TrendingUp,
    AlertCircle,
    Clock,
    Search,
    ChevronDown,
    ChevronRight,
    User,
    ArrowLeft,
    Wallet,
    CreditCard,
    Check,
    Info,
    Filter,
    Tag,
    MapPin,
    RefreshCw,
    Building,
    MessageSquare,
    Eye,
    Scissors,
    Sparkles,
} from '../components/Icons';
import { Invoice, Customer } from '../types';
import { Card, Button, ModalShell, EmptyState, useSound, ConfirmModal } from '../components/ui';
import { FilterModal } from '../components/FilterModal';
import { paymentOf, round2 } from '../lib/payments';
import { canReprint } from '../lib/printDesign';
import { exportToCSV } from '../lib/exportUtils';
import { InvoiceReceipt } from '../components/InvoiceReceipt';
import { CustomerProfileModal } from '../components/CustomerProfileModal';
import { PrintActions, openInvoiceWhatsApp } from '../components/PrintActions';
import { viewInvoicePdf } from '../lib/invoicePdf';
import { AdminApprovalModal } from '../components/AdminApprovalModal';
import { ReturnsPage } from './ReturnsPage';

// تنسيق الوقت النسبي
const formatRelativeTime = (timestamp: number, language: 'ar' | 'en'): string => {
    if (!timestamp || typeof timestamp !== 'number' || isNaN(timestamp)) {
        return language === 'ar' ? 'الآن' : 'Just now';
    }
    try {
        const diff = Math.max(0, Date.now() - timestamp);
        const minutes = Math.floor(diff / 60000);
        const hours = Math.floor(minutes / 60);
        const days = Math.floor(hours / 24);

        if (language === 'ar') {
            if (minutes < 1) return 'الآن';
            if (minutes < 60) return `منذ ${minutes} دقيقة`;
            if (hours < 24) return `منذ ${hours} ساعة`;
            if (days === 1) return 'أمس';
            if (days <= 10) return `منذ ${days} أيام`;
            return new Date(timestamp).toLocaleDateString('ar-EG');
        }

        if (minutes < 1) return 'Just now';
        if (minutes < 60) return `${minutes}m ago`;
        if (hours < 24) return `${hours}h ago`;
        if (days === 1) return 'Yesterday';
        return `${days}d ago`;
    } catch {
        return language === 'ar' ? 'الآن' : 'Just now';
    }
};

export const InvoicesList = () => {
    const { state, t, language, currentUser, addToast, voidInvoice } = useApp();
    const { playBeep } = useSound();

    const [subTab, setSubTab] = useState<'invoices' | 'returns'>('invoices');
    const [showFilterModal, setShowFilterModal] = useState(false);
    const [activeFilters, setActiveFilters] = useState({ search: '', startDate: '', endDate: '', staffId: '', branchName: '' });
    const [printInvoice, setPrintInvoice] = useState<Invoice | null>(null);
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    const [activeMenuId, setActiveMenuId] = useState<number | null>(null);
    const [invoiceToVoid, setInvoiceToVoid] = useState<Invoice | null>(null);
    const [showApprovalModalForVoid, setShowApprovalModalForVoid] = useState(false);

    // حالة عرض تفاصيل الفاتورة في نافذة منبثقة مستقلة
    const [selectedDetailInvoice, setSelectedDetailInvoice] = useState<Invoice | null>(null);

    useEffect(() => {
        const handleOutsideClick = () => setActiveMenuId(null);
        window.addEventListener('click', handleOutsideClick);
        return () => window.removeEventListener('click', handleOutsideClick);
    }, []);

    const openReprint = (invoice: Invoice) => {
        if (!canReprint(currentUser)) {
            addToast(t('reprint_denied'), 'error');
            return;
        }
        setPrintInvoice(invoice);
    };

    const activeLocationId = String(state.settings.currentLocationId || state.locations[0]?.id || '1');
    const activeBranch = state.locations.find(l => String(l.id) === activeLocationId);
    const isNonAdmin = currentUser?.role !== 'admin';
    const assignedBranch = currentUser?.locationId ? state.locations.find(l => l.id === currentUser.locationId)?.name : null;

    const [quickFilter, setQuickFilter] = useState<'all' | 'today' | 'yesterday' | 'cash' | 'card' | 'wallet' | 'debt' | 'void'>('all');
    const [currentPage, setCurrentPage] = useState(1);
    const PAGE_SIZE = 50;

    const todayStr = useMemo(() => {
        const d = new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }, []);

    const yesterdayStr = useMemo(() => {
        const d = new Date(Date.now() - 86400000);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }, []);

    // عزل فواتير الفرع النشط بالكامل عن الفروع الأخرى
    const branchInvoices = useMemo(() => {
        return state.invoices.filter(i => {
            const belongsToActiveBranch =
                String(i.locationId || '1') === activeLocationId ||
                (activeBranch && i.branchName && i.branchName === activeBranch.name);
            if (!belongsToActiveBranch) return false;
            if (isNonAdmin && assignedBranch && i.branchName && i.branchName !== assignedBranch) return false;
            return true;
        });
    }, [state.invoices, activeLocationId, activeBranch, isNonAdmin, assignedBranch]);

    // حساب ملخصات بطاقات الـ KPIs التفاعلية بدقة رياضية 100%
    const kpiSummary = useMemo(() => {
        let totalRevenue = 0;
        let activeCount = 0;
        let cashTotal = 0;
        let cardTotal = 0;
        let debtTotal = 0;
        let voidCount = 0;
        let voidAmount = 0;

        let todayCount = 0;
        let todayRevenue = 0;
        let yesterdayCount = 0;
        let cashCount = 0;
        let cardCount = 0;
        let walletCount = 0;
        let debtCount = 0;

        for (const inv of branchInvoices) {
            const isVoidOrRefund = inv.status === 'void' || inv.status === 'refunded';
            const invDate = inv.date ? inv.date.slice(0, 10) : '';
            const p = paymentOf(inv);

            if (isVoidOrRefund) {
                voidCount++;
                voidAmount += (inv.total || 0);
            } else {
                activeCount++;
                totalRevenue += (inv.total || 0);

                if (invDate === todayStr) {
                    todayCount++;
                    todayRevenue += (inv.total || 0);
                } else if (invDate === yesterdayStr) {
                    yesterdayCount++;
                }

                const hasCash = p.parts.some(x => x.method === 'cash');
                const hasCard = p.parts.some(x => x.method === 'card');
                const hasWallet = p.parts.some(x => x.method === 'wallet');
                const hasDebt = p.parts.some(x => x.method === 'credit');

                if (hasCash) cashCount++;
                if (hasCard) cardCount++;
                if (hasWallet) walletCount++;
                if (hasDebt) debtCount++;

                for (const part of p.parts) {
                    if (part.method === 'cash') cashTotal += (part.amount || 0);
                    else if (part.method === 'card') cardTotal += (part.amount || 0);
                    else if (part.method === 'credit') debtTotal += (part.amount || 0);
                }
            }
        }

        return {
            totalRevenue,
            activeCount,
            cashTotal,
            cardTotal,
            debtTotal,
            voidCount,
            voidAmount,
            todayCount,
            todayRevenue,
            yesterdayCount,
            cashCount,
            cardCount,
            walletCount,
            debtCount,
            allCount: branchInvoices.length
        };
    }, [branchInvoices, todayStr, yesterdayStr]);

    const filtered = useMemo(() => {
        return branchInvoices.filter(i => {
            const isVoid = i.status === 'void' || i.status === 'refunded';
            const invDate = i.date ? i.date.slice(0, 10) : '';
            const p = paymentOf(i);

            // تطبيق الفلتر السريع
            if (quickFilter === 'today' && invDate !== todayStr) return false;
            if (quickFilter === 'yesterday' && invDate !== yesterdayStr) return false;
            if (quickFilter === 'cash' && !p.parts.some(x => x.method === 'cash')) return false;
            if (quickFilter === 'card' && !p.parts.some(x => x.method === 'card')) return false;
            if (quickFilter === 'wallet' && !p.parts.some(x => x.method === 'wallet')) return false;
            if (quickFilter === 'debt' && !p.parts.some(x => x.method === 'credit')) return false;
            if (quickFilter === 'void' && !isVoid) return false;

            const matchesSearch = activeFilters.search
                ? i.customerName.toLowerCase().includes(activeFilters.search.toLowerCase()) ||
                  i.id.toString().includes(activeFilters.search) ||
                  (i.staffName && i.staffName.toLowerCase().includes(activeFilters.search.toLowerCase())) ||
                  (i.createdBy && i.createdBy.toLowerCase().includes(activeFilters.search.toLowerCase()))
                : true;

            let matchesDate = true;
            if (activeFilters.startDate) {
                const iTs = i.timestamp || new Date(i.date).getTime();
                const sTs = new Date(activeFilters.startDate).getTime();
                if (iTs < sTs) matchesDate = false;
            }
            if (activeFilters.endDate && matchesDate) {
                const iTs = i.timestamp || new Date(i.date).getTime();
                const eTs = new Date(activeFilters.endDate).getTime();
                if (iTs > eTs + 86400000) matchesDate = false;
            }

            const matchesStaff = activeFilters.staffId ? i.staffId === activeFilters.staffId : true;

            return matchesSearch && matchesDate && matchesStaff;
        });
    }, [branchInvoices, quickFilter, todayStr, yesterdayStr, activeFilters]);

    // إعادة التعيين للصفحة الأولى عند تغيير الفلاتر
    useEffect(() => {
        setCurrentPage(1);
    }, [activeFilters, quickFilter]);

    const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
    const paginatedInvoices = useMemo(() => {
        const start = (currentPage - 1) * PAGE_SIZE;
        return filtered.slice(start, start + PAGE_SIZE);
    }, [filtered, currentPage, PAGE_SIZE]);

    const handleExportPDF = () => {
        const printWindow = window.open('', '', 'width=800,height=600');
        if (!printWindow) return;

        const rowsHtml = filtered.map((inv) => {
            const rawDate = inv.date || '';
            const dStr = rawDate.slice(0, 10);
            let tStr = (inv.time || '').trim();
            if (!tStr && rawDate.includes('T')) {
                const parsed = new Date(rawDate);
                if (!isNaN(parsed.getTime())) {
                    tStr = parsed.toLocaleTimeString(language === 'ar' ? 'ar-EG' : 'en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true,
                    });
                }
            }
            const statusText = inv.status === 'cancelled'
                ? (language === 'ar' ? 'ملغاة' : 'Cancelled')
                : inv.status === 'returned'
                    ? (language === 'ar' ? 'مرتجع' : 'Returned')
                    : (language === 'ar' ? 'مكتملة' : 'Completed');
            const payText = inv.paymentMethod === 'cash'
                ? (language === 'ar' ? 'نقدي' : 'Cash')
                : inv.paymentMethod === 'card'
                    ? (language === 'ar' ? 'شبكة/بطاقة' : 'Card')
                    : inv.paymentMethod === 'debt'
                        ? (language === 'ar' ? 'آجل' : 'Debt')
                        : (inv.paymentMethod || '—');
            const staffName = inv.staffName || state.staff.find(s => s.id === inv.staffId)?.name || '—';
            const totalVal = Number(inv.total || 0);
            return `
                <tr>
                    <td class="num">#${inv.id}</td>
                    <td dir="ltr" class="date">${escapeHtml(dStr)}${tStr ? `<span class="time"> • ${escapeHtml(tStr)}</span>` : ''}</td>
                    <td>${escapeHtml(inv.customerName || '—')}</td>
                    <td>${escapeHtml(staffName)}</td>
                    <td>${escapeHtml(payText)}</td>
                    <td>${escapeHtml(statusText)}</td>
                    <td class="num bold">${totalVal.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ${escapeHtml(t('currency'))}</td>
                </tr>
            `;
        }).join('');

        const totalSum = filtered
            .filter(i => i.status !== 'cancelled')
            .reduce((acc, i) => acc + Number(i.total || 0), 0);

        const html = `
            <!doctype html>
            <html dir="${language === 'ar' ? 'rtl' : 'ltr'}">
            <head>
                <meta charset="utf-8" />
                <title>${t('invoices_list_title')}</title>
                <style>
                    @page { size: A4; margin: 7mm; }
                    * { box-sizing: border-box; }
                    body {
                        font-family: 'Tahoma', 'Cairo', Arial, sans-serif;
                        font-weight: 700;
                        padding: 8px;
                        margin: 0;
                        color: #000000;
                        background: #ffffff;
                        font-size: 13.5px;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2.5px solid #000000; padding-bottom: 10px; margin-bottom: 12px; }
                    .header h2 { margin: 0; font-size: 20px; font-weight: 800; color: #000000; }
                    .meta { font-size: 12.5px; color: #1e293b; margin-top: 4px; font-weight: 700; }
                    table { width: 100%; border-collapse: collapse; margin-top: 6px; border: 1.5px solid #000000; }
                    th, td { border: 1px solid #334155; padding: 9px 10px; text-align: ${language === 'ar' ? 'right' : 'left'}; color: #000000; font-weight: 700; }
                    th { background-color: #e2e8f0; font-size: 13.5px; font-weight: 800; border-bottom: 2px solid #000000; }
                    tbody tr:nth-child(even) { background-color: #f8fafc; }
                    tfoot td { background-color: #ecfdf5; font-size: 14.5px; font-weight: 800; border-top: 2px solid #000000; }
                    .num { font-family: 'Tahoma', Arial, sans-serif; white-space: nowrap; font-weight: 800; }
                    .date { font-family: 'Tahoma', Arial, sans-serif; font-size: 12.5px; white-space: nowrap; font-weight: 700; }
                    .time { color: #1e293b; font-size: 12px; }
                    .bold { font-weight: 800; }
                </style>
            </head>
            <body>
                <div class="header">
                    <div>
                        <h2>${language === 'ar' ? 'تقرير المبيعات والفواتير' : 'Sales & Invoices Report'} — ${escapeHtml(activeBranch?.name || state.settings.storeName || 'Flare One')}</h2>
                        <div class="meta">${language === 'ar' ? 'تاريخ التصدير:' : 'Exported:'} ${new Date().toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-US')} — ${new Date().toLocaleTimeString(language === 'ar' ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit', hour12: true })} • ${language === 'ar' ? 'عدد الفواتير:' : 'Count:'} ${filtered.length}</div>
                    </div>
                </div>
                <table>
                    <thead>
                        <tr>
                            <th>${language === 'ar' ? 'رقم الفاتورة' : 'Invoice #'}</th>
                            <th>${language === 'ar' ? 'التاريخ والوقت' : 'Date & Time'}</th>
                            <th>${language === 'ar' ? 'العميل' : 'Customer'}</th>
                            <th>${language === 'ar' ? 'الموظف' : 'Staff'}</th>
                            <th>${language === 'ar' ? 'طريقة الدفع' : 'Payment'}</th>
                            <th>${language === 'ar' ? 'الحالة' : 'Status'}</th>
                            <th>${language === 'ar' ? 'الإجمالي' : 'Total'}</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml || `<tr><td colspan="7" style="text-align:center;padding:16px;">${language === 'ar' ? 'لا توجد فواتير' : 'No invoices'}</td></tr>`}
                    </tbody>
                    <tfoot>
                        <tr>
                            <td colspan="6">${language === 'ar' ? 'إجمالي المبيعات (بدون الملغاة)' : 'Total Sales (excl. cancelled)'}</td>
                            <td class="num">${totalSum.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ${escapeHtml(t('currency'))}</td>
                        </tr>
                    </tfoot>
                </table>
            </body>
            </html>
        `;

        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.onload = () => {
            try { printWindow.focus(); printWindow.print(); } catch { /* ignore */ }
            setTimeout(() => { try { printWindow.close(); } catch { /* ignore */ } }, 500);
        };
    };

    // استخراج بيانات العميل الكاملة لربطه بالملف الشخصي
    const getInvoiceCustomer = (invoice: Invoice): Customer => {
        return (state.customers || []).find(
            c => (invoice.customerId && c.id === invoice.customerId) ||
                 (c.name && invoice.customerName && c.name.trim() === invoice.customerName.trim())
        ) || {
            id: invoice.customerId || 0,
            name: invoice.customerName,
            phone: '',
            balance: 0,
            totalSpent: invoice.total,
            lastVisit: invoice.date || new Date().toISOString()
        };
    };

    // معاينة الفاتورة الفعلية كملف PDF مباشر
    const handleViewInvoicePdf = async (invoice: Invoice, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        addToast(language === 'ar' ? `جاري فتح معاينة الفاتورة #${invoice.id} كـ PDF...` : `Opening invoice #${invoice.id} PDF preview...`, 'info');
        try {
            await viewInvoicePdf(invoice, {
                shopName: state.settings.shopName,
                phone: state.settings.phone,
                address: state.settings.address,
                branchName: invoice.branchName || activeBranch?.name
            });
        } catch {
            addToast(language === 'ar' ? 'حدث خطأ أثناء فتح ملف الـ PDF' : 'Error opening PDF preview', 'error');
        }
    };

    // معالج مشاركة الواتساب
    const handleWhatsAppShare = async (invoice: Invoice, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        const customer = getInvoiceCustomer(invoice);
        addToast(language === 'ar' ? 'جاري تجهيز وتنزيل ملف الفاتورة PDF للواتساب...' : 'Preparing invoice PDF for WhatsApp...', 'info');
        try {
            const res = await openInvoiceWhatsApp(invoice, customer?.phone || (invoice as any).phone || '', {
                shopName: state.settings.shopName,
                phone: state.settings.phone,
                address: state.settings.address,
                branchName: invoice.branchName
            });
            if (res.sharedVia === 'native_share') {
                addToast(language === 'ar' ? 'تمت مشاركة الفاتورة PDF بنجاح!' : 'Invoice PDF shared successfully!', 'success');
            } else {
                addToast(
                    language === 'ar'
                        ? `تم تجهيز الفاتورة وفتح الواتساب وتنزيل ملف الـ PDF (${res.fileName}) لمشاركته في المحادثة`
                        : `Downloaded ${res.fileName} and opened WhatsApp to attach and share`,
                    'success'
                );
            }
        } catch {
            addToast(language === 'ar' ? 'حدث خطأ أثناء إنشاء ملف الـ PDF' : 'Error generating PDF', 'error');
        }
    };

    // عنصر عرض التفاصيل (Invoice Details Panel)
    const renderInvoiceDetails = (invoice: Invoice) => {
        const p = paymentOf(invoice);
        const customer = getInvoiceCustomer(invoice);
        const items = invoice.items || [];
        const invTimestamp = invoice.timestamp || (invoice.date ? new Date(invoice.date).getTime() : 0);
        const discAmt = typeof (invoice as any).discountAmount === 'number'
            ? round2((invoice as any).discountAmount)
            : round2(((invoice.subtotal || 0) * (invoice.discountPercent || 0)) / 100);
        const taxAmt = typeof invoice.taxAmount === 'number'
            ? round2(invoice.taxAmount)
            : round2((Math.max(0, (invoice.subtotal || 0) - discAmt) * (invoice.taxPercent || 0)) / 100);

        return (
            <div className="space-y-4 animate-fade-in text-right">
                {/* 1. شريط الحالة والإجراءات المنفصلة: معاينة PDF | طباعة | واتساب */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70">
                    <div className="flex items-center gap-3">
                        <span className="w-10 h-10 rounded-xl bg-primary-500/15 text-primary-600 dark:text-primary-400 border border-primary-500/20 flex items-center justify-center font-mono font-black text-sm shrink-0">
                            #{invoice.id}
                        </span>
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                    invoice.status === 'void' || invoice.status === 'refunded'
                                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25'
                                        : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25'
                                }`}>
                                    {invoice.status === 'void' ? (language === 'ar' ? 'ملغاة' : 'Void') :
                                     invoice.status === 'refunded' ? (language === 'ar' ? 'مرتجعة' : 'Refunded') :
                                     (language === 'ar' ? 'مدفوعة ومكتملة' : 'Paid')}
                                </span>
                                <span className="text-xs font-mono font-black text-emerald-600 dark:text-emerald-400">
                                    {round2(invoice.total).toLocaleString('en-US')} {t('egp')}
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5 font-mono">
                                <Clock size={12} />
                                <span>
                                    {(invoice.date || '').slice(0, 10)}
                                    {invTimestamp > 0 && ` • ${new Date(invTimestamp).toLocaleTimeString(language === 'ar' ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}`}
                                </span>
                                {invTimestamp > 0 && (
                                    <span className="font-sans">· {formatRelativeTime(invTimestamp, language)}</span>
                                )}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                        {/* زر المعاينة المستقل — يعرض الفاتورة الفعلية كـ PDF */}
                        <button
                            type="button"
                            onClick={(e) => handleViewInvoicePdf(invoice, e)}
                            className="h-9 px-3.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-primary-500/10 text-slate-800 dark:text-slate-100 hover:text-primary-600 dark:hover:text-primary-400 font-bold text-xs border border-slate-200 dark:border-slate-700 hover:border-primary-500/40 flex items-center gap-1.5 shadow-2xs cursor-pointer transition-all active:scale-95"
                            title={language === 'ar' ? 'معاينة الفاتورة الفعلية كملف PDF' : 'Preview actual invoice as PDF'}
                        >
                            <Eye size={14} className="text-primary-500" />
                            <span>{language === 'ar' ? 'معاينة PDF' : 'Preview PDF'}</span>
                        </button>

                        {/* زر الطباعة المستقل */}
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); openReprint(invoice); }}
                            className="h-9 px-3.5 rounded-xl bg-primary-600 hover:bg-primary-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer transition-all active:scale-95"
                            title={language === 'ar' ? 'طباعة الإيصال الحراري' : 'Print Receipt'}
                        >
                            <Printer size={14} />
                            <span>{language === 'ar' ? 'طباعة' : 'Print'}</span>
                        </button>

                        {/* زر إرسال واتساب */}
                        <button
                            type="button"
                            onClick={(e) => handleWhatsAppShare(invoice, e)}
                            className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer transition-all active:scale-95"
                        >
                            <MessageSquare size={14} />
                            <span>{language === 'ar' ? 'إرسال واتساب' : 'WhatsApp'}</span>
                        </button>
                    </div>
                </div>

                {/* 2. بطاقات المعلومات الثلاث المتوازنة */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {/* Customer Info Card */}
                    <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 flex flex-col justify-between space-y-2">
                        <div>
                            <div className="flex items-center justify-between text-xs font-bold text-slate-400 pb-2 mb-2 border-b border-slate-100 dark:border-slate-700/60">
                                <span className="flex items-center gap-1.5">
                                    <User size={13} className="text-primary-500" />
                                    <span>{language === 'ar' ? 'بيانات العميل' : 'Customer Info'}</span>
                                </span>
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); setSelectedCustomer(customer); }}
                                    className="text-primary-600 dark:text-primary-400 hover:underline cursor-pointer text-[11px] font-bold"
                                >
                                    {language === 'ar' ? 'الملف الكامل' : 'Profile'}
                                </button>
                            </div>
                            <p className="text-sm font-black text-slate-900 dark:text-white truncate">
                                {invoice.customerName || (language === 'ar' ? 'عميل نقدي' : 'Cash Client')}
                            </p>
                            <p className="text-xs text-slate-400 font-mono mt-1">
                                {customer.phone || (invoice as any).phone || (language === 'ar' ? 'بدون رقم هاتف مسجل' : 'No phone')}
                            </p>
                        </div>
                        {customer.balance !== undefined && customer.balance > 0 && (
                            <div className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 px-2.5 py-1 rounded-lg font-bold">
                                {language === 'ar' ? `مديونية حالية: ${round2(customer.balance)} ج.م` : `Debt: ${round2(customer.balance)} EGP`}
                            </div>
                        )}
                        {invoice.notes && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/60 p-2 rounded-lg border border-slate-200/70 dark:border-slate-700/60">
                                {invoice.notes}
                            </p>
                        )}
                    </div>

                    {/* Staff & Operational Info Card */}
                    <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400 pb-2 border-b border-slate-100 dark:border-slate-700/60">
                            <Scissors size={13} className="text-primary-500" />
                            <span>{language === 'ar' ? 'الموظف والفرع' : 'Staff & Branch'}</span>
                        </div>
                        <div className="space-y-1.5 text-xs">
                            <div className="flex justify-between items-center gap-2">
                                <span className="text-slate-500 dark:text-slate-400">{language === 'ar' ? 'المصفف / الموظف' : 'Stylist'}</span>
                                <span className="font-bold text-slate-900 dark:text-slate-100 truncate">{invoice.staffName || '-'}</span>
                            </div>
                            <div className="flex justify-between items-center gap-2">
                                <span className="text-slate-500 dark:text-slate-400">{language === 'ar' ? 'مسجل الفاتورة' : 'Cashier'}</span>
                                <span className="font-bold text-slate-700 dark:text-slate-300 font-mono truncate">{invoice.createdBy || '-'}</span>
                            </div>
                            <div className="flex justify-between items-center gap-2">
                                <span className="text-slate-500 dark:text-slate-400">{language === 'ar' ? 'الفرع' : 'Branch'}</span>
                                <span className="font-bold text-primary-600 dark:text-primary-400 truncate">{invoice.branchName || activeBranch?.name || 'الرئيسي'}</span>
                            </div>
                        </div>
                    </div>

                    {/* Payment Breakdown Card */}
                    <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400 pb-2 border-b border-slate-100 dark:border-slate-700/60">
                            <Wallet size={13} className="text-emerald-500" />
                            <span>{language === 'ar' ? 'تفصيل الدفع والسداد' : 'Payment Breakdown'}</span>
                        </div>
                        <div className="space-y-1.5 text-xs">
                            <div className="flex justify-between items-center gap-2">
                                <span className="text-slate-500 dark:text-slate-400">{language === 'ar' ? 'طريقة الدفع' : 'Method'}</span>
                                <span className="font-bold text-primary-600 dark:text-primary-400">{t(p.method)}</span>
                            </div>
                            {p.parts.length > 1 && (
                                <div className="bg-slate-50 dark:bg-slate-900/60 p-2 rounded-xl border border-slate-200/70 dark:border-slate-700/60 space-y-1">
                                    {p.parts.map((pt, idx) => (
                                        <div key={idx} className="flex justify-between text-[11px] font-mono">
                                            <span className="text-slate-500 dark:text-slate-400 font-sans">{t(pt.method)}</span>
                                            <span className="font-bold text-slate-700 dark:text-slate-200">{round2(pt.amount)} {t('egp')}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {(invoice.received !== undefined && invoice.received > 0) && (
                                <div className="flex justify-between items-center gap-2">
                                    <span className="text-slate-500 dark:text-slate-400">{language === 'ar' ? 'المستلم نقداً' : 'Received'}</span>
                                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{round2(invoice.received)} {t('egp')}</span>
                                </div>
                            )}
                            {(invoice.change !== undefined && invoice.change > 0) && (
                                <div className="flex justify-between items-center gap-2">
                                    <span className="text-slate-500 dark:text-slate-400">{language === 'ar' ? 'الباقي للعميل' : 'Change'}</span>
                                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400">{round2(invoice.change)} {t('egp')}</span>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* 3. جدول بنود الفاتورة والخدمات */}
                <div className="rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-700/70 bg-white dark:bg-slate-800/70">
                    <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200/80 dark:border-slate-700/70 flex justify-between items-center">
                        <span className="text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                            <Package size={14} className="text-primary-500" />
                            <span>{language === 'ar' ? 'بنود الفاتورة والخدمات' : 'Invoice Items & Services'}</span>
                            <span className="px-1.5 py-0.5 rounded-full bg-primary-500/10 text-primary-600 dark:text-primary-400 font-mono text-[10px] font-bold">
                                {items.length}
                            </span>
                        </span>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-right">
                            <thead className="bg-slate-50/70 dark:bg-slate-900/50 text-slate-400 font-bold border-b border-slate-100 dark:border-slate-700/60">
                                <tr>
                                    <th className="px-4 py-2.5 w-10">#</th>
                                    <th className="px-4 py-2.5">{language === 'ar' ? 'الصنف / الخدمة' : 'Item / Service'}</th>
                                    <th className="px-4 py-2.5 text-center">{language === 'ar' ? 'الكمية' : 'Qty'}</th>
                                    <th className="px-4 py-2.5">{language === 'ar' ? 'سعر الوحدة' : 'Price'}</th>
                                    <th className="px-4 py-2.5 text-left">{language === 'ar' ? 'الإجمالي' : 'Subtotal'}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                                {items.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-4 py-5 text-center text-slate-400">
                                            {language === 'ar' ? 'لا توجد بنود مسجلة' : 'No items'}
                                        </td>
                                    </tr>
                                ) : (
                                    items.map((item, idx) => (
                                        <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/30">
                                            <td className="px-4 py-2.5 text-slate-400 font-mono">{idx + 1}</td>
                                            <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-slate-100">
                                                <div>{item.name}</div>
                                                {item.modifiers && item.modifiers.length > 0 && (
                                                    <div className="text-[10px] text-slate-400 font-normal mt-0.5">
                                                        {item.modifiers.map(m => `+ ${m.name} (${m.price} ج.م)`).join(' · ')}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-2.5 text-center font-mono font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                                                ×{item.quantity}
                                            </td>
                                            <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                                                {round2(item.price)} {t('egp')}
                                            </td>
                                            <td className="px-4 py-2.5 text-left font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                                {round2(item.price * item.quantity)} {t('egp')}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                            <tfoot className="bg-slate-50 dark:bg-slate-900/60 font-bold border-t border-slate-200 dark:border-slate-700">
                                {discAmt > 0 && (
                                    <tr>
                                        <td colSpan={4} className="px-4 py-1.5 text-slate-500 text-left">
                                            {language === 'ar' ? 'الخصم:' : 'Discount:'}
                                        </td>
                                        <td className="px-4 py-1.5 text-left text-rose-500 font-mono tabular-nums">
                                            -{discAmt} {t('egp')}
                                        </td>
                                    </tr>
                                )}
                                {taxAmt > 0 && (
                                    <tr>
                                        <td colSpan={4} className="px-4 py-1.5 text-slate-500 text-left">
                                            {language === 'ar' ? `الضريبة${invoice.taxPercent ? ` (${invoice.taxPercent}%)` : ''}:` : 'Tax:'}
                                        </td>
                                        <td className="px-4 py-1.5 text-left text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                                            +{taxAmt} {t('egp')}
                                        </td>
                                    </tr>
                                )}
                                <tr>
                                    <td colSpan={4} className="px-4 py-2.5 text-slate-800 dark:text-slate-100 text-sm text-left">
                                        {language === 'ar' ? 'الإجمالي النهائي المطلوب:' : 'Final Total:'}
                                    </td>
                                    <td className="px-4 py-2 text-left text-base text-emerald-600 dark:text-emerald-400 font-mono font-black">
                                        {round2(invoice.total)} {t('egp')}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="space-y-6 animate-fade-in pb-16">
            {/* التبويب الموحّد بين سجل الفواتير والمرتجعات */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60">
                    <button
                        type="button"
                        onClick={() => setSubTab('invoices')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                            subTab === 'invoices'
                                ? 'bg-primary-600 text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        <FileText size={15} />
                        <span>{language === 'ar' ? 'سجل الفواتير' : 'Invoices'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setSubTab('returns')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                            subTab === 'returns'
                                ? 'bg-primary-600 text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        <RefreshCw size={15} />
                        <span>{t('returns')}</span>
                    </button>
                </div>
            </div>

            {subTab === 'returns' ? (
                <ReturnsPage />
            ) : (
                <>
            {/* Header & Controls */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 shadow-xs">
                <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-xl bg-primary-600 text-white flex items-center justify-center shadow-xs shrink-0">
                        <FileText size={18} />
                    </span>
                    <div>
                        <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-slate-100 leading-tight">
                            {t('invoices')}
                        </h2>
                        <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400">
                            {language === 'ar'
                                ? 'اضغط على أي فاتورة عشان تشوف تفاصيلها كاملة'
                                : 'Click any invoice to view full details'}
                        </p>
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto">
                    <Button onClick={handleExportPDF} variant="secondary" className="px-3 hidden md:flex" title={t('export_pdf')}>
                        <FileText size={16} className="mr-1.5" /> {t('export_pdf')}
                    </Button>

                    <Button
                        onClick={() => {
                            const headers = ['رقم الفاتورة', 'اسم العميل', 'الفرع', 'التاريخ', 'الإجمالي', 'طريقة الدفع', 'الموظف', 'بواسطة'];
                            const rows = filtered.map(inv => [
                                `#${inv.id}`,
                                inv.customerName,
                                inv.branchName || 'الرئيسي',
                                inv.date,
                                inv.total,
                                t(inv.paymentMethod),
                                inv.staffName || '-',
                                inv.createdBy || '-'
                            ]);
                            exportToCSV(`فواتير_${new Date().toISOString().slice(0, 10)}`, headers, rows);
                        }}
                        variant="secondary"
                        className="px-3 hidden md:flex"
                        title="تصدير إكسل Excel"
                    >
                        <FileText size={16} className="mr-1.5 text-emerald-600" /> Excel
                    </Button>

                    {/* حقل البحث */}
                    <div className="relative flex-1 md:w-64">
                        <Search className="absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                        <input
                            type="text"
                            placeholder={t('search_placeholder')}
                            value={activeFilters.search}
                            onChange={(e) => setActiveFilters({ ...activeFilters, search: e.target.value })}
                            className="ps-9 pe-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 w-full outline-none focus:ring-2 focus:ring-primary-500 text-xs font-medium transition-all shadow-xs"
                        />
                    </div>

                    <Button variant="secondary" onClick={() => setShowFilterModal(true)} className="px-3">
                        <Filter size={18} className="me-1.5" /> {t('filter')}
                        {(activeFilters.startDate || activeFilters.endDate || activeFilters.staffId) && (
                            <div className="w-2 h-2 bg-red-500 rounded-full absolute top-1 right-1" />
                        )}
                    </Button>
                </div>
            </div>

            <FilterModal
                isOpen={showFilterModal}
                onClose={() => setShowFilterModal(false)}
                onApply={setActiveFilters}
                initialFilters={activeFilters}
                showSearch={false}
                staffList={state.staff}
            />

            {/* 4 Interactive KPI Cards with 1-Click Filtering */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                {/* Card 1: Today's Revenue */}
                <div
                    onClick={() => setQuickFilter(prev => prev === 'today' ? 'all' : 'today')}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden group select-none ${
                        quickFilter === 'today'
                            ? 'bg-emerald-500/10 border-emerald-500/50 shadow-md shadow-emerald-500/10 ring-2 ring-emerald-500/30'
                            : 'bg-white/70 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800/80 hover:border-emerald-500/40 hover:bg-slate-50/50 dark:hover:bg-slate-800/50'
                    }`}
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                            {language === 'ar' ? 'مبيعات اليوم' : "Today's Sales"}
                        </span>
                        <span className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                            <DollarSign size={16} />
                        </span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-1.5">
                        <span className="text-2xl font-black font-mono text-slate-900 dark:text-white">
                            {round2(kpiSummary.todayRevenue)}
                        </span>
                        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            {t('egp')}
                        </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{language === 'ar' ? `${kpiSummary.todayCount} فاتورة اليوم` : `${kpiSummary.todayCount} today`}</span>
                        <span className="font-mono text-slate-400">{language === 'ar' ? 'إجمالي:' : 'Total:'} {round2(kpiSummary.totalRevenue)}</span>
                    </div>
                    {quickFilter === 'today' && (
                        <div className="absolute top-2 start-2 w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    )}
                </div>

                {/* Card 2: Total Invoices */}
                <div
                    onClick={() => setQuickFilter('all')}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden group select-none ${
                        quickFilter === 'all'
                            ? 'bg-primary-500/10 border-primary-500/50 shadow-md shadow-primary-500/10 ring-2 ring-primary-500/30'
                            : 'bg-white/70 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800/80 hover:border-primary-500/40 hover:bg-slate-50/50 dark:hover:bg-slate-800/50'
                    }`}
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                            {language === 'ar' ? 'إجمالي الفواتير' : 'Total Invoices'}
                        </span>
                        <span className="w-8 h-8 rounded-xl bg-primary-500/15 text-primary-600 dark:text-primary-400 flex items-center justify-center">
                            <FileText size={16} />
                        </span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-1.5">
                        <span className="text-2xl font-black font-mono text-slate-900 dark:text-white">
                            {kpiSummary.activeCount}
                        </span>
                        <span className="text-xs font-bold text-slate-400">
                            {language === 'ar' ? 'فاتورة' : 'invoices'}
                        </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{language === 'ar' ? 'المعروض حالياً:' : 'Filtered:'} <strong className="font-mono text-primary-500">{filtered.length}</strong></span>
                        <span>{language === 'ar' ? 'نقرة للكل' : 'Click for all'}</span>
                    </div>
                    {quickFilter === 'all' && (
                        <div className="absolute top-2 start-2 w-2 h-2 rounded-full bg-primary-500 animate-pulse" />
                    )}
                </div>

                {/* Card 3: Cash vs Card */}
                <div
                    onClick={() => setQuickFilter(prev => prev === 'cash' ? 'card' : prev === 'card' ? 'all' : 'cash')}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden group select-none ${
                        quickFilter === 'cash' || quickFilter === 'card'
                            ? 'bg-sky-500/10 border-sky-500/50 shadow-md shadow-sky-500/10 ring-2 ring-sky-500/30'
                            : 'bg-white/70 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800/80 hover:border-sky-500/40 hover:bg-slate-50/50 dark:hover:bg-slate-800/50'
                    }`}
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                            {language === 'ar' ? 'كاش / فيزا' : 'Cash / Card'}
                        </span>
                        <span className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                            <CreditCard size={16} />
                        </span>
                    </div>
                    <div className="mt-2 flex items-baseline justify-between gap-1">
                        <div className="flex items-baseline gap-1">
                            <span className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400">
                                {round2(kpiSummary.cashTotal)}
                            </span>
                            <span className="text-[10px] text-slate-400">{language === 'ar' ? 'كاش' : 'Cash'}</span>
                        </div>
                        <span className="text-slate-300 dark:text-slate-700">|</span>
                        <div className="flex items-baseline gap-1">
                            <span className="text-lg font-black font-mono text-sky-600 dark:text-sky-400">
                                {round2(kpiSummary.cardTotal)}
                            </span>
                            <span className="text-[10px] text-slate-400">{language === 'ar' ? 'فيزا' : 'Card'}</span>
                        </div>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{language === 'ar' ? `${kpiSummary.cashCount} كاش` : `${kpiSummary.cashCount} cash`}</span>
                        <span>{language === 'ar' ? `${kpiSummary.cardCount} فيزا` : `${kpiSummary.cardCount} card`}</span>
                    </div>
                    {(quickFilter === 'cash' || quickFilter === 'card') && (
                        <div className="absolute top-2 start-2 w-2 h-2 rounded-full bg-sky-500 animate-pulse" />
                    )}
                </div>

                {/* Card 4: Void & Refunded */}
                <div
                    onClick={() => setQuickFilter(prev => prev === 'void' ? 'all' : 'void')}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden group select-none ${
                        quickFilter === 'void'
                            ? 'bg-rose-500/10 border-rose-500/50 shadow-md shadow-rose-500/10 ring-2 ring-rose-500/30'
                            : 'bg-white/70 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-800/80 hover:border-rose-500/40 hover:bg-slate-50/50 dark:hover:bg-slate-800/50'
                    }`}
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                            {language === 'ar' ? 'الملغاة والمرتجعة' : 'Void / Refunded'}
                        </span>
                        <span className="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                            <AlertCircle size={16} />
                        </span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-1.5">
                        <span className="text-2xl font-black font-mono text-rose-600 dark:text-rose-400">
                            {kpiSummary.voidCount}
                        </span>
                        <span className="text-xs font-bold text-slate-400">
                            {language === 'ar' ? 'فاتورة' : 'invoices'}
                        </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{language === 'ar' ? 'مسترجع:' : 'Voided:'}</span>
                        <span className="font-mono font-bold text-rose-500">{round2(kpiSummary.voidAmount)} {t('egp')}</span>
                    </div>
                    {quickFilter === 'void' && (
                        <div className="absolute top-2 start-2 w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                    )}
                </div>
            </div>

            {/* Quick Filter Pills Bar with Live Counters */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none text-xs font-bold">
                {[
                    { id: 'all', label: language === 'ar' ? 'الكل' : 'All', count: kpiSummary.allCount },
                    { id: 'today', label: language === 'ar' ? 'اليوم' : 'Today', count: kpiSummary.todayCount },
                    { id: 'yesterday', label: language === 'ar' ? 'أمس' : 'Yesterday', count: kpiSummary.yesterdayCount },
                    { id: 'cash', label: language === 'ar' ? 'نقداً (كاش)' : 'Cash', count: kpiSummary.cashCount },
                    { id: 'card', label: language === 'ar' ? 'فيزا / بطاقة' : 'Card', count: kpiSummary.cardCount },
                    { id: 'wallet', label: language === 'ar' ? 'محفظة' : 'Wallet', count: kpiSummary.walletCount },
                    { id: 'debt', label: language === 'ar' ? 'آجل / ذمم' : 'Debt', count: kpiSummary.debtCount },
                    { id: 'void', label: language === 'ar' ? 'ملغاة / مرتجعة' : 'Void / Refunded', count: kpiSummary.voidCount },
                ].map(pill => {
                    const isActive = quickFilter === pill.id;
                    return (
                        <button
                            key={pill.id}
                            type="button"
                            onClick={() => setQuickFilter(pill.id as any)}
                            className={`px-3.5 py-2 rounded-xl border flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap text-xs font-bold ${
                                isActive
                                    ? 'bg-primary-600 text-white border-primary-600 shadow-sm shadow-primary-600/20'
                                    : 'bg-white/80 dark:bg-slate-900/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-primary-500/40 hover:text-primary-600 dark:hover:text-primary-400'
                            }`}
                        >
                            <span>{pill.label}</span>
                            <span className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-black ${
                                isActive
                                    ? 'bg-white/20 text-white'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                            }`}>
                                {pill.count}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* Invoices Listing Container */}
            <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl rounded-3xl border border-slate-200/80 dark:border-slate-800/80 shadow-sm overflow-hidden" id="invoices-table">
                {filtered.length === 0 ? (
                    <EmptyState
                        icon={FileText}
                        title={t('no_data')}
                        description={activeFilters.search || activeFilters.startDate || activeFilters.endDate || activeFilters.staffId ? t('search_placeholder') : undefined}
                    />
                ) : (
                    <>
                        {/* 1. Mobile Cards View (Optimized for Mobile/Touch Screens) */}
                        <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                            {paginatedInvoices.map((invoice, idx) => {
                                const rowKey = `inv-mobile-${invoice.id}-${invoice.timestamp || idx}`;
                                const isSelected = selectedDetailInvoice?.id === invoice.id && selectedDetailInvoice?.timestamp === invoice.timestamp;
                                const p = paymentOf(invoice);

                                return (
                                    <div
                                        key={rowKey}
                                        className={`p-4 transition-colors ${
                                            isSelected
                                                ? 'bg-primary-500/5 dark:bg-primary-500/10'
                                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                                        }`}
                                    >
                                        {/* Card Top Row: ID, Date, Amount */}
                                        <div
                                            onClick={() => setSelectedDetailInvoice(invoice)}
                                            className="flex items-start justify-between gap-3 cursor-pointer select-none"
                                        >
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); setSelectedDetailInvoice(invoice); }}
                                                    className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                                                        isSelected ? 'bg-primary-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                                                    }`}
                                                >
                                                    <Eye size={14} />
                                                </button>
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-mono font-black text-slate-900 dark:text-slate-100 text-sm">
                                                            #{invoice.id}
                                                        </span>
                                                        <span className="text-[11px] text-slate-400 font-mono">
                                                            {invoice.date}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200 mt-0.5">
                                                        {invoice.customerName}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="text-left">
                                                <div className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400">
                                                    {invoice.total} {t('egp')}
                                                </div>
                                                <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-50 dark:bg-primary-950/60 text-primary-600 dark:text-primary-300 border border-primary-200/50 dark:border-primary-800/40">
                                                    {t(p.method)}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Card Actions Bar on Mobile */}
                                        <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
                                            <button
                                                type="button"
                                                onClick={() => setSelectedDetailInvoice(invoice)}
                                                className="text-xs font-bold text-primary-600 dark:text-primary-400 flex items-center gap-1.5 cursor-pointer py-1"
                                            >
                                                <Eye size={14} />
                                                <span>{language === 'ar' ? 'عرض تفاصيل الفاتورة' : 'View Full Details'}</span>
                                            </button>

                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); openReprint(invoice); }}
                                                    className="px-2.5 py-1.5 text-xs font-bold rounded-xl text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-900/30 border border-primary-200 dark:border-primary-800/50 flex items-center gap-1 cursor-pointer"
                                                >
                                                    <Eye size={13} />
                                                    <span>{language === 'ar' ? 'معاينة' : 'Preview'}</span>
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={(e) => handleWhatsAppShare(invoice, e)}
                                                    className="p-1.5 rounded-xl text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/40 cursor-pointer"
                                                    title="WhatsApp"
                                                >
                                                    <MessageSquare size={15} />
                                                </button>

                                                {currentUser?.role === 'admin' && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.stopPropagation(); setInvoiceToVoid(invoice); }}
                                                        className="p-1.5 rounded-xl text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/40 cursor-pointer"
                                                        title={language === 'ar' ? 'إلغاء الفاتورة' : 'Void'}
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                    </div>
                                );
                            })}
                        </div>

                        {/* 2. Desktop Table View with Expandable Rows */}
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-sm text-right text-slate-600 dark:text-slate-300">
                                <thead className="text-xs text-slate-500 dark:text-slate-400 font-semibold bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700/80 whitespace-nowrap">
                                    <tr>
                                        <th className="px-2 py-3 w-8 text-center"></th>
                                        <th className="px-2 py-3">#</th>
                                        <th className="px-2.5 py-3">{t('customer_name')}</th>
                                        <th className="px-2.5 py-3">{t('date')}</th>
                                        <th className="px-2.5 py-3">{t('total')}</th>
                                        <th className="px-2.5 py-3">{t('payment_details')}</th>
                                        <th className="px-2.5 py-3">{t('barber')}</th>
                                        <th className="px-2.5 py-3">{t('created_by')}</th>
                                        <th className="px-2.5 py-3 text-center">{t('actions')}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                                    {paginatedInvoices.map((invoice, idx) => {
                                        const rowKey = `inv-desktop-${invoice.id}-${invoice.timestamp || idx}`;
                                        const isSelected = selectedDetailInvoice?.id === invoice.id && selectedDetailInvoice?.timestamp === invoice.timestamp;
                                        const p = paymentOf(invoice);
                                        const label = t(p.method);

                                        return (
                                            <React.Fragment key={rowKey}>
                                                <tr
                                                    onClick={() => setSelectedDetailInvoice(invoice)}
                                                    className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer ${
                                                        isSelected ? 'bg-primary-500/5 dark:bg-primary-500/10' : ''
                                                    }`}
                                                >
                                                    {/* Open Details Modal Icon */}
                                                    <td className="px-2 py-3 text-center">
                                                        <button
                                                            type="button"
                                                            onClick={(e) => { e.stopPropagation(); setSelectedDetailInvoice(invoice); }}
                                                            className={`w-6 h-6 rounded-lg flex items-center justify-center transition-colors ${
                                                                isSelected ? 'bg-primary-600 text-white' : 'text-slate-400 hover:text-primary-600'
                                                            }`}
                                                            title={language === 'ar' ? 'عرض تفاصيل الفاتورة' : 'View details'}
                                                        >
                                                            <Eye size={14} />
                                                        </button>
                                                    </td>

                                                    {/* Invoice ID & Status */}
                                                    <td className="px-2 py-3 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap text-xs">
                                                        <span className="font-bold">
                                                             #{invoice.id}
                                                        </span>
                                                        {invoice.status === 'void' && (
                                                            <span className="ms-1 px-1.5 py-0.5 rounded text-[10px] bg-rose-500/15 text-rose-500 font-bold border border-rose-500/30">
                                                                {language === 'ar' ? 'ملغاة' : 'Void'}
                                                            </span>
                                                        )}
                                                        {invoice.status === 'refunded' && (
                                                            <span className="ms-1 px-1.5 py-0.5 rounded text-[10px] bg-rose-500/15 text-rose-500 font-bold border border-rose-500/30">
                                                                {language === 'ar' ? 'مرتجعة' : 'Refund'}
                                                            </span>
                                                        )}
                                                    </td>

                                                    {/* Customer Name */}
                                                    <td className="px-2.5 py-3 font-medium max-w-[145px]">
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setSelectedCustomer(getInvoiceCustomer(invoice));
                                                            }}
                                                            className="text-slate-900 dark:text-slate-100 hover:text-primary-600 dark:hover:text-primary-400 font-bold hover:underline cursor-pointer text-right inline-flex items-center gap-1 transition-colors group max-w-full"
                                                            title={language === 'ar' ? 'فتح ملف العميل وعرض كافة فواتيره' : 'Open Customer Profile'}
                                                        >
                                                            <span className="truncate">{invoice.customerName}</span>
                                                            <User size={12} className="text-primary-500 opacity-60 group-hover:opacity-100 transition-opacity shrink-0" />
                                                        </button>
                                                    </td>

                                                    {/* Date */}
                                                    <td className="px-2.5 py-3 text-slate-500 dark:text-slate-400 text-xs font-mono whitespace-nowrap" dir="ltr">{invoice.date}</td>

                                                    {/* Total */}
                                                    <td className="px-2.5 py-3 font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap font-mono text-xs sm:text-sm">
                                                        {invoice.total} {t('egp')}
                                                    </td>

                                                    {/* Payment Details */}
                                                    <td className="px-2.5 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                                        {p.parts.length > 1 ? (
                                                            <span
                                                                title={p.parts.map(x => `${t(x.method)} ${round2(x.amount)}`).join(' + ')}
                                                                className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-500/10 text-blue-600 dark:text-blue-300 border border-blue-500/25 whitespace-nowrap"
                                                            >
                                                                {label}
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 border border-primary-200/50 dark:border-primary-800/40 whitespace-nowrap">
                                                                {label}
                                                            </span>
                                                        )}
                                                    </td>

                                                    {/* Staff */}
                                                    <td className="px-2.5 py-3 text-slate-700 dark:text-slate-300 max-w-[110px] truncate text-xs" title={invoice.staffName || '-'}>{invoice.staffName || '-'}</td>

                                                    {/* Created By */}
                                                    <td className="px-2.5 py-3 text-slate-500 dark:text-slate-400 text-xs max-w-[90px] truncate" title={invoice.createdBy}>{invoice.createdBy}</td>

                                                    {/* Actions */}
                                                    <td className="px-2.5 py-3 text-center relative whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                                        <div className="flex items-center justify-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={(e) => handleViewInvoicePdf(invoice, e)}
                                                                className="px-2.5 py-1.5 text-xs font-bold rounded-lg text-primary-600 dark:text-primary-400 hover:bg-primary-500/10 transition-colors border border-primary-500/25 cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                                                title={language === 'ar' ? 'معاينة الفاتورة الفعلية كـ PDF' : 'Preview PDF'}
                                                            >
                                                                <Eye size={13} className="shrink-0" />
                                                                <span>{language === 'ar' ? 'معاينة' : 'Preview'}</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => openReprint(invoice)}
                                                                className="px-2.5 py-1.5 text-xs font-bold rounded-lg bg-primary-600 hover:bg-primary-500 text-white transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                                                title={language === 'ar' ? 'طباعة الفاتورة' : 'Print Invoice'}
                                                            >
                                                                <Printer size={13} className="shrink-0" />
                                                                <span>{language === 'ar' ? 'طباعة' : 'Print'}</span>
                                                            </button>

                                                            <div className="relative">
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        setActiveMenuId(activeMenuId === invoice.id ? null : invoice.id);
                                                                    }}
                                                                    className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center cursor-pointer shadow-xs transition-colors"
                                                                    title={language === 'ar' ? 'خيارات إضافية' : 'More options'}
                                                                >
                                                                    •••
                                                                </button>

                                                                {activeMenuId === invoice.id && (
                                                                    <div
                                                                        onClick={(e) => e.stopPropagation()}
                                                                        className="absolute left-0 mt-1 w-44 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl z-50 py-1.5 text-right animate-scale-in text-xs font-bold"
                                                                    >
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => { setActiveMenuId(null); setSelectedDetailInvoice(invoice); }}
                                                                            className="w-full px-3 py-2 text-right hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer"
                                                                        >
                                                                            <Eye size={14} className="text-blue-500" />
                                                                            <span>{language === 'ar' ? 'عرض التفاصيل' : 'View Details'}</span>
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => { setActiveMenuId(null); openReprint(invoice); }}
                                                                            className="w-full px-3 py-2 text-right hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer"
                                                                        >
                                                                            <Printer size={14} className="text-blue-500" />
                                                                            <span>{language === 'ar' ? 'طباعة' : 'Print'}</span>
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => { setActiveMenuId(null); openReprint(invoice); }}
                                                                            className="w-full px-3 py-2 text-right hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer"
                                                                        >
                                                                            <FileText size={14} className="text-rose-500" />
                                                                            <span>{language === 'ar' ? 'حفظ PDF' : 'Save PDF'}</span>
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={(e) => {
                                                                                setActiveMenuId(null);
                                                                                handleWhatsAppShare(invoice, e);
                                                                            }}
                                                                            className="w-full px-3 py-2 text-right hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-2 text-emerald-600 dark:text-emerald-400 cursor-pointer"
                                                                        >
                                                                            <MessageSquare size={16} className="shrink-0" />
                                                                            <span>{language === 'ar' ? 'إرسال PDF واتساب' : 'WhatsApp PDF'}</span>
                                                                        </button>

                                                                        {currentUser?.role === 'admin' && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    setActiveMenuId(null);
                                                                                    setInvoiceToVoid(invoice);
                                                                                }}
                                                                                className="w-full px-3 py-2 text-right hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 text-rose-600 dark:text-rose-400 cursor-pointer border-t border-slate-100 dark:border-slate-700/80 text-xs font-bold"
                                                                            >
                                                                                <Trash2 size={14} className="shrink-0 text-rose-500" />
                                                                                <span>{language === 'ar' ? 'إلغاء الفاتورة واستعادة المخزون' : 'Void & Restock'}</span>
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            </React.Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}

                {/* شريط ترقيم الصفحات وسرعة التصفح */}
                {filtered.length > PAGE_SIZE && (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-700/80 text-xs font-bold">
                        <div className="text-slate-500 dark:text-slate-400">
                            {language === 'ar' ? (
                                <span>عرض <strong className="text-slate-900 dark:text-slate-100 font-mono">{(currentPage - 1) * PAGE_SIZE + 1}</strong> إلى <strong className="text-slate-900 dark:text-slate-100 font-mono">{Math.min(currentPage * PAGE_SIZE, filtered.length)}</strong> من إجمالي <strong className="text-emerald-600 dark:text-emerald-400 font-mono">{filtered.length}</strong> فاتورة</span>
                            ) : (
                                <span>Showing <strong>{(currentPage - 1) * PAGE_SIZE + 1}</strong> to <strong>{Math.min(currentPage * PAGE_SIZE, filtered.length)}</strong> of <strong>{filtered.length}</strong> invoices</span>
                            )}
                        </div>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                disabled={currentPage === 1}
                                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                            >
                                {language === 'ar' ? 'السابق' : 'Previous'}
                            </button>
                            <span className="px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono border border-emerald-500/20">
                                {currentPage} / {totalPages}
                            </span>
                            <button
                                type="button"
                                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                disabled={currentPage >= totalPages}
                                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                            >
                                {language === 'ar' ? 'التالي' : 'Next'}
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* مودال ملف العميل وكافة فواتيره */}
            {selectedCustomer && (
                <CustomerProfileModal
                    customer={selectedCustomer}
                    onClose={() => setSelectedCustomer(null)}
                    initialTab="invoices"
                    onPreviewInvoice={(inv) => {
                        setSelectedCustomer(null);
                        openReprint(inv);
                    }}
                />
            )}

            {printInvoice && (
                <ModalShell
                    title={`${t('reprint_title')} #${printInvoice.id}`}
                    onClose={() => setPrintInvoice(null)}
                    maxWidth="max-w-3xl"
                >
                    <div className="overflow-auto flex justify-center p-6 print:overflow-visible print:p-0 print:bg-white" style={{ background: '#1e293b' }}>
                        <InvoiceReceipt invoice={printInvoice} />
                    </div>
                    <div className="no-print flex flex-wrap gap-3 justify-end px-4 py-3 border-t border-slate-200 dark:border-slate-700">
                        <PrintActions invoice={printInvoice} />
                        <Button variant="secondary" onClick={() => setPrintInvoice(null)}>{t('cancel')}</Button>
                    </div>
                </ModalShell>
            )}

            <ConfirmModal
                isOpen={!!invoiceToVoid}
                title={language === 'ar' ? 'تأكيد إلغاء الفاتورة واستعادة المخزون' : 'Confirm Void Invoice'}
                message={invoiceToVoid ? (
                    language === 'ar'
                        ? `متأكد إنك عايز تلغي الفاتورة #${invoiceToVoid.id} بقيمة ${invoiceToVoid.total} ج.م؟\nهيرجع كل صنف اتباع للمخزن تلقائياً ويتلغي أي حساب آجل عليها.`
                        : `Are you sure you want to void invoice #${invoiceToVoid.id}? Stock will be restored automatically.`
                ) : ''}
                confirmText={language === 'ar' ? 'نعم، إلغاء الفاتورة' : 'Void Invoice'}
                cancelText={t('cancel')}
                variant="danger"
                onConfirm={() => {
                    if (invoiceToVoid) {
                        const isNonAdmin = currentUser?.role !== 'admin';
                        const requiresAdmin = state.settings?.requireAdminPinToVoidInvoice !== false;
                        if (isNonAdmin && requiresAdmin) {
                            setShowApprovalModalForVoid(true);
                            return;
                        }
                        voidInvoice(invoiceToVoid.id);
                        addToast(language === 'ar' ? `تم إلغاء الفاتورة #${invoiceToVoid.id} واستعادة الكميات للمخزون بنجاح` : `Invoice #${invoiceToVoid.id} voided and restocked`, 'info');
                        setInvoiceToVoid(null);
                    }
                }}
                onCancel={() => setInvoiceToVoid(null)}
            />

            {/* تفويض المدير لإلغاء الفاتورة عند محاولة الكاشير */}
            <AdminApprovalModal
                isOpen={showApprovalModalForVoid && !!invoiceToVoid}
                onClose={() => setShowApprovalModalForVoid(false)}
                actionTitle={language === 'ar' ? `إلغاء وحذف الفاتورة المسجلة #${invoiceToVoid?.id}` : `Void Recorded Invoice #${invoiceToVoid?.id}`}
                actionDescription={language === 'ar' ? 'يتطلب إلغاء أي فاتورة مسجلة تفويض واعتماد المدير بالـ PIN لحماية الإيرادات والمخزون' : 'Manager authorization required to void any recorded invoice'}
                targetDetails={invoiceToVoid ? `قيمة الفاتورة: ${invoiceToVoid.total} ج.م | العميل: ${invoiceToVoid.customerName || 'عميل نقدي'}` : undefined}
                onApproved={(adminUser) => {
                    if (invoiceToVoid) {
                        voidInvoice(invoiceToVoid.id);
                        addToast(
                            language === 'ar'
                                ? `تم اعتماد وإلغاء الفاتورة #${invoiceToVoid.id} بموافقة المدير "${adminUser.name || adminUser.username}"`
                                : `Invoice #${invoiceToVoid.id} voided with authorization from ${adminUser.username}`,
                            'success'
                        );
                        setInvoiceToVoid(null);
                        setShowApprovalModalForVoid(false);
                    }
                }}
            />
            {/* نافذة تفاصيل الفاتورة الكاملة */}
            {selectedDetailInvoice && (
                <ModalShell
                    title={language === 'ar' ? `تفاصيل الفاتورة #${selectedDetailInvoice.id}` : `Invoice Details #${selectedDetailInvoice.id}`}
                    onClose={() => setSelectedDetailInvoice(null)}
                    maxWidth="max-w-4xl"
                >
                    <div className="max-h-[80vh] overflow-y-auto custom-scrollbar pe-1">
                        {renderInvoiceDetails(selectedDetailInvoice)}
                    </div>
                </ModalShell>
            )}
                </>
            )}
        </div>
    );
};

export default InvoicesList;
