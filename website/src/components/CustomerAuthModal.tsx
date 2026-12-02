import React, { useState } from 'react';
import {
  X,
  UserRound,
  Phone,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  AlertCircle,
  ShieldCheck,
  CalendarCheck2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { User } from '../types';
import { loginCustomerWithServer, registerCustomerWithServer } from '../lib/supabase';
import {
  validateEgyptPhone,
  validatePasswordPolicy,
  validateTripleName,
} from '../lib/security';

interface CustomerAuthModalProps {
  open: boolean;
  salonName: string;
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onSuccess: (user: User, token: string, expiresAt: number) => void;
  onContinueAsGuest?: () => void;
}

export const CustomerAuthModal: React.FC<CustomerAuthModalProps> = ({
  open,
  salonName,
  initialMode = 'login',
  onClose,
  onSuccess,
  onContinueAsGuest,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  React.useEffect(() => {
    if (open) {
      setMode(initialMode);
      setErrorMsg('');
    }
  }, [open, initialMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const rawIdentifier = phone.trim();
    const phoneCheck = validateEgyptPhone(rawIdentifier);

    if (mode === 'register') {
      if (!phoneCheck.valid) {
        setErrorMsg(phoneCheck.error || 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01');
        return;
      }
      const nameCheck = validateTripleName(name);
      if (!nameCheck.valid) {
        setErrorMsg(nameCheck.error || 'لازم تكتب اسمك ثلاثي بالكامل');
        return;
      }
      const passCheck = validatePasswordPolicy(password);
      if (!passCheck.valid) {
        setErrorMsg(passCheck.message || 'اختار كلمة سر أقوى');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('كلمتي السر مش متطابقتين');
        return;
      }

      setLoading(true);
      try {
        const res = await registerCustomerWithServer({
          name: nameCheck.clean,
          phone: phoneCheck.clean,
          password,
        });
        if (!res.ok || !res.data?.token || !res.data?.user) {
          setErrorMsg(res.error || 'تعذر إنشاء الحساب حالياً');
          return;
        }
        setPassword('');
        setConfirmPassword('');
        onSuccess(res.data.user, res.data.token, res.data.expiresAt);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!rawIdentifier) {
      setErrorMsg('اكتب رقم الموبايل الأول');
      return;
    }

    const isAllowedAdminUsernameFormat =
      !phoneCheck.valid && /^[a-zA-Z0-9_.-]{2,64}$/.test(rawIdentifier) && /[a-zA-Z]/.test(rawIdentifier);

    if (!phoneCheck.valid && !isAllowedAdminUsernameFormat) {
      setErrorMsg(phoneCheck.error || 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01');
      return;
    }

    if (!password) {
      setErrorMsg('اكتب كلمة السر الأول');
      return;
    }

    setLoading(true);
    try {
      const res = await loginCustomerWithServer({
        phone: phoneCheck.valid ? phoneCheck.clean : rawIdentifier,
        password,
      });
      if (!res.ok || !res.data?.token || !res.data?.user) {
        setErrorMsg(res.error || 'رقم الموبايل أو كلمة السر مش مظبوطة');
        return;
      }
      setPassword('');
      onSuccess(res.data.user, res.data.token, res.data.expiresAt);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0B0D11] border-t sm:border border-zinc-200 dark:border-white/[0.1] p-6 shadow-2xl text-right max-h-[92vh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto mb-4 sm:hidden" />

            {/* Header */}
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-zinc-200/80 dark:border-white/[0.07]">
              <div>
                <p className="text-[11px] font-bold text-[#EA4E15] dark:text-[#FF5A1F]">
                  Flare One · {salonName}
                </p>
                <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-white mt-0.5">
                  {mode === 'login' ? 'تسجيل الدخول' : 'إنشاء حساب جديد'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-w-[36px] min-h-[36px] rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/[0.06] flex items-center justify-center transition-colors cursor-pointer"
                aria-label="اقفل"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1 mt-4 rounded-xl bg-zinc-100 dark:bg-[#10131A] border border-zinc-200/80 dark:border-white/[0.07]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg('');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-zinc-950 dark:bg-[#FF5A1F] text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>تسجيل الدخول</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg('');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-zinc-950 dark:bg-[#FF5A1F] text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>حساب جديد</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    الاسم ثلاثي بالكامل
                  </label>
                  <div className="relative">
                    <UserRound className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="مثال: أحمد محمد عبد الله"
                      autoComplete="name"
                      className="w-full min-h-[44px] pr-10 pl-3.5 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-sm text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  رقم الموبايل (11 رقم)
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={mode === 'register' ? 'tel' : 'text'}
                    inputMode={mode === 'register' ? 'numeric' : 'text'}
                    dir="ltr"
                    maxLength={mode === 'register' ? 11 : 64}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01012345678"
                    autoComplete={mode === 'register' ? 'tel' : 'username'}
                    className="w-full min-h-[44px] pr-10 pl-3.5 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-sm font-numeric text-right text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  كلمة السر
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? '8 حروف أو أرقام على الأقل' : 'اكتب كلمة السر'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    className="w-full min-h-[44px] pr-10 pl-10 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-sm text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((prev) => !prev)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                    aria-label={showPass ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'}
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    تأكيد كلمة السر
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPass ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="أعد كتابة كلمة السر"
                      autoComplete="new-password"
                      className="w-full min-h-[44px] pr-10 pl-3.5 rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200 dark:border-white/[0.1] text-sm text-zinc-950 dark:text-white focus:outline-none focus:border-[#FF5A1F]"
                    />
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3.5 py-2.5 flex items-start gap-2 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] disabled:opacity-50 text-white text-sm font-bold transition-colors cursor-pointer"
              >
                {loading
                  ? 'جاري التنفيذ...'
                  : mode === 'login'
                    ? 'تسجيل الدخول'
                    : 'إنشاء حساب جديد'}
              </button>



              <div className="rounded-xl bg-orange-500/10 dark:bg-orange-500/[0.08] border border-orange-500/25 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-orange-950 dark:text-orange-300 leading-relaxed font-medium">
                <ShieldCheck className="w-4 h-4 text-[#FF5A1F] shrink-0 mt-0.5" />
                <span>
                  الحجز متاح لأصحاب الحسابات المسجلة فقط — لضمان تأكيد موعدك، إشعارك برد الفرع فورياً، وحفظ سجل مواعيدك ونقاطك.
                </span>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
