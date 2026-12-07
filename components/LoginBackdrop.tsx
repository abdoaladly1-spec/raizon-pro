import React from 'react';

/**
 * LoginBackdrop — خلفية شاشة الدخول الثابتة ذات الإيحاء البصري بالحركة (0% CPU)
 * تستبدل الـ Canvas المتحرك بأمواج حريرية متقاطعة (Kinetic Optical Flow SVG)
 * وتدرجات ضوئية ناعمة تعطي إحساساً بالحركة والعمق في الوضعين الليلي والنهاري
 * باستهلاك شبه معدوم للمعالج وكرت الشاشة على الأجهزة الضعيفة.
 */
interface Props {
  isDark: boolean;
}

export const LoginBackdrop: React.FC<Props> = ({ isDark }) => {
  const strokeA = isDark ? '#10b981' : '#059669';
  const strokeB = isDark ? '#7c3aed' : '#6366f1';
  const strokeC = isDark ? '#06b6d4' : '#0284c7';

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none select-none overflow-hidden"
      style={{
        zIndex: 0,
        background: isDark
          ? 'radial-gradient(ellipse 80% 60% at 18% 22%, rgba(124, 58, 237, 0.22) 0%, transparent 58%), radial-gradient(ellipse 75% 60% at 82% 78%, rgba(16, 185, 129, 0.18) 0%, transparent 58%), radial-gradient(ellipse 60% 50% at 62% 18%, rgba(6, 182, 212, 0.12) 0%, transparent 55%), linear-gradient(155deg, #050814 0%, #090e1f 50%, #060b17 100%)'
          : 'radial-gradient(ellipse 80% 60% at 18% 20%, rgba(124, 58, 237, 0.10) 0%, transparent 56%), radial-gradient(ellipse 75% 60% at 84% 80%, rgba(16, 185, 129, 0.13) 0%, transparent 56%), radial-gradient(ellipse 60% 50% at 60% 15%, rgba(14, 165, 233, 0.10) 0%, transparent 55%), linear-gradient(155deg, #f8fafc 0%, #eef5f9 52%, #f1f5f9 100%)',
      }}
    >
      {/* أمواج حريرية ثابتة متداخلة (Kinetic Optical Flow Illusion) — 0% CPU */}
      <svg
        className="w-full h-full"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <linearGradient id="kineticGrad1" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={strokeB} stopOpacity="0" />
            <stop offset="28%" stopColor={strokeB} stopOpacity={isDark ? '0.45' : '0.32'} />
            <stop offset="65%" stopColor={strokeC} stopOpacity={isDark ? '0.42' : '0.28'} />
            <stop offset="100%" stopColor={strokeA} stopOpacity="0" />
          </linearGradient>

          <linearGradient id="kineticGrad2" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={strokeA} stopOpacity="0" />
            <stop offset="32%" stopColor={strokeA} stopOpacity={isDark ? '0.42' : '0.30'} />
            <stop offset="68%" stopColor={strokeC} stopOpacity={isDark ? '0.35' : '0.24'} />
            <stop offset="100%" stopColor={strokeB} stopOpacity="0" />
          </linearGradient>

          <linearGradient id="ribbonFill1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={strokeB} stopOpacity={isDark ? '0.09' : '0.06'} />
            <stop offset="50%" stopColor={strokeC} stopOpacity={isDark ? '0.05' : '0.04'} />
            <stop offset="100%" stopColor={strokeA} stopOpacity="0" />
          </linearGradient>

          <linearGradient id="ribbonFill2" x1="100%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor={strokeA} stopOpacity={isDark ? '0.10' : '0.07'} />
            <stop offset="55%" stopColor={strokeC} stopOpacity={isDark ? '0.04' : '0.03'} />
            <stop offset="100%" stopColor={strokeB} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* شريطا ضوء عريضان للعمق */}
        <path
          d="M-80,260 C240,120 480,430 820,270 C1120,130 1280,240 1520,140 L1520,380 C1240,460 1060,290 780,420 C450,570 220,320 -80,440 Z"
          fill="url(#ribbonFill1)"
        />
        <path
          d="M-80,680 C260,520 520,780 860,620 C1150,485 1300,640 1520,520 L1520,760 C1260,840 1090,690 810,790 C490,900 220,710 -80,820 Z"
          fill="url(#ribbonFill2)"
        />

        {/* الحزمة الموجية العلوية: خطوط متوازية بتدرج سماكة توهم بالانسياب */}
        <g stroke="url(#kineticGrad1)">
          <path d="M-60,180 C280,60 520,360 880,210 C1160,95 1320,210 1500,120" strokeWidth="1.6" />
          <path d="M-60,204 C280,86 525,382 885,232 C1165,118 1320,232 1500,144" strokeWidth="1.35" opacity="0.88" />
          <path d="M-60,228 C280,112 530,404 890,254 C1170,141 1320,254 1500,168" strokeWidth="1.15" opacity="0.76" />
          <path d="M-60,252 C280,138 535,426 895,276 C1175,164 1320,276 1500,192" strokeWidth="0.95" opacity="0.64" />
          <path d="M-60,276 C280,164 540,448 900,298 C1180,187 1320,298 1500,216" strokeWidth="0.8" opacity="0.52" />
          <path d="M-60,300 C280,190 545,470 905,320 C1185,210 1320,320 1500,240" strokeWidth="0.65" opacity="0.40" />
          <path d="M-60,324 C280,216 550,492 910,342 C1190,233 1320,342 1500,264" strokeWidth="0.55" opacity="0.30" />
        </g>

        {/* الحزمة الموجية السفلية المتعاكسة (تخلق تأثير Moiré انسيابي ناعم) */}
        <g stroke="url(#kineticGrad2)">
          <path d="M-60,640 C260,760 560,480 920,630 C1190,740 1330,590 1500,670" strokeWidth="1.6" />
          <path d="M-60,664 C260,782 565,504 925,652 C1195,762 1330,614 1500,694" strokeWidth="1.35" opacity="0.88" />
          <path d="M-60,688 C260,804 570,528 930,674 C1200,784 1330,638 1500,718" strokeWidth="1.15" opacity="0.76" />
          <path d="M-60,712 C260,826 575,552 935,696 C1205,806 1330,662 1500,742" strokeWidth="0.95" opacity="0.64" />
          <path d="M-60,736 C260,848 580,576 940,718 C1210,828 1330,686 1500,766" strokeWidth="0.8" opacity="0.52" />
          <path d="M-60,760 C260,870 585,600 945,740 C1215,850 1330,710 1500,790" strokeWidth="0.65" opacity="0.40" />
          <path d="M-60,784 C260,892 590,624 950,762 C1220,872 1330,734 1500,814" strokeWidth="0.55" opacity="0.30" />
        </g>

        {/* نقاط ضوئية دقيقة ثابتة تضيف إحساساً بالتدفق على طول المسارات */}
        <g opacity={isDark ? '0.65' : '0.45'}>
          <circle cx="260" cy="148" r="2.2" fill={strokeB} />
          <circle cx="540" cy="316" r="1.8" fill={strokeC} />
          <circle cx="885" cy="232" r="2.4" fill={strokeA} />
          <circle cx="1190" cy="162" r="2" fill={strokeC} />
          <circle cx="310" cy="705" r="2" fill={strokeA} />
          <circle cx="640" cy="590" r="1.8" fill={strokeC} />
          <circle cx="960" cy="685" r="2.3" fill={strokeB} />
          <circle cx="1240" cy="655" r="2" fill={strokeA} />
        </g>
      </svg>

      {/* شبكة نقطية فائقة النعومة تمنح عمقاً إضافياً بدون أي حركة */}
      <div
        className="absolute inset-0"
        style={{
          opacity: isDark ? 0.14 : 0.18,
          backgroundImage: isDark
            ? 'radial-gradient(rgba(148, 163, 184, 0.35) 1px, transparent 1px)'
            : 'radial-gradient(rgba(15, 23, 42, 0.18) 1px, transparent 1px)',
          backgroundSize: '30px 30px',
        }}
      />
    </div>
  );
};
