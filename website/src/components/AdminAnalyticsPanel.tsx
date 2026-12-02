import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  CalendarDays,
  Wallet,
  Crown,
  Scissors,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { Invoice, Reservation } from '../types';
import {
  AR_WEEKDAYS_SHORT,
  fmtMoney,
  invoiceAmount,
  localDateKey,
  parseInvoiceDate,
} from '../lib/formatters';
import { AnimatedNumber, POS_EASE } from './PosMotionPrimitives';

interface AdminAnalyticsPanelProps {
  invoices: Invoice[];
  reservations: Reservation[];
  managedBranchLabel?: string;
}

interface TooltipProps {
  active?: boolean;
  payload?: any[];
}

const SimpleTooltip: React.FC<TooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const data = payload[0]?.payload;
  if (!data) return null;

  return (
    <div
      dir="rtl"
      className="rounded-xl bg-[#0B0D12] text-white border border-white/10 shadow-xl px-3.5 py-2 text-xs space-y-1"
    >
      <p className="font-bold text-zinc-300">{data.fullDay}</p>
      <p className="font-numeric font-black text-sm text-[#FF5A1F]">
        {fmtMoney(data.sales)} ج.م
      </p>
      {data.bookings > 0 && (
        <p className="text-[11px] text-zinc-400 font-numeric">
          {data.bookings} حجز مسجل
        </p>
      )}
    </div>
  );
};

export const AdminAnalyticsPanel: React.FC<AdminAnalyticsPanelProps> = ({
  invoices,
  reservations,
  managedBranchLabel,
}) => {
  const [range, setRange] = useState<'week' | 'month'>('week');

  const stats = useMemo(() => {
    const days = range === 'week' ? 7 : 30;
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    // Map sales by date key
    const salesMap = new Map<string, { sales: number; count: number }>();
    const staffSalesMap = new Map<string, { sales: number; count: number }>();
    const servicesMap = new Map<string, number>();

    let totalPeriodSales = 0;
    let totalPeriodInvoices = 0;

    for (const inv of invoices) {
      const d = parseInvoiceDate(inv);
      if (!d) continue;
      const key = localDateKey(d);
      const amt = invoiceAmount(inv);

      const cur = salesMap.get(key) || { sales: 0, count: 0 };
      salesMap.set(key, { sales: cur.sales + amt, count: cur.count + 1 });

      totalPeriodSales += amt;
      totalPeriodInvoices += 1;

      // Staff
      const staffName = (inv.staff_name || (inv as any).staffName || 'كاشير').trim();
      const st = staffSalesMap.get(staffName) || { sales: 0, count: 0 };
      staffSalesMap.set(staffName, { sales: st.sales + amt, count: st.count + 1 });

      // Services
      if (inv.items && Array.isArray(inv.items)) {
        for (const item of inv.items) {
          const name = item.name?.trim() || 'خدمة';
          servicesMap.set(name, (servicesMap.get(name) || 0) + (item.quantity || 1));
        }
      }
    }

    // Map reservations
    const bookingsMap = new Map<string, number>();
    let totalBookings = 0;
    let confirmedCount = 0;
    let pendingCount = 0;

    for (const res of reservations) {
      const dKey = res.date || (res.created_at ? localDateKey(new Date(res.created_at)) : null);
      if (!dKey) continue;

      bookingsMap.set(dKey, (bookingsMap.get(dKey) || 0) + 1);
      totalBookings += 1;
      if (res.status === 'confirmed') confirmedCount += 1;
      else if (res.status === 'pending') pendingCount += 1;

      // Service from booking
      if (res.service_name) {
        const sName = res.service_name.trim();
        servicesMap.set(sName, (servicesMap.get(sName) || 0) + 1);
      }
    }

    // Generate daily chart points
    const points = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(todayStart);
      d.setDate(todayStart.getDate() - i);
      const key = localDateKey(d);

      const daySales = salesMap.get(key)?.sales || 0;
      const dayBookings = bookingsMap.get(key) || 0;

      const dayLabel =
        days === 7
          ? i === 0
            ? 'اليوم'
            : AR_WEEKDAYS_SHORT[d.getDay()]
          : `${d.getDate()}/${d.getMonth() + 1}`;

      points.push({
        day: dayLabel,
        fullDay: `${AR_WEEKDAYS_SHORT[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`,
        sales: Math.round(daySales),
        bookings: dayBookings,
      });
    }

    // Top staff list (top 3 only)
    const topStaff = Array.from(staffSalesMap.entries())
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.sales - a.sales)
      .slice(0, 3);

    // Top services (top 3 only)
    const topServices = Array.from(servicesMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);

    const avgTicket = totalPeriodInvoices > 0 ? Math.round(totalPeriodSales / totalPeriodInvoices) : 0;

    return {
      points,
      totalSales: totalPeriodSales,
      totalInvoices: totalPeriodInvoices,
      totalBookings,
      confirmedCount,
      pendingCount,
      avgTicket,
      topStaff,
      topServices,
      bestStaff: topStaff[0] || null,
    };
  }, [invoices, reservations, range]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: POS_EASE }}
      className="space-y-4"
    >
      {/* 1. Header with Range Switcher Only (No redundant buttons) */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-zinc-950 dark:text-white">
            ملخص الأداء
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            {managedBranchLabel ? `فرع: ${managedBranchLabel}` : 'نظرة عامة على المبيعات والحجوزات'}
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200/80 dark:border-white/[0.08]">
          <button
            type="button"
            onClick={() => setRange('week')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              range === 'week'
                ? 'bg-white dark:bg-[#12151D] text-zinc-950 dark:text-white shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            آخر 7 أيام
          </button>
          <button
            type="button"
            onClick={() => setRange('month')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              range === 'month'
                ? 'bg-white dark:bg-[#12151D] text-zinc-950 dark:text-white shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            آخر 30 يوم
          </button>
        </div>
      </div>

      {/* 2. Three Clean, Big, Uncluttered Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {/* Card 1: الدخل والمبيعات */}
        <div className="rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200/90 dark:border-white/[0.08] p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">إجمالي المبيعات</p>
            <p className="font-numeric text-3xl font-black text-zinc-950 dark:text-white tracking-tight">
              <AnimatedNumber value={stats.totalSales} />{' '}
              <span className="text-sm font-bold text-[#FF5A1F]">ج.م</span>
            </p>
            <p className="text-xs text-zinc-400 font-numeric">
              {stats.totalInvoices} فاتورة مسجلة
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#FF5A1F]/10 text-[#FF5A1F] flex items-center justify-center shrink-0">
            <Wallet className="w-6 h-6" />
          </div>
        </div>

        {/* Card 2: الحجوزات */}
        <div className="rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200/90 dark:border-white/[0.08] p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">حجوزات العملاء</p>
            <p className="font-numeric text-3xl font-black text-zinc-950 dark:text-white tracking-tight">
              <AnimatedNumber value={stats.totalBookings} />{' '}
              <span className="text-sm font-bold text-emerald-500">حجز</span>
            </p>
            <p className="text-xs text-zinc-400 font-numeric">
              {stats.confirmedCount} مؤكد · {stats.pendingCount} بالانتظار
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
            <CalendarDays className="w-6 h-6" />
          </div>
        </div>

        {/* Card 3: الحلاق الأكثر دخلاً */}
        <div className="rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200/90 dark:border-white/[0.08] p-5 flex items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">الحلاق الأكثر مبيعاً</p>
            <p className="text-xl sm:text-2xl font-black text-zinc-950 dark:text-white truncate">
              {stats.bestStaff ? stats.bestStaff.name : 'فريق العمل'}
            </p>
            <p className="text-xs text-zinc-400 font-numeric">
              {stats.bestStaff ? `${fmtMoney(stats.bestStaff.sales)} ج.م` : 'في انتظار البيانات'}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
            <Crown className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* 3. Single Smooth, Clean Trend Chart */}
      <div className="rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200/90 dark:border-white/[0.08] p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-zinc-950 dark:text-white">
              حركة المبيعات
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              متابعة يومية بسيطة لحجم المبيعات
            </p>
          </div>
          <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 font-numeric">
            متوسط الفاتورة: {fmtMoney(stats.avgTicket)} ج.م
          </span>
        </div>

        <div className="w-full h-56 sm:h-64" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={stats.points} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="cleanOrangeGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#FF5A1F" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#FF5A1F" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(161, 161, 170, 0.12)" />
              <XAxis
                dataKey="day"
                tick={{ fontSize: 11, fill: '#71717A', fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 10.5, fill: '#71717A' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v))}
              />
              <Tooltip content={<SimpleTooltip />} />
              <Area
                type="monotone"
                dataKey="sales"
                stroke="#FF5A1F"
                strokeWidth={2.5}
                fill="url(#cleanOrangeGrad)"
                activeDot={{ r: 5, fill: '#FF5A1F', stroke: '#fff', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 4. Two Simple Lists Only: Top Barbers & Top Services */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {/* Top 3 Barbers */}
        <div className="rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200/90 dark:border-white/[0.08] p-5 space-y-3">
          <div className="flex items-center gap-2 border-b border-zinc-100 dark:border-white/[0.06] pb-2.5">
            <Crown className="w-4 h-4 text-amber-500" />
            <h4 className="text-sm font-extrabold text-zinc-950 dark:text-white">أفضل الحلاقين</h4>
          </div>

          {stats.topStaff.length === 0 ? (
            <p className="text-xs text-zinc-400 py-4 text-center">لا توجد مبيعات مسجلة بعد</p>
          ) : (
            <div className="space-y-2.5">
              {stats.topStaff.map((st, i) => (
                <div key={st.name} className="flex items-center justify-between text-xs">
                  <span className="font-bold text-zinc-800 dark:text-zinc-200 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-zinc-100 dark:bg-white/10 text-zinc-500 dark:text-zinc-300 text-[10.5px] font-bold flex items-center justify-center">
                      {i + 1}
                    </span>
                    {st.name}
                  </span>
                  <span className="font-numeric font-black text-zinc-950 dark:text-white">
                    {fmtMoney(st.sales)} ج.م
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top 3 Services */}
        <div className="rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200/90 dark:border-white/[0.08] p-5 space-y-3">
          <div className="flex items-center gap-2 border-b border-zinc-100 dark:border-white/[0.06] pb-2.5">
            <Scissors className="w-4 h-4 text-emerald-500" />
            <h4 className="text-sm font-extrabold text-zinc-950 dark:text-white">أكثر الخدمات طلباً</h4>
          </div>

          {stats.topServices.length === 0 ? (
            <p className="text-xs text-zinc-400 py-4 text-center">لا توجد خدمات مسجلة بعد</p>
          ) : (
            <div className="space-y-2.5">
              {stats.topServices.map((srv) => (
                <div key={srv.name} className="flex items-center justify-between text-xs">
                  <span className="font-bold text-zinc-800 dark:text-zinc-200 truncate max-w-[180px]">
                    {srv.name}
                  </span>
                  <span className="font-numeric font-bold text-emerald-600 dark:text-emerald-400">
                    {srv.count} مرة
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};
