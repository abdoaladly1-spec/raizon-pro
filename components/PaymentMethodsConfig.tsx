import React from 'react';
import { EnabledPaymentMethods, PaymentFeeTier } from '../types';
import {
  DEFAULT_ENABLED_PAYMENT_METHODS,
  DEFAULT_PAYMENT_FEE_TIERS,
  DEFAULT_EXTRA_STEP_AMOUNT,
  DEFAULT_EXTRA_STEP_VALUE,
  DEFAULT_FEE_PER_1000,
  calculateFeeByPer1000,
} from '../lib/paymentFees';
import { Banknote, CreditCard, Smartphone, FileText, Check, Shield } from './Icons';

interface PaymentMethodsConfigProps {
  enabledMethods: EnabledPaymentMethods;
  feeMode: 'none' | 'tiered';
  depositTiers?: PaymentFeeTier[];
  withdrawalTiers?: PaymentFeeTier[];
  depositFeePer1000?: number;
  withdrawalFeePer1000?: number;
  extraStepAmount?: number;
  extraStepValue?: number;
  onChange: (next: {
    enabledPaymentMethods: EnabledPaymentMethods;
    paymentFeeMode: 'none' | 'tiered';
    depositFeeTiers: PaymentFeeTier[];
    withdrawalFeeTiers: PaymentFeeTier[];
    depositFeePer1000: number;
    withdrawalFeePer1000: number;
    extraFeeStepAmount: number;
    extraFeeStepValue: number;
  }) => void;
  compact?: boolean;
}

export const PaymentMethodsConfig: React.FC<PaymentMethodsConfigProps> = ({
  enabledMethods,
  feeMode,
  depositTiers,
  withdrawalTiers,
  depositFeePer1000 = DEFAULT_FEE_PER_1000,
  withdrawalFeePer1000 = DEFAULT_FEE_PER_1000,
  extraStepAmount = DEFAULT_EXTRA_STEP_AMOUNT,
  extraStepValue = DEFAULT_EXTRA_STEP_VALUE,
  onChange,
  compact = false,
}) => {
  const safeMethods = enabledMethods || DEFAULT_ENABLED_PAYMENT_METHODS;
  const safeDeposit = depositTiers && depositTiers.length > 0 ? depositTiers : DEFAULT_PAYMENT_FEE_TIERS;
  const safeWithdrawal = withdrawalTiers && withdrawalTiers.length > 0 ? withdrawalTiers : DEFAULT_PAYMENT_FEE_TIERS;

  const emit = (patch: Partial<{
    enabledPaymentMethods: EnabledPaymentMethods;
    paymentFeeMode: 'none' | 'tiered';
    depositFeePer1000: number;
    withdrawalFeePer1000: number;
  }>) => {
    onChange({
      enabledPaymentMethods: patch.enabledPaymentMethods ?? safeMethods,
      paymentFeeMode: patch.paymentFeeMode ?? feeMode,
      depositFeeTiers: safeDeposit,
      withdrawalFeeTiers: safeWithdrawal,
      depositFeePer1000: patch.depositFeePer1000 ?? depositFeePer1000,
      withdrawalFeePer1000: patch.withdrawalFeePer1000 ?? withdrawalFeePer1000,
      extraFeeStepAmount: extraStepAmount,
      extraFeeStepValue: extraStepValue,
    });
  };

  const toggleMethod = (key: keyof EnabledPaymentMethods) => {
    const next = { ...safeMethods, [key]: !safeMethods[key] };
    if (!next.cash && !next.card && !next.wallet && !next.credit) {
      return;
    }
    emit({ enabledPaymentMethods: next });
  };

  const methodCards: Array<{
    key: keyof EnabledPaymentMethods;
    label: string;
    desc: string;
    icon: React.ReactNode;
  }> = [
    { key: 'cash', label: 'نقدي (كاش)', desc: 'الدفع النقدي بالدرج', icon: <Banknote size={18} /> },
    { key: 'card', label: 'إنستاباي / بنكي', desc: 'تحويل بنكي أو إنستاباي', icon: <CreditCard size={18} /> },
    { key: 'wallet', label: 'محفظة إلكترونية', desc: 'فودافون / اتصالات / وي', icon: <Smartphone size={18} /> },
    { key: 'credit', label: 'على الحساب (آجل)', desc: 'تسجيل مديونية للعميل', icon: <FileText size={18} /> },
  ];

  return (
    <div className="space-y-4" dir="rtl">
      {/* 1. تحديد وسائل الدفع المتاحة */}
      <div>
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
          وسائل الدفع المتاحة في شاشة البيع
        </label>
        <div className={`grid grid-cols-2 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-4'} gap-2.5`}>
          {methodCards.map((m) => {
            const active = Boolean(safeMethods[m.key]);
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => toggleMethod(m.key)}
                className={`flex items-center gap-2.5 p-3 rounded-2xl border-2 transition-all cursor-pointer text-right ${
                  active
                    ? 'border-primary-500 bg-primary-500/10 shadow-xs'
                    : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/70 opacity-70 hover:opacity-100'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    active
                      ? 'bg-primary-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300'
                  }`}
                >
                  {m.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-black text-slate-800 dark:text-slate-100 truncate">
                    {m.label}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {m.desc}
                  </div>
                </div>
                {active && <Check size={15} className="text-primary-500 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. نظام الرسوم (بدون رسوم / برسوم لكل 1000) */}
      <div className="pt-3 border-t border-slate-200/70 dark:border-slate-700/60">
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
          نظام رسوم السحب والإيداع والفواتير (الكاش / إنستاباي)
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => emit({ paymentFeeMode: 'none' })}
            className={`flex items-center gap-3 p-3 rounded-2xl border-2 transition-all cursor-pointer text-right ${
              feeMode === 'none'
                ? 'border-primary-500 bg-primary-500/10 shadow-xs'
                : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/70'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                feeMode === 'none' ? 'bg-primary-600 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-500'
              }`}
            >
              <Shield size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-black text-slate-800 dark:text-slate-100">بدون رسوم</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                تحصيل مبلغ الفاتورة والسحب والإيداع بدون أي رسوم
              </div>
            </div>
            {feeMode === 'none' && <Check size={16} className="text-primary-500 shrink-0" />}
          </button>

          <button
            type="button"
            onClick={() => emit({ paymentFeeMode: 'tiered' })}
            className={`flex items-center gap-3 p-3 rounded-2xl border-2 transition-all cursor-pointer text-right ${
              feeMode === 'tiered'
                ? 'border-primary-500 bg-primary-500/10 shadow-xs'
                : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/70'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                feeMode === 'tiered' ? 'bg-primary-600 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-500'
              }`}
            >
              <Banknote size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-black text-slate-800 dark:text-slate-100">تفعيل الرسوم (لكل 1000 ج.م)</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                تحديد قيمة الرسوم لكل 1000 ج.م وتطبيقها تلقائياً
              </div>
            </div>
            {feeMode === 'tiered' && <Check size={16} className="text-primary-500 shrink-0" />}
          </button>
        </div>
      </div>

      {/* 3. حقول تحديد الرسوم لكل 1000 (بدون جدول) */}
      {feeMode === 'tiered' && (
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                رسوم الإيداع والدفع (لكل 1000 ج.م)
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={depositFeePer1000}
                  onChange={(e) => emit({ depositFeePer1000: Math.max(0, parseFloat(e.target.value) || 0) })}
                  className="w-full px-3.5 py-2 rounded-xl border border-primary-500/40 bg-slate-50 dark:bg-slate-900 text-sm font-black font-mono text-primary-600 dark:text-primary-400 outline-none focus:border-primary-500"
                  placeholder="10"
                />
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  ج.م / 1000
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                رسوم السحب (لكل 1000 ج.م)
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={withdrawalFeePer1000}
                  onChange={(e) => emit({ withdrawalFeePer1000: Math.max(0, parseFloat(e.target.value) || 0) })}
                  className="w-full px-3.5 py-2 rounded-xl border border-rose-500/40 bg-slate-50 dark:bg-slate-900 text-sm font-black font-mono text-rose-600 dark:text-rose-400 outline-none focus:border-rose-500"
                  placeholder="10"
                />
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  ج.م / 1000
                </span>
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-primary-500/10 border border-primary-500/20 text-[11px] font-bold text-primary-700 dark:text-primary-300 flex flex-wrap gap-x-4 gap-y-1">
            <span>تطبيق الإيداع/الدفع:</span>
            <span>أقل من 500 ← {calculateFeeByPer1000(400, depositFeePer1000)} ج.م</span>
            <span>من 500 إلى 1000 ← {calculateFeeByPer1000(1000, depositFeePer1000)} ج.م</span>
            <span>أعلى من 1000 (مثل 1200) ← {calculateFeeByPer1000(1200, depositFeePer1000)} ج.م</span>
            <span>2000 ← {calculateFeeByPer1000(2000, depositFeePer1000)} ج.م</span>
          </div>
        </div>
      )}
    </div>
  );
};
