/* تم تطوير هذا الملف لنظام ProCashier — واجهة الحجز السريعة والذكية بمراحل خطوة بخطوة وتقويم وساعة احترافية */
import React, { useState, useRef, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../context/AppContext';
import { 
    Calendar, Users, Clock, Plus, Trash2, FileText, Search, 
    Filter, X, Scissors, User, Check, Info, AlertCircle, Phone, Tag,
    ChevronRight, ArrowLeft, MessageSquare, Printer, RefreshCw, ClipboardPaste, Eye, Download
} from '../components/Icons';
import { Reservation, Staff, Item, Invoice } from '../types';
import { Card, Button, ModalShell } from '../components/ui';
import { FilterModal } from '../components/FilterModal';
import { localIsoToday, toIsoDate, timeStringToMinutes, normalizeStaffName } from '../lib/dates';
import { pushBookingSettingsToSupabase, pullBookingSettingsFromSupabase, pushCustomerNotificationToSupabase } from '../lib/supabaseSync';
import { InvoiceReceipt } from '../components/InvoiceReceipt';
import { PrintActions } from '../components/PrintActions';
import { exportToCSV } from '../lib/exportUtils';

// أسماء الأشهر العربية
const ARABIC_MONTHS = [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

// أيام الأسبوع ابتداءً من السبت
const WEEKDAYS_AR = ['سبت', 'أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة'];

// أوقات الحجز السريعة الأكثر طلباً
const QUICK_TIME_SLOTS = [
    { labelAr: '10:00 ص', labelEn: '10:00 AM', value: '10:00 AM' },
    { labelAr: '11:00 ص', labelEn: '11:00 AM', value: '11:00 AM' },
    { labelAr: '12:00 م', labelEn: '12:00 PM', value: '12:00 PM' },
    { labelAr: '01:00 م', labelEn: '01:00 PM', value: '01:00 PM' },
    { labelAr: '02:00 م', labelEn: '02:00 PM', value: '02:00 PM' },
    { labelAr: '03:00 م', labelEn: '03:00 PM', value: '03:00 PM' },
    { labelAr: '04:00 م', labelEn: '04:00 PM', value: '04:00 PM' },
    { labelAr: '05:00 م', labelEn: '05:00 PM', value: '05:00 PM' },
    { labelAr: '06:00 م', labelEn: '06:00 PM', value: '06:00 PM' },
    { labelAr: '07:00 م', labelEn: '07:00 PM', value: '07:00 PM' },
    { labelAr: '08:00 م', labelEn: '08:00 PM', value: '08:00 PM' },
    { labelAr: '09:00 م', labelEn: '09:00 PM', value: '09:00 PM' },
    { labelAr: '10:00 م', labelEn: '10:00 PM', value: '10:00 PM' },
];

// أسباب رفض الحجز الجاهزة والسريعة
const QUICK_REJECT_REASONS = [
    'الحلاق غير متاح في هذا التوقيت',
    'اكتمال جدول المواعيد لهذا اليوم بالكامل',
    'بناءً على طلب ورغبة العميل',
    'عطلة رسمية أو أعمال صيانة بالصالون',
    'عدم الرد على الهاتف لتأكيد الحجز',
    'سبب آخر'
];

/**
 * مكون التقويم الاحترافي باللغة العربية
 */
const ArabicCalendarPicker = ({ 
    value, 
    onChange 
}: { 
    value: string; 
    onChange: (date: string) => void;
}) => {
    const { state } = useApp();
    const today = useMemo(() => new Date(), []);
    const todayIso = useMemo(() => localIsoToday(), []);

    const activeLocationId = String(state.settings.currentLocationId || state.locations[0]?.id || '1');
    const resStats = useMemo(() => {
        const list = (state.reservations || []).filter(r => !r.locationId || String(r.locationId) === activeLocationId);
        const todayCount = list.filter(r => r.date === todayIso).length;
        const confirmedCount = list.filter(r => r.status === 'confirmed').length;
        const completedCount = list.filter(r => r.status === 'completed').length;
        const pendingCount = list.filter(r => r.status === 'pending').length;
        return {
            total: list.length,
            today: todayCount,
            confirmed: confirmedCount,
            completed: completedCount,
            pending: pendingCount
        };
    }, [state.reservations, todayIso, activeLocationId]);

    // تحليل التاريخ المختار
    const parsed = useMemo(() => {
        if (!value) return new Date();
        const parts = value.split('-');
        if (parts.length === 3) {
            return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        }
        return new Date();
    }, [value]);

    const [viewYear, setViewYear] = useState(parsed.getFullYear());
    const [viewMonth, setViewMonth] = useState(parsed.getMonth());

    useEffect(() => {
        if (value) {
            const parts = value.split('-');
            if (parts.length === 3) {
                setViewYear(Number(parts[0]));
                setViewMonth(Number(parts[1]) - 1);
            }
        }
    }, [value]);

    // التنقل بين الشهور
    const handlePrevMonth = () => {
        if (viewMonth === 0) {
            setViewMonth(11);
            setViewYear(viewYear - 1);
        } else {
            setViewMonth(viewMonth - 1);
        }
    };

    const handleNextMonth = () => {
        if (viewMonth === 11) {
            setViewMonth(0);
            setViewYear(viewYear + 1);
        } else {
            setViewMonth(viewMonth + 1);
        }
    };

    // حسابات أيام الشهر والسبت كأول يوم
    const firstDayIndex = new Date(viewYear, viewMonth, 1).getDay();
    // Sunday=0, Monday=1, ..., Saturday=6 => offset from Saturday
    const startOffset = (firstDayIndex + 1) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    // فحص الأيام الماضية
    const isPastDate = (dayNum: number) => {
        const check = new Date(viewYear, viewMonth, dayNum, 23, 59, 59);
        const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        return check < todayStart;
    };

    const selectDay = (dayNum: number) => {
        const m = String(viewMonth + 1).padStart(2, '0');
        const d = String(dayNum).padStart(2, '0');
        onChange(`${viewYear}-${m}-${d}`);
    };

    // تواريخ سريعة
    const setQuickDate = (offsetDays: number) => {
        const d = new Date();
        d.setDate(d.getDate() + offsetDays);
        const yr = d.getFullYear();
        const mo = String(d.getMonth() + 1).padStart(2, '0');
        const dy = String(d.getDate()).padStart(2, '0');
        onChange(`${yr}-${mo}-${dy}`);
    };

    return (
        <div className="space-y-3.5 bg-slate-50/70 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80">
            {/* أزرار سريعة لاختيار التاريخ */}
            <div className="flex flex-wrap items-center gap-1.5 justify-center">
                <button
                    type="button"
                    onClick={() => setQuickDate(0)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-primary-500 hover:text-primary-600 transition-all cursor-pointer shadow-xs active:scale-95"
                >
                    اليوم
                </button>
                <button
                    type="button"
                    onClick={() => setQuickDate(1)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-primary-500 hover:text-primary-600 transition-all cursor-pointer shadow-xs active:scale-95"
                >
                    غداً
                </button>
                <button
                    type="button"
                    onClick={() => setQuickDate(2)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-primary-500 hover:text-primary-600 transition-all cursor-pointer shadow-xs active:scale-95"
                >
                    بعد غد
                </button>
                <button
                    type="button"
                    onClick={() => {
                        const d = new Date();
                        const day = d.getDay();
                        // Next Friday (Friday=5 in JS)
                        const diff = (5 - day + 7) % 7 || 7;
                        setQuickDate(diff);
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-primary-500 hover:text-primary-600 transition-all cursor-pointer shadow-xs active:scale-95"
                >
                    الجمعة القادمة
                </button>
            </div>

            {/* شريط رأس التقويم والشهر */}
            <div className="flex items-center justify-between px-2">
                <button
                    type="button"
                    onClick={handleNextMonth}
                    className="p-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer transition-colors"
                    title="الشهر القادم"
                >
                    <ChevronRight size={18} />
                </button>

                <div className="text-center">
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                        {ARABIC_MONTHS[viewMonth]} {viewYear}
                    </span>
                </div>

                <button
                    type="button"
                    onClick={handlePrevMonth}
                    className="p-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer transition-colors"
                    title="الشهر السابق"
                >
                    <ArrowLeft size={18} />
                </button>
            </div>

            {/* شبكة أيام الأسبوع */}
            <div className="grid grid-cols-7 gap-1 text-center">
                {WEEKDAYS_AR.map((w, idx) => (
                    <div 
                        key={w} 
                        className={`text-[11px] font-bold py-1 ${idx === 6 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}
                    >
                        {w}
                    </div>
                ))}

                {/* فراغات بداية الشهر */}
                {Array.from({ length: startOffset }).map((_, i) => (
                    <div key={`blank-${i}`} className="h-9" />
                ))}

                {/* أيام الشهر */}
                {Array.from({ length: daysInMonth }).map((_, i) => {
                    const dayNum = i + 1;
                    const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                    const isSelected = value === dateStr;
                    const isToday = todayIso === dateStr;
                    const isPast = isPastDate(dayNum);

                    return (
                        <button
                            key={dayNum}
                            type="button"
                            disabled={isPast}
                            onClick={() => selectDay(dayNum)}
                            className={`h-9 rounded-xl text-xs font-bold flex flex-col items-center justify-center transition-all cursor-pointer relative ${
                                isSelected
                                    ? 'bg-primary-600 text-white shadow-sm scale-105 z-10 font-bold'
                                    : isToday
                                    ? 'bg-primary-50 dark:bg-primary-950/60 text-primary-600 dark:text-primary-300 border border-primary-300 dark:border-primary-700 font-bold'
                                    : isPast
                                    ? 'text-slate-300 dark:text-slate-600 opacity-40 cursor-not-allowed'
                                    : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 hover:shadow-xs'
                            }`}
                        >
                            <span>{dayNum}</span>
                            {isToday && !isSelected && (
                                <span className="w-1 h-1 rounded-full bg-primary-600 dark:bg-primary-400 absolute bottom-1" />
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
};

/**
 * مكون الساعة التفاعلية لاختيار الوقت بلمسة واحدة
 */
const VisualClockPicker = ({
    value,
    onChange
}: {
    value: string;
    onChange: (timeStr: string) => void;
}) => {
    // تحليل الوقت (12h format: e.g. "04:30 PM")
    const { hour, minute, period } = useMemo(() => {
        let h = 4;
        let m = 0;
        let p = 'PM';
        if (value) {
            const parts = value.trim().split(' ');
            if (parts.length >= 2) {
                p = parts[1].toUpperCase() === 'AM' ? 'AM' : 'PM';
                const timeParts = parts[0].split(':');
                if (timeParts.length >= 2) {
                    h = parseInt(timeParts[0], 10) || 4;
                    m = parseInt(timeParts[1], 10) || 0;
                }
            }
        }
        return { hour: h, minute: m, period: p };
    }, [value]);

    const setTimeComponents = (newH: number, newM: number, newP: string) => {
        const hStr = String(newH).padStart(2, '0');
        const mStr = String(newM).padStart(2, '0');
        onChange(`${hStr}:${mStr} ${newP}`);
    };

    const togglePeriod = (p: 'AM' | 'PM') => {
        setTimeComponents(hour, minute, p);
    };

    const selectHour = (h: number) => {
        setTimeComponents(h, minute, period);
    };

    const selectMinute = (m: number) => {
        setTimeComponents(hour, m, period);
    };

    // زوايا الساعات 1 إلى 12
    const clockHours = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

    // زاوية عقرب الساعات
    const hourAngle = ((hour % 12) + minute / 60) * 30;

    return (
        <div className="space-y-4 bg-slate-50/70 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80">
            {/* شريط العرض الرقمي والصباح والمساء */}
            <div className="flex items-center justify-between bg-white dark:bg-slate-800 p-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
                <div className="flex items-center gap-2">
                    <div className="w-10 h-10 rounded-xl bg-primary-600 text-white flex items-center justify-center shadow-xs">
                        <Clock size={20} />
                    </div>
                    <div>
                        <div className="text-[11px] text-slate-400 font-bold">الوقت المحدد</div>
                        <div className="text-base font-bold text-slate-800 dark:text-slate-100 font-mono tracking-wider">
                            {String(hour).padStart(2, '0')}:{String(minute).padStart(2, '0')} {period === 'AM' ? 'صباحاً' : 'مساءً'}
                        </div>
                    </div>
                </div>

                {/* زر التبديل صباحاً ومساءً */}
                <div className="flex gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl">
                    <button
                        type="button"
                        onClick={() => togglePeriod('AM')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            period === 'AM'
                                ? 'bg-rose-500 text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-800'
                        }`}
                    >
                        ص
                    </button>
                    <button
                        type="button"
                        onClick={() => togglePeriod('PM')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            period === 'PM'
                                ? 'bg-blue-600 text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-800'
                        }`}
                    >
                        م
                    </button>
                </div>
            </div>

            {/* شكل الساعة الدائرية التفاعلية */}
            <div className="flex flex-col items-center justify-center py-2">
                <div className="relative w-56 h-56 rounded-full border-4 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-inner flex items-center justify-center">
                    {/* النقطة المركزية وعقرب الساعات */}
                    <div className="w-3.5 h-3.5 rounded-full bg-primary-600 z-20 shadow-xs" />
                    
                    {/* العقرب المتحرك */}
                    <div 
                        className="absolute w-1 bg-primary-600 rounded-full origin-bottom z-10 transition-transform duration-300 pointer-events-none"
                        style={{
                            height: '62px',
                            bottom: '50%',
                            transform: `rotate(${hourAngle}deg)`
                        }}
                    />

                    {/* أزرار الساعات حول الدائرة */}
                    {clockHours.map((h) => {
                        // زاوية كل ساعة بالراديان (الساعة 12 بالأعلى = -90 درجة)
                        const angleDeg = (h * 30) - 90;
                        const angleRad = (angleDeg * Math.PI) / 180;
                        const radius = 80; // بكسل من المركز
                        const x = Math.round(radius * Math.cos(angleRad));
                        const y = Math.round(radius * Math.sin(angleRad));

                        const isSelected = hour === h;

                        return (
                            <button
                                key={h}
                                type="button"
                                onClick={() => selectHour(h)}
                                style={{
                                    transform: `translate(${x}px, ${y}px)`
                                }}
                                className={`absolute w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all cursor-pointer ${
                                    isSelected
                                        ? 'bg-primary-600 text-white shadow-sm scale-110 font-bold z-20'
                                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                            >
                                {h}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* أزرار اختيار الدقائق السريعة */}
            <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 text-center">
                    اختيار الدقائق
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                    {[
                        { label: ':00 تماماً', val: 0 },
                        { label: ':15 وربع', val: 15 },
                        { label: ':30 ونصف', val: 30 },
                        { label: ':45 إلا ربع', val: 45 },
                    ].map((mItem) => {
                        const isSelected = minute === mItem.val;
                        return (
                            <button
                                key={mItem.val}
                                type="button"
                                onClick={() => selectMinute(mItem.val)}
                                className={`py-1.5 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer text-center ${
                                    isSelected
                                        ? 'bg-primary-600 text-white shadow-xs font-bold'
                                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-primary-400'
                                }`}
                            >
                                {mItem.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* مواعيد سريعة جاهزة بلمسة واحدة */}
            <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    أوقات الحجز الشائعة (اختر مباشرة):
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-1 max-h-24 overflow-y-auto p-1 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700/60 custom-scrollbar">
                    {QUICK_TIME_SLOTS.map((slot) => {
                        const isSelected = value === slot.value;
                        return (
                            <button
                                key={slot.value}
                                type="button"
                                onClick={() => onChange(slot.value)}
                                className={`py-1.5 px-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer text-center ${
                                    isSelected
                                        ? 'bg-primary-600 text-white font-bold'
                                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                                }`}
                            >
                                {slot.labelAr}
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export const ReservationsPage = ({ onNavigate }: { onNavigate?: (tab: string) => void }) => {
    const { state, t, language, addReservation, updateReservation, deleteReservation, addCustomer, updateCustomer, addToast } = useApp();
    const rtl = language === 'ar';

    const todayIso = useMemo(() => localIsoToday(), []);

    const activeLocationId = String(state.settings.currentLocationId || state.locations[0]?.id || '1');
    const resStats = useMemo(() => {
        const list = (state.reservations || []).filter(r => !r.locationId || String(r.locationId) === activeLocationId);
        const todayCount = list.filter(r => r.date === todayIso).length;
        const confirmedCount = list.filter(r => r.status === 'confirmed').length;
        const completedCount = list.filter(r => r.status === 'completed').length;
        const pendingCount = list.filter(r => r.status === 'pending').length;
        return {
            total: list.length,
            today: todayCount,
            confirmed: confirmedCount,
            completed: completedCount,
            pending: pendingCount
        };
    }, [state.reservations, todayIso, activeLocationId]);

    // حالة حقول الحجز الجديد
    const [name, setName] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [selectedCustomerId, setSelectedCustomerId] = useState(0);
    const [date, setDate] = useState(todayIso);
    const [time, setTime] = useState('04:00 PM');
    const [selectedService, setSelectedService] = useState('');
    const [selectedStaffId, setSelectedStaffId] = useState('');
    const [reservationStatus, setReservationStatus] = useState<'confirmed' | 'pending'>('confirmed');
    const [notes, setNotes] = useState('');
    const [showModal, setShowModal] = useState(false);

    // حالة نافذة الاستيراد الذكي للحجز من واتساب (Smart Paste)
    const [showSmartPasteModal, setShowSmartPasteModal] = useState(false);
    const [autoSendWhatsAppReply, setAutoSendWhatsAppReply] = useState(true);
    const [smartPasteText, setSmartPasteText] = useState('');
    const [smartParsedData, setSmartParsedData] = useState<{
        name: string;
        phone: string;
        staffId: string;
        staffName: string;
        date: string;
        time: string;
        serviceName: string;
        notes: string;
        code: string;
        status: 'confirmed' | 'pending';
    }>({
        name: '',
        phone: '',
        staffId: '',
        staffName: '',
        date: todayIso,
        time: '12:00 PM',
        serviceName: '',
        notes: '',
        code: '',
        status: 'confirmed',
    });

    const [vipPassRes, setVipPassRes] = useState<Reservation | null>(null);

    // حالة نافذة تأكيد رفض الحجز وسبب الرفض
    const [rejectingRes, setRejectingRes] = useState<Reservation | null>(null);
    const [rejectReason, setRejectReason] = useState<string>('الحلاق غير متاح في هذا التوقيت');
    const [customRejectReason, setCustomRejectReason] = useState<string>('');
    const [previewInvoiceModal, setPreviewInvoiceModal] = useState<{ res: Reservation; invoice: Invoice | null } | null>(null);

    // حالة نافذة إعدادات مواعيد الحجز والعطلات وإجازات الحلاقين
    const [showAdminSettings, setShowAdminSettings] = useState(false);
    const [adminSettingsTab, setAdminSettingsTab] = useState<'hours' | 'holidays' | 'leaves'>('hours');
    const [bookingConfig, setBookingConfig] = useState<{
        workingHours: {
            startTime: string;
            endTime: string;
            slotDurationMinutes: number;
        };
        weeklyOffDays: number[];
        holidays: { id: string; date: string; title: string }[];
        staffLeaves: { id: string; staffId: string; staffName: string; startDate: string; endDate: string; isSingleDay: boolean; reason: string }[];
    }>(() => {
        try {
            const local = localStorage.getItem('salon_booking_settings');
            if (local) return JSON.parse(local);
        } catch(e) {}
        return {
            workingHours: { startTime: '10:00', endTime: '23:30', slotDurationMinutes: 30 },
            weeklyOffDays: [],
            holidays: [],
            staffLeaves: []
        };
    });

    // حقول إضافة إجازة حلاق
    const [leaveStaffId, setLeaveStaffId] = useState('');
    const [leaveStartDate, setLeaveStartDate] = useState(todayIso);
    const [leaveEndDate, setLeaveEndDate] = useState(todayIso);
    const [leaveIsSingleDay, setLeaveIsSingleDay] = useState(true);
    const [leaveReason, setLeaveReason] = useState('إجازة سنوية');

    // حقول إضافة عطلة للصالون
    const [holidayDate, setHolidayDate] = useState(todayIso);
    const [holidayTitle, setHolidayTitle] = useState('');

    // سحب الإعدادات الحالية من Supabase عند الفتح
    useEffect(() => {
        pullBookingSettingsFromSupabase(state.settings.supabaseUrl, state.settings.supabaseKey).then(res => {
            if (res.ok && res.settings) {
                setBookingConfig(res.settings);
                try { localStorage.setItem('salon_booking_settings', JSON.stringify(res.settings)); } catch(e) {}
            }
        }).catch(() => {});
    }, [state.settings.supabaseUrl, state.settings.supabaseKey]);

    const handleToggleWeeklyOff = (dayIndex: number) => {
        setBookingConfig(prev => {
            const current = prev.weeklyOffDays || [];
            const exists = current.includes(dayIndex);
            const next = exists ? current.filter(d => d !== dayIndex) : [...current, dayIndex];
            return { ...prev, weeklyOffDays: next };
        });
    };

    const handleAddLeave = () => {
        if (!leaveStaffId) {
            addToast(rtl ? 'يرجى اختيار الحلاق أولاً' : 'Please select a staff member', 'error');
            return;
        }
        const staffObj = state.staff.find(s => String(s.id) === String(leaveStaffId));
        const newLeave = {
            id: `leave_${Date.now()}`,
            staffId: String(leaveStaffId),
            staffName: staffObj?.name || 'مصفف',
            startDate: leaveStartDate,
            endDate: leaveIsSingleDay ? leaveStartDate : leaveEndDate,
            isSingleDay: leaveIsSingleDay,
            reason: leaveReason.trim() || 'إجازة اعتيادية'
        };
        setBookingConfig(prev => ({
            ...prev,
            staffLeaves: [newLeave, ...(prev.staffLeaves || [])]
        }));
        addToast(rtl ? `تم تسجيل إجازة ${staffObj?.name}` : 'Staff leave registered', 'success');
        setLeaveReason('إجازة سنوية');
    };

    const handleDeleteLeave = (leaveId: string) => {
        setBookingConfig(prev => ({
            ...prev,
            staffLeaves: (prev.staffLeaves || []).filter(l => l.id !== leaveId)
        }));
        addToast(rtl ? 'تم حذف الإجازة' : 'Leave removed', 'info');
    };

    const handleAddHoliday = () => {
        if (!holidayTitle.trim() || !holidayDate) {
            addToast(rtl ? 'يرجى إدخال اسم العطلة وتاريخها' : 'Please provide holiday title & date', 'error');
            return;
        }
        const newHol = {
            id: `hol_${Date.now()}`,
            date: holidayDate,
            title: holidayTitle.trim()
        };
        setBookingConfig(prev => ({
            ...prev,
            holidays: [...(prev.holidays || []), newHol]
        }));
        setHolidayTitle('');
        addToast(rtl ? 'تمت إضافة العطلة بنجاح' : 'Holiday added', 'success');
    };

    const handleDeleteHoliday = (holId: string) => {
        setBookingConfig(prev => ({
            ...prev,
            holidays: (prev.holidays || []).filter(h => h.id !== holId)
        }));
        addToast(rtl ? 'تم حذف العطلة' : 'Holiday deleted', 'info');
    };

    const handleSaveAllBookingSettings = async () => {
        try {
            localStorage.setItem('salon_booking_settings', JSON.stringify(bookingConfig));
            await pushBookingSettingsToSupabase(bookingConfig, state.settings.supabaseUrl, state.settings.supabaseKey);
            addToast(rtl ? 'تم حفظ وتعميم إعدادات الحجز والإجازات سحابياً بنجاح' : 'Booking settings saved & synced to cloud', 'success');
            setShowAdminSettings(false);
        } catch(e: any) {
            addToast(rtl ? 'فشل حفظ الإعدادات سحابياً' : 'Failed to save settings', 'error');
        }
    };

    // مرحلة الخطوات (1: العميل والخدمة، 2: التاريخ، 3: الوقت، 4: المراجعة والتأكيد)
    const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

    // البحث عن عميل في الإكمال التلقائي
    const [customerQuery, setCustomerQuery] = useState('');
    const [showCustomerSuggestions, setShowCustomerSuggestions] = useState(false);
    const customerDropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (customerDropdownRef.current && !customerDropdownRef.current.contains(e.target as Node)) {
                setShowCustomerSuggestions(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const filteredCustomerSuggestions = useMemo(() => {
        const q = (customerQuery || '').trim().toLowerCase();
        if (!q) return state.customers.slice(0, 8);
        return state.customers.filter(c =>
            (c.name && c.name.toLowerCase().includes(q)) ||
            (c.phone && c.phone.includes(q))
        ).slice(0, 10);
    }, [customerQuery, state.customers]);

    // الخدمات المسجلة في النظام لاستخدامها كأزرار سريعة
    const availableServices = useMemo(() => {
        const services = state.items.filter(i => i.type === 'service');
        if (services.length > 0) return services.slice(0, 8);
        return [
            { id: '1', nameAr: 'قص شعر', nameEn: 'Haircut' },
            { id: '2', nameAr: 'حلاقة ذقن', nameEn: 'Beard Trim' },
            { id: '3', nameAr: 'قص + ذقن', nameEn: 'Hair & Beard' },
            { id: '4', nameAr: 'تنظيف وتفتيح بشرة', nameEn: 'Facial' },
            { id: '5', nameAr: 'استشوار وكرياتين', nameEn: 'Styling' },
            { id: '6', nameAr: 'صبغة وتلوين', nameEn: 'Coloring' },
            { id: '7', nameAr: 'باقة VIP كاملة', nameEn: 'VIP Package' },
        ];
    }, [state.items]);

    const activeStaff = useMemo(() => {
        const list = state.staff.filter(s => s.active !== false);
        return list.length > 0 ? list : state.staff;
    }, [state.staff]);

    const [showFilterModal, setShowFilterModal] = useState(false);
    const [activeFilters, setActiveFilters] = useState({ search: '', startDate: '', endDate: '', staffId: '' });
    const [cardFilter, setCardFilter] = useState<'all' | 'pending' | 'today' | 'confirmed' | 'completed'>('all');

    const resetForm = () => {
        setName('');
        setCustomerPhone('');
        setSelectedCustomerId(0);
        setCustomerQuery('');
        setDate(todayIso);
        setTime('04:00 PM');
        setSelectedService('');
        setSelectedStaffId('');
        setReservationStatus('confirmed');
        setNotes('');
        setStep(1);
    };

    // التحقق من صحة الخطوات قبل التقدم
    const handleNextStep = () => {
        if (step === 1) {
            const finalName = (name || customerQuery).trim();
            if (!finalName) {
                addToast(rtl ? 'يرجى إدخال اسم العميل أولاً' : 'Please enter customer name', 'error');
                return;
            }
            setStep(2);
        } else if (step === 2) {
            if (!date) {
                addToast(rtl ? 'يرجى اختيار تاريخ الموعد' : 'Please select date', 'error');
                return;
            }
            setStep(3);
        } else if (step === 3) {
            if (!time) {
                addToast(rtl ? 'يرجى اختيار وقت الموعد' : 'Please select time', 'error');
                return;
            }
            setStep(4);
        }
    };

    const handlePrevStep = () => {
        if (step > 1) {
            setStep((step - 1) as any);
        }
    };

    // حفظ الحجز النهائي
    const handleSaveReservation = () => {
        const finalName = (name || customerQuery).trim();
        if (!finalName) {
            addToast(rtl ? 'يرجى إدخال اسم العميل' : 'Please enter customer name', 'error');
            setStep(1);
            return;
        }

        let custId = selectedCustomerId;
        if (!custId) {
            const cleanP = customerPhone ? customerPhone.trim() : '';
            const existing = state.customers.find(c => 
                c.name.trim().toLowerCase() === finalName.toLowerCase() || 
                (cleanP && c.phone === cleanP)
            );
            if (existing) {
                custId = existing.id;
            } else {
                const newId = addCustomer({
                    name: finalName,
                    phone: cleanP,
                    creditLimit: 2000,
                    balance: 0,
                    locationId: state.settings.currentLocationId || '',
                    notes: 'تم تسجيله تلقائياً من شاشة الحجوزات'
                } as any);
                custId = typeof newId === 'number' ? newId : 0;
            }
        }

        const staffName = selectedStaffId ? getStaffName(selectedStaffId) : '';
        const currentBranch = state.branches?.find(b => b.id === state.settings.currentLocationId) || state.branches?.[0];
        const branchName = currentBranch ? currentBranch.name : 'الفرع الرئيسي';

        // التحقق من تداخل المواعيد لنفس المتخصص والحلاق لمنع الحجز المزدوج
        const targetMins = timeStringToMinutes(time);
        if (targetMins !== null) {
            const hasConflict = state.reservations.some(r => {
                if (r.status !== 'pending' && r.status !== 'confirmed') return false;
                if (r.locationId && String(r.locationId) !== activeLocationId) return false;
                if (r.date !== date) return false;
                const rMins = timeStringToMinutes(r.time);
                if (rMins === null || rMins !== targetMins) return false;
                
                // مطابقة الحلاق بالـ ID أو بالاسم المعالج
                if (selectedStaffId && r.staffId && r.staffId === selectedStaffId) return true;
                const rStaffName = (r as any).staffName || (r as any).staff_name || (r.staffId ? getStaffName(r.staffId) : '');
                if (staffName && rStaffName && normalizeStaffName(staffName) === normalizeStaffName(rStaffName)) return true;
                return false;
            });

            if (hasConflict) {
                addToast(
                    rtl 
                        ? `تنبيه: الساعة (${time}) محجوزة مسبقاً للمتخصص (${staffName || 'المحدد'}) يوم ${date}، يرجى اختيار موعد آخر منعاً لتداخل المواعيد!` 
                        : `Conflict: slot (${time}) is already booked for (${staffName}) on ${date}.`,
                    'error'
                );
                return;
            }
        }

        const newRes: Reservation = {
            id: crypto.randomUUID(),
            locationId: state.settings.currentLocationId || '1',
            customerId: custId,
            customerName: customerPhone ? `${finalName} (${customerPhone})` : finalName,
            phone: customerPhone ? customerPhone.trim() : '0000',
            date,
            time,
            serviceName: selectedService || 'حجز معاد في الصالون',
            notes: notes.trim(),
            status: reservationStatus,
            staffId: selectedStaffId || undefined,
            staffName: staffName,
            staff_name: staffName,
            branchName: branchName,
            branch_name: branchName,
        };

        addReservation(newRes);
        addToast(rtl ? `تم تسجيل موعد ${finalName} بنجاح` : 'Reservation added successfully', 'success');
        resetForm();
        setShowModal(false);
    };

    // معالج تحليل واستخراج بيانات الحجز من رسائل واتساب الذكية (Smart WhatsApp Parser)
    const parseWhatsAppReservation = (rawText: string) => {
        if (!rawText || !rawText.trim()) return;
        const clean = rawText.replace(/[\u200e\u200f]/gi, '');

        // 1. استخراج الاسم
        const mName = clean.match(/[*▪-]*\s*(?:الاسم|العميل|اسم العميل|باسم|Name|Customer)\s*[:：*▪-]*\s*([^\n\r▪*0-9]+)/i);
        let extractedName = mName ? mName[1].trim() : '';
        extractedName = extractedName.replace(/\s+(?:رقم|هاتف|موبايل|فرع|حلاق|كابتن).*$/u, '').trim();

        // 2. استخراج رقم الهاتف
        const mPhone = clean.match(/(?:01|٠١)[0-9\u0660-\u0669]{9}/);
        let extractedPhone = mPhone ? mPhone[0].trim() : '';
        if (extractedPhone) {
            extractedPhone = extractedPhone.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString());
        }

        // 3. استخراج الحلاق ومطابقته بقائمة موظفي الصالون
        const mStaff = clean.match(/[*▪-]*\s*(?:الحلاق|المصفف|حلاق|كابتن|الكابتن|Barber|Stylist)\s*[:：*▪-]*\s*([^\n\r▪*]+)/i);
        let extractedStaffText = mStaff ? mStaff[1].trim() : '';
        extractedStaffText = extractedStaffText.replace(/\s+(?:يوم|تاريخ|الساعة|الساعه|معاد).*$/u, '').trim();

        let matchedStaffId = '';
        let matchedStaffName = '';
        if (extractedStaffText && state.staff && state.staff.length > 0) {
            const cleanStaffQuery = extractedStaffText
                .replace(/^(?:حلاق|كابتن|المصفف|الكابتن)\s+/u, '')
                .trim()
                .toLowerCase();
            const found = state.staff.find(st => {
                const sName = (st.name || '').toLowerCase();
                return sName.includes(cleanStaffQuery) || cleanStaffQuery.includes(sName);
            });
            if (found) {
                matchedStaffId = found.id;
                matchedStaffName = found.name;
            }
        }
        if (!matchedStaffId && state.staff && state.staff.length > 0) {
            matchedStaffId = state.staff[0].id;
            matchedStaffName = state.staff[0].name;
        }

        // 4. استخراج التاريخ
        const mDate = clean.match(/(\d{4}[/-]\d{1,2}[/-]\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{4})/);
        let extractedDate = todayIso;
        if (mDate) {
            const parts = mDate[1].split(/[/-]/);
            if (parts.length === 3) {
                if (parts[0].length === 4) {
                    extractedDate = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
                } else {
                    extractedDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
                }
            }
        }

        // 5. استخراج الوقت وتنسيقه
        const mTime = clean.match(/[*▪-]*\s*(?:الساعة|الساعه|الوقت|الموعد|Time)\s*[:：*▪-]*\s*([^\n\r▪*]+)/i);
        let extractedTime = mTime ? mTime[1].trim() : '';
        if (!extractedTime) {
            const tMatch = clean.match(/(\d{1,2}:\d{2}\s*(?:\|\s*)?(?:AM|PM|am|pm|مساءً|صباحاً|م|ص)?)/i);
            if (tMatch) extractedTime = tMatch[1].trim();
        }
        if (!extractedTime) extractedTime = '12:00 PM';
        extractedTime = extractedTime.replace(/\s*\|\s*/g, ' ').trim();

        // 6. استخراج الملاحظات والخدمة
        const mNotes = clean.match(/[*▪-]*\s*(?:ملاحظات|الخدمة|الخدمات|طلب|Notes|Service)\s*[:：*▪-]*\s*([^\n\r▪*]+)/i);
        const extractedNotes = mNotes ? mNotes[1].trim() : '';

        // 7. استخراج كود الحجز إن وجد
        const mCode = clean.match(/[*▪-]*\s*(?:كود الحجز|كود|الكود|Code)\s*[:：*▪-]*\s*#?([A-Za-z0-9_-]+)/i);
        const extractedCode = mCode ? mCode[1].trim() : '';

        setSmartParsedData({
            name: extractedName,
            phone: extractedPhone,
            staffId: matchedStaffId,
            staffName: matchedStaffName,
            date: extractedDate,
            time: extractedTime,
            serviceName: extractedNotes || (rtl ? 'حلاقة وعناية' : 'Haircut & Styling'),
            notes: extractedNotes,
            code: extractedCode,
            status: 'confirmed',
        });
    };

    const handleSmartPasteFromClipboard = async () => {
        try {
            const text = await navigator.clipboard.readText();
            if (!text || !text.trim()) {
                addToast(rtl ? 'الحافظة فارغة، يرجى نسخ رسالة الحجز أولاً' : 'Clipboard is empty', 'warning');
                return;
            }
            setSmartPasteText(text);
            parseWhatsAppReservation(text);
            addToast(rtl ? 'تم قراءة الرسالة واستخراج البيانات تلقائياً!' : 'Parsed from clipboard!', 'success');
        } catch {
            addToast(rtl ? 'يرجى لصق الرسالة يدوياً في المربع أدناه' : 'Please paste text manually', 'info');
        }
    };

    const handleSaveSmartReservation = (goToInvoice: boolean = false) => {
        const finalName = (smartParsedData.name || '').trim();
        if (!finalName) {
            addToast(rtl ? 'يرجى إدخال اسم العميل أولاً' : 'Please enter customer name', 'error');
            return;
        }

        const cleanP = (smartParsedData.phone || '').trim();
        let custId = 0;
        const existing = state.customers.find(c =>
            (cleanP && c.phone && c.phone.trim() === cleanP) ||
            c.name.trim().toLowerCase() === finalName.toLowerCase()
        );

        if (existing) {
            custId = existing.id;
            if (cleanP && existing.phone && existing.phone.trim() === cleanP && existing.name.trim().toLowerCase() !== finalName.toLowerCase()) {
                updateCustomer({ ...existing, name: finalName });
            }
        } else {
            const newId = addCustomer({
                name: finalName,
                phone: cleanP,
                creditLimit: 2000,
                balance: 0,
                locationId: state.settings.currentLocationId || '',
                notes: 'تم تسجيله تلقائياً عبر استيراد حجز واتساب'
            } as any);
            custId = typeof newId === 'number' ? newId : 0;
        }

        const resId = crypto.randomUUID();
        const newRes: Reservation = {
            id: resId,
            locationId: activeLocationId,
            customerId: custId,
            customerName: cleanP ? `${finalName} (${cleanP})` : finalName,
            date: smartParsedData.date,
            time: smartParsedData.time,
            serviceName: smartParsedData.serviceName || (rtl ? 'حلاقة وعناية' : 'Haircut & Styling'),
            notes: smartParsedData.code ? `كود الحجز: #${smartParsedData.code}${smartParsedData.notes ? ` · ${smartParsedData.notes}` : ''}` : smartParsedData.notes,
            status: smartParsedData.status,
            staffId: smartParsedData.staffId || undefined,
        };

        addReservation(newRes);
        addToast(rtl ? `تم إدراج وتأكيد موعد ${finalName} بنجاح!` : 'Smart reservation saved successfully!', 'success');
        
        if (autoSendWhatsAppReply && cleanP) {
            try {
                handleSendWhatsAppMessage(newRes);
            } catch {
                // Ignore popup blocker errors
            }
        }

        if (goToInvoice) {
            sessionStorage.setItem('pending_pos_reservation', JSON.stringify({
                customerName: finalName,
                phone: cleanP,
                staffId: newRes.staffId,
                serviceName: newRes.serviceName,
                notes: `حجز موعد ${newRes.date} ${newRes.time}`
            }));
            if (onNavigate) {
                onNavigate('create_invoice');
            } else {
                window.location.hash = '#/create_invoice';
            }
        }

        setShowSmartPasteModal(false);
        setSmartPasteText('');
    };

    // اختصار لوحة المفاتيح لفتح نافذة اللصق الذكي مباشرة (Alt+V أو Ctrl+Shift+V)
    useEffect(() => {
        const handleSmartKeyShortcut = (e: KeyboardEvent) => {
            if ((e.altKey && e.key.toLowerCase() === 'v') || ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'v')) {
                e.preventDefault();
                setShowSmartPasteModal(true);
                handleSmartPasteFromClipboard();
            }
        };
        window.addEventListener('keydown', handleSmartKeyShortcut);
        return () => window.removeEventListener('keydown', handleSmartKeyShortcut);
    }, [state.staff, state.settings.currentLocationId]);

    // تنسيق التاريخ للعرض باللغة العربية
    const formatDateDisplay = (isoDate: string) => {
        if (!isoDate) return '';
        try {
            const parts = isoDate.split('-');
            if (parts.length === 3) {
                const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
                return d.toLocaleDateString(rtl ? 'ar-EG' : 'en-US', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric'
                });
            }
        } catch {
            // fallback
        }
        return isoDate;
    };

    // تنسيق التاريخ والوقت للموعد وفق طلب المستخدم:
    // يسجل الوقت واسفله التاريخ مثل:
    // 12:00 | PM
    // 1/1/2027
    const formatAppointmentDate = (dateStr: string): string => {
        if (!dateStr) return '-';
        try {
            const parts = dateStr.split('-');
            if (parts.length === 3) {
                const y = parts[0];
                const m = parseInt(parts[1], 10);
                const d = parseInt(parts[2], 10);
                return `${d}/${m}/${y}`;
            }
        } catch {}
        return dateStr;
    };

    const formatAppointmentTime = (timeStr: string): string => {
        if (!timeStr) return '-';
        let s = timeStr.trim();
        s = s.replace(/\s*م\s*$/, ' PM').replace(/\s*ص\s*$/, ' AM');
        if (s.includes(' | ')) return s;
        const m = s.match(/^(\d{1,2}:\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
        if (m) {
            const hhmm = m[1];
            const period = m[2] ? m[2].toUpperCase() : '';
            return period ? `${hhmm} | ${period}` : hhmm;
        }
        if (/[\s]+[Pp][Mm]/.test(s)) return s.replace(/[\s]+[Pp][Mm]/, ' | PM');
        if (/[\s]+[Aa][Mm]/.test(s)) return s.replace(/[\s]+[Aa][Mm]/, ' | AM');
        return s;
    };

    const extractCustomerInfo = (r: Partial<Reservation> | null | undefined) => {
        const rawName = (r?.customerName || (r as any)?.customer_name || '').trim();
        const pMatch = rawName ? rawName.match(/\(([^)]+)\)/) : null;
        const rawPhone = (r as any)?.phone || (pMatch ? pMatch[1] : (state.customers.find(c => c.id === r?.customerId)?.phone || ''));
        const cleanPhone = (rawPhone || '').replace(/[^0-9+]/g, '');
        const cleanCustomerName = rawName ? rawName.replace(/\s*\([^)]*\)/, '').trim() : 'عميل بدون اسم';
        return { rawName, cleanCustomerName, rawPhone, cleanPhone };
    };

    const getStaffName = (id?: string | number, fallbackName?: string) => {
        const direct = (fallbackName || '').trim();

        // 1. محاولة إيجاد الحلاق بواسطة معرف الـ id في قائمة موظفي الصالون
        if (id && String(id).trim() !== '' && String(id).trim() !== '0') {
            const found = state.staff.find(s => 
                String(s.id).trim() === String(id).trim() || 
                s.name.trim().toLowerCase() === String(id).trim().toLowerCase()
            );
            if (found?.name) return found.name;
        }

        // 2. إذا توفر اسم الحلاق المباشر من الحجز (مثل staffName أو staff_name)
        if (direct && direct !== 'any' && direct !== 'any_available' && direct !== 'أي متخصص' && direct !== 'أي متخصص متاح') {
            const foundByName = state.staff.find(s => 
                s.name.trim().toLowerCase() === direct.toLowerCase() ||
                s.name.replace(/^(حلاق|مصفف|كوافير)\s+/, '').trim().toLowerCase() === direct.replace(/^(حلاق|مصفف|كوافير)\s+/, '').trim().toLowerCase()
            );
            if (foundByName?.name) return foundByName.name;
            return direct;
        }

        // 3. إذا كان الـ id نفسه يحمل اسم الحلاق كنص وليس رقماً أو معرفاً تقنياً
        const rawId = String(id || '').trim();
        const looksLikeUuidOrTechId = /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(rawId) || /^(staff_|emp_|user_|id_)/i.test(rawId) || (rawId.length > 16 && /[0-9]/.test(rawId) && !/\s/.test(rawId));
        if (id && isNaN(Number(id)) && rawId !== 'any' && rawId !== 'undefined' && rawId !== 'null' && !looksLikeUuidOrTechId) {
            return rawId;
        }

        return rtl ? 'حلاق غير محدد' : 'Unassigned';
    };

    const filteredReservations = state.reservations.filter(r => {
        if (r.locationId && String(r.locationId) !== activeLocationId) return false;
        
        // تصفية حسب البطاقة الإحصائية المحددة
        if (cardFilter !== 'all') {
            if (cardFilter === 'pending' && r.status !== 'pending') return false;
            if (cardFilter === 'confirmed' && r.status !== 'confirmed') return false;
            if (cardFilter === 'completed' && r.status !== 'completed') return false;
            if (cardFilter === 'today' && r.date !== todayIso) return false;
        }

        const query = (activeFilters.search || '').toLowerCase().trim();
        let matchesSearch = true;
        if (query) {
            const { rawName, cleanCustomerName, rawPhone, cleanPhone } = extractCustomerInfo(r);
            const barberName = getStaffName(r.staffId, r.staffName || (r as any).staff_name || (r.payload as any)?.staff_name).toLowerCase();
            const notes = (r.notes || '').toLowerCase();
            const dateStr = String(r.date || '');
            const timeStr = String(r.time || '').toLowerCase();
            const serviceStr = String(r.service || (r as any).serviceName || '').toLowerCase();
            const idStr = String(r.id || '').toLowerCase();
            const parts = dateStr.split(/[-/]/);
            const altDate1 = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : '';
            const altDate2 = parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : '';

            matchesSearch = rawName.toLowerCase().includes(query) || 
                            cleanCustomerName.toLowerCase().includes(query) ||
                            rawPhone.toLowerCase().includes(query) || 
                            cleanPhone.toLowerCase().includes(query) ||
                            barberName.includes(query) ||
                            notes.includes(query) ||
                            serviceStr.includes(query) ||
                            idStr.includes(query) ||
                            timeStr.includes(query) || 
                            dateStr.includes(query) ||
                            altDate1.includes(query) ||
                            altDate2.includes(query);
        }
        let matchesDate = true;
        if (activeFilters.startDate && r.date < activeFilters.startDate) matchesDate = false;
        if (activeFilters.endDate && r.date > activeFilters.endDate) matchesDate = false;
        const matchesStaff = activeFilters.staffId ? r.staffId === activeFilters.staffId : true;
        return matchesSearch && matchesDate && matchesStaff;
    });

    // ترتيب الحجوزات: الطلبات الجديدة والواردة أولاً في الأعلى، والقديمة بالأسفل
    const sortedReservations = useMemo(() => {
        const getReservationOrderTime = (r: Reservation): number => {
            // 1. وقت الإنشاء الصريح
            const rawCreated = (r as any).created_at || (r as any).createdAt || (r as any).payload?.created_at || (r as any).payload?.createdAt || (r as any).updated_at;
            if (rawCreated) {
                const t = new Date(rawCreated).getTime();
                if (!isNaN(t) && t > 0) return t;
            }

            // 2. الطابع الزمني المضمن في المعرف (ID) مثل res_1795941197413_6751
            const idStr = String(r.id || '');
            const idMatch = idStr.match(/(\d{10,13})/);
            if (idMatch) {
                const num = Number(idMatch[1]);
                if (!isNaN(num) && num > 1000000000) {
                    return num < 10000000000 ? num * 1000 : num;
                }
            }

            // 3. موعد الحجز وتوقيته (تاريخ ووقت الموعد)
            if (r.date) {
                const cleanDate = String(r.date).replace(/\//g, '-');
                const parts = cleanDate.split('-');
                let isoDate = cleanDate;
                if (parts.length === 3) {
                    if (parts[0].length === 4) {
                        isoDate = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
                    } else if (parts[2].length === 4) {
                        isoDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
                    }
                }
                const d = new Date(isoDate);
                if (!isNaN(d.getTime())) {
                    const timeMatch = String(r.time || '').match(/(\d{1,2}):(\d{2})/);
                    if (timeMatch) {
                        let h = parseInt(timeMatch[1], 10);
                        const m = parseInt(timeMatch[2], 10);
                        const isPm = /pm|م|مساء/i.test(String(r.time));
                        const isAm = /am|ص|صباح/i.test(String(r.time));
                        if (isPm && h < 12) h += 12;
                        if (isAm && h === 12) h = 0;
                        d.setHours(h, m, 0, 0);
                    }
                    return d.getTime();
                }
            }

            return 0;
        };

        return [...filteredReservations].sort((a, b) => {
            // الطلبات قيد الانتظار (الطلبات الجديدة الواردة من العملاء) تتصدر القائمة أولاً
            const aPending = a.status === 'pending' ? 1 : 0;
            const bPending = b.status === 'pending' ? 1 : 0;
            if (aPending !== bPending) {
                return bPending - aPending;
            }

            // ثم الترتيب تنازلياً من الأحدث إلى الأقدم (الجديدة فوق والقديمة تحت)
            const timeA = getReservationOrderTime(a);
            const timeB = getReservationOrderTime(b);
            if (timeA !== timeB) {
                return timeB - timeA;
            }

            // في حال تساوي التوقيت، نرتب حسب التاريخ والوقت تنازلياً
            const dateA = `${a.date || ''} ${a.time || ''}`;
            const dateB = `${b.date || ''} ${b.time || ''}`;
            return dateB.localeCompare(dateA);
        });
    }, [filteredReservations]);

    const activeBranch = useMemo(() => {
        return state.locations.find(l => String(l.id) === activeLocationId) || state.locations[0];
    }, [state.locations, activeLocationId]);

    const activeStaffCount = useMemo(() => {
        return (state.staff || []).filter(s => s.active !== false).length || 1;
    }, [state.staff]);

    const todayBookingsCount = useMemo(() => {
        const todayIso = localIsoToday();
        return (state.reservations || []).filter(r => r.date === todayIso && (!r.locationId || String(r.locationId) === activeLocationId) && r.status !== 'cancelled').length;
    }, [state.reservations, activeLocationId]);

    const occupancyPercentage = useMemo(() => {
        const capacity = Math.max(1, activeStaffCount * 8);
        return Math.min(100, Math.round((todayBookingsCount / capacity) * 100));
    }, [todayBookingsCount, activeStaffCount]);

    const handleSendWhatsAppMessage = (res: Reservation) => {
        const barberName = getStaffName(res.staffId, res.staffName || (res as any).staff_name || (res.payload as any)?.staff_name);
        const { cleanCustomerName: cleanName, cleanPhone } = extractCustomerInfo(res);
        if (!cleanPhone) {
            addToast(rtl ? 'رقم هاتف العميل غير متوفر للمراسلة' : 'Customer phone not available', 'error');
            return;
        }

        const timeFormatted = formatAppointmentTime(res.time);
        const dateFormatted = formatAppointmentDate(res.date);
        const branchName = activeBranch?.name || 'Flare One Barbershop';

        const msg = `أهلاً بك أستاذ ${cleanName} في صالون Flare One\n\nيسعدنا تأكيد تفاصيل موعدك المحجوز لدينا:\n- المصفف: ${barberName}\n- الوقت: ${timeFormatted}\n- التاريخ: ${dateFormatted}\n- الفرع: ${branchName}\n\nنتشرف بحضورك ونتمنى لك تجربة استثنائية.`;

        const waPhone = cleanPhone.startsWith('0') ? '2' + cleanPhone : cleanPhone;
        const url = `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`;
        window.open(url, '_blank');
        addToast(rtl ? `تم تجهيز رسالة تأكيد الحجز لأستاذ ${cleanName}` : 'WhatsApp message prepared', 'success');
    };

    const handlePrintVipTicket = (res: Reservation) => {
        const printWindow = window.open('', '', 'width=450,height=600');
        if (!printWindow) return;

        const barberName = getStaffName(res.staffId, res.staffName || (res as any).staff_name || (res.payload as any)?.staff_name);
        const { cleanCustomerName: cleanName, rawPhone: pPhone } = extractCustomerInfo(res);
        const timeFormatted = formatAppointmentTime(res.time);
        const dateFormatted = formatAppointmentDate(res.date);

        const html = `
            <!DOCTYPE html>
            <html dir="${rtl ? 'rtl' : 'ltr'}">
            <head>
                <meta charset="utf-8" />
                <title>تذكرة موعد صالون Flare One</title>
                <style>
                    @media print {
                        @page { size: 80mm auto; margin: 0; }
                        body { margin: 0; padding: 6px; width: 76mm; }
                    }
                    * { box-sizing: border-box; margin: 0; padding: 0; }
                    body { font-family: 'Tahoma', 'Cairo', Arial, sans-serif; font-weight: 700; padding: 10px 8px; width: 76mm; margin: 0 auto; color: #000; font-size: 11px; text-align: center; background: #fff; }
                    .header { border-bottom: 2px dashed #333; padding-bottom: 8px; margin-bottom: 8px; }
                    .salon-name { font-size: 15px; font-weight: 900; letter-spacing: 0.5px; }
                    .salon-sub { font-size: 9px; color: #555; margin-top: 2px; }
                    .ticket-title { font-size: 11px; font-weight: 800; background: #111; color: #fff; padding: 3px 8px; border-radius: 4px; display: inline-block; margin: 6px 0; }
                    .info-box { text-align: ${rtl ? 'right' : 'left'}; margin: 8px 0; border: 1px solid #ddd; border-radius: 8px; padding: 8px; font-size: 10px; }
                    .info-row { display: flex; justify-content: space-between; padding: 3px 0; border-bottom: 1px dotted #e5e5e5; }
                    .info-row:last-child { border-bottom: none; }
                    .info-label { font-weight: bold; color: #555; }
                    .info-value { font-weight: 800; }
                    .timing-box { background: #f8fafc; border: 1.5px solid #0f172a; border-radius: 8px; padding: 8px; margin: 8px 0; }
                    .timing-time { font-size: 16px; font-weight: 900; font-family: monospace; letter-spacing: 0.5px; }
                    .timing-date { font-size: 11px; font-weight: 700; color: #475569; margin-top: 2px; }
                    .footer { border-top: 1px dashed #333; padding-top: 6px; margin-top: 8px; font-size: 9px; color: #64748b; }
                </style>
            </head>
            <body>
                <div class="header">
                    <div class="salon-name">FLARE ONE BARBERSHOP</div>
                    <div class="salon-sub">صالون الحلاقة والعناية الرجالية الفاخرة</div>
                    <div class="ticket-title">تذكرة موعد مؤكد</div>
                </div>

                <div class="timing-box">
                    <div style="font-size: 10px; font-weight: bold; color: #64748b; margin-bottom: 2px;">الموعد المحجوز</div>
                    <div class="timing-time">${timeFormatted}</div>
                    <div class="timing-date">${dateFormatted}</div>
                </div>

                <div class="info-box">
                    <div class="info-row">
                        <span class="info-label">العميل:</span>
                        <span class="info-value">${cleanName}</span>
                    </div>
                    ${pPhone ? `
                    <div class="info-row">
                        <span class="info-label">الهاتف:</span>
                        <span class="info-value" dir="ltr">${pPhone}</span>
                    </div>` : ''}
                    <div class="info-row">
                        <span class="info-label">المصفف:</span>
                        <span class="info-value">${barberName}</span>
                    </div>
                    <div class="info-row">
                        <span class="info-label">الفرع:</span>
                        <span class="info-value">${activeBranch?.name || 'الفرع الرئيسي'}</span>
                    </div>
                    ${res.notes ? `
                    <div class="info-row">
                        <span class="info-label">ملاحظات:</span>
                        <span class="info-value">${res.notes}</span>
                    </div>` : ''}
                </div>

                <div class="footer">
                    <div>نتشرف بزيارتكم دائماً ونرجو الحضور قبل الموعد بـ 5 دقائق</div>
                    <div style="margin-top: 3px; font-family: monospace; font-size: 8px;">REF: #${res.id} • ${new Date().toLocaleDateString('ar-EG')}</div>
                </div>
            </body>
            </html>
        `;

        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.onload = () => {
            try { printWindow.focus(); printWindow.print(); } catch {}
            setTimeout(() => { try { printWindow.close(); } catch {} }, 500);
        };
    };

    const handleConfirmReject = () => {
        if (!rejectingRes) return;
        const { cleanCustomerName: cName, cleanPhone: pPhone } = extractCustomerInfo(rejectingRes);
        const chosenReason = rejectReason === 'سبب آخر'
            ? (customRejectReason.trim() || 'بناءً على ظروف الصالون')
            : (rejectReason || customRejectReason.trim() || 'بناءً على ظروف الصالون');

        const updatedNotes = rejectingRes.notes
            ? `${rejectingRes.notes} [سبب الرفض: ${chosenReason}]`
            : `[سبب الرفض: ${chosenReason}]`;

        updateReservation({
            ...rejectingRes,
            status: 'cancelled',
            notes: updatedNotes
        });

        addToast(rtl ? `تم رفض حجز ${cName} وتسجيل السبب` : 'Booking rejected', 'info');

        if (pPhone) {
            pushCustomerNotificationToSupabase({
                phone: pPhone,
                title: 'إشعار بخصوص حجزك في Flare One',
                body: `نعتذر منك، تم رفض / إلغاء موعدك بتاريخ ${rejectingRes.date} الساعة ${rejectingRes.time}. سبب الرفض: ${chosenReason}. يمكنك حجز موعد جديد في أي وقت يناسبك.`
            }, state.settings.supabaseUrl, state.settings.supabaseKey).catch(() => {});
        }

        setRejectingRes(null);
        setRejectReason('الحلاق غير متاح في هذا التوقيت');
        setCustomRejectReason('');
    };

    const handleExportExcel = () => {
        if (sortedReservations.length === 0) {
            addToast(rtl ? 'لا توجد حجوزات لتصديرها' : 'No reservations to export', 'info');
            return;
        }
        const headers = rtl
            ? ['م', 'اسم العميل', 'رقم الهاتف', 'الحلاق', 'التاريخ', 'الوقت', 'الحالة', 'ملاحظات']
            : ['#', 'Customer Name', 'Phone', 'Barber', 'Date', 'Time', 'Status', 'Notes'];
        const rows = sortedReservations.map((r, idx) => {
            const { cleanCustomerName, cleanPhone } = extractCustomerInfo(r);
            const barberName = getStaffName(r.staffId, r.staffName || (r as any).staff_name || (r.payload as any)?.staff_name);
            const statusText = r.status === 'confirmed'
                ? (rtl ? 'مؤكد' : 'Confirmed')
                : r.status === 'pending'
                ? (rtl ? 'قيد الانتظار' : 'Pending')
                : r.status === 'completed'
                ? (rtl ? 'مكتمل' : 'Completed')
                : r.status === 'cancelled'
                ? (rtl ? 'ملغي' : 'Cancelled')
                : String(r.status || '—');
            return [
                idx + 1,
                cleanCustomerName || '—',
                cleanPhone || '—',
                barberName || '—',
                formatAppointmentDate(r.date),
                formatAppointmentTime(r.time),
                statusText,
                r.notes || '—',
            ];
        });
        exportToCSV(`سجل_الحجوزات_${localIsoToday()}`, headers, rows);
        addToast(rtl ? 'تم تصدير سجل الحجوزات بصيغة Excel بنجاح' : 'Reservations exported to Excel', 'success');
    };

    const handleExportPDF = () => {
        const printWindow = window.open('', '', 'width=960,height=700');
        if (!printWindow) {
            addToast(rtl ? 'يرجى السماح بالنوافذ المنبثقة للطباعة' : 'Please allow popups to print', 'error');
            return;
        }

        const esc = (s: any) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const activeBranchName = state.locations.find(l => String(l.id) === String(activeLocationId))?.name || state.settings.shopName || 'Flare One';

        const rowsHtml = sortedReservations.map((r, idx) => {
            const { cleanCustomerName, cleanPhone } = extractCustomerInfo(r);
            const barberName = getStaffName(r.staffId, r.staffName || (r as any).staff_name || (r.payload as any)?.staff_name);
            const statusText = r.status === 'confirmed'
                ? (rtl ? 'مؤكد' : 'Confirmed')
                : r.status === 'pending'
                ? (rtl ? 'قيد الانتظار' : 'Pending')
                : r.status === 'completed'
                ? (rtl ? 'مكتمل' : 'Completed')
                : r.status === 'cancelled'
                ? (rtl ? 'ملغي' : 'Cancelled')
                : String(r.status || '—');

            return `
                <tr>
                    <td class="num">${idx + 1}</td>
                    <td>${esc(cleanCustomerName || '—')}</td>
                    <td dir="ltr" class="num">${esc(cleanPhone || '—')}</td>
                    <td>${esc(barberName || '—')}</td>
                    <td dir="ltr" class="num">${esc(formatAppointmentTime(r.time))}<br/><span class="sub">${esc(formatAppointmentDate(r.date))}</span></td>
                    <td class="center">${esc(statusText)}</td>
                    <td>${esc(r.notes || '—')}</td>
                </tr>
            `;
        }).join('');

        const html = `
            <!doctype html>
            <html dir="${rtl ? 'rtl' : 'ltr'}">
            <head>
                <meta charset="utf-8" />
                <title>${esc(t('reservations_list'))}</title>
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
                        font-size: 13px;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    .header { border-bottom: 2.5px solid #000000; padding-bottom: 10px; margin-bottom: 12px; }
                    .header h2 { margin: 0; font-size: 20px; font-weight: 800; color: #000000; }
                    .meta { font-size: 12px; color: #1e293b; margin-top: 4px; font-weight: 700; }
                    table { width: 100%; border-collapse: collapse; border: 1.5px solid #000000; }
                    th, td { border: 1px solid #334155; padding: 8px 9px; text-align: ${rtl ? 'right' : 'left'}; color: #000000; font-weight: 700; }
                    th { background-color: #e2e8f0; font-size: 13px; font-weight: 800; border-bottom: 2px solid #000000; }
                    tbody tr:nth-child(even) { background-color: #f8fafc; }
                    .num { font-family: 'Tahoma', Arial, sans-serif; white-space: nowrap; }
                    .center { text-align: center; }
                    .sub { font-size: 11px; color: #334155; }
                </style>
            </head>
            <body>
                <div class="header">
                    <h2>${rtl ? 'تقرير الحجوزات والمواعيد' : 'Reservations Report'} — ${esc(activeBranchName)}</h2>
                    <div class="meta">${rtl ? 'تاريخ الطباعة:' : 'Printed:'} ${new Date().toLocaleDateString(rtl ? 'ar-EG' : 'en-US')} — ${new Date().toLocaleTimeString(rtl ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit', hour12: true })} • ${rtl ? 'عدد الحجوزات:' : 'Count:'} ${sortedReservations.length}</div>
                </div>
                <table>
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>${esc(t('customer_name'))}</th>
                            <th>${rtl ? 'رقم الهاتف' : 'Phone'}</th>
                            <th>${esc(t('barber'))}</th>
                            <th>${rtl ? 'الموعد' : 'Appointment'}</th>
                            <th class="center">${esc(t('status'))}</th>
                            <th>${rtl ? 'ملاحظات' : 'Notes'}</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml || `<tr><td colspan="7" class="center" style="padding:16px;">${rtl ? 'لا توجد حجوزات' : 'No reservations'}</td></tr>`}
                    </tbody>
                </table>
            </body>
            </html>
        `;

        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.onload = () => {
            setTimeout(() => {
                try { printWindow.focus(); printWindow.print(); } catch { /* ignore */ }
                setTimeout(() => { try { printWindow.close(); } catch { /* ignore */ } }, 600);
            }, 150);
        };
    };

    return (
        <div className="space-y-4">
            {/* الترويسة الرئيسية مع شريط البحث والفلترة والزر البارز */}
            {/* Header Toolbar: المنظم والمتناسق بدقة بدون انكسار الأزرار */}
            <div className="bg-white dark:bg-slate-800/80 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs backdrop-blur-sm space-y-3">
                {/* الصف الأول: العنوان والأزرار الإجرائية الرئيسية */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5">
                    <div>
                        <h2 className="text-lg md:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <Calendar className="text-primary-600 dark:text-primary-400" size={22} />
                            <span>{t('reservations_list')}</span>
                        </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                        {/* زر أوقات الحجز والإجازات */}
                        <button
                            type="button"
                            onClick={() => setShowAdminSettings(true)}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs shadow-xs transition-all cursor-pointer active:scale-95 border border-slate-300 dark:border-slate-600"
                            title={rtl ? 'إعداد ساعات عمل الحجز والعطلات وإجازات الحلاقين' : 'Booking Hours & Leaves Settings'}
                        >
                            <Clock size={15} className="text-primary-600 dark:text-primary-400" />
                            <span>{rtl ? 'أوقات الحجز والإجازات' : 'Hours & Leaves'}</span>
                        </button>

                        {/* زر حجز جديد البارز */}
                        <button 
                            type="button"
                            onClick={() => { resetForm(); setShowModal(true); }}
                            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition-all cursor-pointer active:scale-95 shrink-0"
                        >
                            <Plus size={18} />
                            <span>{t('new_reservation')}</span>
                        </button>
                    </div>
                </div>

                {/* الصف الثاني: شريط البحث والأدوات المساعدة */}
                <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-700/60">
                    <div className="relative flex-1 min-w-[240px]">
                        <Search className="absolute left-3.5 rtl:left-auto rtl:right-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" size={17} />
                        <input 
                            type="text" 
                            placeholder={rtl ? 'بحث عن حجز قديم أو حالي (الاسم، الهاتف، التاريخ، الحلاق...)' : 'Search past & current reservations...'} 
                            value={activeFilters.search}
                            onChange={(e) => setActiveFilters({ ...activeFilters, search: e.target.value })}
                            className="pl-9 pr-9 rtl:pr-10 rtl:pl-9 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 w-full outline-none focus:ring-2 focus:ring-emerald-500 transition-all text-xs font-bold shadow-xs placeholder:text-slate-400 dark:placeholder:text-slate-500"
                        />
                        {activeFilters.search && (
                            <button
                                type="button"
                                onClick={() => setActiveFilters({ ...activeFilters, search: '' })}
                                className="absolute right-2.5 rtl:right-auto rtl:left-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                                title={rtl ? 'مسح البحث' : 'Clear search'}
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    {cardFilter !== 'all' && (
                        <button
                            type="button"
                            onClick={() => setCardFilter('all')}
                            className="px-2.5 py-1.5 rounded-xl bg-primary-50 dark:bg-primary-950/60 border border-primary-300 dark:border-primary-700 text-primary-700 dark:text-primary-300 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-xs animate-fade-in hover:bg-primary-100"
                            title={rtl ? 'إلغاء تصفية البطاقة وعرض الكل' : 'Clear card filter'}
                        >
                            <span>
                                {cardFilter === 'pending' ? (rtl ? 'قيد الانتظار' : 'Pending') : cardFilter === 'today' ? (rtl ? 'حجوزات اليوم' : 'Today') : cardFilter === 'confirmed' ? (rtl ? 'مؤكدة' : 'Confirmed') : (rtl ? 'مكتملة' : 'Completed')}
                            </span>
                            <X size={12} />
                        </button>
                    )}

                    <Button variant="secondary" onClick={() => setShowFilterModal(true)} className="px-3 py-2 text-xs font-bold">
                        <Filter size={16} className="mr-1.5 rtl:mr-0 rtl:ml-1.5" />
                        <span>{t('filter')}</span>
                        {(activeFilters.startDate || activeFilters.endDate || activeFilters.staffId) && (
                            <span className="w-2 h-2 bg-red-500 rounded-full inline-block mr-1"></span>
                        )}
                    </Button>

                    <Button variant="secondary" onClick={handleExportExcel} className="px-3 py-2 text-xs font-bold hidden sm:flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70" title={rtl ? 'تصدير Excel' : 'Export Excel'}>
                        <Download size={16} />
                        <span>Excel</span>
                    </Button>

                    <Button variant="secondary" onClick={handleExportPDF} className="px-3 py-2 text-xs font-bold hidden sm:flex items-center gap-1.5" title={t('export_pdf')}>
                        <Printer size={16} />
                        <span>{rtl ? 'طباعة' : 'Print'}</span>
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

            {/* بطاقات إحصائيات الحجوزات الخمس الشاملة - قابلة للضغط والفلترة الفورية */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {/* 1. إجمالي الحجوزات (الكل) */}
                <button
                    type="button"
                    onClick={() => setCardFilter('all')}
                    className={`relative overflow-hidden rounded-2xl p-4 text-right transition-all cursor-pointer select-none border active:scale-95 text-inherit ${
                        cardFilter === 'all'
                            ? 'bg-primary-50/70 dark:bg-primary-950/40 border-primary-500 shadow-md ring-2 ring-primary-500/50 scale-[1.02]'
                            : 'bg-white dark:bg-slate-800/90 border-slate-200 dark:border-slate-700/80 shadow-sm hover:shadow-md hover:-translate-y-0.5'
                    }`}
                    title={rtl ? 'عرض كل الحجوزات' : 'Show all reservations'}
                >
                    <div className="flex items-center justify-between text-xs font-bold mb-1">
                        <span className="text-slate-500 dark:text-slate-400">{rtl ? 'إجمالي الحجوزات' : 'Total Bookings'}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border transition-colors ${
                            cardFilter === 'all'
                                ? 'bg-primary-500 text-white border-primary-500'
                                : 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800/40'
                        }`}>
                            {cardFilter === 'all' ? (rtl ? 'مفلتر ✓' : 'Active') : 'الكل'}
                        </span>
                    </div>
                    <div className="text-2xl font-extrabold text-primary-600 dark:text-primary-400 font-mono tracking-tight">
                        {resStats.total} <span className="text-xs font-bold text-slate-400">{rtl ? 'موعد' : 'res'}</span>
                    </div>
                </button>

                {/* 2. قيد الانتظار (جديد) */}
                <button
                    type="button"
                    onClick={() => setCardFilter(prev => prev === 'pending' ? 'all' : 'pending')}
                    className={`relative overflow-hidden rounded-2xl p-4 text-right transition-all cursor-pointer select-none border active:scale-95 text-inherit ${
                        cardFilter === 'pending'
                            ? 'bg-rose-500/15 dark:bg-rose-950/50 border-rose-500 shadow-md ring-2 ring-rose-500/70 scale-[1.02]'
                            : 'bg-white dark:bg-slate-800/90 border-rose-500/30 dark:border-rose-500/30 bg-rose-500/[0.02] shadow-sm hover:shadow-md hover:-translate-y-0.5'
                    }`}
                    title={rtl ? 'فلترة: الحجوزات قيد الانتظار فقط' : 'Filter pending reservations'}
                >
                    <div className="flex items-center justify-between text-xs font-bold mb-1">
                        <span className="text-rose-600 dark:text-rose-400">{rtl ? 'قيد الانتظار' : 'Pending'}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border transition-colors ${
                            cardFilter === 'pending'
                                ? 'bg-rose-500 text-white border-rose-500'
                                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
                        }`}>
                            {cardFilter === 'pending' ? (rtl ? 'مفلتر ✓' : 'Active') : 'جديد'}
                        </span>
                    </div>
                    <div className="text-2xl font-extrabold text-rose-500 font-mono tracking-tight">
                        {resStats.pending} <span className="text-xs font-bold text-slate-400">{rtl ? 'موعد' : 'res'}</span>
                    </div>
                </button>

                {/* 3. حجوزات اليوم (اليوم) */}
                <button
                    type="button"
                    onClick={() => setCardFilter(prev => prev === 'today' ? 'all' : 'today')}
                    className={`relative overflow-hidden rounded-2xl p-4 text-right transition-all cursor-pointer select-none border active:scale-95 text-inherit ${
                        cardFilter === 'today'
                            ? 'bg-slate-200/80 dark:bg-slate-700/80 border-slate-500 shadow-md ring-2 ring-slate-400 dark:ring-slate-500 scale-[1.02]'
                            : 'bg-white dark:bg-slate-800/90 border-slate-200 dark:border-slate-700/80 shadow-sm hover:shadow-md hover:-translate-y-0.5'
                    }`}
                    title={rtl ? 'فلترة: حجوزات اليوم فقط' : 'Filter today reservations'}
                >
                    <div className="flex items-center justify-between text-xs font-bold mb-1">
                        <span className="text-slate-700 dark:text-slate-300">{rtl ? 'حجوزات اليوم' : 'Today'}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border transition-colors ${
                            cardFilter === 'today'
                                ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 border-slate-800'
                                : 'bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                        }`}>
                            {cardFilter === 'today' ? (rtl ? 'مفلتر ✓' : 'Active') : 'اليوم'}
                        </span>
                    </div>
                    <div className="text-2xl font-extrabold text-slate-800 dark:text-slate-100 font-mono tracking-tight">
                        {resStats.today} <span className="text-xs font-bold text-slate-400">{rtl ? 'موعد' : 'res'}</span>
                    </div>
                </button>

                {/* 4. مؤكدة (مؤكد) */}
                <button
                    type="button"
                    onClick={() => setCardFilter(prev => prev === 'confirmed' ? 'all' : 'confirmed')}
                    className={`relative overflow-hidden rounded-2xl p-4 text-right transition-all cursor-pointer select-none border active:scale-95 text-inherit ${
                        cardFilter === 'confirmed'
                            ? 'bg-emerald-500/15 dark:bg-emerald-950/50 border-emerald-500 shadow-md ring-2 ring-emerald-500/70 scale-[1.02]'
                            : 'bg-white dark:bg-slate-800/90 border-slate-200 dark:border-slate-700/80 shadow-sm hover:shadow-md hover:-translate-y-0.5'
                    }`}
                    title={rtl ? 'فلترة: الحجوزات المؤكدة فقط' : 'Filter confirmed reservations'}
                >
                    <div className="flex items-center justify-between text-xs font-bold mb-1">
                        <span className="text-emerald-600 dark:text-emerald-400">{rtl ? 'مؤكدة' : 'Confirmed'}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border transition-colors ${
                            cardFilter === 'confirmed'
                                ? 'bg-emerald-500 text-white border-emerald-500'
                                : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40'
                        }`}>
                            {cardFilter === 'confirmed' ? (rtl ? 'مفلتر ✓' : 'Active') : 'مؤكد'}
                        </span>
                    </div>
                    <div className="text-2xl font-extrabold text-emerald-500 font-mono tracking-tight">
                        {resStats.confirmed} <span className="text-xs font-bold text-slate-400">{rtl ? 'موعد' : 'res'}</span>
                    </div>
                </button>

                {/* 5. مكتملة (مكتمل) */}
                <button
                    type="button"
                    onClick={() => setCardFilter(prev => prev === 'completed' ? 'all' : 'completed')}
                    className={`relative overflow-hidden rounded-2xl p-4 text-right transition-all cursor-pointer select-none border active:scale-95 text-inherit col-span-2 sm:col-span-1 ${
                        cardFilter === 'completed'
                            ? 'bg-blue-500/15 dark:bg-blue-950/50 border-blue-500 shadow-md ring-2 ring-blue-500/70 scale-[1.02]'
                            : 'bg-white dark:bg-slate-800/90 border-slate-200 dark:border-slate-700/80 shadow-sm hover:shadow-md hover:-translate-y-0.5'
                    }`}
                    title={rtl ? 'فلترة: الحجوزات المكتملة فقط' : 'Filter completed reservations'}
                >
                    <div className="flex items-center justify-between text-xs font-bold mb-1">
                        <span className="text-blue-600 dark:text-blue-400">{rtl ? 'مكتملة' : 'Completed'}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border transition-colors ${
                            cardFilter === 'completed'
                                ? 'bg-blue-500 text-white border-blue-500'
                                : 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800/40'
                        }`}>
                            {cardFilter === 'completed' ? (rtl ? 'مفلتر ✓' : 'Active') : 'مكتمل'}
                        </span>
                    </div>
                    <div className="text-2xl font-extrabold text-blue-500 font-mono tracking-tight">
                        {resStats.completed} <span className="text-xs font-bold text-slate-400">{rtl ? 'موعد' : 'res'}</span>
                    </div>
                </button>
            </div>

            {/* جدول الحجوزات المتناسق بحدود وخطوط واضحة بين الصفوف والأعمدة */}
            <Card id="reservations-table" className="overflow-hidden border-[1.5px] border-slate-300 dark:border-slate-600/80 shadow-md rounded-2xl animate-fade-in">
                <div className="w-full overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm text-left rtl:text-right table-fixed border-collapse">
                        <thead className="text-[11px] sm:text-xs text-slate-700 dark:text-slate-200 uppercase bg-slate-100 dark:bg-slate-800/95 border-b-2 border-slate-300 dark:border-slate-600 select-none">
                            <tr className="divide-x divide-slate-300/80 dark:divide-slate-700 rtl:divide-x-reverse">
                                <th className="w-[17%] px-3 py-3.5 font-extrabold">{t('customer_name')}</th>
                                <th className="w-[14%] px-3 py-3.5 font-extrabold">{rtl ? 'رقم الهاتف' : 'Phone Number'}</th>
                                <th className="w-[12%] px-3 py-3.5 font-extrabold">{t('barber')}</th>
                                <th className="w-[13%] px-3 py-3.5 font-extrabold">{rtl ? 'الموعد' : 'Appointment'}</th>
                                <th className="w-[10%] px-2 py-3.5 font-extrabold text-center">{t('status')}</th>
                                <th className="w-[11%] px-2.5 py-3.5 font-extrabold">{rtl ? 'ملاحظات' : 'Notes'}</th>
                                <th className="w-[23%] px-2.5 py-3.5 font-extrabold text-center">{rtl ? 'الإجراءات' : 'Actions'}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-700/80">
                            {sortedReservations.map(r => {
                                const { cleanCustomerName, rawPhone, cleanPhone } = extractCustomerInfo(r);

                                return (
                                <tr key={r.id} className="divide-x divide-slate-200/80 dark:divide-slate-700/60 rtl:divide-x-reverse odd:bg-transparent even:bg-slate-100/50 dark:even:bg-slate-800/35 hover:bg-emerald-50/50 dark:hover:bg-slate-700/45 transition-colors">
                                    <td className="px-3 py-3 text-slate-800 dark:text-slate-100 font-bold truncate">
                                        <span className="font-bold text-xs sm:text-sm tracking-wide text-slate-900 dark:text-slate-100 truncate block" title={cleanCustomerName}>{cleanCustomerName}</span>
                                    </td>
                                    <td className="px-3 py-3 text-slate-700 dark:text-slate-300 font-mono text-[11px] sm:text-xs">
                                        {cleanPhone ? (
                                            <div className="flex items-center justify-start">
                                                <a
                                                    href={`tel:${cleanPhone}`}
                                                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-bold transition-colors truncate"
                                                    title={rtl ? 'اتصال بالعميل' : 'Call customer'}
                                                >
                                                    <Phone size={11} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                                                    <span className="truncate" dir="ltr">{cleanPhone}</span>
                                                </a>
                                            </div>
                                        ) : (
                                            <span className="text-slate-400 font-mono">-</span>
                                        )}
                                    </td>
                                    <td className="px-3 py-3 text-slate-700 dark:text-slate-300 font-medium text-xs sm:text-sm truncate" title={getStaffName(r.staffId, r.staffName || (r as any).staff_name || (r.payload as any)?.staff_name)}>
                                        <span className="truncate block font-semibold">{getStaffName(r.staffId, r.staffName || (r as any).staff_name || (r.payload as any)?.staff_name)}</span>
                                    </td>
                                    <td className="px-3 py-3 text-slate-800 dark:text-slate-200 font-mono text-[11px]">
                                        <div className="flex flex-col gap-0.5">
                                            <span className="font-bold text-slate-900 dark:text-slate-100 text-[11.5px] flex items-center gap-1">
                                                <Clock size={12} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                                                <span>{formatAppointmentTime(r.time)}</span>
                                            </span>
                                            <span className="text-[10.5px] text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1">
                                                <Calendar size={10} className="text-slate-400 shrink-0" />
                                                <span>{formatAppointmentDate(r.date)}</span>
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-2 py-3 text-center">
                                        <span className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 whitespace-nowrap border
                                            ${r.status === 'confirmed' ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700/60' : 
                                              r.status === 'pending' ? 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700/60' : 
                                              r.status === 'completed' ? 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-700/60' :
                                              r.status === 'cancelled' ? 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700/60' :
                                              'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'}`}>
                                            <span className={`w-1.5 h-1.5 rounded-full ${r.status === 'confirmed' ? 'bg-emerald-500' : r.status === 'pending' ? 'bg-rose-500' : r.status === 'completed' ? 'bg-blue-500' : 'bg-slate-400'}`}></span>
                                            {r.status === 'confirmed' ? (rtl ? 'مؤكد' : 'Confirmed') : 
                                             r.status === 'pending' ? (rtl ? 'قيد الانتظار' : 'Pending') : 
                                             r.status === 'completed' ? (rtl ? 'مكتمل' : 'Completed') :
                                             r.status === 'cancelled' ? (rtl ? 'ملغي' : 'Cancelled') : t(r.status)}
                                        </span>
                                    </td>
                                    <td className="px-2.5 py-3 text-[11px] text-slate-500 dark:text-slate-400 truncate" title={r.notes || '-'}>
                                        <span className="truncate block">{r.notes || '-'}</span>
                                    </td>
                                    <td className="px-2.5 py-3 text-center">
                                        <div className="flex items-center justify-center gap-1.5 flex-nowrap whitespace-nowrap">
                                            {/* الحالة 1: طلب حجز جديد قيد الانتظار -> يظهر زر قبول وزر رفض فقط */}
                                            {r.status === 'pending' && (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const { cleanCustomerName: cName, cleanPhone: pPhone } = extractCustomerInfo(r);
                                                            updateReservation({ ...r, status: 'confirmed' });
                                                            addToast(rtl ? `تم قبول وتأكيد حجز ${cName}` : 'Booking confirmed', 'success');
                                                            if (pPhone) {
                                                                pushCustomerNotificationToSupabase({
                                                                    phone: pPhone,
                                                                    title: 'تم تأكيد حجزك في Flare One',
                                                                    body: `تم تأكيد موعدك بنجاح بتاريخ ${r.date} الساعة ${r.time} مع ${getStaffName(r.staffId, r.staffName || (r as any).staff_name || (r.payload as any)?.staff_name)}. نتشرف بزيارتك!`
                                                                }, state.settings.supabaseUrl, state.settings.supabaseKey).catch(() => {});
                                                            }
                                                        }}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[11px] font-bold transition-all cursor-pointer shadow-xs active:scale-95 shrink-0"
                                                        title={rtl ? 'قبول وتأكيد الحجز' : 'Accept'}
                                                    >
                                                        <Check size={13} className="stroke-[2.5]" />
                                                        <span>{rtl ? 'قبول' : 'Accept'}</span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setRejectingRes(r);
                                                            setRejectReason('الحلاق غير متاح في هذا التوقيت');
                                                            setCustomRejectReason('');
                                                        }}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-[11px] font-bold transition-all cursor-pointer shadow-xs active:scale-95 shrink-0"
                                                        title={rtl ? 'رفض الحجز وذكر السبب' : 'Reject'}
                                                    >
                                                        <X size={13} className="stroke-[2.5]" />
                                                        <span>{rtl ? 'رفض' : 'Reject'}</span>
                                                    </button>
                                                </>
                                            )}

                                            {/* الحالة 2: حجز مقبول ومؤكد -> يظهر زر تحويل لفاتورة وزر إلغاء الحجز مع تأكيد وذكر السبب */}
                                            {r.status === 'confirmed' && (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const { cleanCustomerName: cleanName, rawPhone: pPhone } = extractCustomerInfo(r);
                                                            sessionStorage.setItem('pending_pos_reservation', JSON.stringify({
                                                                id: r.id,
                                                                customerName: cleanName,
                                                                phone: pPhone,
                                                                staffId: r.staffId,
                                                                staffName: getStaffName(r.staffId, r.staffName || (r as any).staff_name || (r.payload as any)?.staff_name),
                                                                serviceName: r.serviceName,
                                                                notes: `حجز موعد ${r.date} ${r.time}`
                                                            }));
                                                            // يتم تصنيف أي حجز بمجرد تحويله لفاتورة أنه مكتمل
                                                            updateReservation({ ...r, status: 'completed' });
                                                            addToast(rtl ? `تم تحويل حجز ${cleanName} لفاتورة كاشير وتصنيفه كمكتمل` : 'Converted to invoice and marked completed', 'success');
                                                            if (onNavigate) {
                                                                onNavigate('create_invoice');
                                                            } else {
                                                                window.location.hash = '#/create_invoice';
                                                            }
                                                        }}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-gradient-to-tr from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white shadow-xs text-[11px] font-bold transition-all cursor-pointer active:scale-95 shrink-0"
                                                        title={rtl ? 'تحويل الحجز لفاتورة كاشير وتصنيفه كمكتمل' : 'Convert to Invoice'}
                                                    >
                                                        <FileText size={12} />
                                                        <span>{rtl ? 'تحويل لفاتورة' : 'To Invoice'}</span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setRejectingRes(r);
                                                            setRejectReason('طلب العميل إلغاء الموعد');
                                                            setCustomRejectReason('');
                                                        }}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-[11px] font-bold transition-all cursor-pointer shadow-xs active:scale-95 shrink-0"
                                                        title={rtl ? 'إلغاء الحجز مع تأكيد وذكر السبب' : 'Cancel with reason'}
                                                    >
                                                        <X size={12} className="stroke-[2.5]" />
                                                        <span>{rtl ? 'إلغاء الحجز' : 'Cancel'}</span>
                                                    </button>
                                                </>
                                            )}

                                            {/* الحالة 3: حجز مكتمل -> يظهر زر معاينة الفاتورة التي تمت */}
                                            {r.status === 'completed' && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const { cleanPhone, cleanCustomerName } = extractCustomerInfo(r);
                                                        let matchedInv = state.invoices.find(inv => (inv as any).reservationId === r.id || (inv as any).linkedReservationId === r.id);
                                                        if (!matchedInv && cleanPhone && cleanPhone !== '--') {
                                                            matchedInv = state.invoices.filter(inv => {
                                                                const p = (inv.phone || '').replace(/[^\d]/g, '');
                                                                return p && (p === cleanPhone || p.endsWith(cleanPhone) || cleanPhone.endsWith(p));
                                                            }).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))[0];
                                                        }
                                                        if (!matchedInv && cleanCustomerName) {
                                                            matchedInv = state.invoices.filter(inv => {
                                                                return (inv.customerName || '').trim().toLowerCase() === cleanCustomerName.toLowerCase();
                                                            }).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))[0];
                                                        }
                                                        setPreviewInvoiceModal({ res: r, invoice: matchedInv || null });
                                                    }}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 text-blue-600 dark:text-blue-400 border border-blue-500/30 text-[11px] font-bold transition-all cursor-pointer shadow-xs active:scale-95 shrink-0"
                                                    title={rtl ? 'معاينة الفاتورة التي تمت لهذا الحجز' : 'View Invoice'}
                                                >
                                                    <Eye size={12} />
                                                    <span>{rtl ? 'معاينة الفاتورة' : 'View Invoice'}</span>
                                                </button>
                                            )}

                                            {/* الحالة 4: حجز ملغي -> يظهر بادج ملغي */}
                                            {(r.status === 'cancelled' || (r as any).status === 'rejected') && (
                                                <span className="text-[11px] font-bold text-rose-500 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 px-2.5 py-0.5 rounded-md">
                                                    {rtl ? 'ملغي' : 'Cancelled'}
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                                );
                            })}
                            {sortedReservations.length === 0 && (
                                <tr>
                                    <td className="px-5 py-12 text-center text-slate-400" colSpan={7}>
                                        <div className="flex flex-col items-center justify-center gap-2">
                                            <Calendar size={36} className="text-slate-300 dark:text-slate-600" />
                                            <p className="text-sm font-bold">{rtl ? 'لا توجد حجوزات مسجلة' : t('no_data')}</p>
                                            <p className="text-xs text-slate-400">{rtl ? 'اضغط زر "حجز جديد" بالأعلى لإضافة موعد للعميل' : 'Click "New Reservation" to book an appointment'}</p>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>


            {/* نافذة الحجز الجديد الاحترافية بنظام المراحل خطوة بخطوة وتقويم وساعة مخصصة */}
            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md animate-fade-in">
                    <div 
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[92vh] text-slate-800 dark:text-slate-100"
                        dir={rtl ? 'rtl' : 'ltr'}
                    >
                        {/* ترويسة المودال مع مؤشر المراحل (Step Indicator) */}
                        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
                            <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-primary-600 to-blue-600 text-white flex items-center justify-center shadow-xs">
                                        <Calendar size={20} />
                                    </div>
                                    <div>
                                        <h3 className="text-base font-bold">
                                            {rtl ? 'حجز موعد جديد' : 'New Appointment'}
                                        </h3>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            {step === 1 && (rtl ? 'المرحلة 1 من 4: بيانات العميل والخدمة' : 'Step 1 of 4: Client & Service')}
                                            {step === 2 && (rtl ? 'المرحلة 2 من 4: تحديد يوم الموعد' : 'Step 2 of 4: Choose Date')}
                                            {step === 3 && (rtl ? 'المرحلة 3 من 4: ضبط وقت وساعة الموعد' : 'Step 3 of 4: Choose Time')}
                                            {step === 4 && (rtl ? 'المرحلة 4 من 4: مراجعة وتأكيد الحجز' : 'Step 4 of 4: Review & Confirm')}
                                        </p>
                                    </div>
                                </div>
                                <button 
                                    type="button"
                                    onClick={() => setShowModal(false)}
                                    className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            {/* شريط المراحل التفاعلي */}
                            <div className="grid grid-cols-4 gap-2">
                                {[
                                    { s: 1, label: 'العميل', icon: null },
                                    { s: 2, label: 'التاريخ', icon: null },
                                    { s: 3, label: 'الوقت', icon: null },
                                    { s: 4, label: 'التأكيد', icon: null },
                                ].map((item) => (
                                    <button
                                        key={item.s}
                                        type="button"
                                        onClick={() => {
                                            // السماح بالرجوع أو التنقل إذا تم التحقق من العميل
                                            if (item.s < step || (name || customerQuery).trim()) {
                                                setStep(item.s as any);
                                            }
                                        }}
                                        className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                            step === item.s
                                                ? 'bg-primary-600 text-white shadow-xs font-bold'
                                                : step > item.s
                                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                                                : 'bg-white dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700 opacity-60'
                                        }`}
                                    >
                                        <span>{item.icon}</span>
                                        <span>{item.label}</span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* محتوى المرحلة الحالية القابل للتمرير */}
                        <div className="p-6 space-y-5 overflow-y-auto flex-1 custom-scrollbar">
                            
                            {/* المرحلة 1: بيانات العميل، الخدمة، والحلاق */}
                            {step === 1 && (
                                <div className="space-y-4 animate-fade-in">
                                    {/* اسم العميل ورقم الهاتف */}
                                    <div className="space-y-1.5" ref={customerDropdownRef}>
                                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                                            <span className="flex items-center gap-1.5">
                                                <User size={15} className="text-primary-500" />
                                                <span>{rtl ? 'اسم العميل / رقم الهاتف' : 'Customer Name / Phone'}</span>
                                                <span className="text-red-500">*</span>
                                            </span>
                                            {selectedCustomerId > 0 && (
                                                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                                    {rtl ? 'عميل مسجل في النظام' : 'Registered Client'}
                                                </span>
                                            )}
                                        </label>

                                        <div className="relative">
                                            <input 
                                                type="text"
                                                autoFocus
                                                placeholder={rtl ? 'ابحث باسم العميل أو رقمه، أو اكتب اسماً جديداً...' : 'Search customer or type name...'}
                                                value={customerQuery || name}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    setCustomerQuery(val);
                                                    setName(val);
                                                    setShowCustomerSuggestions(true);
                                                    if (!val) {
                                                        setSelectedCustomerId(0);
                                                        setCustomerPhone('');
                                                    }
                                                }}
                                                onFocus={() => setShowCustomerSuggestions(true)}
                                                className="w-full px-4 py-3 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500 font-medium text-sm transition-all shadow-xs"
                                            />

                                            {/* قائمة الاقتراحات السريعة للعملاء */}
                                            {showCustomerSuggestions && filteredCustomerSuggestions.length > 0 && (
                                                <div className="absolute top-full left-0 right-0 mt-1 z-30 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700">
                                                    {filteredCustomerSuggestions.map((c) => (
                                                        <button
                                                            key={c.id}
                                                            type="button"
                                                            onClick={() => {
                                                                setName(c.name);
                                                                setCustomerQuery(c.name);
                                                                setCustomerPhone(c.phone || '');
                                                                setSelectedCustomerId(c.id);
                                                                setShowCustomerSuggestions(false);
                                                            }}
                                                            className="w-full px-4 py-2.5 flex items-center justify-between text-right hover:bg-primary-50 dark:hover:bg-primary-950/40 transition-colors cursor-pointer"
                                                        >
                                                            <div className="flex items-center gap-2">
                                                                <div className="w-7 h-7 rounded-full bg-primary-100 dark:bg-primary-900/60 text-primary-600 dark:text-primary-300 flex items-center justify-center font-bold text-xs">
                                                                    {c.name.charAt(0)}
                                                                </div>
                                                                <div>
                                                                    <div className="font-bold text-xs text-slate-800 dark:text-slate-100">{c.name}</div>
                                                                    <div className="text-[11px] text-slate-400 font-mono">{c.phone || '-'}</div>
                                                                </div>
                                                            </div>

                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* الخدمة المطلوبة */}
                                    <div className="space-y-1.5">
                                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                                            <span className="flex items-center gap-1.5">
                                                <Scissors size={15} className="text-primary-500" />
                                                <span>{rtl ? 'الخدمة المطلوبة' : 'Requested Service'}</span>
                                                <span className="text-[10px] text-slate-400 font-normal">({rtl ? 'اختياري' : 'optional'})</span>
                                            </span>
                                            {selectedService && (
                                                <button 
                                                    type="button" 
                                                    onClick={() => setSelectedService('')} 
                                                    className="text-[10px] text-red-500 hover:underline"
                                                >
                                                    {rtl ? 'إلغاء التحديد' : 'Clear'}
                                                </button>
                                            )}
                                        </label>

                                        <div className="flex flex-wrap gap-1.5">
                                            {availableServices.map((srv) => {
                                                const srvName = rtl ? srv.nameAr : (srv.nameEn || srv.nameAr);
                                                const isSelected = selectedService === srvName;
                                                return (
                                                    <button
                                                        key={srv.id}
                                                        type="button"
                                                        onClick={() => setSelectedService(isSelected ? '' : srvName)}
                                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                                                            isSelected
                                                                ? 'bg-blue-600 text-white shadow-xs ring-2 ring-blue-400'
                                                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                                                        }`}
                                                    >
                                                        {isSelected && <Check size={12} />}
                                                        <span>{srvName}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* الحلاق / المتخصص */}
                                    <div className="space-y-1.5">
                                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                            <Users size={15} className="text-primary-500" />
                                            <span>{rtl ? 'المتخصص أو الحلاق' : 'Staff / Specialist'}</span>
                                        </label>

                                        <div className="flex flex-wrap gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => setSelectedStaffId('')}
                                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                                                    !selectedStaffId
                                                        ? 'bg-primary-600 text-white shadow-xs ring-2 ring-primary-400'
                                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                                                }`}
                                            >
                                                <span>{rtl ? 'أي متخصص متاح' : 'Any Available'}</span>
                                            </button>

                                            {activeStaff.map((s) => {
                                                const isSelected = selectedStaffId === s.id;
                                                return (
                                                    <button
                                                        key={s.id}
                                                        type="button"
                                                        onClick={() => setSelectedStaffId(s.id)}
                                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                                                            isSelected
                                                                ? 'bg-primary-600 text-white shadow-xs ring-2 ring-primary-400'
                                                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                                                        }`}
                                                    >
                                                        <div className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${isSelected ? 'bg-white text-primary-600' : 'bg-primary-100 dark:bg-primary-900 text-primary-700'}`}>
                                                            {s.name.charAt(0)}
                                                        </div>
                                                        <span>{s.name}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* المرحلة 2: اختيار التاريخ بالتقويم العربي الاحترافي */}
                            {step === 2 && (
                                <div className="space-y-3 animate-fade-in">
                                    <div className="flex items-center justify-between">
                                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                            <Calendar size={16} className="text-primary-500" />
                                            <span>{rtl ? 'حدد يوم وتاريخ الموعد' : 'Select Date'}</span>
                                        </label>
                                        <span className="text-xs font-bold text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/60 px-3 py-1 rounded-xl">
                                            {formatDateDisplay(date)}
                                        </span>
                                    </div>

                                    {/* مكون التقويم العربي الاحترافي */}
                                    <ArabicCalendarPicker value={date} onChange={setDate} />
                                </div>
                            )}

                            {/* المرحلة 3: اختيار الوقت بالساعة التفاعلية */}
                            {step === 3 && (
                                <div className="space-y-3 animate-fade-in">
                                    <div className="flex items-center justify-between">
                                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                            <Clock size={16} className="text-primary-500" />
                                            <span>{rtl ? 'حدد وقت وساعة الموعد' : 'Select Appointment Time'}</span>
                                        </label>
                                        <span className="text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-3 py-1 rounded-xl font-mono">
                                            {time}
                                        </span>
                                    </div>

                                    {/* مكون الساعة التفاعلية */}
                                    <VisualClockPicker value={time} onChange={setTime} />
                                </div>
                            )}

                            {/* المرحلة 4: مراجعة وتأكيد الحجز النهائي */}
                            {step === 4 && (
                                <div className="space-y-4 animate-fade-in">
                                    {/* بطاقة ملخص الحجز */}
                                    <div className="bg-primary-50/70 dark:bg-slate-800/70 p-5 rounded-2xl border border-primary-200 dark:border-slate-700 space-y-3">
                                        <div className="text-xs font-bold text-primary-700 dark:text-primary-300 flex items-center gap-1.5 border-b border-primary-100 dark:border-slate-700 pb-2">
                                            <Check size={16} />
                                            <span>{rtl ? 'ملخص بيانات الموعد قبل التأكيد' : 'Appointment Summary'}</span>
                                        </div>

                                        <div className="grid grid-cols-2 gap-3 text-xs">
                                            <div>
                                                <span className="text-slate-400 block text-[11px]">{rtl ? 'العميل:' : 'Client:'}</span>
                                                <span className="font-bold text-slate-800 dark:text-slate-100 text-sm">
                                                    {name || customerQuery}
                                                </span>
                                                {customerPhone && (
                                                    <span className="text-slate-500 block text-[11px] font-mono">{customerPhone}</span>
                                                )}
                                            </div>

                                            <div>
                                                <span className="text-slate-400 block text-[11px]">{rtl ? 'الخدمة المطلوبة:' : 'Service:'}</span>
                                                <span className="font-bold text-blue-600 dark:text-blue-400 text-sm">
                                                    {selectedService || (rtl ? 'غير محددة' : 'Not specified')}
                                                </span>
                                            </div>

                                            <div>
                                                <span className="text-slate-400 block text-[11px]">{rtl ? 'التاريخ المحدد:' : 'Date:'}</span>
                                                <span className="font-bold text-slate-800 dark:text-slate-200">
                                                    {formatDateDisplay(date)}
                                                </span>
                                            </div>

                                            <div>
                                                <span className="text-slate-400 block text-[11px]">{rtl ? 'الوقت المحدد:' : 'Time:'}</span>
                                                <span className="font-bold text-slate-800 dark:text-slate-100 font-mono text-sm">
                                                    {time}
                                                </span>
                                            </div>

                                            <div className="col-span-2">
                                                <span className="text-slate-400 block text-[11px]">{rtl ? 'المتخصص أو الحلاق:' : 'Staff:'}</span>
                                                <span className="font-bold text-slate-700 dark:text-slate-300">
                                                    {getStaffName(selectedStaffId)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* حالة الحجز وملاحظات إضافية */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                                {rtl ? 'حالة الحجز' : 'Status'}
                                            </label>
                                            <div className="flex gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setReservationStatus('confirmed')}
                                                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                                                        reservationStatus === 'confirmed'
                                                            ? 'bg-emerald-600 text-white shadow-xs'
                                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                                                    }`}
                                                >
                                                    <Check size={14} />
                                                    <span>{rtl ? 'مؤكد' : 'Confirmed'}</span>
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => setReservationStatus('pending')}
                                                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                                                        reservationStatus === 'pending'
                                                            ? 'bg-rose-600 text-white shadow-xs'
                                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                                                    }`}
                                                >
                                                    <Clock size={14} />
                                                    <span>{rtl ? 'قيد الانتظار' : 'Pending'}</span>
                                                </button>
                                            </div>
                                        </div>

                                        <div className="space-y-1">
                                            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                                {rtl ? 'ملاحظات إضافية' : 'Notes'}
                                            </label>
                                            <input 
                                                type="text"
                                                placeholder={rtl ? 'أية طلبات أو ملاحظات خاصة...' : 'Any special notes...'}
                                                value={notes}
                                                onChange={(e) => setNotes(e.target.value)}
                                                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium outline-none focus:ring-1 focus:ring-primary-500"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* شريط الإجراءات السفلي مع التنقل خطوة بخطوة */}
                        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
                            <div>
                                {step > 1 ? (
                                    <button
                                        type="button"
                                        onClick={handlePrevStep}
                                        className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all cursor-pointer"
                                    >
                                        {rtl ? '← السابق' : 'Back'}
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => setShowModal(false)}
                                        className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all cursor-pointer"
                                    >
                                        {t('cancel')}
                                    </button>
                                )}
                            </div>

                            <div>
                                {step < 4 ? (
                                    <button
                                        type="button"
                                        onClick={handleNextStep}
                                        className="flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
                                    >
                                        <span>
                                            {step === 1 && (rtl ? 'التالي: اختيار التاريخ' : 'Next: Pick Date')}
                                            {step === 2 && (rtl ? 'التالي: اختيار الوقت' : 'Next: Pick Time')}
                                            {step === 3 && (rtl ? 'التالي: مراجعة الحجز' : 'Next: Review')}
                                        </span>
                                        <ChevronRight size={16} className="rtl:rotate-180" />
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={handleSaveReservation}
                                        className="flex items-center gap-2 px-7 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-xs transition-colors cursor-pointer"
                                    >
                                        <Check size={18} />
                                        <span>{rtl ? 'تأكيد وحفظ الحجز' : 'Confirm & Save'}</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* نافذة لصق واستيراد الحجز الذكي من واتساب (Smart Paste) */}
            {showSmartPasteModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fade-in">
                    <div 
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[92vh] text-slate-800 dark:text-slate-100"
                        dir={rtl ? 'rtl' : 'ltr'}
                    >
                        {/* ترويسة النافذة */}
                        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                                        <ClipboardPaste size={20} />
                                    </div>
                                    <div>
                                        <h3 className="text-base font-bold flex items-center gap-2">
                                            <span>{rtl ? 'لصق حجز من واتساب' : 'Smart Paste Booking'}</span>
                                            <span className="text-[10px] px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-bold">
                                                {rtl ? 'استيراد تلقائي' : 'Auto Parser'}
                                            </span>
                                        </h3>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            {rtl ? 'الصق رسالة الحجز الواردة في واتساب وسيقوم النظام باستخراج وتعبئة كافة البيانات تلقائياً في ثانية واحدة' : 'Paste reservation text to auto-fill booking details'}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setShowSmartPasteModal(false)}
                                    className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        </div>

                        {/* جسم النافذة */}
                        <div className="p-6 overflow-y-auto space-y-5 flex-1">
                            {/* شريط الإجراء السريع لقراءة الحافظة */}
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                    {rtl ? 'مربع لصق رسالة الواتساب:' : 'WhatsApp Message Box:'}
                                </span>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => void handleSmartPasteFromClipboard()}
                                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95"
                                    >
                                        <ClipboardPaste size={14} />
                                        <span>{rtl ? 'قراءة من الحافظة (لصق تلقائي)' : 'Paste from Clipboard'}</span>
                                    </button>
                                    {smartPasteText && (
                                        <button
                                            type="button"
                                            onClick={() => { setSmartPasteText(''); parseWhatsAppReservation(''); }}
                                            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 text-xs font-bold transition-all cursor-pointer"
                                        >
                                            {rtl ? 'مسح' : 'Clear'}
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* مربع النص للصق الرسالة */}
                            <div className="relative">
                                <textarea
                                    rows={4}
                                    value={smartPasteText}
                                    onChange={(e) => {
                                        setSmartPasteText(e.target.value);
                                        parseWhatsAppReservation(e.target.value);
                                    }}
                                    placeholder={rtl ? "الصق نص رسالة الحجز من واتساب هنا...\nمثال:\n▪ الاسم: محمد فتحي\n▪ رقم الموبايل: 01026696879\n▪ الحلاق: إسلام رضا\n▪ اليوم: 2026-11-26\n▪ الساعة: 08:30 PM" : "Paste WhatsApp message here..."}
                                    className="w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono transition-all resize-none"
                                />
                            </div>

                            {/* بطاقة البيانات المستخرجة بدقة وفورية */}
                            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-4">
                                <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-700/60 pb-2.5">
                                    <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                                        <Check size={14} />
                                        <span>{rtl ? 'البيانات المستخرجة (جاهزة للمراجعة والتأكيد):' : 'Parsed Booking Details:'}</span>
                                    </span>
                                    {smartParsedData.code && (
                                        <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700">
                                            #{smartParsedData.code}
                                        </span>
                                    )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                                    {/* اسم العميل */}
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                            {rtl ? 'اسم العميل' : 'Customer Name'} *
                                        </label>
                                        <input
                                            type="text"
                                            value={smartParsedData.name}
                                            onChange={(e) => setSmartParsedData({ ...smartParsedData, name: e.target.value })}
                                            placeholder={rtl ? 'اسم العميل' : 'Customer Name'}
                                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                    </div>

                                    {/* رقم الهاتف */}
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                            {rtl ? 'رقم الهاتف' : 'Phone'} *
                                        </label>
                                        <input
                                            type="text"
                                            dir="ltr"
                                            value={smartParsedData.phone}
                                            onChange={(e) => setSmartParsedData({ ...smartParsedData, phone: e.target.value })}
                                            placeholder="010XXXXXXXX"
                                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500 text-left"
                                        />
                                    </div>

                                    {/* الحلاق / المصفف */}
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                            {rtl ? 'الحلاق المطلوب' : 'Barber'}
                                        </label>
                                        <select
                                            value={smartParsedData.staffId}
                                            onChange={(e) => {
                                                const sId = e.target.value;
                                                const st = state.staff.find(s => s.id === sId);
                                                setSmartParsedData({
                                                    ...smartParsedData,
                                                    staffId: sId,
                                                    staffName: st ? st.name : ''
                                                });
                                            }}
                                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        >
                                            {state.staff.map(st => (
                                                <option key={st.id} value={st.id}>
                                                    حلاق {st.name} {st.role ? `(${st.role})` : ''}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    {/* تاريخ الموعد */}
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                            {rtl ? 'تاريخ الموعد' : 'Date'}
                                        </label>
                                        <input
                                            type="date"
                                            value={smartParsedData.date}
                                            onChange={(e) => setSmartParsedData({ ...smartParsedData, date: e.target.value })}
                                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                    </div>

                                    {/* وقت وساعة الموعد */}
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                            {rtl ? 'ساعة الموعد' : 'Time'}
                                        </label>
                                        <input
                                            type="text"
                                            value={smartParsedData.time}
                                            onChange={(e) => setSmartParsedData({ ...smartParsedData, time: e.target.value })}
                                            placeholder="08:30 PM"
                                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500 text-left"
                                        />
                                    </div>

                                    {/* حالة الحجز */}
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                            {rtl ? 'حالة الحجز' : 'Status'}
                                        </label>
                                        <select
                                            value={smartParsedData.status}
                                            onChange={(e) => setSmartParsedData({ ...smartParsedData, status: e.target.value as any })}
                                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        >
                                            <option value="confirmed">{rtl ? 'موعد مؤكد ومحجوز' : 'Confirmed'}</option>
                                            <option value="pending">{rtl ? 'قيد الانتظار' : 'Pending'}</option>
                                        </select>
                                    </div>

                                    {/* الملاحظات أو الخدمة */}
                                    <div className="sm:col-span-2">
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                            {rtl ? 'الخدمة / الملاحظات' : 'Service / Notes'}
                                        </label>
                                        <input
                                            type="text"
                                            value={smartParsedData.notes || smartParsedData.serviceName}
                                            onChange={(e) => setSmartParsedData({ ...smartParsedData, notes: e.target.value, serviceName: e.target.value })}
                                            placeholder={rtl ? 'مثال: حلاقة وقص شعر واستشوار' : 'Notes'}
                                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* أزرار الحفظ والإغلاق */}
                        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 flex items-center justify-between flex-wrap gap-3">
                            <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-bold text-slate-700 dark:text-slate-300">
                                <input
                                    type="checkbox"
                                    checked={autoSendWhatsAppReply}
                                    onChange={(e) => setAutoSendWhatsAppReply(e.target.checked)}
                                    className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                />
                                <MessageSquare size={14} className="text-emerald-500" />
                                <span>{rtl ? 'إرسال رسالة تأكيد للعميل على واتساب تلقائياً بعد الحفظ' : 'Auto-send confirmation WhatsApp'}</span>
                            </label>

                            <div className="flex items-center gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setShowSmartPasteModal(false)}
                                    className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold transition-all cursor-pointer"
                                >
                                    {rtl ? 'إلغاء' : 'Cancel'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleSaveSmartReservation(false)}
                                    disabled={!smartParsedData.name.trim()}
                                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black text-xs shadow-md shadow-emerald-600/20 transition-all cursor-pointer active:scale-95"
                                >
                                    <Check size={16} />
                                    <span>{rtl ? 'حفظ وإدراج الحجز فوراً' : 'Save & Confirm Booking'}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleSaveSmartReservation(true)}
                                    disabled={!smartParsedData.name.trim()}
                                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
                                    title={rtl ? 'حفظ الحجز والانتقال فوراً لإنشاء فاتورة كاشير' : 'Save and go to Cashier Invoice'}
                                >
                                    <FileText size={16} />
                                    <span>{rtl ? 'حفظ + فاتورة كاشير' : 'Save & POS Invoice'}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* نافذة الإدارة الإدارية لساعات العمل وأيام الإجازات وإجازات الحلاقين */}
            {showAdminSettings && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fade-in">
                    <div 
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[92vh] text-slate-800 dark:text-slate-100"
                        dir={rtl ? 'rtl' : 'ltr'}
                    >
                        {/* ترويسة النافذة */}
                        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                                        <Clock size={20} />
                                    </div>
                                    <div>
                                        <h3 className="text-base font-bold">
                                            {rtl ? 'إعدادات ساعات الحجز وأيام الإجازات' : 'Booking Hours & Leaves Settings'}
                                        </h3>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            {rtl ? 'تحديد مواعيد العمل، عطلات الصالون، وإجازات الحلاقين المخصصة' : 'Configure operating hours, holidays, and staff leaves'}
                                        </p>
                                    </div>
                                </div>
                                <button 
                                    type="button"
                                    onClick={() => setShowAdminSettings(false)}
                                    className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            {/* تبويبات الإدارة */}
                            <div className="grid grid-cols-3 gap-2 mt-3 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900/60 text-xs font-bold">
                                <button
                                    type="button"
                                    onClick={() => setAdminSettingsTab('hours')}
                                    className={`py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                                        adminSettingsTab === 'hours'
                                            ? 'bg-white dark:bg-slate-800 text-primary-600 dark:text-primary-400 shadow-xs'
                                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                                    }`}
                                >
                                    <Clock size={15} />
                                    <span>{rtl ? 'ساعات المواعيد' : 'Hours'}</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setAdminSettingsTab('holidays')}
                                    className={`py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                                        adminSettingsTab === 'holidays'
                                            ? 'bg-white dark:bg-slate-800 text-primary-600 dark:text-primary-400 shadow-xs'
                                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                                    }`}
                                >
                                    <Calendar size={15} />
                                    <span>{rtl ? 'عطلات الصالون' : 'Holidays'}</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setAdminSettingsTab('leaves')}
                                    className={`py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                                        adminSettingsTab === 'leaves'
                                            ? 'bg-white dark:bg-slate-800 text-primary-600 dark:text-primary-400 shadow-xs'
                                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                                    }`}
                                >
                                    <Scissors size={15} />
                                    <span>{rtl ? 'إجازات الحلاقين' : 'Staff Leaves'}</span>
                                </button>
                            </div>
                        </div>

                        {/* محتوى التبويبات */}
                        <div className="p-6 overflow-y-auto flex-1 space-y-5 text-sm">
                            {/* 1. ساعات العمل للمواعيد */}
                            {adminSettingsTab === 'hours' && (
                                <div className="space-y-4">
                                    <div className="p-3.5 rounded-xl bg-primary-50 dark:bg-primary-950/30 border border-primary-200 dark:border-primary-800/40 text-xs text-primary-800 dark:text-primary-200 flex items-start gap-2.5">
                                        <Info size={18} className="shrink-0 mt-0.5 text-primary-600 dark:text-primary-400" />
                                        <div>
                                            <p className="font-bold">{rtl ? 'توليد أوقات الحجز تلقائياً:' : 'Dynamic Slot Generation'}</p>
                                            <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                                                {rtl 
                                                    ? 'يتم تقسيم اليوم إلى مواعيد متتالية بناءً على وقت الفتح ووقت الإغلاق والفاصل الزمني المختار، ويتم تطبيقها فوراً على تطبيق الويب.'
                                                    : 'Slots are dynamically created between start and end times based on slot duration.'}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                                                {rtl ? 'وقت بدء استقبال الحجوزات (صباحاً)' : 'Opening Time'}
                                            </label>
                                            <input 
                                                type="time" 
                                                value={bookingConfig.workingHours?.startTime || '10:00'}
                                                onChange={(e) => setBookingConfig({
                                                    ...bookingConfig,
                                                    workingHours: { ...bookingConfig.workingHours, startTime: e.target.value }
                                                })}
                                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-mono text-sm outline-none focus:ring-2 focus:ring-primary-500"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                                                {rtl ? 'وقت انتهاء آخر موعد (مساءً)' : 'Closing Time'}
                                            </label>
                                            <input 
                                                type="time" 
                                                value={bookingConfig.workingHours?.endTime || '23:30'}
                                                onChange={(e) => setBookingConfig({
                                                    ...bookingConfig,
                                                    workingHours: { ...bookingConfig.workingHours, endTime: e.target.value }
                                                })}
                                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-mono text-sm outline-none focus:ring-2 focus:ring-primary-500"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                                            {rtl ? 'المدة بين كل موعد والآخر (الفاصل الزمني)' : 'Slot Duration'}
                                        </label>
                                        <div className="grid grid-cols-4 gap-2">
                                            {[15, 30, 45, 60].map(mins => {
                                                const isSel = (bookingConfig.workingHours?.slotDurationMinutes === mins);
                                                return (
                                                    <button
                                                        key={mins}
                                                        type="button"
                                                        onClick={() => setBookingConfig({
                                                            ...bookingConfig,
                                                            workingHours: { ...bookingConfig.workingHours, slotDurationMinutes: mins }
                                                        })}
                                                        className={`py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                                            isSel 
                                                                ? 'bg-primary-600 text-white border-primary-600 shadow-sm'
                                                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-primary-400'
                                                        }`}
                                                    >
                                                        {mins} {rtl ? 'دقيقة' : 'min'}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* 2. عطلات الصالون الأسبوعية والرسمية */}
                            {adminSettingsTab === 'holidays' && (
                                <div className="space-y-5">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                                            {rtl ? 'العطلات الأسبوعية الثابتة للصالون:' : 'Weekly Recurring Off-Days:'}
                                        </label>
                                        <div className="grid grid-cols-7 gap-1.5">
                                            {[
                                                { day: 6, label: 'سبت' },
                                                { day: 0, label: 'أحد' },
                                                { day: 1, label: 'اثنين' },
                                                { day: 2, label: 'ثلاثاء' },
                                                { day: 3, label: 'أربعاء' },
                                                { day: 4, label: 'خميس' },
                                                { day: 5, label: 'جمعة' },
                                            ].map(item => {
                                                const isOff = (bookingConfig.weeklyOffDays || []).includes(item.day);
                                                return (
                                                    <button
                                                        key={item.day}
                                                        type="button"
                                                        onClick={() => handleToggleWeeklyOff(item.day)}
                                                        className={`py-2.5 rounded-xl text-xs font-bold border transition-all flex flex-col items-center justify-center cursor-pointer ${
                                                            isOff 
                                                                ? 'bg-red-500 text-white border-red-500 shadow-sm' 
                                                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-slate-400'
                                                        }`}
                                                    >
                                                        <span>{item.label}</span>
                                                        <span className="text-[10px] opacity-80 mt-0.5">{isOff ? (rtl ? 'عطلة' : 'Off') : (rtl ? 'عمل' : 'Open')}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
                                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                                            {rtl ? 'إضافة عطلة رسمية أو مناسبة خاصة:' : 'Add Salon Holiday:'}
                                        </label>
                                        <div className="flex flex-col sm:flex-row gap-2">
                                            <input 
                                                type="date"
                                                value={holidayDate}
                                                onChange={(e) => setHolidayDate(e.target.value)}
                                                className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono outline-none"
                                            />
                                            <input 
                                                type="text"
                                                placeholder={rtl ? 'اسم المناسبة (مثلاً: وقفة عيد الأضحى)' : 'Holiday Name'}
                                                value={holidayTitle}
                                                onChange={(e) => setHolidayTitle(e.target.value)}
                                                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs outline-none"
                                            />
                                            <button 
                                                type="button"
                                                onClick={handleAddHoliday}
                                                className="px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs shadow-xs cursor-pointer"
                                            >
                                                {rtl ? '+ إضافة عطلة' : '+ Add Holiday'}
                                            </button>
                                        </div>

                                        {/* قائمة العطلات المسجلة */}
                                        <div className="mt-3 space-y-1.5 max-h-40 overflow-y-auto">
                                            {(bookingConfig.holidays || []).length === 0 ? (
                                                <p className="text-xs text-slate-400 py-2 text-center">{rtl ? 'لا توجد عطلات رسمية مضافة بعد' : 'No holidays recorded'}</p>
                                            ) : (
                                                bookingConfig.holidays.map(h => (
                                                    <div key={h.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                                                        <div className="flex items-center gap-2">
                                                            <span className="font-bold text-slate-800 dark:text-slate-200">{h.title}</span>
                                                            <span className="text-[11px] text-slate-400 font-mono">({h.date})</span>
                                                        </div>
                                                        <button 
                                                            type="button" 
                                                            onClick={() => handleDeleteHoliday(h.id)}
                                                            className="text-red-500 hover:text-red-700 p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                                            title="حذف"
                                                        >
                                                            <Trash2 size={15} />
                                                        </button>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* 3. إجازات الحلاقين المخصصة */}
                            {adminSettingsTab === 'leaves' && (
                                <div className="space-y-4">
                                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3">
                                        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                                            <Scissors size={15} className="text-primary-600" />
                                            <span>{rtl ? 'تسجيل إجازة لحلاق محدد:' : 'Register Staff Leave:'}</span>
                                        </h4>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                                    {rtl ? 'اختر الحلاق:' : 'Select Staff:'}
                                                </label>
                                                <select 
                                                    value={leaveStaffId}
                                                    onChange={(e) => setLeaveStaffId(e.target.value)}
                                                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold outline-none"
                                                >
                                                    <option value="">{rtl ? '-- اختر الحلاق --' : '-- Select --'}</option>
                                                    {state.staff.map(s => (
                                                        <option key={s.id} value={s.id}>{s.name} ({s.role || 'حلاق'})</option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                                    {rtl ? 'نوع الإجازة:' : 'Leave Type:'}
                                                </label>
                                                <div className="flex items-center gap-2 mt-1">
                                                    <label className="flex items-center gap-1.5 text-xs cursor-pointer font-bold">
                                                        <input 
                                                            type="radio" 
                                                            name="leaveType" 
                                                            checked={leaveIsSingleDay}
                                                            onChange={() => setLeaveIsSingleDay(true)}
                                                            className="text-primary-600"
                                                        />
                                                        <span>{rtl ? 'يوم واحد فقط' : 'Single Day'}</span>
                                                    </label>
                                                    <label className="flex items-center gap-1.5 text-xs cursor-pointer font-bold mr-3 rtl:mr-0 rtl:ml-3">
                                                        <input 
                                                            type="radio" 
                                                            name="leaveType" 
                                                            checked={!leaveIsSingleDay}
                                                            onChange={() => setLeaveIsSingleDay(false)}
                                                            className="text-primary-600"
                                                        />
                                                        <span>{rtl ? 'فترة ممتدة' : 'Date Range'}</span>
                                                    </label>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                                    {leaveIsSingleDay ? (rtl ? 'تاريخ اليوم:' : 'Date:') : (rtl ? 'من تاريخ:' : 'From Date:')}
                                                </label>
                                                <input 
                                                    type="date"
                                                    value={leaveStartDate}
                                                    onChange={(e) => setLeaveStartDate(e.target.value)}
                                                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono outline-none"
                                                />
                                            </div>

                                            {!leaveIsSingleDay && (
                                                <div>
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                                        {rtl ? 'إلى تاريخ:' : 'To Date:'}
                                                    </label>
                                                    <input 
                                                        type="date"
                                                        value={leaveEndDate}
                                                        onChange={(e) => setLeaveEndDate(e.target.value)}
                                                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono outline-none"
                                                    />
                                                </div>
                                            )}
                                        </div>

                                        <div>
                                            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                                {rtl ? 'سبب الإجازة:' : 'Reason:'}
                                            </label>
                                            <div className="flex gap-2">
                                                <input 
                                                    type="text"
                                                    value={leaveReason}
                                                    placeholder={rtl ? 'مثال: إجازة سنوية، عذر مرضي، راحة دورية' : 'Leave reason'}
                                                    onChange={(e) => setLeaveReason(e.target.value)}
                                                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={handleAddLeave}
                                                    className="px-5 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs shadow-xs cursor-pointer"
                                                >
                                                    {rtl ? 'تسجيل الإجازة' : 'Record Leave'}
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    {/* قائمة إجازات الحلاقين المسجلة */}
                                    <div>
                                        <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                                            {rtl ? 'الإجازات المسجلة حالياً:' : 'Active Staff Leaves:'}
                                        </h4>
                                        <div className="space-y-1.5 max-h-48 overflow-y-auto">
                                            {(bookingConfig.staffLeaves || []).length === 0 ? (
                                                <p className="text-xs text-slate-400 py-3 text-center">{rtl ? 'لا توجد إجازات حلاقين مسجلة' : 'No staff leaves recorded'}</p>
                                            ) : (
                                                bookingConfig.staffLeaves.map(l => (
                                                    <div key={l.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                <span className="font-bold text-primary-600 dark:text-primary-400">{l.staffName}</span>
                                                                <span className="badge badge-emerald text-[10px] px-1.5 py-0.2">{l.reason}</span>
                                                            </div>
                                                            <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                                                                {l.isSingleDay 
                                                                    ? `يوم: ${l.startDate}` 
                                                                    : `من ${l.startDate} إلى ${l.endDate}`}
                                                            </p>
                                                        </div>
                                                        <button 
                                                            type="button" 
                                                            onClick={() => handleDeleteLeave(l.id)}
                                                            className="text-red-500 hover:text-red-700 p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                                            title="إلغاء الإجازة"
                                                        >
                                                            <Trash2 size={16} />
                                                        </button>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* تذييل النافذة مع زر الحفظ السحابي */}
                        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 flex items-center justify-between">
                            <button
                                type="button"
                                onClick={() => setShowAdminSettings(false)}
                                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all cursor-pointer"
                            >
                                {t('cancel')}
                            </button>

                            <button
                                type="button"
                                onClick={handleSaveAllBookingSettings}
                                className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs shadow-md transition-all cursor-pointer active:scale-95"
                            >
                                <Check size={18} />
                                <span>{rtl ? 'حفظ وتعميم الإعدادات سحابياً' : 'Save & Sync Cloud'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* نافذة تذكرة موعد عميل VIP الفاخرة للطباعة ومراسلة الواتساب */}
            {vipPassRes && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-fade-in">
                    <div className="bg-slate-900 border border-emerald-500/30 rounded-3xl shadow-2xl max-w-md w-full overflow-hidden text-slate-100 flex flex-col" dir={rtl ? 'rtl' : 'ltr'}>
                        {/* Ticket Header */}
                        <div className="p-5 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950/60 border-b border-emerald-500/20 text-center relative">
                            <button
                                type="button"
                                onClick={() => setVipPassRes(null)}
                                className="absolute left-4 rtl:left-auto rtl:right-4 top-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 flex items-center justify-center transition-all cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 mx-auto flex items-center justify-center mb-2 shadow-inner">
                                <Scissors size={24} />
                            </div>
                            <h3 className="font-black text-lg text-white tracking-wide">FLARE ONE LUXURY BARBERSHOP</h3>
                            <span className="inline-block mt-1 px-3 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold border border-emerald-500/30 uppercase tracking-widest">
                                VIP Appointment Pass
                            </span>
                        </div>

                        {/* Ticket Body */}
                        <div className="p-5 space-y-4">
                            {/* Appointment Time & Date Highlight */}
                            <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-500/30 text-center">
                                <span className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider block mb-1">الموعد المحجوز</span>
                                <div className="text-2xl font-black text-white font-mono tracking-tight" dir="ltr">
                                    {formatAppointmentTime(vipPassRes.time)}
                                </div>
                                <div className="text-xs font-bold text-slate-300 font-mono mt-1" dir="ltr">
                                    {formatAppointmentDate(vipPassRes.date)}
                                </div>
                            </div>

                            {/* Details Grid */}
                            <div className="space-y-2.5 text-xs bg-white/5 rounded-2xl p-4 border border-white/5">
                                <div className="flex justify-between items-center py-1 border-b border-white/5">
                                    <span className="text-slate-400">اسم العميل:</span>
                                    <span className="font-extrabold text-white text-sm">
                                        {vipPassRes.customerName.replace(/\s*\([^)]*\)/, '')}
                                    </span>
                                </div>

                                {Boolean(extractCustomerInfo(vipPassRes).cleanPhone) && (
                                    <div className="flex justify-between items-center py-1 border-b border-white/5">
                                        <span className="text-slate-400">رقم الهاتف:</span>
                                        <span className="font-mono font-bold text-emerald-400" dir="ltr">
                                            {extractCustomerInfo(vipPassRes).cleanPhone}
                                        </span>
                                    </div>
                                )}

                                <div className="flex justify-between items-center py-1 border-b border-white/5">
                                    <span className="text-slate-400">مصفف الشعر:</span>
                                    <span className="font-bold text-white flex items-center gap-1">
                                        <Scissors size={12} className="text-emerald-400" />
                                        <span>{getStaffName(vipPassRes.staffId, vipPassRes.staffName || (vipPassRes as any).staff_name || (vipPassRes.payload as any)?.staff_name)}</span>
                                    </span>
                                </div>

                                <div className="flex justify-between items-center py-1 border-b border-white/5">
                                    <span className="text-slate-400">الفرع:</span>
                                    <span className="font-bold text-slate-200">
                                        {activeBranch?.name || 'الفرع الرئيسي'}
                                    </span>
                                </div>

                                <div className="flex justify-between items-center py-1">
                                    <span className="text-slate-400">حالة الموعد:</span>
                                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                        vipPassRes.status === 'confirmed' 
                                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                                            : vipPassRes.status === 'pending' 
                                            ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' 
                                            : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                                    }`}>
                                        {vipPassRes.status === 'confirmed' ? 'موعد مؤكد' : vipPassRes.status === 'pending' ? 'قيد الانتظار' : vipPassRes.status}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Ticket Actions */}
                        <div className="p-5 pt-0 flex flex-col gap-2">
                            <button
                                type="button"
                                onClick={() => handlePrintVipTicket(vipPassRes)}
                                className="w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition-all cursor-pointer active:scale-98"
                            >
                                <Printer size={16} />
                                <span>طباعة تذكرة موعد حرارية (80mm)</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => handleSendWhatsAppMessage(vipPassRes)}
                                className="w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                            >
                                <MessageSquare size={15} className="text-emerald-400" />
                                <span>إرسال تأكيد الموعد للعميل عبر واتساب</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* نافذة تأكيد رفض الحجز وإدخال سبب الرفض */}
            {rejectingRes && createPortal(
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in" dir="rtl">
                    <div className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden animate-scale-up">
                        {/* Header */}
                        <div className="p-4 bg-gradient-to-r from-rose-950/70 via-slate-900 to-slate-900 border-b border-rose-500/20 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
                                    <AlertCircle size={20} />
                                </div>
                                <div>
                                    <h3 className="font-bold text-base text-white">
                                        {rejectingRes.status === 'confirmed' ? 'تأكيد إلغاء الحجز' : 'تأكيد رفض الحجز'}
                                    </h3>
                                    <p className="text-xs text-rose-300/80">
                                        {rejectingRes.status === 'confirmed' ? 'تحديد سبب الإلغاء وحفظه وإشعار العميل فوراً' : 'تحديد سبب الرفض وإشعار العميل فوراً'}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setRejectingRes(null)}
                                className="w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer transition-colors"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Content */}
                        <div className="p-5 space-y-4">
                            {/* Reservation summary card */}
                            {(() => {
                                const { cleanCustomerName, cleanPhone } = extractCustomerInfo(rejectingRes);
                                return (
                                    <div className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700/70 text-xs space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-slate-400">العميل:</span>
                                            <span className="font-bold text-white text-sm">{cleanCustomerName}</span>
                                        </div>
                                        {cleanPhone && (
                                            <div className="flex items-center justify-between">
                                                <span className="text-slate-400">رقم الهاتف:</span>
                                                <span className="font-mono text-emerald-400 font-bold" dir="ltr">{cleanPhone}</span>
                                            </div>
                                        )}
                                        <div className="flex items-center justify-between">
                                            <span className="text-slate-400">الموعد:</span>
                                            <span className="font-bold text-slate-200">{formatAppointmentDate(rejectingRes.date)} · {formatAppointmentTime(rejectingRes.time)}</span>
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <span className="text-slate-400">المصفف:</span>
                                            <span className="font-bold text-slate-200">{getStaffName(rejectingRes.staffId, rejectingRes.staffName || (rejectingRes as any).staff_name || (rejectingRes.payload as any)?.staff_name)}</span>
                                        </div>
                                    </div>
                                );
                            })()}

                            {/* Selectable Quick Reasons */}
                            <div className="space-y-2">
                                <label className="block text-xs font-bold text-slate-300">
                                    اختر سبب الرفض (سيتم حفظه في السجل وإبلاغ العميل):
                                </label>
                                <div className="space-y-1.5">
                                    {QUICK_REJECT_REASONS.map((reason) => (
                                        <label
                                            key={reason}
                                            onClick={() => setRejectReason(reason)}
                                            className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                                                rejectReason === reason
                                                    ? 'bg-rose-500/15 border-rose-500/50 text-white font-bold shadow-xs'
                                                    : 'bg-slate-800/50 border-slate-700/60 text-slate-300 hover:bg-slate-800'
                                            }`}
                                        >
                                            <input
                                                type="radio"
                                                name="reject_reason"
                                                checked={rejectReason === reason}
                                                onChange={() => setRejectReason(reason)}
                                                className="w-3.5 h-3.5 text-rose-500 focus:ring-0 focus:ring-offset-0 bg-slate-900 border-slate-600"
                                            />
                                            <span>{reason}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            {/* Custom reason input */}
                            {rejectReason === 'سبب آخر' && (
                                <div className="space-y-1 animate-fade-in">
                                    <label className="block text-xs font-semibold text-slate-400">
                                        اكتب سبب الرفض بالتفصيل:
                                    </label>
                                    <textarea
                                        value={customRejectReason}
                                        onChange={(e) => setCustomRejectReason(e.target.value)}
                                        placeholder="مثال: الصالون محجوز بالكامل لمناسبة خاصة..."
                                        rows={2}
                                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 resize-none"
                                    />
                                </div>
                            )}
                        </div>

                        {/* Actions */}
                        <div className="p-4 bg-slate-950/60 border-t border-slate-800 flex items-center justify-end gap-2.5">
                            <button
                                type="button"
                                onClick={() => setRejectingRes(null)}
                                className="px-4 py-2 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold transition-all cursor-pointer"
                            >
                                تراجع / إلغاء
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmReject}
                                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-rose-600/30 transition-all cursor-pointer active:scale-95"
                            >
                                <X size={14} className="stroke-[3]" />
                                <span>{rejectingRes.status === 'confirmed' ? 'تأكيد إلغاء الحجز' : 'تأكيد الرفض والإلغاء'}</span>
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* نافذة معاينة الفاتورة للحجز المكتمل */}
            {previewInvoiceModal && createPortal(
                <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in" dir="rtl" onClick={() => setPreviewInvoiceModal(null)}>
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-scale-in" onClick={(e) => e.stopPropagation()}>
                        {/* Header */}
                        <div className="no-print px-5 py-4 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-emerald-600/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500">
                                    <FileText size={18} />
                                </div>
                                <div>
                                    <h3 className="font-bold text-base text-slate-900 dark:text-white">معاينة الفاتورة المكتملة</h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {previewInvoiceModal.invoice ? `فاتورة مبيعات مسجلة رقم #${previewInvoiceModal.invoice.id}` : 'بيانات الحجز المكتمل'}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setPreviewInvoiceModal(null)}
                                className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center cursor-pointer transition-colors"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Content: Actual Invoice Receipt */}
                        <div className="p-4 sm:p-5 overflow-y-auto custom-scrollbar flex-1 bg-slate-100/80 dark:bg-slate-950/60">
                            {previewInvoiceModal.invoice ? (
                                <div className="flex justify-center">
                                    <InvoiceReceipt invoice={previewInvoiceModal.invoice} />
                                </div>
                            ) : (
                                <div className="space-y-3 font-sans">
                                    <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
                                        <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-sm">
                                            <Check size={16} className="stroke-[2.5]" />
                                            <span>تم إتمام وتحويل هذا الحجز لفاتورة كاشير بنجاح</span>
                                        </div>
                                        <div className="text-slate-600 dark:text-slate-300 text-xs space-y-1.5 pt-1">
                                            <p>العميل: <strong className="text-slate-900 dark:text-white">{extractCustomerInfo(previewInvoiceModal.res).cleanCustomerName}</strong></p>
                                            <p>الموعد: <strong className="text-slate-900 dark:text-white">{previewInvoiceModal.res.date} {previewInvoiceModal.res.time}</strong></p>
                                            <p>المصفف: <strong className="text-slate-900 dark:text-white">{getStaffName(previewInvoiceModal.res.staffId, previewInvoiceModal.res.staffName || (previewInvoiceModal.res as any).staff_name)}</strong></p>
                                            {previewInvoiceModal.res.serviceName && <p>الخدمة: <strong className="text-slate-900 dark:text-white">{previewInvoiceModal.res.serviceName}</strong></p>}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Actions Footer (Print + WhatsApp + Invoices Log + Close) */}
                        <div className="no-print px-5 py-3.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                            {previewInvoiceModal.invoice ? (
                                <div className="flex-1 min-w-[220px]">
                                    <PrintActions invoice={previewInvoiceModal.invoice} />
                                </div>
                            ) : (
                                <div />
                            )}
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setPreviewInvoiceModal(null);
                                        if (onNavigate) onNavigate('invoices');
                                        else window.location.hash = '#/invoices';
                                    }}
                                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer transition-colors"
                                >
                                    فتح سجل الفواتير
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPreviewInvoiceModal(null)}
                                    className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs cursor-pointer transition-colors"
                                >
                                    إغلاق
                                </button>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};
