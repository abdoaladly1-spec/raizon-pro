import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MapPin,
  Clock,
  Scissors,
  Sparkles,
  Star,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Phone,
  Search,
  RefreshCw,
  Copy,
  User as UserIcon,
  FileText,
  MessageCircle,
  CalendarX2,
  RotateCcw,
  AlertCircle,
  XCircle,
  Hourglass,
  Database,
  Send,
  ShieldCheck,
  Ban,
  Sun,
  ArrowLeft,
  Moon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  Branch,
  Reservation,
  SalonBookingSettings,
  StaffMember,
  User,
} from '../types';
import {
  cancelCustomerReservationOnServer,
  createDatabaseBooking,
  decideReservationOnServer,
  fetchAdminReservationsFromServer,
  fetchSlotAvailability,
  lookupCustomerBookingsFromServer,
  mergeReservationLists,
  POS_SYNC_CHANNEL_NAME,
  readLocalCashierState,
} from '../lib/supabase';
import {
  AR_MONTHS_SHORT,
  AR_WEEKDAYS_SHORT,
  formatAppointmentDate,
  formatAppointmentTime,
  formatArabicFullDate,
  localDateKey,
  playChime,
} from '../lib/formatters';
import {
  getCustomerCode,
  isAuthorizedStaffRole,
  sanitizeTelHref,
} from '../lib/security';
import {
  clearBookingCustomerCookie,
  loadBookingCustomerCookie,
  saveBookingCustomerCookie,
} from '../lib/cookies';

interface BookingViewProps {
  user: User | null;
  onRequestAuth?: (mode?: 'login' | 'register') => void;
  salonName?: string;
  preselectedBranchId?: string;
  branchSelectNonce?: number;
  branches: Branch[];
  staff: StaffMember[];
  settings: SalonBookingSettings;
  serverReservations?: Reservation[];
  initialSubTab?: 'new' | 'inquire';
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
  onBookingCreated: (reservation: Reservation) => void;
  onReservationUpdated?: (reservation: Reservation) => void;
  onDecideReservation?: (
    reservation: Reservation,
    decision: 'confirmed' | 'rejected',
    reason?: string,
  ) => Promise<Reservation | null>;
}

type InquiryFilter = 'all' | 'pending' | 'confirmed' | 'rejected' | 'today';

interface GeneratedSlot {
  raw24: string;
  label: string;
  isEvening: boolean;
}

function parseTimeToMinutes(hhmm: string, fallback: number): number {
  if (!hhmm) return fallback;
  const s = String(hhmm)
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .trim()
    .toLowerCase();

  const isPM = s.includes('pm') || s.includes('م') || s.includes('مساء');
  const isAM = s.includes('am') || s.includes('ص') || s.includes('صباح');

  const match = s.match(/(\d{1,2}):(\d{2})/);
  if (!match) return fallback;

  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (isNaN(h) || isNaN(m)) return fallback;

  if (isPM && h < 12) {
    h += 12;
  } else if (isAM && h === 12) {
    h = 0;
  }

  return (h % 24) * 60 + m;
}

function formatSlotLabel(totalMinutes: number): string {
  const h24 = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  const isPM = h24 >= 12;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${isPM ? 'م' : 'ص'}`;
}

function generateTimeSlots(settings: SalonBookingSettings): GeneratedSlot[] {
  const startMin = parseTimeToMinutes(settings.workingHours?.startTime, 10 * 60);
  const endMin = parseTimeToMinutes(settings.workingHours?.endTime, 23 * 60 + 30);
  const step = Math.max(15, Number(settings.workingHours?.slotDurationMinutes) || 30);

  const slots: GeneratedSlot[] = [];
  for (let mins = startMin; mins <= endMin; mins += step) {
    const h24 = Math.floor(mins / 60) % 24;
    const m = mins % 60;
    slots.push({
      raw24: `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
      label: formatSlotLabel(mins),
      isEvening: h24 >= 17,
    });
  }
  return slots;
}

function getBookingCode(resId: string): string {
  const digits = String(resId || '').replace(/\D/g, '');
  const tail = digits.slice(-5) || '10001';
  return `#BK-${tail.padStart(5, '0')}`;
}

function normalizeEgyptPhoneForWa(phone?: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '201026695879';
  if (digits.startsWith('0')) return `2${digits}`;
  if (digits.startsWith('20')) return digits;
  return `20${digits}`;
}

function normalizeArabicDigits(value: string): string {
  return String(value || '').replace(/[٠-٩]/g, (d) =>
    String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)),
  );
}

function validateTripleName(rawName: string): {
  valid: boolean;
  cleanName: string;
  wordCount: number;
  error?: string;
} {
  const cleanName = String(rawName || '').trim().replace(/\s+/g, ' ');
  if (!cleanName) {
    return { valid: false, cleanName: '', wordCount: 0, error: 'لازم تكتب اسمك ثلاثي بالكامل' };
  }
  if (/[\d٠-٩]/.test(cleanName)) {
    return {
      valid: false,
      cleanName,
      wordCount: cleanName.split(' ').filter(Boolean).length,
      error: 'الاسم مينفعش يكون فيه أرقام',
    };
  }
  const parts = cleanName.split(' ').filter(Boolean);
  const validParts = parts.filter((part) => /^[\u0621-\u064A\u0671a-zA-Z]{2,}$/.test(part));
  if (parts.length !== validParts.length) {
    return {
      valid: false,
      cleanName,
      wordCount: validParts.length,
      error: 'كل جزء في الاسم لازم يكون حروف فقط وحرفين على الأقل',
    };
  }
  if (validParts.length < 3) {
    return {
      valid: false,
      cleanName,
      wordCount: validParts.length,
      error: `الاسم لازم يكون ثلاثي على الأقل (دلوقتي ${validParts.length} من 3 أسماء)`,
    };
  }
  return { valid: true, cleanName, wordCount: validParts.length };
}

function validateEgyptPhone(rawPhone: string): {
  valid: boolean;
  cleanPhone: string;
  error?: string;
} {
  const cleanPhone = normalizeArabicDigits(rawPhone).replace(/[^0-9]/g, '');
  if (!cleanPhone) {
    return { valid: false, cleanPhone: '', error: 'لازم تكتب رقم الموبايل' };
  }
  if (!cleanPhone.startsWith('01')) {
    return {
      valid: false,
      cleanPhone,
      error: 'رقم الموبايل لازم يبدأ بـ 01',
    };
  }
  if (cleanPhone.length !== 11) {
    return {
      valid: false,
      cleanPhone,
      error: `رقم الموبايل لازم يكون 11 رقم بالظبط (دلوقتي ${cleanPhone.length} من 11)`,
    };
  }
  return { valid: true, cleanPhone };
}

export const BookingView: React.FC<BookingViewProps> = ({
  user,
  onRequestAuth,
  salonName,
  preselectedBranchId,
  branchSelectNonce = 0,
  branches,
  staff,
  settings,
  serverReservations,
  initialSubTab = 'new',
  onNotify,
  onBookingCreated,
  onReservationUpdated,
  onDecideReservation,
}) => {
  const isManager = isAuthorizedStaffRole(user?.role);
  const isLoggedCustomer = Boolean(user && !isManager);

  const [subTab, setSubTab] = useState<'new' | 'inquire'>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Load saved customer name & phone from browser cookies on mount
  const savedCookie = useMemo(() => loadBookingCustomerCookie(), []);

  // Appointment-only Wizard State (1: Branch, 2: Barber, 3: Date & Time, 4: Confirm & DB Sync, 5: Live Result)
  // All selections start empty until the user explicitly chooses each item.
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [selectedBranchId, setSelectedBranchId] = useState<string>(() =>
    preselectedBranchId && branches.some((b) => b.id === preselectedBranchId)
      ? preselectedBranchId
      : '',
  );

  useEffect(() => {
    if (branchSelectNonce > 0 && preselectedBranchId && branches.some((b) => b.id === preselectedBranchId)) {
      setSelectedBranchId(preselectedBranchId);
      setSubTab('new');
      setConfirmedBooking(null);
      setStep(2);
    }
  }, [branchSelectNonce, preselectedBranchId, branches]);

  const [selectedStaffId, setSelectedStaffId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [timePeriod, setTimePeriod] = useState<'day' | 'night'>('night');
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [loadingSlots, setLoadingSlots] = useState<boolean>(false);
  const [customerName, setCustomerName] = useState<string>(() =>
    isLoggedCustomer && user?.name ? user.name : savedCookie.name || '',
  );
  const [customerPhone, setCustomerPhone] = useState<string>(() =>
    isLoggedCustomer && user?.phone ? user.phone : savedCookie.phone || '',
  );
  const [hasCookieIdentity, setHasCookieIdentity] = useState<boolean>(
    Boolean(savedCookie.name || savedCookie.phone),
  );
  const [notes, setNotes] = useState<string>('');
  const [formSubmittedAttempt, setFormSubmittedAttempt] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<Reservation | null>(null);
  const [confirmedBranch, setConfirmedBranch] = useState<Branch | null>(null);
  const [checkingLiveStatus, setCheckingLiveStatus] = useState(false);

  // Automatically sync verified name & phone for logged-in customer accounts
  useEffect(() => {
    if (!isLoggedCustomer || !user) return;
    if (user.name) setCustomerName(user.name);
    if (user.phone) setCustomerPhone(user.phone);
  }, [isLoggedCustomer, user]);

  const nameValidation = useMemo(() => validateTripleName(customerName), [customerName]);
  const phoneValidation = useMemo(() => validateEgyptPhone(customerPhone), [customerPhone]);
  const isAccountPhoneLocked = Boolean(
    isLoggedCustomer && user?.phone && validateEgyptPhone(user.phone).valid,
  );
  const isAccountNameLocked = Boolean(
    isLoggedCustomer && user?.name && validateTripleName(user.name).valid,
  );

  useEffect(() => {
    if (selectedBranchId && branches.length > 0 && !branches.some((b) => b.id === selectedBranchId)) {
      setSelectedBranchId('');
    }
  }, [branches, selectedBranchId]);

  const selectedBranch = useMemo(
    () => (selectedBranchId ? branches.find((b) => b.id === selectedBranchId) : undefined),
    [branches, selectedBranchId],
  );

  const branchStaff = useMemo(() => {
    if (!selectedBranch) return staff;
    const filtered = staff.filter(
      (st) =>
        !st.branchIds ||
        st.branchIds.length === 0 ||
        st.branchIds.includes('all') ||
        st.branchIds.includes(selectedBranch.id),
    );
    return filtered.length > 0 ? filtered : staff;
  }, [staff, selectedBranch]);

  useEffect(() => {
    if (selectedStaffId && !branchStaff.some((s) => s.id === selectedStaffId)) {
      setSelectedStaffId('');
    }
  }, [branchStaff, selectedStaffId]);

  const isStaffOnLeave = useCallback(
    (staffId: string, checkDate: string): boolean => {
      if (!checkDate) return false;
      const leaves = settings.staffLeaves || [];
      return leaves.some((lv) => {
        if (String(lv.staffId) !== String(staffId)) return false;
        const start = lv.startDate || '';
        const end = lv.endDate || start;
        return checkDate >= start && checkDate <= end;
      });
    },
    [settings.staffLeaves],
  );

  const selectedStaff = useMemo(
    () => (selectedStaffId ? branchStaff.find((s) => s.id === selectedStaffId) : undefined),
    [branchStaff, selectedStaffId],
  );

  const calendarDays = useMemo(() => {
    const offDays = settings.weeklyOffDays || [];
    const holidays = new Set((settings.holidays || []).map((h) => h.date));
    const list: Array<{
      iso: string;
      weekday: string;
      dayNum: number;
      monthLabel: string;
      isToday: boolean;
      isOff: boolean;
      offReason?: string;
    }> = [];

    const now = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() + i);
      const iso = localDateKey(d);
      const isWeeklyOff = offDays.includes(d.getDay());
      const holidayObj = (settings.holidays || []).find((h) => h.date === iso);
      const isOff = isWeeklyOff || holidays.has(iso);
      list.push({
        iso,
        weekday: AR_WEEKDAYS_SHORT[d.getDay()],
        dayNum: d.getDate(),
        monthLabel: AR_MONTHS_SHORT[d.getMonth()],
        isToday: i === 0,
        isOff,
        offReason: holidayObj?.title || (isWeeklyOff ? 'إجازة أسبوعية' : undefined),
      });
    }
    return list;
  }, [settings.weeklyOffDays, settings.holidays]);

  useEffect(() => {
    if (!selectedDate) return;
    const current = calendarDays.find((d) => d.iso === selectedDate);
    if (!current || current.isOff) {
      setSelectedDate('');
    }
  }, [calendarDays, selectedDate]);

  const timeSlots = useMemo(() => generateTimeSlots(settings), [settings]);
  const afternoonSlots = useMemo(() => timeSlots.filter((s) => !s.isEvening), [timeSlots]);
  const eveningSlots = useMemo(() => timeSlots.filter((s) => s.isEvening), [timeSlots]);

  // Real-time slot availability check (prevents double-booking in Supabase / Cashier POS)
  useEffect(() => {
    if (!selectedDate || !selectedBranch?.id || subTab !== 'new') {
      setBookedSlots([]);
      return;
    }
    let active = true;
    setLoadingSlots(true);
    void (async () => {
      try {
        const res = await fetchSlotAvailability({
          date: selectedDate,
          branchId: selectedBranch.id,
          staffName: selectedStaff?.name || '',
          staffId: selectedStaff?.id || '',
        });
        if (!active) return;
        setBookedSlots(res.ok && Array.isArray(res.data?.bookedSlots) ? res.data.bookedSlots : []);
      } finally {
        if (active) setLoadingSlots(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedDate, selectedBranch?.id, selectedStaff?.name, selectedStaff?.id, subTab]);

  const isSlotPastToday = useCallback(
    (raw24: string): boolean => {
      const now = new Date();
      if (selectedDate !== localDateKey(now)) return false;
      const slotMins = parseTimeToMinutes(raw24, -1);
      if (slotMins < 0) return false;
      const nowMins = now.getHours() * 60 + now.getMinutes() + 10;
      return slotMins <= nowMins;
    },
    [selectedDate],
  );

  const isSlotBooked = useCallback(
    (slot: GeneratedSlot): boolean => {
      if (bookedSlots.length === 0) return false;
      const slotMins = parseTimeToMinutes(slot.raw24, -1);
      const norm = (v: string) => v.trim().toLowerCase().replace(/\s+/g, ' ');
      const targetLabel = norm(slot.label);
      const target24 = norm(slot.raw24);

      return bookedSlots.some((b) => {
        // Direct minutes comparison (100% immune to AM/PM/م/ص formats)
        if (b.startsWith('minutes_')) {
          const m = parseInt(b.replace('minutes_', ''), 10);
          return slotMins !== -1 && m === slotMins;
        }
        const bMins = parseTimeToMinutes(b, -1);
        if (slotMins !== -1 && bMins !== -1 && slotMins === bMins) {
          return true;
        }
        const bn = norm(b);
        return bn === targetLabel || bn === target24;
      });
    },
    [bookedSlots],
  );

  // Automatically clear selectedTime if it becomes booked or past
  useEffect(() => {
    if (!selectedTime) return;
    const matched = timeSlots.find((s) => s.label === selectedTime);
    if (matched && (isSlotPastToday(matched.raw24) || isSlotBooked(matched))) {
      setSelectedTime('');
    }
  }, [selectedTime, timeSlots, isSlotPastToday, isSlotBooked]);

  // Check if daytime slots are exhausted or already in the past
  const isDayFinished = useMemo(() => {
    if (!selectedDate || afternoonSlots.length === 0) return true;
    return afternoonSlots.every((s) => isSlotPastToday(s.raw24) || isSlotBooked(s));
  }, [selectedDate, afternoonSlots, isSlotPastToday, isSlotBooked]);

  // Check if evening slots are exhausted or already in the past
  const isNightFinished = useMemo(() => {
    if (!selectedDate || eveningSlots.length === 0) return true;
    return eveningSlots.every((s) => isSlotPastToday(s.raw24) || isSlotBooked(s));
  }, [selectedDate, eveningSlots, isSlotPastToday, isSlotBooked]);

  // When daytime slots are finished, automatically transition to night slots
  useEffect(() => {
    if (isDayFinished && !isNightFinished) {
      setTimePeriod('night');
    }
  }, [isDayFinished, isNightFinished]);

  const handleClearSavedCookie = () => {
    clearBookingCustomerCookie();
    setCustomerName('');
    setCustomerPhone('');
    setHasCookieIdentity(false);
    setFormSubmittedAttempt(false);
    onNotify('مسحنا البيانات المحفوظة، تقدر تكتب اسم ثلاثي ورقم جداد', 'info');
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormSubmittedAttempt(true);

    if (!user) {
      onNotify('عفواً، الحجز متاح لأصحاب الحسابات المسجلة فقط. يرجى تسجيل الدخول أو إنشاء حساب أولاً', 'error');
      onRequestAuth?.('login');
      return;
    }

    const nameCheck = validateTripleName(customerName);
    const phoneCheck = validateEgyptPhone(customerPhone);

    if (!selectedBranch) {
      onNotify('اختار الفرع الأول', 'warning');
      setStep(1);
      return;
    }
    if (!selectedStaff) {
      onNotify('اختار الحلاق الأول', 'warning');
      setStep(2);
      return;
    }
    if (!selectedDate || !selectedTime) {
      onNotify('اختار اليوم والمعاد المناسبين ليك الأول', 'warning');
      setStep(3);
      return;
    }
    if (!nameCheck.valid) {
      onNotify(nameCheck.error || 'لازم تكتب الاسم ثلاثي بالكامل (مثال: أحمد محمد علي)', 'warning');
      return;
    }
    if (!phoneCheck.valid) {
      onNotify(phoneCheck.error || 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01', 'warning');
      return;
    }

    const cleanName = nameCheck.cleanName;
    const cleanPhone = phoneCheck.cleanPhone;

    setSubmitting(true);
    try {
      // 1. Save validated customer triple name & 11-digit phone in browser Cookies
      setCustomerName(cleanName);
      setCustomerPhone(cleanPhone);
      saveBookingCustomerCookie(cleanName, cleanPhone);
      setHasCookieIdentity(true);

      const customerCode = getCustomerCode({
        phone: cleanPhone,
        name: cleanName,
      });

      // 2. إرسال الحجز مباشرة لقاعدة البيانات وسوبابيز ومزامنته فورياً مع سيستم الكاشير
      const res = await createDatabaseBooking({
        customer_id: customerCode,
        customer_name: cleanName,
        phone: cleanPhone,
        date: selectedDate,
        time: selectedTime,
        staff_id: selectedStaff.id,
        staffId: selectedStaff.id,
        staff_name: selectedStaff.name,
        staffName: selectedStaff.name,
        branch_id: selectedBranch.id,
        branch_name: selectedBranch.name,
        notes: notes.trim() || null,
      });

      if (!res.ok || !res.data?.reservation) {
        onNotify(res.error || 'تعذر إرسال الحجز، تأكد من الاتصال وحاول مرة أخرى', 'error');
        return;
      }

      const reservation = res.data.reservation;
      playChime('success');
      setConfirmedBooking(reservation);
      setConfirmedBranch(selectedBranch);
      setFormSubmittedAttempt(false);
      onBookingCreated(reservation);
      setStep(5);
      onNotify('تم إرسال طلب الحجز بنجاح ومزامنته فوراً مع سيستم الكاشير وقاعدة البيانات!', 'success');
    } catch {
      onNotify('حدث خطأ غير متوقع أثناء إرسال الحجز، حاول ثانية', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Live status check for the customer's newly submitted booking (Step 5)
  const checkActiveBookingStatus = useCallback(
    async (silent = true) => {
      if (!confirmedBooking) return;
      if (!silent) setCheckingLiveStatus(true);
      try {
        const res = await lookupCustomerBookingsFromServer({
          id: confirmedBooking.id,
          phone: confirmedBooking.phone,
        });
        const latest = res.ok
          ? res.data?.reservations.find((r) => r.id === confirmedBooking.id)
          : null;
        if (
          latest &&
          (latest.status !== confirmedBooking.status ||
            latest.decision_reason !== confirmedBooking.decision_reason)
        ) {
          setConfirmedBooking(latest);
          if (latest.status === 'confirmed') {
            playChime('success');
            onNotify('مبروك! تم قبول وتأكيد حجزك من الكاشير', 'success');
          } else if (latest.status === 'rejected' || latest.status === 'cancelled') {
            playChime('alert');
            onNotify('تم تحديث حالة طلبك: نعتذر، تم رفض الحجز', 'warning');
          }
        }
      } finally {
        if (!silent) setCheckingLiveStatus(false);
      }
    },
    [confirmedBooking, onNotify],
  );

  useEffect(() => {
    if (step !== 5 || !confirmedBooking || confirmedBooking.status !== 'pending') return;

    const intervalId = window.setInterval(() => {
      if (document.hidden) return;
      void checkActiveBookingStatus(true);
    }, 15_000);

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'appState' || e.key === 'raizon_local_reservations') {
        void checkActiveBookingStatus(true);
      }
    };
    window.addEventListener('storage', onStorage);

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(POS_SYNC_CHANNEL_NAME);
        channel.onmessage = () => {
          void checkActiveBookingStatus(true);
        };
      }
    } catch {
      // ignore BroadcastChannel restrictions
    }

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('storage', onStorage);
      if (channel) channel.close();
    };
  }, [step, confirmedBooking, checkActiveBookingStatus]);

  const resetWizard = () => {
    setConfirmedBooking(null);
    setConfirmedBranch(null);
    setSelectedBranchId('');
    setSelectedStaffId('');
    setSelectedDate('');
    setSelectedTime('');
    setNotes('');
    setStep(1);
  };

  // --- Inquiry & Cashier Approval Sub-Tab State (Database + Local Cashier Synced) ---
  const [searchPhone, setSearchPhone] = useState<string>(() =>
    !isManager ? user?.phone || savedCookie.phone || '' : '',
  );
  const [inquiryFilter, setInquiryFilter] = useState<InquiryFilter>(isManager ? 'pending' : 'all');
  const [reservations, setReservations] = useState<Reservation[]>(() => serverReservations || []);
  const [loadingInquiry, setLoadingInquiry] = useState(false);
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [decidingId, setDecidingId] = useState<string | null>(null);

  useEffect(() => {
    if (isLoggedCustomer && user?.phone && !searchPhone) {
      setSearchPhone(user.phone);
    }
  }, [isLoggedCustomer, user?.phone, searchPhone]);

  useEffect(() => {
    if (Array.isArray(serverReservations)) {
      setReservations((prev) =>
        isManager
          ? mergeReservationLists(prev, serverReservations)
          : mergeReservationLists(serverReservations, prev),
      );
    }
  }, [isManager, serverReservations]);

  const handleCancelPendingBooking = async (resItem: Reservation) => {
    if (isManager || resItem.status !== 'pending') return;
    setCancellingId(resItem.id);
    try {
      const apiRes = await cancelCustomerReservationOnServer(resItem.id, resItem.phone);
      if (!apiRes.ok || !apiRes.data?.reservation) {
        onNotify(apiRes.error || 'تعذر إلغاء طلب الحجز حالياً', 'error');
        return;
      }
      const updated = apiRes.data.reservation;
      setReservations((prev) => mergeReservationLists(prev, [updated]));
      if (confirmedBooking && confirmedBooking.id === updated.id) {
        setConfirmedBooking(updated);
      }
      onReservationUpdated?.(updated);
      playChime('alert');
      onNotify('تم إلغاء طلب الحجز بنجاح وتحديث جدول المواعيد', 'info');
    } finally {
      setCancellingId(null);
    }
  };

  const readLocalDeviceReservations = useCallback((): Reservation[] => {
    const localList: Reservation[] = [];
    try {
      const localRaw = localStorage.getItem('raizon_local_reservations');
      const parsed: Reservation[] = localRaw ? JSON.parse(localRaw) : [];
      if (Array.isArray(parsed)) localList.push(...parsed);
    } catch {
      // ignore
    }
    const localPos = readLocalCashierState();
    return mergeReservationLists(localList, localPos.reservations);
  }, []);

  const loadReservations = useCallback(async () => {
    setLoadingInquiry(true);
    try {
      const localMerged = readLocalDeviceReservations();

      if (isManager) {
        const apiRes = await fetchAdminReservationsFromServer();
        const remoteList = apiRes.ok && Array.isArray(apiRes.data?.reservations) ? apiRes.data.reservations : [];
        setReservations(mergeReservationLists(localMerged, serverReservations || [], remoteList));
      } else {
        const cleanLookupPhone = validateEgyptPhone(
          user?.phone || searchPhone || savedCookie.phone || '',
        );
        let remoteList: Reservation[] = [];
        if (cleanLookupPhone.valid) {
          const apiRes = await lookupCustomerBookingsFromServer({ phone: cleanLookupPhone.cleanPhone });
          if (apiRes.ok && Array.isArray(apiRes.data?.reservations)) {
            remoteList = apiRes.data.reservations;
          }
        }
        const combined = mergeReservationLists(serverReservations || [], localMerged, remoteList);
        const scoped = cleanLookupPhone.valid
          ? combined.filter((r) => r.phone === cleanLookupPhone.cleanPhone)
          : combined;
        setReservations(scoped);
      }
    } finally {
      setLoadingInquiry(false);
    }
  }, [isManager, readLocalDeviceReservations, searchPhone, savedCookie.phone, serverReservations, user?.phone]);

  useEffect(() => {
    if (subTab === 'inquire') {
      void loadReservations();
    }
  }, [subTab, loadReservations]);

  useEffect(() => {
    if (subTab !== 'inquire') return;

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'appState' || e.key === 'raizon_local_reservations') {
        void loadReservations();
      }
    };
    window.addEventListener('storage', onStorage);

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(POS_SYNC_CHANNEL_NAME);
        channel.onmessage = () => {
          void loadReservations();
        };
      }
    } catch {
      // ignore
    }

    return () => {
      window.removeEventListener('storage', onStorage);
      if (channel) channel.close();
    };
  }, [subTab, loadReservations]);

  const handleManagerDecision = async (
    resItem: Reservation,
    decision: 'confirmed' | 'rejected',
  ) => {
    if (!isManager) return;
    setDecidingId(resItem.id);
    const reason = (decisionNotes[resItem.id] || '').trim();
    try {
      let updated: Reservation | null = null;
      if (onDecideReservation) {
        updated = await onDecideReservation(resItem, decision, reason);
      } else {
        const apiRes = await decideReservationOnServer(resItem, decision, reason);
        if (apiRes.ok && apiRes.data?.reservation) {
          updated = apiRes.data.reservation;
          playChime(decision === 'confirmed' ? 'success' : 'alert');
          onNotify(
            decision === 'confirmed'
              ? `تم قبول حجز ${resItem.customer_name} وإرسال التأكيد للعميل`
              : `تم رفض حجز ${resItem.customer_name} وإبلاغ العميل بالنتيجة`,
            decision === 'confirmed' ? 'success' : 'warning',
          );
        } else {
          onNotify(apiRes.error || 'تعذر حفظ قرار الحجز حالياً', 'error');
        }
      }

      if (updated) {
        setReservations((prev) => mergeReservationLists(prev, [updated]));
      }
    } finally {
      setDecidingId(null);
    }
  };

  const pendingCount = useMemo(
    () => reservations.filter((r) => r.status === 'pending').length,
    [reservations],
  );

  const filteredReservations = useMemo(() => {
    const q = searchPhone.trim().toLowerCase();
    const todayIso = localDateKey(new Date());

    return reservations.filter((r) => {
      if (inquiryFilter === 'today' && r.date !== todayIso) return false;
      if (inquiryFilter === 'confirmed' && r.status !== 'confirmed') return false;
      if (inquiryFilter === 'pending' && r.status !== 'pending') return false;
      if (inquiryFilter === 'rejected' && r.status !== 'rejected' && r.status !== 'cancelled') {
        return false;
      }

      if (q) {
        const hay = `${r.phone || ''} ${r.customer_name || ''} ${r.branch_name || ''} ${r.staff_name || ''} ${r.booking_code || getBookingCode(r.id)}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [reservations, inquiryFilter, searchPhone]);

  const copyText = (text: string, label: string) => {
    try {
      void navigator.clipboard.writeText(text);
      onNotify(label, 'success');
    } catch {
      onNotify('معرفناش ننسخ النص دلوقتي', 'warning');
    }
  };

  const stepLabels = [
    { num: 1, code: '01', title: 'الفرع' },
    { num: 2, code: '02', title: 'الحلاق' },
    { num: 3, code: '03', title: 'اليوم والساعة' },
    { num: 4, code: '04', title: 'بياناتك' },
  ] as const;

  const easeFlare: [number, number, number, number] = [0.22, 1, 0.36, 1];
  const progressPercent = step >= 5 ? 100 : (step / 4) * 100;

  return (
    <div className="rounded-[28px] border border-zinc-200/90 dark:border-white/[0.08] bg-white dark:bg-[#0B0D11] overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.05)] dark:shadow-[0_24px_70px_rgba(0,0,0,0.5)]">
      {/* Unified Studio Header Bar */}
      <div className="px-5 sm:px-8 py-5 sm:py-6 border-b border-zinc-200/80 dark:border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="flex items-center gap-2 text-xs font-bold text-[#EA4E15] dark:text-[#FF5A1F]">
            <Database className="w-3.5 h-3.5 shrink-0" />
            <span>حجز متزامن مع قاعدة البيانات والكاشير</span>
            <span aria-hidden="true">·</span>
            <span className="text-zinc-500 dark:text-zinc-400 font-medium">
              {salonName || selectedBranch?.name || 'الصالون'}
            </span>
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white">
            {isManager && subTab === 'inquire'
              ? 'إدارة طلبات الحجز والرد بالقبول أو الرفض'
              : 'جهّز معادك وتابع رد الكاشير لحظياً'}
          </h2>
        </div>

        {/* Spring-Animated Segmented Switcher */}
        <div className="inline-flex p-1 rounded-xl bg-zinc-100 dark:bg-[#131720] border border-zinc-200/80 dark:border-white/[0.07] self-start sm:self-auto shrink-0">
          {(
            [
              { id: 'new', label: 'احجز معاد جديد', badge: 0 },
              {
                id: 'inquire',
                label: isManager ? 'طلبات الكاشير' : 'متابعة حالة حجوزاتي',
                badge: isManager ? pendingCount : 0,
              },
            ] as const
          ).map((mode) => {
            const active = subTab === mode.id;
            return (
              <motion.button
                key={mode.id}
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setSubTab(mode.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors min-h-[38px] whitespace-nowrap cursor-pointer inline-flex items-center gap-2 ${
                  active
                    ? 'text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="booking-mode-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 34, mass: 0.8 }}
                    className="absolute inset-0 rounded-lg bg-gradient-to-l from-zinc-950 via-zinc-900 to-zinc-800 dark:from-[#FF5A1F] dark:via-[#EA4E15] dark:to-[#D9480F] shadow-xs"
                  />
                )}
                <span className="relative z-10">{mode.label}</span>
                {mode.badge > 0 && (
                  <span
                    className={`relative z-10 px-1.5 py-0.5 rounded-md text-[11px] font-numeric leading-none ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[#FF5A1F] text-white'
                    }`}
                  >
                    {mode.badge}
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={subTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.17, ease: [0.16, 1, 0.3, 1] }}
        >
      {/* NEW APPOINTMENT STUDIO */}
      {subTab === 'new' && (
        <div>
          {/* Clean Stepper Rail + Animated Flare Ember Progress Track */}
          {step < 5 && (
            <div className="relative border-b border-zinc-200/80 dark:border-white/[0.07] bg-zinc-50/70 dark:bg-[#080A0E]">
              <div className="grid grid-cols-4 px-2 sm:px-6">
                {stepLabels.map((item) => {
                  const isActive = step === item.num;
                  const isDone = step > item.num;
                  return (
                    <button
                      key={item.num}
                      type="button"
                      onClick={() => {
                        if (item.num <= step) setStep(item.num);
                      }}
                      disabled={item.num > step}
                      className={`relative py-3.5 px-2 flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 text-xs font-bold transition-colors ${
                        isActive
                          ? 'text-zinc-950 dark:text-white cursor-pointer'
                          : isDone
                            ? 'text-[#FF5A1F] dark:text-[#FF5A1F] hover:text-[#EA4E15] cursor-pointer'
                            : 'text-zinc-400 dark:text-zinc-600 cursor-not-allowed'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-numeric shrink-0 transition-colors ${
                          isActive
                            ? 'bg-[#FF5A1F] text-white'
                            : isDone
                              ? 'bg-[#FF5A1F]/15 text-[#FF5A1F]'
                              : 'bg-zinc-200/80 dark:bg-white/[0.06] text-zinc-500'
                        }`}
                      >
                        {isDone ? <Check className="w-3.5 h-3.5" /> : item.code}
                      </span>
                      <span className="truncate">{item.title}</span>
                    </button>
                  );
                })}
              </div>

              {/* Continuous Animated Progress Hairline */}
              <div className="h-[2px] w-full bg-zinc-200/60 dark:bg-white/[0.05] overflow-hidden">
                <motion.div
                  animate={{ width: `${progressPercent}%` }}
                  transition={{ type: 'spring', stiffness: 280, damping: 30 }}
                  className="h-full bg-[#FF5A1F]"
                />
              </div>
            </div>
          )}

          {/* Main Booking Flow Canvas */}
          {step < 5 ? (
            <div className="w-full">
              <div className="p-5 sm:p-8 min-w-0 w-full max-w-4xl mx-auto">
                <AnimatePresence mode="wait">
                  {/* STEP 1: Select Branch */}
                  {step === 1 && (
                    <motion.div
                      key="step-1"
                      initial={{ opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -16 }}
                      transition={{ duration: 0.22, ease: easeFlare }}
                      className="space-y-6"
                    >
                      <div>
                        <h3 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                          اختار الفرع المناسب ليك
                        </h3>
                        <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                          طلبك بيتحفظ في قاعدة البيانات وبيوصل فوراً لشاشة الكاشير في الفرع للقبول أو الرفض
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        {branches.map((branch) => {
                          const selected = branch.id === selectedBranchId;
                          return (
                            <motion.button
                              key={branch.id}
                              type="button"
                              whileHover={{ y: -2 }}
                              whileTap={{ scale: 0.985 }}
                              onClick={() => {
                                setSelectedBranchId(branch.id);
                                playChime('tap');
                              }}
                              className={`text-right p-5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-4 ${
                                selected
                                  ? 'bg-[#FF5A1F]/[0.05] dark:bg-[#FF5A1F]/[0.08] border-[#FF5A1F] shadow-[0_0_0_1px_rgba(255,90,31,0.3)]'
                                  : 'bg-[#FAFAFB] dark:bg-[#10131A] border-zinc-200/90 dark:border-white/[0.07] hover:border-zinc-400 dark:hover:border-white/20'
                              }`}
                            >
                              <div className="space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="font-display text-base font-bold text-zinc-950 dark:text-white">
                                    فرع {branch.name}
                                  </div>
                                  <span
                                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                                      selected
                                        ? 'bg-[#FF5A1F] text-white'
                                        : 'border border-zinc-300 dark:border-zinc-700'
                                    }`}
                                  >
                                    {selected && <Check className="w-3 h-3" />}
                                  </span>
                                </div>
                                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed flex items-start gap-1.5">
                                  <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-zinc-400" />
                                  <span>{branch.address}</span>
                                </p>
                              </div>

                              <div className="pt-3 border-t border-zinc-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2 text-xs">
                                <span className="font-numeric text-zinc-500 dark:text-zinc-400 truncate">
                                  {branch.hours}
                                </span>
                                <span
                                  dir="ltr"
                                  className="font-numeric font-bold text-[#FF5A1F] dark:text-[#FF5A1F] shrink-0"
                                >
                                  {branch.phone || '01026695879'}
                                </span>
                              </div>
                            </motion.button>
                          );
                        })}
                      </div>

                      <div className="flex justify-end pt-2">
                        <motion.button
                          type="button"
                          whileHover={selectedBranch ? { scale: 1.01 } : undefined}
                          whileTap={selectedBranch ? { scale: 0.98 } : undefined}
                          onClick={() => {
                            if (!selectedBranch) {
                              onNotify('اختار الفرع الأول علشان نكمّل', 'warning');
                              return;
                            }
                            setStep(2);
                          }}
                          className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl font-bold text-sm min-h-[46px] transition-colors ${
                            selectedBranch
                              ? 'bg-[#FF5A1F] hover:bg-[#EA4E15] text-white shadow-lg shadow-[#FF5A1F]/25 cursor-pointer'
                              : 'bg-zinc-200 dark:bg-white/[0.08] text-zinc-500 dark:text-zinc-400 cursor-pointer'
                          }`}
                        >
                          <span>التالي: اختار الحلاق</span>
                          <ChevronLeft className="w-4 h-4" />
                        </motion.button>
                      </div>
                    </motion.div>
                  )}

                  {/* STEP 2: Select Barber */}
                  {step === 2 && (
                    <motion.div
                      key="step-2"
                      initial={{ opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -16 }}
                      transition={{ duration: 0.22, ease: easeFlare }}
                      className="space-y-6"
                    >
                      <div>
                        <h3 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                          اختار الحلاق اللي بتفضله
                        </h3>
                        <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                          فريق فرع {selectedBranch?.name} المتاح للاستقبال
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        {branchStaff.map((member) => {
                          const onLeave = isStaffOnLeave(member.id, selectedDate);
                          const selected = member.id === selectedStaff?.id && !onLeave;
                          return (
                            <motion.button
                              key={member.id}
                              type="button"
                              whileHover={onLeave ? undefined : { y: -2 }}
                              whileTap={onLeave ? undefined : { scale: 0.985 }}
                              onClick={() => {
                                if (onLeave) {
                                  onNotify(`${member.name} في إجازة النهاردة، اختار حلاق تاني`, 'warning');
                                  return;
                                }
                                setSelectedStaffId(member.id);
                                playChime('tap');
                              }}
                              className={`text-right p-5 rounded-2xl border transition-all flex flex-col justify-between gap-4 ${
                                onLeave
                                  ? 'opacity-50 bg-zinc-100/70 dark:bg-zinc-900/40 border-zinc-200 dark:border-zinc-800 cursor-not-allowed'
                                  : selected
                                    ? 'bg-[#FF5A1F]/[0.05] dark:bg-[#FF5A1F]/[0.08] border-[#FF5A1F] shadow-[0_0_0_1px_rgba(255,90,31,0.3)] cursor-pointer'
                                    : 'bg-[#FAFAFB] dark:bg-[#10131A] border-zinc-200/90 dark:border-white/[0.07] hover:border-zinc-400 dark:hover:border-white/20 cursor-pointer'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <div
                                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                      selected
                                        ? 'bg-[#FF5A1F] text-white'
                                        : 'bg-zinc-200/70 dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-300'
                                    }`}
                                  >
                                    {member.avatarIcon === 'sparkles' ? (
                                      <Sparkles className="w-4 h-4" />
                                    ) : (
                                      <Scissors className="w-4 h-4" />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-display text-base font-bold text-zinc-950 dark:text-white truncate">
                                      {member.name}
                                    </div>
                                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                                      {member.role}
                                    </p>
                                  </div>
                                </div>
                                <span
                                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                                    selected
                                      ? 'bg-[#FF5A1F] text-white'
                                      : 'border border-zinc-300 dark:border-zinc-700'
                                  }`}
                                >
                                  {selected && <Check className="w-3 h-3" />}
                                </span>
                              </div>

                              <div className="pt-3 border-t border-zinc-200/70 dark:border-white/[0.07] flex items-center justify-between text-xs">
                                <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400 font-numeric">
                                  <Star className="w-3.5 h-3.5 fill-current" />
                                  {member.rating}
                                  <span className="text-zinc-400 font-normal">({member.reviewsCount})</span>
                                </span>
                                <span
                                  className={`font-bold ${
                                    onLeave
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-emerald-700 dark:text-emerald-400'
                                  }`}
                                >
                                  {onLeave ? 'في إجازة' : 'متاح للحجز'}
                                </span>
                              </div>
                            </motion.button>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-between pt-2">
                        <button
                          type="button"
                          onClick={() => setStep(1)}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#10131A] text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 text-sm font-semibold min-h-[44px] transition-colors cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                          <span>ارجع</span>
                        </button>
                        <motion.button
                          type="button"
                          whileHover={selectedStaff ? { scale: 1.01 } : undefined}
                          whileTap={selectedStaff ? { scale: 0.98 } : undefined}
                          onClick={() => {
                            if (!selectedStaff) {
                              onNotify('اختار الحلاق الأول علشان نكمّل', 'warning');
                              return;
                            }
                            setStep(3);
                          }}
                          className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl font-bold text-sm min-h-[46px] transition-colors ${
                            selectedStaff
                              ? 'bg-[#FF5A1F] hover:bg-[#EA4E15] text-white shadow-lg shadow-[#FF5A1F]/25 cursor-pointer'
                              : 'bg-zinc-200 dark:bg-white/[0.08] text-zinc-500 dark:text-zinc-400 cursor-pointer'
                          }`}
                        >
                          <span>التالي: اليوم والساعة</span>
                          <ChevronLeft className="w-4 h-4" />
                        </motion.button>
                      </div>
                    </motion.div>
                  )}

                  {/* STEP 3: Date & Time (Styled like reference mockup) */}
                  {step === 3 && (
                    <motion.div
                      key="step-3"
                      initial={{ opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -16 }}
                      transition={{ duration: 0.22, ease: easeFlare }}
                      className="bg-white dark:bg-[#0B0D16] border border-blue-100/70 dark:border-white/[0.08] rounded-[28px] p-5 sm:p-7 shadow-[0_10px_35px_rgba(0,0,0,0.03)] dark:shadow-[0_10px_35px_rgba(0,0,0,0.4)] space-y-6"
                    >
                      {/* Top Header Row */}
                      <div className="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-white/[0.06]">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-2xl bg-zinc-100 dark:bg-white/[0.06] text-zinc-900 dark:text-white flex items-center justify-center shadow-xs">
                            <Calendar className="w-5 h-5 stroke-[2.2]" />
                          </div>
                          <div>
                            <h3 className="text-lg font-bold text-zinc-950 dark:text-white">اختر اليوم</h3>
                            <p className="text-xs text-zinc-400 dark:text-zinc-500">حدد اليوم المناسب لحجزك</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setStep(2);
                            playChime('tap');
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-blue-100 dark:border-white/[0.1] bg-blue-50/60 dark:bg-white/[0.05] text-blue-900 dark:text-blue-200 text-xs font-bold hover:bg-blue-100/80 dark:hover:bg-white/[0.08] transition-colors cursor-pointer shadow-2xs"
                        >
                          <ChevronRight className="w-4 h-4 stroke-[2.5]" />
                          <span>عودة</span>
                        </button>
                      </div>

                      {/* 7-day Horizontal Cards */}
                      <div className="space-y-2">
                        <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
                          {calendarDays.map((day) => {
                            const barberOff = selectedStaff
                              ? isStaffOnLeave(selectedStaff.id, day.iso)
                              : false;
                            const isDisabledDay = day.isOff || barberOff;
                            const active = day.iso === selectedDate && !isDisabledDay;
                            return (
                              <motion.button
                                key={day.iso}
                                type="button"
                                whileTap={isDisabledDay ? undefined : { scale: 0.94 }}
                                disabled={isDisabledDay}
                                onClick={() => {
                                  setSelectedDate(day.iso);
                                  playChime('tap');
                                }}
                                title={barberOff ? `${selectedStaff?.name} في إجازة اليوم ده` : day.offReason}
                                className={`relative flex flex-col items-center justify-center py-3.5 px-1 rounded-2xl border text-center transition-all min-h-[92px] ${
                                  isDisabledDay
                                    ? 'opacity-35 bg-zinc-50 dark:bg-zinc-900/40 border-zinc-200 dark:border-zinc-800 text-zinc-400 cursor-not-allowed'
                                    : active
                                      ? 'bg-orange-50/80 dark:bg-orange-500/15 border-2 border-[#FF5A1F] text-[#FF5A1F] dark:text-orange-400 shadow-[0_4px_18px_rgba(255,90,31,0.25)] cursor-pointer'
                                      : 'bg-white dark:bg-[#121622] border-blue-100/80 dark:border-white/[0.08] text-zinc-700 dark:text-zinc-300 hover:border-orange-300 dark:hover:border-orange-500/40 shadow-xs hover:shadow-sm cursor-pointer'
                                }`}
                              >
                                {active && (
                                  <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#FF5A1F] text-white flex items-center justify-center shadow-xs">
                                    <Check className="w-3 h-3 stroke-[3]" />
                                  </span>
                                )}
                                <span className={`text-[11px] truncate max-w-full font-bold ${active ? 'text-[#FF5A1F] dark:text-orange-400' : 'text-zinc-600 dark:text-zinc-400'}`}>
                                  {day.weekday}
                                </span>
                                <span className={`text-xl sm:text-2xl font-extrabold font-numeric my-0.5 ${active ? 'text-[#FF5A1F] dark:text-orange-400' : 'text-zinc-950 dark:text-white'}`}>
                                  {day.dayNum}
                                </span>
                                <span className={`text-[10px] font-medium truncate max-w-full ${active ? 'text-[#FF5A1F] dark:text-orange-400 font-semibold' : 'text-zinc-500 dark:text-zinc-400'}`}>
                                  {day.isOff ? 'إجازة' : barberOff ? 'غير متاح' : day.monthLabel}
                                </span>
                              </motion.button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Day / Night Segmented Switch */}
                      <div className="flex justify-center pt-2">
                        <div className="inline-flex items-center p-1 rounded-full bg-blue-50/60 dark:bg-white/[0.05] border border-blue-100 dark:border-white/[0.08] shadow-inner">
                          <button
                            type="button"
                            onClick={() => {
                              setTimePeriod('night');
                              playChime('tap');
                            }}
                            className={`flex items-center gap-2 px-7 py-2.5 rounded-full text-sm font-bold transition-all cursor-pointer ${
                              timePeriod === 'night'
                                ? 'bg-[#0E1527] text-white shadow-md border border-blue-500/30'
                                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                            }`}
                          >
                            <span>ليلاً</span>
                            <Moon className={`w-4 h-4 ${timePeriod === 'night' ? 'text-blue-400 fill-blue-400/20' : 'text-zinc-400'}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (isDayFinished) {
                                onNotify('انتهت حجوزات النهار لهذا اليوم، تم الانتقال تلقائياً إلى المواعيد الليلية', 'info');
                                setTimePeriod('night');
                                return;
                              }
                              setTimePeriod('day');
                              playChime('tap');
                            }}
                            className={`relative flex items-center gap-2 px-7 py-2.5 rounded-full text-sm font-bold transition-all cursor-pointer ${
                              timePeriod === 'day'
                                ? 'bg-[#FF5A1F] text-white shadow-md border border-[#EA4E15]'
                                : isDayFinished
                                  ? 'text-zinc-400 dark:text-zinc-500 opacity-60'
                                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                            }`}
                            title={isDayFinished ? 'انتهت حجوزات النهار لهذا اليوم' : 'المواعيد النهارية'}
                          >
                            <span className="relative inline-flex items-center gap-1.5">
                              <span>نهاراً</span>
                              <Sun className={`w-4 h-4 ${timePeriod === 'day' ? 'text-white' : 'text-amber-500'}`} />
                              {isDayFinished && (
                                <span
                                  aria-hidden="true"
                                  className="absolute -left-2 -right-2 top-1/2 -translate-y-1/2 h-[2.5px] bg-red-500 dark:bg-rose-500 rounded-full shadow-[0_0_8px_rgba(239,68,68,0.9)] pointer-events-none"
                                />
                              )}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Time Slots Grid (4 columns, with Sun/Moon icon & active Blue state) */}
                      <div className="space-y-3 pt-1">
                        {loadingSlots ? (
                          <div className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400 flex items-center justify-center gap-2">
                            <RefreshCw className="w-4 h-4 animate-spin text-[#FF5A1F]" />
                            <span>جاري فحص المواعيد المتاحة للحلاق...</span>
                          </div>
                        ) : (
                          <>
                            {((timePeriod === 'day' ? afternoonSlots : eveningSlots).length === 0) ? (
                              <div className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400 bg-zinc-50 dark:bg-white/[0.02] rounded-2xl border border-dashed border-zinc-200 dark:border-white/[0.08]">
                                لا توجد مواعيد متاحة في هذه الفترة، جرب تبديل الفترة ({timePeriod === 'day' ? 'المسائية' : 'النهارية'})
                              </div>
                            ) : (
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                                {(timePeriod === 'day' ? afternoonSlots : eveningSlots).map((slot) => {
                                  const isPast = isSlotPastToday(slot.raw24);
                                  const isBooked = isSlotBooked(slot);
                                  const isDisabled = isPast || isBooked;
                                  const active = selectedTime === slot.label && !isDisabled;
                                  return (
                                    <motion.button
                                      key={slot.raw24}
                                      type="button"
                                      disabled={isDisabled}
                                      whileTap={isDisabled ? undefined : { scale: 0.96 }}
                                      onClick={() => {
                                        if (isDisabled) return;
                                        setSelectedTime(slot.label);
                                        playChime('tap');
                                      }}
                                      className={`relative py-3.5 px-3.5 rounded-2xl border text-sm font-bold font-numeric min-h-[52px] flex items-center justify-between transition-all ${
                                        active
                                          ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white shadow-[0_6px_22px_rgba(255,90,31,0.38)] cursor-pointer'
                                          : isDisabled
                                            ? 'bg-zinc-50/80 dark:bg-[#0B0D14] border-zinc-200/60 dark:border-white/[0.05] cursor-not-allowed opacity-75'
                                            : 'bg-white dark:bg-[#121622] border-blue-100/90 dark:border-white/[0.08] text-zinc-800 dark:text-zinc-200 hover:border-orange-400 dark:hover:border-orange-500/40 shadow-xs cursor-pointer'
                                      }`}
                                    >
                                      <span
                                        className={`flex-1 text-right font-numeric font-extrabold ${
                                          active
                                            ? 'text-white'
                                            : isPast
                                              ? 'line-through text-zinc-400 dark:text-zinc-600'
                                              : isBooked
                                                ? 'text-zinc-400 dark:text-zinc-500'
                                                : 'text-zinc-800 dark:text-zinc-200'
                                        }`}
                                      >
                                        {slot.label}
                                      </span>

                                      <div className="flex items-center gap-1.5 shrink-0">
                                        {active ? (
                                          <span className="w-5 h-5 rounded-full bg-white text-[#FF5A1F] flex items-center justify-center shadow-xs">
                                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                                          </span>
                                        ) : isBooked ? (
                                          <span className="inline-flex items-center gap-1.5 text-xs font-bold font-sans px-2.5 py-0.5 rounded-full bg-rose-500/15 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                                            <span>محجوز</span>
                                          </span>
                                        ) : isPast ? (
                                          <span className="text-[10px] font-bold font-sans text-zinc-400 dark:text-zinc-500 px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-white/[0.05]">
                                            فات
                                          </span>
                                        ) : timePeriod === 'night' ? (
                                          <Moon className="w-4 h-4 text-blue-400/80" />
                                        ) : (
                                          <Sun className="w-4 h-4 text-amber-500/80" />
                                        )}
                                      </div>
                                    </motion.button>
                                  );
                                })}
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {/* Wide Full-Width Next Button */}
                      <div className="pt-2">
                        <motion.button
                          type="button"
                          whileHover={selectedDate && selectedTime ? { scale: 1.01 } : undefined}
                          whileTap={selectedDate && selectedTime ? { scale: 0.985 } : undefined}
                          onClick={() => {
                            if (!selectedDate) {
                              onNotify('اختر اليوم المناسب أولاً', 'warning');
                              return;
                            }
                            if (!selectedTime) {
                              onNotify('اختر الساعة المناسبة أولاً', 'warning');
                              return;
                            }
                            setStep(4);
                            playChime('tap');
                          }}
                          className={`w-full py-4 rounded-2xl font-bold text-base flex items-center justify-center gap-2.5 transition-all shadow-md ${
                            selectedDate && selectedTime
                              ? 'bg-gradient-to-r from-[#FF5A1F] to-[#EA4E15] hover:from-[#EA4E15] hover:to-[#D93D04] text-white shadow-[0_8px_25px_rgba(255,90,31,0.35)] cursor-pointer'
                              : 'bg-zinc-200 dark:bg-white/[0.08] text-zinc-400 dark:text-zinc-500 cursor-not-allowed'
                          }`}
                        >
                          <span>التالي</span>
                          <ArrowLeft className="w-5 h-5 stroke-[2.5]" />
                        </motion.button>
                      </div>
                    </motion.div>
                  )}

                  {/* STEP 4: Customer Info & Direct Online Booking */}
                  {step === 4 && !user ? (
                    <motion.div
                      key="step-4-auth-gate"
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -12 }}
                      transition={{ duration: 0.22, ease: easeFlare }}
                      className="bg-white dark:bg-[#0B0D16] border border-orange-500/25 dark:border-orange-500/20 rounded-[28px] p-6 sm:p-10 text-center space-y-6 shadow-[0_12px_40px_rgba(255,90,31,0.08)]"
                    >
                      <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-[#FF5A1F]/15 to-[#EA4E15]/10 border border-[#FF5A1F]/30 flex items-center justify-center text-[#FF5A1F] shadow-sm">
                        <ShieldCheck className="w-8 h-8" />
                      </div>

                      <div className="space-y-2.5 max-w-md mx-auto">
                        <h3 className="text-xl font-bold text-zinc-950 dark:text-white font-display">
                          الحجز يتطلب حساباً مسجلاً
                        </h3>
                        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                          لضمان تأكيد موعدك، إشعارك برد الفرع فورياً، وحفظ سجل مواعيدك ونقاطك، يجب تسجيل الدخول أو إنشاء حساب جديد.
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 max-w-sm mx-auto pt-2">
                        <button
                          type="button"
                          onClick={() => onRequestAuth ? onRequestAuth('login') : onNotify('يرجى تسجيل الدخول من أعلى الصفحة', 'info')}
                          className="w-full sm:w-1/2 py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#FF5A1F] to-[#EA4E15] text-white font-bold text-sm shadow-[0_8px_20px_rgba(255,90,31,0.3)] hover:shadow-[0_10px_25px_rgba(255,90,31,0.4)] transition-all cursor-pointer flex items-center justify-center gap-2"
                        >
                          <UserIcon className="w-4 h-4" />
                          <span>تسجيل الدخول</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestAuth ? onRequestAuth('register') : onNotify('يرجى إنشاء حساب من أعلى الصفحة', 'info')}
                          className="w-full sm:w-1/2 py-3.5 px-5 rounded-2xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.04] text-zinc-800 dark:text-zinc-200 font-bold text-sm hover:border-[#FF5A1F] transition-all cursor-pointer flex items-center justify-center gap-2"
                        >
                          <span>إنشاء حساب</span>
                        </button>
                      </div>

                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => setStep(3)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                          <span>الرجوع لتعديل اليوم والساعة</span>
                        </button>
                      </div>
                    </motion.div>
                  ) : step === 4 && (
                    <motion.form
                      key="step-4"
                      initial={{ opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -16 }}
                      transition={{ duration: 0.22, ease: easeFlare }}
                      onSubmit={handleConfirmBooking}
                      className="space-y-5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                            بياناتك لتأكيد الحجز
                          </h3>
                          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
                            {isLoggedCustomer
                              ? 'تم سحب بيانات حسابك تلقائياً علشان توصلك إشعارات القبول أو الرفض فوراً'
                              : 'بنحفظ اسمك ورقمك على جهازك علشان متحطهمش تاني في حجوزاتك الجاية'}
                          </p>
                        </div>
                        {!isLoggedCustomer && hasCookieIdentity && (
                          <button
                            type="button"
                            onClick={handleClearSavedCookie}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer shrink-0 pt-1"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>تغيير البيانات</span>
                          </button>
                        )}
                      </div>

                      {isLoggedCustomer && (
                        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300 font-semibold">
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          <span>الحجز مرتبط بحسابك المسجّل — أي قرار من الكاشير هيوصلك إشعار فوري بيه.</span>
                        </div>
                      )}

                      <div className="space-y-4">
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                              الاسم ثلاثي بالكامل *
                            </label>
                            <span
                              className={`text-[11px] font-bold font-numeric ${
                                nameValidation.valid
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : customerName.trim().length > 0 || formSubmittedAttempt
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-zinc-400 dark:text-zinc-500'
                              }`}
                            >
                              {nameValidation.valid
                                ? 'الاسم ثلاثي مكتمل'
                                : `${Math.min(nameValidation.wordCount, 3)} / 3 أسماء`}
                            </span>
                          </div>
                          <div className="relative">
                            <UserIcon className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              required
                              readOnly={isAccountNameLocked}
                              value={customerName}
                              onChange={(e) => setCustomerName(e.target.value)}
                              placeholder="مثال: أحمد محمد علي"
                              className={`w-full pr-10 pl-4 py-3 rounded-xl bg-[#FAFAFB] dark:bg-[#10131A] border text-sm text-zinc-950 dark:text-white focus:outline-none transition-colors ${
                                isAccountNameLocked ? 'opacity-80 cursor-not-allowed' : ''
                              } ${
                                nameValidation.valid
                                  ? 'border-emerald-500/60 focus:border-emerald-500'
                                  : customerName.trim().length > 0 || formSubmittedAttempt
                                    ? 'border-rose-500/70 focus:border-rose-500'
                                    : 'border-zinc-200 dark:border-white/[0.1] focus:border-[#FF5A1F]'
                              }`}
                            />
                          </div>
                          {!nameValidation.valid &&
                            (customerName.trim().length > 0 || formSubmittedAttempt) && (
                              <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>{nameValidation.error}</span>
                              </p>
                            )}
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                              رقم الموبايل (11 رقم ويبدأ بـ 01) *
                            </label>
                            <span
                              className={`text-[11px] font-bold font-numeric ${
                                phoneValidation.valid
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : customerPhone.length > 0 || formSubmittedAttempt
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-zinc-400 dark:text-zinc-500'
                              }`}
                            >
                              {phoneValidation.valid
                                ? 'رقم صحيح وموثق'
                                : `${phoneValidation.cleanPhone.length} / 11 رقم`}
                            </span>
                          </div>
                          <div className="relative">
                            <Phone className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="tel"
                              inputMode="numeric"
                              required
                              readOnly={isAccountPhoneLocked}
                              dir="ltr"
                              maxLength={11}
                              value={customerPhone}
                              onChange={(e) =>
                                setCustomerPhone(
                                  normalizeArabicDigits(e.target.value)
                                    .replace(/[^0-9]/g, '')
                                    .slice(0, 11),
                                )
                              }
                              placeholder="01XXXXXXXXX"
                              className={`w-full pr-10 pl-4 py-3 rounded-xl bg-[#FAFAFB] dark:bg-[#10131A] border text-sm text-right font-numeric text-zinc-950 dark:text-white focus:outline-none transition-colors ${
                                isAccountPhoneLocked ? 'opacity-80 cursor-not-allowed' : ''
                              } ${
                                phoneValidation.valid
                                  ? 'border-emerald-500/60 focus:border-emerald-500'
                                  : customerPhone.length > 0 || formSubmittedAttempt
                                    ? 'border-rose-500/70 focus:border-rose-500'
                                    : 'border-zinc-200 dark:border-white/[0.1] focus:border-[#FF5A1F]'
                              }`}
                            />
                          </div>
                          {!phoneValidation.valid &&
                            (customerPhone.length > 0 || formSubmittedAttempt) && (
                              <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>{phoneValidation.error}</span>
                              </p>
                            )}
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                            أي ملاحظات إضافية؟ (اختياري)
                          </label>
                          <div className="relative">
                            <FileText className="w-4 h-4 text-zinc-400 absolute right-3.5 top-3.5 pointer-events-none" />
                            <textarea
                              rows={3}
                              value={notes}
                              onChange={(e) => setNotes(e.target.value)}
                              placeholder="لو عندك أي طلب أو ملاحظة سيبها هنا..."
                              className="w-full pr-10 pl-4 py-3 rounded-xl bg-[#FAFAFB] dark:bg-[#10131A] border border-zinc-200 dark:border-white/[0.1] text-sm text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F] resize-none transition-colors"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => setStep(3)}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#10131A] text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 text-sm font-semibold min-h-[44px] transition-colors cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                          <span>تعديل المعاد</span>
                        </button>

                        <motion.button
                          type="submit"
                          whileHover={{ scale: 1.01 }}
                          whileTap={{ scale: 0.98 }}
                          disabled={submitting}
                          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] disabled:opacity-60 text-white font-bold text-sm min-h-[46px] shadow-[0_10px_24px_rgba(255,90,31,0.28)] transition-colors cursor-pointer"
                        >
                          <Send className="w-4 h-4" />
                          <span>{submitting ? 'بنسجّل الحجز في النظام...' : 'تأكيد وإرسال طلب الحجز'}</span>
                        </motion.button>
                      </div>
                    </motion.form>
                  )}
                </AnimatePresence>
              </div>
            </div>
          ) : null}

          {/* STEP 5: Live Booking Result Tracker (Pending / Accepted / Rejected) */}
          {step === 5 && confirmedBooking && (() => {
            const isAccepted = confirmedBooking.status === 'confirmed';
            const isRejected =
              confirmedBooking.status === 'rejected' || confirmedBooking.status === 'cancelled';
            const isPending = !isAccepted && !isRejected;
            const codeDisplay = confirmedBooking.booking_code || getBookingCode(confirmedBooking.id);

            return (
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3, ease: easeFlare }}
                className="p-6 sm:p-10 max-w-2xl mx-auto text-center space-y-6"
              >
                <div
                  className={`w-16 h-16 mx-auto rounded-2xl flex items-center justify-center ${
                    isAccepted
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : isRejected
                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        : 'bg-[#FF5A1F]/15 text-[#EA4E15] dark:text-[#FF5A1F]'
                  }`}
                >
                  {isAccepted ? (
                    <CheckCircle2 className="w-9 h-9" />
                  ) : isRejected ? (
                    <XCircle className="w-9 h-9" />
                  ) : (
                    <Hourglass className="w-8 h-8" />
                  )}
                </div>

                <div className="space-y-1.5">
                  <p
                    className={`text-xs font-bold ${
                      isAccepted
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : isRejected
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-[#EA4E15] dark:text-[#FF5A1F]'
                    }`}
                  >
                    {isAccepted
                      ? 'نتيجة الطلب: تم قبول وتأكيد الحجز'
                      : isRejected
                        ? 'نتيجة الطلب: تم رفض الحجز'
                        : 'حالة الطلب: بانتظار رد الكاشير (قبول / رفض)'}
                  </p>

                  <h3 className="font-display text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white pt-1">
                    {isAccepted
                      ? 'مبروك! تم قبول حجزك ومستنيينك في المعاد'
                      : isRejected
                        ? 'نعتذر، لم يتم قبول طلب الحجز في التوقيت ده'
                        : 'تم حفظ طلبك وإرساله لسيستم الكاشير'}
                  </h3>

                  <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                    {isAccepted
                      ? `اتأكد معادك في فرع ${confirmedBooking.branch_name}${confirmedBooking.decided_by ? ` بواسطة ${confirmedBooking.decided_by}` : ''}.`
                      : isRejected
                        ? 'تقدر تختار يوم أو ساعة تانية مناسبة ليك وتبعت طلب جديد في ثواني.'
                        : 'الشاشة دي بتتحدث تلقائياً أول ما الكاشير يقبل أو يرفض طلبك، وتقدر كمان تتابع النتيجة في أي وقت من «متابعة حالة حجوزاتي».'}
                  </p>
                </div>

                {/* Cashier Decision Message Callout */}
                {confirmedBooking.decision_reason && (
                  <div
                    className={`rounded-2xl p-4 text-right border ${
                      isAccepted
                        ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-900 dark:text-emerald-200'
                        : 'bg-rose-500/10 border-rose-500/25 text-rose-900 dark:text-rose-200'
                    }`}
                  >
                    <p className="text-[11px] font-bold opacity-80 mb-1">
                      رسالة الكاشير / إدارة الصالون:
                    </p>
                    <p className="text-sm font-semibold leading-relaxed">
                      {confirmedBooking.decision_reason}
                    </p>
                  </div>
                )}

                {/* Structured Ticket Summary */}
                <div className="rounded-2xl bg-[#FAFAFB] dark:bg-[#080A0E] border border-zinc-200/80 dark:border-white/[0.08] p-5 text-right space-y-3">
                  <div className="flex items-center justify-between pb-3 border-b border-zinc-200/70 dark:border-white/[0.07]">
                    <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                      تذكرة الحجز المسجلة في قاعدة البيانات
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(codeDisplay, `نسخنا كود الحجز ${codeDisplay}`)}
                      className="inline-flex items-center gap-1.5 font-numeric text-xs font-extrabold text-[#EA4E15] dark:text-[#FF5A1F] hover:underline cursor-pointer"
                    >
                      <span dir="ltr">{codeDisplay}</span>
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="flex items-center justify-between sm:flex-col sm:items-start gap-1">
                      <span className="text-zinc-500 dark:text-zinc-400">العميل</span>
                      <span className="font-bold text-zinc-950 dark:text-white">
                        {confirmedBooking.customer_name}
                      </span>
                    </div>
                    <div className="flex items-center justify-between sm:flex-col sm:items-start gap-1">
                      <span className="text-zinc-500 dark:text-zinc-400">رقم الموبايل</span>
                      <span dir="ltr" className="font-numeric font-bold text-zinc-950 dark:text-white">
                        {confirmedBooking.phone}
                      </span>
                    </div>
                    <div className="flex items-center justify-between sm:flex-col sm:items-start gap-1">
                      <span className="text-zinc-500 dark:text-zinc-400">الفرع والحلاق</span>
                      <span className="font-bold text-zinc-950 dark:text-white">
                        فرع {confirmedBooking.branch_name} · {confirmedBooking.staff_name}
                      </span>
                    </div>
                    <div className="flex items-start justify-between sm:flex-col sm:items-start gap-1">
                      <span className="text-zinc-500 dark:text-zinc-400">المعاد</span>
                      <div className="flex flex-col items-end sm:items-start leading-snug">
                        <span
                          dir="ltr"
                          className="font-extrabold font-numeric text-[#EA4E15] dark:text-[#FF5A1F]"
                        >
                          {formatAppointmentTime(confirmedBooking.time)}
                        </span>
                        <span
                          dir="ltr"
                          className="text-xs font-bold font-numeric text-zinc-700 dark:text-zinc-300"
                        >
                          {formatAppointmentDate(confirmedBooking.date)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Realtime Cloud & POS Sync Status */}
                {isPending && (
                  <div className="flex items-center justify-center gap-2 p-3.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                    <span>تم ربط طلب الحجز لحظياً مع قاعدة البيانات وسيستم الكاشير والفرع — يتم فحص الرد وتحديث الشاشة تلقائياً.</span>
                  </div>
                )}

                {/* Action Row */}
                <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-3">
                  {isPending && (
                    <button
                      type="button"
                      disabled={checkingLiveStatus}
                      onClick={() => void checkActiveBookingStatus(false)}
                      className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-bold text-xs transition-all cursor-pointer min-h-[48px]"
                    >
                      <RotateCcw className={`w-4 h-4 text-[#FF5A1F] ${checkingLiveStatus ? 'animate-spin' : ''}`} />
                      <span>{checkingLiveStatus ? 'جاري التحقق...' : 'تحديث حالة الحجز الآن'}</span>
                    </button>
                  )}

                  {isPending && (
                    <button
                      type="button"
                      disabled={cancellingId === confirmedBooking.id}
                      onClick={() => void handleCancelPendingBooking(confirmedBooking)}
                      className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 text-rose-600 dark:text-rose-400 font-bold text-sm min-h-[48px] transition-colors cursor-pointer"
                    >
                      <Ban className="w-4 h-4" />
                      <span>
                        {cancellingId === confirmedBooking.id ? 'جاري الإلغاء...' : 'إلغاء الطلب'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={resetWizard}
                    className={`px-6 py-3.5 rounded-xl font-bold text-sm min-h-[48px] transition-colors cursor-pointer ${
                      isRejected
                        ? 'flex-1 bg-[#FF5A1F] hover:bg-[#EA4E15] text-white'
                        : 'border border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#10131A] text-zinc-700 dark:text-zinc-300 hover:border-zinc-400'
                    }`}
                  >
                    {isRejected ? 'اختار معاد تاني' : 'حجز معاد جديد'}
                  </button>
                </div>
              </motion.div>
            );
          })()}
        </div>
      )}

      {/* INQUIRY / CASHIER APPROVAL QUEUE SUB-TAB */}
      {subTab === 'inquire' && (
        <div className="p-5 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchPhone}
                onChange={(e) => setSearchPhone(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void loadReservations();
                }}
                placeholder={
                  isManager
                    ? 'دوّر برقم الموبايل أو اسم العميل أو كود الحجز...'
                    : 'اكتب رقم موبايلك (11 رقم يبدأ بـ 01) لمتابعة نتيجة حجوزاتك...'
                }
                className="w-full pr-10 pl-4 py-2.5 rounded-xl bg-[#FAFAFB] dark:bg-[#10131A] border border-zinc-200 dark:border-white/[0.1] text-sm text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
              />
            </div>

            <button
              type="button"
              onClick={() => void loadReservations()}
              disabled={loadingInquiry}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-950 hover:bg-[#FF5A1F] dark:bg-white dark:hover:bg-[#FF5A1F] disabled:opacity-60 text-white dark:text-[#050608] dark:hover:text-white text-sm font-bold min-h-[42px] transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loadingInquiry ? 'animate-spin' : ''}`} />
              <span>{isManager ? 'مزامنة مع الكاشير' : 'استعلام / تحديث'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {(isManager
              ? ([
                  { id: 'pending', label: 'بانتظار القرار', count: pendingCount },
                  { id: 'all', label: 'الكل', count: reservations.length },
                  {
                    id: 'confirmed',
                    label: 'المقبولة',
                    count: reservations.filter((r) => r.status === 'confirmed').length,
                  },
                  {
                    id: 'rejected',
                    label: 'المرفوضة',
                    count: reservations.filter((r) => r.status === 'rejected' || r.status === 'cancelled').length,
                  },
                  { id: 'today', label: 'حجوزات النهاردة', count: 0 },
                ] as const)
              : ([
                  { id: 'all', label: 'الكل', count: reservations.length },
                  { id: 'pending', label: 'بانتظار الرد', count: pendingCount },
                  {
                    id: 'confirmed',
                    label: 'المقبولة',
                    count: reservations.filter((r) => r.status === 'confirmed').length,
                  },
                  {
                    id: 'rejected',
                    label: 'المرفوضة',
                    count: reservations.filter((r) => r.status === 'rejected' || r.status === 'cancelled').length,
                  },
                  { id: 'today', label: 'النهاردة', count: 0 },
                ] as const)
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInquiryFilter(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap min-h-[38px] transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  inquiryFilter === tab.id
                    ? 'bg-[#FF5A1F] text-white'
                    : 'bg-[#FAFAFB] dark:bg-[#10131A] text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white border border-zinc-200/80 dark:border-white/[0.07]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && tab.id !== 'today' && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-numeric ${
                      inquiryFilter === tab.id
                        ? 'bg-white/20 text-white'
                        : 'bg-zinc-200/70 dark:bg-white/[0.08] text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {loadingInquiry ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="h-44 rounded-2xl bg-[#FAFAFB] dark:bg-[#10131A] border border-zinc-200 dark:border-white/[0.07] p-5"
                >
                  <div className="h-4 w-32 bg-zinc-200 dark:bg-zinc-800 rounded mb-3" />
                  <div className="h-3 w-48 bg-zinc-200/70 dark:bg-zinc-800/60 rounded mb-6" />
                  <div className="h-10 w-full bg-zinc-200/70 dark:bg-zinc-800/60 rounded-xl" />
                </div>
              ))}
            </div>
          ) : filteredReservations.length === 0 ? (
            <div className="rounded-2xl bg-[#FAFAFB] dark:bg-[#080A0E] border border-zinc-200/90 dark:border-white/[0.07] p-10 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-xl bg-zinc-200/70 dark:bg-white/[0.06] text-zinc-400 flex items-center justify-center">
                <CalendarX2 className="w-6 h-6" />
              </div>
              <div className="font-display text-base font-bold text-zinc-950 dark:text-white">
                {isManager
                  ? 'مفيش طلبات حجز في التصنيف ده حالياً'
                  : 'مفيش حجوزات مسجلة بالرقم ده دلوقتي'}
              </div>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
                {isManager
                  ? 'أول ما عميل يسجل طلب حجز جديد هيظهر هنا تلقائياً علشان تقبله أو ترفضه.'
                  : 'احجز معادك دلوقتي وهنبلغك برد الكاشير فور مراجعة الطلب.'}
              </p>
              {!isManager && (
                <button
                  type="button"
                  onClick={() => setSubTab('new')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] text-white text-sm font-bold min-h-[42px] cursor-pointer"
                >
                  احجز معاد جديد
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredReservations.map((res) => {
                const isConfirmed = res.status === 'confirmed';
                const isRejected = res.status === 'rejected' || res.status === 'cancelled';
                const isPending = !isConfirmed && !isRejected;

                const statusLabel = isConfirmed
                  ? 'مقبول ومؤكد'
                  : isRejected
                    ? 'مرفوض'
                    : 'بانتظار رد الكاشير';
                const statusBadgeClass = isConfirmed
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                  : isRejected
                    ? 'bg-rose-500/12 text-rose-700 dark:text-rose-400 border-rose-500/25'
                    : 'bg-[#FF5A1F]/12 text-[#EA4E15] dark:text-[#FF5A1F] border-[#FF5A1F]/25';

                const bookingRef = res.booking_code || getBookingCode(res.id);
                const matchedBranch = branches.find(
                  (b) => b.id === res.branch_id || b.name === res.branch_name,
                );
                const isBusy = decidingId === res.id;

                return (
                  <div
                    key={res.id}
                    className={`rounded-2xl bg-[#FAFAFB] dark:bg-[#10131A] border p-5 flex flex-col justify-between gap-4 transition-colors ${
                      isPending && isManager
                        ? 'border-[#FF5A1F]/40 shadow-[0_8px_24px_rgba(255,90,31,0.08)]'
                        : 'border-zinc-200/90 dark:border-white/[0.07]'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-display text-base font-bold text-zinc-950 dark:text-white truncate">
                            {res.customer_name}
                          </div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400 font-numeric mt-0.5">
                            {bookingRef} · {res.phone || '—'}
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border shrink-0 ${statusBadgeClass}`}
                        >
                          {statusLabel}
                        </span>
                      </div>

                      <div className="pt-3 border-t border-zinc-200/70 dark:border-white/[0.06] space-y-1.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-zinc-500 dark:text-zinc-400 pt-0.5">المعاد</span>
                          <div className="flex flex-col items-end leading-tight">
                            <span
                              dir="ltr"
                              className="font-extrabold font-numeric text-[#EA4E15] dark:text-[#FF5A1F]"
                            >
                              {formatAppointmentTime(res.time)}
                            </span>
                            <span
                              dir="ltr"
                              className="text-[11px] font-bold font-numeric text-zinc-700 dark:text-zinc-300 mt-0.5"
                            >
                              {formatAppointmentDate(res.date)}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-zinc-500 dark:text-zinc-400">الفرع والحلاق</span>
                          <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                            {res.branch_name || 'الفرع الرئيسي'} ·{' '}
                            {res.staff_name || res.staffName || 'فريق الصالون'}
                          </span>
                        </div>
                      </div>

                      {res.notes && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          ملاحظة العميل: {res.notes}
                        </p>
                      )}

                      {res.decision_reason && (
                        <div
                          className={`rounded-xl px-3.5 py-2.5 text-xs border ${
                            isConfirmed
                              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                              : 'bg-rose-500/10 border-rose-500/20 text-rose-800 dark:text-rose-300'
                          }`}
                        >
                          <span className="font-bold">رد الكاشير: </span>
                          <span>{res.decision_reason}</span>
                        </div>
                      )}
                    </div>

                    {/* Admin / Cashier Accept & Reject Controls */}
                    {isManager && (
                      <div className="pt-3 border-t border-zinc-200/70 dark:border-white/[0.06] space-y-2.5">
                        <input
                          type="text"
                          value={decisionNotes[res.id] ?? res.decision_reason ?? ''}
                          onChange={(e) =>
                            setDecisionNotes((prev) => ({
                              ...prev,
                              [res.id]: e.target.value,
                            }))
                          }
                          placeholder="اكتب رد للعميل أو سبب الرفض (اختياري)..."
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleManagerDecision(res, 'confirmed')}
                            className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold min-h-[40px] transition-colors cursor-pointer disabled:opacity-50 ${
                              isConfirmed
                                ? 'bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>{isBusy ? 'جاري...' : isConfirmed ? 'تم القبول' : 'قبول الحجز'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleManagerDecision(res, 'rejected')}
                            className={`inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold min-h-[40px] transition-colors cursor-pointer disabled:opacity-50 ${
                              isRejected
                                ? 'bg-rose-600/20 text-rose-700 dark:text-rose-300 border border-rose-500/40'
                                : 'bg-rose-600 hover:bg-rose-700 text-white'
                            }`}
                          >
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{isBusy ? 'جاري...' : isRejected ? 'مرفوض' : 'رفض الحجز'}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Customer Pending Cancel Control */}
                    {isLoggedCustomer && isPending && (
                      <div className="pt-2 border-t border-zinc-200/70 dark:border-white/[0.06]">
                        <button
                          type="button"
                          disabled={cancellingId === res.id}
                          onClick={() => void handleCancelPendingBooking(res)}
                          className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 text-rose-600 dark:text-rose-400 text-xs font-bold min-h-[38px] transition-colors cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5 shrink-0" />
                          <span>{cancellingId === res.id ? 'جاري إلغاء الطلب...' : 'إلغاء طلب الحجز'}</span>
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      <a
                        href={sanitizeTelHref(isManager ? res.phone : matchedBranch?.phone)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#141821] text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 min-h-[40px]"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>اتصال هاتفي</span>
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          copyText(
                            `${res.customer_name} — فرع ${res.branch_name || 'الرئيسي'} — ${res.staff_name || ''} — ${formatAppointmentDate(res.date)} ${formatAppointmentTime(res.time)}`,
                            'نسخنا تفاصيل المعاد',
                          )
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#141821] text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 min-h-[40px] cursor-pointer"
                        aria-label="نسخ تفاصيل الحجز"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ التفاصيل</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
