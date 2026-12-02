import React from 'react';
import { X, Sun, Moon, LogOut, Copy, CheckCircle2, Cloud } from 'lucide-react';
import type { ThemeMode, User } from '../types';
import { getCustomerCode, isAuthorizedStaffRole } from '../lib/security';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileModalProps {
  open: boolean;
  user: User;
  theme: ThemeMode;
  onClose: () => void;
  onToggleTheme: () => void;
  onLogout: () => void;
  onCopyCode: (code: string) => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  open,
  user,
  theme,
  onClose,
  onToggleTheme,
  onLogout,
  onCopyCode,
}) => {
  if (!open) return null;

  const isManager = isAuthorizedStaffRole(user.role);
  const initial = (user.name || 'F').trim().charAt(0) || 'F';
  const customerCode = getCustomerCode(user);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0B0D11] border-t sm:border border-zinc-200 dark:border-white/[0.1] p-6 shadow-2xl text-right"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between pb-4 border-b border-zinc-200 dark:border-white/[0.07]">
          <h3 className="text-base font-bold text-zinc-900 dark:text-white">حسابك وإعداداتك</h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="اقفل"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* User identity */}
        <div className="py-5 flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#FF5A1F] text-white font-bold text-xl flex items-center justify-center shrink-0">
            {initial}
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="text-base font-bold text-zinc-900 dark:text-white truncate">{user.name}</h4>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              {user.role === 'developer'
                ? 'مطور النظام · صلاحية كاملة'
                : isManager
                  ? 'إدارة الصالون · صلاحية كاملة'
                  : 'حساب عميل مسجّل · Flare One'}
            </p>
            {user.phone && (
              <p dir="ltr" className="font-numeric text-xs text-zinc-600 dark:text-zinc-400 mt-1 text-right">
                {user.phone}
              </p>
            )}
          </div>
        </div>

        <div className="space-y-3">
          {!isManager && (
            <div className="rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.07] p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">كود العميل</p>
                <p className="font-numeric font-bold text-sm text-zinc-900 dark:text-white mt-0.5">{customerCode}</p>
              </div>
              <button
                type="button"
                onClick={() => onCopyCode(customerCode)}
                className="min-h-[36px] px-3 rounded-lg border border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#131720] text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>انسخ</span>
              </button>
            </div>
          )}

          {/* Theme switcher */}
          <button
            type="button"
            onClick={onToggleTheme}
            className="w-full rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.07] p-3.5 flex items-center justify-between hover:border-[#FF5A1F]/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-white dark:bg-[#131720] border border-zinc-200 dark:border-white/[0.08] flex items-center justify-center text-[#EA4E15] dark:text-[#FF5A1F]">
                {theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold text-zinc-900 dark:text-white">شكل الموقع (فاتح / غامق)</p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {theme === 'dark' ? 'شغال حالياً: الوضع الليلي' : 'شغال حالياً: الوضع الفاتح'}
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#EA4E15] dark:text-[#FF5A1F]">غيّر</span>
          </button>

          {/* Cloud sync status */}
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-500/20 p-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
              <Cloud className="w-4 h-4" />
              <span>متوصل بالكاشير والسحابة بأمان</span>
            </div>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>

          <PWAInstallButton />

          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[44px] mt-2 rounded-xl border border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </div>
    </div>
  );
};
