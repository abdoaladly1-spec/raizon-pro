import React from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, Check, X, ArrowRight, Shield } from './Icons';
import { APP_VERSION_TAG } from '../lib/appVersion';

interface WhatsNewModalProps {
  isOpen: boolean;
  version?: string;
  releaseName?: string;
  releaseNotes?: string;
  onClose: () => void;
}

export const WhatsNewModal: React.FC<WhatsNewModalProps> = ({
  isOpen,
  version = APP_VERSION_TAG,
  releaseName,
  releaseNotes,
  onClose
}) => {
  if (!isOpen) return null;

  // Default highlights if release notes are empty or brief
  const defaultFeatures = [
    { title: 'سجل الديون والعملاء الآجل', desc: 'متابعة شاملة للمديونيات وسندات القبض وكشوف الحساب التفصيلية.' },
    { title: 'طرق دفع حديثة والخزينة اللحظية', desc: 'دعم إنستا باي والمحافظ الإلكترونية مع شريط أرصدة الخزينة الحية.' },
    { title: 'نظام عمولات ونسب الموظفين', desc: 'حساب دقيق لنسبة الموظف لكل عميل أو خدمة وتعديلها بسهولة.' },
    { title: 'تحسينات التصميم والخطوط العربية', desc: 'خط عربي حديث وواجهات داكنة فائقة التباين والوضوح والسرعة.' },
  ];

  const modalContent = (
    <div className="fixed inset-0 z-[99999] w-screen h-screen flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in font-sans select-none" dir="rtl">
      <div 
        className="relative w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0f1420] shadow-2xl overflow-hidden text-slate-100 animate-scale-in"
      >
        {/* Header */}
        <div className="p-6 pb-4 text-center relative">
          <div className="w-12 h-12 rounded-2xl bg-blue-500/15 border border-blue-500/30 text-blue-400 mx-auto flex items-center justify-center mb-3">
            <Shield size={24} className="text-blue-400" />
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold mb-2">
            <Check size={14} />
            <span>تم التحديث بنجاح!</span>
          </div>

          <h3 className="text-xl font-black text-white">
            {releaseName || `ما الجديد في الإصدار ${version}`}
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            تمت ترقية نظام فلير وان (Flare One) بنجاح بأحدث الميزات والأمان
          </p>
        </div>

        {/* Features List */}
        <div className="px-6 py-2">
          <div className="p-4 rounded-xl bg-slate-900/80 border border-white/5 space-y-3 max-h-60 overflow-y-auto">
            {releaseNotes ? (
              <div className="text-xs text-slate-300 whitespace-pre-wrap leading-relaxed font-sans">
                {releaseNotes}
              </div>
            ) : (
              defaultFeatures.map((item, idx) => (
                <div key={idx} className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-lg bg-blue-500/20 text-blue-300 flex items-center justify-center shrink-0 text-xs font-bold mt-0.5">
                    <Check size={12} />
                  </span>
                  <div>
                    <h5 className="text-xs font-bold text-white">{item.title}</h5>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Action Button */}
        <div className="p-6 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-sm shadow-xs flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
          >
            <span>رائع! بدء الاستخدام</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
