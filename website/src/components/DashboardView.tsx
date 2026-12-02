import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Banknote,
  CreditCard,
  Wallet,
  UserRound,
  Receipt,
  ChevronLeft,
  AlertTriangle,
  CalendarPlus,
  Search,
  Copy,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  Megaphone,
  Bell,
  CalendarCheck2,
  Plus,
  Package,
  Sparkles,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { InventoryItem, Invoice, NavTab, PromoItem, Reservation, User } from '../types';
import { AnimatedNumber, POS_EASE, PosSegmentedTabs } from './PosMotionPrimitives';
import promoHeroLounge from '../assets/images/flare_hero_lounge_1795305960741.jpg';
import promoHeroEditorial from '../assets/images/barbershop_hero_editorial_1795270669875.jpg';
import promoPosCraft from '../assets/images/flare_pos_craft_1795305961175.jpg';

const DEFAULT_PROMO_BANNER_IMAGES = [
  promoHeroLounge,
  promoHeroEditorial,
  promoPosCraft,
];

const AdminAnalyticsPanel = lazy(() =>
  import('./AdminAnalyticsPanel').then((mod) => ({ default: mod.AdminAnalyticsPanel })),
);
import {
  AR_MONTHS_SHORT,
  AR_WEEKDAYS_SHORT,
  fmtInvoiceDay,
  fmtMoney,
  formatAppointmentDate,
  formatAppointmentTime,
  getPaymentKind,
  invoiceAmount,
  localDateKey,
  parseInvoiceDate,
} from '../lib/formatters';
import { getCustomerCode, isAuthorizedStaffRole, isSafeExternalImageUrl } from '../lib/security';

type DashPeriod = 'today' | 'yesterday' | 'week' | 'month' | 'all';

interface ChartBucket {
  key: string;
  label: string;
  fullLabel: string;
  total: number;
  count: number;
  isHighlight: boolean;
}

const promoSlideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 100 : -100,
    opacity: 0,
    scale: 0.98,
  }),
  center: {
    x: 0,
    opacity: 1,
    scale: 1,
    transition: {
      duration: 0.42,
      ease: [0.16, 1, 0.3, 1],
    },
  },
  exit: (direction: number) => ({
    x: direction > 0 ? -100 : 100,
    opacity: 0,
    scale: 0.98,
    transition: {
      duration: 0.32,
      ease: [0.16, 1, 0.3, 1],
    },
  }),
};

interface DashboardViewProps {
  user: User;
  invoices: Invoice[];
  debtTotal: number;
  lowStockItems: InventoryItem[];
  customerReservations: Reservation[];
  pendingReservations?: Reservation[];
  allReservations?: Reservation[];
  promotions?: PromoItem[];
  unreadNotifCount?: number;
  managedBranchLabel?: string;
  lastSyncTime: string;
  isSyncing: boolean;
  onSync: () => void;
  onNavigate: (tab: NavTab, bookingSubTab?: 'new' | 'inquire') => void;
  onSelectInvoice: (inv: Invoice) => void;
  onCopyCode: (code: string) => void;
  onDecideReservation?: (
    reservation: Reservation,
    decision: 'confirmed' | 'rejected',
    reason?: string,
  ) => Promise<Reservation | null>;
}

const PERIOD_OPTIONS: Array<{
  key: DashPeriod;
  label: string;
  title: string;
  chartTitle: string;
  chartSubtitle: string;
}> = [
  {
    key: 'today',
    label: 'النهاردة',
    title: 'مبيعات النهاردة',
    chartTitle: 'شغل النهاردة بالساعات',
    chartSubtitle: 'توزيع المبيعات على مدار فترات اليوم',
  },
  {
    key: 'yesterday',
    label: 'إمبارح',
    title: 'مبيعات إمبارح',
    chartTitle: 'شغل إمبارح بالساعات',
    chartSubtitle: 'توزيع المبيعات على مدار فترات إمبارح',
  },
  {
    key: 'week',
    label: 'آخر 7 أيام',
    title: 'مبيعات آخر 7 أيام',
    chartTitle: 'شغل آخر 7 أيام',
    chartSubtitle: 'مقارنة مبيعات كل يوم في الأسبوع ده',
  },
  {
    key: 'month',
    label: 'الشهر ده',
    title: 'مبيعات الشهر ده',
    chartTitle: 'شغل الشهر ده بالأسابيع',
    chartSubtitle: 'توزيع المبيعات على أسابيع الشهر الحالي',
  },
  {
    key: 'all',
    label: 'الكل',
    title: 'إجمالي المبيعات كلها',
    chartTitle: 'شغل كل الفترات بالشهور',
    chartSubtitle: 'تطور المبيعات الشهرية لإجمالي السجل',
  },
];

const HOUR_SLOTS: Array<{ key: string; startHour: number; endHour: number; label: string; fullLabel: string }> = [
  { key: 'h0', startHour: 0, endHour: 9, label: 'قبل 9ص', fullLabel: '12 ص – 9 ص' },
  { key: 'h1', startHour: 9, endHour: 12, label: '9ص–12م', fullLabel: '9 ص – 12 م' },
  { key: 'h2', startHour: 12, endHour: 15, label: '12م–3م', fullLabel: '12 م – 3 م' },
  { key: 'h3', startHour: 15, endHour: 18, label: '3م–6م', fullLabel: '3 م – 6 م' },
  { key: 'h4', startHour: 18, endHour: 21, label: '6م–9م', fullLabel: '6 م – 9 م' },
  { key: 'h5', startHour: 21, endHour: 24, label: '9م–12ص', fullLabel: '9 م – 12 ص' },
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  invoices,
  debtTotal,
  lowStockItems,
  customerReservations,
  pendingReservations = [],
  allReservations = [],
  promotions = [],
  unreadNotifCount = 0,
  managedBranchLabel,
  lastSyncTime,
  isSyncing,
  onSync,
  onNavigate,
  onSelectInvoice,
  onCopyCode,
  onDecideReservation,
}) => {
  const [period, setPeriod] = useState<DashPeriod>('today');
  const [dashMode, setDashMode] = useState<'overview' | 'analytics'>('analytics');
  const [replyNotes, setReplyNotes] = useState<Record<string, string>>({});
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [promoSlideIndex, setPromoSlideIndex] = useState(0);
  const [promoSlideDirection, setPromoSlideDirection] = useState(1);

  const resolvedPromotions = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const activeOnes = promotions.filter(
      (p) => p.active && (!p.expiresAt || p.expiresAt >= todayStr),
    );
    if (activeOnes.length > 0) return activeOnes;
    return [
      { id: 'def_promo_1', title: 'عرض خاص 1', kind: 'offer' as const, active: true, body: '', createdAt: '' },
      { id: 'def_promo_2', title: 'عرض خاص 2', kind: 'offer' as const, active: true, body: '', createdAt: '' },
      { id: 'def_promo_3', title: 'عرض خاص 3', kind: 'offer' as const, active: true, body: '', createdAt: '' },
    ];
  }, [promotions]);

  const getPromoImageUrl = (p: PromoItem, idx: number) => {
    if (p.imageUrl) {
      if (p.imageUrl.startsWith('/') || p.imageUrl.startsWith('./')) return p.imageUrl;
      if (isSafeExternalImageUrl(p.imageUrl)) return p.imageUrl;
    }
    return DEFAULT_PROMO_BANNER_IMAGES[idx % DEFAULT_PROMO_BANNER_IMAGES.length];
  };

  // حركة تلقائية مستمرة كل ثانيتين دون أي توقف أو تجميد
  useEffect(() => {
    if (resolvedPromotions.length <= 1) return;
    const timer = setInterval(() => {
      setPromoSlideDirection(1);
      setPromoSlideIndex((prev) => (prev + 1) % resolvedPromotions.length);
    }, 2000);
    return () => clearInterval(timer);
  }, [resolvedPromotions.length]);

  const safePromoIndex = resolvedPromotions.length > 0 ? promoSlideIndex % resolvedPromotions.length : 0;
  const currentPromo = resolvedPromotions[safePromoIndex];

  const handleQuickDecision = async (
    item: Reservation,
    decision: 'confirmed' | 'rejected',
  ) => {
    if (!onDecideReservation) return;
    setDecidingId(item.id);
    try {
      await onDecideReservation(item, decision, (replyNotes[item.id] || '').trim());
    } finally {
      setDecidingId(null);
    }
  };

  const isManager = isAuthorizedStaffRole(user.role);

  const metrics = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfYesterday = new Date(startOfToday);
    startOfYesterday.setDate(startOfYesterday.getDate() - 1);
    const startOfTomorrow = new Date(startOfToday);
    startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

    let start: Date;
    let end: Date;
    let prevStart: Date | null = null;
    let prevEnd: Date | null = null;

    if (period === 'today') {
      start = startOfToday;
      end = startOfTomorrow;
      prevStart = startOfYesterday;
      prevEnd = startOfToday;
    } else if (period === 'yesterday') {
      start = startOfYesterday;
      end = startOfToday;
      prevStart = new Date(startOfYesterday);
      prevStart.setDate(prevStart.getDate() - 1);
      prevEnd = startOfYesterday;
    } else if (period === 'week') {
      start = new Date(startOfToday);
      start.setDate(start.getDate() - 6);
      end = startOfTomorrow;
      prevStart = new Date(start);
      prevStart.setDate(prevStart.getDate() - 7);
      prevEnd = start;
    } else if (period === 'month') {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      prevEnd = start;
    } else {
      start = new Date(2000, 0, 1);
      end = new Date(2100, 0, 1);
    }

    let sales = 0;
    let count = 0;
    let cash = 0;
    let bank = 0;
    let wallet = 0;
    let prevSales = 0;

    const staffRevenue = new Map<string, { amount: number; count: number }>();
    const periodInvoices: Array<{ inv: Invoice; d: Date; amt: number }> = [];

    invoices.forEach((inv) => {
      const d = parseInvoiceDate(inv);
      if (!d) return;
      const amt = invoiceAmount(inv);
      if (d >= start && d < end) {
        sales += amt;
        count += 1;
        periodInvoices.push({ inv, d, amt });
        const kind = getPaymentKind(inv.payment_method);
        if (kind === 'bank') bank += amt;
        else if (kind === 'wallet') wallet += amt;
        else cash += amt;

        const staffName = String(inv.staff_name || inv.barber_name || inv.created_by || '').trim();
        if (staffName) {
          const prev = staffRevenue.get(staffName) || { amount: 0, count: 0 };
          staffRevenue.set(staffName, { amount: prev.amount + amt, count: prev.count + 1 });
        }
      }
      if (prevStart && prevEnd && d >= prevStart && d < prevEnd) {
        prevSales += amt;
      }
    });

    const trendPct =
      prevStart && prevEnd
        ? prevSales > 0
          ? Math.round(((sales - prevSales) / prevSales) * 100)
          : sales > 0
            ? 100
            : 0
        : null;

    // Build interactive chart buckets dynamically based on selected period
    const buckets: ChartBucket[] = [];

    if (period === 'today' || period === 'yesterday') {
      const currentHour = now.getHours();
      const dayTitle = period === 'today' ? 'النهاردة' : 'إمبارح';
      HOUR_SLOTS.forEach((slot) => {
        buckets.push({
          key: slot.key,
          label: slot.label,
          fullLabel: `${dayTitle} · ${slot.fullLabel}`,
          total: 0,
          count: 0,
          isHighlight: period === 'today' && currentHour >= slot.startHour && currentHour < slot.endHour,
        });
      });

      periodInvoices.forEach(({ d, amt }) => {
        const h = d.getHours();
        const slotIdx = HOUR_SLOTS.findIndex((s) => h >= s.startHour && h < s.endHour);
        const target = buckets[slotIdx >= 0 ? slotIdx : buckets.length - 1];
        if (target) {
          target.total += amt;
          target.count += 1;
        }
      });

      if (period === 'yesterday') {
        let bestIdx = -1;
        let bestVal = 0;
        buckets.forEach((b, idx) => {
          if (b.total > bestVal) {
            bestVal = b.total;
            bestIdx = idx;
          }
        });
        if (bestIdx >= 0) buckets[bestIdx].isHighlight = true;
      }
    } else if (period === 'week') {
      for (let i = 6; i >= 0; i--) {
        const d = new Date(startOfToday);
        d.setDate(d.getDate() - i);
        const key = localDateKey(d);
        const isToday = key === localDateKey(startOfToday);
        buckets.push({
          key,
          label: isToday ? 'النهاردة' : AR_WEEKDAYS_SHORT[d.getDay()].replace(/^ال/, ''),
          fullLabel: `${AR_WEEKDAYS_SHORT[d.getDay()]} · ${d.getDate()} ${AR_MONTHS_SHORT[d.getMonth()]}`,
          total: 0,
          count: 0,
          isHighlight: isToday,
        });
      }

      periodInvoices.forEach(({ d, amt }) => {
        const key = localDateKey(d);
        const bucket = buckets.find((b) => b.key === key);
        if (bucket) {
          bucket.total += amt;
          bucket.count += 1;
        }
      });
    } else if (period === 'month') {
      const monthName = AR_MONTHS_SHORT[now.getMonth()];
      const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      const todayDay = now.getDate();

      const weekRanges: Array<{ key: string; label: string; from: number; to: number }> = [
        { key: 'w1', label: 'أسبوع 1', from: 1, to: 7 },
        { key: 'w2', label: 'أسبوع 2', from: 8, to: 14 },
        { key: 'w3', label: 'أسبوع 3', from: 15, to: 21 },
        { key: 'w4', label: 'أسبوع 4', from: 22, to: 28 },
      ];
      if (daysInMonth > 28) {
        weekRanges.push({ key: 'w5', label: 'آخر الشهر', from: 29, to: daysInMonth });
      }

      weekRanges.forEach((w) => {
        buckets.push({
          key: w.key,
          label: w.label,
          fullLabel: `${w.label} (${w.from} – ${w.to} ${monthName})`,
          total: 0,
          count: 0,
          isHighlight: todayDay >= w.from && todayDay <= w.to,
        });
      });

      periodInvoices.forEach(({ d, amt }) => {
        const dayNum = d.getDate();
        const idx = Math.min(buckets.length - 1, Math.floor((dayNum - 1) / 7));
        if (buckets[idx]) {
          buckets[idx].total += amt;
          buckets[idx].count += 1;
        }
      });
    } else {
      // 'all' — last 6 months ending at current month (+ optional earlier bucket if older records exist)
      const monthBuckets: ChartBucket[] = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const mName = AR_MONTHS_SHORT[d.getMonth()];
        monthBuckets.push({
          key,
          label: mName,
          fullLabel: `${mName} ${d.getFullYear()}`,
          total: 0,
          count: 0,
          isHighlight: i === 0,
        });
      }

      const earliestMonthStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
      let earlierTotal = 0;
      let earlierCount = 0;

      periodInvoices.forEach(({ d, amt }) => {
        if (d < earliestMonthStart) {
          earlierTotal += amt;
          earlierCount += 1;
          return;
        }
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const bucket = monthBuckets.find((b) => b.key === key);
        if (bucket) {
          bucket.total += amt;
          bucket.count += 1;
        }
      });

      if (earlierCount > 0) {
        buckets.push({
          key: 'earlier',
          label: 'أقدم',
          fullLabel: 'فترات أقدم من 6 شهور',
          total: earlierTotal,
          count: earlierCount,
          isHighlight: false,
        });
      }
      buckets.push(...monthBuckets);
    }

    const recentInvoices = [...invoices]
      .map((inv) => ({ inv, d: parseInvoiceDate(inv) }))
      .sort((a, b) => (b.d?.getTime() || 0) - (a.d?.getTime() || 0))
      .slice(0, 5);

    const topStaff = Array.from(staffRevenue.entries())
      .sort((a, b) => b[1].amount - a[1].amount)
      .slice(0, 4);

    return {
      sales,
      count,
      avgTicket: count ? Math.round(sales / count) : 0,
      cash,
      bank,
      wallet,
      trendPct,
      prevSales,
      buckets,
      recentInvoices,
      topStaff,
    };
  }, [invoices, period]);

  // Customer Portal Home View
  if (!isManager) {
    const customerCode = getCustomerCode(user);
    const todayIso = localDateKey(new Date());
    const confirmedCount = customerReservations.filter((r) => r.status === 'confirmed').length;
    const totalInvoicesSpend = invoices.reduce((sum, inv) => sum + invoiceAmount(inv), 0);
    const sortedCustomerReservations = [...customerReservations].sort((a, b) => {
      const aPending = a.status === 'pending' ? 1 : 0;
      const bPending = b.status === 'pending' ? 1 : 0;
      if (aPending !== bPending) return bPending - aPending;
      return `${b.date || ''} ${b.time || ''}`.localeCompare(`${a.date || ''} ${a.time || ''}`);
    });
    const nextConfirmedBooking =
      [...customerReservations]
        .filter((r) => r.status === 'confirmed' && String(r.date || '') >= todayIso)
        .sort((a, b) =>
          `${a.date || ''} ${a.time || ''}`.localeCompare(`${b.date || ''} ${b.time || ''}`),
        )[0] || null;

    const firstName = (user.name || '').trim().split(/\s+/)[0] || user.name;

    return (
      <div className="space-y-6">
        {/* Refined Top Welcome Banner (Slightly Larger on PC) */}
        <div className="relative overflow-hidden rounded-2xl lg:rounded-3xl border border-zinc-200/90 dark:border-white/[0.08] bg-gradient-to-l from-white via-white to-emerald-500/[0.06] dark:from-[#0C0F16] dark:via-[#0B0D12] dark:to-emerald-500/[0.08] p-5 sm:p-6 lg:px-8 lg:py-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -left-20 w-64 h-64 rounded-full bg-emerald-500/[0.07] dark:bg-emerald-500/[0.1] blur-3xl"
          />
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <p className="text-xs lg:text-sm font-medium text-zinc-500 dark:text-zinc-400">
                حسابك الشخصي على منصة Flare One
              </p>
              <h1 className="font-display text-2xl sm:text-3xl lg:text-[2rem] font-extrabold tracking-tight text-zinc-950 dark:text-white leading-tight">
                أهلاً بيك يا {firstName}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('booking', 'new')}
                className="min-h-[44px] lg:min-h-[48px] px-5 lg:px-6 rounded-xl bg-gradient-to-tr from-emerald-600 via-emerald-500 to-teal-400 hover:from-emerald-500 hover:to-teal-300 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-all shadow-[0_8px_20px_-6px_rgba(16,185,129,0.55)] cursor-pointer whitespace-nowrap shrink-0 hover:scale-[1.02] active:scale-[0.98]"
              >
                <CalendarPlus className="w-4 h-4 stroke-[2.3]" />
                <span>صفحة الحجز</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('invoices')}
                className="min-h-[44px] lg:min-h-[48px] px-4 rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-white/90 dark:bg-[#10131B]/90 hover:border-emerald-500/50 text-zinc-900 dark:text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Receipt className="w-4 h-4 text-emerald-500" />
                <span>فواتيري</span>
                <span className="px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-white/[0.08] text-xs font-numeric">
                  {invoices.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="min-h-[44px] lg:min-h-[48px] px-4 rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-white/90 dark:bg-[#10131B]/90 hover:border-emerald-500/50 text-zinc-900 dark:text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Bell className="w-4 h-4 text-emerald-500" />
                <span>الإشعارات</span>
                {unreadNotifCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-rose-500 text-white text-xs font-numeric">
                    {unreadNotifCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Active Offers Auto-sliding Carousel (Directly below welcome card) */}
        {resolvedPromotions.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500">
                  <Sparkles className="w-4 h-4" />
                </div>
                <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                  العروض والباقات الحصرية
                </h2>
              </div>
              {resolvedPromotions.length > 1 && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-emerald-500 hidden sm:flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>تبديل تلقائي كل 2ث</span>
                  </span>
                  <span dir="ltr" className="text-xs font-numeric font-bold px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-white/[0.08] text-zinc-600 dark:text-zinc-300">
                    {safePromoIndex + 1} / {resolvedPromotions.length}
                  </span>
                </div>
              )}
            </div>

            {/* Photo-only visual banner sliding from left to right every 2s */}
            <div
              className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-zinc-200/80 dark:border-white/[0.08] bg-zinc-950 aspect-[16/7] sm:aspect-[21/9] max-h-60 w-full shadow-lg"
            >
              <AnimatePresence initial={false} mode="popLayout">
                <motion.div
                  key={safePromoIndex}
                  initial={{ x: '-100%', opacity: 0.85 }}
                  animate={{ x: '0%', opacity: 1 }}
                  exit={{ x: '100%', opacity: 0.85 }}
                  transition={{
                    x: { type: 'tween', ease: [0.25, 1, 0.5, 1], duration: 0.5 },
                    opacity: { duration: 0.25 },
                  }}
                  className="absolute inset-0 w-full h-full cursor-pointer group select-none"
                  onClick={() => onNavigate('booking', 'new')}
                >
                  <img
                    src={getPromoImageUrl(resolvedPromotions[safePromoIndex], safePromoIndex)}
                    alt={`عرض ${safePromoIndex + 1}`}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                    loading="lazy"
                    draggable={false}
                  />
                  {/* Subtle luxury vignette overlay to ensure high-end depth */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-black/10 pointer-events-none" />
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Pagination Dots Below Offers */}
            {resolvedPromotions.length > 1 && (
              <div className="flex items-center justify-center gap-2 pt-1 pb-1">
                {resolvedPromotions.map((p, idx) => {
                  const isActive = idx === safePromoIndex;
                  return (
                    <button
                      key={p.id || idx}
                      type="button"
                      onClick={() => {
                        setPromoSlideDirection(1);
                        setPromoSlideIndex(idx);
                      }}
                      aria-label={`الانتقال للعرض ${idx + 1}`}
                      className={`transition-all duration-300 rounded-full cursor-pointer ${
                        isActive
                          ? 'w-7 h-2.5 bg-gradient-to-l from-emerald-500 to-teal-400 shadow-[0_0_12px_rgba(16,185,129,0.55)]'
                          : 'w-2.5 h-2.5 bg-zinc-300 dark:bg-zinc-700 hover:bg-zinc-400 dark:hover:bg-zinc-600'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Next Confirmed Appointment Highlight */}
        {nextConfirmedBooking && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/20 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <CalendarCheck2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  معادك القادم المؤكد
                </p>
                <p className="text-sm sm:text-base font-bold text-zinc-950 dark:text-white mt-0.5 truncate">
                  {nextConfirmedBooking.branch_name || 'الفرع الرئيسي'} ·{' '}
                  {nextConfirmedBooking.staff_name || 'فريق الصالون'}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                  <div className="flex flex-col leading-tight">
                    <span
                      dir="ltr"
                      className="text-xs font-extrabold font-numeric text-emerald-700 dark:text-emerald-300"
                    >
                      {formatAppointmentTime(nextConfirmedBooking.time)}
                    </span>
                    <span
                      dir="ltr"
                      className="text-[11px] font-semibold font-numeric text-zinc-600 dark:text-zinc-300"
                    >
                      {formatAppointmentDate(nextConfirmedBooking.date)}
                    </span>
                  </div>
                  {nextConfirmedBooking.booking_code && (
                    <span
                      dir="ltr"
                      className="text-xs font-numeric text-zinc-500 dark:text-zinc-400"
                    >
                      {nextConfirmedBooking.booking_code}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('booking', 'inquire')}
              className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <span>تفاصيل التذكرة</span>
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Customer Personal Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-4">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">إجمالي حجوزاتك</p>
            <p className="font-numeric text-xl font-extrabold text-zinc-950 dark:text-white mt-1.5">
              {customerReservations.length}
            </p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-4">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">مواعيد مؤكدة</p>
            <p className="font-numeric text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1.5">
              {confirmedCount}
            </p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-4">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">عدد فواتيرك</p>
            <p className="font-numeric text-xl font-extrabold text-zinc-950 dark:text-white mt-1.5">
              {invoices.length}
            </p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-4">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">إجمالي فواتيرك</p>
            <p className="font-numeric text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1.5">
              {fmtMoney(totalInvoicesSpend)}{' '}
              <span className="text-xs font-medium text-zinc-500">ج.م</span>
            </p>
          </div>
        </div>



        {/* Customer Info + Latest Bookings */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Account Info & Quick Links */}
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-zinc-950 dark:text-white">بيانات حسابك</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                تقدر توري كودك أو رقم موبايلك للكاشير في أي فرع علشان فواتيرك تتسجّل وتظهرلك هنا.
              </p>
            </div>

            <div className="divide-y divide-zinc-100 dark:divide-white/[0.06] text-sm">
              <div className="py-3 flex items-center justify-between gap-3">
                <span className="text-zinc-500 dark:text-zinc-400">كود العميل</span>
                <div className="flex items-center gap-2">
                  <span className="font-numeric font-bold text-emerald-600 dark:text-emerald-400">
                    {customerCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => onCopyCode(customerCode)}
                    className="p-1.5 rounded-lg border border-zinc-200 dark:border-white/[0.1] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06] cursor-pointer"
                    aria-label="نسخ كود العميل"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="py-3 flex items-center justify-between gap-3">
                <span className="text-zinc-500 dark:text-zinc-400">الاسم</span>
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">{user.name}</span>
              </div>
              <div className="py-3 flex items-center justify-between gap-3">
                <span className="text-zinc-500 dark:text-zinc-400">رقم الموبايل</span>
                <span dir="ltr" className="font-numeric font-semibold text-zinc-900 dark:text-zinc-100">
                  {user.phone || 'مش متسجل'}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-3">
                <span className="text-zinc-500 dark:text-zinc-400">نوع الحساب</span>
                <span className="font-medium text-emerald-600 dark:text-emerald-400">عميل مسجّل</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('invoices')}
                className="min-h-[44px] rounded-xl bg-zinc-950 dark:bg-white hover:bg-emerald-600 dark:hover:bg-emerald-500 text-white dark:text-zinc-950 dark:hover:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Receipt className="w-4 h-4" />
                <span>فواتيري ({invoices.length})</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('booking', 'inquire')}
                className="min-h-[44px] rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-zinc-50 dark:bg-[#10131A] hover:bg-zinc-100 dark:hover:bg-white/[0.06] text-zinc-800 dark:text-zinc-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>متابعة حجوزاتي</span>
              </button>
            </div>
          </div>

          {/* Upcoming Bookings & Decisions Preview */}
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-6 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-zinc-950 dark:text-white">أحدث حجوزاتك</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  أول ما الكاشير أو الإدارة يقبلوا أو يردوا على حجزك بيوصلك إشعار فوراً
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('booking', 'inquire')}
                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>شوف الكل</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {customerReservations.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10 space-y-3">
                <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                  لسه محجزتش أي معاد
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs">
                  اختار الفرع والحلاق والمعاد المناسب ليك واحجز في أقل من دقيقة.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('booking', 'new')}
                  className="min-h-[40px] px-4 rounded-xl bg-gradient-to-tr from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-teal-400 text-white text-xs font-semibold cursor-pointer shadow-sm transition-all"
                >
                  احجز أول معاد
                </button>
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                {sortedCustomerReservations.slice(0, 5).map((r) => {
                  const isRejected = r.status === 'rejected' || r.status === 'cancelled';
                  const statusLabel =
                    r.status === 'confirmed'
                      ? 'مقبول ومؤكد'
                      : isRejected
                        ? 'مرفوض'
                        : 'بانتظار رد الكاشير';
                  const statusColor =
                    r.status === 'confirmed'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : isRejected
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-amber-600 dark:text-amber-400';

                  return (
                    <div key={r.id} className="py-3.5 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {r.branch_name || 'الفرع الرئيسي'} · {r.staff_name || 'فريق الصالون'}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          حالة الطلب: <span className={`font-bold ${statusColor}`}>{statusLabel}</span>
                        </p>
                        {r.decision_reason && (
                          <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1">
                            رد الإدارة: {r.decision_reason}
                          </p>
                        )}
                      </div>
                      <div className="text-left shrink-0">
                        <p dir="ltr" className="font-numeric text-xs font-bold text-zinc-900 dark:text-zinc-100">
                          {formatAppointmentTime(r.time)}
                        </p>
                        <p dir="ltr" className="font-numeric text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {formatAppointmentDate(r.date)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Manager & Cashier Calm Executive Hub
  const currentPeriodMeta = PERIOD_OPTIONS.find((p) => p.key === period) || PERIOD_OPTIONS[0];
  const splitTotal = metrics.cash + metrics.bank + metrics.wallet;
  const pct = (val: number) => (splitTotal > 0 ? Math.round((val / splitTotal) * 100) : 0);
  const maxBucket = Math.max(...metrics.buckets.map((b) => b.total), 1);

  // Sparkline points derived dynamically from the active period's buckets
  const sparkDivisor = Math.max(1, metrics.buckets.length - 1);
  const sparkPoints = metrics.buckets
    .map((b, i) => {
      const x = (2 + (i / sparkDivisor) * 136).toFixed(1);
      const y = (40 - (b.total / maxBucket) * 32).toFixed(1);
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <div className="space-y-5">
      {/* Executive POS Header & Workspace Switcher (Overview vs Analytics) */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {managedBranchLabel && (
              <>
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                  {managedBranchLabel}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>آخر مزامنة {lastSyncTime}</span>
            <span aria-hidden="true">·</span>
            <span className="font-numeric">{metrics.count} فاتورة</span>
          </div>
          <h1 className="font-display text-2xl sm:text-[1.75rem] font-extrabold tracking-tight text-zinc-950 dark:text-white">
            التقارير وملخص الأداء
          </h1>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <PosSegmentedTabs
            id="pos-dash-mode"
            value={dashMode}
            onChange={setDashMode}
            options={[
              { key: 'analytics', label: 'الرسوم والإحصائيات' },
              { key: 'overview', label: '📑 ملخص اليوم والدرج' },
            ]}
          />

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onSync}
            className="min-w-[42px] min-h-[42px] rounded-xl border border-zinc-200/90 dark:border-white/[0.08] bg-white dark:bg-[#0B0D12] text-zinc-600 dark:text-zinc-300 hover:border-[#FF5A1F]/50 hover:text-[#FF5A1F] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            aria-label="تحديث البيانات"
            title="تحديث البيانات مع الكاشير والسحابة"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin text-[#FF5A1F]' : ''}`} />
          </motion.button>
        </div>
      </div>

      {/* Manager Quick Navigation Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={() => onNavigate('booking', 'inquire')}
          className="rounded-2xl bg-white dark:bg-[#0B0D12] border border-zinc-200/90 dark:border-white/[0.08] hover:border-[#FF5A1F]/45 p-4 text-right flex items-center justify-between gap-3 transition-colors cursor-pointer"
        >
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">طلبات الحجز</p>
            <p className="font-numeric text-base font-extrabold text-zinc-950 dark:text-white truncate">
              {pendingReservations.length > 0
                ? `${pendingReservations.length} بانتظار القرار`
                : 'لا توجد طلبات معلقة'}
            </p>
          </div>
          <CalendarCheck2 className="w-5 h-5 text-[#FF5A1F] shrink-0" />
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={() => onNavigate('invoices')}
          className="rounded-2xl bg-white dark:bg-[#0B0D12] border border-zinc-200/90 dark:border-white/[0.08] hover:border-[#FF5A1F]/45 p-4 text-right flex items-center justify-between gap-3 transition-colors cursor-pointer"
        >
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">سجل الفواتير</p>
            <p className="font-numeric text-base font-extrabold text-zinc-950 dark:text-white truncate">
              {invoices.length} فاتورة
            </p>
          </div>
          <Receipt className="w-5 h-5 text-sky-500 shrink-0" />
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={() => onNavigate('stock')}
          className="rounded-2xl bg-white dark:bg-[#0B0D12] border border-zinc-200/90 dark:border-white/[0.08] hover:border-[#FF5A1F]/45 p-4 text-right flex items-center justify-between gap-3 transition-colors cursor-pointer"
        >
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">المخزن والنواقص</p>
            <p className="font-numeric text-base font-extrabold text-zinc-950 dark:text-white truncate">
              {lowStockItems.length > 0 ? `${lowStockItems.length} نواقص عاجلة` : 'المخزن سليم'}
            </p>
          </div>
          <Package
            className={`w-5 h-5 shrink-0 ${
              lowStockItems.length > 0 ? 'text-amber-500' : 'text-emerald-500'
            }`}
          />
        </motion.button>
      </div>

      {dashMode === 'analytics' ? (
        <Suspense
          fallback={
            <div className="rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-6 h-72 flex items-center justify-center text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              جاري تجهيز لوحة التحليلات البيانية...
            </div>
          }
        >
          <AdminAnalyticsPanel
            invoices={invoices}
            reservations={allReservations}
            managedBranchLabel={managedBranchLabel}
          />
        </Suspense>
      ) : (
        <div className="space-y-5">
          {/* Compact Period Selector for Ledger */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <PosSegmentedTabs
              id="pos-dash-period"
              options={PERIOD_OPTIONS.map((opt) => ({ key: opt.key, label: opt.label }))}
              value={period}
              onChange={(next) => setPeriod(next)}
            />
          </div>

      {/* Incoming Pending Bookings Queue (Cashier Accept / Reject with popLayout Choreography) */}
      <AnimatePresence initial={false}>
        {pendingReservations.length > 0 && (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: POS_EASE }}
            className="rounded-2xl border border-[#FF5A1F]/30 bg-white dark:bg-[#0B0D12] overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-zinc-200/80 dark:border-white/[0.07] bg-gradient-to-l from-[#FF5A1F]/[0.06] via-transparent to-transparent flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#FF5A1F]/12 text-[#EA4E15] dark:text-[#FF5A1F] flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-sm sm:text-base font-bold text-zinc-950 dark:text-white flex items-center gap-2">
                    <span>طلبات حجز بانتظار قرار الكاشير</span>
                    <span className="font-numeric text-xs font-extrabold text-[#EA4E15] dark:text-[#FF5A1F]">
                      ({pendingReservations.length})
                    </span>
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    القرار بيتسجل في قاعدة البيانات ويوصل للعميل فوراً
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('booking', 'inquire')}
                className="text-xs font-bold text-[#EA4E15] dark:text-[#FF5A1F] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>سجل الحجوزات</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-zinc-200/70 dark:divide-white/[0.07]">
              <AnimatePresence mode="popLayout" initial={false}>
                {pendingReservations.slice(0, 4).map((item) => {
                  const busy = decidingId === item.id;
                  return (
                    <motion.div
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.97 }}
                      transition={{ duration: 0.18, ease: POS_EASE }}
                      className="p-5 space-y-3.5 bg-white dark:bg-[#0B0D12]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-zinc-950 dark:text-white truncate">
                            {item.customer_name}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 font-numeric mt-0.5 truncate">
                            {item.phone} · {item.branch_name || 'الفرع الرئيسي'}
                          </p>
                        </div>
                        <div className="text-left shrink-0 leading-tight">
                          <p
                            dir="ltr"
                            className="font-numeric text-xs font-extrabold text-[#EA4E15] dark:text-[#FF5A1F]"
                          >
                            {formatAppointmentTime(item.time)}
                          </p>
                          <p
                            dir="ltr"
                            className="font-numeric text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mt-0.5"
                          >
                            {formatAppointmentDate(item.date)}
                          </p>
                        </div>
                      </div>

                      <p className="text-xs text-zinc-600 dark:text-zinc-300">
                        الحلاق:{' '}
                        <strong className="text-zinc-900 dark:text-zinc-100">
                          {item.staff_name || item.staffName || 'فريق الصالون'}
                        </strong>
                        {item.notes ? ` · ${item.notes}` : ''}
                      </p>

                      <input
                        type="text"
                        value={replyNotes[item.id] || ''}
                        onChange={(e) =>
                          setReplyNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="ملاحظة اختيارية للعميل أو سبب الرفض..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#07090D] border border-zinc-200/90 dark:border-white/[0.08] text-xs text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:border-[#FF5A1F] transition-colors"
                      />

                      <div className="grid grid-cols-2 gap-2.5">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          disabled={busy}
                          onClick={() => void handleQuickDecision(item, 'confirmed')}
                          className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold min-h-[40px] transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{busy ? 'جاري...' : 'قبول الحجز'}</span>
                        </motion.button>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          disabled={busy}
                          onClick={() => void handleQuickDecision(item, 'rejected')}
                          className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-rose-500/30 bg-rose-500/[0.08] hover:bg-rose-600 hover:text-white hover:border-rose-600 disabled:opacity-50 text-rose-700 dark:text-rose-400 dark:hover:text-white text-xs font-bold min-h-[40px] transition-colors cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{busy ? 'جاري...' : 'رفض الحجز'}</span>
                        </motion.button>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Low Stock Urgent Alert Strip */}
      {lowStockItems.length > 0 && (
        <motion.button
          type="button"
          whileTap={{ scale: 0.995 }}
          onClick={() => onNavigate('stock')}
          className="w-full rounded-2xl border border-amber-500/30 bg-amber-50/80 dark:bg-amber-950/20 px-5 py-3.5 flex items-center justify-between gap-4 text-right hover:border-amber-500/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-sm font-bold text-amber-950 dark:text-amber-200">
                <span className="font-numeric">{lowStockItems.length}</span> أصناف وصلت للحد الأدنى في المخزن
              </span>
              <span className="text-xs text-amber-800/80 dark:text-amber-300/75 truncate">
                · اضغط لمراجعة النواقص وتعديل الكميات
              </span>
            </div>
          </div>
          <ChevronLeft className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
        </motion.button>
      )}

      {/* Unified Architectural Financial Ledger (Revenue Hero + 2x2 Cash Drawer Matrix) */}
      <section className="rounded-2xl bg-white dark:bg-[#0B0D12] border border-zinc-200/90 dark:border-white/[0.08] overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-zinc-200/80 dark:divide-white/[0.07]">
          {/* Primary Revenue Statement */}
          <div className="lg:col-span-5 p-6 lg:p-7 flex flex-col justify-between bg-gradient-to-b from-zinc-50/50 to-white dark:from-[#0F121A]/80 dark:to-[#0B0D12]">
            <div className="flex items-center justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400">
              <span className="font-semibold text-zinc-700 dark:text-zinc-300 truncate">
                {currentPeriodMeta.title}
              </span>
              <span className="font-numeric font-semibold text-zinc-500 dark:text-zinc-400 shrink-0">
                متوسط التذكرة{' '}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {fmtMoney(metrics.avgTicket)}
                </strong>
              </span>
            </div>

            <div className="my-5 space-y-4">
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <AnimatedNumber
                  value={metrics.sales}
                  className="font-numeric text-4xl sm:text-[2.75rem] font-extrabold tracking-tight text-zinc-950 dark:text-white leading-none"
                />
                <span className="text-sm font-bold text-zinc-400 dark:text-zinc-500">ج.م</span>
              </div>

              {/* Clean full-width sparkline */}
              <div className="w-full h-12 overflow-hidden">
                <svg
                  className="w-full h-full block"
                  viewBox="0 0 140 46"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="revSparkGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FF5A1F" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#FF5A1F" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <polygon points={`2,46 ${sparkPoints} 138,46`} fill="url(#revSparkGrad)" />
                  <polyline
                    points={sparkPoints}
                    fill="none"
                    stroke="#FF5A1F"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-200/70 dark:border-white/[0.06] flex items-center justify-between gap-2 text-xs">
              {metrics.trendPct !== null ? (
                <span
                  className={`inline-flex items-center gap-1.5 font-semibold ${
                    metrics.trendPct < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {metrics.trendPct < 0 ? (
                    <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="font-numeric">
                    {metrics.prevSales === 0 && metrics.sales === 0
                      ? 'لا توجد مبيعات في الفترة المختارة'
                      : `${metrics.trendPct > 0 ? '+' : ''}${metrics.trendPct}% مقارنة بالفترة السابقة`}
                  </span>
                </span>
              ) : (
                <span className="text-zinc-500 dark:text-zinc-400">
                  إجمالي السجل المالي بالكامل
                </span>
              )}
              <span className="font-numeric font-bold text-zinc-700 dark:text-zinc-300 shrink-0">
                <AnimatedNumber value={metrics.count} /> فاتورة
              </span>
            </div>
          </div>

          {/* 2x2 Hairline-Divided Cash Drawer & Channels Matrix (Zero Cloned Card Boxes) */}
          <div className="lg:col-span-7 grid grid-cols-2 divide-y divide-zinc-200/80 dark:divide-white/[0.07]">
            {[
              {
                key: 'cash',
                label: 'الدرج النقدي (كاش)',
                sub: 'مبيعات نقدية مباشرة',
                value: metrics.cash,
                share: pct(metrics.cash),
                barClass: 'bg-emerald-500',
                icon: Banknote,
                iconClass: 'text-emerald-600 dark:text-emerald-400',
                showShare: true,
              },
              {
                key: 'bank',
                label: 'إنستا / فيزا',
                sub: 'تحويلات بنكية وبطاقات',
                value: metrics.bank,
                share: pct(metrics.bank),
                barClass: 'bg-sky-500',
                icon: CreditCard,
                iconClass: 'text-sky-600 dark:text-sky-400',
                showShare: true,
              },
              {
                key: 'wallet',
                label: 'المحافظ الإلكترونية',
                sub: 'فودافون كاش والمحافظ',
                value: metrics.wallet,
                share: pct(metrics.wallet),
                barClass: 'bg-amber-500',
                icon: Wallet,
                iconClass: 'text-amber-600 dark:text-amber-400',
                showShare: true,
              },
              {
                key: 'debt',
                label: 'الآجل والمديونيات',
                sub: 'مستحقات مفتوحة عند العملاء',
                value: debtTotal,
                share: metrics.sales > 0 ? Math.min(100, Math.round((debtTotal / metrics.sales) * 100)) : 0,
                barClass: 'bg-rose-500',
                icon: UserRound,
                iconClass: 'text-rose-600 dark:text-rose-400',
                showShare: false,
              },
            ].map((cell, idx) => {
              const Icon = cell.icon;
              return (
                <div
                  key={cell.key}
                  className={`p-5 lg:p-6 flex flex-col justify-between gap-4 hover:bg-zinc-50/70 dark:hover:bg-white/[0.02] transition-colors ${
                    idx % 2 === 1 ? 'border-r border-zinc-200/80 dark:border-white/[0.07]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 truncate">
                      {cell.label}
                    </span>
                    <Icon className={`w-4 h-4 shrink-0 ${cell.iconClass}`} />
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-numeric text-xl sm:text-2xl font-extrabold text-zinc-950 dark:text-white tracking-tight">
                        <AnimatedNumber value={cell.value} />{' '}
                        <span className="text-xs font-medium text-zinc-400 dark:text-zinc-500">ج.م</span>
                      </p>
                      {cell.showShare && (
                        <span className="font-numeric text-xs font-bold text-zinc-500 dark:text-zinc-400">
                          {cell.share}%
                        </span>
                      )}
                    </div>

                    <div className="h-[3px] w-full rounded-full bg-zinc-100 dark:bg-white/[0.06] overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: Math.max(0.03, cell.share / 100) }}
                        transition={{ duration: 0.45, ease: POS_EASE }}
                        style={{ transformOrigin: 'right' }}
                        className={`h-full w-full rounded-full ${cell.barClass}`}
                      />
                    </div>

                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      {cell.sub}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Clean 2-Column Bottom Summary: Recent Invoices + Top Barbers (No Duplicate Charts) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recent Invoices */}
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0B0D12] border border-zinc-200/90 dark:border-white/[0.08] p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-zinc-950 dark:text-white">أحدث الفواتير</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                اضغط على أي فاتورة لعرض التفاصيل أو الطباعة
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('invoices')}
              className="text-xs font-bold text-[#EA4E15] dark:text-[#FF5A1F] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>شوف الكل</span>
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          {metrics.recentInvoices.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                لا توجد فواتير مسجلة لهذا الفرع حالياً
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                تسجيل الفواتير يتم عبر برنامج الكاشير المكتبي، وتظهر تقاريرها وملخصاتها هنا فورياً.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
              {metrics.recentInvoices.map(({ inv, d }) => {
                const kind = getPaymentKind(inv.payment_method);
                const kindLabel = kind === 'bank' ? 'إنستا / فيزا' : kind === 'wallet' ? 'محافظ' : 'كاش';
                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => onSelectInvoice(inv)}
                    className="w-full py-3 flex items-center justify-between gap-4 hover:bg-zinc-50 dark:hover:bg-white/[0.03] px-2 -mx-2 rounded-xl transition-colors text-right cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-[#131720] border border-zinc-200/70 dark:border-white/[0.07] flex items-center justify-center text-zinc-500 dark:text-zinc-400 shrink-0">
                        <Receipt className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {inv.customer_name || 'عميل نقدي'}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                          <span dir="ltr" className="font-numeric">#{inv.invoice_number || String(inv.id || '').slice(-6)}</span> · {kindLabel} · {fmtInvoiceDay(d)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-numeric text-sm font-bold text-zinc-900 dark:text-white">
                        {fmtMoney(invoiceAmount(inv))} <span className="text-xs font-normal text-zinc-500">ج.م</span>
                      </span>
                      <ChevronLeft className="w-4 h-4 text-zinc-400" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Top Barbers Ranking */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0B0D12] border border-zinc-200/90 dark:border-white/[0.08] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-zinc-950 dark:text-white">أداء الحلاقين</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  ترتيب الشغل خلال {currentPeriodMeta.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDashMode('analytics')}
                className="text-xs font-bold text-[#EA4E15] dark:text-[#FF5A1F] hover:underline cursor-pointer"
              >
                التحليلات الكاملة
              </button>
            </div>

            {metrics.topStaff.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
                لا توجد مبيعات مسجلة للحلاقين في هذه الفترة بعد.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                {metrics.topStaff.map(([name, info], idx) => (
                  <div
                    key={name}
                    className="py-3 first:pt-1 last:pb-0 flex items-center justify-between text-xs gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-numeric text-xs font-bold text-zinc-400 dark:text-zinc-500 w-5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {name}
                        </p>
                        <p className="text-[11px] text-zinc-400 font-numeric">
                          {info.count} فاتورة
                        </p>
                      </div>
                    </div>
                    <span className="font-numeric text-sm font-extrabold text-zinc-950 dark:text-white shrink-0">
                      {fmtMoney(info.amount)} <span className="text-[11px] font-medium text-zinc-400">ج.م</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
        </div>
      )}
    </div>
  );
};
