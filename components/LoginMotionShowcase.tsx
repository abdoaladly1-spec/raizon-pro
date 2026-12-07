import React, { useEffect, useRef } from 'react';

interface LoginMotionShowcaseProps {
  isDark?: boolean;
}

/**
 * LoginMotionShowcase — 60fps Retina Canvas Motion-Graphics Story (8.6s seamless loop)
 * Supports Dark & Light Mode seamlessly.
 *
 * Act 1 (0.00s - 2.65s): Delivery truck glides in, rear door opens, worker takes the last
 *                        emerald box from the truck and places it atop the pyramid.
 * Act 2 (2.65s - 4.60s): Worker pulls out a ledger notebook and actively writes/checks off
 *                        inventory lines while the completed pyramid charges up.
 * Act 3 (4.60s - 5.55s): Pyramid explodes into kinetic shards & shockwaves as a glowing
 *                        statistics arrow launches straight out of the burst.
 * Act 4 (5.25s - 8.60s): Modern POS Dashboard reveals around the rising arrow, animated
 *                        bars, shaded trend curve, and crisp +24% growth badge.
 */
export const LoginMotionShowcase: React.FC<LoginMotionShowcaseProps> = ({ isDark = true }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDarkRef = useRef(isDark);
  isDarkRef.current = isDark;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 400;
    const H = 265;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Deterministic burst streaks & box shards for pyramid explosion
    const burstStreaks = Array.from({ length: 34 }, (_, i) => {
      const angle = (i / 34) * Math.PI * 2 + (i % 3) * 0.09;
      const speed = 58 + ((i * 37) % 98);
      const width = 1.6 + ((i * 13) % 20) / 11;
      const isEmerald = i % 3 !== 0;
      return { angle, speed, width, isEmerald };
    });

    const boxShards = Array.from({ length: 14 }, (_, i) => {
      const angle = (i / 14) * Math.PI * 2 + 0.25;
      const speed = 42 + ((i * 29) % 68);
      const size = 5 + (i % 4) * 2.2;
      const spin = (i % 2 === 0 ? 1 : -1) * (2.5 + (i % 3) * 1.6);
      const isEmerald = i % 2 === 0;
      return { angle, speed, size, spin, isEmerald };
    });

    const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v));
    const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp(t);
    const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
    const easeInOutCubic = (t: number) => {
      const x = clamp(t);
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    };
    const easeOutBack = (t: number) => {
      const x = clamp(t);
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    };

    // ─── Helper: 3D Isometric-ish Carton Box ───
    const drawBox = (
      x: number,
      y: number,
      w: number,
      h: number,
      highlight: boolean,
      alpha: number,
      dark: boolean,
      glowIntensity = 0
    ) => {
      if (alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = clamp(alpha);
      const dx = 7;
      const dy = -5.5;

      if (glowIntensity > 0) {
        ctx.shadowColor = 'rgba(16,185,129,0.7)';
        ctx.shadowBlur = 12 * glowIntensity;
      }

      // Top face
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.lineTo(x + w + dx, y + dy);
      ctx.lineTo(x + w, y);
      ctx.closePath();
      ctx.fillStyle = highlight ? '#34d399' : dark ? '#334155' : '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = highlight
        ? 'rgba(167,243,208,0.9)'
        : dark
        ? 'rgba(148,163,184,0.32)'
        : 'rgba(100,116,139,0.32)';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Right face
      ctx.beginPath();
      ctx.moveTo(x + w, y);
      ctx.lineTo(x + w + dx, y + dy);
      ctx.lineTo(x + w + dx, y + h + dy);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      ctx.fillStyle = highlight ? '#047857' : dark ? '#0f172a' : '#cbd5e1';
      ctx.fill();
      ctx.strokeStyle = highlight
        ? 'rgba(52,211,153,0.65)'
        : dark
        ? 'rgba(148,163,184,0.22)'
        : 'rgba(100,116,139,0.28)';
      ctx.stroke();

      // Front face
      const grad = ctx.createLinearGradient(x, y, x, y + h);
      if (highlight) {
        grad.addColorStop(0, '#10b981');
        grad.addColorStop(1, '#059669');
      } else if (dark) {
        grad.addColorStop(0, '#1e293b');
        grad.addColorStop(1, '#111827');
      } else {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(1, '#f1f5f9');
      }
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 3);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = highlight
        ? 'rgba(167,243,208,0.95)'
        : dark
        ? 'rgba(16,185,129,0.38)'
        : 'rgba(5,150,105,0.42)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Packing tape strip
      ctx.shadowBlur = 0;
      ctx.fillStyle = highlight
        ? 'rgba(255,255,255,0.52)'
        : dark
        ? 'rgba(16,185,129,0.4)'
        : 'rgba(5,150,105,0.32)';
      ctx.fillRect(x + w * 0.37, y + 1, w * 0.26, 4.5);

      ctx.restore();
    };

    // ─── Helper: Sleek Modern Delivery Truck (rear open on left, cab on right) ───
    const drawTruck = (
      x: number,
      groundY: number,
      wheelAngle: number,
      doorOpen: number,
      showLastBoxInside: boolean,
      alpha: number,
      dark: boolean
    ) => {
      if (alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = clamp(alpha);

      const bounce = Math.abs(Math.sin(wheelAngle * 0.5)) * 0.9;
      const baseY = groundY - 11 - bounce;
      const cargoW = 72;
      const cargoH = 44;
      const cargoX = x;
      const cargoY = baseY - cargoH;

      // Ground shadow under truck
      ctx.fillStyle = dark ? 'rgba(0,0,0,0.42)' : 'rgba(15,23,42,0.12)';
      ctx.beginPath();
      ctx.ellipse(x + 52, groundY + 1.5, 56, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Open rear interior cavity (left edge of cargo box)
      if (doorOpen > 0.05) {
        ctx.fillStyle = dark ? '#020617' : '#cbd5e1';
        ctx.beginPath();
        ctx.roundRect(cargoX - 3, cargoY + 3, 14, cargoH - 6, 3);
        ctx.fill();
      }

      // Last emerald box waiting inside the open cargo bay
      if (showLastBoxInside) {
        drawBox(cargoX - 6, baseY - 24, 24, 18, true, alpha, dark, 0.35);
      }

      // Cargo container body
      const cargoGrad = ctx.createLinearGradient(cargoX, cargoY, cargoX, baseY);
      if (dark) {
        cargoGrad.addColorStop(0, '#1e293b');
        cargoGrad.addColorStop(1, '#0f172a');
      } else {
        cargoGrad.addColorStop(0, '#ffffff');
        cargoGrad.addColorStop(1, '#e2e8f0');
      }
      ctx.beginPath();
      ctx.roundRect(cargoX + 4, cargoY, cargoW - 4, cargoH, [4, 7, 3, 3]);
      ctx.fillStyle = cargoGrad;
      ctx.fill();
      ctx.strokeStyle = dark ? 'rgba(148,163,184,0.34)' : 'rgba(100,116,139,0.42)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Emerald Flare One racing stripe on cargo side
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.roundRect(cargoX + 12, cargoY + 14, cargoW - 20, 5, 2.5);
      ctx.fill();
      ctx.fillStyle = dark ? 'rgba(148,163,184,0.32)' : 'rgba(100,116,139,0.28)';
      ctx.beginPath();
      ctx.roundRect(cargoX + 12, cargoY + 24, 34, 3.5, 2);
      ctx.fill();

      // Hinged rear cargo door (swings up cleanly when doorOpen goes 0 -> 1)
      ctx.save();
      ctx.translate(cargoX + 4, cargoY + 2);
      ctx.rotate(-doorOpen * 1.48);
      ctx.strokeStyle = dark ? '#94a3b8' : '#475569';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, cargoH - 4);
      ctx.stroke();
      ctx.restore();

      // Truck Cab (right side)
      const cabX = cargoX + cargoW + 2;
      const cabW = 30;
      const cabH = 34;
      const cabY = baseY - cabH;

      const cabGrad = ctx.createLinearGradient(cabX, cabY, cabX, baseY);
      if (dark) {
        cabGrad.addColorStop(0, '#334155');
        cabGrad.addColorStop(1, '#1e293b');
      } else {
        cabGrad.addColorStop(0, '#f8fafc');
        cabGrad.addColorStop(1, '#cbd5e1');
      }
      ctx.beginPath();
      ctx.moveTo(cabX, cabY);
      ctx.lineTo(cabX + 16, cabY);
      ctx.quadraticCurveTo(cabX + 24, cabY, cabX + 26, cabY + 11);
      ctx.lineTo(cabX + cabW, cabY + 15);
      ctx.quadraticCurveTo(cabX + cabW + 2, cabY + 16, cabX + cabW + 2, cabY + 21);
      ctx.lineTo(cabX + cabW + 2, baseY);
      ctx.lineTo(cabX, baseY);
      ctx.closePath();
      ctx.fillStyle = cabGrad;
      ctx.fill();
      ctx.strokeStyle = dark ? 'rgba(148,163,184,0.38)' : 'rgba(100,116,139,0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Cab windshield
      ctx.fillStyle = dark ? 'rgba(56,189,248,0.32)' : 'rgba(14,165,233,0.28)';
      ctx.beginPath();
      ctx.moveTo(cabX + 10, cabY + 4);
      ctx.lineTo(cabX + 17, cabY + 4);
      ctx.lineTo(cabX + 24, cabY + 14);
      ctx.lineTo(cabX + 10, cabY + 14);
      ctx.closePath();
      ctx.fill();

      // Headlight (warm/emerald accent)
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.roundRect(cabX + cabW - 2, baseY - 10, 4, 5, 1.5);
      ctx.fill();

      // Chassis beam
      ctx.fillStyle = dark ? '#0f172a' : '#64748b';
      ctx.fillRect(cargoX + 8, baseY, cargoW + cabW - 12, 3.5);

      // Rotating Wheels
      const wheelXs = [cargoX + 22, cabX + 16];
      wheelXs.forEach((wx) => {
        const wy = groundY - 8.5;
        ctx.save();
        ctx.translate(wx, wy);
        ctx.fillStyle = dark ? '#020617' : '#1e293b';
        ctx.beginPath();
        ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = dark ? '#475569' : '#475569';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Hubcap + spoke rotation
        ctx.rotate(wheelAngle);
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = dark ? '#94a3b8' : '#cbd5e1';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-5.5, 0);
        ctx.lineTo(5.5, 0);
        ctx.moveTo(0, -5.5);
        ctx.lineTo(0, 5.5);
        ctx.stroke();
        ctx.restore();
      });

      ctx.restore();
    };

    // ─── Helper: Articulated Character (walking, carrying, lifting, or writing in ledger) ───
    const drawCharacter = (
      cx: number,
      groundY: number,
      walkPhase: number,
      facing: -1 | 1, // -1 = left (toward pyramid), 1 = right (toward truck)
      mode: 'carry' | 'reach' | 'write' | 'idle',
      armLift: number,
      writeT: number,
      alpha: number,
      dark: boolean
    ) => {
      if (alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = clamp(alpha);

      const stride = Math.sin(walkPhase) * 9.5;
      const bob = Math.abs(Math.sin(walkPhase)) * 2.4;
      const hipY = groundY - 25 - bob;
      const shoulderY = hipY - 22;
      const headY = shoulderY - 11.5;

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Ground shadow
      ctx.fillStyle = dark ? 'rgba(0,0,0,0.38)' : 'rgba(15,23,42,0.12)';
      ctx.beginPath();
      ctx.ellipse(cx, groundY + 1, 14, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Back leg
      ctx.strokeStyle = dark ? '#64748b' : '#94a3b8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, hipY);
      ctx.lineTo(cx - stride * 0.75, groundY - 11);
      ctx.lineTo(cx - stride, groundY);
      ctx.stroke();

      // Front leg
      ctx.strokeStyle = dark ? '#cbd5e1' : '#334155';
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.moveTo(cx, hipY);
      ctx.lineTo(cx + stride * 0.75, groundY - 11);
      ctx.lineTo(cx + stride, groundY);
      ctx.stroke();

      // Torso
      const lean = mode === 'carry' ? facing * 3 : mode === 'reach' ? facing * 4.5 : 0;
      ctx.strokeStyle = dark ? '#f1f5f9' : '#1e293b';
      ctx.lineWidth = 6.8;
      ctx.beginPath();
      ctx.moveTo(cx, hipY);
      ctx.lineTo(cx + lean, shoulderY);
      ctx.stroke();

      // Emerald collar stripe
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx + lean - 2, shoulderY + 3);
      ctx.lineTo(cx + lean + 2, shoulderY + 3);
      ctx.stroke();

      // Head
      ctx.beginPath();
      ctx.arc(cx + lean, headY, 7.4, 0, Math.PI * 2);
      ctx.fillStyle = dark ? '#f8fafc' : '#0f172a';
      ctx.fill();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Arms & Props
      if (mode === 'carry' || mode === 'reach') {
        const handX = cx + facing * (19 + armLift * 5);
        const handY = shoulderY + 6 - armLift * 24;
        ctx.strokeStyle = dark ? '#cbd5e1' : '#334155';
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(cx + lean, shoulderY + 3);
        ctx.lineTo(cx + facing * 10, shoulderY + 10 - armLift * 13);
        ctx.lineTo(handX, handY);
        ctx.stroke();

        if (mode === 'carry') {
          const bx = facing === -1 ? handX - 24 : handX - 8;
          drawBox(bx, handY - 20, 32, 22, true, alpha, dark, 0.25);
        }
      } else if (mode === 'write') {
        // Left hand holds small mini-clipboard
        const padX = cx - 15;
        const padY = shoulderY + 10;
        ctx.strokeStyle = dark ? '#94a3b8' : '#475569';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(cx, shoulderY + 3);
        ctx.lineTo(cx - 8, shoulderY + 13);
        ctx.lineTo(padX, padY);
        ctx.stroke();

        // Mini notebook in hand
        ctx.save();
        ctx.translate(padX - 4, padY - 5);
        ctx.rotate(-0.22);
        ctx.fillStyle = dark ? '#f8fafc' : '#ffffff';
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-6, -7, 13, 16, 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Right hand animates writing scribble motion
        const scribbleX = Math.sin(writeT * 20) * 2.6;
        const scribbleY = Math.cos(writeT * 14) * 1.6;
        ctx.strokeStyle = dark ? '#e2e8f0' : '#1e293b';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(cx, shoulderY + 3);
        ctx.lineTo(cx + 6, shoulderY + 12);
        ctx.lineTo(padX + 2 + scribbleX, padY - 1 + scribbleY);
        ctx.stroke();

        // Tiny glowing pen tip
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.arc(padX + 1 + scribbleX, padY - 1 + scribbleY, 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Idle relaxed arm
        ctx.strokeStyle = dark ? '#cbd5e1' : '#334155';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(cx, shoulderY + 3);
        ctx.lineTo(cx - 6, shoulderY + 16 - armLift * 12);
        ctx.stroke();
      }

      ctx.restore();
    };

    // ─── Helper: Enlarged Floating Ledger Notebook with Active Pen Writing ───
    const drawLedgerOverlay = (
      x: number,
      y: number,
      scale: number,
      writeProg: number, // 0 -> 1
      alpha: number,
      dark: boolean
    ) => {
      if (alpha <= 0.01 || scale <= 0.05) return;
      ctx.save();
      ctx.globalAlpha = clamp(alpha);
      ctx.translate(x, y);
      ctx.scale(scale, scale);

      const nw = 96;
      const nh = 108;

      // Soft ambient glow behind ledger
      const glow = ctx.createRadialGradient(nw / 2, nh / 2, 8, nw / 2, nh / 2, 74);
      glow.addColorStop(0, dark ? 'rgba(16,185,129,0.22)' : 'rgba(16,185,129,0.16)');
      glow.addColorStop(1, 'rgba(16,185,129,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(nw / 2, nh / 2, 74, 0, Math.PI * 2);
      ctx.fill();

      // Notebook cover / shadow
      ctx.fillStyle = dark ? '#0f172a' : '#e2e8f0';
      ctx.beginPath();
      ctx.roundRect(3, 4, nw, nh, 10);
      ctx.fill();

      // Main page body
      const pageGrad = ctx.createLinearGradient(0, 0, 0, nh);
      if (dark) {
        pageGrad.addColorStop(0, '#1e293b');
        pageGrad.addColorStop(1, '#111827');
      } else {
        pageGrad.addColorStop(0, '#ffffff');
        pageGrad.addColorStop(1, '#f8fafc');
      }
      ctx.fillStyle = pageGrad;
      ctx.beginPath();
      ctx.roundRect(0, 0, nw, nh, 10);
      ctx.fill();
      ctx.strokeStyle = dark ? 'rgba(52,211,153,0.45)' : 'rgba(5,150,105,0.45)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Top clipboard metal clasp
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.roundRect(nw / 2 - 18, -5, 36, 10, 5);
      ctx.fill();
      ctx.fillStyle = dark ? '#0f172a' : '#ffffff';
      ctx.beginPath();
      ctx.arc(nw / 2, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Notebook header bar
      ctx.fillStyle = dark ? 'rgba(16,185,129,0.2)' : 'rgba(16,185,129,0.12)';
      ctx.beginPath();
      ctx.roundRect(10, 13, nw - 20, 12, 4);
      ctx.fill();
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.roundRect(15, 17, 36, 4, 2);
      ctx.fill();

      // 3 written ledger lines (animated sequentially from 0.0 -> 0.72)
      const lines = [
        { y: 38, len: 56, start: 0.0, end: 0.24 },
        { y: 54, len: 62, start: 0.24, end: 0.48 },
        { y: 70, len: 48, start: 0.48, end: 0.72 },
      ];

      let penX = 18;
      let penY = 38;
      let penActive = false;

      lines.forEach((ln) => {
        // Bullet dot
        const bProg = clamp((writeProg - ln.start) / 0.06);
        if (bProg > 0) {
          ctx.fillStyle = '#10b981';
          ctx.beginPath();
          ctx.arc(14, ln.y, 2.5 * bProg, 0, Math.PI * 2);
          ctx.fill();
        }

        // Line stroke
        const lProg = easeOutCubic(clamp((writeProg - ln.start) / (ln.end - ln.start)));
        if (lProg > 0) {
          ctx.strokeStyle = dark ? '#e2e8f0' : '#334155';
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(22, ln.y);
          ctx.lineTo(22 + ln.len * lProg, ln.y);
          ctx.stroke();
        }

        if (writeProg >= ln.start && writeProg <= ln.end) {
          penX = 22 + ln.len * lProg;
          penY = ln.y;
          penActive = true;
        }
      });

      // Signature checkmark badge at bottom right (0.72 -> 1.0)
      const ckProg = clamp((writeProg - 0.72) / 0.28);
      if (ckProg > 0) {
        const ckScale = easeOutBack(ckProg);
        ctx.save();
        ctx.translate(nw - 22, nh - 18);
        ctx.scale(ckScale, ckScale);
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-4, 0.5);
        ctx.lineTo(-1, 3.5);
        ctx.lineTo(4.5, -3);
        ctx.stroke();
        ctx.restore();

        penX = nw - 16;
        penY = nh - 20;
        penActive = ckProg < 0.85;
      }

      // Animated Pen gliding across lines
      if (penActive) {
        ctx.save();
        ctx.translate(penX, penY);
        ctx.rotate(-0.55 + Math.sin(writeProg * 55) * 0.08);
        // Pen body
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.roundRect(2, -3.5, 22, 6, 3);
        ctx.fill();
        // Metallic nib
        ctx.fillStyle = dark ? '#f8fafc' : '#0f172a';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(4, -2.5);
        ctx.lineTo(4, 2.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    };

    const LOOP_SEC = 8.6;
    const startTime = performance.now();
    let rafId = 0;
    let lastFrame = 0;

    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      if (document.hidden) return;
      if (now - lastFrame < 33) return; // 30fps ثابت لتخفيف استهلاك الأجهزة الضعيفة
      lastFrame = now;

      const dark = isDarkRef.current;
      const t = ((now - startTime) / 1000) % LOOP_SEC;
      ctx.clearRect(0, 0, W, H);

      // Subtle architectural grid
      ctx.save();
      ctx.strokeStyle = dark ? 'rgba(148,163,184,0.055)' : 'rgba(15,23,42,0.045)';
      ctx.lineWidth = 1;
      for (let gx = 24; gx < W; gx += 32) {
        ctx.beginPath();
        ctx.moveTo(gx, 10);
        ctx.lineTo(gx, H - 22);
        ctx.stroke();
      }
      for (let gy = 24; gy < H - 22; gy += 32) {
        ctx.beginPath();
        ctx.moveTo(10, gy);
        ctx.lineTo(W - 10, gy);
        ctx.stroke();
      }
      ctx.restore();

      const groundY = 208;
      const bw = 34;
      const bh = 24;
      const gap = 3;
      const pyrCenterX = 114;
      const baseY = groundY - bh;
      const midY = baseY - bh - 2;
      const apexX = pyrCenterX - bw / 2;
      const apexY = midY - bh - 2;
      const pyrCoreY = midY + 4;

      // ================================================================
      // ACT 1 & ACT 2 (0.00s -> 4.65s): Truck -> Last Box -> Pyramid -> Notebook
      // ================================================================
      if (t < 4.72) {
        const enterAlpha = easeOutCubic(clamp(t / 0.32));
        const preExplodeFade = t > 4.55 ? 1 - clamp((t - 4.55) / 0.16) : 1;
        const stageAlpha = enterAlpha * preExplodeFade;

        // Ground horizon line
        ctx.save();
        ctx.globalAlpha = stageAlpha * 0.72;
        const gLine = ctx.createLinearGradient(24, groundY, W - 24, groundY);
        gLine.addColorStop(0, 'rgba(16,185,129,0)');
        gLine.addColorStop(0.5, dark ? 'rgba(16,185,129,0.5)' : 'rgba(5,150,105,0.42)');
        gLine.addColorStop(1, 'rgba(16,185,129,0)');
        ctx.strokeStyle = gLine;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(24, groundY + 1);
        ctx.lineTo(W - 24, groundY + 1);
        ctx.stroke();
        ctx.restore();

        // Subtle pyramid charge-up vibration just before explosion (4.25s -> 4.60s)
        const charge = clamp((t - 4.22) / 0.38);
        const shakeX = charge > 0 ? Math.sin(t * 75) * 2.2 * charge : 0;
        const shakeY = charge > 0 ? Math.cos(t * 62) * 1.4 * charge : 0;

        // Draw Pyramid (5 existing boxes)
        const row1Start = pyrCenterX - (bw * 3 + gap * 2) / 2;
        const row2Start = pyrCenterX - (bw * 2 + gap) / 2;
        const pEnter = easeOutBack(clamp(t / 0.45));
        const dropOffset = (1 - pEnter) * 12;

        // Charge glow behind pyramid
        if (charge > 0) {
          const cGlow = ctx.createRadialGradient(pyrCenterX, pyrCoreY, 6, pyrCenterX, pyrCoreY, 72 + charge * 25);
          cGlow.addColorStop(0, `rgba(16,185,129,${charge * (dark ? 0.55 : 0.35)})`);
          cGlow.addColorStop(1, 'rgba(16,185,129,0)');
          ctx.fillStyle = cGlow;
          ctx.beginPath();
          ctx.arc(pyrCenterX, pyrCoreY, 72 + charge * 25, 0, Math.PI * 2);
          ctx.fill();
        }

        drawBox(row1Start + shakeX, baseY + dropOffset + shakeY, bw, bh, false, stageAlpha, dark, charge * 0.4);
        drawBox(row1Start + bw + gap + shakeX, baseY + dropOffset + shakeY, bw, bh, false, stageAlpha, dark, charge * 0.4);
        drawBox(row1Start + (bw + gap) * 2 + shakeX, baseY + dropOffset + shakeY, bw, bh, false, stageAlpha, dark, charge * 0.4);
        drawBox(row2Start + shakeX, midY + dropOffset + shakeY, bw, bh, false, stageAlpha, dark, charge * 0.5);
        drawBox(row2Start + bw + gap + shakeX, midY + dropOffset + shakeY, bw, bh, false, stageAlpha, dark, charge * 0.5);

        // Truck animation:
        // 0.00 -> 0.72: glides in from right (405 -> 274)
        // 0.72 -> 2.15: parked at 274, door opens (0.68 -> 0.95), closes (1.35 -> 1.60)
        // 2.25 -> 3.00: pulls out cleanly to right (274 -> 425) to clear space for the notebook!
        const truckIn = easeOutCubic(clamp(t / 0.72));
        const truckOut = easeInOutCubic(clamp((t - 2.15) / 0.75));
        const truckX = t < 2.15 ? lerp(405, 274, truckIn) : lerp(274, 425, truckOut);
        const truckAlpha = stageAlpha * (1 - clamp((t - 2.55) / 0.38));
        const wheelAngle = t < 0.72 ? -truckIn * 14 : t >= 2.15 ? (t - 2.15) * 16 : 0;
        const doorOpen =
          t < 0.65
            ? 0
            : t < 0.95
            ? easeOutCubic((t - 0.65) / 0.3)
            : t < 1.38
            ? 1
            : 1 - easeInOutCubic(clamp((t - 1.38) / 0.25));
        const boxInsideTruck = t < 1.02;

        if (truckAlpha > 0.01) {
          drawTruck(truckX, groundY, wheelAngle, doorOpen, boxInsideTruck, truckAlpha, dark);
        }

        // Dashed slot at apex until box is placed (t = 2.55)
        const placed = t >= 2.55;
        if (!placed) {
          ctx.save();
          ctx.globalAlpha = stageAlpha * (0.4 + Math.sin(t * 10) * 0.22);
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = dark ? '#34d399' : '#059669';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(apexX, apexY, bw, bh);
          ctx.restore();
        } else {
          // Apex box placed with subtle settle bounce
          const landBounce = Math.sin(clamp((t - 2.55) / 0.25) * Math.PI) * -3.5;
          drawBox(apexX + shakeX, apexY + landBounce + shakeY, bw, bh, true, stageAlpha, dark, 0.4 + charge * 0.8);
        }

        // Character Choreography:
        // 0.00 -> 0.75: waits near right-center (x = 248) facing right toward incoming truck
        // 0.75 -> 1.05: reaches into open truck bay to grab the last box
        // 1.05 -> 2.02: turns left & walks smoothly to pyramid (x: 248 -> 182) holding box
        // 2.02 -> 2.55: lifts & places box onto pyramid apex
        // 2.55 -> 2.85: steps slightly right (182 -> 212) and pulls out notebook
        // 2.85 -> 4.55: actively writes in the ledger notebook
        if (t < 1.05) {
          const reachAmt = easeInOutCubic(clamp((t - 0.72) / 0.3));
          drawCharacter(248, groundY, 0, 1, 'reach', reachAmt * 0.25, 0, stageAlpha, dark);
        } else if (t < 2.02) {
          const wp = clamp((t - 1.05) / 0.97);
          const charX = lerp(248, 182, easeInOutCubic(wp));
          drawCharacter(charX, groundY, (t - 1.05) * 16, -1, 'carry', 0.1, 0, stageAlpha, dark);
        } else if (t < 2.55) {
          const lift = clamp((t - 2.02) / 0.53);
          if (lift < 0.55) {
            drawCharacter(182, groundY, 0, -1, 'carry', easeInOutCubic(lift / 0.55), 0, stageAlpha, dark);
          } else {
            const fly = easeOutCubic((lift - 0.55) / 0.45);
            const sx = 182 - 44;
            const sy = groundY - 82;
            const bx = lerp(sx, apexX, fly);
            const by = lerp(sy, apexY, fly) - Math.sin(fly * Math.PI) * 16;
            drawCharacter(182, groundY, 0, -1, 'idle', 1 - fly * 0.65, 0, stageAlpha, dark);
            drawBox(bx, by, bw, bh, true, stageAlpha, dark, 0.35);
          }
        } else {
          const stepP = clamp((t - 2.55) / 0.3);
          const charX = lerp(182, 212, easeOutCubic(stepP));
          const walkPh = stepP < 1 ? (t - 2.55) * 14 : 0;
          const isWriting = t >= 2.82;
          drawCharacter(
            charX,
            groundY,
            walkPh,
            -1,
            isWriting ? 'write' : 'idle',
            0,
            Math.max(0, t - 2.82),
            stageAlpha,
            dark
          );

          // Enlarged Floating Ledger Notebook (2.80s -> 4.65s)
          if (t >= 2.78) {
            const nbEnter = easeOutBack(clamp((t - 2.78) / 0.32));
            const nbExit = t > 4.42 ? 1 - clamp((t - 4.42) / 0.22) : 1;
            const writeProg = clamp((t - 3.0) / 1.32);
            drawLedgerOverlay(262, 66, nbEnter * (0.92 + 0.08 * nbExit), writeProg, stageAlpha * nbExit, dark);
          }
        }
      }

      // ================================================================
      // ACT 3 (4.58s -> 5.65s): Pyramid Explodes & Launches Statistics Arrow
      // ================================================================
      if (t >= 4.58 && t <= 5.72) {
        const bt = clamp((t - 4.58) / 0.92);
        const easeB = easeOutCubic(bt);
        const fade = 1 - bt;
        const bx0 = pyrCenterX;
        const by0 = pyrCoreY;

        // Core flash
        if (bt < 0.36) {
          const fAlpha = (1 - bt / 0.36) * (dark ? 0.72 : 0.48);
          const flash = ctx.createRadialGradient(bx0, by0, 4, bx0, by0, 125 * easeB + 22);
          flash.addColorStop(0, `rgba(236,253,245,${fAlpha})`);
          flash.addColorStop(0.45, `rgba(16,185,129,${fAlpha * 0.58})`);
          flash.addColorStop(1, 'rgba(16,185,129,0)');
          ctx.fillStyle = flash;
          ctx.beginPath();
          ctx.arc(bx0, by0, 125 * easeB + 22, 0, Math.PI * 2);
          ctx.fill();
        }

        // Dual shockwave rings
        ctx.save();
        ctx.strokeStyle = dark ? `rgba(52,211,153,${fade * 0.92})` : `rgba(5,150,105,${fade * 0.85})`;
        ctx.lineWidth = 2.8 * fade + 0.6;
        ctx.beginPath();
        ctx.arc(bx0, by0, 16 + easeB * 145, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = dark ? `rgba(45,212,191,${fade * 0.65})` : `rgba(13,148,136,${fade * 0.55})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(bx0, by0, 10 + easeB * 102, 0, Math.PI * 2);
        ctx.stroke();

        // Kinetic streaked particles
        burstStreaks.forEach((p) => {
          const dist = easeB * p.speed * 1.45;
          const tail = Math.max(0, dist - 15 * fade);
          ctx.strokeStyle = p.isEmerald
            ? dark
              ? `rgba(52,211,153,${fade})`
              : `rgba(5,150,105,${fade})`
            : dark
            ? `rgba(148,163,184,${fade * 0.85})`
            : `rgba(71,85,105,${fade * 0.75})`;
          ctx.lineWidth = p.width;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(bx0 + Math.cos(p.angle) * tail, by0 + Math.sin(p.angle) * tail);
          ctx.lineTo(bx0 + Math.cos(p.angle) * dist, by0 + Math.sin(p.angle) * dist);
          ctx.stroke();
        });

        // Rotating geometric carton shards flying outward
        boxShards.forEach((s) => {
          const dist = easeB * s.speed * 1.35;
          const sx = bx0 + Math.cos(s.angle) * dist;
          const sy = by0 + Math.sin(s.angle) * dist + bt * bt * 18;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(s.spin * bt * 2.2);
          ctx.globalAlpha = fade * 0.9;
          ctx.fillStyle = s.isEmerald ? '#10b981' : dark ? '#334155' : '#cbd5e1';
          ctx.beginPath();
          ctx.roundRect(-s.size / 2, -s.size / 2, s.size, s.size * 0.72, 1.5);
          ctx.fill();
          ctx.restore();
        });
        ctx.restore();
      }

      // ================================================================
      // ACT 4 (5.05s -> 8.60s): Dashboard Reveals Around Rising Arrow
      // ================================================================
      if (t >= 4.95) {
        const dashEnter = easeOutCubic(clamp((t - 5.12) / 0.48));
        const dashExit = t > 8.15 ? 1 - clamp((t - 8.15) / 0.45) : 1;
        const dashAlpha = dashEnter * dashExit;
        const slideY = (1 - dashEnter) * 12;

        const dx = 38;
        const dy = 24;
        const dw = 324;
        const dh = 198;
        const cx0 = dx + 14;
        const cy0 = dy + 78;
        const cw = dw - 28;
        const ch = 106;

        // Dashboard Shell (fades in smoothly right as the arrow shoots out of the burst)
        if (dashAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = dashAlpha;
          ctx.translate(0, slideY);

          // Ambient emerald glow behind dashboard
          const dGlow = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 165);
          dGlow.addColorStop(0, dark ? 'rgba(16,185,129,0.22)' : 'rgba(16,185,129,0.14)');
          dGlow.addColorStop(1, 'rgba(16,185,129,0)');
          ctx.fillStyle = dGlow;
          ctx.beginPath();
          ctx.arc(W / 2, H / 2, 165, 0, Math.PI * 2);
          ctx.fill();

          // Frame
          const frameGrad = ctx.createLinearGradient(dx, dy, dx, dy + dh);
          if (dark) {
            frameGrad.addColorStop(0, 'rgba(30,41,59,0.95)');
            frameGrad.addColorStop(1, 'rgba(15,23,42,0.98)');
          } else {
            frameGrad.addColorStop(0, '#ffffff');
            frameGrad.addColorStop(1, '#f8fafc');
          }
          ctx.beginPath();
          ctx.roundRect(dx, dy, dw, dh, 18);
          ctx.fillStyle = frameGrad;
          ctx.fill();
          ctx.strokeStyle = dark ? 'rgba(148,163,184,0.22)' : 'rgba(148,163,184,0.36)';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          // Top window dots
          ctx.fillStyle = '#10b981';
          ctx.beginPath(); ctx.arc(dx + 16, dy + 15, 3, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#0ea5e9';
          ctx.beginPath(); ctx.arc(dx + 27, dy + 15, 3, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = dark ? '#475569' : '#cbd5e1';
          ctx.beginPath(); ctx.arc(dx + 38, dy + 15, 3, 0, Math.PI * 2); ctx.fill();

          // Live emerald status pill
          ctx.fillStyle = dark ? 'rgba(16,185,129,0.16)' : 'rgba(16,185,129,0.12)';
          ctx.beginPath();
          ctx.roundRect(dx + dw - 62, dy + 9, 48, 13, 6.5);
          ctx.fill();
          ctx.fillStyle = '#10b981';
          ctx.beginPath();
          ctx.arc(dx + dw - 52, dy + 15.5, 2.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = dark ? 'rgba(167,243,208,0.85)' : '#047857';
          ctx.beginPath();
          ctx.roundRect(dx + dw - 44, dy + 13.5, 22, 4, 2);
          ctx.fill();

          // Divider
          ctx.strokeStyle = dark ? 'rgba(148,163,184,0.12)' : 'rgba(226,232,240,0.95)';
          ctx.beginPath();
          ctx.moveTo(dx + 12, dy + 28);
          ctx.lineTo(dx + dw - 12, dy + 28);
          ctx.stroke();

          // 3 Clean KPI skeleton cards
          for (let k = 0; k < 3; k++) {
            const kx = dx + 14 + k * 102;
            const ky = dy + 37;
            ctx.fillStyle = dark ? 'rgba(255,255,255,0.035)' : '#f8fafc';
            ctx.beginPath();
            ctx.roundRect(kx, ky, 93, 32, 9);
            ctx.fill();
            ctx.strokeStyle = dark ? 'rgba(148,163,184,0.12)' : 'rgba(226,232,240,0.9)';
            ctx.stroke();

            ctx.fillStyle = k === 0 ? 'rgba(16,185,129,0.72)' : k === 1 ? 'rgba(20,184,166,0.65)' : 'rgba(14,165,233,0.6)';
            ctx.beginPath();
            ctx.roundRect(kx + 10, ky + 9, 24, 4.5, 2.5);
            ctx.fill();

            ctx.fillStyle = dark ? 'rgba(248,250,252,0.82)' : 'rgba(30,41,59,0.76)';
            ctx.beginPath();
            ctx.roundRect(kx + 10, ky + 19, 44 + (k % 2) * 14, 5.5, 3);
            ctx.fill();
          }

          // Chart inner container
          ctx.fillStyle = dark ? 'rgba(2,6,23,0.5)' : '#f1f5f9';
          ctx.beginPath();
          ctx.roundRect(cx0, cy0, cw, ch, 12);
          ctx.fill();
          ctx.strokeStyle = dark ? 'rgba(148,163,184,0.12)' : 'rgba(203,213,225,0.75)';
          ctx.stroke();

          // Chart gridlines
          ctx.strokeStyle = dark ? 'rgba(148,163,184,0.08)' : 'rgba(148,163,184,0.22)';
          for (let gl = 1; gl <= 3; gl++) {
            const gy = cy0 + (ch / 4) * gl;
            ctx.beginPath();
            ctx.moveTo(cx0 + 10, gy);
            ctx.lineTo(cx0 + cw - 10, gy);
            ctx.stroke();
          }

          // Rising Bars
          const barHeights = [22, 34, 30, 50, 46, 66, 80];
          barHeights.forEach((bhVal, idx) => {
            const bProg = easeOutCubic(clamp((t - (5.25 + idx * 0.06)) / 0.55));
            const actualH = bhVal * bProg;
            const bx = cx0 + 18 + idx * 39;
            const by = cy0 + ch - 12 - actualH;
            const bGrad = ctx.createLinearGradient(bx, by, bx, cy0 + ch - 12);
            bGrad.addColorStop(0, dark ? 'rgba(16,185,129,0.62)' : 'rgba(16,185,129,0.56)');
            bGrad.addColorStop(1, dark ? 'rgba(13,148,136,0.14)' : 'rgba(13,148,136,0.12)');
            ctx.fillStyle = bGrad;
            ctx.beginPath();
            ctx.roundRect(bx, by, 21, actualH, [5, 5, 2, 2]);
            ctx.fill();
          });

          ctx.restore();
        }

        // Rising Statistics Arrow (starts right out of the pyramid burst at 4.95s!)
        const arrowExit = t > 8.15 ? 1 - clamp((t - 8.15) / 0.45) : 1;
        const chartProg = easeOutCubic(clamp((t - 4.95) / 1.35));

        const pts = [
          { x: cx0 + 26, y: cy0 + ch - 22 },
          { x: cx0 + 68, y: cy0 + ch - 40 },
          { x: cx0 + 110, y: cy0 + ch - 34 },
          { x: cx0 + 152, y: cy0 + ch - 56 },
          { x: cx0 + 196, y: cy0 + ch - 52 },
          { x: cx0 + 238, y: cy0 + ch - 74 },
          { x: cx0 + 272, y: cy0 + ch - 89 },
        ];

        const segCount = pts.length - 1;
        const scaled = chartProg * segCount;
        const fullSegs = Math.floor(scaled);
        const partial = scaled - fullSegs;

        if (chartProg > 0.01 && arrowExit > 0.01) {
          ctx.save();
          ctx.globalAlpha = arrowExit;
          ctx.translate(0, slideY);

          let tipX = pts[0].x;
          let tipY = pts[0].y;
          let prevX = pts[0].x;
          let prevY = pts[0].y;

          const activePts: { x: number; y: number }[] = [pts[0]];
          for (let s = 0; s < fullSegs; s++) {
            activePts.push(pts[s + 1]);
            prevX = pts[s].x;
            prevY = pts[s].y;
            tipX = pts[s + 1].x;
            tipY = pts[s + 1].y;
          }
          if (fullSegs < segCount) {
            prevX = pts[fullSegs].x;
            prevY = pts[fullSegs].y;
            tipX = lerp(prevX, pts[fullSegs + 1].x, partial);
            tipY = lerp(prevY, pts[fullSegs + 1].y, partial);
            activePts.push({ x: tipX, y: tipY });
          }

          // Shaded area fill (appears as dashboard settles)
          if (dashAlpha > 0.1) {
            ctx.save();
            ctx.globalAlpha = dashAlpha;
            const areaGrad = ctx.createLinearGradient(0, cy0 + 10, 0, cy0 + ch - 10);
            areaGrad.addColorStop(0, dark ? 'rgba(16,185,129,0.28)' : 'rgba(16,185,129,0.22)');
            areaGrad.addColorStop(1, 'rgba(16,185,129,0)');
            ctx.fillStyle = areaGrad;
            ctx.beginPath();
            ctx.moveTo(activePts[0].x, cy0 + ch - 12);
            activePts.forEach((p) => ctx.lineTo(p.x, p.y));
            ctx.lineTo(tipX, cy0 + ch - 12);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          // Glowing rising trend line
          const lineGrad = ctx.createLinearGradient(cx0, cy0 + ch, cx0 + cw, cy0);
          lineGrad.addColorStop(0, '#0ea5e9');
          lineGrad.addColorStop(0.45, '#10b981');
          lineGrad.addColorStop(1, dark ? '#34d399' : '#059669');
          ctx.strokeStyle = lineGrad;
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.shadowColor = 'rgba(16,185,129,0.65)';
          ctx.shadowBlur = dark ? 10 : 5;

          ctx.beginPath();
          ctx.moveTo(activePts[0].x, activePts[0].y);
          for (let i = 1; i < activePts.length; i++) ctx.lineTo(activePts[i].x, activePts[i].y);
          ctx.stroke();

          // Glowing Arrowhead
          const angle = Math.atan2(tipY - prevY, tipX - prevX);
          ctx.save();
          ctx.translate(tipX, tipY);
          ctx.rotate(angle);
          ctx.fillStyle = dark ? '#34d399' : '#059669';
          ctx.beginPath();
          ctx.moveTo(7.5, 0);
          ctx.lineTo(-5.5, -6);
          ctx.lineTo(-2.5, 0);
          ctx.lineTo(-5.5, 6);
          ctx.closePath();
          ctx.fill();

          if (chartProg > 0.9) {
            const pWave = (t * 2.1) % 1;
            ctx.shadowBlur = 0;
            ctx.strokeStyle = dark
              ? `rgba(52,211,153,${(1 - pWave) * 0.85})`
              : `rgba(5,150,105,${(1 - pWave) * 0.75})`;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(0, 0, 5 + pWave * 15, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();

          // Clean LTR-safe Growth Pill (+24%) once chart reaches top
          if (chartProg > 0.65 && dashAlpha > 0.2) {
            const chipProg = easeOutBack(clamp((chartProg - 0.65) / 0.35));
            const pct = Math.round(lerp(8, 24, clamp((chartProg - 0.65) / 0.35)));
            ctx.save();
            ctx.shadowBlur = 0;
            ctx.globalAlpha = dashAlpha * clamp(chipProg);
            ctx.translate(cx0 + 52, cy0 + 21);
            ctx.scale(chipProg, chipProg);
            ctx.fillStyle = dark ? 'rgba(16,185,129,0.18)' : 'rgba(16,185,129,0.14)';
            ctx.strokeStyle = dark ? 'rgba(52,211,153,0.45)' : 'rgba(5,150,105,0.4)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(-26, -10, 52, 20, 10);
            ctx.fill();
            ctx.stroke();

            ctx.direction = 'ltr';
            ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = dark ? '#34d399' : '#047857';
            ctx.fillText(`+${pct}%`, 0, 0.5);
            ctx.restore();
          }

          ctx.restore();
        }
      }

      // 4-Act Cinema Timeline Pills
      const activeAct = t < 2.65 ? 0 : t < 4.58 ? 1 : t < 5.3 ? 2 : 3;
      for (let i = 0; i < 4; i++) {
        const dotX = W / 2 - 30 + i * 20;
        const dotY = H - 10;
        const isAct = i === activeAct;
        ctx.fillStyle = isAct
          ? '#10b981'
          : dark
          ? 'rgba(148,163,184,0.28)'
          : 'rgba(100,116,139,0.28)';
        ctx.beginPath();
        ctx.roundRect(dotX - (isAct ? 8 : 3), dotY - 2.5, isAct ? 16 : 6, 5, 3);
        ctx.fill();
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="relative w-full flex items-center justify-center">
      <canvas
        ref={canvasRef}
        className="w-full max-w-[400px] h-[265px] block"
        style={{ imageRendering: 'auto' }}
      />
    </div>
  );
};

export default LoginMotionShowcase;
