import React, { useEffect, useRef } from 'react';

interface ClairObscurAtmosphereProps {
  subtle?: boolean;
}

interface EmberParticle {
  kind: 'ember' | 'ash';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  blur: number;
  age: number;
  maxAge: number;
  peakAlpha: number;
  phase: number;
  flickerSpeed: number;
  hue: 'scarlet' | 'orange' | 'crimson' | 'gold' | 'ivory';
}

export const ClairObscurAtmosphere: React.FC<ClairObscurAtmosphereProps> = ({ subtle = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layerOpacity = subtle ? 0.55 : 1;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 1;
    let height = 1;
    let dpr = 1;
    let lastTime = performance.now();
    let emberCooldown = 0.08;
    let ashCooldown = 0.14;

    const maxEmbers = subtle ? 14 : 34;
    const maxAsh = subtle ? 12 : 28;
    const particles: EmberParticle[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width || window.innerWidth));
      height = Math.max(1, Math.round(rect.height || window.innerHeight));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const spawnEmber = (prewarm = false) => {
      const hues: Array<'scarlet' | 'orange' | 'crimson'> = ['scarlet', 'orange', 'crimson'];
      const maxAge = 2.6 + Math.random() * 3.4;
      const age = prewarm ? Math.random() * maxAge * 0.72 : 0;
      const startY = height * (0.38 + Math.random() * 0.56);
      const vy = -(18 + Math.random() * 32);
      const vx = 4 + Math.random() * 14;
      particles.push({
        kind: 'ember',
        x: width * (0.02 + Math.random() * 0.36) + vx * age * 0.65,
        y: startY + vy * age,
        vx,
        vy,
        size: 1.8 + Math.random() * (Math.random() < 0.25 ? 8.5 : 3.6),
        blur: Math.random() < 0.3 ? 3 + Math.random() * 4 : 0.8 + Math.random() * 1.8,
        age,
        maxAge,
        peakAlpha: (subtle ? 0.38 : 0.76) * (0.55 + Math.random() * 0.45),
        phase: Math.random() * Math.PI * 2,
        flickerSpeed: 6 + Math.random() * 9,
        hue: hues[Math.floor(Math.random() * hues.length)],
      });
    };

    const spawnAsh = (prewarm = false) => {
      const hues: Array<'gold' | 'ivory'> = ['gold', 'ivory'];
      const maxAge = 3.2 + Math.random() * 4.2;
      const age = prewarm ? Math.random() * maxAge * 0.75 : 0;
      const startY = height * (0.28 + Math.random() * 0.66);
      const vy = -(10 + Math.random() * 20);
      const vx = -(3 + Math.random() * 11);
      particles.push({
        kind: 'ash',
        x: width * (0.60 + Math.random() * 0.37) + vx * age * 0.6,
        y: startY + vy * age,
        vx,
        vy,
        size: 2.0 + Math.random() * (Math.random() < 0.32 ? 9.0 : 4.2),
        blur: Math.random() < 0.35 ? 2.5 + Math.random() * 3.5 : 1 + Math.random() * 1.5,
        age,
        maxAge,
        peakAlpha: (subtle ? 0.32 : 0.62) * (0.5 + Math.random() * 0.5),
        phase: Math.random() * Math.PI * 2,
        flickerSpeed: 2.2 + Math.random() * 3.6,
        hue: hues[Math.floor(Math.random() * hues.length)],
      });
    };

    resize();
    // Pre-populate lightly so menu opens with organic particles already mid-drift
    const initialEmbers = Math.floor(maxEmbers * 0.45);
    const initialAsh = Math.floor(maxAsh * 0.45);
    for (let i = 0; i < initialEmbers; i++) spawnEmber(true);
    for (let i = 0; i < initialAsh; i++) spawnAsh(true);

    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);
    window.addEventListener('resize', resize);

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      let emberCount = 0;
      let ashCount = 0;
      for (let i = 0; i < particles.length; i++) {
        if (particles[i].kind === 'ember') emberCount++;
        else ashCount++;
      }

      emberCooldown -= dt;
      if (emberCooldown <= 0) {
        if (emberCount < maxEmbers) {
          const burst = Math.random() < 0.28 ? 2 : 1;
          for (let b = 0; b < burst && emberCount + b < maxEmbers; b++) {
            spawnEmber(false);
          }
        }
        emberCooldown = (subtle ? 0.24 : 0.11) + Math.random() * (subtle ? 0.45 : 0.32);
      }

      ashCooldown -= dt;
      if (ashCooldown <= 0) {
        if (ashCount < maxAsh) {
          const burst = Math.random() < 0.22 ? 2 : 1;
          for (let b = 0; b < burst && ashCount + b < maxAsh; b++) {
            spawnAsh(false);
          }
        }
        ashCooldown = (subtle ? 0.32 : 0.16) + Math.random() * (subtle ? 0.55 : 0.38);
      }

      ctx.clearRect(0, 0, width, height);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        const life = p.age / p.maxAge;

        // Smooth fade-in and long fade-out cleanly down to 0 before despawn
        const fadeIn = Math.min(1, life / 0.14);
        const fadeOut = Math.max(0, 1 - Math.max(0, (life - 0.36) / 0.64));
        const envelope = fadeIn * fadeOut * fadeOut;

        if (
          p.age >= p.maxAge ||
          envelope <= 0.004 ||
          p.y < -30 ||
          p.x < -40 ||
          p.x > width + 40
        ) {
          particles.splice(i, 1);
          continue;
        }

        const curl = Math.sin(p.age * (p.kind === 'ember' ? 2.4 : 1.35) + p.phase) * (p.kind === 'ember' ? 16 : 9);
        p.x += (p.vx + curl) * dt;
        p.y += p.vy * dt;

        const flicker =
          p.kind === 'ember'
            ? 0.72 + 0.28 * Math.sin(p.age * p.flickerSpeed + p.phase)
            : 0.84 + 0.16 * Math.sin(p.age * p.flickerSpeed + p.phase);
        const alpha = Math.max(0, Math.min(1, p.peakAlpha * envelope * flicker));
        const radius = p.size * (0.72 + 0.35 * (1 - life));
        const outerR = radius + p.blur * 1.4;

        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, outerR);
        if (p.kind === 'ember') {
          if (p.hue === 'orange') {
            grad.addColorStop(0, `rgba(255, 198, 132, ${alpha})`);
            grad.addColorStop(0.42, `rgba(232, 92, 54, ${alpha * 0.75})`);
          } else if (p.hue === 'crimson') {
            grad.addColorStop(0, `rgba(255, 146, 122, ${alpha})`);
            grad.addColorStop(0.45, `rgba(182, 42, 42, ${alpha * 0.72})`);
          } else {
            grad.addColorStop(0, `rgba(255, 174, 136, ${alpha})`);
            grad.addColorStop(0.45, `rgba(218, 66, 52, ${alpha * 0.75})`);
          }
          grad.addColorStop(1, 'rgba(140, 24, 24, 0)');
        } else {
          if (p.hue === 'gold') {
            grad.addColorStop(0, `rgba(248, 232, 196, ${alpha})`);
            grad.addColorStop(0.48, `rgba(202, 176, 128, ${alpha * 0.55})`);
          } else {
            grad.addColorStop(0, `rgba(244, 238, 224, ${alpha * 0.92})`);
            grad.addColorStop(0.5, `rgba(180, 165, 142, ${alpha * 0.45})`);
          }
          grad.addColorStop(1, 'rgba(180, 162, 130, 0)');
        }

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, outerR, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [subtle]);

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 48% 74% at 22% 48%, rgba(86, 24, 26, 0.26) 0%, rgba(44, 38, 36, 0.34) 38%, rgba(12, 11, 12, 0.94) 74%, #060506 100%)',
          opacity: layerOpacity,
        }}
      />
      <div
        aria-hidden="true"
        className="co-smoke-drift-left pointer-events-none absolute -left-24 top-[4%] h-[92%] w-[56%]"
        style={{
          background:
            'conic-gradient(from 195deg at 42% 48%, rgba(102,94,92,0.38) 0deg, transparent 58deg, rgba(68,62,60,0.32) 125deg, transparent 210deg, rgba(124,32,32,0.24) 275deg, transparent 360deg)',
          filter: 'blur(34px)',
          opacity: subtle ? 0.38 : 0.72,
        }}
      />
      <div
        aria-hidden="true"
        className="co-smoke-drift-right pointer-events-none absolute -right-16 top-[8%] h-[84%] w-[48%]"
        style={{
          background:
            'radial-gradient(ellipse 68% 76% at 62% 52%, rgba(112, 102, 84, 0.26) 0%, rgba(46, 40, 34, 0.18) 55%, transparent 100%)',
          filter: 'blur(26px)',
          opacity: subtle ? 0.28 : 0.54,
        }}
      />
      <div
        aria-hidden="true"
        className="co-mist-band pointer-events-none absolute -bottom-8 -left-1/4 h-[38%] w-[150%]"
        style={{
          background:
            'radial-gradient(ellipse 55% 65% at 35% 70%, rgba(154, 124, 78, 0.14) 0%, rgba(42, 34, 32, 0.16) 50%, transparent 100%)',
          filter: 'blur(28px)',
          opacity: subtle ? 0.25 : 0.62,
        }}
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
    </>
  );
};
