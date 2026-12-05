import { PATCHER_LOGO_URI } from '../lib/patcherArt';
import React, { useState, useEffect, useMemo } from 'react';
import { 
  Shield, 
  Key,
  XCircle,
  CheckCircle, 
  Users, 
  PlusCircle, 
  Copy, 
  Check, 
  Trash2, 
  Clock, 
  Laptop, 
  User, 
  ArrowRight, 
  AlertCircle, 
  Sparkles, 
  CheckCircle2, 
  X, 
  Search, 
  Lock, 
  Eye, 
  EyeOff,
  Maximize2,
  Minimize2
} from './Icons';
import { ConfirmModal } from './ui';

interface PatcherModalProps {
  isOpen: boolean;
  onClose: () => void;
  onActivationSuccess?: () => void;
}

interface ClientRecord {
  id: string;
  tid: string;
  clientName: string;
  machineId: string;
  durationLabel: string;
  durationValue: string;
  createdAt: string;
  expiresAt: string | null;
  licenseKey: string;
  status: 'active' | 'expired' | 'revoked';
}

const DURATIONS = [
  { value: '30m', label: '30 دقيقة' },
  { value: '1d', label: 'يوم واحد' },
  { value: '7d', label: 'أسبوع' },
  { value: '30d', label: 'شهر' },
  { value: '3m', label: '3 شهور' },
  { value: '6m', label: '6 شهور' },
  { value: '1y', label: 'سنة كاملة' },
  { value: 'lifetime', label: 'طوال الحياة' },
];

export const PatcherModal: React.FC<PatcherModalProps> = ({ isOpen, onClose, onActivationSuccess }) => {
  // هل التطبيق يعمل في وضع الباتشر المستقل (--patcher)
  const isPatcherMode = useMemo(() => {
    return typeof window !== 'undefined' && window.location.search.includes('mode=patcher');
  }, []);

  // المصادقة
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authUsername, setAuthUsername] = useState('admin');
  const [authPassword, setAuthPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // حجم النافذة بعد تسجيل الدخول (يمكن تعديل حجمها)
  const [isMaximized, setIsMaximized] = useState(false);

  // التنقل بعد الدخول: 'home' (الزرين) | 'new' (تفعيل جديد) | 'clients' (قائمة العملاء)
  const [currentView, setCurrentView] = useState<'home' | 'new' | 'clients'>('home');

  // قائمة العملاء
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // نموذج التفعيل الجديد
  const [clientName, setClientName] = useState('');
  const [machineId, setMachineId] = useState('');
  const [currentMachineId, setCurrentMachineId] = useState('');
  const [selectedDuration, setSelectedDuration] = useState('30m');
  const [formError, setFormError] = useState('');

  // المعاينة وتأكيد التوليد
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [generatedRecord, setGeneratedRecord] = useState<ClientRecord | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedClientId, setCopiedClientId] = useState<string | null>(null);
  const [copiedMid, setCopiedMid] = useState(false);
  const [activatingCurrent, setActivatingCurrent] = useState(false);
  const [currentMachineLicense, setCurrentMachineLicense] = useState<{
    valid?: boolean;
    isPerpetual?: boolean;
    expiresAt?: string | null;
  } | null>(null);

  const checkCurrentMachineLicense = async () => {
    try {
      const bridge = window.procashier;
      if (bridge?.getLicenseStatus) {
        const st = await bridge.getLicenseStatus();
        setCurrentMachineLicense(st);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      checkCurrentMachineLicense();
    }
  }, [isAuthenticated]);
  const [activateSuccessMsg, setActivateSuccessMsg] = useState('');
  const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false);
  const [clientToDelete, setClientToDelete] = useState<string | null>(null);

  // التحكم في مقاس النافذة الخارجية (Electron BrowserWindow)
  useEffect(() => {
    if (!isOpen) return;

    const bridge = window.procashier;
    if (bridge?.patcherSetWindowSize) {
      if (!isAuthenticated) {
        // حجم النافذة الخارجية متناسق وثابت لشاشة الدخول
        bridge.patcherSetWindowSize({ state: 'login', width: 780, height: 470 });
      } else {
        // بعد تسجيل الدخول: نافذة كبيرة قابلة لتغيير الحجم
        bridge.patcherSetWindowSize({ state: 'dashboard', width: 1100, height: 750 });
      }
    }
  }, [isOpen, isAuthenticated]);

  // استعادة مقاس النافذة الخارجية عند إغلاق الباتشر
  const handleClose = () => {
    if (!isPatcherMode) {
      window.procashier?.patcherSetWindowSize?.({ state: 'restore' });
    }
    onClose();
  };

  // جلب معرف الجهاز الحالي
  useEffect(() => {
    if (!isOpen) return;
    const bridge = window.procashier;
    if (bridge?.patcherGetCurrentMid) {
      bridge.patcherGetCurrentMid().then(mid => {
        if (mid) {
          setCurrentMachineId(mid);
          if (!machineId) setMachineId(mid);
        }
      }).catch(console.error);
    } else if (bridge?.getLicenseStatus) {
      bridge.getLicenseStatus().then(st => {
        if (st.machineId) {
          setCurrentMachineId(st.machineId);
          if (!machineId) setMachineId(st.machineId);
        }
      }).catch(console.error);
    }
  }, [isOpen]);

  // جلب قائمة العملاء
  const loadClients = async () => {
    try {
      const bridge = window.procashier;
      if (bridge?.patcherGetClients) {
        const list = await bridge.patcherGetClients();
        if (Array.isArray(list)) setClients(list);
      } else {
        const raw = localStorage.getItem('patcher_dev_clients');
        if (raw) setClients(JSON.parse(raw));
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);

    try {
      const bridge = window.procashier;
      if (bridge?.patcherLogin) {
        const res = await bridge.patcherLogin(authUsername.trim(), authPassword);
        if (res.ok) {
          setIsAuthenticated(true);
          if (res.currentMachineId) {
            setCurrentMachineId(res.currentMachineId);
            setMachineId(res.currentMachineId);
          }
          await loadClients();
          setCurrentView('home');
        } else {
          setAuthError(res.error || 'اسم المستخدم أو كلمة المرور غير صحيحة');
        }
      } else {
        setAuthError('يتطلب فتح الباتشر تشغيل تطبيق سطح المكتب (Electron) للتحقق الآمن عبر الخادم');
      }
    } catch (err: any) {
      setAuthError(err?.message || 'خطأ أثناء تسجيل الدخول');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleOpenPreview = () => {
    setFormError('');
    if (!clientName.trim()) {
      setFormError('يرجى إدخال اسم العميل أولاً');
      return;
    }
    if (!machineId.trim() || machineId.trim().length < 10) {
      setFormError('يرجى إدخال معرف الجهاز بشكل صحيح');
      return;
    }
    setShowPreviewModal(true);
  };

  const handleConfirmGenerate = async () => {
    setShowPreviewModal(false);
    setFormError('');
    setCopiedKey(false);
    setActivateSuccessMsg('');

    try {
      const bridge = window.procashier;
      if (bridge?.patcherGenerate) {
        const res = await bridge.patcherGenerate({
          clientName: clientName.trim(),
          machineId: machineId.trim(),
          duration: selectedDuration,
        });

        if (res.ok && res.licenseKey) {
          setGeneratedKey(res.licenseKey);
          setGeneratedRecord(res.record);
          if (res.clients) setClients(res.clients);
          else await loadClients();
        } else {
          setFormError(res.error || 'فشل توليد المفتاح');
        }
      } else {
        setFormError('محرك التفعيل غير متاح في المتصفح');
      }
    } catch (err: any) {
      setFormError(err?.message || 'حدث خطأ أثناء التوليد');
    }
  };

  const handleCopyKey = async (keyToCopy: string, clientId?: string) => {
    try {
      await navigator.clipboard.writeText(keyToCopy);
      if (clientId) {
        setCopiedClientId(clientId);
        setTimeout(() => setCopiedClientId(prev => (prev === clientId ? null : prev)), 2000);
      } else {
        setCopiedKey(true);
        setTimeout(() => setCopiedKey(false), 2000);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleCopyMid = async () => {
    if (!currentMachineId) return;
    try {
      await navigator.clipboard.writeText(currentMachineId);
      setCopiedMid(true);
      setTimeout(() => setCopiedMid(false), 2000);
    } catch (e) {
      console.error(e);
    }
  };

  const handleActivateCurrentPc = async (key: string) => {
    setActivatingCurrent(true);
    setActivateSuccessMsg('');
    try {
      const bridge = window.procashier;
      if (bridge?.patcherActivateCurrent) {
        const res = await bridge.patcherActivateCurrent(key);
        if (res.ok) {
          setActivateSuccessMsg('تم تفعيل هذا الجهاز بنجاح وفورياً!');
          if (onActivationSuccess) {
            setTimeout(() => onActivationSuccess(), 1000);
          }
        } else {
          setFormError(res.error || 'فشل تفعيل هذا الجهاز');
        }
      } else if (bridge?.activateLicense) {
        const res = await bridge.activateLicense(key);
        if (res.success) {
          setActivateSuccessMsg('تم التفعيل بنجاح!');
          if (onActivationSuccess) {
            setTimeout(() => onActivationSuccess(), 1000);
          }
        } else {
          setFormError(res.message || 'فشل تفعيل المفتاح');
        }
      }
    } catch (e: any) {
      setFormError(e?.message || 'خطأ أثناء التفعيل');
    } finally {
      setActivatingCurrent(false);
    }
  };

  const handleDeactivateCurrentPc = () => {
    setShowDeactivateConfirm(true);
  };

  const confirmDeactivateCurrentPc = async () => {
    setShowDeactivateConfirm(false);
    setActivatingCurrent(true);
    setActivateSuccessMsg('');
    setFormError('');
    try {
      const bridge = window.procashier;
      if (bridge?.patcherDeactivateCurrent) {
        const res = await bridge.patcherDeactivateCurrent();
        if (res.ok) {
          setActivateSuccessMsg('تم إلغاء تفعيل واشتراك هذا الجهاز بنجاح! أصبح النظام غير مفعل.');
          if (res.clients) setClients(res.clients);
          await checkCurrentMachineLicense();
        } else {
          setFormError(res.error || 'فشل إلغاء التفعيل');
        }
      } else {
        localStorage.removeItem('flare_one_license');
        localStorage.removeItem('raizon_license');
        setActivateSuccessMsg('تم إلغاء التفعيل.');
      }
    } catch (e: any) {
      setFormError(e?.message || 'خطأ أثناء إلغاء التفعيل');
    } finally {
      setActivatingCurrent(false);
    }
  };

  const handleToggleClientStatus = async (id: string) => {
    try {
      const bridge = window.procashier;
      if (bridge?.patcherToggleClientStatus) {
        const res = await bridge.patcherToggleClientStatus(id);
        if (res.ok && res.clients) {
          setClients(res.clients);
          await checkCurrentMachineLicense();
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteClient = (id: string) => {
    setClientToDelete(id);
  };

  const confirmDeleteClient = async () => {
    if (!clientToDelete) return;
    const id = clientToDelete;
    setClientToDelete(null);
    try {
      const bridge = window.procashier;
      if (bridge?.patcherDeleteClient) {
        const res = await bridge.patcherDeleteClient(id);
        if (res.ok) setClients(res.clients);
      } else {
        const next = clients.filter(c => c.id !== id);
        setClients(next);
        localStorage.setItem('patcher_dev_clients', JSON.stringify(next));
      }
    } catch (e) {
      console.error(e);
    }
  };

  const filteredClients = useMemo(() => {
    return clients.filter(c => 
      c.clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.machineId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.durationLabel && c.durationLabel.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  }, [clients, searchQuery]);

  if (!isOpen) return null;

  /* =========================================================================
     1. شاشة الدخول: تصميم Flare One Executive Dark نظيف بدون تداخل أو أيقونات مكسورة
     ========================================================================= */
  if (!isAuthenticated) {
    return (
      <div
        className={`fixed inset-0 z-50 flex items-center justify-center select-none overflow-hidden font-sans ${
          isPatcherMode ? 'bg-[#060914]' : 'bg-black/80 backdrop-blur-md p-4'
        }`}
        dir="rtl"
      >
        {/* خلفية Flare One المضيئة مع شبكة تقنية هادئة */}
        {isPatcherMode && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute -top-28 -right-24 w-80 h-80 rounded-full bg-violet-600/20 blur-[90px]" />
            <div className="absolute -bottom-28 -left-24 w-80 h-80 rounded-full bg-cyan-500/15 blur-[90px]" />
            <div
              className="absolute inset-0 opacity-[0.07]"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(148,163,184,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.35) 1px, transparent 1px)',
                backgroundSize: '36px 36px',
              }}
            />
          </div>
        )}

        {/* الحاوية الرئيسية لشاشة الدخول */}
        <div
          className={`relative z-10 w-full ${
            isPatcherMode ? 'h-full' : 'max-w-[740px] rounded-3xl border border-violet-500/25 shadow-[0_25px_70px_rgba(0,0,0,0.85)]'
          } bg-[#090d1c]/95 overflow-hidden grid grid-cols-1 sm:grid-cols-12`}
        >
          {/* زر إغلاق النافذة (في وضع المودال داخل التطبيق) */}
          {!isPatcherMode && (
            <button
              type="button"
              onClick={handleClose}
              className="absolute top-3.5 left-3.5 z-20 p-2 rounded-xl bg-slate-800/80 hover:bg-red-500/20 border border-slate-700/80 text-slate-300 hover:text-red-300 transition-colors cursor-pointer"
              title="إغلاق"
            >
              <X size={16} />
            </button>
          )}

          {/* العمود الأيمن: بطاقة الهوية والشعار الرسمي لباتشر Flare One */}
          <div className="hidden sm:flex sm:col-span-5 relative flex-col items-center justify-between p-6 bg-gradient-to-br from-[#130b2e] via-[#0c1229] to-[#071525] border-l border-violet-500/20 text-center overflow-hidden">
            <div className="pointer-events-none absolute -top-16 -left-16 w-48 h-48 rounded-full bg-violet-500/20 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-16 -right-16 w-48 h-48 rounded-full bg-cyan-500/20 blur-3xl" />

            <div className="relative z-10 w-full flex items-center justify-center">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/15 border border-violet-400/30 text-[10px] font-bold tracking-wider text-violet-200">
                <Shield size={12} className="text-cyan-400" />
                <span>FLARE ONE LICENSE ENGINE</span>
              </span>
            </div>

            <div className="relative z-10 flex flex-col items-center my-auto py-3">
              <div className="relative mb-3">
                <div className="absolute inset-0 rounded-3xl bg-gradient-to-tr from-violet-600/40 to-cyan-400/40 blur-xl scale-105" />
                <img
                  src={PATCHER_LOGO_URI}
                  alt="Flare One Patcher"
                  className="relative w-28 h-28 rounded-3xl object-contain shadow-2xl border border-white/10"
                />
              </div>
              <h2 className="text-lg font-black text-white tracking-tight">باتشر فلير وان</h2>
              <p className="text-[11px] text-slate-400 mt-1 leading-relaxed max-w-[210px]">
                بوابة المطور لإصدار وتوثيق وإدارة تراخيص نظام نقاط البيع
              </p>
            </div>

            <div className="relative z-10 w-full space-y-1.5 text-[11px] text-slate-300">
              <div className="flex items-center justify-center gap-2 py-1.5 px-3 rounded-xl bg-white/[0.04] border border-white/[0.07]">
                <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
                <span>توقيع رقمي مشفّر Ed25519</span>
              </div>
              <div className="flex items-center justify-center gap-2 py-1.5 px-3 rounded-xl bg-white/[0.04] border border-white/[0.07]">
                <Laptop size={13} className="text-cyan-400 shrink-0" />
                <span>ربط فوري بمعرّف الجهاز (HWID)</span>
              </div>
            </div>
          </div>

          {/* العمود الأيسر: نموذج تسجيل الدخول النظيف */}
          <div className="sm:col-span-7 flex flex-col justify-center p-6 sm:p-8 bg-[#0b1022]">
            <div className="max-w-[340px] w-full mx-auto space-y-5">
              {/* شعار مصغّر للشاشات الصغيرة فقط */}
              <div className="flex sm:hidden items-center justify-center">
                <img
                  src={PATCHER_LOGO_URI}
                  alt="Flare One Patcher"
                  className="w-16 h-16 rounded-2xl object-contain border border-white/10 shadow-lg"
                />
              </div>

              <div className="space-y-1 text-right">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-cyan-400">
                  <Key size={13} />
                  <span>مصادقة المطور</span>
                </div>
                <h3 className="text-xl font-black text-white">تسجيل الدخول للوحة التحكم</h3>
                <p className="text-xs text-slate-400">أدخل بيانات المطور للوصول إلى مولّد التراخيص وسجل العملاء</p>
              </div>

              <form onSubmit={handleLogin} className="space-y-3.5">
                {/* اسم المستخدم */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-300">اسم المستخدم</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={authUsername}
                      onChange={(e) => setAuthUsername(e.target.value)}
                      className="w-full py-2.5 ps-10 pe-3.5 rounded-xl bg-[#070b18] border border-slate-700/80 text-white text-sm font-semibold focus:border-violet-500 focus:ring-2 focus:ring-violet-500/25 outline-none transition-all placeholder:text-slate-500"
                      placeholder="admin"
                      dir="ltr"
                      required
                    />
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                      <User size={16} />
                    </div>
                  </div>
                </div>

                {/* كلمة المرور */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-300">كلمة مرور المطور</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      className="w-full py-2.5 ps-10 pe-10 rounded-xl bg-[#070b18] border border-slate-700/80 text-white text-sm font-semibold focus:border-violet-500 focus:ring-2 focus:ring-violet-500/25 outline-none transition-all placeholder:text-slate-500 tracking-wider"
                      placeholder="••••••••"
                      dir="ltr"
                      autoFocus
                      required
                    />
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                      <Lock size={16} />
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
                      title={showPassword ? 'إخفاء' : 'إظهار'}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                {authError && (
                  <div className="p-2.5 rounded-xl bg-red-950/70 border border-red-500/50 text-red-200 text-xs flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0 text-red-400" />
                    <span className="leading-snug">{authError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-3 bg-gradient-to-l from-violet-600 via-indigo-600 to-cyan-600 hover:from-violet-500 hover:via-indigo-500 hover:to-cyan-500 text-white font-black rounded-xl shadow-lg shadow-violet-900/30 transition-all disabled:opacity-50 text-sm flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                >
                  <Shield size={16} />
                  <span>{authBusy ? 'جاري التحقق الآمن...' : 'تسجيل الدخول'}</span>
                </button>

                <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                  <label className="flex items-center gap-2 cursor-pointer hover:text-slate-200 transition-colors">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="rounded bg-[#070b18] border-slate-600 text-violet-500 accent-violet-500 focus:ring-0 w-3.5 h-3.5 cursor-pointer"
                    />
                    <span>تذكرني</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setAuthError('لإعادة تعيين كلمة مرور المطور يرجى التواصل مع مدير النظام أو ضبط DEVELOPER_PASSCODE')}
                    className="text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer"
                  >
                    نسيت كلمة المرور؟
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* =========================================================================
     2. بعد الدخول: النافذة الخارجية تتمدد للنافذة الكبيرة وتكون قابلة لتغيير الحجم
     ========================================================================= */
  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center ${isPatcherMode ? 'bg-slate-950' : 'bg-black/80 backdrop-blur-md p-3 sm:p-5'}`} dir="rtl">
      
      <div className={`relative w-full ${isPatcherMode ? 'h-full rounded-none border-none' : isMaximized ? 'max-w-[98vw] h-[95vh] rounded-2xl' : 'max-w-4xl max-h-[92vh] rounded-2xl'} flex flex-col bg-[#0f1623] border border-slate-800 shadow-2xl text-slate-100 overflow-hidden font-sans transition-all duration-200`}>
        
        {/* شريط العنوان */}
        <div className="px-6 py-4 border-b border-slate-800 bg-[#0b111c] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <img 
              src={PATCHER_LOGO_URI} 
              alt="Flare One Patcher" 
              className="w-10 h-10 rounded-xl object-contain border border-violet-500/30 bg-[#0b0f20]" 
            />
            <div>
              <h2 className="text-base font-black text-white flex items-center gap-2">
                <span className="text-emerald-400">لوحة تحكم</span> <span className="text-slate-200">التراخيص — Flare One</span>
              </h2>
              <p className="text-[11px] text-slate-400">نظام إدارة وتوليد مفاتيح فلير وان (Flare One)</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {currentView !== 'home' && (
              <button
                type="button"
                onClick={() => {
                  setCurrentView('home');
                  setGeneratedKey(null);
                  setGeneratedRecord(null);
                  setFormError('');
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-rose-300 transition-colors flex items-center gap-1.5"
              >
                <ArrowRight size={14} /> الرئيسية
              </button>
            )}

            {/* زر تكبير وتصغير النافذة */}
            <button
              type="button"
              onClick={() => setIsMaximized(!isMaximized)}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
              title={isMaximized ? 'استعادة الحجم الطبيعي' : 'تكبير النافذة'}
            >
              {isMaximized ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>

            {/* زر الإغلاق */}
            <button
              type="button"
              onClick={handleClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition-colors"
              title="إغلاق"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* جسم النافذة */}
        <div className="p-6 overflow-y-auto flex-1">
          {currentView === 'home' ? (
            /* الواجهة الرئيسية - زرين كبيرين */
            <div className="max-w-2xl mx-auto py-6 space-y-6">
              
              <div className="text-center space-y-1">
                <h3 className="text-xl font-black text-white">اختر الإجراء المطلوب</h3>
                <p className="text-xs text-slate-400">توليد تراخيص أو مراجعة العملاء المسجلين</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                
                {/* زر 1: تفعيل جديد */}
                <button
                  type="button"
                  onClick={() => {
                    setGeneratedKey(null);
                    setGeneratedRecord(null);
                    setFormError('');
                    setCurrentView('new');
                  }}
                  className="group p-6 rounded-2xl bg-gradient-to-br from-violet-600/20 via-indigo-500/10 to-slate-800/90 border-2 border-violet-500/40 hover:border-violet-400 hover:shadow-xl hover:shadow-violet-500/15 transition-all text-right flex flex-col justify-between h-52 cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <div className="w-14 h-14 rounded-2xl bg-violet-500/20 border border-violet-500/30 text-violet-300 flex items-center justify-center group-hover:scale-105 transition-transform">
                      <PlusCircle size={30} />
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-violet-500/20 text-violet-200 border border-violet-400/25">
                      فوري
                    </span>
                  </div>
                  <div>
                    <h4 className="text-xl font-black text-white group-hover:text-violet-300 transition-colors flex items-center gap-2">
                      <span>تفعيل جديد</span>
                      <ArrowRight size={18} className="text-violet-400 group-hover:translate-x-[-3px] transition-transform" />
                    </h4>
                    <p className="text-xs text-slate-400 mt-1">
                      توليد مفتاح ترخيص جديد وربطه بجهاز العميل
                    </p>
                  </div>
                </button>

                {/* زر 2: قائمة العملاء */}
                <button
                  type="button"
                  onClick={() => {
                    loadClients();
                    setCurrentView('clients');
                  }}
                  className="group p-6 rounded-2xl bg-gradient-to-br from-cyan-600/20 via-blue-500/10 to-slate-800/90 border-2 border-cyan-500/40 hover:border-cyan-400 hover:shadow-xl hover:shadow-cyan-500/15 transition-all text-right flex flex-col justify-between h-52 cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <div className="w-14 h-14 rounded-2xl bg-cyan-500/20 border border-cyan-500/30 text-cyan-300 flex items-center justify-center group-hover:scale-105 transition-transform">
                      <Users size={30} />
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-500/20 text-cyan-200 border border-cyan-400/25">
                      {clients.length} عميل
                    </span>
                  </div>
                  <div>
                    <h4 className="text-xl font-black text-white group-hover:text-cyan-300 transition-colors flex items-center gap-2">
                      <span>قائمة العملاء</span>
                      <ArrowRight size={18} className="text-cyan-400 group-hover:translate-x-[-3px] transition-transform" />
                    </h4>
                    <p className="text-xs text-slate-400 mt-1">
                      عرض التراخيص وحالتها (ساري أو انتهت المدة)
                    </p>
                  </div>
                </button>

              </div>

              {/* قسم إدارة اشتراك وتفعيل هذا الجهاز */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-850 to-slate-900 border border-slate-700/80 space-y-3 shadow-lg">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Laptop size={18} className="text-rose-400 shrink-0" />
                    <span className="font-bold text-white text-sm">اشتراك وترخيص هذا الجهاز:</span>
                    {currentMachineLicense?.valid ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                        <span>مفعل (اشتراك ساري)</span>
                        {currentMachineLicense.isPerpetual ? ' دائم' : currentMachineLicense.expiresAt ? ` (ينتهي ${new Date(currentMachineLicense.expiresAt).toLocaleDateString('ar-EG')})` : ''}
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-400"></span>
                        <span>غير مفعل (الاشتراك متوقف أو ملغي)</span>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyMid}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-300 text-xs font-semibold self-start sm:self-auto transition-colors flex items-center gap-1"
                  >
                    <Copy size={12} />
                    <span>{copiedMid ? 'تم نسخ المعرف' : 'نسخ المعرف'}</span>
                  </button>
                </div>

                {activateSuccessMsg && (
                  <div className="p-2.5 rounded-xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-200 text-xs font-bold flex items-center gap-2">
                    <CheckCircle size={15} className="text-emerald-400 shrink-0" />
                    <span>{activateSuccessMsg}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {/* زر إلغاء اشتراك هذا الجهاز */}
                  <button
                    type="button"
                    onClick={handleDeactivateCurrentPc}
                    disabled={activatingCurrent || !currentMachineLicense?.valid}
                    className="px-4 py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 hover:text-white font-bold text-xs flex items-center gap-2 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <XCircle size={15} className="text-red-400" />
                    <span>إلغاء اشتراك وتفعيل هذا الجهاز</span>
                  </button>

                  {/* زر تفعيل هذا الجهاز */}
                  <button
                    type="button"
                    onClick={() => {
                      setMachineId(currentMachineId);
                      setClientName('الجهاز الحالي');
                      setGeneratedKey(null);
                      setGeneratedRecord(null);
                      setFormError('');
                      setCurrentView('new');
                    }}
                    className="px-4 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/50 text-rose-300 hover:text-white font-bold text-xs flex items-center gap-2 transition-all cursor-pointer"
                  >
                    <Key size={15} className="text-rose-400" />
                    <span>توليد وتفعيل اشتراك جديد لهذا الجهاز</span>
                  </button>
                </div>
              </div>
            </div>
          ) : currentView === 'new' ? (
            /* شاشة تفعيل جديد */
            <div className="max-w-xl mx-auto space-y-4">
              
              <div className="border-b border-slate-800 pb-3">
                <h3 className="text-lg font-black text-white flex items-center gap-2">
                  <Key className="text-rose-400" size={20} />
                  <span>توليد مفتاح ترخيص جديد</span>
                </h3>
              </div>

              {/* اسم العميل */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <User size={15} className="text-blue-400" />
                  <span>اسم المستخدم / العميل (للتذكر والمراجعة) <span className="text-rose-400">*</span></span>
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="مثال: أحمد محمد - فرع المهندسين"
                  className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-white text-sm font-bold focus:border-blue-400 outline-none transition-all placeholder:text-slate-500"
                />
              </div>

              {/* معرف الجهاز */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <Laptop size={15} className="text-rose-400" />
                    <span>معرف الجهاز (Machine ID) <span className="text-rose-400">*</span></span>
                  </label>
                  <div className="flex items-center gap-2 text-xs">
                    {currentMachineId && (
                      <button
                        type="button"
                        onClick={() => setMachineId(currentMachineId)}
                        className="text-rose-400 hover:text-rose-300 font-bold underline"
                      >
                        معرف هذا الجهاز
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const text = await navigator.clipboard.readText();
                          if (text) setMachineId(text.trim());
                        } catch (e) {
                          console.error(e);
                        }
                      }}
                      className="text-slate-400 hover:text-slate-200"
                    >
                      لصق من الحافظة
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={machineId}
                  onChange={(e) => setMachineId(e.target.value)}
                  placeholder="ألصق معرف جهاز العميل هنا"
                  dir="ltr"
                  className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-rose-300 font-mono text-xs font-bold focus:border-rose-400 outline-none transition-all placeholder:text-slate-500"
                />
              </div>

              {/* اختيار المدة */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-2 flex items-center gap-1.5">
                  <Clock size={15} className="text-blue-400" />
                  <span>مدة الترخيص (من 30 دقيقة حتى طوال الحياة):</span>
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {DURATIONS.map((dur) => (
                    <button
                      key={dur.value}
                      type="button"
                      onClick={() => setSelectedDuration(dur.value)}
                      className={`p-2.5 rounded-xl border text-center transition-colors text-xs font-bold ${
                        selectedDuration === dur.value
                          ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                          : 'bg-slate-800/90 border-slate-700 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {dur.label}
                    </button>
                  ))}
                </div>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/40 text-red-300 text-xs flex items-center gap-2">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* زر التوليد */}
              <button
                type="button"
                onClick={handleOpenPreview}
                className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-sm transition-colors text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Key size={18} />
                <span>معاينة وتوليد مفتاح الترخيص</span>
              </button>

              {/* المفتاح المتولد */}
              {generatedKey && (
                <div className="p-5 rounded-2xl bg-slate-800/90 border-2 border-rose-500/50 shadow-xl space-y-3.5 animate-scale-in">
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-400">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 size={16} /> تم التوليد بنجاح وحفظه في قائمة العملاء
                    </span>
                    <span className="text-slate-300">المدة: {generatedRecord?.durationLabel}</span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-700 font-mono text-xs text-rose-300 break-all select-all leading-relaxed" dir="ltr">
                    {generatedKey}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleCopyKey(generatedKey)}
                      className="flex-1 py-3 bg-rose-500 hover:bg-rose-400 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center gap-2 transition-all shadow-md active:scale-95 cursor-pointer"
                    >
                      {copiedKey ? <Check size={16} /> : <Copy size={16} />}
                      <span>{copiedKey ? 'تم النسخ!' : 'نسخ المفتاح'}</span>
                    </button>

                    {machineId.trim() === currentMachineId && (
                      <button
                        type="button"
                        onClick={() => handleActivateCurrentPc(generatedKey)}
                        disabled={activatingCurrent}
                        className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-colors shadow-xs disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 size={16} />
                        <span>{activatingCurrent ? 'جاري التفعيل...' : 'تفعيل هذا الجهاز فوراً'}</span>
                      </button>
                    )}
                  </div>

                  {activateSuccessMsg && (
                    <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
                      <CheckCircle2 size={16} />
                      <span>{activateSuccessMsg}</span>
                    </div>
                  )}
                </div>
              )}

            </div>
          ) : (
            /* قائمة العملاء - مع عرض ساري (أخضر) أو انتهت المدة (أحمر) */
            <div className="space-y-4">
              
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-lg font-black text-white flex items-center gap-2">
                    <Users className="text-blue-400" size={20} />
                    <span>قائمة العملاء والتراخيص ({clients.length})</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">عرض حالة كل ترخيص مع إمكانية النسخ والحذف</p>
                </div>

                <div className="relative w-full sm:w-60">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="بحث باسم العميل أو المعرف..."
                    className="w-full px-3.5 py-2 ps-8 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs font-bold focus:border-blue-400 outline-none"
                  />
                  <Search size={14} className="absolute start-2.5 top-2.5 text-slate-400" />
                </div>
              </div>

              {filteredClients.length === 0 ? (
                <div className="py-16 text-center text-slate-500 space-y-2">
                  <Users size={44} className="mx-auto opacity-30 text-blue-400" />
                  <p className="text-sm font-bold">لا يوجد عملاء مسجلين حالياً</p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pe-1">
                  {filteredClients.map((client) => {
                    const isPerpetual = !client.expiresAt;
                    const isExpired = client.expiresAt ? Date.now() > Date.parse(client.expiresAt) : false;
                    const isValid = isPerpetual || !isExpired;

                    return (
                      <div
                        key={client.id}
                        className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isValid
                            ? 'bg-slate-800/80 border-slate-700/80 hover:border-blue-500/50'
                            : 'bg-red-950/20 border-red-900/40 hover:border-red-600/50'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="font-black text-white text-sm truncate">{client.clientName}</span>

                            {client.machineId === currentMachineId && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/30 text-blue-300 border border-blue-500/40">
                                هذا الجهاز
                              </span>
                            )}

                            {/* شارة الحالة: ساري (أخضر) أو منتهي/ملغي (أحمر) */}
                            {client.status === 'revoked' ? (
                              <span className="px-3 py-1 rounded-full text-xs font-black bg-rose-500/20 text-rose-300 border border-rose-500/50 flex items-center gap-1.5">
                                <XCircle size={13} className="text-rose-400" />
                                <span>ملغي / مجمد</span>
                                <span className="opacity-80 font-normal">({client.durationLabel})</span>
                              </span>
                            ) : isValid ? (
                              <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-500/20 text-emerald-400 border border-emerald-500/50 flex items-center gap-1.5 shadow-sm shadow-emerald-500/10">
                                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                                <span>ساري</span>
                                <span className="opacity-80 font-normal">({client.durationLabel})</span>
                              </span>
                            ) : (
                              <span className="px-3 py-1 rounded-full text-xs font-black bg-red-500/20 text-red-400 border border-red-500/50 flex items-center gap-1.5 shadow-sm shadow-red-500/10">
                                <span className="w-2 h-2 rounded-full bg-red-400"></span>
                                <span>انتهت المدة</span>
                                <span className="opacity-80 font-normal">({client.durationLabel})</span>
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3 text-xs text-slate-400 font-mono">
                            <span className="truncate" dir="ltr">{client.machineId.substring(0, 24)}...</span>
                            {client.expiresAt && (
                              <span className="font-sans text-[11px] text-rose-300/90">
                                الانتهاء: {new Date(client.expiresAt).toLocaleDateString('ar-EG')}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* أزرار الإجراءات */}
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyKey(client.licenseKey, client.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                              copiedClientId === client.id
                                ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                                : 'bg-violet-500/20 hover:bg-violet-500/30 text-violet-200'
                            }`}
                            title="نسخ مفتاح الترخيص"
                          >
                            {copiedClientId === client.id ? <Check size={14} /> : <Copy size={14} />}
                            <span>{copiedClientId === client.id ? 'تم النسخ!' : 'نسخ المفتاح'}</span>
                          </button>

                          <button type="button" onClick={() => handleToggleClientStatus(client.id)} className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${client.status === "revoked" ? "bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300" : "bg-red-500/20 hover:bg-red-500/30 text-red-300"}`} title={client.status === "revoked" ? "إعادة تفعيل الاشتراك" : "إلغاء الاشتراك"}>{client.status === "revoked" ? <CheckCircle size={14} /> : <XCircle size={14} />}<span>{client.status === "revoked" ? "تفعيل" : "إلغاء"}</span></button>

                          <button
                            type="button"
                            onClick={() => handleDeleteClient(client.id)}
                            className="p-2 rounded-xl bg-slate-700/60 hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition-colors"
                            title="حذف من السجل"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

            </div>
          )}
        </div>

        {/* الشريط السفلي */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <span>باتشر تراخيص فلير وان (Flare One)</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setIsAuthenticated(false)}
              className="text-slate-400 hover:text-red-400 transition-colors"
            >
              تسجيل خروج
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="text-slate-400 hover:text-white transition-colors"
            >
              إغلاق
            </button>
          </div>
        </div>

      </div>

      {/* نافذة التأكيد والمعاينة */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-scale-in" dir="rtl">
          <div className="bg-slate-900 border-2 border-rose-500/50 rounded-2xl p-5 max-w-xs w-full shadow-2xl text-slate-100 space-y-4">
            <div className="text-center">
              <h3 className="text-base font-black text-white">تأكيد توليد المفتاح</h3>
              <p className="text-xs text-slate-400 mt-0.5">يرجى مراجعة البيانات قبل الإصدار</p>
            </div>

            <div className="space-y-2 bg-slate-850 p-3 rounded-xl border border-slate-800 text-xs">
              <div className="flex justify-between py-0.5">
                <span className="text-slate-400">العميل:</span>
                <span className="font-bold text-white">{clientName}</span>
              </div>
              <div className="flex justify-between py-0.5">
                <span className="text-slate-400">المدة:</span>
                <span className="font-bold text-rose-400">
                  {DURATIONS.find(d => d.value === selectedDuration)?.label}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-colors"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmGenerate}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-blue-600 hover:from-rose-400 hover:to-blue-500 text-white font-black text-xs transition-all shadow-md active:scale-95"
              >
                تأكيد التوليد
              </button>
            </div>
          </div>
        </div>
      )}

      {/* نافذة تأكيد إلغاء التفعيل لهذا الجهاز */}
      <ConfirmModal
        isOpen={showDeactivateConfirm}
        title="تأكيد إلغاء تفعيل هذا الجهاز"
        message="هل تريد بالتأكيد إلغاء اشتراك وتفعيل هذا الجهاز؟ سيعود النظام لوضع غير مفعل ولن يمكن الدخول أو استخدامه إلا بعد إدخال ترخيص تفعيل جديد."
        confirmText="نعم، ألغِ التفعيل"
        cancelText="إلغاء"
        variant="danger"
        onConfirm={confirmDeactivateCurrentPc}
        onCancel={() => setShowDeactivateConfirm(false)}
      />

      {/* نافذة تأكيد حذف الترخيص من القائمة */}
      <ConfirmModal
        isOpen={!!clientToDelete}
        title="تأكيد حذف الترخيص"
        message="هل تريد بالتأكيد حذف هذا الترخيص من قائمة عملاء المطور؟"
        confirmText="نعم، احذف الترخيص"
        cancelText="إلغاء"
        variant="danger"
        onConfirm={confirmDeleteClient}
        onCancel={() => setClientToDelete(null)}
      />

    </div>
  );
};
