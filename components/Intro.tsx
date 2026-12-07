import React, { useEffect, useState, useCallback, useRef } from 'react';
import { ArrowLeft, Check, Shield, Sparkles, Zap, Layers } from './Icons';
import { FLARE_ONE_LOGO_URI } from '../lib/logoData';

interface BootStep {
  label: string;
  target: number;
  duration: number;
}

const BOOT_STEPS: BootStep[] = [
  { label: 'تهيئة نواة النظام والتشفير الآمن...', target: 28, duration: 680 },
  { label: 'ربط الفروع وقاعدة البيانات المحلية...', target: 62, duration: 760 },
  { label: 'تحميل شاشة الكاشير والمخزون والحجوزات...', target: 90, duration: 740 },
  { label: 'النظام جاهز للعمل بالكامل', target: 100, duration: 520 },
];

export const Intro: React.FC<{ onComplete: () => void }> = ({ onComplete }) => {
  const [progress, setProgress] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [entered, setEntered] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const completedRef = useRef(false);

  const handleComplete = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    setIsExiting(true);
    setTimeout(onComplete, 380);
  }, [onComplete]);

  // تشغيل حركة الظهور السينمائي فور التحميل
  useEffect(() => {
    const raf = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // استماع للوحة المفاتيح للتخطي الفوري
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

  // حركة تقدم سلسة (60fps) عبر المراحل الأربع
  useEffect(() => {
    let rafId = 0;
    let exitTimer: ReturnType<typeof setTimeout> | null = null;
    const totalDuration = BOOT_STEPS.reduce((sum, s) => sum + s.duration, 0);
    const startTime = performance.now() + 260;

    const tick = (now: number) => {
      if (completedRef.current) return;
      const elapsed = Math.max(0, now - startTime);
      const rawRatio = Math.min(1, elapsed / totalDuration);
      // منحنى حركة سلس (easeOutCubic)
      const eased = 1 - Math.pow(1 - rawRatio, 2.2);
      const pct = Math.min(100, Math.round(eased * 100));
      setProgress(pct);

      // تحديد المرحلة الحالية بناءً على الوقت المنقضي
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
        setIsDone(true);
        exitTimer = setTimeout(handleComplete, 520);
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
      className={`fixed inset-0 w-screen h-screen bg-[#050712] text-slate-100 flex flex-col items-center justify-center z-[9999] overflow-hidden select-none font-cairo transition-all duration-400 ${
        isExiting ? 'opacity-0 scale-[1.03] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      dir="rtl"
    >
      {/* أنيميشن مخصصة خفيفة على الـ GPU */}
      <style>{`
        @keyframes flareIntroSpinSlow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes flareIntroSpinReverse {
          from { transform: rotate(360deg); }
          to { transform: rotate(0deg); }
        }
        @keyframes flareIntroSheen {
          0% { transform: translateX(130%) skewX(-22deg); opacity: 0; }
          30% { opacity: 0.55; }
          100% { transform: translateX(-160%) skewX(-22deg); opacity: 0; }
        }
        @keyframes flareIntroFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-6px); }
        }
      `}</style>

      {/* خلفية سينمائية هادئة بهوية Flare One */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* شبكة نقطية دقيقة */}
        <div
          className="absolute inset-0 opacity-[0.16]"
          style={{
            backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.35) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
            maskImage: 'radial-gradient(circle at 50% 45%, black 30%, transparent 78%)',
            WebkitMaskImage: 'radial-gradient(circle at 50% 45%, black 30%, transparent 78%)',
          }}
        />
        {/* هالة بنفسجية ملكية */}
        <div
          className="absolute top-[12%] right-[18%] w-[420px] h-[420px] rounded-full blur-[120px] opacity-30"
          style={{ background: 'radial-gradient(circle, #7C3AED 0%, transparent 70%)' }}
        />
        {/* هالة سيان/زمردية */}
        <div
          className="absolute bottom-[10%] left-[18%] w-[380px] h-[380px] rounded-full blur-[120px] opacity-25"
          style={{ background: 'radial-gradient(circle, #06B6D4 0%, #10B981 45%, transparent 72%)' }}
        />
      </div>

      {/* الشريط العلوي: شارة الإصدار + زر التخطي */}
      <div className="fixed top-6 inset-x-6 z-30 flex items-center justify-between">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-[11px] font-bold text-slate-300">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="tracking-wider font-mono text-slate-200">FLARE ONE POS</span>
          <span className="text-slate-600">•</span>
          <span className="font-mono text-cyan-300">v1.0.2</span>
        </div>

        <button
          type="button"
          onClick={handleComplete}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/[0.05] hover:bg-white/[0.12] text-slate-200 hover:text-white border border-white/[0.1] text-xs font-bold transition-all cursor-pointer active:scale-95"
          title="اضغط Space أو Enter للتخطي"
        >
          <span>تخطي</span>
          <ArrowLeft size={13} />
        </button>
      </div>

      {/* المحتوى الرئيسي في المنتصف */}
      <div
        className={`relative z-10 w-full max-w-[460px] px-6 flex flex-col items-center text-center transition-all duration-700 ease-out ${
          entered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'
        }`}
      >
        {/* شعار Flare One مع الحلقات المدارية واللمعان */}
        <div
          className="relative flex items-center justify-center mb-7"
          style={{ animation: 'flareIntroFloat 4s ease-in-out infinite' }}
        >
          {/* حلقة خارجية متقطعة تدور ببطء */}
          <div
            className="absolute w-36 h-36 rounded-full border border-dashed border-violet-500/35"
            style={{ animation: 'flareIntroSpinSlow 18s linear infinite' }}
          />
          {/* حلقة داخلية مضيئة عكسية */}
          <div
            className="absolute w-28 h-28 rounded-full border border-cyan-400/30 border-t-violet-400/80 border-r-emerald-400/70"
            style={{ animation: 'flareIntroSpinReverse 8s linear infinite' }}
          />
          {/* هالة خلف الشعار */}
          <div className="absolute w-24 h-24 rounded-3xl bg-gradient-to-tr from-violet-600/35 via-cyan-500/25 to-emerald-500/25 blur-xl" />

          {/* حاوية الشعار الرسمية */}
          <div className="relative w-24 h-24 rounded-3xl bg-gradient-to-b from-[#13182b] to-[#0a0e1c] border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.75)] flex items-center justify-center overflow-hidden">
            {/* وميض ضوئي ناعم يعبر الشعار */}
            <div
              className="pointer-events-none absolute inset-y-0 w-10 bg-gradient-to-r from-transparent via-white/30 to-transparent"
              style={{ animation: 'flareIntroSheen 2.4s ease-in-out 0.35s infinite' }}
            />
            <img
              src={FLARE_ONE_LOGO_URI}
              alt="فلير وان - Flare One"
              className="relative z-10 w-16 h-16 object-contain drop-shadow-[0_6px_18px_rgba(124,58,237,0.45)]"
            />
          </div>
        </div>

        {/* العنوان والهوية */}
        <div className="space-y-1.5 mb-5">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-violet-500/15 border border-violet-400/30 text-[11px] font-bold text-violet-200 mb-1">
            <Sparkles size={12} className="text-cyan-300" />
            <span>منظومة الإدارة الذكية المتكاملة</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
            فلير وان{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-l from-cyan-400 via-violet-400 to-emerald-400 font-extrabold text-2xl sm:text-3xl ms-1">
              Flare One
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 font-semibold">
            نظام نقاط البيع والكاشير وإدارة الصالونات والفروع
          </p>
        </div>

        {/* شارات المميزات السريعة */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-7">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/[0.03] border border-white/[0.08] text-[11px] font-bold text-slate-300">
            <Zap size={12} className="text-amber-400" />
            <span>كاشير فوري</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/[0.03] border border-white/[0.08] text-[11px] font-bold text-slate-300">
            <Layers size={12} className="text-cyan-400" />
            <span>عزل كامل للفروع</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/[0.03] border border-white/[0.08] text-[11px] font-bold text-slate-300">
            <Shield size={12} className="text-emerald-400" />
            <span>حماية وتشفير محلي</span>
          </span>
        </div>

        {/* بطاقة شريط التقدم ومراحل الإقلاع */}
        <div className="w-full rounded-2xl bg-[#0b1020]/90 border border-white/[0.09] p-4 shadow-[0_14px_40px_rgba(0,0,0,0.5)]">
          {/* شريط التقدم المتدرج */}
          <div className="relative w-full h-2 rounded-full bg-slate-800/90 overflow-hidden mb-3">
            <div
              className="h-full rounded-full bg-gradient-to-l from-emerald-400 via-cyan-400 to-violet-500 transition-[width] duration-100 ease-linear relative"
              style={{ width: `${progress}%` }}
            >
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white shadow-[0_0_10px_#38bdf8]" />
            </div>
          </div>

          {/* الحالة الحالية + النسبة */}
          <div className="flex items-center justify-between text-xs gap-2">
            <div className="flex items-center gap-2 text-slate-200 font-bold truncate">
              {isDone ? (
                <span className="w-4 h-4 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-400 flex items-center justify-center shrink-0">
                  <Check size={11} />
                </span>
              ) : (
                <span className="w-3.5 h-3.5 rounded-full border-2 border-slate-700 border-t-cyan-400 animate-spin shrink-0" />
              )}
              <span className="truncate">{BOOT_STEPS[stepIndex]?.label}</span>
            </div>
            <span className="font-mono text-xs font-black text-cyan-300 shrink-0 tabular-nums">
              {progress}%
            </span>
          </div>

          {/* مؤشرات المراحل الأربع */}
          <div className="grid grid-cols-4 gap-1.5 mt-3">
            {BOOT_STEPS.map((_, idx) => {
              const completed = idx < stepIndex || isDone;
              const active = idx === stepIndex && !isDone;
              return (
                <div
                  key={idx}
                  className={`h-1 rounded-full transition-all duration-300 ${
                    completed
                      ? 'bg-emerald-400'
                      : active
                      ? 'bg-cyan-400 animate-pulse'
                      : 'bg-slate-800'
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* تذييل أنيق بمعلومات المطور */}
      <div className="fixed bottom-5 inset-x-0 z-20 flex flex-col items-center gap-1 text-center px-4">
        <div className="inline-flex flex-wrap items-center justify-center gap-2 text-xs text-slate-400">
          <span>برمجة وتصميم:</span>
          <span className="text-slate-100 font-bold">م / عبد الرحمن فتحي العادلي</span>
          <span className="text-slate-600">•</span>
          <a
            href="tel:01026695879"
            dir="ltr"
            className="font-mono font-bold text-cyan-300/90 hover:text-cyan-200 transition-colors"
          >
            01026695879
          </a>
        </div>
        <div className="text-[11px] text-slate-500">
          © 2026 Flare One — جميع الحقوق محفوظة
        </div>
      </div>
    </div>
  );
};
