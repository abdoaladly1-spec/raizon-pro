import React, { useState } from 'react';
import { Download, Share, PlusSquare, WifiOff, X, Smartphone, MoreVertical } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#FF5A1F]/35 bg-[#FF5A1F]/12 text-[#EA4E15] dark:text-[#FF5A1F] hover:bg-[#FF5A1F]/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3 py-2 text-xs font-bold min-h-[38px]' : 'w-full px-4 py-2.5 text-sm font-bold min-h-[44px]'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>تثبيت تطبيق أندرويد</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuideModal(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#0B0D11] text-zinc-800 dark:text-zinc-200 hover:border-[#FF5A1F]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3 py-2 text-xs font-semibold min-h-[38px]' : 'w-full px-4 py-2.5 text-sm font-semibold min-h-[44px]'
        }`}
      >
        <Smartphone className="w-4 h-4 text-[#FF5A1F] shrink-0" />
        <span>{isIOS ? 'تثبيت على الآيفون (ويب)' : 'تطبيق أندرويد / آيفون'}</span>
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0B0D11] border border-zinc-200 dark:border-white/[0.1] p-6 shadow-2xl text-right space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-zinc-950 dark:text-white">
                تثبيت <span dir="ltr" className="font-numeric">Flare One</span> على موبايلك
              </h3>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                aria-label="اقفل"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Android Instructions */}
              <div className="rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200/80 dark:border-white/[0.07] p-4 space-y-2.5">
                <p className="text-xs font-bold text-[#EA4E15] dark:text-[#FF5A1F]">
                  على موبايلات أندرويد (تطبيق كامل)
                </p>
                <ol className="space-y-2 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  <li className="flex items-start gap-2">
                    <span className="font-numeric font-bold text-[#FF5A1F]">1.</span>
                    <span>
                      افتح الموقع من متصفح <strong>Chrome</strong> واضغط على القائمة{' '}
                      <MoreVertical className="w-3.5 h-3.5 inline text-[#FF5A1F]" /> في الأعلى.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-numeric font-bold text-[#FF5A1F]">2.</span>
                    <span>
                      اختار <strong>تثبيت التطبيق (Install App)</strong> وهيتثبت كتطبيق أندرويد مستقل بأيقونة كاملة.
                    </span>
                  </li>
                </ol>
              </div>

              {/* iPhone Instructions */}
              <div className="rounded-xl bg-zinc-50 dark:bg-[#080A0E] border border-zinc-200/80 dark:border-white/[0.07] p-4 space-y-2.5">
                <p className="text-xs font-bold text-zinc-900 dark:text-white">
                  على الآيفون (تطبيق ويب عبر Safari بدون جهاز ماك)
                </p>
                <ol className="space-y-2 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  <li className="flex items-start gap-2">
                    <span className="font-numeric font-bold text-[#FF5A1F]">1.</span>
                    <span>
                      اضغط على زرار <strong>المشاركة (Share)</strong>{' '}
                      <Share className="w-3.5 h-3.5 inline text-[#FF5A1F]" /> تحت في متصفح Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-numeric font-bold text-[#FF5A1F]">2.</span>
                    <span>
                      اختار <strong>إضافة إلى الشاشة الرئيسية</strong>{' '}
                      <PlusSquare className="w-3.5 h-3.5 inline text-[#FF5A1F]" /> وهيشتغل بشاشة كاملة زي التطبيقات.
                    </span>
                  </li>
                </ol>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#FF5A1F] hover:bg-[#EA4E15] text-white text-sm font-bold transition-colors cursor-pointer"
            >
              فهمت
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-24 lg:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-50 dark:bg-amber-950/90 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200 shadow-lg">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>مفيش نت دلوقتي — شغالين بالبيانات المحفوظة على جهازك</span>
    </div>
  );
};
