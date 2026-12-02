import React, { useEffect, useState, useCallback } from 'react';
import { ArrowLeft, Check } from './Icons';
import { FLARE_ONE_LOGO_URI } from '../lib/logoData';

export const Intro: React.FC<{ onComplete: () => void }> = ({ onComplete }) => {
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('جاري تجهيز النظام...');
  const [isDone, setIsDone] = useState(false);
  const [isExiting, setIsExiting] = useState(false);

  const handleComplete = useCallback(() => {
    setIsExiting(true);
    setTimeout(onComplete, 260);
  }, [onComplete]);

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

  // تسلسل سريع وواقعي لمراحل التشغيل (حوالي 2.4 ثانية)
  useEffect(() => {
    const steps = [
      { text: 'جاري تجهيز النظام...', value: 25, delay: 420 },
      { text: 'جاري ربط الفروع وقاعدة البيانات...', value: 58, delay: 480 },
      { text: 'جاري تحميل الكاشير والحجوزات...', value: 88, delay: 460 },
      { text: 'جاهز للعمل', value: 100, delay: 380 }
    ];

    let idx = 0;
    let timerId: ReturnType<typeof setTimeout>;

    const run = () => {
      if (idx >= steps.length) {
        setIsDone(true);
        timerId = setTimeout(handleComplete, 420);
        return;
      }
      const s = steps[idx];
      setStatusText(s.text);
      setProgress(s.value);
      idx++;
      timerId = setTimeout(run, s.delay);
    };

    const startTimer = setTimeout(run, 220);

    return () => {
      clearTimeout(startTimer);
      clearTimeout(timerId);
    };
  }, [handleComplete]);

  return (
    <div
      className={`fixed inset-0 w-screen h-screen bg-[#080A0F] text-slate-100 flex flex-col items-center justify-center z-[9999] overflow-hidden select-none font-cairo transition-opacity duration-300 ${
        isExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      dir="rtl"
    >
      {/* إضاءة خلفية هادئة ومحدودة بدون تشتيت */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(600px circle at 50% 42%, rgba(16, 185, 129, 0.08), transparent 70%)'
        }}
      />

      {/* زر التخطي السريع */}
      <button
        type="button"
        onClick={handleComplete}
        className="fixed top-6 left-6 z-30 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-xs font-bold transition-colors cursor-pointer"
        title="اضغط Space أو Enter للتخطي"
      >
        <span>تخطي</span>
        <ArrowLeft size={13} />
      </button>

      {/* المحتوى الرئيسي للانترو */}
      <div className="relative z-10 w-full max-w-[380px] px-6 flex flex-col items-center text-center">
        {/* حاوية الشعار */}
        <div className="w-20 h-20 rounded-2xl bg-[#0F131C] border border-slate-800/90 shadow-xl flex items-center justify-center mb-6">
          <img
            src={FLARE_ONE_LOGO_URI}
            alt="فلير وان - Flare One"
            className="w-13 h-13 object-contain"
          />
        </div>

        {/* اسم النظام */}
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white mb-1.5">
          فلير وان <span className="text-slate-500 font-semibold text-base sm:text-lg ms-1">Flare One</span>
        </h1>
        <p className="text-xs text-slate-400 font-medium mb-8">
          نظام الكاشير وإدارة الصالونات
        </p>

        {/* شريط التقدم الرفيع */}
        <div className="w-full h-1 rounded-full bg-slate-800/90 overflow-hidden mb-3.5">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* حالة التشغيل */}
        <div className="w-full flex items-center justify-between text-xs px-0.5 min-h-[20px]">
          <div className="flex items-center gap-2 text-slate-300 font-medium truncate">
            {isDone ? (
              <Check size={14} className="text-emerald-400 shrink-0" />
            ) : (
              <span className="w-3 h-3 rounded-full border-2 border-slate-700 border-t-emerald-500 animate-spin shrink-0" />
            )}
            <span className="truncate">{statusText}</span>
          </div>
          <span className="font-mono text-[11px] font-bold text-slate-400 shrink-0 ps-2">
            {progress}%
          </span>
        </div>
      </div>

      {/* تذييل هادئ ومتزن بمعلومات المطور */}
      <div className="fixed bottom-6 inset-x-0 z-20 flex flex-col items-center gap-1.5 text-center px-4">
        <div className="inline-flex flex-wrap items-center justify-center gap-2 text-xs text-slate-400">
          <span>برمجة وتصميم:</span>
          <span className="text-slate-200 font-bold">م / عبد الرحمن فتحي العادلي</span>
          <span className="text-slate-600">•</span>
          <a
            href="tel:01026695879"
            dir="ltr"
            className="font-mono text-slate-300 hover:text-white transition-colors"
          >
            01026695879
          </a>
        </div>
        <div className="text-[11px] text-slate-600">
          © 2026 Flare One — جميع الحقوق محفوظة
        </div>
      </div>
    </div>
  );
};
