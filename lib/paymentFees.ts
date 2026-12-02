import type { EnabledPaymentMethods, PaymentFeeTier } from '../types';

export const DEFAULT_ENABLED_PAYMENT_METHODS: EnabledPaymentMethods = {
  cash: true,
  card: true,
  wallet: true,
  credit: true,
};

export const DEFAULT_PAYMENT_FEE_TIERS: PaymentFeeTier[] = [
  { id: 'tier_lt_500', minAmount: 0, maxAmount: 499.99, fee: 5 },
  { id: 'tier_500_1000', minAmount: 500, maxAmount: 1000, fee: 10 },
  { id: 'tier_1001_1500', minAmount: 1000.01, maxAmount: 1500, fee: 15 },
];

export const DEFAULT_EXTRA_STEP_AMOUNT = 500;
export const DEFAULT_EXTRA_STEP_VALUE = 5;
export const DEFAULT_FEE_PER_1000 = 10;

/**
 * يحسب الرسوم تلقائياً بناءً على قيمة الرسوم لكل 1000 ج.م:
 * - أقل من 500: نصف الرسوم (مثال 5 ج.م عند 10/1000)
 * - من 500 إلى 1000 بالضبط: الرسوم كاملة (مثال 10 ج.م)
 * - أعلى من 1000: يضاف نصف الرسوم لكل 500 ج.م إضافية (مثال 15 ج.م عند 1200، 20 ج.م عند 2000)
 */
export const calculateFeeByPer1000 = (amount: number, feePer1000: number = DEFAULT_FEE_PER_1000): number => {
  const val = Number(amount) || 0;
  const f1000 = Math.max(0, Number(feePer1000) || 0);
  if (val <= 0 || f1000 <= 0) return 0;

  const halfFee = Math.round((f1000 / 2) * 100) / 100;
  if (val < 500) return halfFee;
  if (val <= 1000) return f1000;
  const extraSteps = Math.ceil((val - 1000) / 500);
  return Math.round((f1000 + extraSteps * halfFee) * 100) / 100;
};

/**
 * يحسب الرسوم المطبقة على مبلغ معين بناءً على شرائح الرسوم المحددة.
 * - أقل من 500: 5 ج.م
 * - من 500 حتى 1000 بالضبط: 10 ج.م
 * - أعلى من 1000 حتى 1500: 15 ج.م
 * - وللمبالغ الأعلى من آخر شريحة: يضاف extraStepValue لكل extraStepAmount
 */
export const calculateTieredFee = (
  amount: number,
  tiers: PaymentFeeTier[] = DEFAULT_PAYMENT_FEE_TIERS,
  extraStepAmount: number = DEFAULT_EXTRA_STEP_AMOUNT,
  extraStepValue: number = DEFAULT_EXTRA_STEP_VALUE
): number => {
  const val = Number(amount) || 0;
  if (val <= 0) return 0;

  const sorted = [...(tiers && tiers.length > 0 ? tiers : DEFAULT_PAYMENT_FEE_TIERS)].sort(
    (a, b) => a.minAmount - b.minAmount
  );

  for (const tier of sorted) {
    const minOk = val >= tier.minAmount;
    const maxOk = tier.maxAmount === null || tier.maxAmount === undefined || val <= tier.maxAmount;
    if (minOk && maxOk) {
      return Math.max(0, Number(tier.fee) || 0);
    }
  }

  const last = sorted[sorted.length - 1];
  if (last && last.maxAmount !== null && last.maxAmount !== undefined && val > last.maxAmount) {
    const stepAmt = Math.max(1, Number(extraStepAmount) || DEFAULT_EXTRA_STEP_AMOUNT);
    const stepFee = Math.max(0, Number(extraStepValue) || DEFAULT_EXTRA_STEP_VALUE);
    const extraSteps = Math.ceil((val - last.maxAmount) / stepAmt);
    return Math.max(0, (Number(last.fee) || 0) + extraSteps * stepFee);
  }

  return 0;
};
