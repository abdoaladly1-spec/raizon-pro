import React, { useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  Clock,
  Sparkles,
  Package,
  Receipt,
  Settings,
  CheckCheck,
  CheckCircle2,
  XCircle,
  AlertCircle,
  User,
  MapPin,
  ChevronLeft,
  BellRing,
  Check,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { AppNotification, NavTab, User as UserType } from '../types';
import { isAuthorizedStaffRole } from '../lib/security';
import { AR_MONTHS_SHORT } from '../lib/formatters';

interface NotificationsViewProps {
  user: UserType;
  notifications: AppNotification[];
  pushPermission: NotificationPermission | 'unsupported';
  onMarkAllRead: () => void;
  onRequestPush: () => Promise<void>;
  onNavigate?: (tab: NavTab) => void;
}

type CustomerFilter = 'all' | 'unread' | 'booking' | 'reminders';
type ManagerFilter = 'all' | 'unread' | 'booking' | 'stock' | 'sales' | 'system';

interface NotificationChips {
  time?: string;
  date?: string;
  barber?: string;
  branch?: string;
}

/**
 * دالة ذكية لتحليل نص الإشعار واستخراج معلومات الحجز (الوقت، التاريخ، الحلاق، الفرع)
 */
function extractNotificationChips(body: string): NotificationChips {
  const chips: NotificationChips = {};
  if (!body) return chips;

  // استخراج الوقت (مثل: 10:00 ص، 10:00 صباحاً، 08:00 م)
  const timeMatch = body.match(/(\d{1,2}:\d{2}\s*(?:صباحاً|مساءً|ص|م)?)/i);
  if (timeMatch) {
    chips.time = timeMatch[1].trim();
  }

  // استخراج التاريخ (مثل: 2026-11-29 أو 29-11-2026)
  const dateMatch = body.match(/(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})/);
  if (dateMatch) {
    chips.date = dateMatch[1].trim();
  }

  // استخراج اسم الحلاق بدقة والتوقف عند الفواصل والكلمات التالية
  const barberMatch = body.match(/(?:مع حلاق|مع كابتن|مع مصفف|مع)\s+([^\.,!\n،]+?)(?=\s+(?:وصل|تم|في|يوم|الساعة|$|[.,!،]))/);
  if (barberMatch) {
    chips.barber = barberMatch[1].trim();
  }

  // استخراج الفرع بدقة والتوقف عند الفواصل والكلمات التالية
  const branchMatch = body.match(/(?:في فرع|بفرع|فرع)\s+([^\.,!\n،]+?)(?=\s+(?:يوم|الساعة|مع|$|[.,!،]))/);
  if (branchMatch) {
    chips.branch = branchMatch[1].trim();
  }

  return chips;
}

/**
 * إزالة الرموز التعبيرية (Emojis) لضمان مظهر احترافي فخم ورسمي تماماً
 */
export function stripEmojis(str?: string | null): string {
  if (!str) return '';
  return str
    .replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1FA70}-\u{1FAFF}\u{FE00}-\u{FE0F}\u{200D}\u{200C}]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * تحويل التوقيت إلى صيغة زمنية نسبية ومحببة للمستخدم بالعربية
 */
function formatHumanRelativeTime(timeStr?: string): string {
  if (!timeStr) return '';
  const cleanStr = timeStr.replace(' ', 'T');
  const d = new Date(cleanStr);
  if (isNaN(d.getTime())) return timeStr.substring(0, 16);

  const now = new Date();
  const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);

  if (diffSec < 60) return 'الآن';
  if (diffSec < 3600) {
    const mins = Math.max(1, Math.floor(diffSec / 60));
    return `منذ ${mins} ${mins === 1 ? 'دقيقة' : mins === 2 ? 'دقيقتين' : mins <= 10 ? 'دقائق' : 'دقيقة'}`;
  }
  if (diffSec < 86400) {
    const hours = Math.floor(diffSec / 3600);
    return `منذ ${hours} ${hours === 1 ? 'ساعة' : hours === 2 ? 'ساعتين' : hours <= 10 ? 'ساعات' : 'ساعة'}`;
  }

  const hours12 = d.getHours() % 12 || 12;
  const minsStr = String(d.getMinutes()).padStart(2, '0');
  const period = d.getHours() >= 12 ? 'م' : 'ص';
  const timeFormatted = `${hours12}:${minsStr} ${period}`;

  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return `اليوم · ${timeFormatted}`;

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return `أمس · ${timeFormatted}`;

  return `${d.getDate()} ${AR_MONTHS_SHORT[d.getMonth()]} · ${timeFormatted}`;
}

/**
 * تحديد المجموعة الزمنية لتجميع الإشعارات (اليوم، أمس، هذا الأسبوع، أقدم)
 */
function getNotificationGroupKey(timeStr?: string): 'today' | 'yesterday' | 'this_week' | 'earlier' {
  if (!timeStr) return 'earlier';
  const d = new Date(timeStr.replace(' ', 'T'));
  if (isNaN(d.getTime())) return 'earlier';

  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'today';

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'yesterday';

  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  if (d >= sevenDaysAgo) return 'this_week';

  return 'earlier';
}

const GROUP_LABELS: Record<string, string> = {
  today: 'اليوم',
  yesterday: 'أمس',
  this_week: 'هذا الأسبوع',
  earlier: 'الإشعارات السابقة',
};

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  user,
  notifications,
  pushPermission,
  onMarkAllRead,
  onRequestPush,
  onNavigate,
}) => {
  const isManager = isAuthorizedStaffRole(user.role);
  const [customerFilter, setCustomerFilter] = useState<CustomerFilter>('all');
  const [managerFilter, setManagerFilter] = useState<ManagerFilter>('all');

  // معالجة وتنقية الإشعارات لمنع التكرار
  const visibleList = useMemo(() => {
    const custPhone = (user.phone || '').trim();
    const filtered = !isManager
      ? notifications.filter((n) => {
          if (n.type !== 'booking' && n.type !== 'system') return false;
          if (n.phone && custPhone && n.phone !== custPhone) return false;
          return true;
        })
      : notifications;

    const seenBookingKeys = new Set<string>();
    const seenReminders = new Set<string>();
    const seenSignatures = new Set<string>();
    const deduplicated: AppNotification[] = [];

    for (const n of filtered) {
      if (!n || !n.id) continue;
      const title = String(n.title || '');
      const body = String(n.body || '');
      const id = String(n.id);

      const timeMatch = body.match(/(\d{1,2}:\d{2})/);
      const dateMatch = body.match(/(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})/);

      let normDate = '';
      if (dateMatch) {
        const parts = dateMatch[1].replace(/\//g, '-').split('-');
        if (parts[0].length === 4) {
          normDate = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
        } else {
          normDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
      }

      const slotKey = `${normDate}_${timeMatch ? timeMatch[1] : ''}`;
      const isBookingLifeCycle =
        n.type === 'booking' ||
        title.includes('حجز') ||
        title.includes('تأكيد') ||
        title.includes('قبول') ||
        title.includes('إلغاء') ||
        id.startsWith('cn_status_') ||
        id.startsWith('cn_dec_');

      if (isBookingLifeCycle && slotKey !== '_') {
        const key = `booking_slot_${slotKey}`;
        if (seenBookingKeys.has(key)) continue;
        seenBookingKeys.add(key);

        if (title.includes('قبول') || title.includes('تأكيد')) {
          deduplicated.push({
            ...n,
            title: 'تم قبول وتأكيد حجزك بنجاح',
          });
        } else {
          deduplicated.push(n);
        }
        continue;
      }

      const remMatch = id.match(/^cn_rem_(day|1h|30m)_([^_]+)/);
      if (remMatch) {
        const remKey = `${remMatch[1]}_${remMatch[2]}`;
        if (seenReminders.has(remKey)) continue;
        seenReminders.add(remKey);
      }

      const cleanContent = `${title.trim()}_${body.replace(/[\s\r\n]+/g, ' ').trim().slice(0, 50)}`;
      if (seenSignatures.has(cleanContent)) continue;
      seenSignatures.add(cleanContent);

      deduplicated.push(n);
    }

    // تطبيق الفلتر المحدد
    if (isManager) {
      if (managerFilter === 'all') return deduplicated;
      if (managerFilter === 'unread') return deduplicated.filter((n) => !n.read);
      return deduplicated.filter((n) => n.type === managerFilter);
    } else {
      if (customerFilter === 'all') return deduplicated;
      if (customerFilter === 'unread') return deduplicated.filter((n) => !n.read);
      if (customerFilter === 'reminders') {
        return deduplicated.filter(
          (n) => n.title.includes('فاكر') || n.title.includes('تذكير') || n.title.includes('ساعة'),
        );
      }
      if (customerFilter === 'booking') {
        return deduplicated.filter(
          (n) => n.title.includes('تأكيد') || n.title.includes('قبول') || n.title.includes('طلب') || n.title.includes('إلغاء'),
        );
      }
      return deduplicated;
    }
  }, [notifications, isManager, user.phone, customerFilter, managerFilter]);

  // إحصائيات الإشعارات للتبويبات
  const unreadCount = useMemo(() => visibleList.filter((n) => !n.read).length, [visibleList]);
  const totalUnreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  // تجميع الإشعارات زمنياً
  const groupedNotifications = useMemo(() => {
    const groups: Record<string, AppNotification[]> = {
      today: [],
      yesterday: [],
      this_week: [],
      earlier: [],
    };

    visibleList.forEach((n) => {
      const key = getNotificationGroupKey(n.time);
      groups[key].push(n);
    });

    return Object.entries(groups).filter(([_, items]) => items.length > 0);
  }, [visibleList]);

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-28 animate-fade-in">
      {/* Refined Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200/80 dark:border-white/[0.07] pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 dark:bg-emerald-500/[0.12] px-2.5 py-0.5 rounded-full border border-emerald-500/20">
              مركز التنبيهات
            </span>
            {totalUnreadCount > 0 && (
              <span className="flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2.5 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                <span>{totalUnreadCount} غير مقروء</span>
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950 dark:text-white font-display tracking-tight">
            الإشعارات
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            {isManager
              ? 'متابعة حية وشاملة للحجوزات، المبيعات، ومخزون الفروع'
              : 'متابعة لحظية لحالة مواعيدك، رسائل التأكيد، وتذكيرات الحلاقة'}
          </p>
        </div>

        {/* Action Button: Mark all as read */}
        <button
          type="button"
          onClick={onMarkAllRead}
          disabled={totalUnreadCount === 0}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs active:scale-95 shrink-0 self-start sm:self-auto ${
            totalUnreadCount > 0
              ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-100 shadow-md'
              : 'bg-zinc-100 dark:bg-white/[0.05] text-zinc-400 dark:text-zinc-500 cursor-not-allowed border border-zinc-200/60 dark:border-white/[0.05]'
          }`}
        >
          <CheckCheck className="w-4 h-4 stroke-[2.5]" />
          <span>{totalUnreadCount > 0 ? 'تحديد الكل كمقروء' : 'كل التنبيهات مقروءة'}</span>
        </button>
      </div>

      {/* Push Notification Banner */}
      {pushPermission === 'default' && (
        <div className="relative overflow-hidden rounded-2xl border border-emerald-500/25 bg-gradient-to-l from-emerald-500/[0.04] via-zinc-900/40 to-emerald-500/[0.08] dark:from-[#0E151F] dark:to-[#0B131D] p-4 sm:p-5 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500 shrink-0 mt-0.5">
                <BellRing className="w-5 h-5 animate-bounce" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm sm:text-base font-bold text-zinc-950 dark:text-white">
                  {isManager ? 'تفعيل إشعارات سطح المكتب والهاتف' : 'فعّل تنبيهات المواعيد الفورية'}
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                  {isManager
                    ? 'احصل على رنين وإشعار فوري عند وصول أي حجز جديد أو تسجيل فاتورة كاشير.'
                    : 'استلم رسالة تنبيه أول ما يتم تأكيد موعدك أو تذكيرك قبل الميعاد بساعة حتى لا يفوتك.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void onRequestPush()}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-all shadow-md shadow-emerald-600/30 cursor-pointer self-start sm:self-center active:scale-95"
            >
              تفعيل التنبيهات الآن
            </button>
          </div>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-zinc-100 dark:bg-[#0B0D13] border border-zinc-200/80 dark:border-white/[0.06] overflow-x-auto no-scrollbar">
        {!isManager ? (
          <>
            {[
              { id: 'all', label: 'الكل' },
              { id: 'unread', label: 'غير مقروءة', badge: totalUnreadCount },
              { id: 'booking', label: 'المواعيد' },
              { id: 'reminders', label: 'التذكيرات' },
            ].map((tab) => {
              const active = customerFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCustomerFilter(tab.id as CustomerFilter)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-white dark:bg-[#161B26] text-zinc-950 dark:text-white shadow-sm ring-1 ring-zinc-950/[0.08] dark:ring-white/[0.1]'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-numeric font-black ${
                        active
                          ? 'bg-emerald-500 text-white'
                          : 'bg-zinc-200 dark:bg-white/[0.1] text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </>
        ) : (
          <>
            {[
              { id: 'all', label: 'الكل' },
              { id: 'unread', label: 'غير المقروءة', badge: totalUnreadCount },
              { id: 'booking', label: 'الحجوزات' },
              { id: 'sales', label: 'المبيعات' },
              { id: 'stock', label: 'المخزن' },
              { id: 'system', label: 'السيستم' },
            ].map((tab) => {
              const active = managerFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setManagerFilter(tab.id as ManagerFilter)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-white dark:bg-[#161B26] text-zinc-950 dark:text-white shadow-sm ring-1 ring-zinc-950/[0.08] dark:ring-white/[0.1]'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-numeric font-black ${
                        active
                          ? 'bg-emerald-500 text-white'
                          : 'bg-zinc-200 dark:bg-white/[0.1] text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </>
        )}
      </div>

      {/* Notifications List Grouped By Date */}
      {groupedNotifications.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#0C0F16] border border-zinc-200/80 dark:border-white/[0.06] py-16 px-6 text-center shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-zinc-100 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/[0.06] flex items-center justify-center text-zinc-400 dark:text-zinc-500 mx-auto mb-4">
            <Bell className="w-7 h-7" />
          </div>
          <h2 className="text-base font-bold text-zinc-900 dark:text-white">لا توجد إشعارات حالياً</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm mx-auto leading-relaxed">
            صندوق تنبيهاتك هادئ تماماً. سيصلك إشعار فوري هنا عند تأكيد موعدك أو إجراء أي تغيير.
          </p>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('booking')}
              className="mt-5 px-5 py-2.5 rounded-xl bg-gradient-to-tr from-emerald-600 to-emerald-500 text-white text-xs font-bold transition-all shadow-md hover:brightness-110 cursor-pointer inline-flex items-center gap-2"
            >
              <span>حجز موعد جديد</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {groupedNotifications.map(([groupKey, notifs]) => (
            <section key={groupKey} className="space-y-3">
              {/* Timeline Group Header */}
              <div className="flex items-center gap-2 px-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500/80" />
                <h2 className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  {GROUP_LABELS[groupKey] || groupKey}
                </h2>
                <div className="flex-1 h-px bg-zinc-200/70 dark:bg-white/[0.05]" />
                <span className="text-[11px] font-numeric text-zinc-400 dark:text-zinc-500">
                  {notifs.length} {notifs.length === 1 ? 'إشعار' : 'إشعارات'}
                </span>
              </div>

              {/* Notification Cards */}
              <div className="space-y-2.5">
                {notifs.map((n) => {
                  const isReminder =
                    n.title.includes('ساعة') || n.title.includes('دقيقة') || n.title.includes('فاكر');
                  const isAcceptance =
                    n.title.includes('تأكيد') || n.title.includes('قبول') || n.title.includes('بنجاح');
                  const isCancellation =
                    n.title.includes('إلغاء') || n.title.includes('رفض') || n.title.includes('نعتذر');

                  // Style meta & icons
                  let meta = {
                    icon: Calendar,
                    label: 'حجز موعد',
                    badgeBg: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20',
                    iconBox: 'bg-sky-500/10 text-sky-500 border-sky-500/20',
                  };

                  if (n.type === 'stock') {
                    meta = {
                      icon: Package,
                      label: 'المخزن',
                      badgeBg: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20',
                      iconBox: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
                    };
                  } else if (n.type === 'sales') {
                    meta = {
                      icon: Receipt,
                      label: 'المبيعات',
                      badgeBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
                      iconBox: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
                    };
                  } else if (n.type === 'system') {
                    meta = {
                      icon: Settings,
                      label: 'النظام',
                      badgeBg: 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-300 border-zinc-500/20',
                      iconBox: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',
                    };
                  } else if (isAcceptance) {
                    meta = {
                      icon: CheckCircle2,
                      label: 'تأكيد الحجز',
                      badgeBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
                      iconBox: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
                    };
                  } else if (isCancellation) {
                    meta = {
                      icon: XCircle,
                      label: 'إلغاء الموعد',
                      badgeBg: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
                      iconBox: 'bg-rose-500/15 text-rose-500 border-rose-500/30',
                    };
                  } else if (isReminder) {
                    meta = {
                      icon: Clock,
                      label: 'تذكير موعد',
                      badgeBg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
                      iconBox: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
                    };
                  }

                  const IconComp = meta.icon;
                  const relativeTime = formatHumanRelativeTime(n.time);
                  const chips = extractNotificationChips(n.body);

                  return (
                    <div
                      key={n.id}
                      className={`group relative rounded-2xl transition-all duration-200 overflow-hidden ${
                        !n.read
                          ? 'bg-white dark:bg-[#10141E] border border-emerald-500/30 dark:border-emerald-500/25 shadow-sm dark:shadow-[0_4px_20px_rgba(0,0,0,0.4)]'
                          : 'bg-white/80 dark:bg-[#0B0D13]/90 border border-zinc-200/70 dark:border-white/[0.05] hover:border-zinc-300 dark:hover:border-white/[0.1]'
                      }`}
                    >
                      {/* Unread Accent Vertical Pip */}
                      {!n.read && (
                        <div
                          aria-hidden="true"
                          className="absolute top-0 right-0 bottom-0 w-1 bg-gradient-to-b from-emerald-500 via-teal-400 to-emerald-600"
                        />
                      )}

                      <div className="p-4 sm:p-5 pr-5">
                        <div className="flex items-start gap-3.5">
                          {/* Icon Container */}
                          <div
                            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center border shrink-0 transition-transform group-hover:scale-105 ${meta.iconBox}`}
                          >
                            <IconComp className="w-5 h-5 stroke-[2.2]" />
                          </div>

                          {/* Content */}
                          <div className="min-w-0 flex-1 space-y-1.5">
                            {/* Top row: Title, Badge, Time */}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`inline-flex items-center justify-center w-5 h-5 rounded-md ${meta.iconBox}`}>
                                  <IconComp className="w-3 h-3 stroke-[2.5]" />
                                </span>
                                <h3 className="text-sm sm:text-base font-bold text-zinc-950 dark:text-white leading-snug">
                                  {stripEmojis(n.title)}
                                </h3>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border inline-flex items-center gap-1 ${meta.badgeBg}`}
                                >
                                  {meta.label}
                                </span>
                                {!n.read && (
                                  <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.9)]" />
                                )}
                              </div>

                              {/* Relative Time Stamp */}
                              <div className="flex items-center gap-1 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 shrink-0 font-numeric">
                                <Clock className="w-3 h-3 text-zinc-500 dark:text-zinc-400" />
                                <span>{relativeTime}</span>
                              </div>
                            </div>

                            {/* Body Text */}
                            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                              {stripEmojis(n.body)}
                            </p>

                            {/* Extracted Rich Metadata Chips (Time, Date, Barber, Branch) */}
                            {(chips.time || chips.date || chips.barber || chips.branch) && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                                {chips.time && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-zinc-100 dark:bg-white/[0.05] text-zinc-800 dark:text-zinc-200 border border-zinc-200/70 dark:border-white/[0.06]">
                                    <Clock className="w-3 h-3 text-amber-500" />
                                    <span>{chips.time}</span>
                                  </span>
                                )}
                                {chips.date && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-zinc-100 dark:bg-white/[0.05] text-zinc-800 dark:text-zinc-200 border border-zinc-200/70 dark:border-white/[0.06]">
                                    <Calendar className="w-3 h-3 text-sky-500" />
                                    <span>{chips.date}</span>
                                  </span>
                                )}
                                {chips.barber && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-zinc-100 dark:bg-white/[0.05] text-zinc-800 dark:text-zinc-200 border border-zinc-200/70 dark:border-white/[0.06]">
                                    <User className="w-3 h-3 text-emerald-500" />
                                    <span>{chips.barber}</span>
                                  </span>
                                )}
                                {chips.branch && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-zinc-100 dark:bg-white/[0.05] text-zinc-800 dark:text-zinc-200 border border-zinc-200/70 dark:border-white/[0.06]">
                                    <MapPin className="w-3 h-3 text-rose-500" />
                                    <span>{chips.branch}</span>
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Quick Action Button for customer */}
                            {onNavigate && !isManager && (
                              <div className="pt-2 flex items-center justify-end">
                                {isCancellation ? (
                                  <button
                                    type="button"
                                    onClick={() => onNavigate('booking')}
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#EA4E15] dark:text-[#FF5A1F] hover:underline cursor-pointer"
                                  >
                                    <span>احجز موعد جديد بديل</span>
                                    <ChevronLeft className="w-3.5 h-3.5" />
                                  </button>
                                ) : isAcceptance || isReminder ? (
                                  <button
                                    type="button"
                                    onClick={() => onNavigate('reservations')}
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                                  >
                                    <span>عرض في جدول حجوزاتي</span>
                                    <ChevronLeft className="w-3.5 h-3.5" />
                                  </button>
                                ) : null}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
