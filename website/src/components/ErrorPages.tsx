import React from 'react';
import { ShieldAlert, Compass, ArrowRight, Lock, Phone, Sun, Moon } from 'lucide-react';
import type { ThemeMode } from '../types';

interface ErrorPageProps {
  mode: '403' | '404';
  theme: ThemeMode;
  onToggleTheme: () => void;
  onGoHome: () => void;
  onSwitchAccount?: () => void;
}

export const ErrorPageView: React.FC<ErrorPageProps> = ({
  mode,
  theme,
  onToggleTheme,
  onGoHome,
  onSwitchAccount,
}) => {
  const is403 = mode === '403';

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#FAFAFB] dark:bg-[#050608] transition-colors">
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <button
          type="button"
          onClick={onGoHome}
          className="flex items-center gap-3 cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-zinc-950 dark:bg-[#14171F] border border-zinc-800 dark:border-white/10 p-1.5 flex items-center justify-center">
            <img src="/icon.png" alt="Flare One" className="w-full h-full object-contain" />
          </div>
          <span dir="ltr" className="font-numeric text-base font-extrabold text-zinc-900 dark:text-white">
            Flare One
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          className="min-w-[40px] min-h-[40px] rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#0B0D11] text-zinc-700 dark:text-zinc-300 hover:border-[#FF5A1F]/50 flex items-center justify-center cursor-pointer transition-colors"
          aria-label="غيّر شكل الموقع"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.08] p-7 sm:p-9 text-center space-y-6 shadow-sm">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-zinc-100 dark:bg-[#131720] border border-zinc-200 dark:border-white/[0.08] mx-auto">
            {is403 ? (
              <ShieldAlert className="w-8 h-8 text-amber-500" />
            ) : (
              <Compass className="w-8 h-8 text-[#FF5A1F]" />
            )}
          </div>

          <div className="space-y-2">
            <p className="font-numeric text-xs font-semibold tracking-wider text-zinc-500 dark:text-zinc-400">
              {is403 ? 'HTTP 403 · ACCESS FORBIDDEN' : 'HTTP 404 · PAGE NOT FOUND'}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-zinc-900 dark:text-white">
              {is403 ? 'معلش، الصفحة دي غير متاحة' : 'معلش، الصفحة دي مش موجودة'}
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {is403
                ? 'القسم ده محتاج صلاحيات خاصة علشان تقدر تفتحه.'
                : 'اللينك اللي بتحاول تفتحه مش موجود أو اتغيّر. تقدر ترجع للرئيسية بسهولة.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onGoHome}
              className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>ارجع للرئيسية</span>
            </button>

            {is403 && onSwitchAccount && (
              <button
                type="button"
                onClick={onSwitchAccount}
                className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-zinc-50 dark:bg-[#131720] text-zinc-800 dark:text-zinc-200 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>تبديل الحساب</span>
              </button>
            )}
          </div>

          <div className="pt-5 border-t border-zinc-200 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span>محتاج مساعدة؟</span>
            <a
              href="tel:01026695879"
              dir="ltr"
              className="inline-flex items-center gap-1.5 font-numeric font-bold text-[#EA4E15] dark:text-[#FF5A1F] hover:underline"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>01026695879</span>
            </a>
          </div>
        </div>
      </main>

      <footer className="py-4 text-center text-xs text-zinc-500 dark:text-zinc-400 border-t border-zinc-200/70 dark:border-white/[0.06]">
        برمجة وتصميم: م / عبد الرحمن فتحي العادلي · Flare One © 2026
      </footer>
    </div>
  );
};
