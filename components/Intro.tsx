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
      {/* خلفية بسيطة وجميلة وهادئة بتدرج ليلي فاخر */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 70% 55% at 50% 38%, rgba(124, 58, 237, 0.16) 0%, rgba(14, 165, 233, 0.08) 45%, rgba(4, 6, 15, 0) 75%), linear-gradient(180deg, #060916 0%, #04060f 55%, #060918 100%)',
          }}
        />
        <div
          className="absolute -top-32 left-[18%] w-[460px] h-[460px] rounded-full blur-[130px] opacity-25"
          style={{ background: 'radial-gradient(circle, #8b5cf6 0%, transparent 70%)' }}
        />
        <div
          className="absolute -bottom-32 right-[18%] w-[440px] h-[440px] rounded-full blur-[130px] opacity-22"
          style={{ background: 'radial-gradient(circle, #06b6d4 0%, transparent 70%)' }}
        />
      </div>

      {/* شارة رقم الإصدار بأعلى اليسار */}
      <div className="fixed top-5 left-6 z-30 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.1] text-[11px] font-mono font-bold text-slate-300">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
        <span>v1.0.2</span>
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

      {/* تذييل برمجة وتصميم في الأسفل */}
      <div
        dir="rtl"
        className="fixed bottom-6 inset-x-0 z-20 flex flex-col items-center gap-1 text-center px-4"
      >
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
