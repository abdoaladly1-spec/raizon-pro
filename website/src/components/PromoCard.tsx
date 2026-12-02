import React, { useState } from 'react';
import { Megaphone, Tag, CalendarClock, ImageOff } from 'lucide-react';
import type { PromoItem } from '../types';
import { isSafeExternalImageUrl } from '../lib/security';
import { formatAppointmentDate } from '../lib/formatters';

interface PromoCardProps {
  item: PromoItem;
  compact?: boolean;
  onActionClick?: () => void;
  actionLabel?: string;
}

export const PromoCard: React.FC<PromoCardProps> = ({
  item,
  compact = false,
  onActionClick,
  actionLabel,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const validImgUrl =
    !imgFailed && item.imageUrl && isSafeExternalImageUrl(item.imageUrl) ? item.imageUrl : null;
  const isOffer = item.kind === 'offer';

  return (
    <article className="group rounded-2xl overflow-hidden bg-white dark:bg-[#0B0D11] border border-zinc-200/90 dark:border-white/[0.08] hover:border-[#FF5A1F]/40 transition-colors flex flex-col">
      {validImgUrl ? (
        <div className={`relative w-full overflow-hidden bg-zinc-950 ${compact ? 'h-40' : 'h-48 sm:h-52'}`}>
          <img
            src={validImgUrl}
            alt={item.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
          />
          <div className="absolute top-3 right-3 flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold backdrop-blur-md ${
                isOffer
                  ? 'bg-[#FF5A1F] text-white'
                  : 'bg-zinc-950/80 text-white border border-white/15'
              }`}
            >
              {isOffer ? <Tag className="w-3 h-3" /> : <Megaphone className="w-3 h-3" />}
              <span>{isOffer ? 'عرض خاص' : 'إعلان وتنبيه'}</span>
            </span>
            {item.badge && (
              <span className="px-2.5 py-1 rounded-lg bg-white/95 text-zinc-950 text-[11px] font-extrabold font-numeric shadow-xs">
                {item.badge}
              </span>
            )}
          </div>
        </div>
      ) : (
        item.imageUrl &&
        imgFailed && (
          <div className="h-28 w-full bg-zinc-100 dark:bg-[#10131A] border-b border-zinc-200/70 dark:border-white/[0.06] flex items-center justify-center gap-2 text-xs text-zinc-400">
            <ImageOff className="w-4 h-4" />
            <span>تعذر تحميل الصورة من الرابط</span>
          </div>
        )
      )}

      <div className="p-5 flex-1 flex flex-col justify-between gap-4 text-right">
        <div className="space-y-2">
          {!validImgUrl && (
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                  isOffer
                    ? 'bg-[#FF5A1F]/12 text-[#EA4E15] dark:text-[#FF5A1F]'
                    : 'bg-sky-500/12 text-sky-700 dark:text-sky-400'
                }`}
              >
                {isOffer ? <Tag className="w-3 h-3" /> : <Megaphone className="w-3 h-3" />}
                <span>{isOffer ? 'عرض خاص' : 'إعلان وتنبيه'}</span>
              </span>
              {item.badge && (
                <span className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-white/[0.06] text-zinc-900 dark:text-zinc-100 text-[11px] font-bold font-numeric">
                  {item.badge}
                </span>
              )}
            </div>
          )}

          <h3 className="font-display text-base sm:text-lg font-bold text-zinc-950 dark:text-white leading-snug">
            {item.title}
          </h3>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed whitespace-pre-line">
            {item.body}
          </p>
        </div>

        <div className="pt-3 border-t border-zinc-100 dark:border-white/[0.06] flex items-center justify-between gap-3">
          {item.expiresAt ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              <CalendarClock className="w-3.5 h-3.5 text-[#FF5A1F] shrink-0" />
              <span>ساري حتى {formatAppointmentDate(item.expiresAt)}</span>
            </span>
          ) : (
            <span className="text-[11px] text-zinc-400">منشور عبر Flare One</span>
          )}

          {onActionClick && (
            <button
              type="button"
              onClick={onActionClick}
              className="px-3.5 py-1.5 rounded-lg bg-[#FF5A1F] hover:bg-[#EA4E15] text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
            >
              {actionLabel || 'احجز الآن'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
};
