import React, { useEffect } from 'react';
import {
  LayoutGroup,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';

export const POS_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const POS_SPRING = {
  type: 'spring' as const,
  stiffness: 430,
  damping: 34,
  mass: 0.76,
};

interface AnimatedNumberProps {
  value: number;
  className?: string;
}

/**
 * Tactile rolling tabular counter for POS revenue, drawer totals, and KPI counts.
 * Settles smoothly on period switches and respects prefers-reduced-motion.
 */
export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({ value, className }) => {
  const prefersReduced = useReducedMotion();
  const safeVal = Number.isFinite(value) ? value : 0;
  const mv = useMotionValue(safeVal);
  const spring = useSpring(mv, { stiffness: 180, damping: 26, mass: 0.65 });
  const formatted = useTransform(spring, (latest) =>
    Math.round(latest).toLocaleString('en-US'),
  );

  useEffect(() => {
    if (prefersReduced) {
      mv.jump(safeVal);
    } else {
      mv.set(safeVal);
    }
  }, [safeVal, prefersReduced, mv]);

  if (prefersReduced) {
    return <span className={className}>{Math.round(safeVal).toLocaleString('en-US')}</span>;
  }

  return <motion.span className={className}>{formatted}</motion.span>;
};

export interface SegmentedTabOption<T extends string> {
  key: T;
  label: string;
  count?: number;
}

interface PosSegmentedTabsProps<T extends string> {
  id: string;
  options: ReadonlyArray<SegmentedTabOption<T>>;
  value: T;
  onChange: (next: T) => void;
  className?: string;
}

/**
 * Refined, spring-animated segmented control for POS filters & time windows.
 */
export function PosSegmentedTabs<T extends string>({
  id,
  options,
  value,
  onChange,
  className = '',
}: PosSegmentedTabsProps<T>) {
  return (
    <LayoutGroup id={id}>
      <div
        role="tablist"
        className={`inline-flex items-center gap-0.5 p-1 rounded-xl bg-zinc-100/90 dark:bg-[#0D1017] border border-zinc-200/90 dark:border-white/[0.08] overflow-x-auto no-scrollbar ${className}`}
      >
        {options.map((opt) => {
          const active = value === opt.key;
          return (
            <motion.button
              key={opt.key}
              type="button"
              role="tab"
              aria-selected={active}
              whileTap={{ scale: 0.97 }}
              onClick={() => onChange(opt.key)}
              className={`relative px-3.5 py-1.5 min-h-[36px] rounded-lg text-xs font-bold transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                active
                  ? 'text-white'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
              }`}
            >
              {active && (
                <motion.span
                  layoutId={`${id}-pill`}
                  transition={POS_SPRING}
                  className="absolute inset-0 rounded-lg bg-gradient-to-l from-zinc-950 via-zinc-900 to-zinc-800 dark:from-[#E84D15] dark:via-[#DF4712] dark:to-[#C83D0D] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_4px_12px_-4px_rgba(0,0,0,0.35)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_6px_16px_-6px_rgba(234,78,21,0.5)]"
                />
              )}
              <span className="relative z-10">{opt.label}</span>
              {typeof opt.count === 'number' && opt.count > 0 && (
                <span
                  className={`relative z-10 font-numeric text-[10.5px] leading-none px-1.5 py-0.5 rounded-md ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-zinc-200/80 dark:bg-white/[0.08] text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {opt.count}
                </span>
              )}
            </motion.button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}
