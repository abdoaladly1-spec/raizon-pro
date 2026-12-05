import React, { useState, useEffect } from 'react';

/**
 * AnimatedBackground — مجموعة الخلفيات الاحترافية الحيوية (Flare One)
 * 
 * الميزات:
 * 1. خمسة تصاميم احترافية عالمية (Emerald, Aurora, Sunset, Tech Grid, Minimal)
 * 2. أداء فائق 100% تسريع عتادي GPU بدون Canvas ثقيل
 * 3. حركة سلسة وهادئة جداً غير مشتتة تعطي إحساساً بالفخامة
 * 4. دعم كامل للوضعين الداكن (Dark) والفاتح (Light)
 */

export type BackgroundStyle = 'emerald' | 'aurora' | 'sunset' | 'tech_grid' | 'minimal' | 'login' | 'default';

interface AnimatedBackgroundProps {
  isDark?: boolean;
  variant?: BackgroundStyle;
  className?: string;
}

export const AnimatedBackground: React.FC<AnimatedBackgroundProps> = ({ 
  isDark = true, 
  variant = 'default',
  className = ''
}) => {
  // استرجاع النمط المفضل للمستخدم إن وُجد
  const [activeStyle, setActiveStyle] = useState<string>(() => {
    if (variant && variant !== 'default' && variant !== 'login') return variant;
    try {
      return localStorage.getItem('raizon_background_style') || 'emerald';
    } catch {
      return 'emerald';
    }
  });

  useEffect(() => {
    if (variant && variant !== 'default' && variant !== 'login') {
      setActiveStyle(variant);
    } else {
      const syncStyle = () => {
        try {
          const s = localStorage.getItem('raizon_background_style') || 'emerald';
          setActiveStyle(s);
        } catch {}
      };
      window.addEventListener('storage', syncStyle);
      return () => window.removeEventListener('storage', syncStyle);
    }
  }, [variant]);

  return (
    <div 
      className={`fixed inset-0 pointer-events-none -z-10 overflow-hidden select-none transition-colors duration-700 ${className}`}
      aria-hidden="true"
    >
      <style>{`
        /* ═════════════════════════════════════════════════════════════════
           Flare One — Signature Multi-Style Background Engine (CSS/GPU)
           ═════════════════════════════════════════════════════════════════ */

        .rz-bg-wrap {
          position: absolute;
          inset: 0;
          overflow: hidden;
          contain: strict;
        }

        .rz-bg-plane {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          pointer-events: none;
        }

        /* ─── 1. EMERALD MESH (الزمردي الكلاسيكي) ─── */
        .rz-bg-emerald-dark {
          background-color: #070b13;
        }
        .rz-bg-emerald-dark .plane-1 {
          background: 
            radial-gradient(ellipse 60% 50% at 85% -5%, rgba(16, 185, 129, 0.13) 0%, transparent 65%),
            radial-gradient(ellipse 55% 45% at 5% 105%, rgba(13, 148, 136, 0.10) 0%, transparent 65%),
            linear-gradient(180deg, #0a101c 0%, #070b13 100%);
          animation: none;
        }
        .rz-bg-emerald-dark .plane-2 {
          background: radial-gradient(ellipse 40% 35% at 50% 50%, rgba(30, 41, 59, 0.35) 0%, transparent 70%);
          animation: rzMotionB 70s ease-in-out infinite alternate;
        }

        /* ─── 2. AURORA CYBER (الشفق الكوني الأزرق والبنفسجي) ─── */
        .rz-bg-aurora-dark {
          background-color: #050714;
        }
        .rz-bg-aurora-dark .plane-1 {
          background: 
            radial-gradient(ellipse 70% 60% at 20% 25%, rgba(79, 70, 229, 0.22) 0%, transparent 65%),
            radial-gradient(ellipse 65% 60% at 80% 20%, rgba(124, 58, 237, 0.18) 0%, transparent 65%),
            radial-gradient(ellipse 75% 55% at 50% 85%, rgba(6, 182, 212, 0.18) 0%, transparent 70%),
            radial-gradient(ellipse 50% 50% at 15% 85%, rgba(30, 27, 75, 0.4) 0%, transparent 60%);
        }
        .rz-bg-aurora-dark .plane-2 {
          background: 
            radial-gradient(ellipse 60% 60% at 75% 75%, rgba(147, 51, 234, 0.16) 0%, transparent 65%),
            radial-gradient(ellipse 65% 55% at 25% 40%, rgba(14, 165, 233, 0.15) 0%, transparent 60%),
            radial-gradient(ellipse 50% 60% at 85% 50%, rgba(16, 185, 129, 0.1) 0%, transparent 65%);
        }

        /* ─── 3. SUNSET GLOW (الغروب الدافئ والعنبر) ─── */
        .rz-bg-sunset-dark {
          background-color: #0c0706;
        }
        .rz-bg-sunset-dark .plane-1 {
          background: 
            radial-gradient(ellipse 65% 55% at 25% 20%, rgba(217, 119, 6, 0.22) 0%, transparent 65%),
            radial-gradient(ellipse 70% 60% at 75% 25%, rgba(234, 88, 12, 0.18) 0%, transparent 65%),
            radial-gradient(ellipse 60% 60% at 50% 85%, rgba(225, 29, 72, 0.18) 0%, transparent 70%),
            radial-gradient(ellipse 55% 50% at 15% 80%, rgba(69, 26, 3, 0.45) 0%, transparent 60%);
        }
        .rz-bg-sunset-dark .plane-2 {
          background: 
            radial-gradient(ellipse 60% 60% at 75% 80%, rgba(245, 158, 11, 0.16) 0%, transparent 65%),
            radial-gradient(ellipse 65% 55% at 30% 40%, rgba(190, 24, 93, 0.14) 0%, transparent 60%),
            radial-gradient(ellipse 55% 65% at 80% 50%, rgba(120, 53, 15, 0.35) 0%, transparent 65%);
        }

        /* ─── 4. TECH GRID (الشبكة الهندسية المعمارية) ─── */
        .rz-bg-tech_grid-dark {
          background-color: #070b12;
        }
        .rz-bg-tech_grid-dark .plane-1 {
          background: 
            radial-gradient(ellipse 75% 65% at 50% 45%, rgba(16, 185, 129, 0.14) 0%, transparent 70%),
            radial-gradient(ellipse 60% 60% at 85% 15%, rgba(6, 182, 212, 0.14) 0%, transparent 60%);
        }
        .rz-bg-tech_grid-dark .plane-2 {
          background: 
            radial-gradient(ellipse 60% 60% at 20% 85%, rgba(13, 148, 136, 0.12) 0%, transparent 65%);
        }
        .rz-tech-dots {
          position: absolute;
          inset: 0;
          background-image: radial-gradient(circle, rgba(16, 185, 129, 0.16) 1.2px, transparent 1.2px);
          background-size: 28px 28px;
          opacity: 0.85;
        }

        /* ─── 5. MINIMAL STUDIO (الاستوديو الهادئ النظيف) ─── */
        .rz-bg-minimal-dark {
          background-color: #090d16;
        }
        .rz-bg-minimal-dark .plane-1 {
          background: radial-gradient(ellipse 70% 60% at 50% 40%, rgba(30, 41, 59, 0.5) 0%, transparent 70%);
          animation: none;
        }
        .rz-bg-minimal-dark .plane-2 {
          display: none;
        }

        /* ─── Light Mode Styles ─── */
        .rz-bg-light {
          background-color: #f4f6f9;
        }
        .rz-bg-light .plane-1 {
          background: 
            radial-gradient(ellipse 60% 50% at 90% -5%, rgba(16, 185, 129, 0.09) 0%, transparent 65%),
            radial-gradient(ellipse 55% 45% at 0% 105%, rgba(13, 148, 136, 0.06) 0%, transparent 65%),
            linear-gradient(180deg, #f8fafc 0%, #f1f4f8 100%);
          animation: none;
        }
        .rz-bg-light .plane-2 {
          background: radial-gradient(ellipse 40% 35% at 50% 50%, rgba(255, 255, 255, 0.7) 0%, transparent 70%);
          animation: rzMotionB 70s ease-in-out infinite alternate;
        }

        /* ─── Fine Grid (شبكة دقيقة تتلاشى نحو الأطراف) ─── */
        .rz-bg-grid {
          position: absolute;
          inset: 0;
          background-image:
            linear-gradient(to right, var(--rz-grid) 1px, transparent 1px),
            linear-gradient(to bottom, var(--rz-grid) 1px, transparent 1px);
          background-size: 44px 44px;
          -webkit-mask-image: radial-gradient(ellipse 75% 70% at 50% 40%, #000 20%, transparent 78%);
          mask-image: radial-gradient(ellipse 75% 70% at 50% 40%, #000 20%, transparent 78%);
        }
        .rz-bg-grid.dark { --rz-grid: rgba(148, 163, 184, 0.045); }
        .rz-bg-grid.light { --rz-grid: rgba(15, 23, 42, 0.045); }

        /* ─── Micro Texture Grain (Silk Finish) ─── */
        .rz-bg-grain {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='rzNoise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23rzNoise)'/%3E%3C/svg%3E");
          background-repeat: repeat;
          background-size: 160px 160px;
          opacity: 0.024;
          mix-blend-mode: overlay;
        }

        /* ─── Edge Vignette ─── */
        .rz-bg-vignette {
          position: absolute;
          inset: 0;
          background: radial-gradient(ellipse 90% 90% at 50% 50%, transparent 55%, rgba(5, 8, 16, 0.5) 100%);
        }
        .rz-bg-wrap.is-light .rz-bg-vignette {
          background: radial-gradient(ellipse 90% 90% at 50% 50%, transparent 60%, rgba(100, 116, 139, 0.10) 100%);
        }

        /* ─── Motion Keyframes ─── */
        @keyframes rzMotionA {
          0% { transform: translate3d(0, 0, 0) scale(1) rotate(0deg); }
          50% { transform: translate3d(-2%, 2%, 0) scale(1.03) rotate(1.5deg); }
          100% { transform: translate3d(2%, -1.5%, 0) scale(0.98) rotate(-1deg); }
        }

        @keyframes rzMotionB {
          0% { transform: translate3d(0, 0, 0) scale(1) rotate(0deg); }
          50% { transform: translate3d(2%, -2%, 0) scale(1.04) rotate(-2deg); }
          100% { transform: translate3d(-1.5%, 1.5%, 0) scale(0.97) rotate(1deg); }
        }

        @media (prefers-reduced-motion: reduce) {
          .rz-bg-plane { animation: none !important; transform: none !important; }
        }
      `}</style>

      <div className={`rz-bg-wrap ${isDark ? `rz-bg-${activeStyle}-dark` : 'rz-bg-light is-light'}`}>
        {/* Layer 1: Plane 1 */}
        <div className="rz-bg-plane plane-1" />

        {/* Layer 2: Plane 2 */}
        <div className="rz-bg-plane plane-2" />

        {/* Fine grid (لا تُعرض مع نمط الشبكة النقطية أو الأدنى) */}
        {activeStyle !== 'tech_grid' && activeStyle !== 'minimal' && (
          <div className={`rz-bg-grid ${isDark ? 'dark' : 'light'}`} />
        )}

        {/* Layer 3: Tech Grid Dots if active */}
        {activeStyle === 'tech_grid' && isDark && <div className="rz-tech-dots" />}

        {/* Layer 4: Micro Silk Grain */}
        <div className="rz-bg-grain" />

        {/* Layer 5: Studio Vignette */}
        <div className="rz-bg-vignette" />
      </div>
    </div>
  );
};
