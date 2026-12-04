import React, { useEffect, useRef } from 'react';
import { LuciState } from '../types';

interface OrbCanvasProps {
  state: LuciState;
  audioLevel?: number;
  speechBump?: number;
  hasStarted?: boolean;
  mode?: 'normal' | 'compact' | 'expanded';
  sizeVariant?: 'default' | 'mini' | 'otp';
  hideLabel?: boolean;
  onOrbClick?: () => void;
}

const ROTULOS: Record<LuciState, string> = {
  idle: 'pronta',
  listening: 'a ouvir',
  thinking: 'a pensar',
  speaking: 'a falar',
};

export const OrbCanvas: React.FC<OrbCanvasProps> = ({
  state,
  audioLevel = 0,
  speechBump = 0,
  hasStarted = false,
  mode = 'normal',
  sizeVariant = 'default',
  hideLabel = false,
  onOrbClick,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tiltRef = useRef({ x: 0, y: 0, xs: 0, ys: 0 });
  const animRef = useRef<number | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;
  const audioLevelRef = useRef(audioLevel);
  audioLevelRef.current = audioLevel;
  const speechBumpRef = useRef(speechBump);
  speechBumpRef.current = speechBump;
  const sizeVariantRef = useRef(sizeVariant);
  sizeVariantRef.current = sizeVariant;
  const hideLabelRef = useRef(hideLabel);
  hideLabelRef.current = hideLabel;

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      tiltRef.current.y = (e.clientX / window.innerWidth - 0.5) * 0.75;
      tiltRef.current.x = (e.clientY / window.innerHeight - 0.5) * 0.45;
    };
    window.addEventListener('pointermove', handlePointerMove);
    return () => window.removeEventListener('pointermove', handlePointerMove);
  }, []);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    let W = 0;
    let H = 0;
    let dpr = 1;
    const dimensionar = () => {
      const r = cv.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = cv.clientWidth || cv.offsetWidth || r.width;
      H = cv.clientHeight || cv.offsetHeight || r.height;
      cv.width = Math.max(1, Math.round(W * dpr));
      cv.height = Math.max(1, Math.round(H * dpr));
    };

    const resizeObserver = new ResizeObserver(dimensionar);
    resizeObserver.observe(cv);
    dimensionar();

    // High-density Fibonacci lattice for crisp glowing nodes over the dark core
    const N = window.innerWidth < 600 ? 960 : 1450;
    const pts: Array<{ x: number; y: number; z: number }> = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = golden * i;
      pts.push({ x: Math.cos(th) * r, y, z: Math.sin(th) * r });
    }

    const PX = new Float32Array(N);
    const PY = new Float32Array(N);
    const PS = new Float32Array(N);
    const PR = new Uint8Array(N);
    const PG = new Uint8Array(N);
    const PB = new Uint8Array(N);
    const PA = new Float32Array(N);

    let t = 0;
    let last = performance.now();
    let rotY = 0;
    let level = 0;
    let bump = 0;
    const rotX = -0.24;

    const strokeOrbitHalf = (
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      rot: number,
      startAngle: number,
      endAngle: number,
      strokeStyle: string | CanvasGradient,
      lineWidth: number
    ) => {
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = strokeStyle;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, Math.max(1, ry), rot, startAngle, endAngle);
      ctx.stroke();
    };

    const makeRingGradient = (
      cx: number,
      cy: number,
      rx: number,
      rot: number,
      alphaLeft: number,
      alphaMid: number,
      alphaRight: number
    ) => {
      const dx = Math.cos(rot) * rx;
      const dy = Math.sin(rot) * rx;
      const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
      grad.addColorStop(0, `rgba(140, 255, 42, ${alphaLeft.toFixed(3)})`);
      grad.addColorStop(0.32, `rgba(175, 255, 65, ${alphaMid.toFixed(3)})`);
      grad.addColorStop(0.68, `rgba(45, 245, 195, ${alphaMid.toFixed(3)})`);
      grad.addColorStop(1, `rgba(0, 229, 255, ${alphaRight.toFixed(3)})`);
      return grad;
    };

    const desenhar = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const cx = W / 2;
      const isMini = sizeVariantRef.current === 'mini';
      const isOtp = sizeVariantRef.current === 'otp';
      const cy = hideLabelRef.current || isMini || isOtp ? H * 0.5 : H * 0.45;
      const R = isMini
        ? Math.min(W, H) * 0.29
        : isOtp
          ? Math.min(W, H) * 0.28
          : Math.min(W * 0.33, H * 0.34);
      const safeR = Math.max(5, R);
      const ringScale = isMini ? 0.72 : isOtp ? 0.88 : 1;
      const activeBoost = Math.max(0, level);

      // 1. Ambient dual-tone cyan (left/bottom) + neon-green (right) aura
      const auraCyan = ctx.createRadialGradient(
        cx - safeR * 0.36,
        cy + safeR * 0.16,
        safeR * 0.1,
        cx - safeR * 0.2,
        cy + safeR * 0.1,
        safeR * (1.85 + activeBoost * 0.55)
      );
      auraCyan.addColorStop(0, `rgba(0, 229, 255, ${(0.16 + activeBoost * 0.2).toFixed(3)})`);
      auraCyan.addColorStop(0.55, `rgba(0, 210, 235, ${(0.06 + activeBoost * 0.08).toFixed(3)})`);
      auraCyan.addColorStop(1, 'rgba(0, 229, 255, 0)');
      ctx.fillStyle = auraCyan;
      ctx.fillRect(0, 0, W, H);

      const auraGreen = ctx.createRadialGradient(
        cx + safeR * 0.38,
        cy - safeR * 0.08,
        safeR * 0.1,
        cx + safeR * 0.25,
        cy,
        safeR * (1.85 + activeBoost * 0.55)
      );
      auraGreen.addColorStop(0, `rgba(120, 255, 45, ${(0.16 + activeBoost * 0.22).toFixed(3)})`);
      auraGreen.addColorStop(0.55, `rgba(80, 240, 60, ${(0.05 + activeBoost * 0.08).toFixed(3)})`);
      auraGreen.addColorStop(1, 'rgba(120, 255, 45, 0)');
      ctx.fillStyle = auraGreen;
      ctx.fillRect(0, 0, W, H);

      // Ring geometry matching reference orientation
      const ring1Rx = safeR * 1.58;
      const ring1Ry = safeR * 0.36;
      const ring1Rot = -0.45 + tiltRef.current.ys * 0.24;

      const ring2Rx = safeR * 1.45;
      const ring2Ry = safeR * 0.44;
      const ring2Rot = 0.24 + tiltRef.current.xs * 0.22;

      const ring3Rx = safeR * 1.68;
      const ring3Ry = safeR * 0.54;
      const ring3Rot = -0.18 + tiltRef.current.ys * 0.15;

      // 2. Back halves of all orbital rings (occluded behind dark sphere core)
      strokeOrbitHalf(
        cx,
        cy,
        ring3Rx,
        ring3Ry,
        ring3Rot,
        Math.PI,
        Math.PI * 2,
        makeRingGradient(cx, cy, ring3Rx, ring3Rot, 0.2, 0.25, 0.25),
        0.9 * ringScale
      );
      strokeOrbitHalf(
        cx,
        cy,
        ring2Rx,
        ring2Ry,
        ring2Rot,
        Math.PI,
        Math.PI * 2,
        makeRingGradient(cx, cy, ring2Rx, ring2Rot, 0.28, 0.34, 0.32),
        1.0 * ringScale
      );
      strokeOrbitHalf(
        cx,
        cy,
        ring1Rx,
        ring1Ry,
        ring1Rot,
        Math.PI,
        Math.PI * 2,
        makeRingGradient(cx, cy, ring1Rx, ring1Rot, 0.35, 0.48, 0.45),
        1.5 * ringScale
      );

      // Traveling luminous node (back half of orbit, behind sphere core)
      const a = t * (isMini ? 1.85 : isOtp ? 1.35 : 0.95);
      const drawOrbitNode = () => {
        const bx = Math.cos(a) * ring1Rx;
        const by = Math.sin(a) * ring1Ry;
        const rx = cx + bx * Math.cos(ring1Rot) - by * Math.sin(ring1Rot);
        const ry = cy + bx * Math.sin(ring1Rot) + by * Math.cos(ring1Rot);
        const isRightSide = bx > 0;
        const orbColor = isRightSide ? '0, 235, 255' : '165, 255, 55';
        const nodeRadius = (isMini ? 5.5 : 10) + activeBoost * (isMini ? 2.5 : 6);

        const pearlGlow = ctx.createRadialGradient(rx, ry, 0.5, rx, ry, nodeRadius);
        pearlGlow.addColorStop(0, 'rgba(240, 255, 240, 0.95)');
        pearlGlow.addColorStop(0.35, `rgba(${orbColor}, 0.75)`);
        pearlGlow.addColorStop(1, `rgba(${orbColor}, 0)`);
        ctx.fillStyle = pearlGlow;
        ctx.beginPath();
        ctx.arc(rx, ry, nodeRadius, 0, Math.PI * 2);
        ctx.fill();
      };
      if (Math.sin(a) < 0) {
        drawOrbitNode();
      }

      // 3. Solid dark metallic sphere core (occludes back rings & back hemisphere)
      const coreGrad = ctx.createRadialGradient(
        cx - safeR * 0.15,
        cy - safeR * 0.18,
        safeR * 0.08,
        cx,
        cy,
        safeR * 1.02
      );
      coreGrad.addColorStop(0, '#091b20');
      coreGrad.addColorStop(0.55, '#040b0e');
      coreGrad.addColorStop(0.88, '#020608');
      coreGrad.addColorStop(1, '#061a20');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, safeR * 1.01, 0, Math.PI * 2);
      ctx.fill();

      // Subtle rim glow on dark sphere contour (cyan left -> lime right)
      const rimGrad = ctx.createLinearGradient(cx - safeR, cy, cx + safeR, cy);
      rimGrad.addColorStop(0, `rgba(0, 229, 255, ${(0.32 + activeBoost * 0.25).toFixed(3)})`);
      rimGrad.addColorStop(0.5, 'rgba(20, 190, 150, 0.16)');
      rimGrad.addColorStop(1, `rgba(128, 255, 42, ${(0.34 + activeBoost * 0.25).toFixed(3)})`);
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = rimGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, safeR * 1.005, 0, Math.PI * 2);
      ctx.stroke();

      // 4. Project 3D Fibonacci surface nodes
      const ay = rotY + tiltRef.current.ys;
      const ax = rotX + tiltRef.current.xs;
      const cY = Math.cos(ay);
      const sY = Math.sin(ay);
      const cX = Math.cos(ax);
      const sX = Math.sin(ax);

      const f1 = 0.42 * level;
      const tt = t;
      let visibleCount = 0;

      for (let i = 0; i < N; i++) {
        const p = pts[i];
        const d =
          1 +
          f1 *
            (Math.sin(p.x * 3.4 + tt * 2.8) * Math.cos(p.y * 2.8 - tt * 2.2) +
              0.3 * Math.sin(p.z * 5 + tt * 3.2)) +
          0.015 * Math.sin(tt * 1.3 + p.y * 3.5);

        const x = p.x * d;
        const y = p.y * d;
        const z = p.z * d;

        const x1 = x * cY + z * sY;
        const z1 = -x * sY + z * cY;
        const y2 = y * cX - z1 * sX;
        const z2 = y * sX + z1 * cX;

        // Only draw front hemisphere & limb nodes (since core is opaque)
        if (z2 < -0.14) continue;

        const persp = 1 / Math.max(0.3, 1 - z2 * 0.24);
        const depth = Math.min(1, Math.max(0, (z2 + 0.14) / 1.14));

        // Left-to-right color sweep: electric cyan (-1) -> emerald (0) -> neon green (+1)
        const mixLR = Math.min(1, Math.max(0, (x1 + 0.85) / 1.7));
        // Subtle bottom cyan pool boost just like in the reference image
        const bottomCyan = Math.max(0, (y2 - 0.35) * 0.9);
        const effectiveMix = Math.max(0, mixLR - bottomCyan * 0.65);

        const rCol = Math.round(0 + 135 * Math.pow(effectiveMix, 1.25));
        const gCol = Math.round(226 + 29 * effectiveMix);
        const bCol = Math.round(255 - 210 * effectiveMix);

        // Rim & front specular highlight
        const spec = Math.max(0, 0.35 * x1 - 0.35 * y2 + 0.85 * z2);
        const lum = Math.min(1, 0.25 + 0.75 * Math.pow(depth, 0.85) + activeBoost * 0.22);

        PX[visibleCount] = cx + x1 * safeR * persp;
        PY[visibleCount] = cy + y2 * safeR * persp;
        PS[visibleCount] = Math.max(
          0.7,
          (0.95 + 1.25 * Math.pow(depth, 0.75) + 0.35 * spec) *
            Math.max(0.72, safeR / 95) *
            persp
        );
        PR[visibleCount] = Math.min(255, Math.round(rCol + 40 * spec * spec));
        PG[visibleCount] = Math.min(255, Math.round(gCol + 25 * spec * spec));
        PB[visibleCount] = Math.min(255, Math.round(bCol + 35 * spec * spec));
        PA[visibleCount] = Math.min(1, (0.28 + 0.72 * lum) * (z2 < 0 ? 0.5 : 1));
        visibleCount++;
      }

      // Draw crisp glowing sphere dots
      for (let k = 0; k < visibleCount; k++) {
        ctx.fillStyle = `rgba(${PR[k]},${PG[k]},${PB[k]},${PA[k].toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(PX[k], PY[k], PS[k], 0, 6.2832);
        ctx.fill();
      }

      // 5. Front halves of secondary & tertiary rings
      strokeOrbitHalf(
        cx,
        cy,
        ring3Rx,
        ring3Ry,
        ring3Rot,
        0,
        Math.PI,
        makeRingGradient(cx, cy, ring3Rx, ring3Rot, 0.28, 0.42, 0.35),
        1.0 * ringScale
      );
      strokeOrbitHalf(
        cx,
        cy,
        ring2Rx,
        ring2Ry,
        ring2Rot,
        0,
        Math.PI,
        makeRingGradient(cx, cy, ring2Rx, ring2Rot, 0.45, 0.55, 0.5),
        1.15 * ringScale
      );

      // 6. Primary front diagonal energy ribbon (2-pass bloom + crisp bright core)
      const primaryGlowGrad = makeRingGradient(
        cx,
        cy,
        ring1Rx,
        ring1Rot,
        0.35 + activeBoost * 0.25,
        0.48 + activeBoost * 0.25,
        0.38 + activeBoost * 0.25
      );
      strokeOrbitHalf(cx, cy, ring1Rx, ring1Ry, ring1Rot, 0, Math.PI, primaryGlowGrad, 5.5 * ringScale);

      const primaryCoreGrad = makeRingGradient(
        cx,
        cy,
        ring1Rx,
        ring1Rot,
        0.95,
        1.0,
        0.95
      );
      strokeOrbitHalf(cx, cy, ring1Rx, ring1Ry, ring1Rot, 0, Math.PI, primaryCoreGrad, 2.2 * ringScale);

      // Bottom pole cyan-green horizon flare matching reference image
      const poleY = cy + safeR * 1.01;
      const poleFlare = ctx.createRadialGradient(cx, poleY, 1, cx, poleY, safeR * 0.95);
      poleFlare.addColorStop(0, `rgba(180, 255, 245, ${(0.55 + activeBoost * 0.3).toFixed(3)})`);
      poleFlare.addColorStop(0.28, `rgba(0, 229, 255, ${(0.32 + activeBoost * 0.2).toFixed(3)})`);
      poleFlare.addColorStop(1, 'rgba(0, 229, 255, 0)');
      ctx.save();
      ctx.translate(cx, poleY);
      ctx.scale(1, 0.16);
      ctx.translate(-cx, -poleY);
      ctx.fillStyle = poleFlare;
      ctx.beginPath();
      ctx.arc(cx, poleY, safeR * 0.95, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Traveling luminous node (front half of orbit, over sphere)
      if (Math.sin(a) >= 0) {
        drawOrbitNode();
      }
    };

    const quadro = (ts: number) => {
      const dt = Math.max(0.001, Math.min(0.05, (ts - last) / 1000 || 0.016));
      last = ts;
      t += dt;

      const currState = stateRef.current;
      const currAudio = audioLevelRef.current;
      const currBump = speechBumpRef.current;

      let alvo = 0.05 + 0.025 * Math.sin(t * 1.6);
      let vel = sizeVariantRef.current === 'mini' ? 0.85 : sizeVariantRef.current === 'otp' ? 0.7 : 0.22;

      if (currState === 'listening') {
        alvo = Math.max(0.06, currAudio);
        vel = 0.65;
      } else if (currState === 'thinking') {
        alvo = 0.2 + 0.08 * Math.sin(t * 6);
        vel = 1.65;
      } else if (currState === 'speaking') {
        bump = Math.max(bump * Math.pow(0.03, dt), currBump);
        alvo = 0.16 + 0.55 * bump + 0.1 * Math.abs(Math.sin(t * 9));
        vel = 0.85;
      }

      level += (alvo - level) * Math.min(1, dt * 9);
      rotY += dt * (vel + level * 0.85);
      tiltRef.current.xs += (tiltRef.current.x - tiltRef.current.xs) * Math.min(1, dt * 3);
      tiltRef.current.ys += (tiltRef.current.y - tiltRef.current.ys) * Math.min(1, dt * 3);

      if (W > 0 && H > 0) {
        desenhar();
      }

      animRef.current = requestAnimationFrame(quadro);
    };

    animRef.current = requestAnimationFrame(quadro);

    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      resizeObserver.disconnect();
    };
  }, []);

  let heightClass = 'h-[108px] sm:h-[126px]';
  if (sizeVariant === 'mini') {
    heightClass = 'h-11 w-11';
  } else if (sizeVariant === 'otp') {
    heightClass = 'h-[164px] w-[164px]';
  } else if (mode === 'compact') {
    heightClass = 'h-[86px] sm:h-[98px]';
  } else if (mode === 'expanded') {
    heightClass = 'h-[210px] sm:h-[260px]';
  } else if (hasStarted) {
    heightClass = 'h-[92px] sm:h-[104px]';
  }

  const isHighlightedState = state === 'listening' || state === 'speaking';

  return (
    <div
      className={`relative ${
        sizeVariant === 'default' ? 'w-full max-w-3xl mx-auto' : 'inline-flex items-center justify-center'
      } flex flex-col items-center select-none`}
      onClick={onOrbClick}
    >
      <canvas
        ref={canvasRef}
        className={`${
          sizeVariant === 'default' ? 'w-full cursor-pointer' : 'pointer-events-none'
        } transition-all duration-500 ease-out ${heightClass}`}
        aria-label="Esfera 3D da Luci"
      />
      {!hideLabel && (
        <div
          className={`absolute bottom-1 font-mono text-[11px] font-medium tracking-[0.14em] uppercase transition-colors duration-300 pointer-events-none ${
            isHighlightedState ? 'text-[#B4FF39] drop-shadow-[0_0_8px_rgba(180,255,57,0.5)]' : 'text-[#8A939E]'
          }`}
        >
          {ROTULOS[state]}
        </div>
      )}
    </div>
  );
};
