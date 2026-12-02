import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MapPin,
  Clock,
  Scissors,
  ArrowUpLeft,
  Sun,
  Moon,
  Phone,
  CheckCircle2,
  Zap,
  MessageCircle,
  ChevronLeft,
  CalendarCheck2,
  UserRound,
  Megaphone,
  LogIn,
  UserPlus,
  Lock,
  Receipt,
  Bell,
  Star,
} from 'lucide-react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import type {
  Branch,
  PromoItem,
  SalonBookingSettings,
  SalonProfile,
  StaffMember,
  ThemeMode,
} from '../types';
import { PromoCard } from './PromoCard';
import { PWAInstallButton } from './PWAInstallButton';
import { localDateKey } from '../lib/formatters';
import heroLoungeImage from '../assets/images/flare_hero_lounge_1795305960741.jpg';

interface CustomerHomePageProps {
  salonProfile: SalonProfile;
  branches: Branch[];
  staff: StaffMember[];
  promotions: PromoItem[];
  settings: SalonBookingSettings;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenCustomerAuth: (
    mode?: 'login' | 'register',
    intent?: { goToBooking?: boolean; branchId?: string },
  ) => void;
  onOpenBookingWizard?: (branchId?: string) => void;
  onSecretPortalTrigger: () => void;
}

const EASE_FLARE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface SpotlightTileProps {
  children: React.ReactNode;
  className?: string;
  id?: string;
}

const SpotlightTile: React.FC<SpotlightTileProps> = ({ children, className = '', id }) => {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  const spotlight = useMotionTemplate`radial-gradient(420px circle at ${mouseX}px ${mouseY}px, rgba(255, 90, 31, 0.08), transparent 72%)`;

  return (
    <div
      id={id}
      onMouseMove={handleMouseMove}
      className={`group relative overflow-hidden rounded-[26px] border border-zinc-200/90 dark:border-white/[0.08] bg-white dark:bg-[#0B0D11] transition-colors ${className}`}
    >
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-[26px] opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        style={{ background: spotlight }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
};

export const CustomerHomePage: React.FC<CustomerHomePageProps> = ({
  salonProfile,
  branches,
  staff,
  promotions,
  settings,
  theme,
  onToggleTheme,
  onOpenCustomerAuth,
  onOpenBookingWizard,
  onSecretPortalTrigger,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeNav, setActiveNav] = useState<'overview' | 'branches' | 'platform'>('overview');

  const heroStageRef = useRef<HTMLDivElement>(null);
  const secretTapTimestampsRef = useRef<number[]>([]);

  const { scrollYProgress } = useScroll();
  const scrollScaleX = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  const { scrollYProgress: heroStageProgress } = useScroll({
    target: heroStageRef,
    offset: ['start end', 'end start'],
  });
  const heroParallaxY = useTransform(heroStageProgress, [0, 1], [-20, 20]);
  const heroParallaxScale = useTransform(heroStageProgress, [0, 0.5, 1], [1.06, 1.02, 1.04]);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 36);
      const overEl = document.getElementById('overview');
      const branchEl = document.getElementById('branches');
      const platEl = document.getElementById('platform');
      const offset = window.scrollY + 260;
      if (platEl && offset >= platEl.offsetTop) {
        setActiveNav('platform');
      } else if (branchEl && offset >= branchEl.offsetTop) {
        setActiveNav('branches');
      } else if (overEl && offset >= overEl.offsetTop) {
        setActiveNav('overview');
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const safeBranches = Array.isArray(branches) ? branches : [];
  const safeStaff = Array.isArray(staff) ? staff : [];
  const safePromotions = useMemo(() => {
    const list = Array.isArray(promotions) ? promotions : [];
    const todayStr = new Date().toISOString().slice(0, 10);
    return list.filter((p) => {
      if (!p.active) return false;
      if (p.expiresAt && p.expiresAt < todayStr) return false;
      return true;
    });
  }, [promotions]);
  const safeSettings = settings || {};

  const primaryBranch = safeBranches[0] || {
    id: '1',
    name: salonProfile?.branchName || salonProfile?.salonName || 'Main Store',
    address: salonProfile?.branchLocation || 'العنوان غير مسجّل بعد',
    hours: salonProfile?.hours || '10:00 ص – 12:00 م',
    phone: salonProfile?.phone || '01026695879',
  };

  const hasValidAddress =
    Boolean(primaryBranch.address) && primaryBranch.address !== 'العنوان غير مسجّل بعد';

  const nowDate = new Date();
  const todayIso = localDateKey(nowDate);
  const isTodayHoliday = (safeSettings.holidays || []).some((h) => h?.date === todayIso);
  const isTodayWeeklyOff = (safeSettings.weeklyOffDays || []).includes(nowDate.getDay());
  const parseHHMM = (hhmm?: string, fallback: number = 0): number => {
    const parts = String(hhmm || '').split(':').map(Number);
    if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return fallback;
    return parts[0] * 60 + parts[1];
  };
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();
  const openStartMin = parseHHMM(safeSettings.workingHours?.startTime, 10 * 60);
  const openEndMin = parseHHMM(safeSettings.workingHours?.endTime, 23 * 60 + 30);
  const isSalonOpenNow =
    !isTodayHoliday && !isTodayWeeklyOff && nowMinutes >= openStartMin && nowMinutes <= openEndMin;
  const salonStatusLabel = isTodayHoliday
    ? 'إجازة رسمية اليوم'
    : isTodayWeeklyOff
      ? 'إجازة أسبوعية اليوم'
      : isSalonOpenNow
        ? 'مفتوح الآن'
        : 'مغلق الآن';

  const isBarberOnLeaveToday = (staffId: string) =>
    (safeSettings.staffLeaves || []).some((lv) => {
      if (!lv || String(lv.staffId) !== String(staffId)) return false;
      const start = lv.startDate || '';
      const end = lv.endDate || start;
      return todayIso >= start && todayIso <= end;
    });

  const scrollToSection = (sectionId: 'overview' | 'branches' | 'platform') => {
    setActiveNav(sectionId);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Undiscoverable 5-tap secret trigger on footer copyright (zero visual cue)
  const handleSecretCopyrightTap = () => {
    const now = Date.now();
    const recent = secretTapTimestampsRef.current.filter((t) => now - t < 2500);
    recent.push(now);
    secretTapTimestampsRef.current = recent;
    if (recent.length >= 5) {
      secretTapTimestampsRef.current = [];
      onSecretPortalTrigger();
    }
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-[#FAFAFB] dark:bg-[#050608] text-zinc-950 dark:text-[#F8F9FA] transition-colors flex flex-col">
      {/* Precision Top Scroll Progress Line */}
      <motion.div
        style={{ scaleX: scrollScaleX }}
        className="fixed top-0 inset-x-0 h-[2px] bg-[#FF5A1F] origin-right z-50 pointer-events-none"
      />

      {/* Scroll-Aware Floating Architectural Header (Pure Customer Navigation) */}
      <div className="sticky top-0 z-40 px-2.5 sm:px-6 pt-2.5 sm:pt-3 transition-all duration-300">
        <header
          className={`mx-auto w-full h-14 sm:h-16 lg:h-[78px] px-2.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 transition-all duration-300 ${
            scrolled
              ? 'max-w-5xl rounded-2xl bg-white/88 dark:bg-[#0B0D11]/88 backdrop-blur-2xl border border-zinc-200/90 dark:border-white/[0.1] shadow-[0_12px_36px_rgba(0,0,0,0.08)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.55)]'
              : 'max-w-6xl rounded-2xl bg-transparent border border-transparent'
          }`}
        >
          {/* Zone 1: Clean Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2 sm:gap-3 min-w-0 shrink group"
          >
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-zinc-950 dark:bg-[#14171F] border border-zinc-800/80 dark:border-white/10 p-1 sm:p-1.5 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 shadow-xs">
              <img
                src="/icon.png"
                alt="Flare One"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain scale-105"
              />
            </div>
            <span
              dir="ltr"
              className="font-numeric text-[15px] sm:text-lg font-extrabold tracking-tight text-zinc-950 dark:text-white whitespace-nowrap truncate"
            >
              Flare One
            </span>
          </a>

          {/* Zone 2: Floating Segmented Navigation */}
          <nav
            aria-label="التنقل الرئيسي"
            className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-zinc-100/80 dark:bg-white/[0.04] border border-zinc-200/70 dark:border-white/[0.06]"
          >
            {(
              [
                { id: 'overview', label: 'عن المنصة' },
                { id: 'branches', label: 'الفروع' },
                { id: 'platform', label: 'طريقة الحجز' },
              ] as const
            ).map((item) => {
              const isActive = activeNav === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(item.id);
                  }}
                  className={`relative px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-zinc-950 dark:text-white'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="flare-nav-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-white dark:bg-[#171B23] border border-zinc-200/80 dark:border-white/[0.08] shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </a>
              );
            })}
          </nav>

          {/* Zone 3: Theme Toggle + Customer Login + Primary Book CTA (opens Customer Auth) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              className="w-9 h-9 sm:min-w-[38px] sm:min-h-[38px] rounded-xl border border-zinc-200/90 dark:border-white/[0.08] bg-white dark:bg-[#11141B] text-zinc-600 dark:text-zinc-300 hover:border-[#FF5A1F]/60 hover:text-[#FF5A1F] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              aria-label={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
              title={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => onOpenCustomerAuth('login')}
              className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-9 sm:min-h-[38px] px-2.5 sm:px-3.5 rounded-xl border border-zinc-200/90 dark:border-white/[0.1] bg-white dark:bg-[#11141B] hover:border-[#FF5A1F]/60 text-zinc-900 dark:text-white text-[11.5px] sm:text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserRound className="hidden min-[390px]:inline-block w-3.5 h-3.5 text-[#EA4E15] dark:text-[#FF5A1F] shrink-0" />
              <span>دخول</span>
            </button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() =>
                onOpenBookingWizard
                  ? onOpenBookingWizard()
                  : onOpenCustomerAuth('login', { goToBooking: true })
              }
              className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-9 sm:min-h-[38px] px-3 sm:px-4 rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] text-white text-[11.5px] sm:text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CalendarCheck2 className="hidden min-[390px]:inline-block w-3.5 h-3.5 shrink-0" />
              <span>احجز الآن</span>
            </motion.button>
          </div>
        </header>
      </div>

      <main id="top" className="flex-1">
        {/* BAND 1: Flagship Cinematic Hero & Platform Description */}
        <section className="relative overflow-hidden pt-6 sm:pt-10 lg:pt-12 pb-10 lg:pb-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[420px] flare-subtle-grid [mask-image:linear-gradient(to_bottom,black_20%,transparent_100%)]"
          />

          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-9 lg:space-y-11">
            {/* Editorial Headline Block */}
            <div className="max-w-3xl space-y-5 text-right">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: EASE_FLARE }}
                className="flex items-center gap-3 text-xs sm:text-sm font-medium text-zinc-500 dark:text-zinc-400"
              >
                <span className="w-6 h-[2px] bg-[#FF5A1F] shrink-0" aria-hidden="true" />
                <span dir="ltr" className="font-numeric font-bold text-zinc-900 dark:text-white">
                  Flare One
                </span>
                <span aria-hidden="true">·</span>
                <span>منصة لصالونات الحلاقة ونقاط البيع</span>
              </motion.div>

              <h1 className="font-display text-[clamp(2.15rem,4.8vw,3.95rem)] font-bold tracking-tight text-zinc-950 dark:text-white leading-[1.14]">
                <span className="block overflow-hidden pb-1">
                  <motion.span
                    initial={{ y: '105%' }}
                    animate={{ y: 0 }}
                    transition={{ duration: 0.65, ease: EASE_FLARE }}
                    className="block"
                  >
                    تجربة حلاقة أسرع في{' '}
                    <span className="text-[#EA4E15] dark:text-[#FF5A1F]">
                      {salonProfile.salonName}
                    </span>
                  </motion.span>
                </span>
                <span className="block overflow-hidden pb-1">
                  <motion.span
                    initial={{ y: '105%' }}
                    animate={{ y: 0 }}
                    transition={{ duration: 0.65, delay: 0.08, ease: EASE_FLARE }}
                    className="block text-zinc-500 dark:text-zinc-400"
                  >
                    حسابك، مواعيدك، وفواتيرك في مكان واحد.
                  </motion.span>
                </span>
              </h1>

              <motion.p
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.16, ease: EASE_FLARE }}
                className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl"
              >
                سجّل حسابك كعميل علشان تحجز معادك أونلاين مع الحلاق اللي بتفضله، وتتابع فواتيرك
                والعروض الحصرية ويوصلك إشعار فوري أول ما الكاشير يأكّد حجزك.
              </motion.p>

              {/* High-Contrast Tactile Action Row */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.22, ease: EASE_FLARE }}
                className="flex flex-wrap items-center gap-3.5 pt-1"
              >
                <motion.button
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 28 }}
                  onClick={() =>
                    onOpenBookingWizard
                      ? onOpenBookingWizard()
                      : onOpenCustomerAuth('login', { goToBooking: true })
                  }
                  className="group inline-flex items-center justify-center gap-2.5 min-h-[50px] px-7 py-3 rounded-2xl bg-[#FF5A1F] hover:bg-[#EA4E15] text-white font-bold text-sm shadow-[0_12px_30px_rgba(255,90,31,0.28)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CalendarCheck2 className="w-4 h-4 shrink-0" />
                  <span>احجز معادك أونلاين الآن</span>
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onOpenCustomerAuth('register', { goToBooking: true })}
                  className="inline-flex items-center justify-center gap-2 min-h-[50px] px-5 py-3 rounded-2xl border border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#0D1016] hover:border-[#FF5A1F]/60 text-zinc-900 dark:text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 text-[#EA4E15] dark:text-[#FF5A1F] shrink-0" />
                  <span>إنشاء حساب عميل جديد</span>
                </motion.button>
              </motion.div>
            </div>

            {/* Full-Width Scroll-Linked Parallax Visual Stage */}
            <motion.div
              ref={heroStageRef}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.2, ease: EASE_FLARE }}
              className="relative w-full h-[320px] sm:h-[410px] lg:h-[470px] rounded-[28px] overflow-hidden bg-zinc-950 border border-zinc-200/80 dark:border-white/[0.08] shadow-[0_24px_60px_rgba(0,0,0,0.12)] dark:shadow-[0_28px_80px_rgba(0,0,0,0.65)]"
            >
              {!heroImgFailed ? (
                <motion.img
                  style={{ y: heroParallaxY, scale: heroParallaxScale }}
                  src={heroLoungeImage}
                  alt={`صالون ${salonProfile.salonName}`}
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover will-change-transform"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#0A0C10] via-[#14171F] to-[#1D120D] flex items-center justify-center">
                  <Scissors className="w-12 h-12 text-[#FF5A1F]" />
                </div>
              )}

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/10"
              />

              {/* Single-Row Floating Glass Fact Dock */}
              <div className="absolute inset-x-4 sm:inset-x-6 bottom-4 sm:bottom-6">
                <div className="rounded-2xl bg-black/65 backdrop-blur-xl border border-white/12 px-4 sm:px-6 py-4 grid grid-cols-2 lg:grid-cols-12 gap-4 items-center text-right">
                  <div className="lg:col-span-4 min-w-0">
                    <p className="text-[11px] font-medium text-zinc-400">المقر المسجّل</p>
                    <p className="font-display text-sm sm:text-base font-bold text-white truncate mt-0.5">
                      فرع {primaryBranch.name}
                    </p>
                    {hasValidAddress && (
                      <p className="text-[11px] text-zinc-300/80 truncate mt-0.5">
                        {primaryBranch.address}
                      </p>
                    )}
                  </div>

                  <div className="lg:col-span-3 lg:border-r lg:border-white/12 lg:pr-5 min-w-0">
                    <p className="text-[11px] font-medium text-zinc-400">
                      مواعيد العمل ·{' '}
                      <span
                        className={
                          isSalonOpenNow ? 'text-emerald-400 font-bold' : 'text-amber-300 font-bold'
                        }
                      >
                        {salonStatusLabel}
                      </span>
                    </p>
                    <p className="font-numeric text-sm sm:text-base font-semibold text-white truncate mt-0.5">
                      {primaryBranch.hours}
                    </p>
                  </div>

                  <div className="lg:col-span-3 lg:border-r lg:border-white/12 lg:pr-5 min-w-0">
                    <p className="text-[11px] font-medium text-zinc-400">الفروع وفريق الحلاقين</p>
                    <p className="font-numeric text-sm sm:text-base font-semibold text-white mt-0.5">
                      {safeBranches.length} {safeBranches.length === 1 ? 'فرع' : 'فروع'} · {safeStaff.length}{' '}
                      حلاق
                    </p>
                  </div>

                  <div className="lg:col-span-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => onOpenCustomerAuth('login', { goToBooking: true })}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-[#FF5A1F] text-zinc-950 hover:text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>ابدأ الحجز</span>
                      <ArrowUpLeft className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ACTIVE OFFERS & ANNOUNCEMENTS BAND */}
        {safePromotions.length > 0 && (
          <section id="offers" className="py-8 sm:py-10">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#EA4E15] dark:text-[#FF5A1F]">
                    <Megaphone className="w-3.5 h-3.5" />
                    <span>العروض والإعلانات الحالية</span>
                  </p>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white mt-1">
                    أحدث عروض وتنبيهات {salonProfile?.salonName || 'Flare One'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenCustomerAuth('register')}
                  className="text-xs font-bold text-[#EA4E15] dark:text-[#FF5A1F] hover:underline self-start sm:self-auto cursor-pointer inline-flex items-center gap-1"
                >
                  <span>سجّل حسابك للاستفادة من العروض</span>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {safePromotions.map((promo) => (
                  <PromoCard
                    key={promo.id}
                    item={promo}
                    onActionClick={() => onOpenCustomerAuth('login', { goToBooking: true })}
                    actionLabel="سجّل دخول واحجز"
                  />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* BAND 2: Account-Protected Booking Overview & Features (Descriptive Gate) */}
        <section id="overview" className="py-10 sm:py-14 scroll-mt-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.5, ease: EASE_FLARE }}
            >
              <SpotlightTile className="p-6 sm:p-9 lg:p-10">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  {/* Right Description */}
                  <div className="lg:col-span-7 space-y-4 text-right">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#FF5A1F]/12 text-[#EA4E15] dark:text-[#FF5A1F] text-xs font-bold">
                      <Lock className="w-3.5 h-3.5" />
                      <span>الحجز متاح لأصحاب الحسابات المسجّلة</span>
                    </div>

                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-white leading-tight">
                      سجّل دخولك أو اعمل حساب في 20 ثانية واحجز معادك فوراً
                    </h2>

                    <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-2xl">
                      علشان نضمن تأكيد المواعيد الحقيقية ووصول إشعار القبول أو الرفض من الكاشير
                      لحسابك مباشرةً، الحجز ومتابعة الفواتير متاحين داخل حساب العميل الخاص بيك على{' '}
                      <span dir="ltr" className="font-numeric font-bold text-zinc-900 dark:text-white">
                        Flare One
                      </span>
                      .
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => onOpenCustomerAuth('login', { goToBooking: true })}
                        className="min-h-[46px] px-6 rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <LogIn className="w-4 h-4" />
                        <span>تسجيل الدخول للحجز</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenCustomerAuth('register', { goToBooking: true })}
                        className="min-h-[46px] px-5 rounded-xl border border-zinc-200 dark:border-white/[0.12] bg-zinc-50 dark:bg-[#10131A] hover:border-[#FF5A1F]/60 text-zinc-950 dark:text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <UserPlus className="w-4 h-4 text-[#EA4E15] dark:text-[#FF5A1F]" />
                        <span>عمل حساب جديد</span>
                      </button>
                    </div>
                  </div>

                  {/* Left Account Perks */}
                  <div className="lg:col-span-5 grid grid-cols-1 gap-3">
                    {[
                      {
                        icon: CalendarCheck2,
                        title: 'حجز فوري متزامن مع الكاشير',
                        desc: 'اختار الفرع والحلاق والوقت المتاح وطلبك بيوصل للكاشير والإدارة في نفس اللحظة.',
                      },
                      {
                        icon: Bell,
                        title: 'إشعار لحظي بنتيجة حجزك',
                        desc: 'أول ما الإدارة تقبل أو ترد على طلبك بيوصلك إشعار مباشر داخل حسابك.',
                      },
                      {
                        icon: Receipt,
                        title: 'سجل فواتيرك وكودك الشخصي',
                        desc: 'راجع كل فواتيرك السابقة في الصالون واستفد من العروض والإعلانات الحصرية.',
                      },
                    ].map((perk) => {
                      const Icon = perk.icon;
                      return (
                        <div
                          key={perk.title}
                          className="flex items-start gap-3.5 rounded-2xl bg-[#FAFAFB] dark:bg-[#07090D] border border-zinc-200/80 dark:border-white/[0.06] p-4"
                        >
                          <div className="w-9 h-9 rounded-xl bg-[#FF5A1F]/12 text-[#EA4E15] dark:text-[#FF5A1F] flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
                              {perk.title}
                            </h3>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                              {perk.desc}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </SpotlightTile>
            </motion.div>
          </div>
        </section>

        {/* BAND 3: Customer Branches Directory & Booking Journey */}
        <section id="platform" className="py-10 sm:py-16 lg:py-20 scroll-mt-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, ease: EASE_FLARE }}
              className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2"
            >
              <div className="space-y-2 max-w-2xl">
                <p className="flex items-center gap-2 text-xs font-bold text-[#EA4E15] dark:text-[#FF5A1F]">
                  <span dir="ltr" className="font-numeric">
                    Flare One
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>فروع الصالون ونظام المواعيد</span>
                </p>
                <h2 className="font-display text-2xl sm:text-3xl lg:text-[2.15rem] font-bold text-zinc-950 dark:text-white leading-tight">
                  تعرّف على فروعنا وفريق الحلاقين
                </h2>
              </div>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-sm leading-relaxed">
                <span dir="ltr" className="font-numeric font-bold text-zinc-900 dark:text-white">
                  Flare One
                </span>{' '}
                بتنظّم مواعيدك في صالون {salonProfile.salonName} بسهولة وسرعة مع تأكيد فوري من
                الفرع.
              </p>
            </motion.div>

            {/* Asymmetric 12-Column Customer-Focused Bento Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* BENTO TILE 1 (7 cols): Branches Directory */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.5, ease: EASE_FLARE }}
                className="lg:col-span-7"
              >
                <SpotlightTile
                  id="branches"
                  className="h-full p-6 sm:p-7 flex flex-col justify-between gap-6 scroll-mt-24"
                >
                  <div className="space-y-2 pb-1">
                    <div className="inline-flex items-center gap-2 text-xs font-bold text-[#EA4E15] dark:text-[#FF5A1F]">
                      <MapPin className="w-4 h-4" />
                      <span>فروع {salonProfile?.salonName || 'Flare One'}</span>
                    </div>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white">
                      اختار أقرب فرع ليك
                    </h3>
                  </div>

                  <div className="divide-y divide-zinc-200/80 dark:divide-white/[0.07] flex-1">
                    {safeBranches.map((branch, idx) => (
                      <div
                        key={branch.id}
                        className="py-4 first:pt-3 last:pb-1 flex flex-col gap-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-numeric text-[11px] font-bold text-[#EA4E15] dark:text-[#FF5A1F]">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <h4 className="font-display text-base font-bold text-zinc-950 dark:text-white truncate">
                                فرع {branch.name}
                              </h4>
                            </div>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                              {branch.address}
                            </p>
                          </div>

                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.95 }}
                            onClick={() =>
                              onOpenBookingWizard
                                ? onOpenBookingWizard(branch.id)
                                : onOpenCustomerAuth('login', {
                                    goToBooking: true,
                                    branchId: branch.id,
                                  })
                            }
                            className="inline-flex items-center gap-1 min-h-[36px] px-3.5 py-1.5 rounded-xl bg-zinc-950 hover:bg-[#FF5A1F] dark:bg-white dark:hover:bg-[#FF5A1F] text-white dark:text-[#050608] dark:hover:text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <span>احجز</span>
                            <ArrowUpLeft className="w-3.5 h-3.5" />
                          </motion.button>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                          <span className="inline-flex items-center gap-1 font-numeric">
                            <Clock className="w-3 h-3 shrink-0" />
                            {branch.hours}
                          </span>
                          <span className="inline-flex items-center gap-1 font-numeric font-semibold text-emerald-700 dark:text-emerald-400">
                            <Phone className="w-3 h-3 shrink-0" />
                            <span dir="ltr">{branch.phone || '01026695879'}</span>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </SpotlightTile>
              </motion.div>

              {/* BENTO TILE 2 (5 cols): Customer Direct Booking Steps */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.5, delay: 0.06, ease: EASE_FLARE }}
                className="lg:col-span-5"
              >
                <SpotlightTile className="h-full p-6 sm:p-7 flex flex-col justify-between gap-6">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-2 text-xs font-bold text-[#EA4E15] dark:text-[#FF5A1F]">
                      <MessageCircle className="w-4 h-4" />
                      <span>حجز متزامن مع الكاشير</span>
                    </div>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white">
                      خطوات حجزك في أقل من دقيقة
                    </h3>
                  </div>

                  <div className="space-y-3.5 flex-1">
                    {[
                      {
                        num: '01',
                        title: 'سجّل دخولك أو اعمل حساب عميل',
                        desc: 'باسمك الثلاثي ورقم موبايلك علشان يوصلك كود العميل وإشعاراتك وفواتيرك.',
                      },
                      {
                        num: '02',
                        title: 'اختار الفرع والحلاق والمعاد',
                        desc: 'استعرض المواعيد المتاحة حسب جدول كل حلاق وأيام العمل المعتمدة.',
                      },
                      {
                        num: '03',
                        title: 'مزامنة فورية وإشعار بالرد',
                        desc: 'طلبك بيوصل للكاشير والإدارة فوراً وبيوصلك إشعار بالقبول أو الرفض.',
                      },
                    ].map((step) => (
                      <div
                        key={step.num}
                        className="flex items-start gap-3.5 rounded-2xl bg-[#FAFAFB] dark:bg-[#07090D] border border-zinc-200/80 dark:border-white/[0.06] p-4"
                      >
                        <span className="font-numeric text-xs font-extrabold text-[#EA4E15] dark:text-[#FF5A1F] bg-[#FF5A1F]/10 border border-[#FF5A1F]/20 rounded-lg px-2 py-1 shrink-0">
                          {step.num}
                        </span>
                        <div className="space-y-1 min-w-0">
                          <h4 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                            {step.title}
                          </h4>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                            {step.desc}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </SpotlightTile>
              </motion.div>

              {/* BENTO TILE 2.5 (12 cols): Live Barbers Team Strip */}
              {safeStaff.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.5, delay: 0.08, ease: EASE_FLARE }}
                  className="lg:col-span-12"
                >
                  <SpotlightTile className="p-6 sm:p-7 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                      <div>
                        <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#EA4E15] dark:text-[#FF5A1F]">
                          <Scissors className="w-3.5 h-3.5" />
                          <span>فريق الحلاقين</span>
                        </p>
                        <h3 className="font-display text-lg sm:text-xl font-bold text-zinc-950 dark:text-white mt-0.5">
                          اختار الحلاق اللي يناسب ستايلك
                        </h3>
                      </div>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        حالة التوفر بتتحدث تلقائياً حسب جدول إجازات الصالون
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {safeStaff.slice(0, 6).map((member) => {
                        const onLeave = isBarberOnLeaveToday(member.id);
                        return (
                          <div
                            key={member.id}
                            className="rounded-2xl bg-[#FAFAFB] dark:bg-[#07090D] border border-zinc-200/80 dark:border-white/[0.07] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="flex items-start sm:items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-zinc-950 dark:bg-[#14171F] text-[#FF5A1F] flex items-center justify-center shrink-0">
                                <Scissors className="w-4 h-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="font-display text-sm font-bold text-zinc-950 dark:text-white leading-snug">
                                  {member.name}
                                </p>
                                <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed mt-0.5">
                                  {member.role}
                                </p>
                                <div className="flex items-center gap-2 mt-1.5 text-[11px]">
                                  <span className="inline-flex items-center gap-0.5 font-numeric font-bold text-amber-600 dark:text-amber-400">
                                    <Star className="w-3 h-3 fill-current" />
                                    {member.rating}
                                  </span>
                                  <span aria-hidden="true" className="text-zinc-400 dark:text-zinc-500 font-bold">•</span>
                                  <span
                                    className={
                                      onLeave
                                        ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                        : 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                    }
                                  >
                                    {onLeave ? 'في إجازة اليوم' : 'متاح اليوم'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                onOpenBookingWizard
                                  ? onOpenBookingWizard()
                                  : onOpenCustomerAuth('login', { goToBooking: true })
                              }
                              className="w-full sm:w-auto min-h-[36px] px-3.5 rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#11141C] hover:border-[#FF5A1F] hover:text-[#FF5A1F] text-zinc-900 dark:text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              احجز معه
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </SpotlightTile>
                </motion.div>
              )}

              {/* BENTO TILE 3 (12 cols): Pure Customer Experience Guarantees */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.5, delay: 0.1, ease: EASE_FLARE }}
                className="lg:col-span-12"
              >
                <SpotlightTile className="p-6 sm:p-7">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-zinc-200/80 dark:divide-white/[0.08]">
                    {[
                      {
                        icon: Zap,
                        title: 'حساب واحد لكل زياراتك',
                        desc: 'بياناتك متسجلة بأمان وتقدر تحجز مواعيدك الجديدة بضغطة واحدة من غير ما تكتبها كل مرة.',
                      },
                      {
                        icon: Scissors,
                        title: 'مزامنة مباشرة مع الفرع',
                        desc: 'كل طلب حجز بيوصل فوراً لشاشة الكاشير والإدارة لقبوله أو الرد عليه بملاحظة واضحة.',
                      },
                      {
                        icon: CheckCircle2,
                        title: 'عروض وفواتير وإشعارات حية',
                        desc: 'شوف أحدث العروض والإبلاغات وتابع فواتيرك وحالة حجوزاتك كلها من صفحتك الرئيسية.',
                      },
                    ].map((pillar, i) => {
                      const Icon = pillar.icon;
                      return (
                        <div
                          key={pillar.title}
                          className={`space-y-2 ${i > 0 ? 'pt-5 sm:pt-0 sm:pr-6' : ''}`}
                        >
                          <div className="inline-flex items-center gap-2 text-zinc-950 dark:text-white font-display text-sm font-bold">
                            <Icon className="w-4 h-4 text-[#EA4E15] dark:text-[#FF5A1F] shrink-0" />
                            <span>{pillar.title}</span>
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                            {pillar.desc}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </SpotlightTile>
              </motion.div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-zinc-200/80 dark:border-white/[0.07] bg-white dark:bg-[#07090D]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-7 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5">
            <span dir="ltr" className="font-numeric font-extrabold text-zinc-950 dark:text-white">
              Flare One
            </span>
            <span aria-hidden="true" className="text-zinc-400 dark:text-zinc-500 font-bold">•</span>
            <span>منصة صالونات الحلاقة ونقاط البيع</span>
            <span aria-hidden="true" className="text-zinc-400 dark:text-zinc-500 font-bold">•</span>
            <span>{salonProfile.salonName}</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <PWAInstallButton compact />
            <span>برمجة وتصميم: م / عبد الرحمن فتحي العادلي <span className="text-zinc-400 dark:text-zinc-500 font-bold">•</span> 01026695879</span>
            <span aria-hidden="true" className="text-zinc-400 dark:text-zinc-500 font-bold">•</span>
            <span
              dir="ltr"
              onClick={handleSecretCopyrightTap}
              className="font-numeric select-none"
            >
              Flare One © 2026
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
