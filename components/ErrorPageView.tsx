import React from 'react';
import { 
  ShieldAlert, 
  Compass, 
  ArrowLeft, 
  ArrowRight, 
  Lock, 
  Home, 
  RotateCcw, 
  Phone, 
  User, 
  Plus, 
  FileText, 
  Calendar, 
  Package,
  Sparkles,
  HelpCircle
} from './Icons';
import { RAIZON_LOGO_URI } from '../lib/logoData';
import { useApp } from '../context/AppContext';

export interface ErrorPageViewProps {
  mode: '403' | '404';
  restrictedSection?: string;
  onGoHome: () => void;
  onGoBack?: () => void;
  onSwitchUser?: () => void;
  onNavigateTab?: (tab: any) => void;
}

export const ErrorPageView: React.FC<ErrorPageViewProps> = ({
  mode,
  restrictedSection,
  onGoHome,
  onGoBack,
  onSwitchUser,
  onNavigateTab
}) => {
  const { language, theme, currentUser } = useApp();
  const is403 = mode === '403';
  const isRtl = language === 'ar';

  return (
    <div 
      className="flex-1 flex flex-col justify-between min-h-[75vh] p-4 sm:p-8 animate-fade-in select-none"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <div className="flex-1 flex items-center justify-center">
        <div className="w-full max-w-xl mx-auto rounded-2xl bg-white dark:bg-[#0f1623] border border-slate-200 dark:border-slate-800 p-6 sm:p-10 text-center shadow-xl relative overflow-hidden">

          {/* Header Brand Pill */}
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-6">
            <img src={RAIZON_LOGO_URI} alt="Flare One" className="w-4 h-4 object-contain" />
            <span>فلير وان · Flare One</span>
          </div>

          {/* Large Icon */}
          <div className="relative mx-auto mb-5 w-16 h-16 flex items-center justify-center">
            <div 
              className={`relative w-16 h-16 rounded-2xl flex items-center justify-center border ${
                is403 
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-500 dark:text-rose-400' 
                  : 'bg-primary-500/10 border-primary-500/30 text-primary-600 dark:text-primary-400'
              }`}
            >
              {is403 ? <Lock size={32} className="stroke-[2]" /> : <Compass size={32} className="stroke-[2]" />}
            </div>
          </div>

          {/* Error Code & Labels */}
          <div className="space-y-2 mb-6">
            <div className="inline-block px-3 py-0.5 rounded-md text-[11px] font-mono font-bold tracking-wider uppercase bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-white/[0.06]">
              {is403 ? 'HTTP 403 · ACCESS FORBIDDEN' : 'HTTP 404 · PAGE NOT FOUND'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-display">
              {is403 
                ? (isRtl ? 'غير مصرح بالدخول لهذا القسم' : 'Access Restricted') 
                : (isRtl ? 'الصفحة المطلوبة غير موجودة' : 'Page Not Found')}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
              {is403 
                ? (isRtl 
                    ? `حسابك الحالي (${currentUser?.name || 'الكاشير'}) لا يملك الصلاحيات الكافية للوصول إلى ${restrictedSection ? `قسم "${restrictedSection}"` : 'هذا القسم'}. يرجى مراجعة مدير النظام.` 
                    : 'Your account does not have sufficient permission to access this section. Please contact your manager.')
                : (isRtl 
                    ? 'المسار أو الرابط الذي تحاول الوصول إليه تم نقله أو غير متاح في النظام حالياً.' 
                    : 'The page or resource you are looking for does not exist or has been moved.')}
            </p>
          </div>

          {/* Primary Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2 mb-6">
            <button
              type="button"
              onClick={onGoHome}
              className="w-full sm:w-auto min-h-[46px] px-6 rounded-2xl bg-gradient-to-r from-primary-600 to-primary-700 hover:from-primary-700 hover:to-primary-800 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-[0_8px_20px_rgba(16,185,129,0.3)] transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
            >
              <Home size={17} />
              <span>{isRtl ? 'الرئيسية والملخص' : 'Dashboard'}</span>
            </button>

            {onGoBack && (
              <button
                type="button"
                onClick={onGoBack}
                className="w-full sm:w-auto min-h-[46px] px-5 rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-all cursor-pointer"
              >
                <ArrowRight size={16} className={isRtl ? '' : 'rotate-180'} />
                <span>{isRtl ? 'الرجوع للخلف' : 'Go Back'}</span>
              </button>
            )}

            {is403 && onSwitchUser && (
              <button
                type="button"
                onClick={onSwitchUser}
                className="w-full sm:w-auto min-h-[46px] px-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <User size={16} />
                <span>{isRtl ? 'تسجيل دخول كمدير' : 'Switch to Admin'}</span>
              </button>
            )}
          </div>

          {/* Quick Links for Cashier operations */}
          {onNavigateTab && (
            <div className="pt-5 border-t border-slate-200/70 dark:border-white/[0.06]">
              <span className="block text-[11px] font-semibold text-slate-400 dark:text-slate-500 mb-2.5">
                {isRtl ? 'الانتقال السريع للأقسام المصرح بها:' : 'Quick Navigation:'}
              </span>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateTab('create_invoice')}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-white/[0.05] hover:bg-primary-500/10 hover:text-primary-600 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/[0.06] transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Plus size={13} />
                  <span>{isRtl ? 'الكاشير السريع' : 'Quick POS'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('reservations')}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-white/[0.05] hover:bg-primary-500/10 hover:text-primary-600 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/[0.06] transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Calendar size={13} />
                  <span>{isRtl ? 'الحجوزات' : 'Reservations'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('invoices')}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-white/[0.05] hover:bg-primary-500/10 hover:text-primary-600 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/[0.06] transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <FileText size={13} />
                  <span>{isRtl ? 'سجل الفواتير' : 'Invoices'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('inventory')}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-white/[0.05] hover:bg-primary-500/10 hover:text-primary-600 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/[0.06] transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Package size={13} />
                  <span>{isRtl ? 'المخزن' : 'Inventory'}</span>
                </button>
              </div>
            </div>
          )}

        </div>
      </div>

      <footer className="pt-4 text-center text-[11px] text-slate-400 dark:text-slate-600">
        Flare One Point of Sale & Salons Management · © 2026
      </footer>
    </div>
  );
};
