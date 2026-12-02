import { printCustomerStatementThermal } from '../lib/thermalPrinter';
import { CustomerProfileModal } from '../components/CustomerProfileModal';
import { normalizePhone, isValidPhone } from '../lib/phoneUtils';
/* تم فصل هذا الملف من App.tsx (نظام ProCashier) */
import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { 
    FileText, Users, Plus, Trash2, Printer, Search, X, 
    User, DollarSign, Clock, Settings, Check, CreditCard, Wallet, Banknote,
    Filter, ChevronDown, AlertCircle, Award,
    WhatsAppIcon, StatementIcon, CustomEditIcon, CustomTrashIcon, CustomPrinterIcon, TimeIcon
} from '../components/Icons';
import { Customer, CustomerPayment } from '../types';
import { Card, Button, Input, ModalShell, EmptyState, ConfirmModal } from '../components/ui';
import { exportToCSV } from '../lib/exportUtils';

const getNowDateTimeLocal = () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
};

export const Clients = () => {
    const { 
        state, t, language, addCustomer, updateCustomer, deleteCustomer, 
        addCustomerPayment, formatDate, formatDateTime, formatNumber, addToast 
    } = useApp();

    const activeLocationId = String(state?.settings?.currentLocationId || state?.locations?.[0]?.id || '1');

    const [search, setSearch] = useState('');
    const [filterDebtOnly, setFilterDebtOnly] = useState(false);
    const [clientFilter, setClientFilter] = useState<'all' | 'vip' | 'debt' | 'clear' | 'loyalty'>('all');
    const [showFilterDropdown, setShowFilterDropdown] = useState(false);
    const filterRef = React.useRef<HTMLDivElement>(null);

    // إغلاق قائمة الفلترة عند النقر خارجها
    React.useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
                setShowFilterDropdown(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);
    const [showModal, setShowModal] = useState(false);
    const [form, setForm] = useState({ 
        id: 0, 
        name: '', 
        phone: '', 
        isVip: false, 
        creditLimit: 0, 
        balance: 0, 
        notes: '' 
    });
    const [isEditing, setIsEditing] = useState(false);
    
    // Ledger / Details State
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    const [ledgerTab, setLedgerTab] = useState<'ledger' | 'invoices'>('ledger');
    
    // Payment Modal State (سند قبض / سداد دفعة)
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);
    const [paymentForm, setPaymentForm] = useState({
        amount: '',
        paymentMethod: 'cash' as 'cash' | 'card' | 'wallet',
        dateTime: getNowDateTimeLocal(),
        notes: ''
    });

    // إحصائيات عامة وسريعة للعملاء والمديونيات
    const clientStats = useMemo(() => {
        const list = state.customers || [];
        const total = list.length;
        const debtors = list.filter(c => (c.balance || 0) > 0);
        const totalDebt = debtors.reduce((sum, c) => sum + (c.balance || 0), 0);
        const vipCount = list.filter(c => !!c.isVip).length;
        const clearCount = list.filter(c => (c.balance || 0) <= 0).length;
        return { total, debtCount: debtors.length, totalDebt, vipCount, clearCount };
    }, [state.customers]);

    // تصدير قاعدة بيانات العملاء إلى Excel بترميز UTF-8
    const handleExportExcel = () => {
        const headers = ['كود العميل', 'اسم العميل', 'رقم الهاتف', 'الرصيد المستحق (المديونية)', 'إجمالي المشتريات', 'تصنيف VIP', 'ملاحظات'];
        const rows = filtered.map(c => [
            c.id,
            c.name,
            c.phone || '-',
            c.balance || 0,
            c.totalSpent || 0,
            c.isVip ? 'نعم (VIP)' : 'عادي',
            c.notes || ''
        ]);
        exportToCSV(`قاعدة_بيانات_العملاء_${new Date().toISOString().split('T')[0]}`, headers, rows);
        addToast(language === 'ar' ? 'تم تصدير سجل العملاء إلى Excel بنجاح' : 'Exported successfully', 'success');
    };

    // فلترة قائمة العملاء
    const filtered = useMemo(() => {
        return state.customers.filter(c => {
            const q = search.trim().toLowerCase();
            const matchesSearch = !q || 
                c.name.toLowerCase().includes(q) ||
                c.phone.toLowerCase().includes(q) ||
                String(c.id).includes(q);
            
            // مطابقة الفلتر المختار
            let matchesFilter = true;
            if (clientFilter === 'vip') {
                matchesFilter = !!c.isVip;
            } else if (clientFilter === 'debt') {
                matchesFilter = (c.balance || 0) > 0;
            } else if (clientFilter === 'clear') {
                matchesFilter = (c.balance || 0) <= 0;
            } else if (clientFilter === 'loyalty') {
                matchesFilter = (c.loyaltyPoints || 0) > 0;
            }

            const matchesDebt = filterDebtOnly ? (c.balance || 0) > 0 : true;
            return matchesSearch && matchesDebt && matchesFilter;
        });
    }, [state.customers, search, filterDebtOnly, clientFilter]);

    const [currentPage, setCurrentPage] = useState(1);
    const PAGE_SIZE = 50;

    useEffect(() => {
        setCurrentPage(1);
    }, [search, filterDebtOnly, clientFilter]);

    const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
    const paginatedClients = useMemo(() => {
        const start = (currentPage - 1) * PAGE_SIZE;
        return filtered.slice(start, start + PAGE_SIZE);
    }, [filtered, currentPage, PAGE_SIZE]);

    // جميع فواتير العميل المختار
    const customerInvoices = useMemo(() => {
        if (!selectedCustomer) return [];
        return state.invoices
            .filter(i => i.customerId === selectedCustomer.id)
            .sort((a, b) => b.timestamp - a.timestamp);
    }, [selectedCustomer, state.invoices]);

    // سدادات العميل المختار
    const customerPayments = useMemo(() => {
        if (!selectedCustomer) return [];
        return (state.customerPayments || [])
            .filter(p => p.customerId === selectedCustomer.id)
            .sort((a, b) => b.timestamp - a.timestamp);
    }, [selectedCustomer, state.customerPayments]);

    // كشف الحساب المتكامل المرتب زمنياً (Ledger)
    const ledgerEntries = useMemo(() => {
        if (!selectedCustomer) return [];

        type Entry = {
            id: string;
            date: string;
            timestamp: number;
            type: 'credit_invoice' | 'payment' | 'opening';
            typeLabelAr: string;
            typeLabelEn: string;
            ref: string;
            debit: number;   // مدين (+) مبيعات آجلة تزيد المديونية
            credit: number;  // دائن (-) سدادات تخفض المديونية
            balanceAfter: number;
            user: string;
            notes?: string;
        };

        const list: {
            id: string;
            date: string;
            timestamp: number;
            type: 'credit_invoice' | 'payment';
            typeLabelAr: string;
            typeLabelEn: string;
            ref: string;
            debit: number;
            credit: number;
            user: string;
            notes?: string;
        }[] = [];

        // 1. الفواتير الآجلة
        state.invoices
            .filter(i => i.customerId === selectedCustomer.id && (i.paymentMethod === 'credit' || i.notes?.includes('آجل')))
            .forEach(inv => {
                list.push({
                    id: `inv-${inv.id}`,
                    date: inv.date,
                    timestamp: inv.timestamp || (inv.date ? new Date(inv.date).getTime() : 0),
                    type: 'credit_invoice',
                    typeLabelAr: 'فاتورة مبيعات على الحساب (آجل)',
                    typeLabelEn: 'Credit Invoice',
                    ref: `#${inv.id}`,
                    debit: inv.total,
                    credit: 0,
                    user: inv.createdBy || 'كاشير',
                    notes: inv.notes
                });
            });

        // 2. السدادات المسجلة
        (state.customerPayments || [])
            .filter(p => p.customerId === selectedCustomer.id)
            .forEach(pm => {
                const methodLabel = pm.paymentMethod === 'cash' ? 'نقدي' : pm.paymentMethod === 'card' ? 'تحويل بنكي (انستا)' : 'محفظة إلكترونية';
                list.push({
                    id: `pm-${pm.id}`,
                    date: pm.date,
                    timestamp: pm.timestamp,
                    type: 'payment',
                    typeLabelAr: `سداد دفعة (${methodLabel})`,
                    typeLabelEn: `Payment (${pm.paymentMethod})`,
                    ref: pm.receiptNumber ? `سند #${pm.receiptNumber}` : `إيصال #${String(pm.id || '').slice(0, 6)}`,
                    debit: 0,
                    credit: pm.amount,
                    user: pm.recordedBy || 'كاشير',
                    notes: pm.notes
                });
            });

        // ترتيب تصاعدي لحساب الرصيد التراكمي
        list.sort((a, b) => a.timestamp - b.timestamp);

        let runningBalance = 0;
        const result: Entry[] = [];

        list.forEach(item => {
            runningBalance += (item.debit - item.credit);
            result.push({
                ...item,
                balanceAfter: Math.max(0, runningBalance)
            });
        });

        // نعيد الترتيب تنازلياً ليرى المستخدم أحدث العمليات في البداية
        return result.reverse();
    }, [selectedCustomer, state.invoices, state.customerPayments]);

    // تقديم نموذج إضافة/تعديل العميل
    const handleSubmit = (e: any) => {
        e.preventDefault();
        const cleanPhone = normalizePhone(form.phone);
        if (!isValidPhone(cleanPhone)) {
            addToast(language === 'ar' ? 'شرط: رقم الهاتف يجب أن يتكون من 11 رقماً ويبدأ بـ 01 (مثال: 01012345678)' : 'Phone number must be valid 11 digits starting with 01', 'error');
            return;
        }
        const nameParts = form.name.trim().split(/\s+/).filter(Boolean);
        if (nameParts.length < 3) {
            addToast(language === 'ar' ? 'شرط: يرجى كتابة اسم العميل ثلاثياً على الأقل (3 أسماء)' : 'Customer name must be at least 3 parts (tripartite name)', 'error');
            return;
        }

        const creditLimitNum = Math.max(0, parseFloat(String(form.creditLimit)) || 0);
        const balanceNum = Math.max(0, parseFloat(String(form.balance)) || 0);

        if (isEditing) {
            const existing = state.customers.find(c => c.id === form.id);
            if (existing) {
                updateCustomer({ 
                    ...existing, 
                    name: form.name.trim(), 
                    phone: form.phone.trim(),
                    isVip: form.isVip,
                    creditLimit: creditLimitNum,
                    balance: balanceNum,
                    notes: form.notes
                });
            }
        } else {
            addCustomer({
                name: form.name.trim(),
                phone: form.phone.trim(),
                isVip: form.isVip,
                creditLimit: creditLimitNum,
                balance: balanceNum,
                notes: form.notes,
                locationId: activeLocationId
            } as any);
        }
        setShowModal(false);
        setForm({ id: 0, name: '', phone: '', isVip: false, creditLimit: 0, balance: 0, notes: '' });
        setIsEditing(false);
    };

    // تسجيل سداد دفعة للعميل
    const handleSavePayment = (e: any) => {
        e.preventDefault();
        if (!selectedCustomer) return;
        const amountNum = parseFloat(paymentForm.amount);
        if (isNaN(amountNum) || amountNum <= 0) {
            addToast(language === 'ar' ? 'يرجى إدخال مبلغ سداد صحيح' : 'Please enter a valid amount', 'error');
            return;
        }

        const dateObj = paymentForm.dateTime ? new Date(paymentForm.dateTime) : new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const dateStr = `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())}`;
        const payTimestamp = dateObj.getTime();

        addCustomerPayment({
            customerId: selectedCustomer.id,
            customerName: selectedCustomer.name,
            amount: amountNum,
            date: dateStr,
            timestamp: payTimestamp,
            paymentMethod: paymentForm.paymentMethod,
            notes: paymentForm.notes.trim(),
            locationId: activeLocationId
        } as any);

        // تحديث الكائن المختار لايف
        const updatedBal = Math.max(0, (selectedCustomer.balance || 0) - amountNum);
        setSelectedCustomer({ ...selectedCustomer, balance: updatedBal });

        addToast(language === 'ar' ? `تم تسجيل سداد مبلغ ${amountNum} ج.م بنجاح` : 'Payment recorded successfully', 'success');
        setShowPaymentModal(false);
        setPaymentForm({ amount: '', paymentMethod: 'cash', dateTime: getNowDateTimeLocal(), notes: '' });
    };

    // مشاركة كشف الحساب عبر الواتساب
    const handleWhatsAppStatement = (customer: Customer) => {
        const shop = state.settings.shopName || 'RaiZon Pro';
        const debt = Number(customer.balance || 0);
                const purchases = Number(customer.totalSpent || 0).toLocaleString('en-US') + ' ج.م';

        const text = `*كشف حساب العميل - ${shop}*
━━━━━━━━━━━━━━━━━━
*العميل:* ${customer.name}
*الهاتف:* ${customer.phone || '-'}
━━━━━━━━━━━━━━━━━━
${debt > 0 ? `*الرصيد المستحق (المديونية):* ${debt.toLocaleString('en-US')} ج.م` : '*حالة الحساب:* خالص ولا توجد أي مديونية مستحقة'}
*إجمالي المشتريات:* ${purchases}
━━━━━━━━━━━━━━━━━━
شكراً لتعاملكم معنا.
${state.settings.phone ? `للتواصل: ${state.settings.phone}` : ''}`;

        let phone = (customer.phone || '').replace(/\D/g, '');
        if (phone.startsWith('01') && phone.length === 11) phone = '2' + phone;
        const url = phone 
            ? `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`
            : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
        window.open(url, '_blank');
    };

    // طباعة كشف حساب حراري احترافي 80mm
    const handlePrintCustomerStatement = (customer: Customer) => {
        printCustomerStatementThermal(
            {
                name: customer.name,
                phone: customer.phone,
                totalDebt: customer.balance || customer.totalDebt || 0,
            },
            ledgerEntries.map(e => ({
                date: e.date,
                desc: e.typeLabelAr + (e.notes ? ` (${e.notes})` : ''),
                debit: e.debit,
                credit: e.credit,
                balance: e.balanceAfter,
            })),
            {
                shopName: state.settings.shopName,
                phone: state.settings.phone,
                address: state.settings.address,
            }
        );
    };

    return (
        <div className="space-y-6 pb-12 animate-fade-in text-right font-sans" dir="rtl">
            {/* الترويسة وأزرار التحكم والفلترة — فلير وان */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-xs">
                <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-primary-600 text-white flex items-center justify-center shadow-xs shrink-0">
                        <Users size={22} />
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h2 className="text-xl md:text-2xl font-black text-slate-900 dark:text-slate-100 tracking-tight">قاعدة بيانات وسجل العملاء</h2>
                            <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-primary-500/10 text-primary-600 dark:text-primary-400 border border-primary-500/20">
                                فلير وان · Flare One
                            </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {language === 'ar' ? 'إدارة العملاء، حسابات الآجل، ملفات VIP، السقوف الائتمانية وسندات القبض والسداد' : 'Manage customers, credit accounts, VIP profiles, limits and settlements'}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                    {/* زر إضافة عميل جديد */}
                    <button
                        type="button"
                        onClick={() => { 
                            setShowModal(true); 
                            setIsEditing(false); 
                            setForm({ id: 0, name: '', phone: '', isVip: false, creditLimit: 0, balance: 0, notes: '' }); 
                        }}
                        className="flex-1 md:flex-none px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs shadow-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                        <Plus size={16} />
                        <span>{language === 'ar' ? 'عميل جديد' : 'New Client'}</span>
                    </button>

                    {/* زر تصدير Excel */}
                    <button
                        type="button"
                        onClick={handleExportExcel}
                        className="p-2.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 transition-all active:scale-95 cursor-pointer"
                        title={language === 'ar' ? 'تصدير سجل العملاء إلى Excel' : 'Export to Excel'}
                    >
                        <FileText size={16} />
                    </button>
                </div>
            </div>

            {/* بطاقات المؤشرات العلوية التفاعلية (1-Click KPI Cards) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {/* إجمالي العملاء */}
                <button
                    type="button"
                    onClick={() => { setClientFilter('all'); setFilterDebtOnly(false); }}
                    className={`relative text-right overflow-hidden rounded-2xl p-4 shadow-sm transition-all duration-200 cursor-pointer group ${
                        clientFilter === 'all' && !filterDebtOnly
                            ? 'bg-blue-500/10 border-2 border-blue-500 ring-2 ring-blue-500/20 shadow-md shadow-blue-900/20'
                            : 'bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 hover:border-blue-500/40 hover:-translate-y-0.5'
                    }`}
                >
                    <div className="flex items-center justify-between mb-2.5">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{language === 'ar' ? 'إجمالي العملاء' : 'Total Clients'}</span>
                        <span className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-500 border border-blue-500/20 flex items-center justify-center text-sm group-hover:scale-110 transition-transform">
                            <Users size={16} />
                        </span>
                    </div>
                    <div className="text-xl md:text-2xl font-black font-mono text-blue-400 tracking-tight">
                        {clientStats.total} <span className="text-xs font-normal text-slate-400">عميل</span>
                    </div>
                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                        <span className="text-slate-500 dark:text-slate-400 font-semibold">قاعدة البيانات</span>
                        <span className="text-blue-400 font-bold">عرض الكل</span>
                    </div>
                </button>

                {/* عليهم مديونيات */}
                <button
                    type="button"
                    onClick={() => { setClientFilter('debt'); setFilterDebtOnly(true); }}
                    className={`relative text-right overflow-hidden rounded-2xl p-4 shadow-sm transition-all duration-200 cursor-pointer group ${
                        clientFilter === 'debt'
                            ? 'bg-rose-500/10 border-2 border-rose-500 ring-2 ring-rose-500/20 shadow-md shadow-rose-900/20'
                            : 'bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 hover:border-rose-500/40 hover:-translate-y-0.5'
                    }`}
                >
                    <div className="flex items-center justify-between mb-2.5">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{language === 'ar' ? 'عليهم مديونيات' : 'Debtors'}</span>
                        <span className="w-8 h-8 rounded-xl bg-rose-500/10 text-rose-500 border border-rose-500/20 flex items-center justify-center text-sm group-hover:scale-110 transition-transform">
                            <AlertCircle size={16} />
                        </span>
                    </div>
                    <div className="text-xl md:text-2xl font-black font-mono text-rose-500 tracking-tight">
                        {clientStats.debtCount} <span className="text-xs font-normal text-rose-500/80">عميل</span>
                    </div>
                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                        <span className="text-slate-500 dark:text-slate-400 font-semibold">حسابات آجلة</span>
                        <span className="text-rose-400 font-bold">تصفية</span>
                    </div>
                </button>

                {/* إجمالي المديونية المستحقة */}
                <button
                    type="button"
                    onClick={() => { setClientFilter('debt'); setFilterDebtOnly(true); }}
                    className={`relative text-right overflow-hidden rounded-2xl p-4 shadow-sm transition-all duration-200 cursor-pointer group ${
                        clientFilter === 'debt'
                            ? 'bg-red-500/10 border-2 border-red-500 ring-2 ring-red-500/20 shadow-md shadow-red-900/20'
                            : 'bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 hover:border-red-500/40 hover:-translate-y-0.5'
                    }`}
                >
                    <div className="flex items-center justify-between mb-2.5">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{language === 'ar' ? 'إجمالي المديونية' : 'Total Debt'}</span>
                        <span className="w-8 h-8 rounded-xl bg-red-500/10 text-red-500 border border-red-500/20 flex items-center justify-center text-sm group-hover:scale-110 transition-transform">
                            <DollarSign size={16} />
                        </span>
                    </div>
                    <div className="text-xl md:text-2xl font-black font-mono text-red-500 tracking-tight">
                        {formatNumber(clientStats.totalDebt)} <span className="text-xs font-normal text-red-500/80">{t('egp')}</span>
                    </div>
                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                        <span className="text-slate-500 dark:text-slate-400 font-semibold">مستحق التحصيل</span>
                        <span className="text-red-400 font-bold">سندات القبض</span>
                    </div>
                </button>
            </div>

            {/* شريط البحث السريع وكبسولات الفلترة الحية (Search & Pills Bar) */}
            <div className="bg-white/80 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800/80 p-4 rounded-3xl space-y-3 shadow-sm backdrop-blur-xl">
                <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                        <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                        <input
                            type="text"
                            placeholder={language === 'ar' ? 'بحث باسم العميل، الهاتف، أو كود الحساب...' : 'Search by name, phone, code...'}
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full pr-10 pl-8 py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-950/60 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/30 transition-all"
                        />
                        {search && (
                            <button
                                type="button"
                                onClick={() => setSearch('')}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                            >
                                <X size={15} />
                            </button>
                        )}
                    </div>

                    <div className="text-xs font-bold text-slate-400 flex items-center gap-2">
                        <span>{language === 'ar' ? 'النتائج المطابقة:' : 'Results:'}</span>
                        <span className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-cyan-400 font-mono text-xs font-black">
                            {filtered.length} {language === 'ar' ? 'عميل' : 'clients'}
                        </span>
                    </div>
                </div>

                {/* كبسولات فلتر العملاء مع العدادات الحية */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-slate-200/60 dark:border-slate-800/80 text-xs">
                    <span className="text-slate-500 dark:text-slate-400 text-xs font-bold ml-1 flex items-center gap-1">
                        <Filter size={13} />
                        <span>تصنيف العملاء:</span>
                    </span>

                    {[
                        { id: 'all', label: language === 'ar' ? 'الكل' : 'All', count: clientStats.total },
                        { id: 'debt', label: language === 'ar' ? 'مديونيات معلقة' : 'Debtors', count: clientStats.debtCount },
                        { id: 'clear', label: language === 'ar' ? 'حسابات مسددة' : 'Clear', count: clientStats.clearCount },
                    ].map(pill => {
                        const active = clientFilter === pill.id;
                        return (
                            <button
                                key={pill.id}
                                type="button"
                                onClick={() => {
                                    setClientFilter(pill.id as any);
                                    if (pill.id === 'debt') setFilterDebtOnly(true);
                                    else setFilterDebtOnly(false);
                                }}
                                className={`px-3 py-1.5 rounded-xl font-bold flex items-center gap-2 transition-all cursor-pointer ${
                                    active
                                        ? 'bg-cyan-600 text-white border border-cyan-500 shadow-md shadow-cyan-900/20'
                                        : 'bg-slate-100 dark:bg-slate-950/60 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                                }`}
                            >
                                <span>{pill.label}</span>
                                <span className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-black ${
                                    active
                                        ? 'bg-white/20 text-white'
                                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                }`}>
                                    {pill.count}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* جدول العملاء والمديونيات */}
            <div className="rounded-3xl bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800/80 overflow-hidden shadow-xl backdrop-blur-md">
                <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 text-[11px] font-black uppercase tracking-wider">
                            <tr>
                                <th className="py-3.5 px-4 font-black">#</th>
                                <th className="py-3.5 px-4 font-black">{t('customer_name')}</th>
                                <th className="py-3.5 px-4 font-black">{t('phone')}</th>
                                <th className="py-3.5 px-4 font-black text-center">{language === 'ar' ? 'الرصيد المستحق (المديونية)' : 'Debt Balance'}</th>
                                <th className="py-3.5 px-4 font-black text-center">{language === 'ar' ? 'إجمالي المشتريات' : 'Total Spent'}</th>
                                <th className="py-3.5 px-4 font-black text-center">{t('actions')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                            {paginatedClients.map(c => {
                                const hasDebt = (c.balance || 0) > 0;
                                return (
                                    <tr 
                                        key={c.id} 
                                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                                        onClick={() => { setSelectedCustomer(c); setLedgerTab('ledger'); }}
                                    >
                                        <td className="py-3 px-3 font-mono font-bold text-slate-500">#{c.id}</td>
                                        <td className="py-3 px-3 font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                                            
                                            <span>{c.name}</span>
                                        </td>
                                        <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-300" dir="ltr">{c.phone}</td>
                                        <td className="py-3 px-3 font-mono">
                                            {hasDebt ? (
                                                <span className="text-xs font-bold text-rose-500 dark:text-rose-400">
                                                    {formatNumber(c.balance || 0)} {t('egp')}
                                                </span>
                                            ) : (
                                                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                                                    {language === 'ar' ? 'خالص (0)' : 'Cleared (0)'}
                                                </span>
                                            )}
                                        </td>
                                        <td className="py-3 px-3 font-mono font-bold text-slate-800 dark:text-slate-200">
                                            {formatNumber(c.totalSpent || 0)} {t('egp')}
                                        </td>
                                        <td className="py-3 px-3 text-left" onClick={e => e.stopPropagation()}>
                                            <div className="inline-flex items-center gap-1.5">
                                                {c.phone && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            const clean = c.phone.replace(/[^\d]/g, '');
                                                            const p = clean.startsWith('0') ? `2${clean}` : clean;
                                                            const msg = encodeURIComponent(`مرحباً أستاذ ${c.name}، يسعدنا تواصلكم دائماً مع ${state.settings?.shopName || 'المتجر'}!`);
                                                            window.open(`https://wa.me/${p}?text=${msg}`, '_blank');
                                                        }}
                                                        title="مراسلة واتساب"
                                                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:hover:bg-emerald-900 dark:text-emerald-300 font-bold text-[11px] border border-emerald-300/40 transition-all cursor-pointer"
                                                    >
                                                        <WhatsAppIcon size={14} />
                                                        <span>واتساب</span>
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => { setSelectedCustomer(c); setLedgerTab('ledger'); }}
                                                    className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:hover:bg-sky-900 dark:text-sky-300 font-bold text-[11px] border border-sky-300/40 transition-all cursor-pointer"
                                                    title="فتح كشف الحساب والآجل"
                                                >
                                                    {language === 'ar' ? 'كشف الحساب' : 'Ledger'}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setForm({
                                                            id: c.id,
                                                            name: c.name,
                                                            phone: c.phone,
                                                            isVip: !!c.isVip,
                                                            creditLimit: c.creditLimit || 0,
                                                            balance: c.balance || 0,
                                                            notes: c.notes || ''
                                                        });
                                                        setIsEditing(true);
                                                        setShowModal(true);
                                                    }}
                                                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                                                    title={t('edit')}
                                                >
                                                    <CustomEditIcon size={15}/>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setCustomerToDelete(c)}
                                                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                                                    title={t('delete')}
                                                >
                                                    <Trash2 size={14}/>
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                            {filtered.length === 0 && (
                                <tr>
                                    <td colSpan={8} className="py-8 p-0">
                                        <EmptyState
                                            icon={Users}
                                            title={language === 'ar' ? 'سجل العملاء فارغ' : 'No customers found'}
                                            description={language === 'ar' ? 'لم يتم تسجيل أي عملاء بعد، أضف أول عميل لإدارة الحسابات والديون.' : 'No customers registered yet. Add your first customer to manage accounts and debts.'}
                                            action={
                                                <Button 
                                                    variant="primary" 
                                                    onClick={() => { 
                                                        setIsEditing(false); 
                                                        setForm({ id: 0, name: '', phone: '', isVip: false, creditLimit: 0, balance: 0, notes: '' }); 
                                                        setShowModal(true); 
                                                    }}
                                                    className="text-xs py-2 px-5 shadow-sm font-bold"
                                                >
                                                    <Plus size={15} /> {language === 'ar' ? 'إضافة أول عميل' : 'Add First Customer'}
                                                </Button>
                                            }
                                        />
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* شريط ترقيم الصفحات وسرعة التصفح لقاعدة العملاء الضخمة */}
                {filtered.length > PAGE_SIZE && (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-750 text-xs font-bold">
                        <div className="text-slate-500 dark:text-slate-400">
                            {language === 'ar' ? (
                                <span>عرض <strong className="text-slate-900 dark:text-slate-100 font-mono">{(currentPage - 1) * PAGE_SIZE + 1}</strong> إلى <strong className="text-slate-900 dark:text-slate-100 font-mono">{Math.min(currentPage * PAGE_SIZE, filtered.length)}</strong> من إجمالي <strong className="text-emerald-600 dark:text-emerald-400 font-mono">{filtered.length}</strong> عميل</span>
                            ) : (
                                <span>Showing <strong>{(currentPage - 1) * PAGE_SIZE + 1}</strong> to <strong>{Math.min(currentPage * PAGE_SIZE, filtered.length)}</strong> of <strong>{filtered.length}</strong> clients</span>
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

            {/* نافذة ملف العميل وكشف الحساب والآجل التفصيلية الموحدة */}
            {selectedCustomer && (
                <CustomerProfileModal
                    customer={selectedCustomer}
                    onClose={() => setSelectedCustomer(null)}
                    initialTab={ledgerTab}
                />
            )}

            {/* نافذة تسجيل سداد دفعة (Payment Settlement Modal) */}
            {showPaymentModal && selectedCustomer && (
                <ModalShell
                    title={language === 'ar' ? `سند قبض وسداد دفعة: ${selectedCustomer.name}` : `Record Payment: ${selectedCustomer.name}`}
                    onClose={() => setShowPaymentModal(false)}
                    maxWidth="max-w-md"
                >
                    <form onSubmit={handleSavePayment} className="space-y-4">
                        <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700 text-xs flex justify-between items-center">
                            <span className="text-slate-400">{language === 'ar' ? 'المديونية الحالية المستحقة:' : 'Current Debt:'}</span>
                            <span className="font-mono font-black text-rose-400 text-sm">
                                {formatNumber(selectedCustomer.balance || 0)} {t('egp')}
                            </span>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-300 mb-1">
                                {language === 'ar' ? 'المبلغ المسدد (ج.م) *' : 'Amount (EGP) *'}
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="0.1"
                                required
                                value={paymentForm.amount}
                                onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                                placeholder="0.00"
                                className="w-full px-3 py-2.5 text-base font-bold text-center rounded-xl border border-slate-700 bg-slate-800 text-slate-100 outline-none focus:border-primary-500 font-mono"
                            />
                            {selectedCustomer.balance && selectedCustomer.balance > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setPaymentForm({ ...paymentForm, amount: String(selectedCustomer.balance) })}
                                    className="mt-1 text-[11px] text-primary-400 hover:underline font-bold cursor-pointer"
                                >
                                    {language === 'ar' ? 'سداد كامل المديونية' : 'Pay full balance'}
                                </button>
                            )}
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-300 mb-1">
                                {language === 'ar' ? 'طريقة السداد' : 'Payment Method'}
                            </label>
                            <div className="grid grid-cols-3 gap-2">
                                {[
                                    { id: 'cash', labelAr: 'نقدي', icon: null },
                                    { id: 'card', labelAr: 'تحويل بنكي (انستا)', icon: null },
                                    { id: 'wallet', labelAr: 'محفظة', icon: null },
                                ].map(m => (
                                    <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => setPaymentForm({ ...paymentForm, paymentMethod: m.id as any })}
                                        className={`py-2 px-1 rounded-xl text-xs font-bold border transition-all flex flex-col items-center gap-1 cursor-pointer ${paymentForm.paymentMethod === m.id ? 'bg-primary-600 text-white border-primary-500' : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'}`}
                                    >
                                        <span>{m.icon}</span>
                                        <span>{m.labelAr}</span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div>
                            <div className="flex items-center justify-between mb-1">
                                <label className="block text-xs font-bold text-slate-300">
                                    {language === 'ar' ? 'تاريخ ووقت السداد' : 'Payment Date & Time'}
                                </label>
                                <button
                                    type="button"
                                    onClick={() => setPaymentForm(prev => ({ ...prev, dateTime: getNowDateTimeLocal() }))}
                                    className="text-[11px] text-primary-400 hover:underline font-bold cursor-pointer"
                                >
                                    {language === 'ar' ? 'الآن (الوقت الحالي)' : 'Now (Current Time)'}
                                </button>
                            </div>
                            <input
                                type="datetime-local"
                                required
                                value={paymentForm.dateTime}
                                onChange={(e) => setPaymentForm({ ...paymentForm, dateTime: e.target.value })}
                                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-700 bg-slate-800 text-slate-100 outline-none focus:border-primary-500 font-mono"
                            />
                            <p className="text-[10px] text-slate-400 mt-1">
                                {language === 'ar' 
                                    ? 'مسجل تلقائياً باليوم والوقت الحالي، ويمكنك تحديد يوم سابق في حال كان السداد قد تم في وقت مضى.' 
                                    : 'Defaults to current date/time. You can select a previous day if paid earlier.'}
                            </p>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-300 mb-1">
                                {language === 'ar' ? 'ملاحظات' : 'Notes'}
                            </label>
                            <input
                                type="text"
                                value={paymentForm.notes}
                                onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                                placeholder="ملاحظات سداد..."
                                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-700 bg-slate-800 text-slate-100 outline-none focus:border-primary-500"
                            />
                        </div>

                        <div className="flex gap-2 pt-2 border-t border-slate-800">
                            <Button type="submit" variant="success" className="flex-1 justify-center py-2.5 font-bold">
                                {language === 'ar' ? 'تأكيد وحفظ السداد' : 'Confirm Payment'}
                            </Button>
                            <Button type="button" variant="secondary" onClick={() => setShowPaymentModal(false)} className="flex-1 justify-center">
                                {t('cancel')}
                            </Button>
                        </div>
                    </form>
                </ModalShell>
            )}

            {/* نافذة إضافة / تعديل عميل */}
            {showModal && (
                <ModalShell
                    title={isEditing ? t('edit') : t('add')}
                    onClose={() => setShowModal(false)}
                    maxWidth="max-w-md"
                >
                    <form onSubmit={handleSubmit} className="space-y-4">
                        {(() => {
                            const nameParts = (form.name || '').trim().split(/\s+/).filter(Boolean);
                            const isNameValid = nameParts.length >= 3 && nameParts.every((p: string) => p.length >= 2);
                            const cleanDigits = (form.phone || '').replace(/\D/g, '');
                            const isPhoneValid = cleanDigits.length === 11 && cleanDigits.startsWith('01');
                            return (
                                <>
                                    <div>
                                        <div className="flex justify-between items-center mb-1.5">
                                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                                                {t('customer_name')} <span className="text-rose-500">*</span>
                                            </label>
                                            <span className={`text-[11px] font-bold flex items-center gap-1 transition-colors duration-200 ${
                                                isNameValid ? 'text-emerald-500 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'
                                            }`}>
                                                {isNameValid ? (
                                                    <>
                                                        <Check size={14} className="stroke-[3] text-emerald-500 shrink-0" />
                                                        <span>{language === 'ar' ? 'اسم ثلاثي مكتمل' : 'Tripartite Name Valid'}</span>
                                                    </>
                                                ) : (
                                                    <span>{language === 'ar' ? `شرط: اسم ثلاثي (${Math.min(nameParts.length, 3)}/3)` : 'Tripartite required (3 words)'}</span>
                                                )}
                                            </span>
                                        </div>
                                        <input
                                            type="text"
                                            required
                                            value={form.name}
                                            onChange={(e: any) => setForm({ ...form, name: e.target.value })}
                                            placeholder={language === 'ar' ? 'الاسم ثلاثياً (مثال: محمد أحمد علي)...' : 'Tripartite Customer Name'}
                                            className={`w-full px-3.5 py-2.5 text-xs rounded-xl border outline-none transition-all ${
                                                isNameValid
                                                    ? 'border-emerald-500 bg-emerald-50/20 dark:bg-emerald-950/20 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500'
                                                    : form.name
                                                        ? 'border-rose-400 dark:border-rose-600 bg-rose-50/20 dark:bg-rose-950/20 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-rose-500'
                                                        : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500'
                                            }`}
                                        />
                                    </div>

                                    <div>
                                        <div className="flex justify-between items-center mb-1.5">
                                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                                                {t('phone')} <span className="text-rose-500">*</span>
                                            </label>
                                            <span className={`text-[11px] font-mono font-bold flex items-center gap-1 transition-colors duration-200 ${
                                                isPhoneValid ? 'text-emerald-500 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'
                                            }`}>
                                                {isPhoneValid ? (
                                                    <>
                                                        <Check size={14} className="stroke-[3] text-emerald-500 shrink-0" />
                                                        <span>{language === 'ar' ? 'رقم صحيح (11 رقماً)' : 'Valid (11 digits)'}</span>
                                                    </>
                                                ) : (
                                                    <span>
                                                        {language === 'ar'
                                                            ? `شرط 11 رقماً ويبدأ بـ 01 (${cleanDigits.length}/11)`
                                                            : `11 digits starting with 01 (${cleanDigits.length}/11)`}
                                                    </span>
                                                )}
                                            </span>
                                        </div>
                                        <input
                                            type="tel"
                                            required
                                            maxLength={11}
                                            value={form.phone}
                                            onChange={(e: any) => {
                                                const clean = e.target.value
                                                    .replace(/[٠-٩]/g, (d: string) => String(d.charCodeAt(0) - 1632))
                                                    .replace(/\D/g, '')
                                                    .slice(0, 11);
                                                setForm({ ...form, phone: clean });
                                            }}
                                            placeholder="01xxxxxxxxx"
                                            className={`w-full px-3.5 py-2.5 text-xs rounded-xl border outline-none font-mono text-center tracking-wider transition-all ${
                                                isPhoneValid
                                                    ? 'border-emerald-500 bg-emerald-50/20 dark:bg-emerald-950/20 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500'
                                                    : form.phone
                                                        ? 'border-rose-400 dark:border-rose-600 bg-rose-50/20 dark:bg-rose-950/20 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-rose-500'
                                                        : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-primary-500'
                                            }`}
                                        />
                                    </div>
                                </>
                            );
                        })()}

                        {/* الحساب الآجل والمديونية */}
                        <div className="p-3.5 rounded-xl border border-slate-700 bg-slate-800/80 space-y-3">
                            <div>
                                
                                <div>
                                    <label className="block text-xs font-bold text-slate-300 mb-1">
                                        {language === 'ar' ? 'المديونية السابقة (ج.م)' : 'Opening Debt (EGP)'}
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="1"
                                        value={form.balance || ''}
                                        onChange={(e) => setForm({ ...form, balance: Math.max(0, parseFloat(e.target.value) || 0) })}
                                        placeholder="0.00"
                                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-700 bg-slate-800 text-slate-100 outline-none focus:border-primary-500 font-mono"
                                    />
                                </div>
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-300 mb-1">
                                {language === 'ar' ? 'ملاحظات العميل' : 'Notes'}
                            </label>
                            <input
                                type="text"
                                value={form.notes}
                                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                                placeholder={language === 'ar' ? 'تفضيلات العميل أو ملاحظات خاصة...' : 'Customer notes...'}
                                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-700 bg-slate-800 text-slate-100 outline-none focus:border-primary-500"
                            />
                        </div>

                        <div className="flex gap-2 mt-6 pt-3 border-t border-slate-700">
                            <Button variant="success" className="flex-1 justify-center py-2.5 font-bold">{t('save')}</Button>
                            <Button type="button" variant="secondary" onClick={() => setShowModal(false)} className="flex-1 justify-center">{t('cancel')}</Button>
                        </div>
                    </form>
                </ModalShell>
            )}

            <ConfirmModal
                isOpen={!!customerToDelete}
                title={language === 'ar' ? 'تأكيد حذف العميل' : 'Confirm Delete Customer'}
                message={customerToDelete ? (language === 'ar' ? `هل أنت متأكد من حذف حساب العميل «${customerToDelete.name}»؟ لن يتم حذف فواتيره السابقة ولكن سيتم إزالة حسابه من الدليل.` : `Are you sure you want to delete customer "${customerToDelete.name}"?`) : ''}
                confirmText={language === 'ar' ? 'نعم، احذف العميل' : 'Delete Customer'}
                cancelText={t('cancel')}
                variant="danger"
                onConfirm={() => {
                    if (customerToDelete) {
                        deleteCustomer(customerToDelete.id);
                        setCustomerToDelete(null);
                        addToast(language === 'ar' ? 'تم حذف العميل' : 'Customer deleted', 'info');
                    }
                }}
                onCancel={() => setCustomerToDelete(null)}
            />
        </div>
    );
};
