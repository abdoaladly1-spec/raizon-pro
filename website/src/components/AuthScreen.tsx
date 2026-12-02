import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  User as UserIcon,
  Sun,
  Moon,
  ArrowLeft,
  ArrowRight,
  X,
  AlertCircle,
  MapPin,
  Store,
  KeyRound,
  CheckCircle2,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { SalonProfile, ThemeMode, User } from '../types';
import { sanitizeQueryParam, validatePasswordPolicy } from '../lib/security';
import {
  fetchAuthStatus,
  loginWithServer,
  setupFirstAdminAccount,
} from '../lib/supabase';
import { playChime } from '../lib/formatters';

interface AuthScreenProps {
  salonProfile: SalonProfile;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onLoginSuccess: (user: User, token: string, expiresAt: number) => Promise<void>;
  onBackToHome: () => void;
}

const EASE_ARCHITECTURAL: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const AuthScreen: React.FC<AuthScreenProps> = ({
  salonProfile,
  theme,
  onToggleTheme,
  onLoginSuccess,
  onBackToHome,
}) => {
  const [statusLoading, setStatusLoading] = useState(true);
  const [requiresSetup, setRequiresSetup] = useState(false);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [setupUsername, setSetupUsername] = useState('admin');
  const [setupName, setSetupName] = useState('المدير العام');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [showSetupPass, setShowSetupPass] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [infoModal, setInfoModal] = useState<'none' | 'forgot'>('none');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetchAuthStatus();
        if (active && res.ok && res.data) {
          setRequiresSetup(Boolean(res.data.requiresSetup));
        }
      } finally {
        if (active) setStatusLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const id = sanitizeQueryParam(identifier);
    const pass = password.trim();
    if (!id || !pass) {
      setErrorMsg('اكتب اسم المستخدم وكلمة السر الأول');
      playChime('alert');
      return;
    }

    setSubmitting(true);
    try {
      const res = await loginWithServer({ identifier: id, password: pass });
      if (!res.ok || !res.data?.token || !res.data?.user) {
        setErrorMsg(
          res.error || 'اسم المستخدم أو كلمة السر مش مظبوطة، أو الحساب غير مصرح له.',
        );
        playChime('alert');
        return;
      }

      setPassword('');
      await onLoginSuccess(res.data.user, res.data.token, res.data.expiresAt);
    } catch {
      setErrorMsg('معرفناش نتأكد من البيانات دلوقتي، جرّب تاني كمان شوية.');
      playChime('alert');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanUsername = sanitizeQueryParam(setupUsername).toLowerCase();
    const cleanName = setupName.trim();
    if (!/^[a-z0-9_.-]{3,32}$/.test(cleanUsername)) {
      setErrorMsg('اسم المستخدم لازم يكون حروف إنجليزية وأرقام فقط (من 3 لـ 32 حرف)');
      playChime('alert');
      return;
    }

    const policy = validatePasswordPolicy(setupPassword);
    if (!policy.valid) {
      setErrorMsg(policy.message || 'اختار كلمة سر أقوى');
      playChime('alert');
      return;
    }

    if (setupPassword !== setupConfirmPassword) {
      setErrorMsg('كلمتين السر مش متطابقين، راجعهم تاني');
      playChime('alert');
      return;
    }

    setSubmitting(true);
    try {
      const res = await setupFirstAdminAccount({
        username: cleanUsername,
        name: cleanName || 'المدير العام',
        password: setupPassword,
      });

      if (!res.ok || !res.data?.token || !res.data?.user) {
        if (res.status === 409) {
          setRequiresSetup(false);
        }
        setErrorMsg(res.error || 'معرفناش نكمّل إعداد حساب المدير دلوقتي.');
        playChime('alert');
        return;
      }

      setSetupPassword('');
      setSetupConfirmPassword('');
      await onLoginSuccess(res.data.user, res.data.token, res.data.expiresAt);
    } catch {
      setErrorMsg('حصلت مشكلة أثناء إعداد الحساب، جرّب تاني.');
      playChime('alert');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFB] dark:bg-[#050608] text-zinc-950 dark:text-[#F8F9FA] transition-colors">
      {/* Clean Minimal Login Top Bar */}
      <header className="w-full border-b border-zinc-200/80 dark:border-white/[0.07] bg-white/85 dark:bg-[#050608]/85 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 lg:h-[74px] flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToHome}
            className="flex items-center gap-3 shrink-0 cursor-pointer"
          >
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-zinc-950 dark:bg-[#14171F] border border-zinc-800/80 dark:border-white/10 p-1.5 flex items-center justify-center">
              <img
                src="/icon.png"
                alt="Flare One"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain scale-105"
              />
            </div>
            <span
              dir="ltr"
              className="font-numeric text-lg font-extrabold tracking-tight text-zinc-950 dark:text-white whitespace-nowrap"
            >
              Flare One
            </span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-zinc-200/90 dark:border-white/[0.08] bg-white dark:bg-[#0E1117] text-zinc-700 dark:text-zinc-300 hover:border-[#FF5A1F]/60 hover:text-[#FF5A1F] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4 shrink-0" />
              <span>صفحة العملاء والحجز</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="min-w-[38px] min-h-[38px] rounded-xl border border-zinc-200/90 dark:border-white/[0.08] bg-white dark:bg-[#0E1117] text-zinc-700 dark:text-zinc-300 hover:border-[#FF5A1F]/60 hover:text-[#FF5A1F] flex items-center justify-center transition-colors cursor-pointer"
              aria-label={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Centered Architectural Auth Stage */}
      <main className="relative flex-1 flex items-center justify-center px-4 sm:px-6 py-12 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flare-subtle-grid [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_75%)]"
        />

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: EASE_ARCHITECTURAL }}
          className="relative z-10 w-full max-w-md space-y-6"
        >
          {/* Salon Context */}
          <div className="text-center space-y-2.5">
            <p className="text-xs font-bold text-[#EA4E15] dark:text-[#FF5A1F]">
              <span dir="ltr" className="font-numeric">
                Flare One
              </span>{' '}
              · بوابة إدارة الصالونات ونقاط البيع
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
              {requiresSetup ? 'إعداد حساب المدير لأول مرة' : 'تسجيل دخول الإدارة'}
            </h1>
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
              <span className="inline-flex items-center gap-1">
                <Store className="w-3.5 h-3.5 text-zinc-400" />
                <span>{salonProfile.salonName}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                <span>
                  {salonProfile.branchName}
                  {salonProfile.branchLocation &&
                  salonProfile.branchLocation !== 'العنوان غير مسجّل بعد'
                    ? ` (${salonProfile.branchLocation})`
                    : ''}
                </span>
              </span>
            </div>
          </div>

          {/* Auth Card */}
          <div className="rounded-[24px] bg-white dark:bg-[#0B0D11] border border-zinc-200/90 dark:border-white/[0.08] shadow-[0_20px_50px_rgba(0,0,0,0.06)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.55)] p-6 sm:p-8">
            {statusLoading ? (
              <div className="py-10 flex flex-col items-center justify-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                <div className="w-7 h-7 rounded-full border-2 border-[#FF5A1F]/25 border-t-[#FF5A1F] animate-spin" />
                <span>بنتحقق من إعدادات الحماية...</span>
              </div>
            ) : requiresSetup ? (
              <>
                <div className="flex items-center gap-3 mb-6 pb-5 border-b border-zinc-100 dark:border-white/[0.07]">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white leading-tight">
                      أنشئ كلمة سر المدير بشكل آمن
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      الخطوة دي بتتعمل مرة واحدة بس وبتتقفل تلقائياً بعد الحفظ
                    </p>
                  </div>
                </div>

                {errorMsg && (
                  <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-50 dark:bg-rose-950/35 px-3.5 py-3 text-xs font-medium text-rose-700 dark:text-rose-300">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleSetupAdmin} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="setup-username"
                      className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                    >
                      اسم مستخدم المدير (إنجليزي)
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="setup-username"
                        type="text"
                        required
                        dir="ltr"
                        autoComplete="username"
                        value={setupUsername}
                        onChange={(e) => setSetupUsername(e.target.value)}
                        placeholder="admin"
                        className="w-full h-11 rounded-xl bg-[#FAFAFB] dark:bg-[#10131A] border border-zinc-200 dark:border-white/[0.1] pr-10 pl-3.5 text-sm text-right text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:border-[#FF5A1F] transition-colors"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="setup-name"
                      className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                    >
                      الاسم المعروض في اللوحة
                    </label>
                    <input
                      id="setup-name"
                      type="text"
                      required
                      value={setupName}
                      onChange={(e) => setSetupName(e.target.value)}
                      placeholder="المدير العام"
                      className="w-full h-11 rounded-xl bg-[#FAFAFB] dark:bg-[#10131A] border border-zinc-200 dark:border-white/[0.1] px-3.5 text-sm text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:border-[#FF5A1F] transition-colors"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="setup-password"
                      className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                    >
                      كلمة سر قوية (8 حروف أو أرقام على الأقل)
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="setup-password"
                        type={showSetupPass ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={setupPassword}
                        onChange={(e) => setSetupPassword(e.target.value)}
                        placeholder="اختار كلمة سر قوية ومميزة"
                        className="w-full h-11 rounded-xl bg-[#FAFAFB] dark:bg-[#10131A] border border-zinc-200 dark:border-white/[0.1] pr-10 pl-11 text-sm text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:border-[#FF5A1F] transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSetupPass((v) => !v)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 p-2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                        aria-label={showSetupPass ? 'اخفي كلمة السر' : 'اظهر كلمة السر'}
                      >
                        {showSetupPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="setup-confirm"
                      className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                    >
                      تأكيد كلمة السر
                    </label>
                    <div className="relative">
                      <CheckCircle2 className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="setup-confirm"
                        type={showSetupPass ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={setupConfirmPassword}
                        onChange={(e) => setSetupConfirmPassword(e.target.value)}
                        placeholder="اكتب كلمة السر تاني للتأكيد"
                        className="w-full h-11 rounded-xl bg-[#FAFAFB] dark:bg-[#10131A] border border-zinc-200 dark:border-white/[0.1] pr-10 pl-3.5 text-sm text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:border-[#FF5A1F] transition-colors"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[46px] mt-2 rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>{submitting ? 'بنحفظ الإعدادات...' : 'حفظ ودخول لوحة السيستم'}</span>
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                </form>
              </>
            ) : (
              <>
                <div className="flex items-center gap-3 mb-6 pb-5 border-b border-zinc-100 dark:border-white/[0.07]">
                  <div className="w-10 h-10 rounded-xl bg-[#FF5A1F]/12 text-[#EA4E15] dark:text-[#FF5A1F] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white leading-tight">
                      دخول المدير والمطور فقط
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      تحقق مباشر ومشفّر على السيرفر للوصول للوحة نقاط البيع
                    </p>
                  </div>
                </div>

                {errorMsg && (
                  <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-50 dark:bg-rose-950/35 px-3.5 py-3 text-xs font-medium text-rose-700 dark:text-rose-300">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="login-identifier"
                      className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                    >
                      اسم المستخدم
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="login-identifier"
                        type="text"
                        required
                        autoComplete="username"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="اكتب اسم المستخدم أو رقم التليفون"
                        className="w-full h-11 rounded-xl bg-[#FAFAFB] dark:bg-[#10131A] border border-zinc-200 dark:border-white/[0.1] pr-10 pl-3.5 text-sm text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:border-[#FF5A1F] transition-colors"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                      >
                        كلمة السر
                      </label>
                      <button
                        type="button"
                        onClick={() => setInfoModal('forgot')}
                        className="text-xs font-semibold text-[#EA4E15] dark:text-[#FF5A1F] hover:underline cursor-pointer"
                      >
                        نسيت كلمة السر؟
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-zinc-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="login-password"
                        type={showPass ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="اكتب كلمة السر"
                        className="w-full h-11 rounded-xl bg-[#FAFAFB] dark:bg-[#10131A] border border-zinc-200 dark:border-white/[0.1] pr-10 pl-11 text-sm text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:border-[#FF5A1F] transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 p-2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                        aria-label={showPass ? 'اخفي كلمة السر' : 'اظهر كلمة السر'}
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[46px] mt-2 rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-[0_10px_24px_rgba(255,90,31,0.25)] transition-colors cursor-pointer"
                  >
                    <span>{submitting ? 'بنتأكد من الصلاحيات...' : 'دخول لوحة السيستم'}</span>
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                </form>
              </>
            )}
          </div>
        </motion.div>
      </main>

      <footer className="w-full border-t border-zinc-200/80 dark:border-white/[0.07]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <span>برمجة وتصميم: م / عبد الرحمن فتحي العادلي · 01026695879</span>
          <span dir="ltr" className="font-numeric">
            Flare One POS © 2026
          </span>
        </div>
      </footer>

      {/* Forgot Password Modal */}
      {infoModal === 'forgot' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setInfoModal('none')}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.1] p-6 shadow-2xl text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
                نسيت كلمة السر؟
              </h3>
              <button
                type="button"
                onClick={() => setInfoModal('none')}
                className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                aria-label="اقفل"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
              <p>
                لو نسيت كلمة سر حساب الإدارة أو المطور في منصة{' '}
                <span dir="ltr" className="font-numeric font-bold">
                  Flare One
                </span>
                ، تقدر تحدّثها من إعدادات الأسرار في السيرفر أو تتواصل مباشرة مع الدعم الفني:
              </p>
              <div className="rounded-xl bg-[#FAFAFB] dark:bg-[#10131A] border border-zinc-200 dark:border-white/[0.08] p-3.5 flex items-center justify-between">
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">م / عبد الرحمن فتحي</span>
                <a
                  href="tel:01026695879"
                  dir="ltr"
                  className="font-numeric font-bold text-[#EA4E15] dark:text-[#FF5A1F] hover:underline"
                >
                  01026695879
                </a>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setInfoModal('none')}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] text-white text-sm font-bold transition-colors cursor-pointer"
            >
              تمام، فهمت
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
