import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Megaphone,
  Tag,
  Clock,
  CalendarOff,
  UserMinus,
  Plus,
  Trash2,
  Save,
  Link2,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Edit3,
  ImageOff,
  Sparkles,
  RefreshCw,
  Database,
  UploadCloud,
  HardDrive,
  RotateCcw,
  CalendarClock,
  CalendarPlus,
  AlertTriangle,
  X,
  Check,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import type { PromoItem, SalonBookingSettings, StaffMember } from '../types';
import { isSafeExternalImageUrl } from '../lib/security';
import { formatAppointmentDate } from '../lib/formatters';
import {
  fetchAdminSyncStatus,
  pushLocalCashierSyncToServer,
  readLocalCashierState,
  type AdminSyncStatusResponse,
} from '../lib/supabase';
import { PromoCard } from './PromoCard';

interface SystemManagementViewProps {
  promotions: PromoItem[];
  settings: SalonBookingSettings;
  staff: StaffMember[];
  lastSyncTime?: string;
  onSavePromotion: (payload: {
    id?: string;
    kind: 'offer' | 'announcement';
    title: string;
    body: string;
    badge?: string;
    imageUrl?: string;
    active: boolean;
    expiresAt?: string;
  }) => Promise<boolean>;
  onDeletePromotion: (promoId: string) => Promise<boolean>;
  onSaveSettings: (nextSettings: SalonBookingSettings) => Promise<boolean>;
  onFullSync?: () => Promise<void>;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

type SystemSubTab = 'promos' | 'schedule' | 'leaves' | 'sync';

const WEEKDAYS_AR: Array<{ day: number; label: string }> = [
  { day: 6, label: 'السبت' },
  { day: 0, label: 'الأحد' },
  { day: 1, label: 'الإثنين' },
  { day: 2, label: 'الثلاثاء' },
  { day: 3, label: 'الأربعاء' },
  { day: 4, label: 'الخميس' },
  { day: 5, label: 'الجمعة' },
];

export const SystemManagementView: React.FC<SystemManagementViewProps> = ({
  promotions,
  settings,
  staff,
  lastSyncTime = '—',
  onSavePromotion,
  onDeletePromotion,
  onSaveSettings,
  onFullSync,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<SystemSubTab>('promos');

  // --- Promotions Editor State ---
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [promoKind, setPromoKind] = useState<'offer' | 'announcement'>('offer');
  const [promoTitle, setPromoTitle] = useState('');
  const [promoBody, setPromoBody] = useState('');
  const [promoBadge, setPromoBadge] = useState('');
  const [promoImageUrl, setPromoImageUrl] = useState('');
  const [promoExpiresAt, setPromoExpiresAt] = useState('');
  const [promoActive, setPromoActive] = useState(true);
  const [previewImgError, setPreviewImgError] = useState(false);
  const [savingPromo, setSavingPromo] = useState(false);
  const [deletingPromoId, setDeletingPromoId] = useState<string | null>(null);

  // --- Promo Confirmation, Renewal & Filter State ---
  const [confirmDeletePromo, setConfirmDeletePromo] = useState<PromoItem | null>(null);
  const [renewingPromo, setRenewingPromo] = useState<PromoItem | null>(null);
  const [renewExpiresAt, setRenewExpiresAt] = useState<string>('');
  const [renewSaving, setRenewSaving] = useState(false);
  const [promoTabFilter, setPromoTabFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // --- Schedule & Holidays Draft State ---
  const [draftSettings, setDraftSettings] = useState<SalonBookingSettings>(settings);
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayTitle, setNewHolidayTitle] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // --- Staff Leaves Form State ---
  const [leaveStaffId, setLeaveStaffId] = useState<string>(staff[0]?.id || '');
  const [leaveStartDate, setLeaveStartDate] = useState('');
  const [leaveEndDate, setLeaveEndDate] = useState('');
  const [leaveReason, setLeaveReason] = useState('');

  // --- Sync & Diagnostics State ---
  const [syncStatus, setSyncStatus] = useState<AdminSyncStatusResponse | null>(null);
  const [loadingSyncStatus, setLoadingSyncStatus] = useState(false);
  const [runningBidirectionalSync, setRunningBidirectionalSync] = useState(false);
  const [localPosSnapshot, setLocalPosSnapshot] = useState(() => readLocalCashierState());

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (!leaveStaffId && staff.length > 0) {
      setLeaveStaffId(staff[0].id);
    }
  }, [staff, leaveStaffId]);

  useEffect(() => {
    setPreviewImgError(false);
  }, [promoImageUrl]);

  const loadSyncDiagnostics = async () => {
    setLoadingSyncStatus(true);
    setLocalPosSnapshot(readLocalCashierState());
    try {
      const res = await fetchAdminSyncStatus();
      if (res.ok && res.data) {
        setSyncStatus(res.data);
      } else if (res.error) {
        onNotify(res.error, 'warning');
      }
    } finally {
      setLoadingSyncStatus(false);
    }
  };

  useEffect(() => {
    if (subTab === 'sync') {
      void loadSyncDiagnostics();
    }
  }, [subTab]);

  const handleBidirectionalSync = async () => {
    setRunningBidirectionalSync(true);
    try {
      const localState = readLocalCashierState();
      setLocalPosSnapshot(localState);

      if (localState.reservations.length > 0 || localState.items.length > 0) {
        const pushRes = await pushLocalCashierSyncToServer({
          reservations: localState.reservations,
          items: localState.items,
        });
        if (!pushRes.ok) {
          onNotify(pushRes.error || 'تعذر رفع بيانات الكاشير المحلية للسحابة', 'warning');
        } else if (pushRes.data) {
          onNotify(
            `تمت المزامنة: رفع ${pushRes.data.pushedReservations} حجز و ${pushRes.data.pushedItems} صنف للسحابة`,
            'success',
          );
        }
      }

      if (onFullSync) {
        await onFullSync();
      }
      await loadSyncDiagnostics();
      if (localState.reservations.length === 0 && localState.items.length === 0) {
        onNotify('تم تحديث بيانات الموقع والسيرفر مع Supabase بنجاح', 'success');
      }
    } finally {
      setRunningBidirectionalSync(false);
    }
  };

  const resetPromoForm = () => {
    setEditingId(undefined);
    setPromoKind('offer');
    setPromoTitle('');
    setPromoBody('');
    setPromoBadge('');
    setPromoImageUrl('');
    setPromoExpiresAt('');
    setPromoActive(true);
    setPreviewImgError(false);
  };

  const handleEditPromo = (item: PromoItem) => {
    setEditingId(item.id);
    setPromoKind(item.kind);
    setPromoTitle(item.title);
    setPromoBody(item.body);
    setPromoBadge(item.badge || '');
    setPromoImageUrl(item.imageUrl || '');
    setPromoExpiresAt(item.expiresAt || '');
    setPromoActive(item.active);
    setPreviewImgError(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (promoTitle.trim().length < 2) {
      onNotify('اكتب عنوان الإعلان أو العرض الأول', 'warning');
      return;
    }
    if (promoBody.trim().length < 3) {
      onNotify('اكتب تفاصيل الإعلان أو العرض الأول', 'warning');
      return;
    }
    const cleanImg = promoImageUrl.trim();
    if (cleanImg && !isSafeExternalImageUrl(cleanImg)) {
      onNotify('رابط الصورة لازم يكون لينك خارجي آمن يبدأ بـ https:// (ممنوع رفع ملفات لقاعدة البيانات)', 'error');
      return;
    }

    setSavingPromo(true);
    try {
      const ok = await onSavePromotion({
        id: editingId,
        kind: promoKind,
        title: promoTitle.trim(),
        body: promoBody.trim(),
        badge: promoBadge.trim() || undefined,
        imageUrl: cleanImg || undefined,
        active: promoActive,
        expiresAt: promoExpiresAt || undefined,
      });
      if (ok) {
        resetPromoForm();
      }
    } finally {
      setSavingPromo(false);
    }
  };

  const handleTogglePromoActive = async (item: PromoItem) => {
    await onSavePromotion({
      id: item.id,
      kind: item.kind,
      title: item.title,
      body: item.body,
      badge: item.badge,
      imageUrl: item.imageUrl,
      active: !item.active,
      expiresAt: item.expiresAt,
    });
  };

  const handleDeletePromoClick = async (id: string) => {
    setDeletingPromoId(id);
    try {
      await onDeletePromotion(id);
      if (editingId === id) resetPromoForm();
    } finally {
      setDeletingPromoId(null);
    }
  };

  // --- Promotions Classification, Expiry & Renewal Logic ---
  const todayDateStr = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const classifiedPromotions = useMemo(() => {
    return promotions.map((p) => {
      const isExpired = Boolean(p.expiresAt && p.expiresAt < todayDateStr);
      const isActiveAndValid = Boolean(p.active && !isExpired);
      return {
        ...p,
        isExpired,
        isActiveAndValid,
      };
    });
  }, [promotions, todayDateStr]);

  const activeCount = useMemo(
    () => classifiedPromotions.filter((p) => p.isActiveAndValid).length,
    [classifiedPromotions]
  );

  const inactiveCount = useMemo(
    () => classifiedPromotions.filter((p) => !p.isActiveAndValid).length,
    [classifiedPromotions]
  );

  const filteredPromotions = useMemo(() => {
    if (promoTabFilter === 'active') {
      return classifiedPromotions.filter((p) => p.isActiveAndValid);
    }
    if (promoTabFilter === 'inactive') {
      return classifiedPromotions.filter((p) => !p.isActiveAndValid);
    }
    return classifiedPromotions;
  }, [classifiedPromotions, promoTabFilter]);

  const handleOpenRenew = (item: PromoItem) => {
    setRenewingPromo(item);
    const d = new Date();
    d.setDate(d.getDate() + 14);
    setRenewExpiresAt(d.toISOString().slice(0, 10));
  };

  const handleApplyPresetDays = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    setRenewExpiresAt(d.toISOString().slice(0, 10));
  };

  const handleConfirmRenew = async () => {
    if (!renewingPromo) return;
    if (!renewExpiresAt) {
      onNotify('حدد تاريخ انتهاء الصلاحية الجديد أولاً', 'warning');
      return;
    }
    setRenewSaving(true);
    try {
      await onSavePromotion({
        id: renewingPromo.id,
        kind: renewingPromo.kind,
        title: renewingPromo.title,
        body: renewingPromo.body,
        badge: renewingPromo.badge,
        imageUrl: renewingPromo.imageUrl,
        active: true,
        expiresAt: renewExpiresAt,
      });
      onNotify('تم تجديد وتفعيل العرض بنجاح', 'success');
      setRenewingPromo(null);
    } catch (err: any) {
      onNotify(err?.message || 'فشل تجديد العرض', 'error');
    } finally {
      setRenewSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeletePromo) return;
    setDeletingPromoId(confirmDeletePromo.id);
    try {
      await onDeletePromotion(confirmDeletePromo.id);
      if (editingId === confirmDeletePromo.id) resetPromoForm();
      onNotify('تم حذف العرض بنجاح', 'success');
      setConfirmDeletePromo(null);
    } catch (err: any) {
      onNotify(err?.message || 'فشل حذف العرض', 'error');
    } finally {
      setDeletingPromoId(null);
    }
  };

  const toggleWeeklyOffDay = (dayNum: number) => {
    setDraftSettings((prev) => {
      const exists = prev.weeklyOffDays.includes(dayNum);
      return {
        ...prev,
        weeklyOffDays: exists
          ? prev.weeklyOffDays.filter((d) => d !== dayNum)
          : [...prev.weeklyOffDays, dayNum],
      };
    });
  };

  const handleAddHoliday = () => {
    if (!newHolidayDate) {
      onNotify('اختار تاريخ العطلة الأول', 'warning');
      return;
    }
    if (draftSettings.holidays.some((h) => h.date === newHolidayDate)) {
      onNotify('التاريخ ده مضاف بالفعل في العطلات', 'info');
      return;
    }
    setDraftSettings((prev) => ({
      ...prev,
      holidays: [
        ...prev.holidays,
        { date: newHolidayDate, title: newHolidayTitle.trim() || 'عطلة رسمية' },
      ].sort((a, b) => a.date.localeCompare(b.date)),
    }));
    setNewHolidayDate('');
    setNewHolidayTitle('');
  };

  const handleRemoveHoliday = (date: string) => {
    setDraftSettings((prev) => ({
      ...prev,
      holidays: prev.holidays.filter((h) => h.date !== date),
    }));
  };

  const handleAddStaffLeave = () => {
    if (!leaveStaffId) {
      onNotify('اختار الموظف الأول', 'warning');
      return;
    }
    if (!leaveStartDate) {
      onNotify('اختار تاريخ بداية الإجازة', 'warning');
      return;
    }
    const end = leaveEndDate && leaveEndDate >= leaveStartDate ? leaveEndDate : leaveStartDate;
    setDraftSettings((prev) => ({
      ...prev,
      staffLeaves: [
        ...prev.staffLeaves,
        {
          staffId: leaveStaffId,
          startDate: leaveStartDate,
          endDate: end,
          reason: leaveReason.trim() || undefined,
        },
      ],
    }));
    setLeaveStartDate('');
    setLeaveEndDate('');
    setLeaveReason('');
  };

  const handleRemoveStaffLeave = (index: number) => {
    setDraftSettings((prev) => ({
      ...prev,
      staffLeaves: prev.staffLeaves.filter((_, idx) => idx !== index),
    }));
  };

  const handlePersistSettings = async () => {
    setSavingSettings(true);
    try {
      await onSaveSettings(draftSettings);
    } finally {
      setSavingSettings(false);
    }
  };

  const isImgUrlValidForPreview = Boolean(
    promoImageUrl.trim() && isSafeExternalImageUrl(promoImageUrl.trim()),
  );
  const hasUnsavedSettings = JSON.stringify(draftSettings) !== JSON.stringify(settings);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            تحكم المدير والمطور · العروض والإعلانات ومواعيد العمل وإجازات الفريق والمزامنة
          </p>
          <h1 className="text-2xl font-bold text-zinc-950 dark:text-white mt-0.5">إدارة النظام</h1>
        </div>

        {/* Sub-Tabs with Smooth Spring Indicator */}
        <LayoutGroup id="system-management-subtabs">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-200/70 dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] overflow-x-auto no-scrollbar">
            {(
              [
                { key: 'promos', label: 'العروض والإعلانات', icon: Megaphone },
                { key: 'schedule', label: 'مواعيد العمل والعطلات', icon: Clock },
                { key: 'leaves', label: 'إجازات الموظفين', icon: UserMinus },
                { key: 'sync', label: 'المزامنة والربط', icon: Database },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = subTab === t.key;
              return (
                <motion.button
                  key={t.key}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setSubTab(t.key)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-white'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="system-subtab-active-pill"
                      transition={{ type: 'spring', stiffness: 440, damping: 34, mass: 0.8 }}
                      className="absolute inset-0 rounded-lg bg-gradient-to-l from-zinc-900 via-zinc-900 to-zinc-800 dark:from-[#FF5A1F] dark:via-[#EA4E15] dark:to-[#D9480F] shadow-xs"
                    />
                  )}
                  <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
                  <span className="relative z-10">{t.label}</span>
                </motion.button>
              );
            })}
          </div>
        </LayoutGroup>
      </div>

      {/* Unsaved Settings Banner on Schedule / Leaves Tabs */}
      {hasUnsavedSettings && (subTab === 'schedule' || subTab === 'leaves') && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-50 dark:bg-amber-950/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>عندك تعديلات لسه ماتحفظتش — اضغط حفظ علشان تتفعل فوراً على شاشة حجز العملاء.</span>
          </div>
          <button
            type="button"
            disabled={savingSettings}
            onClick={() => void handlePersistSettings()}
            className="min-h-[36px] px-4 rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingSettings ? 'جاري الحفظ...' : 'حفظ التعديلات الآن'}</span>
          </button>
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={subTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.17, ease: [0.16, 1, 0.3, 1] }}
        >
      {/* TAB 1: OFFERS & ANNOUNCEMENTS (URL-ONLY IMAGES) */}
      {subTab === 'promos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Publish / Edit Form */}
          <form
            onSubmit={handleSubmitPromo}
            className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-5 sm:p-6 space-y-4 h-fit"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                {editingId ? 'تعديل منشور' : 'نشر عرض أو إعلان جديد'}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={resetPromoForm}
                  className="text-xs font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  إلغاء التعديل
                </button>
              )}
            </div>

            {/* Kind Switch */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPromoKind('offer')}
                className={`min-h-[42px] rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  promoKind === 'offer'
                    ? 'bg-[#FF5A1F]/12 border-[#FF5A1F] text-[#EA4E15] dark:text-[#FF5A1F]'
                    : 'border-zinc-200 dark:border-white/[0.08] text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                <span>عرض خاص</span>
              </button>
              <button
                type="button"
                onClick={() => setPromoKind('announcement')}
                className={`min-h-[42px] rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  promoKind === 'announcement'
                    ? 'bg-sky-500/12 border-sky-500 text-sky-700 dark:text-sky-400'
                    : 'border-zinc-200 dark:border-white/[0.08] text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>إعلان / إبلاغ</span>
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                العنوان
              </label>
              <input
                type="text"
                value={promoTitle}
                onChange={(e) => setPromoTitle(e.target.value)}
                maxLength={140}
                placeholder={
                  promoKind === 'offer'
                    ? 'مثال: خصم 25% على باقة القص والدقن'
                    : 'مثال: مواعيد العمل الجديدة في الإجازات'
                }
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-sm text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                التفاصيل
              </label>
              <textarea
                rows={3}
                value={promoBody}
                onChange={(e) => setPromoBody(e.target.value)}
                maxLength={800}
                placeholder="اكتب تفاصيل العرض أو الإبلاغ اللي هيظهر في الصفحة الرئيسية للعملاء..."
                className="w-full p-3.5 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-sm text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F] resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  شارة مختصرة (اختياري)
                </label>
                <input
                  type="text"
                  value={promoBadge}
                  onChange={(e) => setPromoBadge(e.target.value)}
                  maxLength={40}
                  placeholder="مثال: خصم 25%"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-xs text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  ساري حتى (اختياري)
                </label>
                <input
                  type="date"
                  value={promoExpiresAt}
                  onChange={(e) => setPromoExpiresAt(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-xs font-numeric text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>
            </div>

            {/* External Image URL Only (HTML img src pattern — Zero DB binary storage) */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                رابط الصورة الخارجي (اختياري · بدون تخزين على الداتا بيس)
              </label>
              <div className="relative">
                <Link2 className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="url"
                  dir="ltr"
                  value={promoImageUrl}
                  onChange={(e) => setPromoImageUrl(e.target.value)}
                  placeholder="https://example.com/offer-banner.jpg"
                  className="w-full min-h-[42px] pr-10 pl-3.5 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-xs font-numeric text-left text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                حط رابط مباشر لصورة (<span dir="ltr" className="font-numeric">https://...</span>)
                وهتتعرض فوراً للعملاء بنمط حديث وخفيف من غير ما تشغل مساحة في قاعدة البيانات.
              </p>

              {/* Live HTML Image Preview */}
              {promoImageUrl.trim() && (
                <div className="rounded-xl overflow-hidden border border-zinc-200 dark:border-white/[0.08] bg-zinc-100 dark:bg-[#080A0E]">
                  {isImgUrlValidForPreview && !previewImgError ? (
                    <img
                      src={promoImageUrl.trim()}
                      alt="معاينة صورة العرض"
                      referrerPolicy="no-referrer"
                      onError={() => setPreviewImgError(true)}
                      className="w-full h-36 object-cover"
                    />
                  ) : (
                    <div className="h-24 flex items-center justify-center gap-2 text-xs text-rose-500 px-3 text-center">
                      {previewImgError ? (
                        <>
                          <ImageOff className="w-4 h-4 shrink-0" />
                          <span>تعذر تحميل الصورة من الرابط ده — تأكد إنه رابط صورة مباشر</span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>الرابط لازم يبدأ بـ https:// ويكون عام على الإنترنت</span>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <label className="flex items-center justify-between gap-3 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200/80 dark:border-white/[0.06] px-3.5 py-2.5 cursor-pointer">
              <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                نشر وتفعيل فوري للعملاء
              </span>
              <input
                type="checkbox"
                checked={promoActive}
                onChange={(e) => setPromoActive(e.target.checked)}
                className="w-4 h-4 accent-[#FF5A1F]"
              />
            </label>

            <button
              type="submit"
              disabled={savingPromo}
              className="w-full min-h-[44px] rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>
                {savingPromo
                  ? 'جاري الحفظ...'
                  : editingId
                    ? 'حفظ التعديلات'
                    : 'نشر في الصفحة الرئيسية للعملاء'}
              </span>
            </button>

            {/* Live Customer Card Preview */}
            {(promoTitle.trim() || promoBody.trim()) && (
              <div className="pt-4 border-t border-zinc-100 dark:border-white/[0.06] space-y-2">
                <p className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                  معاينة حية لبطاقة العميل
                </p>
                <PromoCard
                  compact
                  item={{
                    id: editingId || 'preview_draft',
                    kind: promoKind,
                    title: promoTitle.trim() || 'عنوان العرض أو الإعلان',
                    body: promoBody.trim() || 'تفاصيل العرض هتظهر هنا للعملاء...',
                    badge: promoBadge.trim() || undefined,
                    imageUrl: isImgUrlValidForPreview && !previewImgError ? promoImageUrl.trim() : undefined,
                    active: promoActive,
                    expiresAt: promoExpiresAt || undefined,
                    createdAt: new Date().toISOString(),
                  }}
                />
              </div>
            )}
          </form>

          {/* Existing Promotions List */}
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-white/[0.07]">
              <div>
                <h2 className="text-base font-bold text-zinc-950 dark:text-white flex items-center gap-2">
                  <span>العروض والإعلانات المنشورة</span>
                  <span className="px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-white/[0.08] text-xs font-numeric font-bold text-zinc-700 dark:text-zinc-300">
                    {promotions.length}
                  </span>
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  العروض تظل سارية حتى نهاية يومها المحدد، والمنتهية تظهر للمدير فقط مع خيار التجديد.
                </p>
              </div>

              {/* Filter Tabs */}
              <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#10131A] border border-zinc-200 dark:border-white/[0.07] text-xs font-semibold self-stretch sm:self-auto">
                <button
                  type="button"
                  onClick={() => setPromoTabFilter('all')}
                  className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    promoTabFilter === 'all'
                      ? 'bg-white dark:bg-[#1E2433] text-zinc-950 dark:text-white shadow-xs font-bold'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  الكل ({promotions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPromoTabFilter('active')}
                  className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                    promoTabFilter === 'active'
                      ? 'bg-emerald-500 text-white shadow-xs font-bold'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                  <span>النشطة ({activeCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPromoTabFilter('inactive')}
                  className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                    promoTabFilter === 'inactive'
                      ? 'bg-rose-600 text-white shadow-xs font-bold'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-rose-400 inline-block" />
                  <span>غير النشطة والمنتهية ({inactiveCount})</span>
                </button>
              </div>
            </div>

            {filteredPromotions.length === 0 ? (
              <div className="py-14 text-center space-y-2 border border-dashed border-zinc-200 dark:border-white/[0.08] rounded-2xl">
                <Sparkles className="w-7 h-7 text-zinc-400 mx-auto" />
                <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                  {promoTabFilter === 'active'
                    ? 'لا توجد عروض نشطة حالياً'
                    : promoTabFilter === 'inactive'
                    ? 'لا توجد عروض غير نشطة أو منتهية'
                    : 'لسه مفيش عروض أو إعلانات منشورة'}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  انشر أول عرض أو تنبيه من الفورم وهيظهر للعملاء على طول.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredPromotions.map((item) => {
                  const hasValidImg = Boolean(item.imageUrl && isSafeExternalImageUrl(item.imageUrl));
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row gap-4 transition-all ${
                        item.isActiveAndValid
                          ? 'bg-zinc-50 dark:bg-[#080A0E] border-zinc-200/90 dark:border-white/[0.08] shadow-xs'
                          : item.isExpired
                            ? 'bg-rose-50/40 dark:bg-rose-950/15 border-rose-200/60 dark:border-rose-900/30'
                            : 'bg-zinc-50/50 dark:bg-[#080A0E]/50 border-zinc-200/50 dark:border-white/[0.04] opacity-80'
                      }`}
                    >
                      {hasValidImg && (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full sm:w-28 h-28 sm:h-24 rounded-xl object-cover shrink-0 bg-zinc-900"
                        />
                      )}

                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${
                              item.kind === 'offer'
                                ? 'bg-[#FF5A1F]/15 text-[#EA4E15] dark:text-[#FF5A1F]'
                                : 'bg-sky-500/15 text-sky-700 dark:text-sky-400'
                            }`}
                          >
                            {item.kind === 'offer' ? 'عرض خاص' : 'إعلان وتنبيه'}
                          </span>
                          {item.badge && (
                            <span className="px-2 py-0.5 rounded-lg bg-zinc-200/70 dark:bg-white/[0.08] text-zinc-900 dark:text-zinc-100 text-[11px] font-bold font-numeric">
                              {item.badge}
                            </span>
                          )}

                          {/* Classification Badge */}
                          {item.isActiveAndValid ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              <span>نشط وساري</span>
                            </span>
                          ) : item.isExpired ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-400 text-[11px] font-bold">
                              <CalendarClock className="w-3.5 h-3.5" />
                              <span>غير نشط (منتهي الصلاحية)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-zinc-200/70 dark:bg-white/[0.08] text-zinc-500 dark:text-zinc-400 text-[11px] font-semibold">
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>غير نشط (معطل يدوياً)</span>
                            </span>
                          )}
                        </div>

                        <h3 className="text-sm sm:text-base font-bold text-zinc-950 dark:text-white truncate">
                          {item.title}
                        </h3>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                          {item.body}
                        </p>

                        {item.expiresAt && (
                          <div className="flex items-center gap-1.5 text-[11px] font-numeric">
                            <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                            {item.isExpired ? (
                              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                                انتهت الصلاحية في: {formatAppointmentDate(item.expiresAt)}
                              </span>
                            ) : (
                              <span className="text-zinc-500 dark:text-zinc-400">
                                ساري حتى: {formatAppointmentDate(item.expiresAt)}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex sm:flex-col items-center justify-end gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-zinc-200 dark:border-white/[0.06]">
                        {/* Renew button */}
                        <button
                          type="button"
                          onClick={() => handleOpenRenew(item)}
                          className="min-h-[36px] px-3.5 rounded-xl border border-[#FF5A1F]/30 bg-[#FF5A1F]/10 hover:bg-[#FF5A1F]/20 text-[#EA4E15] dark:text-[#FF5A1F] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          title="تجديد وتمديد فترة العرض"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>تجديد</span>
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleTogglePromoActive(item)}
                            className="min-w-[36px] min-h-[36px] rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#10131A] text-zinc-600 dark:text-zinc-300 hover:text-[#FF5A1F] flex items-center justify-center cursor-pointer transition-colors"
                            title={item.active ? 'إخفاء مؤقت' : 'تفعيل العرض'}
                          >
                            {item.active ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditPromo(item)}
                            className="min-w-[36px] min-h-[36px] rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#10131A] text-zinc-600 dark:text-zinc-300 hover:text-[#FF5A1F] flex items-center justify-center cursor-pointer transition-colors"
                            title="تعديل"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingPromoId === item.id}
                            onClick={() => setConfirmDeletePromo(item)}
                            className="min-w-[36px] min-h-[36px] rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 flex items-center justify-center cursor-pointer disabled:opacity-50 transition-colors"
                            title="حذف العرض"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: WORKING HOURS, WEEKLY OFF DAYS & PUBLIC HOLIDAYS */}
      {subTab === 'schedule' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Working Hours & Weekly Off Days */}
          <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-5 sm:p-6 space-y-6">
            <div>
              <h2 className="text-base font-bold text-zinc-950 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#FF5A1F]" />
                <span>مواعيد العمل الرسمية</span>
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                تحدد ساعات الفتح والإغلاق ومدة كل حجز على شاشة حجز العملاء.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  بداية العمل
                </label>
                <input
                  type="time"
                  value={draftSettings.workingHours.startTime}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      workingHours: { ...prev.workingHours, startTime: e.target.value },
                    }))
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-sm font-numeric text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  نهاية العمل
                </label>
                <input
                  type="time"
                  value={draftSettings.workingHours.endTime}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      workingHours: { ...prev.workingHours, endTime: e.target.value },
                    }))
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-sm font-numeric text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  مدة الميعاد (دقيقة)
                </label>
                <select
                  value={draftSettings.workingHours.slotDurationMinutes}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      workingHours: {
                        ...prev.workingHours,
                        slotDurationMinutes: Number(e.target.value) || 30,
                      },
                    }))
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-sm font-numeric text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                >
                  <option value={15}>15 دقيقة</option>
                  <option value={20}>20 دقيقة</option>
                  <option value={30}>30 دقيقة</option>
                  <option value={45}>45 دقيقة</option>
                  <option value={60}>60 دقيقة</option>
                </select>
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-100 dark:border-white/[0.06] space-y-3">
              <div>
                <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
                  أيام الإجازة الأسبوعية للصالون
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  الأيام المختارة هتتقفل تلقائياً في تقويم الحجز.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {WEEKDAYS_AR.map((w) => {
                  const isOff = draftSettings.weeklyOffDays.includes(w.day);
                  return (
                    <button
                      key={w.day}
                      type="button"
                      onClick={() => toggleWeeklyOffDay(w.day)}
                      className={`min-h-[42px] px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        isOff
                          ? 'bg-rose-500/12 border-rose-500/40 text-rose-600 dark:text-rose-400'
                          : 'bg-zinc-50 dark:bg-[#080A0E] border-zinc-200 dark:border-white/[0.08] text-zinc-700 dark:text-zinc-300 hover:border-[#FF5A1F]/40'
                      }`}
                    >
                      {w.label} {isOff ? '· إجازة' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Dated Public Holidays */}
          <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-5 sm:p-6 space-y-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-bold text-zinc-950 dark:text-white flex items-center gap-2">
                  <CalendarOff className="w-4 h-4 text-[#FF5A1F]" />
                  <span>العطلات الرسمية والأيام المقفولة</span>
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  أضف الأعياد أو أي يوم إجازة استثنائية للصالون.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="date"
                  value={newHolidayDate}
                  onChange={(e) => setNewHolidayDate(e.target.value)}
                  className="sm:col-span-4 min-h-[42px] px-3 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-xs font-numeric text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                />
                <input
                  type="text"
                  value={newHolidayTitle}
                  onChange={(e) => setNewHolidayTitle(e.target.value)}
                  placeholder="سبب العطلة (مثال: وقفة العيد)"
                  className="sm:col-span-5 min-h-[42px] px-3 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-xs text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                />
                <button
                  type="button"
                  onClick={handleAddHoliday}
                  className="sm:col-span-3 min-h-[42px] px-3 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة</span>
                </button>
              </div>

              {draftSettings.holidays.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 py-6 text-center rounded-xl border border-dashed border-zinc-200 dark:border-white/[0.08]">
                  مفيش عطلات رسمية مضافة حالياً
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {draftSettings.holidays.map((h) => (
                    <div
                      key={h.date}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200/80 dark:border-white/[0.06]"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                          {h.title || 'عطلة رسمية'}
                        </p>
                        <p className="text-[11px] font-numeric text-zinc-500 dark:text-zinc-400">
                          {formatAppointmentDate(h.date)} ({h.date})
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveHoliday(h.date)}
                        className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        aria-label="حذف العطلة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={savingSettings}
              onClick={() => void handlePersistSettings()}
              className="w-full min-h-[46px] rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'جاري حفظ المواعيد...' : 'حفظ مواعيد العمل والعطلات'}</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: PER-STAFF LEAVES */}
      {subTab === 'leaves' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Add Staff Leave Form */}
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-5 sm:p-6 space-y-4 h-fit">
            <div>
              <h2 className="text-base font-bold text-zinc-950 dark:text-white flex items-center gap-2">
                <UserMinus className="w-4 h-4 text-[#FF5A1F]" />
                <span>تسجيل إجازة لموظف / حلاق</span>
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                خلال أيام الإجازة، العميل مش هيقدر يحجز عند الحلاق ده تلقائياً.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                اختر الموظف / الحلاق
              </label>
              <select
                value={leaveStaffId}
                onChange={(e) => setLeaveStaffId(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-sm text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
              >
                {staff.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} — {st.role}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  من يوم
                </label>
                <input
                  type="date"
                  value={leaveStartDate}
                  onChange={(e) => setLeaveStartDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-xs font-numeric text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  إلى يوم (اختياري)
                </label>
                <input
                  type="date"
                  value={leaveEndDate}
                  min={leaveStartDate || undefined}
                  onChange={(e) => setLeaveEndDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-xs font-numeric text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                ملاحظة / سبب الإجازة (اختياري)
              </label>
              <input
                type="text"
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                maxLength={120}
                placeholder="مثال: إجازة سنوية أو راحة أسبوعية"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-xs text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
              />
            </div>

            <button
              type="button"
              onClick={handleAddStaffLeave}
              className="w-full min-h-[42px] rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة لقائمة الإجازات</span>
            </button>
          </div>

          {/* Registered Staff Leaves List + Save */}
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-5 sm:p-6 space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                    جدول إجازات الموظفين ({draftSettings.staffLeaves.length})
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    اضغط «حفظ ومزامنة الإجازات» لتفعيل التغييرات في قاعدة البيانات وشاشة الحجز.
                  </p>
                </div>
              </div>

              {draftSettings.staffLeaves.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-zinc-200 dark:border-white/[0.08] rounded-2xl space-y-1.5">
                  <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
                  <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                    كل الحلاقين متاحين حالياً
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    مفيش إجازات مسجلة لأي موظف دلوقتي.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto">
                  {draftSettings.staffLeaves.map((leave, idx) => {
                    const barber = staff.find(
                      (s) => s.id === leave.staffId || s.name === leave.staffId,
                    );
                    const sameDay = !leave.endDate || leave.endDate === leave.startDate;
                    return (
                      <div
                        key={`${leave.staffId}_${leave.startDate}_${idx}`}
                        className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200/80 dark:border-white/[0.06]"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-zinc-950 dark:text-white truncate">
                            {barber ? barber.name : leave.staffId}
                          </p>
                          <p className="text-xs font-numeric text-[#EA4E15] dark:text-[#FF5A1F] mt-0.5">
                            {sameDay
                              ? formatAppointmentDate(leave.startDate)
                              : `من ${formatAppointmentDate(leave.startDate)} إلى ${formatAppointmentDate(leave.endDate || leave.startDate)}`}
                          </p>
                          {leave.reason && (
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                              {leave.reason}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveStaffLeave(idx)}
                          className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
                          aria-label="حذف الإجازة"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={savingSettings}
              onClick={() => void handlePersistSettings()}
              className="w-full min-h-[46px] rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'جاري الحفظ...' : 'حفظ ومزامنة إجازات الموظفين'}</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 4: BIDIRECTIONAL SUPABASE & LOCAL CASHIER POS SYNC CENTER */}
      {subTab === 'sync' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-zinc-950 dark:text-white flex items-center gap-2">
                <Database className="w-4 h-4 text-[#FF5A1F]" />
                <span>مركز المزامنة ثنائية الاتجاه (الكاشير ⇄ السيرفر ⇄ Supabase)</span>
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                آخر مزامنة للوحة: <strong className="font-numeric text-zinc-800 dark:text-zinc-200">{lastSyncTime}</strong>
                {syncStatus?.checkedAt ? ` · سرعة الاستجابة: ${syncStatus.latencyMs} مللي ثانية` : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={loadingSyncStatus}
                onClick={() => void loadSyncDiagnostics()}
                className="min-h-[42px] px-4 rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-zinc-50 dark:bg-[#10131A] hover:border-[#FF5A1F]/60 text-zinc-900 dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingSyncStatus ? 'animate-spin' : ''}`} />
                <span>فحص الاتصال</span>
              </button>

              <button
                type="button"
                disabled={runningBidirectionalSync}
                onClick={() => void handleBidirectionalSync()}
                className="min-h-[42px] px-5 rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <UploadCloud className={`w-4 h-4 ${runningBidirectionalSync ? 'animate-pulse' : ''}`} />
                <span>
                  {runningBidirectionalSync
                    ? 'جاري المزامنة الكاملة...'
                    : 'مزامنة كاملة بين الكاشير والسحابة'}
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Cloud Supabase Status Card */}
            <div className="rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#FF5A1F]" />
                  <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
                    قاعدة البيانات السحابية (Supabase)
                  </h3>
                </div>
                <span
                  className={`text-xs font-bold ${
                    syncStatus?.reachable
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : syncStatus
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-zinc-400'
                  }`}
                >
                  {loadingSyncStatus
                    ? 'جاري الفحص...'
                    : syncStatus?.reachable
                      ? 'متصل ونشط'
                      : syncStatus?.configured
                        ? 'غير متاح مؤقتاً'
                        : 'غير مهيأ'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                {[
                  { label: 'الفروع', value: syncStatus?.counts.branches ?? 0 },
                  { label: 'فريق الحلاقين', value: syncStatus?.counts.staff ?? staff.length },
                  { label: 'الفواتير', value: syncStatus?.counts.invoices ?? 0 },
                  { label: 'الحجوزات', value: syncStatus?.counts.reservations ?? 0 },
                  { label: 'العروض النشطة', value: syncStatus?.counts.promotions ?? promotions.length },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200/80 dark:border-white/[0.06] p-3"
                  >
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{stat.label}</p>
                    <p className="font-numeric text-lg font-extrabold text-zinc-950 dark:text-white mt-0.5">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Local Cashier POS Snapshot Card */}
            <div className="rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-sky-500" />
                  <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
                    جهاز الكاشير المحلي (POS appState)
                  </h3>
                </div>
                <span
                  className={`text-xs font-bold ${
                    localPosSnapshot.hasLocalPos
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {localPosSnapshot.hasLocalPos ? 'تم اكتشاف بيانات محلية' : 'يعمل عبر السحابة مباشرة'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                {[
                  { label: 'فواتير محلية', value: localPosSnapshot.invoices.length },
                  { label: 'حجوزات محلية', value: localPosSnapshot.reservations.length },
                  { label: 'أصناف مخزن محلية', value: localPosSnapshot.items.length },
                  { label: 'فروع محلية', value: localPosSnapshot.branches.length },
                  { label: 'حلاقين محليين', value: localPosSnapshot.staff.length },
                  { label: 'عملاء محليين', value: localPosSnapshot.customers.length },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200/80 dark:border-white/[0.06] p-3"
                  >
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{stat.label}</p>
                    <p className="font-numeric text-lg font-extrabold text-zinc-950 dark:text-white mt-0.5">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                الضغط على «مزامنة كاملة» بيرفع أي حجوزات أو تعديلات مخزن محلية على جهاز الكاشير إلى Supabase،
                وبيجلب أحدث القرارات والفواتير من السيرفر فوراً لجميع الأجهزة.
              </p>
            </div>
          </div>
        </div>
      )}
        </motion.div>
      </AnimatePresence>

      {/* Delete Confirmation Modal Portaled to Body */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {confirmDeletePromo && (
              <motion.div
                key={`confirm-delete-promo-${confirmDeletePromo.id}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                style={{ zIndex: 99999 }}
                className="fixed inset-0 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overscroll-contain"
                onClick={() => setConfirmDeletePromo(null)}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 12 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                  className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0B0D12] border border-zinc-200 dark:border-white/[0.1] p-5 sm:p-6 shadow-2xl text-right space-y-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-6 h-6 stroke-[2.2]" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-zinc-950 dark:text-white">
                        تأكيد حذف العرض أو الإعلان
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        الإجراء ده لا يمكن التراجع عنه
                      </p>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-900/40 text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed">
                    هل أنت متأكد من حذف «<span className="font-bold text-rose-600 dark:text-rose-400">{confirmDeletePromo.title}</span>» نهائياً من النظام؟
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <button
                      type="button"
                      disabled={deletingPromoId === confirmDeletePromo.id}
                      onClick={() => void handleConfirmDelete()}
                      className="min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-md shadow-rose-600/25"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>{deletingPromoId === confirmDeletePromo.id ? 'جاري الحذف...' : 'نعم، احذف نهائياً'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePromo(null)}
                      className="min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#171B26] text-zinc-700 dark:text-zinc-200 text-xs font-bold hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      إلغاء التراجع
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Promotion Renewal Modal Portaled to Body */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {renewingPromo && (
              <motion.div
                key={`renew-promo-${renewingPromo.id}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                style={{ zIndex: 99999 }}
                className="fixed inset-0 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overscroll-contain"
                onClick={() => setRenewingPromo(null)}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 12 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                  className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0B0D12] border border-zinc-200 dark:border-white/[0.1] p-5 sm:p-6 shadow-2xl text-right space-y-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-white/[0.08]">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-[#FF5A1F]/15 text-[#FF5A1F] flex items-center justify-center shrink-0">
                        <CalendarPlus className="w-6 h-6 stroke-[2.2]" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-zinc-950 dark:text-white">
                          تجديد وتمديد فترة العرض
                        </h3>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          حدد تاريخ الانتهاء الجديد لإعادة نشر العرض للعملاء فوراً
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRenewingPromo(null)}
                      className="min-w-[36px] min-h-[36px] rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                      aria-label="إغلاق"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200/80 dark:border-white/[0.06] space-y-1">
                    <p className="text-xs text-zinc-400">العرض المُراد تجديده:</p>
                    <p className="text-sm font-bold text-zinc-900 dark:text-white">{renewingPromo.title}</p>
                    <p className="text-xs text-zinc-500 line-clamp-1">{renewingPromo.body}</p>
                  </div>

                  <div className="space-y-3">
                    <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                      خيارات تمديد سريعة من تاريخ اليوم:
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        { label: '+ أسبوع', days: 7 },
                        { label: '+ أسبوعين', days: 14 },
                        { label: '+ شهر', days: 30 },
                        { label: '+ 3 شهور', days: 90 },
                      ].map((preset) => (
                        <button
                          key={preset.days}
                          type="button"
                          onClick={() => handleApplyPresetDays(preset.days)}
                          className="min-h-[38px] px-2 rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-zinc-50 dark:bg-white/[0.04] hover:bg-orange-50 dark:hover:bg-orange-950/20 hover:border-[#FF5A1F] text-xs font-bold text-zinc-800 dark:text-zinc-200 hover:text-[#FF5A1F] transition-colors cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                        أو حدد تاريخ انتهاء مخصص:
                      </label>
                      <input
                        type="date"
                        min={todayDateStr}
                        value={renewExpiresAt}
                        onChange={(e) => setRenewExpiresAt(e.target.value)}
                        className="w-full h-11 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.08] px-3.5 font-numeric text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-zinc-200 dark:border-white/[0.08]">
                    <button
                      type="button"
                      disabled={renewSaving}
                      onClick={() => void handleConfirmRenew()}
                      className="min-h-[44px] rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md shadow-[#FF5A1F]/25"
                    >
                      <Check className="w-4 h-4 stroke-[2.5]" />
                      <span>{renewSaving ? 'جاري التجديد...' : 'تأكيد وتجديد العرض'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenewingPromo(null)}
                      className="min-h-[44px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#171B26] text-zinc-700 dark:text-zinc-200 text-xs font-bold hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};
