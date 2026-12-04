import React, { useEffect, useRef } from 'react';

interface LoginMotionShowcaseProps {
  isDark?: boolean;
}

/**
 * LoginMotionShowcase — Snappy 60fps Retina Canvas Motion-Graphics Story (6.8s seamless loop)
 * Supports both Dark Mode & Light Mode seamlessly.
 * Act 1 (0.0s - 1.3s): Glowing energy dot grows swiftly & explodes with streaked particles + shockwave
 * Act 2 (1.15s - 3.9s): Articulated character briskly carries a 3D box & completes the pyramid with sparkles
 * Act 3 (3.7s - 6.8s): Smooth reveal of a modern POS Dashboard with rising bars, area curve & upward arrow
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
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);

    // Deterministic burst particles with streak lengths
    const particles = Array.from({ length: 38 }, (_, i) => {
      const angle = (i / 38) * Math.PI * 2 + (i % 3) * 0.11;
      const speed = 62 + ((i * 41) % 92);
      const size = 1.8 + ((i * 17) % 26) / 11;
      const isEmerald = i % 3 !== 0;
      return { angle, speed, size, isEmerald };
    });

    // Completion sparkles around pyramid apex
    const sparkles = Array.from({ length: 12 }, (_, i) => ({
      angle: (i / 12) * Math.PI * 2,
      dist: 24 + (i % 3) * 14,
      size: 2.2 + (i % 2) * 1.2,
    }));

    const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v));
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

    const drawBox = (
      x: number,
      y: number,
      w: number,
      h: number,
      highlight: boolean,
      alpha: number,
      dark: boolean
    ) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      const depthX = 8;
      const depthY = -6;

      // Top face
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + depthX, y + depthY);
      ctx.lineTo(x + w + depthX, y + depthY);
      ctx.lineTo(x + w, y);
      ctx.closePath();
      ctx.fillStyle = highlight
        ? '#34d399'
        : dark
        ? '#334155'
        : '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = highlight
        ? 'rgba(167,243,208,0.9)'
        : dark
        ? 'rgba(148,163,184,0.35)'
        : 'rgba(100,116,139,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Right side face
      ctx.beginPath();
      ctx.moveTo(x + w, y);
      ctx.lineTo(x + w + depthX, y + depthY);
      ctx.lineTo(x + w + depthX, y + h + depthY);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      ctx.fillStyle = highlight
        ? '#047857'
        : dark
        ? '#0f172a'
        : '#cbd5e1';
      ctx.fill();
      ctx.strokeStyle = highlight
        ? 'rgba(52,211,153,0.65)'
        : dark
        ? 'rgba(148,163,184,0.25)'
        : 'rgba(100,116,139,0.3)';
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
      ctx.roundRect(x, y, w, h, 3.5);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = highlight
        ? 'rgba(167,243,208,0.9)'
        : dark
        ? 'rgba(16,185,129,0.4)'
        : 'rgba(5,150,105,0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Tape mark
      ctx.fillStyle = highlight
        ? 'rgba(255,255,255,0.5)'
        : dark
        ? 'rgba(16,185,129,0.45)'
        : 'rgba(5,150,105,0.35)';
      ctx.fillRect(x + w * 0.37, y + 1, w * 0.26, 5.5);
      ctx.restore();
    };

    const drawCharacter = (
      cx: number,
      groundY: number,
      walkPhase: number,
      holdingBox: boolean,
      armLift: number,
      alpha: number,
      dark: boolean
    ) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      const stride = Math.sin(walkPhase) * 10;
      const bob = Math.abs(Math.sin(walkPhase)) * 2.8;
      const hipY = groundY - 26 - bob;
      const shoulderY = hipY - 23;
      const headY = shoulderY - 12;

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Ground shadow
      ctx.fillStyle = dark ? 'rgba(0,0,0,0.4)' : 'rgba(15,23,42,0.12)';
      ctx.beginPath();
      ctx.ellipse(cx, groundY + 1, 15, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Back leg
      ctx.strokeStyle = dark ? '#64748b' : '#94a3b8';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(cx, hipY);
      ctx.lineTo(cx - stride * 0.75, groundY - 11);
      ctx.lineTo(cx - stride, groundY);
      ctx.stroke();

      // Front leg
      ctx.strokeStyle = dark ? '#cbd5e1' : '#334155';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(cx, hipY);
      ctx.lineTo(cx + stride * 0.75, groundY - 11);
      ctx.lineTo(cx + stride, groundY);
      ctx.stroke();

      // Torso (modern vest look)
      const lean = holdingBox ? -3.5 : 0;
      ctx.strokeStyle = dark ? '#f1f5f9' : '#1e293b';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(cx, hipY);
      ctx.lineTo(cx + lean, shoulderY);
      ctx.stroke();

      // Emerald accent collar stripe
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx + lean - 2, shoulderY + 3);
      ctx.lineTo(cx + lean + 2, shoulderY + 3);
      ctx.stroke();

      // Head
      ctx.beginPath();
      ctx.arc(cx + lean, headY, 7.8, 0, Math.PI * 2);
      ctx.fillStyle = dark ? '#f8fafc' : '#0f172a';
      ctx.fill();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Arms
      const handX = cx - 20 - armLift * 6;
      const handY = shoulderY + 6 - armLift * 25;
      ctx.strokeStyle = dark ? '#cbd5e1' : '#334155';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(cx + lean, shoulderY + 3);
      ctx.lineTo(cx - 10, shoulderY + 11 - armLift * 14);
      ctx.lineTo(handX, handY);
      ctx.stroke();

      if (holdingBox) {
        drawBox(handX - 24, handY - 22, 34, 24, true, alpha, dark);
      }
      ctx.restore();
    };

    const LOOP_SEC = 6.8;
    const startTime = performance.now();
    let rafId = 0;

    const render = (now: number) => {
      const dark = isDarkRef.current;
      const t = ((now - startTime) / 1000) % LOOP_SEC;
      ctx.clearRect(0, 0, W, H);

      // Subtle architectural grid
      ctx.save();
      ctx.strokeStyle = dark ? 'rgba(148,163,184,0.06)' : 'rgba(15,23,42,0.05)';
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

      const centerX = W / 2;
      const centerY = H / 2 - 6;

      // ================================================================
      // ACT 1 (0.0s -> 1.35s): Snappy Growing Dot + Streaked Explosion
      // ================================================================
      if (t < 1.38) {
        if (t < 0.72) {
          const grow = easeInOutCubic(t / 0.72);
          const pulse = Math.sin(t * 22) * 1.8 * grow;
          const r = 5 + grow * 25 + pulse;

          const aura = ctx.createRadialGradient(centerX, centerY, r * 0.15, centerX, centerY, r * 3.4);
          aura.addColorStop(0, dark ? 'rgba(16,185,129,0.6)' : 'rgba(16,185,129,0.38)');
          aura.addColorStop(0.5, dark ? 'rgba(124,58,237,0.24)' : 'rgba(124,58,237,0.16)');
          aura.addColorStop(1, 'rgba(16,185,129,0)');
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(centerX, centerY, r * 3.4, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = dark
            ? `rgba(52,211,153,${0.3 + grow * 0.6})`
            : `rgba(5,150,105,${0.35 + grow * 0.55})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(centerX, centerY, r + 9 + Math.sin(t * 16) * 2.5, 0, Math.PI * 2);
          ctx.stroke();

          const core = ctx.createRadialGradient(centerX - r * 0.25, centerY - r * 0.25, 2, centerX, centerY, r);
          core.addColorStop(0, '#ecfdf5');
          core.addColorStop(0.42, '#10b981');
          core.addColorStop(1, '#7c3aed');
          ctx.fillStyle = core;
          ctx.beginPath();
          ctx.arc(centerX, centerY, r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const bt = clamp((t - 0.72) / 0.64);
          const easeB = easeOutCubic(bt);
          const fade = 1 - bt;

          if (bt < 0.35) {
            const flashAlpha = (1 - bt / 0.35) * (dark ? 0.65 : 0.45);
            const flash = ctx.createRadialGradient(centerX, centerY, 4, centerX, centerY, 130 * easeB + 26);
            flash.addColorStop(0, `rgba(236,253,245,${flashAlpha})`);
            flash.addColorStop(0.5, `rgba(16,185,129,${flashAlpha * 0.55})`);
            flash.addColorStop(1, 'rgba(16,185,129,0)');
            ctx.fillStyle = flash;
            ctx.beginPath();
            ctx.arc(centerX, centerY, 130 * easeB + 26, 0, Math.PI * 2);
            ctx.fill();
          }

          // Dual shockwaves
          ctx.strokeStyle = dark
            ? `rgba(52,211,153,${fade * 0.9})`
            : `rgba(5,150,105,${fade * 0.85})`;
          ctx.lineWidth = 2.8 * fade + 0.6;
          ctx.beginPath();
          ctx.arc(centerX, centerY, 18 + easeB * 145, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = dark
            ? `rgba(168,85,247,${fade * 0.65})`
            : `rgba(124,58,237,${fade * 0.55})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(centerX, centerY, 10 + easeB * 105, 0, Math.PI * 2);
          ctx.stroke();

          // Streaked kinetic burst particles
          particles.forEach((p) => {
            const dist = easeB * p.speed * 1.55;
            const tailDist = Math.max(0, dist - 14 * fade);
            const px = centerX + Math.cos(p.angle) * dist;
            const py = centerY + Math.sin(p.angle) * dist;
            const tx = centerX + Math.cos(p.angle) * tailDist;
            const ty = centerY + Math.sin(p.angle) * tailDist;
            const col = p.isEmerald
              ? (dark ? `rgba(52,211,153,${fade})` : `rgba(5,150,105,${fade})`)
              : (dark ? `rgba(192,132,252,${fade})` : `rgba(124,58,237,${fade})`);

            ctx.strokeStyle = col;
            ctx.lineWidth = p.size * 0.85;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(px, py);
            ctx.stroke();
          });
        }
      }

      // ================================================================
      // ACT 2 (1.15s -> 3.95s): Brisk Character Builds Pyramid
      // ================================================================
      if (t >= 1.15 && t <= 3.95) {
        const enterAlpha = clamp((t - 1.15) / 0.28);
        const exitAlpha = t > 3.6 ? 1 - clamp((t - 3.6) / 0.35) : 1;
        const sceneAlpha = enterAlpha * exitAlpha;

        const groundY = 205;
        const bw = 38;
        const bh = 27;
        const gap = 3;
        const pyrCenterX = 165;

        // Ground line
        ctx.save();
        ctx.globalAlpha = sceneAlpha * 0.7;
        const gLine = ctx.createLinearGradient(55, groundY, 345, groundY);
        gLine.addColorStop(0, 'rgba(16,185,129,0)');
        gLine.addColorStop(0.5, dark ? 'rgba(16,185,129,0.55)' : 'rgba(5,150,105,0.45)');
        gLine.addColorStop(1, 'rgba(124,58,237,0)');
        ctx.strokeStyle = gLine;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(55, groundY + 1);
        ctx.lineTo(345, groundY + 1);
        ctx.stroke();
        ctx.restore();

        // Base row (3 boxes) — snappy stagger
        const baseY = groundY - bh;
        const row1Start = pyrCenterX - (bw * 3 + gap * 2) / 2;
        const b1 = easeOutBack(clamp((t - 1.18) / 0.24));
        const b2 = easeOutBack(clamp((t - 1.25) / 0.24));
        const b3 = easeOutBack(clamp((t - 1.32) / 0.24));
        drawBox(row1Start, baseY - (1 - b1) * 16, bw, bh, false, sceneAlpha * clamp(b1), dark);
        drawBox(row1Start + bw + gap, baseY - (1 - b2) * 16, bw, bh, false, sceneAlpha * clamp(b2), dark);
        drawBox(row1Start + (bw + gap) * 2, baseY - (1 - b3) * 16, bw, bh, false, sceneAlpha * clamp(b3), dark);

        // Middle row (2 boxes)
        const midY = baseY - bh - 2;
        const row2Start = pyrCenterX - (bw * 2 + gap) / 2;
        const m1 = easeOutBack(clamp((t - 1.40) / 0.24));
        const m2 = easeOutBack(clamp((t - 1.48) / 0.24));
        drawBox(row2Start, midY - (1 - m1) * 16, bw, bh, false, sceneAlpha * clamp(m1), dark);
        drawBox(row2Start + bw + gap, midY - (1 - m2) * 16, bw, bh, false, sceneAlpha * clamp(m2), dark);

        const apexX = pyrCenterX - bw / 2;
        const apexY = midY - bh - 2;

        // Character walks in briskly (1.3s -> 2.55s) & places box (2.55s -> 3.05s)
        const walkProgress = clamp((t - 1.3) / 1.25);
        const charX = 355 - easeOutCubic(walkProgress) * 102;
        const isWalking = t >= 1.3 && t < 2.55;
        const walkPhase = isWalking ? (t - 1.3) * 16 : 0;
        const liftProgress = clamp((t - 2.55) / 0.48);
        const placed = t >= 3.03;

        if (!placed) {
          ctx.save();
          ctx.globalAlpha = sceneAlpha * (0.4 + Math.sin(t * 10) * 0.22);
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = dark ? '#34d399' : '#059669';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(apexX, apexY, bw, bh);
          ctx.restore();

          if (liftProgress < 0.65) {
            drawCharacter(charX, groundY, walkPhase, true, easeInOutCubic(liftProgress / 0.65), sceneAlpha, dark);
          } else {
            const fly = easeOutCubic((liftProgress - 0.65) / 0.35);
            const startBoxX = charX - 50;
            const startBoxY = groundY - 86;
            const curBx = startBoxX + (apexX - startBoxX) * fly;
            const curBy = startBoxY + (apexY - startBoxY) * fly - Math.sin(fly * Math.PI) * 18;
            drawCharacter(charX, groundY, 0, false, 1 - fly * 0.45, sceneAlpha, dark);
            drawBox(curBx, curBy, bw, bh, true, sceneAlpha, dark);
          }
        } else {
          const celeb = clamp((t - 3.03) / 0.62);
          drawCharacter(charX, groundY, 0, false, 0.35 * (1 - celeb), sceneAlpha, dark);

          // Completion halo + radiating sparkles
          const glow = ctx.createRadialGradient(pyrCenterX, apexY + 14, 6, pyrCenterX, apexY + 14, 98 * easeOutCubic(celeb) + 18);
          glow.addColorStop(0, `rgba(16,185,129,${(1 - celeb * 0.4) * (dark ? 0.5 : 0.32) * sceneAlpha})`);
          glow.addColorStop(1, 'rgba(16,185,129,0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(pyrCenterX, apexY + 14, 98 * easeOutCubic(celeb) + 18, 0, Math.PI * 2);
          ctx.fill();

          sparkles.forEach((sp, i) => {
            const spD = sp.dist * (0.4 + easeOutCubic(celeb) * 0.9);
            const sx = pyrCenterX + 4 + Math.cos(sp.angle) * spD;
            const sy = apexY + 10 + Math.sin(sp.angle) * spD;
            ctx.fillStyle = i % 2 === 0
              ? `rgba(16,185,129,${(1 - celeb) * sceneAlpha})`
              : `rgba(124,58,237,${(1 - celeb) * sceneAlpha})`;
            ctx.beginPath();
            ctx.arc(sx, sy, sp.size * (1 - celeb * 0.4), 0, Math.PI * 2);
            ctx.fill();
          });

          drawBox(apexX, apexY, bw, bh, true, sceneAlpha, dark);

          // Crisp Checkmark Badge
          const ckScale = easeOutBack(clamp((t - 3.06) / 0.28));
          ctx.save();
          ctx.globalAlpha = sceneAlpha;
          ctx.translate(pyrCenterX + 4, apexY - 22);
          ctx.scale(ckScale, ckScale);
          ctx.beginPath();
          ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
          ctx.fillStyle = '#10b981';
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(-4.5, 0.5);
          ctx.lineTo(-1, 4);
          ctx.lineTo(5, -3.5);
          ctx.stroke();
          ctx.restore();
        }
      }

      // ================================================================
      // ACT 3 (3.72s -> 6.8s): Modern Dashboard with Rising Indicator
      // ================================================================
      if (t >= 3.72) {
        const enter = easeOutCubic(clamp((t - 3.72) / 0.42));
        const exit = t > 6.38 ? 1 - clamp((t - 6.38) / 0.42) : 1;
        const dashAlpha = enter * exit;
        const slideY = (1 - enter) * 16;

        ctx.save();
        ctx.globalAlpha = dashAlpha;
        ctx.translate(0, slideY);

        const dx = 38;
        const dy = 24;
        const dw = 324;
        const dh = 198;

        // Ambient glow behind dashboard
        const dGlow = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 165);
        dGlow.addColorStop(0, dark ? 'rgba(16,185,129,0.24)' : 'rgba(16,185,129,0.16)');
        dGlow.addColorStop(0.6, dark ? 'rgba(124,58,237,0.13)' : 'rgba(124,58,237,0.09)');
        dGlow.addColorStop(1, 'rgba(16,185,129,0)');
        ctx.fillStyle = dGlow;
        ctx.beginPath();
        ctx.arc(W / 2, H / 2, 165, 0, Math.PI * 2);
        ctx.fill();

        // Dashboard Glass Frame (adapts to Dark & Light)
        const frameGrad = ctx.createLinearGradient(dx, dy, dx, dy + dh);
        if (dark) {
          frameGrad.addColorStop(0, 'rgba(30,41,59,0.94)');
          frameGrad.addColorStop(1, 'rgba(15,23,42,0.98)');
        } else {
          frameGrad.addColorStop(0, '#ffffff');
          frameGrad.addColorStop(1, '#f8fafc');
        }
        ctx.beginPath();
        ctx.roundRect(dx, dy, dw, dh, 18);
        ctx.fillStyle = frameGrad;
        ctx.fill();
        ctx.strokeStyle = dark ? 'rgba(148,163,184,0.22)' : 'rgba(148,163,184,0.35)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Top window chrome dots
        ctx.fillStyle = '#10b981';
        ctx.beginPath(); ctx.arc(dx + 16, dy + 15, 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#a855f7';
        ctx.beginPath(); ctx.arc(dx + 27, dy + 15, 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = dark ? '#475569' : '#cbd5e1';
        ctx.beginPath(); ctx.arc(dx + 38, dy + 15, 3, 0, Math.PI * 2); ctx.fill();

        // Live emerald pill in top right of dashboard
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

        // 3 Abstract KPI skeleton tiles
        for (let k = 0; k < 3; k++) {
          const kx = dx + 14 + k * 102;
          const ky = dy + 37;
          ctx.fillStyle = dark ? 'rgba(255,255,255,0.035)' : '#f8fafc';
          ctx.beginPath();
          ctx.roundRect(kx, ky, 93, 32, 9);
          ctx.fill();
          ctx.strokeStyle = dark ? 'rgba(148,163,184,0.12)' : 'rgba(226,232,240,0.9)';
          ctx.stroke();

          ctx.fillStyle = k === 0 ? 'rgba(16,185,129,0.65)' : k === 1 ? 'rgba(124,58,237,0.6)' : 'rgba(14,165,233,0.55)';
          ctx.beginPath();
          ctx.roundRect(kx + 10, ky + 9, 24, 4.5, 2.5);
          ctx.fill();

          ctx.fillStyle = dark ? 'rgba(248,250,252,0.8)' : 'rgba(30,41,59,0.75)';
          ctx.beginPath();
          ctx.roundRect(kx + 10, ky + 19, 44 + (k % 2) * 14, 5.5, 3);
          ctx.fill();
        }

        // Main Chart Stage
        const cx0 = dx + 14;
        const cy0 = dy + 78;
        const cw = dw - 28;
        const ch = 106;
        ctx.fillStyle = dark ? 'rgba(2,6,23,0.48)' : '#f1f5f9';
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

        // Snappy Rising Bars
        const barHeights = [22, 34, 30, 50, 46, 66, 80];
        const chartProg = easeOutCubic(clamp((t - 3.92) / 1.05));
        barHeights.forEach((bhVal, idx) => {
          const bProg = easeOutCubic(clamp((t - (3.88 + idx * 0.055)) / 0.55));
          const actualH = bhVal * bProg;
          const bx = cx0 + 18 + idx * 39;
          const by = cy0 + ch - 12 - actualH;
          const bGrad = ctx.createLinearGradient(bx, by, bx, cy0 + ch - 12);
          bGrad.addColorStop(0, dark ? 'rgba(16,185,129,0.58)' : 'rgba(16,185,129,0.55)');
          bGrad.addColorStop(1, dark ? 'rgba(124,58,237,0.14)' : 'rgba(124,58,237,0.12)');
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.roundRect(bx, by, 21, actualH, [5, 5, 2, 2]);
          ctx.fill();
        });

        // Rising Trend Line + Shaded Area + Glowing Upward Arrow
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

        if (chartProg > 0.01) {
          ctx.save();
          let tipX = pts[0].x;
          let tipY = pts[0].y;
          let prevX = pts[0].x;
          let prevY = pts[0].y;

          // Build active path points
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
            tipX = prevX + (pts[fullSegs + 1].x - prevX) * partial;
            tipY = prevY + (pts[fullSegs + 1].y - prevY) * partial;
            activePts.push({ x: tipX, y: tipY });
          }

          // Subtle area fill under rising curve
          const areaGrad = ctx.createLinearGradient(0, cy0 + 10, 0, cy0 + ch - 10);
          areaGrad.addColorStop(0, dark ? 'rgba(16,185,129,0.26)' : 'rgba(16,185,129,0.22)');
          areaGrad.addColorStop(1, 'rgba(16,185,129,0)');
          ctx.fillStyle = areaGrad;
          ctx.beginPath();
          ctx.moveTo(activePts[0].x, cy0 + ch - 12);
          activePts.forEach(p => ctx.lineTo(p.x, p.y));
          ctx.lineTo(tipX, cy0 + ch - 12);
          ctx.closePath();
          ctx.fill();

          // Glowing stroke
          const lineGrad = ctx.createLinearGradient(cx0, cy0 + ch, cx0 + cw, cy0);
          lineGrad.addColorStop(0, '#7c3aed');
          lineGrad.addColorStop(0.5, '#10b981');
          lineGrad.addColorStop(1, dark ? '#34d399' : '#059669');
          ctx.strokeStyle = lineGrad;
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.shadowColor = 'rgba(16,185,129,0.6)';
          ctx.shadowBlur = dark ? 10 : 5;

          ctx.beginPath();
          ctx.moveTo(activePts[0].x, activePts[0].y);
          for (let i = 1; i < activePts.length; i++) ctx.lineTo(activePts[i].x, activePts[i].y);
          ctx.stroke();

          // Glowing Arrowhead pointing upward
          const angle = Math.atan2(tipY - prevY, tipX - prevX);
          ctx.translate(tipX, tipY);
          ctx.rotate(angle);
          ctx.fillStyle = dark ? '#34d399' : '#059669';
          ctx.beginPath();
          ctx.moveTo(7, 0);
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
        }

        ctx.restore();
      }

      // 3-Act Cinema Timeline Dots
      const activeAct = t < 1.3 ? 0 : t < 3.85 ? 1 : 2;
      for (let i = 0; i < 3; i++) {
        const dotX = W / 2 - 22 + i * 22;
        const dotY = H - 10;
        const isAct = i === activeAct;
        ctx.fillStyle = isAct
          ? '#10b981'
          : dark
          ? 'rgba(148,163,184,0.28)'
          : 'rgba(100,116,139,0.28)';
        ctx.beginPath();
        ctx.roundRect(dotX - (isAct ? 9 : 3), dotY - 2.5, isAct ? 18 : 6, 5, 3);
        ctx.fill();
      }

      rafId = requestAnimationFrame(render);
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
