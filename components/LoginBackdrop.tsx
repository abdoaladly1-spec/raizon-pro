import React, { useEffect, useRef } from 'react';

/**
 * LoginBackdrop — خلفية شاشة الدخول: «تدفّق الضوء»
 * خطوط ضوئية رفيعة تنساب في حقل حركة هادئ، مع وهج يتبع المؤشر ببطء.
 * Canvas خفيف (حدّ أقصى 30fps تقريباً)، يدعم الداكن والنهاري، ويتوقف عند إخفاء التبويب.
 */
interface Props {
  isDark: boolean;
}

interface P { x: number; y: number; life: number; max: number; hue: number; }

export const LoginBackdrop: React.FC<Props> = ({ isDark }) => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = 0, h = 0, raf = 0, last = 0, t = 0;
    const pointer = { x: 0.5, y: 0.45, gx: 0.5, gy: 0.45, active: false };
    let parts: P[] = [];

    const paintBase = () => {
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, w, h);
    };

    const spawn = (): P => ({
      x: Math.random() * w,
      y: Math.random() * h,
      life: 0,
      max: 120 + Math.random() * 220,
      hue: Math.random(),
    });

    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(520, Math.max(180, Math.floor((w * h) / 4200)));
      parts = Array.from({ length: count }, spawn);
      paintBase();
    };

    const angle = (x: number, y: number) => {
      const s = 0.0016;
      return (
        Math.sin(x * s * 1.3 + t * 0.00018) +
        Math.cos(y * s * 1.7 - t * 0.00014) +
        Math.sin((x + y) * s * 0.9 + t * 0.00009)
      ) * 1.25;
    };

    const strokeFor = (p: P, a: number) => {
      // أخضر زمردي مع لمسة تركوازية خفيفة؛ في النهاري أغمق وأهدأ
      const k = p.hue;
      if (isDark) return `rgba(${Math.round(16 + k * 20)},${Math.round(185 - k * 25)},${Math.round(129 + k * 55)},${a})`;
      return `rgba(${Math.round(5 + k * 10)},${Math.round(120 + k * 25)},${Math.round(95 + k * 50)},${a})`;
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden) return;
      if (now - last < 32) return;
      last = now;
      t = now;

      // بهتان تدريجي للمسارات السابقة لتكوين «ذيل ضوئي»
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 0.09;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';

      // تتبّع ناعم للمؤشر
      pointer.gx += (pointer.x - pointer.gx) * 0.04;
      pointer.gy += (pointer.y - pointer.gy) * 0.04;
      const px = pointer.gx * w, py = pointer.gy * h;

      ctx.lineWidth = 1;
      ctx.lineCap = 'round';
      for (const p of parts) {
        const a0 = angle(p.x, p.y);
        let vx = Math.cos(a0), vy = Math.sin(a0);

        // دوران خفيف حول المؤشر
        const dx = p.x - px, dy = p.y - py;
        const d2 = dx * dx + dy * dy;
        const R = 190;
        if (pointer.active && d2 < R * R) {
          const f = 1 - Math.sqrt(d2) / R;
          vx += -dy * 0.012 * f * 2;
          vy += dx * 0.012 * f * 2;
        }

        const nx = p.x + vx * 1.5;
        const ny = p.y + vy * 1.5;
        const fade = Math.sin((p.life / p.max) * Math.PI);
        const near = pointer.active && d2 < 260 * 260 ? 1 + (1 - Math.sqrt(d2) / 260) * 1.2 : 1;
        const alpha = Math.min(0.85, (isDark ? 0.55 : 0.34) * fade * near);

        ctx.globalAlpha = 1;
        ctx.strokeStyle = strokeFor(p, alpha);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        p.x = nx; p.y = ny; p.life++;
        if (p.life > p.max || nx < -20 || nx > w + 20 || ny < -20 || ny > h + 20) {
          Object.assign(p, spawn());
        }
      }
      ctx.globalAlpha = 1;
    };

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      pointer.x = (e.clientX - r.left) / r.width;
      pointer.y = (e.clientY - r.top) / r.height;
      pointer.active = true;
    };
    const onLeave = () => { pointer.active = false; };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave);

    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
    };
  }, [isDark]);

  return (
    <div
      key={isDark ? 'd' : 'l'}
      className="absolute inset-0 z-0 pointer-events-none overflow-hidden"
      style={{ background: isDark ? 'linear-gradient(180deg,#0a101c 0%,#060a12 100%)' : 'linear-gradient(180deg,#f8fafc 0%,#eef2f6 100%)' }}
      aria-hidden="true"
    >
      <canvas ref={ref} className="w-full h-full block" />
      {/* وهج «الفلير» خلف البطاقة */}
      <div
        className="absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          width: 'min(900px, 90vw)',
          height: 'min(560px, 70vh)',
          background: isDark
            ? 'radial-gradient(ellipse at center, rgba(16,185,129,0.20) 0%, rgba(16,185,129,0.07) 40%, transparent 70%)'
            : 'radial-gradient(ellipse at center, rgba(16,185,129,0.12) 0%, rgba(16,185,129,0.04) 40%, transparent 70%)',
          filter: 'blur(20px)',
        }}
      />
      {/* تظليل الأطراف */}
      <div
        className="absolute inset-0"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 90% 85% at 50% 50%, transparent 50%, rgba(3,6,12,0.65) 100%)'
            : 'radial-gradient(ellipse 90% 85% at 50% 50%, transparent 60%, rgba(100,116,139,0.12) 100%)',
        }}
      />
    </div>
  );
};

export default LoginBackdrop;

