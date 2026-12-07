import React, { useEffect, useState, useCallback, useRef } from 'react';
import { ArrowLeft } from './Icons';
import { FLARE_ONE_LOGO_URI } from '../lib/logoData';

const BOOT_STEPS = [
  { label: 'فحص النظام ...', duration: 1600 },
  { label: 'ربط قاعدة البيانات ...', duration: 1500 },
  { label: 'تجهيز واجهة الكاشير ...', duration: 1400 },
  { label: 'جاهز للعمل ...', duration: 900 },
];

export const Intro: React.FC<{ onComplete: () => void }> = ({ onComplete }) => {
  const [progress, setProgress] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [entered, setEntered] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const completedRef = useRef(false);

  const handleComplete = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    setIsExiting(true);
    setTimeout(onComplete, 360);
  }, [onComplete]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        handleComplete();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleComplete]);

  useEffect(() => {
    let rafId = 0;
    let exitTimer: ReturnType<typeof setTimeout> | null = null;
    const totalDuration = BOOT_STEPS.reduce((sum, s) => sum + s.duration, 0);
    const startTime = performance.now() + 200;

    const tick = (now: number) => {
      if (completedRef.current) return;
      const elapsed = Math.max(0, now - startTime);
      const rawRatio = Math.min(1, elapsed / totalDuration);
      const eased = 1 - Math.pow(1 - rawRatio, 2.0);
      const pct = Math.min(100, Math.round(eased * 100));
      setProgress(pct);

      let acc = 0;
      let activeIdx = 0;
      for (let i = 0; i < BOOT_STEPS.length; i++) {
        acc += BOOT_STEPS[i].duration;
        if (elapsed <= acc || i === BOOT_STEPS.length - 1) {
          activeIdx = i;
          break;
        }
      }
      setStepIndex(activeIdx);

      if (rawRatio < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setProgress(100);
        setStepIndex(BOOT_STEPS.length - 1);
        exitTimer = setTimeout(handleComplete, 420);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (exitTimer) clearTimeout(exitTimer);
    };
  }, [handleComplete]);

  return (
    <div
      className={`fixed inset-0 w-screen h-screen bg-[#03040a] text-white flex flex-col items-center justify-center z-[9999] overflow-hidden select-none font-cairo transition-all duration-350 ${
        isExiting ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      dir="ltr"
    >
      {/* خلفية الشبكة السداسية المضيئة والزوايا النيون المطابقة للتصميم */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full"
        preserveAspectRatio="xMidYMid slice"
        viewBox="0 0 1440 810"
      >
        <defs>
          {/* نمط خلية النحل السداسية المتشابكة بدقة */}
          <pattern id="flareHexLeft" width="120" height="104" patternUnits="userSpaceOnUse">
            <path
              d="M30,0 L90,0 L120,52 L90,104 L30,104 L0,52 Z M90,0 L120,52 M90,104 L120,52"
              fill="none"
              stroke="#c026d3"
              strokeWidth="1.35"
              strokeOpacity="0.62"
            />
          </pattern>
          <pattern id="flareHexRight" width="120" height="104" patternUnits="userSpaceOnUse">
            <path
              d="M30,0 L90,0 L120,52 L90,104 L30,104 L0,52 Z M90,0 L120,52 M90,104 L120,52"
              fill="none"
              stroke="#38bdf8"
              strokeWidth="1.35"
              strokeOpacity="0.68"
            />
          </pattern>

          <radialGradient id="ambientLeftGlow" cx="12%" cy="46%" r="34%">
            <stop offset="0%" stopColor="#9333ea" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#7c3aed" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#7c3aed" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="ambientRightGlow" cx="90%" cy="32%" r="34%">
            <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#2563eb" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="hexFadeLeft" cx="10%" cy="46%" r="34%">
            <stop offset="0%" stopColor="white" stopOpacity="1" />
            <stop offset="60%" stopColor="white" stopOpacity="0.35" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </radialGradient>
          <mask id="maskHexLeft">
            <rect width="1440" height="810" fill="url(#hexFadeLeft)" />
          </mask>

          <radialGradient id="hexFadeRight" cx="92%" cy="32%" r="34%">
            <stop offset="0%" stopColor="white" stopOpacity="1" />
            <stop offset="60%" stopColor="white" stopOpacity="0.38" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </radialGradient>
          <mask id="maskHexRight">
            <rect width="1440" height="810" fill="url(#hexFadeRight)" />
          </mask>

          <linearGradient id="topLeftBeam" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.9" />
            <stop offset="50%" stopColor="#a855f7" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#7c3aed" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="bottomRightBeam" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.95" />
            <stop offset="60%" stopColor="#2563eb" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0" />
          </linearGradient>

          <filter id="neonGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* توهج ناعم متلاشي على الجانبين بدون أي حواف دائرية */}
        <rect width="1440" height="810" fill="url(#ambientLeftGlow)" />
        <rect width="1440" height="810" fill="url(#ambientRightGlow)" />

        {/* الشبكة السداسية اليسرى (بنفسجي) */}
        <rect width="1440" height="810" fill="url(#flareHexLeft)" mask="url(#maskHexLeft)" />
        {/* الشبكة السداسية اليمنى (أزرق/سيان) */}
        <rect width="1440" height="810" fill="url(#flareHexRight)" mask="url(#maskHexRight)" />

        {/* الزاوية القطرية العلوية اليسرى */}
        <polygon points="0,0 280,0 0,245" fill="#1e1b4b" opacity="0.45" />
        <line x1="0" y1="245" x2="280" y2="0" stroke="url(#topLeftBeam)" strokeWidth="2.5" filter="url(#neonGlow)" />
        <line x1="0" y1="150" x2="175" y2="0" stroke="#93c5fd" strokeWidth="1.5" strokeOpacity="0.7" filter="url(#neonGlow)" />

        {/* الزاوية القطرية السفلية اليمنى */}
        <polygon points="1440,360 1440,705 1170,705" fill="#0c1e3d" opacity="0.55" />
        <line x1="1235" y1="705" x2="1440" y2="510" stroke="url(#bottomRightBeam)" strokeWidth="2.5" filter="url(#neonGlow)" />
      </svg>

      {/* الأرضية العاكسة السفلية مع خط الأفق النيون */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[13.5%] z-10 overflow-hidden">
        {/* خط الأفق المضيء */}
        <div
          className="w-full h-[2px]"
          style={{
            background:
              'linear-gradient(90deg, #c026d3 0%, #7c3aed 26%, rgba(56,189,248,0.45) 52%, #2563eb 78%, #38bdf8 100%)',
            boxShadow: '0 0 18px rgba(124,58,237,0.7), 0 0 28px rgba(56,189,248,0.6)',
          }}
        />
        {/* سطح الأرضية الداكن مع انعكاس الشريط */}
        <div
          className="w-full h-full relative"
          style={{
            background:
              'linear-gradient(180deg, rgba(14,18,40,0.88) 0%, rgba(3,4,10,0.98) 100%)',
          }}
        >
          {/* انعكاس ضوئي بنفسجي وأزرق مطابق لموضع الشريط */}
          <div
            className="absolute top-0 left-[22%] w-[26%] h-12 blur-2xl opacity-55"
            style={{ background: 'radial-gradient(ellipse at top, #a855f7 0%, transparent 75%)' }}
          />
          <div
            className="absolute top-0 left-[44%] w-[18%] h-14 blur-2xl opacity-65"
            style={{ background: 'radial-gradient(ellipse at top, #06b6d4 0%, transparent 75%)' }}
          />
          <div
            className="absolute top-0 right-[6%] w-[22%] h-12 blur-2xl opacity-55"
            style={{ background: 'radial-gradient(ellipse at top, #2563eb 0%, transparent 75%)' }}
          />
        </div>
      </div>

      {/* زر تخطي هادئ بأعلى اليمين */}
      <button
        type="button"
        onClick={handleComplete}
        dir="rtl"
        className="fixed top-5 right-6 z-30 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.12] text-slate-300 hover:text-white border border-white/[0.1] text-xs font-bold transition-all cursor-pointer opacity-75 hover:opacity-100"
        title="اضغط Space أو Enter للتخطي"
      >
        <span>تخطي</span>
        <ArrowLeft size={13} />
      </button>

      {/* المحتوى الرئيسي: الشعار + العنوان الفرعي + شريط التقدم */}
      <div
        className={`relative z-20 w-full max-w-[760px] px-6 flex flex-col items-center text-center -mt-6 transition-all duration-700 ease-out ${
          entered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
        }`}
      >
        {/* شعار Flare One الرسمي الكبير (شعلة F + FLARE One) */}
        <div className="relative flex items-center justify-center mb-2">
          <div
            className="pointer-events-none absolute w-64 h-64 rounded-full blur-[70px] opacity-30"
            style={{
              background: 'radial-gradient(circle, rgba(168,85,247,0.75) 0%, rgba(14,165,233,0.5) 55%, transparent 75%)',
            }}
          />
          <img
            src={FLARE_ONE_LOGO_URI}
            alt="FLARE One"
            className="relative z-10 w-[260px] sm:w-[320px] md:w-[360px] max-h-[260px] object-contain drop-shadow-[0_12px_32px_rgba(124,58,237,0.35)]"
          />
        </div>

        {/* السطر الفرعي مع الخطين الجانبيين */}
        <div className="w-full max-w-[560px] flex items-center justify-center gap-4 mb-10">
          <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-white/45 to-white/75" />
          <span className="text-[11px] sm:text-[13px] font-semibold text-white/90 tracking-[0.38em] uppercase whitespace-nowrap">
            POINT OF SALE SYSTEM
          </span>
          <div className="h-[1px] flex-1 bg-gradient-to-l from-transparent via-white/45 to-white/75" />
        </div>

        {/* نص حالة الفحص فوق شريط التحميل */}
        <p
          dir="rtl"
          className="text-sm sm:text-base font-bold text-white/95 mb-3.5 tracking-wide drop-shadow-[0_2px_10px_rgba(56,189,248,0.45)]"
        >
          {BOOT_STEPS[stepIndex]?.label}
        </p>

        {/* شريط التحميل النيون + النسبة المئوية على اليمين */}
        <div className="w-full max-w-[640px] flex items-center gap-4">
          <div
            className="relative flex-1 h-[18px] rounded-full p-[2px] bg-[#040610]/90 border border-white/25 overflow-hidden"
            style={{
              boxShadow: '0 0 24px rgba(124,58,237,0.28), inset 0 1px 4px rgba(0,0,0,0.8)',
            }}
          >
            <div
              className="relative h-full rounded-full transition-[width] duration-75 ease-linear"
              style={{
                width: `${progress}%`,
                background:
                  'linear-gradient(90deg, #c026d3 0%, #8b5cf6 36%, #3b82f6 72%, #22d3ee 94%, #e0f2fe 100%)',
                boxShadow:
                  '0 0 16px rgba(34,211,238,0.85), 0 0 28px rgba(139,92,246,0.55)',
              }}
            >
              {/* توهج أبيض ناصع على طرف التقدم */}
              {progress > 2 && (
                <span
                  className="absolute right-0 top-1/2 -translate-y-1/2 w-5 h-3 rounded-full bg-white/90 blur-[2px]"
                />
              )}
            </div>
          </div>

          <span className="w-14 text-left font-sans text-lg sm:text-xl font-bold text-white tabular-nums tracking-tight drop-shadow-[0_0_12px_rgba(255,255,255,0.35)]">
            {progress}%
          </span>
        </div>
      </div>
    </div>
  );
};
