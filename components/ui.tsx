/* تم فصل هذا الملف من App.tsx (نظام ProCashier) */
import React, { useState, useRef, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../context/AppContext';
import { LayoutDashboard, FileText, Users, Calendar, Package, Settings, LogOut, Plus, Trash2, Printer, Globe, DollarSign, TrendingUp, AlertCircle, Clock, Sun, Moon, Flask, Sparkles, Search, HelpCircle, Keyboard, Award, PauseCircle, X, CreditCard, Scissors, Eye, EyeOff, Keypad, User, ArrowLeft, ChevronRight, Wallet, Banknote, PieChart, Activity, Fingerprint, WifiOff, Wifi, Check, Info, ArrowUp, ArrowDown, Filter, Tag, MapPin, BarChart2, RefreshCw } from './Icons';
import { Invoice, Item, Reservation, Expense, Note, User as UserType, ClosingReport, Category, Location, Supplier } from '../types';

export const useSound = () => {
  let enableSound = true;
  try {
    const app = useApp();
    if (app?.state?.settings?.enableSound !== undefined) {
      enableSound = app.state.settings.enableSound;
    }
  } catch {}

  const playWithCtx = (fn: (ctx: AudioContext) => void) => {
    if (!enableSound) return;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      fn(ctx);
    } catch (e) {
      console.error(e);
    }
  };

  const playBeep = () => {
    playWithCtx(ctx => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = 800;
      gain.gain.value = 0.08;
      osc.start();
      setTimeout(() => osc.stop(), 80);
    });
  };

  const playSuccess = () => {
    playWithCtx(ctx => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 0.28);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    });
  };

  const playCashChime = () => {
    playWithCtx(ctx => {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        const startTime = ctx.currentTime + (idx * 0.06);
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.09, startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.25);
        osc.start(startTime);
        osc.stop(startTime + 0.26);
      });
    });
  };

  const playScan = () => {
    playWithCtx(ctx => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(1400, ctx.currentTime);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
      osc.start();
      osc.stop(ctx.currentTime + 0.06);
    });
  };

  const playWarning = () => {
    playWithCtx(ctx => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.setValueAtTime(370, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 0.26);
      osc.start();
      osc.stop(ctx.currentTime + 0.28);
    });
  };

  return { playBeep, playSuccess, playCashChime, playScan, playWarning };
};

// --- Live Tick: يعيد احتساب القيم المشتقة (الإحصائيات/المصروفات/الفئات) كل 5 ثوانٍ بدل كل ثانية لتقليل إعادة الرسم ---
export const useLiveTick = (ms: number = 5000) => {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick(prev => prev + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
};

// --- Reusable UI Components ---

// --- Card: بطاقة نظام موحدة مع حواف هادئة وتباين دقيق ---
export const Card = ({ children, className = "" }: any) => (
  <div className={`bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 rounded-2xl p-5 sm:p-6 shadow-xs transition-colors duration-200 ${className}`}>
    {children}
  </div>
);

// --- Badge: وسم حالة ملون منضبط بمقياس التصميم ---
export const Badge = ({ children, variant = "default", className = "" }: { children: React.ReactNode, variant?: "default" | "success" | "danger" | "warning" | "info" | "primary" | "neutral", className?: string }) => {
  const badgeStyles = {
    default: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700",
    success: "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30",
    danger: "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30",
    warning: "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30",
    info: "bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30",
    primary: "bg-primary-50 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300 border-primary-200 dark:border-primary-500/30",
    neutral: "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600"
  };
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border transition-colors duration-150 ${badgeStyles[variant] || badgeStyles.default} ${className}`}>
      {children}
    </span>
  );
};

// --- Button: أزرار مؤسسية منضبطة بحالات Hover/Active/Disabled/Focus وفق معايير Material Design 3 ---
export const Button = ({ children, variant = "primary", className = "", ...props }: any) => {
  const variants = {
    // 1. Primary / Blue: يتغير تلقائياً مع الثيم
    primary: "bg-primary-600 hover:bg-primary-700 active:bg-primary-800 text-white shadow-xs hover:shadow-sm border border-primary-700/20 font-bold focus-visible:ring-primary-500",
    info: "bg-primary-600 hover:bg-primary-700 active:bg-primary-800 text-white shadow-xs hover:shadow-sm border border-primary-700/20 font-bold focus-visible:ring-primary-500",
    purple: "bg-primary-600 hover:bg-primary-700 active:bg-primary-800 text-white shadow-xs hover:shadow-sm border border-primary-700/20 font-bold focus-visible:ring-primary-500",

    // 2. الأخضر (تأكيد، حفظ، صرف، سداد، تصفية، إيداع)
    success: "bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white shadow-xs hover:shadow-sm border border-emerald-700/20 font-bold focus-visible:ring-emerald-500",

    // 3. الأحمر / التحذيري (حذف، استرجاع، سحب سلفة، إلغاء، خطر)
    danger: "bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white shadow-xs hover:shadow-sm border border-rose-700/20 font-bold focus-visible:ring-rose-500",
    warning: "bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white shadow-xs hover:shadow-sm border border-rose-700/20 font-bold focus-visible:ring-rose-500",

    // 4. أزرار ثانوية ومحايدة
    secondary: "bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 active:bg-slate-100 dark:active:bg-slate-700 text-slate-800 dark:text-white border border-slate-300 dark:border-slate-600 shadow-xs hover:shadow-sm font-bold focus-visible:ring-slate-400",
    gray: "bg-slate-600 hover:bg-slate-700 active:bg-slate-800 text-white shadow-xs hover:shadow-sm border border-slate-700/20 font-bold focus-visible:ring-slate-500",
    ghost: "bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800 active:bg-slate-200 dark:active:bg-slate-700 text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 font-bold border border-transparent focus-visible:ring-primary-500",
    text: "bg-transparent hover:bg-primary-500/10 active:bg-primary-500/20 text-primary-600 dark:text-primary-400 font-bold hover:underline border-0 focus-visible:ring-primary-500"
  };
  const v = variants[variant as keyof typeof variants] || variants.primary;
  return (
    <button 
      className={`px-3.5 py-2 rounded-xl text-sm font-bold whitespace-nowrap shrink-0 transition-all duration-150 ease-out inline-flex items-center justify-center gap-2 cursor-pointer select-none active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none disabled:shadow-none disabled:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 ${v} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};

// --- ModalShell: نافذة موحّدة وفق معايير Material Design 3 Dialogs (لا تُغلق بالنقر خارجها — فقط بزر X أو إغلاق أو Esc) ---
export const ModalShell = ({ title, onClose, onBack, children, className = "", maxWidth = "max-w-lg" }: any) => {
  useEffect(() => {
    if (!onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const content = (
    <div 
      className="fixed inset-0 z-[9999] w-screen h-screen flex items-center justify-center bg-slate-950/85 p-4 overflow-y-auto" 
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[28px] m3-elevation-3 w-full ${maxWidth} max-h-[92vh] flex flex-col overflow-hidden animate-scale-in transition-all duration-200 ease-out shadow-2xl relative my-auto ${className}`}
        onClick={(e: any) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 shrink-0 bg-slate-50/50 dark:bg-slate-900/50">
          <button
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 active:scale-95 flex items-center justify-center transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <X size={18} />
          </button>
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 px-3 truncate text-center flex-1">{title}</h3>
          {onBack ? (
            <button
              onClick={onBack}
              aria-label="رجوع"
              className="w-8 h-8 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-950/30 active:scale-95 flex items-center justify-center transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              <ArrowLeft size={18} />
            </button>
          ) : <div className="w-8" />}
        </div>
        <div className="p-5 sm:p-6 overflow-y-auto custom-scrollbar">{children}</div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }
  return content;
};

// --- Input: حقل إدخال موحد بحالات Focus / Error / Success / Disabled واضحة ودقيقة ---
export const Input = ({ 
  label, 
  error, 
  success, 
  validationRegex, 
  onEnter, 
  endAdornment, 
  containerClassName = "mb-4", 
  className = "",
  disabled,
  ...props 
}: any) => {
  const [localError, setLocalError] = useState('');
  
  useEffect(() => {
     if (validationRegex && props.value) {
         if (!validationRegex.test(props.value)) {
             const msg = error || 'صيغة غير صحيحة';
             setLocalError(prev => prev !== msg ? msg : prev);
         } else {
             setLocalError(prev => prev !== '' ? '' : prev);
         }
     } else {
         setLocalError(prev => prev !== '' ? '' : prev);
     }
  }, [props.value, validationRegex, error]);

  const handleKeyDown = (e: any) => {
      if (e.key === 'Enter' && onEnter) {
          e.preventDefault();
          onEnter();
      }
      if (props.onKeyDown) props.onKeyDown(e);
  };

  const isError = Boolean(localError || (error && !validationRegex));
  const isSuccess = Boolean(success && !isError);

  const stateBorderClasses = isError
    ? 'border-rose-500 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 text-rose-900 dark:text-rose-100'
    : isSuccess
    ? 'border-emerald-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 text-slate-900 dark:text-slate-100'
    : 'border-slate-300 dark:border-slate-700 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 text-slate-900 dark:text-slate-100';

  return (
      <div className={`${containerClassName} group`}>
        {label && (
          <label className={`block text-sm font-bold mb-1.5 transition-colors duration-200 ${
            isError 
              ? 'text-rose-600 dark:text-rose-400' 
              : 'text-slate-800 dark:text-slate-200 group-focus-within:text-primary-600 dark:group-focus-within:text-primary-400'
          }`}>
            {label}
          </label>
        )}
        <div className="relative">
          <input 
              autoComplete={props.autoComplete || "off"}
              data-lpignore="true"
              disabled={disabled}
              {...props} 
              onKeyDown={handleKeyDown}
              className={`w-full px-3.5 py-2.5 ${endAdornment ? 'pe-10' : ''} rounded-xl text-sm border ${stateBorderClasses} bg-white dark:bg-slate-800 outline-none transition-all duration-200 ease-out placeholder:text-slate-400 dark:placeholder:text-slate-500 disabled:opacity-60 disabled:bg-slate-100 dark:disabled:bg-slate-800/50 disabled:cursor-not-allowed ${className}`} 
          />
          {endAdornment && (
            <div className="absolute top-1/2 -translate-y-1/2 end-2 flex items-center justify-center pointer-events-auto">
              {endAdornment}
            </div>
          )}
        </div>
        {localError && (
          <p className="text-rose-500 dark:text-rose-400 text-xs mt-1.5 font-bold flex items-center gap-1 animate-slide-down">
            {localError}
          </p>
        )}
      </div>
  );
};

// --- ToastContainer: حاوية التنبيهات مع تأثير صعود انسيابي وظلال مرتفعة مريحة ---
export const ToastContainer = () => {
  const { toasts, removeToast } = useApp();
  return (
    <div className="fixed bottom-5 end-5 z-[100] flex flex-col gap-3 pointer-events-none max-w-sm w-full select-none" aria-live="polite">
      {toasts.map(toast => (
        <div 
          key={toast.id} 
          className={`pointer-events-auto p-4 rounded-2xl shadow-xl border backdrop-blur-md animate-slide-up flex items-center justify-between gap-3 transition-all duration-200 hover:shadow-2xl
            ${toast.type === 'success' ? 'bg-white/95 dark:bg-slate-900/95 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 shadow-emerald-500/10' : 
              toast.type === 'error' ? 'bg-white/95 dark:bg-slate-900/95 border-rose-500/30 text-rose-700 dark:text-rose-300 shadow-rose-500/10' : 
              'bg-white/95 dark:bg-slate-900/95 border-primary-500/30 text-primary-700 dark:text-primary-300 shadow-primary-500/10'}`}
        >
          <div className="flex items-center gap-3 min-w-0">
            {toast.type === 'success' ? (
              <div className="p-1.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0"><Check size={18} strokeWidth={2.5} /></div>
            ) : toast.type === 'error' ? (
              <div className="p-1.5 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 shrink-0"><AlertCircle size={18} strokeWidth={2.5} /></div>
            ) : (
              <div className="p-1.5 rounded-xl bg-primary-500/15 text-primary-600 dark:text-primary-400 shrink-0"><Info size={18} strokeWidth={2.5} /></div>
            )}
            <span className="font-bold text-xs text-slate-800 dark:text-slate-100 leading-snug truncate">{toast.message}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {toast.action && (
              <button 
                onClick={() => {
                  toast.action?.onClick();
                  removeToast(toast.id);
                }}
                className="text-xs bg-primary-500/15 hover:bg-primary-500/25 active:bg-primary-500/30 text-primary-700 dark:text-primary-300 px-2.5 py-1 rounded-lg transition-colors font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary-500"
              >
                {toast.action.label}
              </button>
            )}
            <button 
              onClick={() => removeToast(toast.id)} 
              aria-label="إغلاق الإشعار"
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-400"
            >
              <X size={15}/>
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};

// --- Chart Component ---
const calcNiceScale = (rawMax: number, unit: string) => {
    const fallback = unit === 'ج.م' ? 1000 : 8;
    const target = rawMax > 0 ? rawMax : fallback;
    const roughStep = target / 4;
    const pow10 = Math.pow(10, Math.floor(Math.log10(roughStep || 1)));
    const norm = roughStep / pow10;
    const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
    const step = Math.max(1, niceNorm * pow10);
    const niceMax = step * 4;
    const ticks = [niceMax, step * 3, step * 2, step, 0];
    return { niceMax, ticks };
};

export const SimpleBarChart = ({ 
    data, 
    color = "#10b981", 
    unit = "ج.م" 
}: { 
    data: { label: string, value: number, isToday?: boolean }[], 
    color?: string, 
    unit?: string 
}) => {
    const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
    const rawMax = Math.max(...data.map(d => d.value), 0);
    const totalSum = data.reduce((s, d) => s + (d.value || 0), 0);
    const nonZeroCount = data.filter(d => d.value > 0).length;
    const avgValue = nonZeroCount > 0 ? totalSum / data.length : 0;
    const { niceMax, ticks } = calcNiceScale(rawMax, unit);
    const avgPct = avgValue > 0 ? Math.min(100, (avgValue / niceMax) * 100) : 0;

    const isManyItems = data.length >= 15;
    const itemMinWidth = isManyItems ? 54 : 44;
    const minWidth = Math.max(480, data.length * itemMinWidth);

    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const activeItemRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (activeItemRef.current && scrollContainerRef.current) {
            const timer = setTimeout(() => {
                activeItemRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'nearest',
                    inline: 'center'
                });
            }, 300);
            return () => clearTimeout(timer);
        }
    }, [data.length]);

    const formatTick = (n: number) => {
        if (n >= 1000) return Math.round(n).toLocaleString('en-US');
        return Number.isInteger(n) ? String(n) : n.toFixed(1);
    };

    return (
        <div className="w-full select-none" dir="rtl">
            <div className="relative flex items-stretch gap-3 pb-2">
                {/* Scrollable Chart Plot Area */}
                <div
                    ref={scrollContainerRef}
                    className="flex-1 overflow-x-auto overflow-y-hidden custom-scrollbar"
                    tabIndex={0}
                >
                    <div style={{ minWidth: `${minWidth}px` }} className="relative pt-11">
                        {/* Plot Area (Gridlines + Bars) */}
                        <div className="relative h-56 sm:h-64 flex items-end justify-between gap-2 sm:gap-3 px-2 border-b border-slate-200 dark:border-slate-700/80">
                            {/* Horizontal Gridlines */}
                            <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col justify-between">
                                {ticks.map((tick, idx) => (
                                    <div
                                        key={idx}
                                        className={`w-full ${
                                            idx === ticks.length - 1
                                                ? 'border-b border-transparent'
                                                : 'border-b border-slate-200/80 dark:border-slate-700/55'
                                        }`}
                                    />
                                ))}
                            </div>

                            {/* Average Dashed Reference Line */}
                            {avgValue > 0 && avgPct > 4 && avgPct < 96 && (
                                <div
                                    aria-hidden="true"
                                    style={{ bottom: `${avgPct}%` }}
                                    className="pointer-events-none absolute inset-x-0 border-t border-dashed border-slate-400/60 dark:border-slate-500/60 z-20 flex items-center"
                                >
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/95 dark:bg-slate-900/95 text-slate-500 dark:text-slate-300 -translate-y-1/2 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
                                        المتوسط: {formatTick(avgValue)}
                                    </span>
                                </div>
                            )}

                            {/* Bars */}
                            {data.map((d, i) => {
                                const pct = d.value > 0 ? Math.max(2.5, Math.min(100, (d.value / niceMax) * 100)) : 0;
                                const isPeak = rawMax > 0 && d.value === rawMax;
                                const isHovered = hoveredIdx === i;
                                const isDimmed = hoveredIdx !== null && hoveredIdx !== i;
                                const sharePct = totalSum > 0 ? Math.round((d.value / totalSum) * 100) : 0;

                                return (
                                    <div
                                        key={i}
                                        ref={d.isToday ? activeItemRef : undefined}
                                        onMouseEnter={() => setHoveredIdx(i)}
                                        onMouseLeave={() => setHoveredIdx(null)}
                                        className={`relative flex-1 h-full flex flex-col items-center justify-end group cursor-pointer transition-opacity duration-200 ${
                                            isDimmed ? 'opacity-45' : 'opacity-100'
                                        }`}
                                    >
                                        {/* Bar Column */}
                                        <div className="w-full h-full flex items-end justify-center relative z-10">
                                            {d.value > 0 ? (
                                                <div
                                                    style={{
                                                        height: `${pct}%`,
                                                        background: `linear-gradient(180deg, ${color} 0%, ${color}cc 100%)`,
                                                        boxShadow: isHovered || isPeak ? `0 4px 14px -3px ${color}55` : undefined,
                                                    }}
                                                    className={`w-full max-w-[34px] sm:max-w-[38px] rounded-t-[7px] transition-all duration-300 relative ${
                                                        d.isToday ? 'ring-1 ring-white/40 dark:ring-white/25' : ''
                                                    }`}
                                                >
                                                    {/* Floating Interactive Tooltip anchored above bar top */}
                                                    {isHovered && (
                                                        <div className="absolute -top-9 left-1/2 -translate-x-1/2 bg-slate-900 dark:bg-slate-950 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg whitespace-nowrap z-30 shadow-lg border border-slate-700/80 flex items-center gap-1.5 pointer-events-none">
                                                            <span className="font-mono" style={{ color }}>{d.value.toLocaleString('en-US')}</span>
                                                            <span className="text-slate-300 text-[10px]">{unit}</span>
                                                            {totalSum > 0 && (
                                                                <span className="text-[10px] text-slate-400 font-mono border-s border-slate-700 ps-1.5">
                                                                    {sharePct}%
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}
                                                    {/* Subtle top highlight */}
                                                    <div className="absolute top-0 inset-x-0 h-[2px] rounded-t-[7px] bg-white/35" />
                                                    {/* Peak / Today Value Pill */}
                                                    {(isPeak || d.isToday) && !isHovered && (
                                                        <span
                                                            className="hidden sm:inline-block absolute -top-6 left-1/2 -translate-x-1/2 text-[10px] font-mono font-bold whitespace-nowrap px-1.5 py-0.5 rounded bg-slate-100/95 dark:bg-slate-800/95 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700/80"
                                                            dir="ltr"
                                                        >
                                                            {formatTick(d.value)}
                                                        </span>
                                                    )}
                                                </div>
                                            ) : (
                                                <div className="relative w-full flex justify-center">
                                                    {isHovered && (
                                                        <div className="absolute -top-9 left-1/2 -translate-x-1/2 bg-slate-900 dark:bg-slate-950 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg whitespace-nowrap z-30 shadow-lg border border-slate-700/80 flex items-center gap-1.5 pointer-events-none">
                                                            <span className="font-mono text-slate-400">0</span>
                                                            <span className="text-slate-400 text-[10px]">{unit}</span>
                                                        </div>
                                                    )}
                                                    <div
                                                        style={{ backgroundColor: `${color}55` }}
                                                        className="w-full max-w-[34px] sm:max-w-[38px] h-[3px] rounded-full mb-[1px]"
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* X-Axis Labels */}
                        <div className="flex items-center justify-between gap-2 sm:gap-3 px-2 pt-2.5">
                            {data.map((d, i) => (
                                <div key={i} className="flex-1 flex justify-center min-w-0">
                                    <span
                                        className={`text-[11px] sm:text-xs whitespace-nowrap text-center transition-colors ${
                                            d.isToday
                                                ? 'font-bold px-2 py-0.5 rounded-md bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                                                : hoveredIdx === i
                                                ? 'font-bold text-slate-900 dark:text-white'
                                                : 'font-medium text-slate-500 dark:text-slate-400'
                                        }`}
                                        title={d.label}
                                    >
                                        {d.label}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Y-Axis Scale Labels (Left side in RTL) */}
                <div className="pt-11 shrink-0">
                    <div className="flex flex-col justify-between h-56 sm:h-64 text-[11px] font-mono text-slate-400 dark:text-slate-400 text-end pb-0.5 pl-1" dir="ltr">
                        {ticks.map((tick, idx) => (
                            <span key={idx} className="leading-none">
                                {formatTick(tick)}
                            </span>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

// --- ConfirmModal: نافذة تأكيد مصممة باحترافية وأناقة كاملة بديلة عن alert/confirm المتصفح القديمة ---
export const ConfirmModal = ({
  isOpen,
  title,
  message,
  confirmText,
  cancelText,
  variant = 'danger',
  onConfirm,
  onCancel,
}: {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;
  const content = (
    <div className="fixed inset-0 z-[9999] w-screen h-screen flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in" dir="rtl" role="dialog" aria-modal="true">
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[24px] shadow-2xl p-6 text-slate-800 dark:text-slate-100 animate-scale-in transition-all duration-200 ease-out" onClick={e => e.stopPropagation()}>
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 ${
          variant === 'danger' ? 'bg-rose-500/15 text-rose-500 border border-rose-500/30' :
          variant === 'warning' ? 'bg-rose-500/15 text-rose-500 border border-rose-500/30' :
          'bg-primary-500/15 text-primary-500 border border-primary-500/30'
        }`}>
          <AlertCircle size={26} />
        </div>
        <h3 className="text-base font-black mb-1.5">{title}</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 leading-relaxed whitespace-pre-line">{message}</p>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 active:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold text-xs transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
          >
            {cancelText || 'إلغاء'}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`py-2.5 px-4 rounded-xl text-white font-extrabold text-xs shadow-md transition-all cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${
              variant === 'danger' ? 'bg-rose-600 hover:bg-rose-500 active:bg-rose-700 shadow-rose-600/30 focus-visible:ring-rose-500' :
              variant === 'warning' ? 'bg-rose-600 hover:bg-rose-500 active:bg-rose-700 shadow-amber-600/30 focus-visible:ring-rose-500' :
              'bg-primary-600 hover:bg-primary-500 active:bg-primary-700 shadow-primary-600/30 focus-visible:ring-primary-500'
            }`}
          >
            {confirmText || 'تأكيد'}
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }
  return content;
};

// --- EmptyState Component ---
export const EmptyState = ({ 
  icon: Icon, 
  title, 
  description, 
  action,
  actionLabel,
  onAction
}: { 
  icon?: any; 
  title: string; 
  description?: string; 
  action?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}) => (
  <div className="flex flex-col items-center justify-center py-16 px-4 text-center animate-fade-in select-none">
    {Icon && (
      <div className="w-16 h-16 rounded-[20px] bg-gradient-to-tr from-slate-100 to-slate-200/60 dark:from-slate-800 dark:to-slate-700/50 border border-slate-200 dark:border-slate-700/80 flex items-center justify-center text-slate-400 dark:text-slate-400 mb-3.5 shadow-xs transition-transform duration-300 hover:scale-105">
        <Icon size={30} strokeWidth={1.75} />
      </div>
    )}
    <h4 className="text-slate-800 dark:text-slate-100 font-extrabold text-base mb-1">{title}</h4>
    {description && <p className="text-slate-500 dark:text-slate-400 text-xs max-w-sm leading-relaxed">{description}</p>}
    {action ? (
      <div className="mt-4">{action}</div>
    ) : actionLabel && onAction ? (
      <div className="mt-4">
        <Button variant="primary" onClick={onAction} className="text-xs font-bold py-2 px-4 shadow-sm cursor-pointer">
          {actionLabel}
        </Button>
      </div>
    ) : null}
  </div>
);

// Re-export Material Design 3 Components
export * from './M3Components';
