import React from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import type { NavTab } from '../types';

export interface NavTabItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  badge?: number;
  isCenterAction?: boolean;
}

const SPRING_CAPSULE = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 33,
  mass: 0.74,
};

const EASE_SETTLE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/**
 * Calm, refined Flare One gradients per active tab.
 * Solid high-contrast ember capsules for active states + quiet ambient surface washes.
 */
const TAB_GRADIENT_THEME: Record<
  NavTab | 'pos',
  {
    activeCapsule: string;
    activeDesktopCapsule: string;
    headerAccentLine: string;
    ambientTint: string;
  }
> = {
  pos: {
    activeCapsule:
      'bg-gradient-to-tr from-[#D1410F] via-[#FF5A1F] to-[#FF763F] shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.32),0_8px_22px_-6px_rgba(255,90,31,0.58)]',
    activeDesktopCapsule:
      'bg-gradient-to-l from-[#FF5A1F] via-[#EA4E15] to-[#CC3E0E] dark:from-[#FF652B] dark:via-[#F2531A] dark:to-[#CC3E0E] shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_10px_24px_-10px_rgba(255,90,31,0.55)]',
    headerAccentLine:
      'from-transparent via-[#FF5A1F]/55 to-transparent dark:via-[#FF5A1F]/65',
    ambientTint:
      'from-[#FF5A1F]/[0.05] via-[#EA4E15]/[0.018] to-transparent dark:from-[#FF5A1F]/[0.075] dark:via-[#C2410C]/[0.025] dark:to-transparent',
  },
  dashboard: {
    activeCapsule:
      'bg-gradient-to-tr from-[#CC3F0D] via-[#EA4E15] to-[#FF6A33] shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.28),0_8px_20px_-6px_rgba(234,78,21,0.52)]',
    activeDesktopCapsule:
      'bg-gradient-to-l from-[#E84D15] via-[#DF4712] to-[#C83D0D] dark:from-[#FF5A1F] dark:via-[#E84D15] dark:to-[#CC3E0E] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_10px_24px_-10px_rgba(234,78,21,0.52)]',
    headerAccentLine:
      'from-transparent via-[#FF5A1F]/45 to-transparent dark:via-[#FF5A1F]/55',
    ambientTint:
      'from-[#FF5A1F]/[0.045] via-[#EA4E15]/[0.015] to-transparent dark:from-[#FF5A1F]/[0.07] dark:via-[#C2410C]/[0.02] dark:to-transparent',
  },
  invoices: {
    activeCapsule:
      'bg-gradient-to-tr from-[#C23E0E] via-[#EA4E15] to-[#F97316] shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.28),0_8px_20px_-6px_rgba(234,78,21,0.48)]',
    activeDesktopCapsule:
      'bg-gradient-to-l from-[#E54B14] via-[#DA4511] to-[#BF3A0B] dark:from-[#F96322] dark:via-[#E54B14] dark:to-[#C63C0E] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_10px_24px_-10px_rgba(234,78,21,0.48)]',
    headerAccentLine:
      'from-transparent via-[#EA4E15]/40 to-transparent dark:via-[#F59E0B]/40',
    ambientTint:
      'from-[#EA4E15]/[0.04] via-[#D97706]/[0.015] to-transparent dark:from-[#EA4E15]/[0.065] dark:via-[#B45309]/[0.02] dark:to-transparent',
  },
  stock: {
    activeCapsule:
      'bg-gradient-to-tr from-[#B93B0E] via-[#DF4813] to-[#FF662E] shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.26),0_8px_20px_-6px_rgba(223,72,19,0.48)]',
    activeDesktopCapsule:
      'bg-gradient-to-l from-[#DF4813] via-[#D44110] to-[#B9370B] dark:from-[#F45920] dark:via-[#DF4813] dark:to-[#BE390D] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_10px_24px_-10px_rgba(223,72,19,0.46)]',
    headerAccentLine:
      'from-transparent via-zinc-400/45 dark:via-[#FF5A1F]/40 to-transparent',
    ambientTint:
      'from-zinc-400/[0.045] via-[#FF5A1F]/[0.02] to-transparent dark:from-[#FF5A1F]/[0.055] dark:via-zinc-500/[0.025] dark:to-transparent',
  },
  booking: {
    activeCapsule:
      'bg-gradient-to-tr from-[#D1410F] via-[#FF5A1F] to-[#FF7A45] shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.3),0_8px_22px_-6px_rgba(255,90,31,0.55)]',
    activeDesktopCapsule:
      'bg-gradient-to-l from-[#F2531A] via-[#E54B14] to-[#CC3E0E] dark:from-[#FF652B] dark:via-[#F2531A] dark:to-[#D44110] shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_10px_24px_-10px_rgba(255,90,31,0.54)]',
    headerAccentLine:
      'from-transparent via-[#FF5A1F]/50 to-transparent dark:via-[#FB923C]/50',
    ambientTint:
      'from-[#FF5A1F]/[0.05] via-[#F97316]/[0.02] to-transparent dark:from-[#FF5A1F]/[0.075] dark:via-[#EA580C]/[0.025] dark:to-transparent',
  },
  system: {
    activeCapsule:
      'bg-gradient-to-tr from-[#B4380C] via-[#DC4612] to-[#F76028] shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.26),0_8px_20px_-6px_rgba(220,70,18,0.48)]',
    activeDesktopCapsule:
      'bg-gradient-to-l from-[#DC4612] via-[#CC3E0E] to-[#B0340A] dark:from-[#F2561E] dark:via-[#DC4612] dark:to-[#B8370C] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_10px_24px_-10px_rgba(220,70,18,0.46)]',
    headerAccentLine:
      'from-transparent via-[#C2410C]/45 to-transparent dark:via-[#EA4E15]/45',
    ambientTint:
      'from-[#C2410C]/[0.045] via-zinc-400/[0.015] to-transparent dark:from-[#EA4E15]/[0.06] dark:via-zinc-600/[0.02] dark:to-transparent',
  },
  notifications: {
    activeCapsule:
      'bg-gradient-to-tr from-[#C73C14] via-[#EA4E15] to-[#FF6A33] shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.28),0_8px_20px_-6px_rgba(234,78,21,0.5)]',
    activeDesktopCapsule:
      'bg-gradient-to-l from-[#E84D15] via-[#DC4513] to-[#C23910] dark:from-[#FF5E24] dark:via-[#E84D15] dark:to-[#C63B10] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_10px_24px_-10px_rgba(234,78,21,0.5)]',
    headerAccentLine:
      'from-transparent via-[#FF5A1F]/40 to-transparent dark:via-rose-400/35',
    ambientTint:
      'from-[#FF5A1F]/[0.04] via-rose-500/[0.015] to-transparent dark:from-[#FF5A1F]/[0.065] dark:via-rose-500/[0.02] dark:to-transparent',
  },
  reservations: {
    activeCapsule:
      'bg-gradient-to-tr from-[#059669] via-[#10B981] to-[#34D399] shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.32),0_8px_22px_-6px_rgba(16,185,129,0.58)]',
    activeDesktopCapsule:
      'bg-gradient-to-l from-[#10B981] via-[#059669] to-[#047857] dark:from-[#34D399] dark:via-[#10B981] dark:to-[#059669] shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_10px_24px_-10px_rgba(16,185,129,0.55)]',
    headerAccentLine:
      'from-transparent via-[#10B981]/55 to-transparent dark:via-[#10B981]/65',
    ambientTint:
      'from-emerald-500/[0.05] via-teal-500/[0.02] to-transparent dark:from-emerald-500/[0.08] dark:via-teal-500/[0.03] dark:to-transparent',
  },
};

interface DesktopNavTabsProps {
  items: NavTabItem[];
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
}

export const DesktopNavTabs: React.FC<DesktopNavTabsProps> = ({
  items,
  activeTab,
  onSelect,
}) => {
  const activePalette = TAB_GRADIENT_THEME[activeTab] || TAB_GRADIENT_THEME.dashboard;

  return (
    <LayoutGroup id="flare-desktop-nav-tabs">
      <nav aria-label="القائمة الرئيسية" className="space-y-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <motion.button
              key={item.id}
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={() => onSelect(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`group relative w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl text-sm font-semibold min-h-[46px] transition-colors duration-150 cursor-pointer overflow-hidden ${
                active
                  ? 'text-white'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/90 dark:hover:bg-white/[0.045] hover:text-zinc-950 dark:hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="desktop-sidebar-active-capsule"
                  transition={SPRING_CAPSULE}
                  className={`absolute inset-0 rounded-2xl ${activePalette.activeDesktopCapsule}`}
                />
              )}

              <span className="relative z-10 flex items-center gap-3 min-w-0">
                <motion.span
                  animate={{
                    scale: active ? 1.06 : 1,
                    x: active ? -1 : 0,
                  }}
                  transition={{ duration: 0.18, ease: EASE_SETTLE }}
                  className="inline-flex items-center justify-center shrink-0"
                >
                  <Icon
                    className="w-[18px] h-[18px] shrink-0"
                    strokeWidth={active ? 2.25 : 1.9}
                  />
                </motion.span>
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </span>

              {item.badge !== undefined && (
                <motion.span
                  key={`${item.id}-badge-${item.badge}`}
                  initial={{ scale: 0.85, opacity: 0.6 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.18, ease: EASE_SETTLE }}
                  className={`relative z-10 px-2 py-0.5 rounded-lg text-xs font-bold font-numeric shrink-0 transition-colors ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {item.badge}
                </motion.span>
              )}
            </motion.button>
          );
        })}
      </nav>
    </LayoutGroup>
  );
};

interface MobileNavTabsProps {
  items: NavTabItem[];
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
}

export const MobileNavTabs: React.FC<MobileNavTabsProps> = ({
  items,
  activeTab,
  onSelect,
}) => {
  const activePalette = TAB_GRADIENT_THEME[activeTab] || TAB_GRADIENT_THEME.dashboard;
  const gridColsClass =
    items.length === 6
      ? 'grid-cols-6'
      : items.length === 5
        ? 'grid-cols-5'
        : items.length === 4
          ? 'grid-cols-4'
          : 'grid-cols-3';

  return (
    <LayoutGroup id="flare-mobile-nav-tabs">
      <nav
        aria-label="شريط التنقل السفلي"
        className="lg:hidden fixed bottom-3 inset-x-3 z-30 max-w-md mx-auto rounded-[26px] bg-white/92 dark:bg-[#0C0F15]/92 backdrop-blur-2xl ring-1 ring-zinc-950/[0.07] dark:ring-white/[0.09] shadow-[0_14px_34px_-8px_rgba(0,0,0,0.16)] dark:shadow-[0_18px_44px_-8px_rgba(0,0,0,0.72)] p-1.5"
      >
        <div className={`grid gap-1 ${gridColsClass} items-end`}>
          {items.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;

            // زر الحجز المميز في المنتصف ومرتفع قليلاً عن باقي الأزرار (باللون الأخضر الزمردي الفاخر)
            if (item.isCenterAction) {
              return (
                <div key={item.id} className="relative flex flex-col items-center justify-center shrink-0 -translate-y-4 z-20">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.90 }}
                    whileHover={{ scale: 1.08 }}
                    onClick={() => onSelect(item.id)}
                    aria-label={item.label}
                    title={item.label}
                    className={`relative w-13 h-13 sm:w-14 sm:h-14 rounded-full flex items-center justify-center cursor-pointer select-none transition-all duration-300 ring-4 ring-white dark:ring-[#0C0F15] shadow-[0_10px_25px_-3px_rgba(16,185,129,0.65),0_4px_10px_rgba(0,0,0,0.3)] ${
                      active
                        ? 'bg-gradient-to-tr from-emerald-600 via-emerald-500 to-teal-400 text-white scale-105'
                        : 'bg-gradient-to-tr from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-teal-400 text-white hover:brightness-110'
                    }`}
                  >
                    <Icon className="w-7 h-7 text-white stroke-[2.8] transition-transform duration-200" />
                    {item.badge !== undefined && (
                      <span className="absolute -top-1 -right-1 min-w-[18px] h-4 px-1 rounded-full text-[10px] font-black font-numeric bg-white text-emerald-600 ring-2 ring-emerald-500 flex items-center justify-center">
                        {item.badge > 9 ? '9+' : item.badge}
                      </span>
                    )}
                  </motion.button>
                </div>
              );
            }

            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scale: 0.93 }}
                onClick={() => onSelect(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-2 px-1 rounded-[20px] min-h-[52px] transition-colors duration-150 cursor-pointer select-none ${
                  active
                    ? 'text-white'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-tab-active-capsule"
                    transition={SPRING_CAPSULE}
                    className={`absolute inset-0 rounded-[20px] ${activePalette.activeCapsule}`}
                  />
                )}

                <motion.span
                  animate={{
                    y: active ? -1 : 0,
                    scale: active ? 1.07 : 1,
                  }}
                  transition={{ type: 'spring', stiffness: 460, damping: 26 }}
                  className="relative z-10"
                >
                  <Icon
                    className="w-[19px] h-[19px]"
                    strokeWidth={active ? 2.3 : 1.85}
                  />
                  {item.badge !== undefined && (
                    <span
                      className={`absolute -top-1.5 -left-2.5 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold font-numeric flex items-center justify-center ring-2 ${
                        active
                          ? 'bg-white text-[#EA4E15] ring-[#EA4E15]'
                          : 'bg-rose-500 text-white ring-white dark:ring-[#0C0F15]'
                      }`}
                    >
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  )}
                </motion.span>

                <span
                  className={`relative z-10 text-[10.5px] leading-tight truncate max-w-full whitespace-nowrap transition-opacity duration-150 ${
                    active ? 'font-bold opacity-100' : 'font-medium opacity-80'
                  }`}
                >
                  {item.label}
                </span>
              </motion.button>
            );
          })}
        </div>
      </nav>
    </LayoutGroup>
  );
};

interface NavTabHeaderTitleProps {
  activeTab: NavTab;
  title: string;
}

export const NavTabHeaderTitle: React.FC<NavTabHeaderTitleProps> = ({
  activeTab,
  title,
}) => {
  return (
    <div className="relative overflow-hidden min-w-0">
      <AnimatePresence mode="wait" initial={false}>
        <motion.h1
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -5 }}
          transition={{ duration: 0.16, ease: EASE_SETTLE }}
          className="font-display text-base lg:text-lg font-bold text-zinc-950 dark:text-white truncate whitespace-nowrap"
        >
          {title}
        </motion.h1>
      </AnimatePresence>
    </div>
  );
};

interface NavTabHeaderAccentProps {
  activeTab: NavTab;
}

export const NavTabHeaderAccent: React.FC<NavTabHeaderAccentProps> = ({ activeTab }) => {
  const palette = TAB_GRADIENT_THEME[activeTab] || TAB_GRADIENT_THEME.dashboard;
  return (
    <motion.div
      key={`header-accent-${activeTab}`}
      initial={{ opacity: 0.25 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] bg-gradient-to-r ${palette.headerAccentLine}`}
    />
  );
};

interface NavTabTransitionStageProps {
  activeTab: NavTab;
  direction: number;
  children: React.ReactNode;
}

const panelVariants = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? -16 : 16,
    y: 4,
  }),
  center: {
    opacity: 1,
    x: 0,
    y: 0,
    transition: {
      duration: 0.2,
      ease: EASE_SETTLE,
    },
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? 12 : -12,
    y: -3,
    transition: {
      duration: 0.13,
      ease: [0.4, 0, 1, 1] as [number, number, number, number],
    },
  }),
};

export const NavTabTransitionStage: React.FC<NavTabTransitionStageProps> = ({
  activeTab,
  direction,
  children,
}) => {
  const palette = TAB_GRADIENT_THEME[activeTab] || TAB_GRADIENT_THEME.dashboard;

  return (
    <div className="relative flex-1 flex flex-col">
      {/* Calm brand ambient surface wash that smoothly adapts per active tab */}
      <motion.div
        key={`ambient-${activeTab}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.38, ease: 'easeOut' }}
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-44 bg-gradient-to-b ${palette.ambientTint}`}
      />

      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-28 lg:pb-8">
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={activeTab}
            custom={direction}
            variants={panelVariants}
            initial="enter"
            animate="center"
            exit="exit"
            className="will-change-transform"
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
};
