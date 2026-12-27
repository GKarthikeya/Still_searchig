import React, { useEffect, useRef } from 'react';

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Bolt {
  points: { x: number; y: number }[];
  branches: { x: number; y: number }[][];
  life: number;
  maxLife: number;
  width: number;
  tone: 'blue' | 'slate';
}

interface PcbTrace {
  points: { x: number; y: number }[];
  lengths: number[];
  totalLength: number;
  phase: number;
  speed: number;
  pulseDelay: number;
  padPulse: number;
}

interface Shockwave {
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  width: number;
  tone: 'blue' | 'slate';
}

function buildJaggedPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  segments: number,
  roughness: number
): { x: number; y: number }[] {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const pts: { x: number; y: number }[] = [{ x: x1, y: y1 }];
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const envelope = Math.sin(t * Math.PI);
    const offset = (Math.random() - 0.5) * 2 * roughness * envelope;
    pts.push({
      x: x1 + dx * t + nx * offset,
      y: y1 + dy * t + ny * offset,
    });
  }
  pts.push({ x: x2, y: y2 });
  return pts;
}

function pointAlongTrace(trace: PcbTrace, dist: number): { x: number; y: number } {
  let remaining = dist;
  for (let i = 0; i < trace.lengths.length; i++) {
    const segLen = trace.lengths[i];
    if (remaining <= segLen || i === trace.lengths.length - 1) {
      const t = segLen > 0 ? Math.max(0, Math.min(1, remaining / segLen)) : 0;
      const a = trace.points[i];
      const b = trace.points[i + 1];
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    remaining -= segLen;
  }
  return trace.points[trace.points.length - 1];
}

function generateTraces(cx: number, cy: number, width: number, height: number): PcbTrace[] {
  const maxDim = Math.max(width, height) * 0.62;
  const baseAngles = [
    -160, -135, -110, -70, -45, -20,
    20, 45, 70, 110, 135, 160,
    -90, 90, 0, 180,
  ];
  const traces: PcbTrace[] = [];

  for (let i = 0; i < baseAngles.length; i++) {
    const rad = (baseAngles[i] * Math.PI) / 180;
    const dirX = Math.cos(rad);
    const dirY = Math.sin(rad);
    const pts: { x: number; y: number }[] = [];

    const startR = 38 + (i % 3) * 14;
    let x = cx + dirX * startR;
    let y = cy + dirY * startR;
    pts.push({ x, y });

    // Segment 1: straight out
    const seg1 = maxDim * (0.18 + (i % 4) * 0.05);
    x += dirX * seg1;
    y += dirY * seg1;
    pts.push({ x, y });

    // Segment 2: 45-degree PCB bend
    const bendSign = i % 2 === 0 ? 1 : -1;
    const bendRad = rad + bendSign * (Math.PI / 4);
    const seg2 = maxDim * (0.14 + ((i + 1) % 3) * 0.04);
    x += Math.cos(bendRad) * seg2;
    y += Math.sin(bendRad) * seg2;
    pts.push({ x, y });

    // Segment 3: resume primary direction to solder pad
    const seg3 = maxDim * (0.16 + ((i + 2) % 3) * 0.06);
    x += dirX * seg3;
    y += dirY * seg3;
    pts.push({ x, y });

    const lengths: number[] = [];
    let totalLength = 0;
    for (let j = 0; j < pts.length - 1; j++) {
      const l = Math.hypot(pts[j + 1].x - pts[j].x, pts[j + 1].y - pts[j].y);
      lengths.push(l);
      totalLength += l;
    }

    traces.push({
      points: pts,
      lengths,
      totalLength,
      phase: (i * 0.13) % 1,
      speed: 0.42 + (i % 4) * 0.08,
      pulseDelay: i * 0.035,
      padPulse: 0,
    });
  }

  return traces;
}

interface ElectricOrderBurstProps {
  /** Increment to trigger a fresh high-voltage surge burst. */
  triggerKey: number;
  /** Optional ref to the badge element so arcs originate precisely from its center. */
  anchorRef?: React.RefObject<HTMLElement | null>;
}

export const ElectricOrderBurst: React.FC<ElectricOrderBurstProps> = ({
  triggerKey,
  anchorRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let traces: PcbTrace[] = [];

    const getOrigin = () => {
      const el = anchorRef?.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        }
      }
      return { x: width / 2, y: height * 0.34 };
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const origin = getOrigin();
      traces = generateTraces(origin.x, origin.y, width, height);
    };

    resize();
    window.addEventListener('resize', resize);

    // Static clean circuit backdrop if user prefers reduced motion
    if (prefersReducedMotion) {
      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
      ctx.lineWidth = 1.25;
      for (const trace of traces) {
        ctx.beginPath();
        ctx.moveTo(trace.points[0].x, trace.points[0].y);
        for (let i = 1; i < trace.points.length; i++) {
          ctx.lineTo(trace.points[i].x, trace.points[i].y);
        }
        ctx.stroke();
        const end = trace.points[trace.points.length - 1];
        ctx.beginPath();
        ctx.arc(end.x, end.y, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = 'rgba(37, 99, 235, 0.3)';
        ctx.stroke();
      }
      return () => {
        window.removeEventListener('resize', resize);
      };
    }

    const sparks: Spark[] = [];
    const bolts: Bolt[] = [];
    const shockwaves: Shockwave[] = [];

    const spawnSparks = (x: number, y: number, count: number, minSpeed: number, maxSpeed: number) => {
      const palette = ['#0f172a', '#1e293b', '#2563eb', '#3b82f6', '#60a5fa'];
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
        sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 0.4 + Math.random() * 0.65,
          size: 1.5 + Math.random() * 2.2,
          color: palette[Math.floor(Math.random() * palette.length)],
        });
      }
    };

    const spawnBolt = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      opts?: { roughness?: number; width?: number; life?: number; tone?: 'blue' | 'slate'; branches?: number }
    ) => {
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const segments = Math.max(6, Math.min(18, Math.floor(dist / 22)));
      const roughness = opts?.roughness ?? Math.min(46, Math.max(14, dist * 0.14));
      const pts = buildJaggedPath(x1, y1, x2, y2, segments, roughness);
      const branches: { x: number; y: number }[][] = [];
      const branchCount = opts?.branches ?? (dist > 120 ? 2 : 1);

      for (let b = 0; b < branchCount; b++) {
        const anchorIdx = Math.floor(pts.length * (0.28 + Math.random() * 0.44));
        const anchor = pts[anchorIdx];
        if (!anchor) continue;
        const baseAngle = Math.atan2(y2 - y1, x2 - x1);
        const branchAngle = baseAngle + (Math.random() > 0.5 ? 1 : -1) * (0.4 + Math.random() * 0.55);
        const branchLen = dist * (0.24 + Math.random() * 0.22);
        const bx = anchor.x + Math.cos(branchAngle) * branchLen;
        const by = anchor.y + Math.sin(branchAngle) * branchLen;
        branches.push(buildJaggedPath(anchor.x, anchor.y, bx, by, 6, Math.max(8, roughness * 0.5)));
      }

      bolts.push({
        points: pts,
        branches,
        life: 0,
        maxLife: opts?.life ?? (0.16 + Math.random() * 0.18),
        width: opts?.width ?? (1.6 + Math.random() * 1.4),
        tone: opts?.tone ?? (Math.random() > 0.35 ? 'blue' : 'slate'),
      });
    };

    const fireSurgeBurst = () => {
      const origin = getOrigin();
      const maxR = Math.min(Math.max(width, height) * 0.65, 680);

      shockwaves.push(
        { radius: 22, maxRadius: maxR, life: 0, maxLife: 0.72, width: 3.5, tone: 'blue' },
        { radius: 18, maxRadius: maxR * 0.78, life: 0, maxLife: 0.56, width: 2.2, tone: 'slate' }
      );

      spawnSparks(origin.x, origin.y, 44, 150, 560);

      // Major forked lightning bolts radiating outward to screen/trace targets
      for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const len = Math.min(width, height) * (0.34 + Math.random() * 0.32);
        const tx = origin.x + Math.cos(angle) * len;
        const ty = origin.y + Math.sin(angle) * len;
        spawnBolt(origin.x, origin.y, tx, ty, {
          width: i % 2 === 0 ? 2.8 : 1.9,
          life: 0.22 + Math.random() * 0.22,
          tone: i % 3 === 0 ? 'slate' : 'blue',
          branches: 2,
        });
        spawnSparks(tx, ty, 5, 45, 160);
      }
    };

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let nextArcAt = 0.14;
    let nextMicroSparkAt = 0.55;
    let burstFlash = 0.9;

    fireSurgeBurst();

    const drawStrokePath = (pts: { x: number; y: number }[]) => {
      if (pts.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const origin = getOrigin();
      ctx.clearRect(0, 0, width, height);

      // Subtle initial radial capacitive charge flash (never harsh strobe)
      if (burstFlash > 0.01) {
        const g = ctx.createRadialGradient(origin.x, origin.y, 12, origin.x, origin.y, Math.max(width, height) * 0.55);
        g.addColorStop(0, `rgba(37, 99, 235, ${0.14 * burstFlash})`);
        g.addColorStop(0.45, `rgba(15, 23, 42, ${0.05 * burstFlash})`);
        g.addColorStop(1, 'rgba(248, 250, 252, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
        burstFlash *= Math.pow(0.08, dt);
      }

      // 1. PCB Circuit Traces + traveling current pulses
      for (const trace of traces) {
        // Base copper/slate track
        ctx.lineWidth = 1.25;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
        drawStrokePath(trace.points);

        // Advance traveling voltage pulse
        const activeTime = Math.max(0, elapsed - trace.pulseDelay);
        const rawProgress = (activeTime * trace.speed + trace.phase) % 1.45;
        const progress = rawProgress <= 1 ? rawProgress : -1;

        if (progress >= 0) {
          const headDist = progress * trace.totalLength;
          const tailDist = Math.max(0, headDist - 68);
          const steps = 10;
          ctx.beginPath();
          for (let s = 0; s <= steps; s++) {
            const p = pointAlongTrace(trace, tailDist + ((headDist - tailDist) * s) / steps);
            if (s === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          }
          const head = pointAlongTrace(trace, headDist);
          const tail = pointAlongTrace(trace, tailDist);
          const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
          grad.addColorStop(0, 'rgba(37, 99, 235, 0)');
          grad.addColorStop(0.65, 'rgba(37, 99, 235, 0.55)');
          grad.addColorStop(1, 'rgba(15, 23, 42, 0.92)');
          ctx.strokeStyle = grad;
          ctx.lineWidth = 2.2;
          ctx.lineCap = 'round';
          ctx.stroke();

          // Bright leading charge bead
          ctx.beginPath();
          ctx.arc(head.x, head.y, 2.6, 0, Math.PI * 2);
          ctx.fillStyle = '#2563eb';
          ctx.fill();

          if (progress > 0.94) {
            trace.padPulse = 1;
          }
        }

        // Solder pad node at end of trace
        const end = trace.points[trace.points.length - 1];
        trace.padPulse = Math.max(0, trace.padPulse - dt * 1.9);
        if (trace.padPulse > 0.05) {
          ctx.beginPath();
          ctx.arc(end.x, end.y, 4 + (1 - trace.padPulse) * 9, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(37, 99, 235, ${trace.padPulse * 0.45})`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(end.x, end.y, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = trace.padPulse > 0.25 ? '#2563eb' : '#ffffff';
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = trace.padPulse > 0.25 ? '#0f172a' : 'rgba(15, 23, 42, 0.22)';
        ctx.stroke();
      }

      // 2. Scheduled follow-up crackling lightning arcs
      if (elapsed < 1.55 && elapsed >= nextArcAt) {
        nextArcAt = elapsed + 0.09 + Math.random() * 0.14;
        const burstCount = elapsed < 0.7 ? 3 : 2;
        for (let k = 0; k < burstCount; k++) {
          const angle = Math.random() * Math.PI * 2;
          const len = Math.min(width, height) * (0.24 + Math.random() * 0.3);
          const tx = origin.x + Math.cos(angle) * len;
          const ty = origin.y + Math.sin(angle) * len;
          spawnBolt(origin.x, origin.y, tx, ty, {
            width: 1.5 + Math.random() * 1.4,
            life: 0.14 + Math.random() * 0.15,
            tone: Math.random() > 0.35 ? 'blue' : 'slate',
            branches: Math.random() > 0.4 ? 2 : 1,
          });
          if (Math.random() > 0.4) {
            spawnSparks(tx, ty, 4, 40, 140);
          }
        }
      } else if (elapsed >= 1.55 && elapsed >= nextArcAt) {
        // Ongoing subtle electric halo arcs right around the central checkmark badge
        nextArcAt = elapsed + 0.45 + Math.random() * 0.85;
        const a1 = Math.random() * Math.PI * 2;
        const a2 = a1 + (Math.random() > 0.5 ? 1 : -1) * (0.9 + Math.random() * 1.2);
        const r1 = 30;
        const r2 = 46 + Math.random() * 44;
        spawnBolt(
          origin.x + Math.cos(a1) * r1,
          origin.y + Math.sin(a1) * r1,
          origin.x + Math.cos(a2) * r2,
          origin.y + Math.sin(a2) * r2,
          { roughness: 14, width: 1.45, life: 0.16, tone: 'blue', branches: 1 }
        );
        if (elapsed >= nextMicroSparkAt) {
          nextMicroSparkAt = elapsed + 0.9 + Math.random() * 1.1;
          spawnSparks(origin.x + Math.cos(a2) * r2, origin.y + Math.sin(a2) * r2, 6, 35, 110);
        }
      }

      // 3. Shockwave rings
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.life += dt;
        if (sw.life >= sw.maxLife) {
          shockwaves.splice(i, 1);
          continue;
        }
        const t = sw.life / sw.maxLife;
        const eased = 1 - Math.pow(1 - t, 3);
        sw.radius = 24 + (sw.maxRadius - 24) * eased;
        const alpha = (1 - t) * 0.55;
        ctx.beginPath();
        ctx.arc(origin.x, origin.y, sw.radius, 0, Math.PI * 2);
        ctx.strokeStyle = sw.tone === 'blue' ? `rgba(37, 99, 235, ${alpha})` : `rgba(15, 23, 42, ${alpha * 0.7})`;
        ctx.lineWidth = sw.width * (1 - t * 0.6);
        ctx.stroke();
      }

      // 4. Lightning bolts (outer glow + crisp main bolt + white core)
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (let i = bolts.length - 1; i >= 0; i--) {
        const bolt = bolts[i];
        bolt.life += dt;
        if (bolt.life >= bolt.maxLife) {
          bolts.splice(i, 1);
          continue;
        }
        const alpha = 1 - bolt.life / bolt.maxLife;
        const mainColor =
          bolt.tone === 'blue'
            ? `rgba(37, 99, 235, ${alpha * 0.92})`
            : `rgba(15, 23, 42, ${alpha * 0.88})`;
        const haloColor =
          bolt.tone === 'blue'
            ? `rgba(59, 130, 246, ${alpha * 0.34})`
            : `rgba(30, 41, 59, ${alpha * 0.25})`;

        // Halo
        ctx.strokeStyle = haloColor;
        ctx.lineWidth = bolt.width * 3.6;
        drawStrokePath(bolt.points);
        for (const br of bolt.branches) {
          ctx.lineWidth = bolt.width * 2.1;
          drawStrokePath(br);
        }

        // Main jagged bolt
        ctx.strokeStyle = mainColor;
        ctx.lineWidth = bolt.width;
        drawStrokePath(bolt.points);
        for (const br of bolt.branches) {
          ctx.lineWidth = Math.max(0.9, bolt.width * 0.65);
          drawStrokePath(br);
        }

        // Hot white electric core
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.9})`;
        ctx.lineWidth = Math.max(0.7, bolt.width * 0.42);
        drawStrokePath(bolt.points);
      }

      // 5. Physical capacitor sparks with velocity trails
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        const prevX = sp.x;
        const prevY = sp.y;
        sp.vx *= Math.pow(0.18, dt);
        sp.vy = sp.vy * Math.pow(0.18, dt) + 190 * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;

        const alpha = 1 - sp.life / sp.maxLife;
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = sp.size;
        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(sp.x, sp.y);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * 0.65, 0, Math.PI * 2);
        ctx.fillStyle = sp.color;
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [triggerKey, anchorRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none"
    />
  );
};
