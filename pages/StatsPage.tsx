/* التحليلات والتقارير — مركز موحد للتحليلات والreports (نظام ProCashier)
   كل الأرقام تأتي من البيانات الحية عبر lib/analytics — لا بيانات وهمية. */
import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
    Activity, Award, Banknote, BarChart2, Calendar, ChevronRight, Clock, DollarSign, FileText,
    Filter, PieChart, Printer, Scissors, Tag, TrendingDown, TrendingUp, Users, Wallet, X
} from '../components/Icons';
import { Card, Button, SimpleBarChart, useLiveTick } from '../components/ui';
import { paymentOf, round2 } from '../lib/payments';
import {
    type PeriodPreset, type ReportDoc, calcPeriod, periodInvoices, periodReturns, periodExpenses,
    periodReservations, periodStaffPayments, voidInvoices, sumRevenue, sumDiscounts,
    profitBreakdown, avgInvoiceOf, distinctCustomers, visitsOf, byService, byStaff, byCustomer,
    byPaymentMethod, revenueByDay, revenueGroups, revenueByMonth, openReportPreview, type ReportPaperSize,
    belongsToBranch,
} from '../lib/analytics';
import type { Invoice } from '../types';

const localISO = (d: Date = new Date()) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const PERIOD_OPTIONS: { v: PeriodPreset; k: string }[] = [
    { v: 'today', k: 'period_today' },
    { v: 'yesterday', k: 'period_yesterday' },
    { v: 'week', k: 'period_this_week' },
    { v: 'last_week', k: 'period_last_week' },
    { v: 'month', k: 'period_this_month' },
    { v: 'last_month', k: 'period_last_month' },
    { v: 'year', k: 'period_this_year' },
    { v: 'all', k: 'period_all' },
    { v: 'custom', k: 'period_custom' },
];

const ANALYTICS_ITEMS: { id: string; icon: any; label: string }[] = [
    { id: 'revenue', icon: DollarSign, label: 'total_revenue' },
    { id: 'net_profit', icon: TrendingUp, label: 'net_profit' },
    { id: 'invoice_count', icon: FileText, label: 'invoice_count' },
    { id: 'customer_count', icon: Users, label: 'customer_count' },
    { id: 'visit_count', icon: Calendar, label: 'visit_count' },
    { id: 'top_services', icon: Scissors, label: 'top_services' },
    { id: 'bottom_services', icon: Scissors, label: 'bottom_services' },
    { id: 'top_staff', icon: Award, label: 'top_staff' },
    { id: 'staff_revenue', icon: Users, label: 'staff_revenue' },
    { id: 'staff_services', icon: FileText, label: 'staff_services_count' },
    { id: 'avg_invoice', icon: BarChart2, label: 'avg_invoice' },
    { id: 'revenue_day', icon: Activity, label: 'revenue_by_day' },
    { id: 'revenue_week', icon: Activity, label: 'revenue_by_week' },
    { id: 'revenue_month', icon: Activity, label: 'revenue_by_month' },
    { id: 'revenue_year', icon: Activity, label: 'revenue_by_year' },
    { id: 'period_performance', icon: Clock, label: 'period_performance' },
];

const REPORT_ITEMS: { id: string; icon: any; label: string }[] = [
    { id: 'sales', icon: DollarSign, label: 'report_sales' },
    { id: 'invoices', icon: FileText, label: 'report_invoices' },
    { id: 'services', icon: Scissors, label: 'report_services' },
    { id: 'customers', icon: Users, label: 'report_customers' },
    { id: 'staff', icon: Award, label: 'report_staff' },
    { id: 'staff_revenue', icon: Users, label: 'report_staff_revenue' },
    { id: 'top_services', icon: TrendingUp, label: 'report_top_services' },
    { id: 'bottom_services', icon: TrendingDown, label: 'report_bottom_services' },
    { id: 'discounts', icon: Tag, label: 'report_discounts' },
    { id: 'returns', icon: TrendingDown, label: 'report_returns' },
    { id: 'expenses', icon: Wallet, label: 'report_expenses' },
    { id: 'net_profit', icon: Banknote, label: 'report_net_profit' },
    { id: 'payments', icon: Banknote, label: 'report_payments' },
    { id: 'reservations', icon: Calendar, label: 'report_reservations' },
    { id: 'top_customers', icon: Award, label: 'report_top_customers' },
    { id: 'revenue_periods', icon: Activity, label: 'report_revenue_periods' },
];

/* ------------------------------ مكوّنات صغيرة ------------------------------ */

const MenuItem = ({ active, onClick, icon: Icon, label }: any) => (
    <button
        type="button"
        onClick={onClick}
        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs transition-colors text-start cursor-pointer ${active
            ? 'bg-primary-600 text-white font-bold shadow-xs'
            : 'text-slate-600 dark:text-slate-300 font-medium hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'}`}
    >
        <Icon size={15} className={`shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
        <span className="truncate">{label}</span>
    </button>
);

const ReportTable = ({ headers, rows, totals }: { headers: string[]; rows: (string | number)[][]; totals?: { label: string; value: string }[] }) => (
    <div className="overflow-x-auto custom-scrollbar rounded-xl border border-slate-200 dark:border-slate-700/70">
        <table className="w-full text-xs border-collapse">
            <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700/70">
                    {headers.map((h, i) => (
                        <th key={i} className="px-3.5 py-3 text-start font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">{h}</th>
                    ))}
                </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {rows.map((r, i) => (
                    <tr key={i} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                        {r.map((c, j) => (
                            <td key={j} className="px-3.5 py-2.5 text-slate-700 dark:text-slate-200 whitespace-nowrap font-mono">{c}</td>
                        ))}
                    </tr>
                ))}
            </tbody>
            {totals && totals.length > 0 && (
                <tfoot>
                    <tr className="bg-primary-50/70 dark:bg-primary-950/30 border-t border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white">
                        <td className="px-3.5 py-3" colSpan={Math.max(1, headers.length - 1)}>{totals[0].label}</td>
                        <td className="px-3.5 py-3 text-end whitespace-nowrap font-mono">{totals[0].value}</td>
                    </tr>
                    {totals.slice(1).map((tt, i) => (
                        <tr key={i} className="bg-slate-50 dark:bg-slate-900/50 font-bold text-slate-700 dark:text-slate-200">
                            <td className="px-3.5 py-2.5" colSpan={Math.max(1, headers.length - 1)}>{tt.label}</td>
                            <td className="px-3.5 py-2.5 text-end whitespace-nowrap font-mono">{tt.value}</td>
                        </tr>
                    ))}
                </tfoot>
            )}
        </table>
        {!rows.length && <p className="text-center text-slate-400 py-8 text-xs">—</p>}
    </div>
);

const BarsList = ({ rows, total, color = '#2563eb' }: { rows: { label: string; value: number }[]; total: number; color?: string }) => (
    <div className="space-y-3">
        {rows.map((r, idx) => (
            <div key={r.label + idx} className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-mono font-bold text-xs text-slate-500 shrink-0">{idx + 1}</div>
                <div className="flex-1 min-w-0">
                    <div className="flex justify-between mb-1 gap-2">
                        <span className="font-semibold text-xs text-slate-800 dark:text-slate-200 truncate">{r.label}</span>
                        <span className="font-bold font-mono text-xs text-slate-900 dark:text-white shrink-0 tabular-nums">{r.value.toLocaleString('en-US')}</span>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2">
                        <div className="h-2 rounded-full transition-all duration-500" style={{ width: `${total > 0 ? Math.max(2, (r.value / total) * 100) : 0}%`, backgroundColor: color }}></div>
                    </div>
                </div>
            </div>
        ))}
        {!rows.length && <p className="text-center text-slate-400 py-8 text-xs">—</p>}
    </div>
);

const StatBox = ({ label, value, sub, icon: Icon, color = 'blue', valueColor }: any) => {
    const iconBg = color === 'emerald'
        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
        : color === 'rose'
        ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
        : 'bg-primary-500/10 text-primary-600 dark:text-primary-400';
    const textColor = valueColor || (
        color === 'emerald'
            ? 'text-emerald-600 dark:text-emerald-400'
            : color === 'rose'
            ? 'text-rose-600 dark:text-rose-400'
            : 'text-slate-900 dark:text-white'
    );
    return (
        <div className="bg-white dark:bg-slate-800/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/70">
            <div className="flex items-center justify-between mb-2">
                <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">{label}</p>
                {Icon && (
                    <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${iconBg}`}>
                        <Icon size={16} />
                    </span>
                )}
            </div>
            <h3 className={`text-xl font-extrabold font-mono tabular-nums tracking-tight ${textColor}`}>{value}</h3>
            {sub && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">{sub}</p>}
        </div>
    );
};

/* --------------------------------- الصفحة --------------------------------- */

export const StatsPage = () => {
    const { state, t, language, currentUser } = useApp();
    // تمت إزالة التحديث الدوري غير المستخدم لتسريع الأداء

    // فصل وعزل الفروع بالكامل — الفرع الحالي فقط
    const activeLocationId = String(state.settings.currentLocationId || state.locations[0]?.id || '1');
    const selectedBranch = activeLocationId;
    const activeBranch = state.locations.find(l => String(l.id) === selectedBranch);

    // فلاتر الفترة
    const [preset, setPreset] = useState<PeriodPreset>('today');
    const [customFrom, setCustomFrom] = useState(localISO());
    const [customTo, setCustomTo] = useState(localISO());
    const period = useMemo(() => calcPeriod(preset, customFrom, customTo), [preset, customFrom, customTo]);

    // القائمة الجانبية (تبديل منظم بين التحليلات والتقارير)
    const [sidebarTab, setSidebarTab] = useState<'analytics' | 'reports'>('analytics');
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
    const [view, setView] = useState('a:revenue');

    // فلاتر إضافية
    const [staffF, setStaffF] = useState('');
    const [serviceF, setServiceF] = useState('');
    const [payF, setPayF] = useState('');
    const [custF, setCustF] = useState('');
    const [statusF, setStatusF] = useState('');
    // مقاس ورق التقارير (محفوظ محلياً): A4 / A5 / حراري 80mm / حراري 58mm
    const [paperSize, setPaperSize] = useState<ReportPaperSize>(() => {
        try {
            const s = localStorage.getItem('report_print_size');
            return (s === 'A5' || s === '80mm' || s === '58mm') ? (s as ReportPaperSize) : 'A4';
        } catch { return 'A4'; }
    });
    const changePaperSize = (s: string) => {
        const v: ReportPaperSize = (s === 'A5' || s === '80mm' || s === '58mm') ? (s as ReportPaperSize) : 'A4';
        setPaperSize(v);
        try { localStorage.setItem('report_print_size', v); } catch { /* ignore */ }
    };

    const kind: 'analytics' | 'report' = view.startsWith('a:') ? 'analytics' : 'report';
    const viewId = view.slice(2);

    // تصفية وعزل البيانات للفرع الحالي فقط
    const branchInvoices = useMemo(() => {
        return state.invoices.filter(i => belongsToBranch(i, selectedBranch, activeBranch?.name));
    }, [state.invoices, selectedBranch, activeBranch]);

    const branchReturns = useMemo(() => {
        return (state.returns || []).filter(r => belongsToBranch(r, selectedBranch, activeBranch?.name));
    }, [state.returns, selectedBranch, activeBranch]);

    const branchExpenses = useMemo(() => {
        return (state.expenses || []).filter(e => belongsToBranch(e, selectedBranch, activeBranch?.name));
    }, [state.expenses, selectedBranch, activeBranch]);

    const branchReservations = useMemo(() => {
        return (state.reservations || []).filter(r => belongsToBranch(r, selectedBranch, activeBranch?.name));
    }, [state.reservations, selectedBranch, activeBranch]);

    const branchStaffPayments = useMemo(() => {
        return (state.staffPayments || []).filter(sp => belongsToBranch(sp, selectedBranch));
    }, [state.staffPayments, selectedBranch]);

    // بيانات الفترة (لحظية ومفصولة بالكامل بحسب الفرع)
    const periodInvs = useMemo(() => periodInvoices(branchInvoices, period), [branchInvoices, period]);
    const periodRets = useMemo(() => periodReturns(branchReturns, period), [branchReturns, period]);
    const periodExps = useMemo(() => periodExpenses(branchExpenses, period), [branchExpenses, period]);
    const periodResv = useMemo(() => periodReservations(branchReservations, period), [branchReservations, period]);
    const periodPays = useMemo(() => periodStaffPayments(branchStaffPayments, period), [branchStaffPayments, period]);

    const applyFilters = (list: Invoice[]): Invoice[] => list.filter(inv => {
        const pay = paymentOf(inv);
        const payMatches = !payF || (
            payF === 'instapay'
                ? (pay.method === 'instapay' || pay.method === 'card' || pay.parts.some(p => p.method === 'instapay' || p.method === 'card'))
                : (pay.method === payF || pay.parts.some(p => p.method === payF))
        );
        return (
            (!staffF || inv.staffName === staffF) &&
            (!serviceF || inv.items.some(it => it.itemId === serviceF)) &&
            (!custF || String(inv.customerId) === custF) &&
            payMatches
        );
    });

    const invoices = applyFilters(periodInvs);
    const returns = periodRets.filter(r => !staffF || r.staffName === staffF);
    const profit = profitBreakdown(invoices, returns, periodExps, periodPays, state.items);

    const reportInvs = statusF === 'void'
        ? applyFilters(voidInvoices(branchInvoices, period))
        : applyFilters(statusF ? periodInvs.filter(i => i.status === statusF) : periodInvs);

    const servicesSorted = useMemo(() => byService(invoices).sort((a, b) => b.revenue - a.revenue), [invoices]);
    const staffSorted = useMemo(() => byStaff(invoices, t('unknown_staff')).sort((a, b) => b.revenue - a.revenue), [invoices, t]);
    const customersSorted = useMemo(() => byCustomer(invoices, state.customers).sort((a, b) => b.spent - a.spent), [invoices, state.customers]);
    const paySplit = useMemo(() => byPaymentMethod(invoices), [invoices]);

    const periodLabel = preset === 'custom' ? `${customFrom} → ${customTo}` : t(PERIOD_OPTIONS.find(o => o.v === preset)?.k || 'today');
    const filterSummary = [
        staffF ? `${t('staff')}: ${staffF}` : '',
        serviceF ? `${t('service')}: ${state.items.find(i => i.id === serviceF)?.nameAr || serviceF}` : '',
        custF ? `${t('customer')}: ${state.customers.find(c => String(c.id) === custF)?.name || custF}` : '',
        payF ? `${t('payment_method')}: ${t(payF)}` : '',
        statusF ? `${t('invoice_status')}: ${t(statusF)}` : '',
    ].filter(Boolean).join(' · ');

    const money = (n: number) => round2(n).toLocaleString('en-US');
    const subtitle = `${state.settings.shopName} · ${t('date_range')}: ${periodLabel}${filterSummary ? ' · ' + filterSummary : ''}`;

    /* ------------------------------ بناء التقارير ------------------------------ */
    const buildReport = (id: string): ReportDoc | null => {
        const egp = (n: number | string) => `${n} ${t('egp')}`;
        const payLabel = (inv: Invoice) => t(paymentOf(inv).method as any);
        const statusLabel = (s: string) => t(s as any);
        switch (id) {
            case 'sales': {
                const groups = revenueGroups(reportInvs, 'day');
                return {
                    title: t('report_sales'), subtitle,
                    headers: [t('date'), t('invoices'), t('total_revenue')],
                    rows: groups.map(g => [g.label, g.count, money(g.revenue)]),
                    totals: [
                        { label: t('invoices'), value: String(reportInvs.length) },
                        { label: t('total_revenue'), value: egp(money(sumRevenue(reportInvs))) },
                    ],
                };
            }
            case 'invoices': {
                const rows = reportInvs.map(inv => [
                    inv.id, inv.date, inv.customerName || '-', inv.staffName || t('unknown_staff'),
                    money(inv.total), payLabel(inv), statusLabel(inv.status),
                ]);
                return {
                    title: t('report_invoices'), subtitle,
                    headers: ['#', t('date'), t('customer'), t('staff'), t('total'), t('payment_method'), t('status')],
                    rows,
                    totals: [{ label: `${t('report_rows')} / ${t('total_revenue')}`, value: `${reportInvs.length} · ${egp(money(sumRevenue(reportInvs)))}` }],
                };
            }
            case 'services': {
                const total = sumRevenue(reportInvs);
                return {
                    title: t('report_services'), subtitle,
                    headers: [t('service'), t('quantity'), t('total_revenue'), '%'],
                    rows: servicesFor(reportInvs).map(s => [s.name, s.qty, money(s.revenue), total > 0 ? `${Math.round((s.revenue / total) * 100)}%` : '0%']),
                    totals: [
                        { label: t('invoice_count'), value: String(reportInvs.length) },
                        { label: t('total_revenue'), value: egp(money(total)) },
                    ],
                };
            }
            case 'customers': {
                const rows = byCustomer(reportInvs, state.customers).sort((a, b) => b.spent - a.spent);
                return {
                    title: t('report_customers'), subtitle,
                    headers: [t('customer'), t('visits'), t('total_revenue')],
                    rows: rows.map(c => [c.name, c.visits, money(c.spent)]),
                    totals: [
                        { label: t('invoice_count'), value: String(reportInvs.length) },
                        { label: t('total_revenue'), value: egp(money(sumRevenue(reportInvs))) },
                    ],
                };
            }
            case 'staff': {
                const rows = byStaff(reportInvs, t('unknown_staff')).sort((a, b) => b.revenue - a.revenue);
                const total = sumRevenue(reportInvs);
                return {
                    title: t('report_staff'), subtitle,
                    headers: [t('staff'), t('invoice_count'), t('services'), t('total_revenue'), '%'],
                    rows: rows.map(s => [s.name, s.invoices, s.services, money(s.revenue), total > 0 ? `${Math.round((s.revenue / total) * 100)}%` : '0%']),
                    totals: [
                        { label: t('invoice_count'), value: String(reportInvs.length) },
                        { label: t('total_revenue'), value: egp(money(total)) },
                    ],
                };
            }
            case 'staff_revenue': {
                const rows = byStaff(reportInvs, t('unknown_staff')).sort((a, b) => b.revenue - a.revenue);
                const total = sumRevenue(reportInvs);
                return {
                    title: t('report_staff_revenue'), subtitle,
                    headers: [t('staff'), t('total_revenue'), '%'],
                    rows: rows.map(s => [s.name, money(s.revenue), total > 0 ? `${Math.round((s.revenue / total) * 100)}%` : '0%']),
                    totals: [
                        { label: t('invoice_count'), value: String(reportInvs.length) },
                        { label: t('total_revenue'), value: egp(money(total)) },
                    ],
                };
            }
            case 'top_services': {
                const rows = servicesFor(reportInvs).sort((a, b) => b.revenue - a.revenue).slice(0, 10);
                return {
                    title: t('report_top_services'), subtitle,
                    headers: ['#', t('service'), t('quantity'), t('total_revenue')],
                    rows: rows.map((s, i) => [i + 1, s.name, s.qty, money(s.revenue)]),
                    totals: [{ label: t('total_revenue'), value: egp(money(rows.reduce((s, r) => s + r.revenue, 0))) }],
                };
            }
            case 'bottom_services': {
                const rows = servicesFor(reportInvs).sort((a, b) => a.revenue - b.revenue).slice(0, 10);
                return {
                    title: t('report_bottom_services'), subtitle,
                    headers: ['#', t('service'), t('quantity'), t('total_revenue')],
                    rows: rows.map((s, i) => [i + 1, s.name, s.qty, money(s.revenue)]),
                    totals: [{ label: t('total_revenue'), value: egp(money(rows.reduce((s, r) => s + r.revenue, 0))) }],
                };
            }
            case 'discounts': {
                const discounted = reportInvs.filter(i => (i.discountPercent || 0) > 0 || (i.discountAmount || 0) > 0);
                const rows = discounted.map(i => {
                    const discVal = (i.discountAmount !== undefined && i.discountAmount !== null)
                        ? round2(i.discountAmount)
                        : round2((i.subtotal || 0) * (i.discountPercent || 0) / 100);
                    return [
                        i.id, i.date, i.customerName || '-', `${round2(i.discountPercent || 0)}%`,
                        money(discVal), money(i.total),
                    ];
                });
                return {
                    title: t('report_discounts'), subtitle,
                    headers: ['#', t('date'), t('customer'), t('discount'), t('discount') + ' (' + t('egp') + ')', t('total')],
                    rows,
                    totals: [{ label: t('discounts_given'), value: egp(money(sumDiscounts(reportInvs))) }],
                };
            }
            case 'returns': {
                const retRows = returns.map(r => [
                    t('returns'), r.invoiceId, r.date, money(r.refundAmount), r.status === 'approved' ? t('paid') : t('pending'),
                ]);
                const retTotal = round2(returns.reduce((s, r) => s + (Number(r.refundAmount) || 0), 0));
                const voids = voidInvoices(branchInvoices, period);
                const voidRows = voids.map(i => [t('void'), i.id, i.date, money(i.total), t('void')]);
                return {
                    title: t('report_returns'), subtitle,
                    headers: [t('type'), t('invoice'), t('date'), t('total'), t('status')],
                    rows: [...retRows, ...voidRows],
                    totals: [
                        { label: t('returns_total'), value: egp(money(retTotal)) },
                        { label: t('void'), value: String(voids.length) },
                    ],
                };
            }
            case 'expenses': {
                const rows = periodExps.map(e => [e.title, e.category, e.date, money(e.amount)]);
                return {
                    title: t('report_expenses'), subtitle,
                    headers: [t('name'), t('category'), t('date'), t('total')],
                    rows,
                    totals: [{ label: t('expenses'), value: egp(money(periodExps.reduce((s, e) => s + (e.amount || 0), 0))) }],
                };
            }
            case 'net_profit': {
                const b = profitBreakdown(reportInvs, returns, periodExps, periodPays, state.items);
                return {
                    title: t('report_net_profit'), subtitle,
                    headers: [t('name'), t('total')],
                    rows: [
                        [t('total_revenue'), money(b.revenue)],
                        [t('returns_total'), `- ${money(b.returns)}`],
                        [t('expenses'), `- ${money(b.expenses)}`],
                        [t('staff_costs'), `- ${money(b.staffCosts)}`],
                        [t('net_profit'), money(b.netProfit)],
                    ],
                    totals: [{ label: t('net_profit'), value: egp(money(b.netProfit)) }],
                };
            }
            case 'payments': {
                const invs = reportInvs;
                const p = byPaymentMethod(invs);
                return {
                    title: t('report_payments'), subtitle,
                    headers: [t('payment_method'), t('total_revenue')],
                    rows: [
                        [t('cash') || 'نقدي', money(p.cash)],
                        [t('card') || 'بطاقات بنكية', money(p.card)],
                        [t('wallet') || 'محافظ إلكترونية', money(p.wallet)],
                        [language === 'ar' ? 'تحويل بنكي (انستاباي)' : 'Bank Transfer (Insta)', money(p.instapay)],
                        [language === 'ar' ? 'على الحساب (آجل)' : 'On Account (Credit)', money(p.credit)],
                    ],
                    totals: [{ label: t('total_revenue'), value: egp(money(sumRevenue(invs))) }],
                };
            }
            case 'reservations': {
                const rows = periodResv.map(r => [
                    r.customerName || '-', r.serviceName || '-', r.date, r.time, t(r.status as any),
                ]);
                return {
                    title: t('report_reservations'), subtitle,
                    headers: [t('customer'), t('service'), t('date'), t('time'), t('status')],
                    rows,
                    totals: [{ label: t('reservations'), value: String(periodResv.length) }],
                };
            }
            case 'top_customers': {
                const rows = byCustomer(reportInvs, state.customers).sort((a, b) => b.spent - a.spent).slice(0, 10);
                return {
                    title: t('report_top_customers'), subtitle,
                    headers: ['#', t('customer'), t('visits'), t('total_revenue')],
                    rows: rows.map((c, i) => [i + 1, c.name, c.visits, money(c.spent)]),
                    totals: [{ label: t('total_revenue'), value: egp(money(rows.reduce((s, r) => s + r.spent, 0))) }],
                };
            }
            case 'revenue_periods': {
                const rows: (string | number)[][] = [];
                (['day', 'week', 'month'] as const).forEach(g => {
                    revenueGroups(reportInvs, g).forEach(gr => {
                        rows.push([t(g === 'day' ? 'revenue_by_day' : g === 'week' ? 'revenue_by_week' : 'revenue_by_month'), gr.label, gr.count, money(gr.revenue)]);
                    });
                });
                return {
                    title: t('report_revenue_periods'), subtitle,
                    headers: [t('date_range'), t('date'), t('invoices'), t('total_revenue')],
                    rows,
                    totals: [{ label: t('total_revenue'), value: egp(money(sumRevenue(reportInvs))) }],
                };
            }
            default: return null;
        }
    };

    const servicesFor = (list: Invoice[]) => byService(list);

    const openPrint = (id: string, asPdf = false) => {
        const doc = buildReport(id);
        if (!doc) return;
        openReportPreview(doc, { pageSize: paperSize, ...(asPdf ? { hint: t('pdf_hint') } : {}) });
    };

    /* ------------------------------ عروض التحليلات ------------------------------ */
    const renderAnalytics = () => {
        const noData = <p className="text-center text-slate-400 py-10">{t('no_data')}</p>;
        switch (viewId) {
            case 'revenue':
                return (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <Card>
                            <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><DollarSign className="text-emerald-500" /> {t('total_revenue')}</h3>
                            <div className="text-4xl font-bold text-emerald-600 dark:text-emerald-400 mb-4">{money(profit.revenue)} <span className="text-base font-normal text-slate-400">{t('egp')}</span></div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
                                <div className="bg-slate-50 dark:bg-slate-700/50 rounded-xl p-3 flex flex-col justify-between"><div className="text-slate-500 dark:text-slate-400 text-xs">{t('cash')}</div><b className="text-emerald-600 dark:text-emerald-400 font-mono text-sm mt-1">{money(paySplit.cash)}</b></div>
                                <div className="bg-slate-50 dark:bg-slate-700/50 rounded-xl p-3 flex flex-col justify-between"><div className="text-slate-500 dark:text-slate-400 text-xs whitespace-nowrap">{language === 'ar' ? 'الدفع الإلكتروني' : 'Electronic'}</div><b className="text-primary-600 dark:text-primary-400 font-mono text-sm mt-1">{money(round2(paySplit.card + paySplit.wallet + paySplit.instapay))}</b></div>
                                <div className="bg-slate-50 dark:bg-slate-700/50 rounded-xl p-3 flex flex-col justify-between"><div className="text-slate-500 dark:text-slate-400 text-xs whitespace-nowrap">{language === 'ar' ? 'الآجل (على الحساب)' : 'On Account'}</div><b className="text-rose-600 dark:text-rose-400 font-mono text-sm mt-1">{money(paySplit.credit)}</b></div>
                                <div className="bg-slate-50 dark:bg-slate-700/50 rounded-xl p-3 flex flex-col justify-between"><div className="text-slate-500 dark:text-slate-400 text-xs">{t('returns_total')}</div><b className="text-red-500 font-mono text-sm mt-1">{money(profit.returns)}</b></div>
                                <div className="bg-slate-50 dark:bg-slate-700/50 rounded-xl p-3 col-span-2 flex flex-col justify-between"><div className="text-slate-500 dark:text-slate-400 text-xs">{t('net_sales')}</div><b className="font-mono text-sm mt-1">{money(round2(profit.revenue - profit.returns))}</b></div>
                            </div>
                        </Card>
                        <Card>
                            <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><Activity className="text-emerald-500" /> {t('revenue_by_day')}</h3>
                            <SimpleBarChart data={revenueByDay(invoices, period)} color="#10b981" />
                        </Card>
                        <Card className="lg:col-span-2">
                            <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><PieChart className="text-primary-500" /> {t('revenue_by_service')}</h3>
                            <BarsList rows={servicesSorted.slice(0, 8).map(s => ({ label: s.name, value: s.revenue }))} total={profit.revenue} color="#2563eb" />
                        </Card>
                    </div>
                );
            case 'net_profit':
                return (
                    <Card>
                        <h3 className="font-bold text-lg mb-6 flex items-center gap-2"><TrendingUp className="text-emerald-500" /> {t('net_profit')}</h3>
                        <div className="space-y-3 max-w-2xl">
                            {[
                                { label: t('total_revenue'), value: profit.revenue, cls: 'text-emerald-600' },
                                { label: t('returns_total'), value: -profit.returns, cls: 'text-red-500' },
                                { label: t('expenses'), value: -profit.expenses, cls: 'text-red-500' },
                                { label: t('staff_costs'), value: -profit.staffCosts, cls: 'text-rose-600' },
                            ].map(r => (
                                <div key={r.label} className="flex justify-between items-center bg-slate-50 dark:bg-slate-700/50 rounded-xl px-4 py-3">
                                    <span className="font-medium text-slate-600 dark:text-slate-300">{r.label}</span>
                                    <span className={`font-bold ${r.cls}`}>{r.value < 0 ? '- ' : ''}{money(Math.abs(r.value))} {t('egp')}</span>
                                </div>
                            ))}
                            <div className="flex justify-between items-center bg-gradient-to-r from-emerald-600 to-emerald-500 text-white rounded-xl px-4 py-4 shadow-lg shadow-emerald-600/25">
                                <span className="font-bold">{t('net_profit')}</span>
                                <span className="font-bold text-xl">{money(profit.netProfit)} {t('egp')}</span>
                            </div>
                            <p className="text-xs text-slate-400">{t('discounts_given')}: {money(profit.discounts)} {t('egp')} — {t('report_filter_hint')}</p>
                        </div>
                    </Card>
                );
            case 'invoice_count':
                return (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <StatBox label={t('invoice_count')} value={invoices.length} icon={FileText} color="blue" />
                        <StatBox label={t('avg_invoice')} value={`${money(avgInvoiceOf(invoices))} ${t('egp')}`} icon={BarChart2} color="blue" />
                        <StatBox label={t('total_revenue')} value={`${money(profit.revenue)} ${t('egp')}`} icon={DollarSign} color="emerald" />
                        <Card className="md:col-span-3">
                            <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><FileText className="text-primary-500" /> {t('status')}</h3>
                            <div className="flex flex-wrap gap-3">
                                {(['paid', 'pending', 'refunded', 'void'] as const).map(s => (
                                    <div key={s} className="bg-slate-50 dark:bg-slate-700/50 rounded-xl px-4 py-3 text-sm">
                                        <div className="text-slate-500 text-xs">{t(s as any)}</div>
                                        <b className="text-lg">{branchInvoices.filter(i => i.status === s && inPeriodQuick(i)).length}</b>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    </div>
                );
            case 'customer_count':
                return (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <StatBox label={t('customer_count')} value={distinctCustomers(invoices)} icon={Users} color="blue" />
                        <StatBox label={t('visit_count')} value={visitsOf(invoices, periodResv)} icon={Calendar} color="blue" />
                        <StatBox label={t('total_revenue')} value={`${money(profit.revenue)} ${t('egp')}`} icon={DollarSign} color="emerald" />
                        <Card className="md:col-span-3">
                            <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><Award className="text-rose-500" /> {t('top_customers')}</h3>
                            <BarsList rows={customersSorted.slice(0, 8).map(c => ({ label: `${c.name} (${c.visits})`, value: c.spent }))} total={profit.revenue} color="#f59e0b" />
                        </Card>
                    </div>
                );
            case 'visit_count': {
                const cancelled = periodResv.filter(r => r.status === 'cancelled').length;
                return (
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                        <StatBox label={t('visit_count')} value={visitsOf(invoices, periodResv)} icon={Calendar} color="blue" />
                        <StatBox label={t('invoices')} value={invoices.length} icon={FileText} color="blue" />
                        <StatBox label={t('reservations')} value={`${periodResv.length}${cancelled ? ` (${cancelled} ${t('void')})` : ''}`} icon={Users} color="emerald" />
                        <StatBox label={t('customer_count')} value={distinctCustomers(invoices)} icon={Users} color="blue" />
                    </div>
                );
            }
            case 'top_services':
            case 'bottom_services': {
                const desc = viewId === 'top_services';
                const rows = (desc ? servicesSorted : [...servicesSorted].sort((a, b) => a.revenue - b.revenue)).slice(0, 8);
                return (
                    <Card>
                        <h3 className="font-bold text-lg mb-6 flex items-center gap-2">
                            {desc ? <TrendingUp className="text-emerald-500" /> : <TrendingDown className="text-red-500" />}
                            {t(desc ? 'top_services' : 'bottom_services')}
                        </h3>
                        <BarsList rows={rows.map(s => ({ label: `${s.name} (${s.qty})`, value: s.revenue }))} total={desc ? profit.revenue : (rows[0]?.revenue || 1)} color={desc ? '#10b981' : '#f43f5e'} />
                    </Card>
                );
            }
            case 'top_staff': {
                const top = staffSorted[0];
                return (
                    <div className="space-y-6">
                        {top ? (
                            <Card className="bg-gradient-to-r from-amber-600 to-yellow-500 text-white border-none relative overflow-hidden">
                                <div className="absolute top-0 left-0 p-6 opacity-20"><Award size={110} /></div>
                                <div className="relative z-10 flex items-center gap-5">
                                    <div className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center border-4 border-white/30 shadow-xl text-3xl font-bold">1</div>
                                    <div>
                                        <div className="uppercase tracking-wider text-xs font-bold text-yellow-100 mb-1">{t('top_staff')}</div>
                                        <h2 className="text-3xl font-bold mb-1">{top.name}</h2>
                                        <p className="text-yellow-100">{t('total_revenue')}: <b className="bg-white/20 px-2 py-0.5 rounded">{money(top.revenue)} {t('egp')}</b> · {t('invoices')}: {top.invoices}</p>
                                    </div>
                                </div>
                            </Card>
                        ) : null}
                        <Card>
                            <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><Users className="text-yellow-500" /> {t('staff_performance')}</h3>
                            <BarsList rows={staffSorted.map(s => ({ label: s.name, value: s.revenue }))} total={profit.revenue} color="#eab308" />
                        </Card>
                    </div>
                );
            }
            case 'staff_revenue':
                return (
                    <Card>
                        <h3 className="font-bold text-lg mb-6 flex items-center gap-2"><Users className="text-primary-500" /> {t('staff_revenue')}</h3>
                        <BarsList rows={staffSorted.map(s => ({ label: s.name, value: s.revenue }))} total={profit.revenue} color="#3b82f6" />
                    </Card>
                );
            case 'staff_services':
                return (
                    <Card>
                        <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><FileText className="text-primary-500" /> {t('staff_services_count')}</h3>
                        <ReportTable
                            headers={[t('staff'), t('invoices'), t('services'), t('total_revenue')]}
                            rows={staffSorted.map(s => [s.name, s.invoices, s.services, money(s.revenue)])}
                            totals={[{ label: t('total_revenue'), value: `${money(profit.revenue)} ${t('egp')}` }]}
                        />
                    </Card>
                );
            case 'avg_invoice':
                return (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <StatBox label={t('avg_invoice')} value={`${money(avgInvoiceOf(invoices))} ${t('egp')}`} icon={BarChart2} color="blue" />
                        <StatBox label={t('invoice_count')} value={invoices.length} icon={FileText} color="blue" />
                        <StatBox label={t('total_revenue')} value={`${money(profit.revenue)} ${t('egp')}`} icon={DollarSign} color="emerald" />
                        <Card className="md:col-span-3">
                            <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><Activity className="text-primary-500" /> {t('revenue_by_day')}</h3>
                            <SimpleBarChart data={revenueByDay(invoices, period)} color="#8b5cf6" />
                        </Card>
                    </div>
                );
            case 'revenue_day':
            case 'revenue_week':
            case 'revenue_month': {
                const g = viewId === 'revenue_day' ? 'day' : viewId === 'revenue_week' ? 'week' : 'month';
                const groups = revenueGroups(invoices, g);
                return (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <Card>
                            <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><Activity className="text-emerald-500" /> {t(g === 'day' ? 'revenue_by_day' : g === 'week' ? 'revenue_by_week' : 'revenue_by_month')}</h3>
                            <SimpleBarChart data={groups.map(x => ({ label: x.label, value: x.revenue }))} color="#10b981" />
                        </Card>
                        <Card>
                            <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><BarChart2 className="text-primary-500" /> {t('invoices')} · {t('total_revenue')}</h3>
                            <ReportTable
                                headers={[t('date'), t('invoices'), t('total_revenue')]}
                                rows={groups.map(x => [x.label, x.count, money(x.revenue)])}
                                totals={[{ label: t('total_revenue'), value: `${money(sumRevenue(invoices))} ${t('egp')}` }]}
                            />
                        </Card>
                    </div>
                );
            }
            case 'revenue_year': {
                const yearPeriod = calcPeriod('year');
                const yearInvs = periodInvoices(branchInvoices, yearPeriod);
                const months = revenueByMonth(yearInvs, new Date().getFullYear(),
                    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']);
                const yearRevenue = sumRevenue(yearInvs);
                return (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <Card>
                            <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><Activity className="text-emerald-500" /> {t('revenue_by_year')}</h3>
                            <SimpleBarChart data={months} color="#0ea5e9" />
                        </Card>
                        <Card>
                            <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><DollarSign className="text-emerald-500" /> {t('total_revenue')}</h3>
                            <div className="text-4xl font-bold text-emerald-600 dark:text-emerald-400 mb-4">{money(yearRevenue)} <span className="text-base font-normal text-slate-400">{t('egp')}</span></div>
                            <ReportTable
                                headers={[t('month'), t('total_revenue')]}
                                rows={months.filter(m => m.value > 0).map(m => [m.label, money(m.value)])}
                                totals={[{ label: t('revenue_by_year'), value: `${money(yearRevenue)} ${t('egp')}` }]}
                            />
                        </Card>
                    </div>
                );
            }
            case 'period_performance': {
                const rows: { key: string; p: PeriodPreset }[] = [
                    { key: 'period_today', p: 'today' },
                    { key: 'period_yesterday', p: 'yesterday' },
                    { key: 'period_this_week', p: 'week' },
                    { key: 'period_this_month', p: 'month' },
                    { key: 'period_this_year', p: 'year' },
                    { key: 'period_all', p: 'all' },
                ];
                return (
                    <Card>
                        <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><Clock className="text-primary-500" /> {t('period_performance')}</h3>
                        <ReportTable
                            headers={[t('date_range'), t('invoice_count'), t('total_revenue'), t('avg_invoice'), t('net_profit')]}
                            rows={rows.map(r => {
                                const pp = calcPeriod(r.p);
                                const invs = periodInvoices(branchInvoices, pp);
                                const rets = periodReturns(branchReturns, pp);
                                const exps = periodExpenses(branchExpenses, pp);
                                const pays = periodStaffPayments(branchStaffPayments, pp);
                                const b = profitBreakdown(invs, rets, exps, pays);
                                return [t(r.key), invs.length, money(b.revenue), money(avgInvoiceOf(invs)), money(b.netProfit)];
                            })}
                        />
                    </Card>
                );
            }
            default:
                return noData;
        }
    };

    // فحص سريع لحالة الفاتورة داخل الفترة الحالية (لبطاقات الحالات)
    const inPeriodQuick = (i: Invoice) => {
        const ts = typeof i.timestamp === 'number' ? i.timestamp : new Date(i.date).getTime();
        return ts >= period.from && ts <= period.to;
    };

    const activeFilterCount = [staffF, serviceF, payF, custF, kind === 'report' ? statusF : ''].filter(Boolean).length;

    /* --------------------------------- العرض --------------------------------- */
    return (
        <div className="space-y-5 animate-fade-in pb-24">
            {/* الهيدر الموحد */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-primary-600/10 dark:bg-primary-500/15 border border-primary-500/20 text-primary-600 dark:text-primary-400 flex items-center justify-center shrink-0">
                        <Activity size={22} />
                    </div>
                    <div>
                        <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                            {t('analytics')}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
                            {t('date_range')}: <strong className="text-slate-700 dark:text-slate-200">{periodLabel}</strong>
                            {filterSummary ? ` · ${filterSummary}` : ''}
                        </p>
                    </div>
                </div>

                {activeBranch && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 self-start sm:self-auto">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        <span>{activeBranch.name}</span>
                    </span>
                )}
            </div>

            <div className="flex flex-col lg:flex-row gap-5 items-start">
                {/* القائمة الجانبية المنظمة بتبويبين (التحليلات / التقارير) */}
                <aside className="w-full lg:w-64 shrink-0 lg:sticky lg:top-4">
                    <Card className="!p-3 space-y-2.5">
                        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700/70">
                            <button
                                type="button"
                                onClick={() => {
                                    setSidebarTab('analytics');
                                    if (!view.startsWith('a:')) setView('a:revenue');
                                }}
                                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                                    sidebarTab === 'analytics'
                                        ? 'bg-primary-600 text-white shadow-xs'
                                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                            >
                                <BarChart2 size={14} />
                                <span>{t('section_analytics')}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setSidebarTab('reports');
                                    if (!view.startsWith('r:')) setView('r:sales');
                                }}
                                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                                    sidebarTab === 'reports'
                                        ? 'bg-primary-600 text-white shadow-xs'
                                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                            >
                                <Printer size={14} />
                                <span>{t('reports')}</span>
                            </button>
                        </div>

                        <div className="space-y-0.5 max-h-[65vh] overflow-y-auto custom-scrollbar">
                            {sidebarTab === 'analytics'
                                ? ANALYTICS_ITEMS.map(item => (
                                    <MenuItem
                                        key={item.id}
                                        active={view === `a:${item.id}`}
                                        onClick={() => setView(`a:${item.id}`)}
                                        icon={item.icon}
                                        label={t(item.label)}
                                    />
                                ))
                                : REPORT_ITEMS.map(item => (
                                    <MenuItem
                                        key={item.id}
                                        active={view === `r:${item.id}`}
                                        onClick={() => setView(`r:${item.id}`)}
                                        icon={item.icon}
                                        label={t(item.label)}
                                    />
                                ))}
                        </div>
                    </Card>
                </aside>

                {/* المحتوى الرئيسي */}
                <div className="flex-1 min-w-0 space-y-5 w-full">
                    {/* شريط الفترة الزمنية + زر الفلاتر المتقدمة */}
                    <Card className="!p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                                {PERIOD_OPTIONS.map(o => {
                                    const active = preset === o.v;
                                    return (
                                        <button
                                            key={o.v}
                                            type="button"
                                            onClick={() => setPreset(o.v)}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                                                active
                                                    ? 'bg-primary-600 text-white shadow-xs'
                                                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-900/60 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                                            }`}
                                        >
                                            {t(o.k)}
                                        </button>
                                    );
                                })}
                            </div>

                            <button
                                type="button"
                                onClick={() => setShowAdvancedFilters(p => !p)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer shrink-0 ${
                                    showAdvancedFilters || activeFilterCount > 0
                                        ? 'bg-primary-500/10 text-primary-600 dark:text-primary-400 border-primary-500/30'
                                        : 'bg-slate-100 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200/70'
                                }`}
                            >
                                <Filter size={13} />
                                <span>{language === 'ar' ? 'تصفية متقدمة' : 'Filters'}</span>
                                {activeFilterCount > 0 && (
                                    <span className="px-1.5 py-0.2 rounded-full bg-primary-600 text-white text-[10px] font-mono">
                                        {activeFilterCount}
                                    </span>
                                )}
                            </button>
                        </div>

                        {preset === 'custom' && (
                            <div className="flex flex-wrap items-center gap-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-700/60 text-xs">
                                <span className="font-bold text-slate-500 dark:text-slate-400">{t('from_date')}:</span>
                                <input
                                    type="date"
                                    value={customFrom}
                                    onChange={e => setCustomFrom(e.target.value)}
                                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-900 dark:text-white font-mono outline-none focus:border-primary-500"
                                />
                                <span className="font-bold text-slate-500 dark:text-slate-400">{t('to_date')}:</span>
                                <input
                                    type="date"
                                    value={customTo}
                                    onChange={e => setCustomTo(e.target.value)}
                                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-900 dark:text-white font-mono outline-none focus:border-primary-500"
                                />
                            </div>
                        )}

                        {showAdvancedFilters && (
                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 items-end pt-3 border-t border-slate-100 dark:border-slate-700/60 animate-fade-in">
                                <div className="flex flex-col gap-1">
                                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{t('select_staff')}</label>
                                    <select value={staffF} onChange={e => setStaffF(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-xs font-bold outline-none focus:border-primary-500">
                                        <option value="">{t('filter_all')}</option>
                                        {staffSorted.length > 0
                                            ? staffSorted.map(s => <option key={s.name} value={s.name}>{s.name}</option>)
                                            : state.staff.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                                    </select>
                                </div>
                                <div className="flex flex-col gap-1">
                                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{t('select_service')}</label>
                                    <select value={serviceF} onChange={e => setServiceF(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-xs font-bold outline-none focus:border-primary-500">
                                        <option value="">{t('filter_all')}</option>
                                        {state.items.filter(i => i.type === 'service').map(i => <option key={i.id} value={i.id}>{i.nameAr}</option>)}
                                    </select>
                                </div>
                                <div className="flex flex-col gap-1">
                                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{t('payment_method')}</label>
                                    <select value={payF} onChange={e => setPayF(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-xs font-bold outline-none focus:border-primary-500">
                                        <option value="">{t('filter_all')}</option>
                                        <option value="cash">{t('cash')}</option>
                                        <option value="card">{t('card')}</option>
                                        <option value="wallet">{t('wallet')}</option>
                                        <option value="instapay">{language === 'ar' ? 'انستا / تحويل بنكي' : 'InstaPay / Bank'}</option>
                                        <option value="credit">{language === 'ar' ? 'على الحساب (آجل)' : 'Credit'}</option>
                                    </select>
                                </div>
                                <div className="flex flex-col gap-1">
                                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{t('select_customer')}</label>
                                    <select value={custF} onChange={e => setCustF(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-xs font-bold outline-none focus:border-primary-500">
                                        <option value="">{t('filter_all')}</option>
                                        {state.customers.map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
                                    </select>
                                </div>
                                {kind === 'report' && (
                                    <div className="flex flex-col gap-1">
                                        <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{t('invoice_status')}</label>
                                        <select value={statusF} onChange={e => setStatusF(e.target.value)}
                                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-xs font-bold outline-none focus:border-primary-500">
                                            <option value="">{t('all_statuses')}</option>
                                            <option value="paid">{t('paid')}</option>
                                            <option value="pending">{t('pending')}</option>
                                            <option value="refunded">{t('refunded')}</option>
                                            <option value="void">{t('void')}</option>
                                        </select>
                                    </div>
                                )}
                                {activeFilterCount > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => { setStaffF(''); setServiceF(''); setPayF(''); setCustF(''); setStatusF(''); }}
                                        className="px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                                    >
                                        <X size={14} /> {t('clear')}
                                    </button>
                                )}
                            </div>
                        )}
                    </Card>

                    {/* البطاقات العلوية الـ 4 */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                        <StatBox label={t('total_revenue')} value={`${money(profit.revenue)} ${t('egp')}`} sub={`${t('cash')}: ${money(paySplit.cash)}`} icon={DollarSign} color="emerald" />
                        <StatBox label={t('invoice_count')} value={invoices.length} sub={`${t('avg_invoice')}: ${money(avgInvoiceOf(invoices))}`} icon={FileText} color="blue" />
                        <StatBox label={t('customer_count')} value={distinctCustomers(invoices)} sub={`${t('visit_count')}: ${visitsOf(invoices, periodResv)}`} icon={Users} color="blue" />
                        <StatBox label={t('net_profit')} value={`${money(profit.netProfit)} ${t('egp')}`} sub={`${t('returns_total')}: ${money(profit.returns)} · ${t('expenses')}: ${money(profit.expenses)}`} icon={TrendingUp} color={profit.netProfit >= 0 ? 'emerald' : 'rose'} />
                    </div>

                    {/* العرض المحدد */}
                    {kind === 'analytics' ? renderAnalytics() : (
                        <Card>
                            <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100 dark:border-slate-700/60">
                                <h3 className="font-bold text-base flex items-center gap-2 text-slate-900 dark:text-white">
                                    <Printer size={18} className="text-primary-500" />
                                    {t(REPORT_ITEMS.find(r => r.id === viewId)?.label || 'reports')}
                                </h3>
                                <div className="flex flex-wrap items-center gap-2">
                                    <select
                                        value={paperSize}
                                        onChange={(e) => changePaperSize(e.target.value)}
                                        aria-label={t('paper_size')}
                                        className="text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-200 font-bold outline-none focus:border-primary-500 cursor-pointer"
                                    >
                                        <option value="A4">A4</option>
                                        <option value="A5">A5</option>
                                        <option value="80mm">{t('thermal_80')}</option>
                                        <option value="58mm">{t('thermal_58')}</option>
                                    </select>
                                    <button
                                        type="button"
                                        onClick={() => openPrint(viewId)}
                                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold transition-colors cursor-pointer"
                                    >
                                        <Printer size={15} /> {t('preview')}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => openPrint(viewId, true)}
                                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold transition-colors cursor-pointer"
                                    >
                                        {t('export_pdf')}
                                    </button>
                                </div>
                            </div>
                            {(() => {
                                const doc = buildReport(viewId);
                                if (!doc) return <p className="text-center text-slate-400 py-10">{t('no_data')}</p>;
                                return <ReportTable headers={doc.headers} rows={doc.rows} totals={doc.totals} />;
                            })()}
                        </Card>
                    )}
                </div>
            </div>
        </div>
    );
};
