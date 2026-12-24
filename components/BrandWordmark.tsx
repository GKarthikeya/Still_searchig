import React, { useEffect, useRef } from 'react';

interface BrandWordmarkProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md';
}

const STILL_CHARS = 'Still'.split('');
const SEARCHING_CHARS = 'Searching'.split('');
const TOTAL_CHARS = STILL_CHARS.length + SEARCHING_CHARS.length; // 14

const REAL_MAGNIFIER_SRC =
  '/assets/aistudio/classic-magnifying-glass-with-blue-lens-icon-for-search-discovery-or-investigation-png_cae53fcc.png';

// Exact geometry of the realistic lens & handle inside the 350x350 transparent PNG (0..100 space)
const LENS_CX = 46.9; // 164 / 350
const LENS_CY = 34.9; // 122 / 350
const LENS_R_FINAL = 26.8; // chrome bezel centerline radius

// Snappy, matched choreography timings (scan matches conversion duration)
const HOLD_HOME_MS = 5000;
const SOUL_MOVE_MS = 340;
const CONVERT_MS = 820;
const SCAN_MS = 1500;
const SHOWCASE_PAUSE_MS = 220;
const END_SHOWCASE_PAUSE_MS = 200;

// Single-story lowercase 'g' geometry (in 0..100 viewBox space) tuned for OPPO Sans 4.0 (400 weight)
const G_BOWL_CY = 33.8;
const G_BOWL_R = 14.0;
const G_STROKE = 5.0;

// 'g' descending hook cubic Bézier control points -> straight diagonal handle centerline
// P0 rides cleanly along the expanding bowl rim angle (-8° -> +52°) so the handle stays attached
const TAIL_ANGLE_START_DEG = -6;
const TAIL_ANGLE_END_DEG = 52;
const TAIL_START = {
  p1x: 61.4,
  p1y: 47.0,
  p2x: 59.5,
  p2y: 65.5,
  p3x: 38.5,
  p3y: 61.0,
};
const HANDLE_END = {
  p1x: 68.8,
  p1y: 65.8,
  p2x: 74.4,
  p2y: 76.0,
  p3x: 80.0,
  p3y: 86.2,
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpChannel(a: [number, number, number], b: [number, number, number], t: number): string {
  const r = Math.round(lerp(a[0], b[0], t));
  const g = Math.round(lerp(a[1], b[1], t));
  const bl = Math.round(lerp(a[2], b[2], t));
  return `rgb(${r}, ${g}, ${bl})`;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function buildTailPath(morphT: number, bowlCy: number, bowlR: number): string {
  const deg = lerp(TAIL_ANGLE_START_DEG, TAIL_ANGLE_END_DEG, morphT);
  const rad = (deg * Math.PI) / 180;
  const p0x = LENS_CX + Math.cos(rad) * bowlR;
  const p0y = bowlCy + Math.sin(rad) * bowlR;
  const p1x = lerp(TAIL_START.p1x, HANDLE_END.p1x, morphT);
  const p1y = lerp(TAIL_START.p1y, HANDLE_END.p1y, morphT);
  const p2x = lerp(TAIL_START.p2x, HANDLE_END.p2x, morphT);
  const p2y = lerp(TAIL_START.p2y, HANDLE_END.p2y, morphT);
  const p3x = lerp(TAIL_START.p3x, HANDLE_END.p3x, morphT);
  const p3y = lerp(TAIL_START.p3y, HANDLE_END.p3y, morphT);
  return `M${p0x.toFixed(2)},${p0y.toFixed(2)} C${p1x.toFixed(2)},${p1y.toFixed(2)} ${p2x.toFixed(
    2
  )},${p2y.toFixed(2)} ${p3x.toFixed(2)},${p3y.toFixed(2)}`;
}

export const BrandWordmark: React.FC<BrandWordmarkProps> = ({
  variant = 'light',
  size = 'md',
}) => {
  const isDark = variant === 'dark';

  const textSize =
    size === 'md' ? 'text-[1.42rem] md:text-[1.58rem]' : 'text-[1.24rem] md:text-[1.36rem]';
  // Convenient, well-proportioned magnifying lens size balanced with the wordmark height
  const lensBoxSize = size === 'md' ? 36 : 30;
  // Very small, clean breathing gap between the right edge of 'g' and the left chrome bezel rim
  const showcasePx = size === 'md' ? 21 : 18;

  const textBoxRef = useRef<HTMLSpanElement>(null);
  const magRef = useRef<HTMLSpanElement>(null);
  const lensImgRef = useRef<HTMLImageElement>(null);
  const partsGroupRef = useRef<SVGGElement>(null);
  const bowlRef = useRef<SVGCircleElement>(null);
  const stemStubRef = useRef<SVGLineElement>(null);
  const tailRef = useRef<SVGPathElement>(null);
  const glassTintRef = useRef<SVGCircleElement>(null);
  const soulGlyphRef = useRef<HTMLSpanElement>(null);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      if (magRef.current) magRef.current.style.opacity = '0';
      if (soulGlyphRef.current) soulGlyphRef.current.style.opacity = '0';
      return;
    }

    let rafId = 0;
    // Play promptly on initial load (320ms settle), then rest a full 5s between every repeat loop
    const startTime = performance.now() - (HOLD_HOME_MS - 320);

    const soulRGB: [number, number, number] = isDark ? [147, 197, 253] : [59, 130, 246];
    const bezelRGB: [number, number, number] = isDark ? [226, 232, 240] : [100, 116, 139];
    const handleRGB: [number, number, number] = [30, 58, 95]; // matches navy handle of the realistic PNG

    const setMorphVisuals = (
      morphT: number, // 0 = exact transparent two-part 'g' soul, 1 = exact lens bezel + straight handle
      pngBlend: number, // 0 = pure SVG parts, 1 = pure realistic PNG
      partsOpacity: number
    ) => {
      const partsGroup = partsGroupRef.current;
      const bowl = bowlRef.current;
      const stemStub = stemStubRef.current;
      const tail = tailRef.current;
      const glassTint = glassTintRef.current;
      const lensImg = lensImgRef.current;

      // Bowl circle morphs smoothly from the 'g' inner circle -> full circular lens bezel
      const bowlT = easeInOutCubic(morphT);
      const bowlCy = lerp(G_BOWL_CY, LENS_CY, bowlT);
      const bowlR = lerp(G_BOWL_R, LENS_R_FINAL, bowlT);
      const bowlStrokeW = lerp(G_STROKE, 5.2, bowlT);

      // Tail curve smoothly unhinges & straightens into the diagonal handle line
      const tailT = easeInOutCubic(clamp01((morphT - 0.04) / 0.96));
      const tailStrokeW = lerp(G_STROKE, 11.4, tailT);

      if (partsGroup) {
        partsGroup.style.opacity = (partsOpacity * (1 - pngBlend * 0.98)).toFixed(3);
      }

      if (bowl) {
        bowl.setAttribute('cy', bowlCy.toFixed(2));
        bowl.setAttribute('r', bowlR.toFixed(2));
        bowl.setAttribute('stroke-width', bowlStrokeW.toFixed(2));
        bowl.setAttribute('stroke', lerpChannel(soulRGB, bezelRGB, bowlT));
      }

      // Upper-right stem tip of lowercase 'g' retracts cleanly into the rim as the circle expands
      if (stemStub) {
        const stubOpacity = clamp01(1 - morphT / 0.35);
        stemStub.style.opacity = stubOpacity.toFixed(3);
        stemStub.setAttribute('x1', (LENS_CX + G_BOWL_R).toFixed(2));
        stemStub.setAttribute('x2', (LENS_CX + G_BOWL_R).toFixed(2));
        stemStub.setAttribute('y1', (G_BOWL_CY - G_BOWL_R + 1.5).toFixed(2));
        stemStub.setAttribute('y2', (G_BOWL_CY + 2).toFixed(2));
        stemStub.setAttribute('stroke', lerpChannel(soulRGB, bezelRGB, 0));
      }

      if (tail) {
        tail.setAttribute('d', buildTailPath(tailT, bowlCy, bowlR));
        tail.setAttribute('stroke-width', tailStrokeW.toFixed(2));
        tail.setAttribute('stroke', lerpChannel(soulRGB, handleRGB, tailT));
      }

      // Sky-blue optical glass fills inside the expanding 'g' circle before handing off 1:1 to the PNG
      if (glassTint) {
        const fillAlpha = clamp01((morphT - 0.25) / 0.55) * 0.72;
        glassTint.setAttribute('cy', bowlCy.toFixed(2));
        glassTint.setAttribute('r', Math.max(0.1, bowlR - bowlStrokeW * 0.45).toFixed(2));
        glassTint.style.opacity = fillAlpha.toFixed(3);
      }

      if (lensImg) {
        lensImg.style.opacity = pngBlend.toFixed(3);
      }
    };

    const tick = (now: number) => {
      const box = textBoxRef.current;
      const mag = magRef.current;
      const firstChar = charRefs.current[0];
      const lastChar = charRefs.current[TOTAL_CHARS - 1];

      if (box && mag && firstChar && lastChar) {
        const boxRect = box.getBoundingClientRect();
        const firstRect = firstChar.getBoundingClientRect();
        const lastRect = lastChar.getBoundingClientRect();

        const startX = firstRect.left - boxRect.left + firstRect.width * 0.48;
        const endX = lastRect.left - boxRect.left + lastRect.width * 0.5;
        const showcaseX = endX + showcasePx;
        const scanDist = Math.max(40, showcaseX - startX);
        // Exact pixel coordinates of the real OPPO Sans 4.0 'g' glyph inside textBoxRef
        const glyphLeft = lastRect.left - boxRect.left;
        const glyphTop = lastRect.top - boxRect.top;
        // Align SVG 'g' bowl right over the real OPPO Sans 4.0 lowercase 'g' bowl
        const soulHomeY = glyphTop + lastRect.height * 0.43;
        const lensCenterY = soulHomeY + 1.5;

        const soulGlyph = soulGlyphRef.current;
        const setSoulGlyph = (offsetX: number, opacity: number) => {
          if (!soulGlyph) return;
          soulGlyph.style.left = `${glyphLeft.toFixed(2)}px`;
          soulGlyph.style.top = `${glyphTop.toFixed(2)}px`;
          soulGlyph.style.opacity = opacity.toFixed(3);
          soulGlyph.style.transform = `translate3d(${offsetX.toFixed(2)}px, 0, 0)`;
        };

        // Same uniform duration as the conversion while sweeping across the letters
        const tScanMs = SCAN_MS;

        // Full seamless symmetric loop:
        // 0: rest cleanly on 'Still Searching'
        // 1: transparent two-part 'g' soul glides straight right from the real 'g' to showcaseX
        // 2: sleek mechanical transition converts the two parts of 'g' (bowl -> lens bezel, down curve -> straight handle)
        //    and cross-fades 1:1 into the realistic magnifying glass PNG
        // 3: brief clear showcase pause before searching
        // 4: scan right->left (showcaseX -> 'S') at constant speed
        // 5: scan left->right ('S' -> showcaseX) at constant speed
        // 6: brief clear showcase pause
        // 7: exact reverse mechanical disassembly (straight handle -> down curve, lens -> 'g' bowl)
        // 8: transparent two-part 'g' soul glides straight left back into the real 'g'
        const p0 = HOLD_HOME_MS;
        const p1 = p0 + SOUL_MOVE_MS;
        const p2 = p1 + CONVERT_MS;
        const p3 = p2 + SHOWCASE_PAUSE_MS;
        const p4 = p3 + tScanMs;
        const p5 = p4 + tScanMs;
        const p6 = p5 + END_SHOWCASE_PAUSE_MS;
        const p7 = p6 + CONVERT_MS;
        const totalMs = p7 + SOUL_MOVE_MS;

        const elapsed = (now - startTime) % totalMs;

        let lensCenterX = showcaseX;
        let currentLensY = lensCenterY;
        let magOpacity = 0;
        let lensScale = 1;
        let popActive = false;
        let lastCharPulse = 0;
        let pngScanSoften = 1;

        if (elapsed < p0) {
          // 0. Pure crisp 'Still Searching' — nothing visible outside the wordmark
          lensCenterX = endX;
          currentLensY = soulHomeY;
          magOpacity = 0;
          setSoulGlyph(0, 0);
          setMorphVisuals(0, 0, 0);
        } else if (elapsed < p1) {
          // 1. Exact transparent OPPO Sans 4.0 'g' glyph peels pixel-for-pixel right out of the real 'g'
          const u = clamp01((elapsed - p0) / SOUL_MOVE_MS);
          const moveT = easeInOutCubic(u);
          lensCenterX = showcaseX;
          currentLensY = lensCenterY;
          magOpacity = 0;
          lastCharPulse = Math.sin(clamp01(u / 0.35) * Math.PI);
          const glyphAlpha = clamp01(u / 0.14) * 0.58;
          setSoulGlyph(moveT * showcasePx, glyphAlpha);
          setMorphVisuals(0, 0, 0);
        } else if (elapsed < p2) {
          // 2. Exact 'g' glyph hands off seamlessly into the two-part SVG 'g' (bowl -> lens, curve -> handle)
          const p = (elapsed - p1) / CONVERT_MS;
          lensCenterX = showcaseX;
          currentLensY = lensCenterY;
          magOpacity = 1;
          const handoff = easeInOutCubic(clamp01(p / 0.22));
          setSoulGlyph(showcasePx, 0.58 * (1 - handoff));
          // Part morph runs immediately (0.00 -> 0.68); realistic PNG cross-fades 1:1 from 0.42 -> 0.88
          const morphT = clamp01(p / 0.68);
          const pngBlend = easeInOutCubic(clamp01((p - 0.42) / 0.46));
          const partsOpacity = lerp(0.58, 1, clamp01(p / 0.28)) * handoff;
          lensScale =
            p < 0.86 ? 1 : 1 + Math.sin(clamp01((p - 0.86) / 0.14) * Math.PI) * 0.05;
          setMorphVisuals(morphT, pngBlend, partsOpacity);
        } else if (elapsed < p3) {
          // 3. Admire converted realistic magnifying lens right beside 'Searching'
          lensCenterX = showcaseX;
          magOpacity = 1;
          setSoulGlyph(showcasePx, 0);
          setMorphVisuals(1, 1, 0);
        } else if (elapsed < p4) {
          // 4. Start searching right -> left at constant speed
          const t = (elapsed - p3) / tScanMs;
          lensCenterX = showcaseX - t * scanDist;
          magOpacity = 1;
          popActive = true;
          const overlap = clamp01((endX + 12 - lensCenterX) / 20);
          pngScanSoften = 1 - overlap * (1 - (isDark ? 0.85 : 0.72));
          setSoulGlyph(showcasePx, 0);
          setMorphVisuals(1, 1, 0);
        } else if (elapsed < p5) {
          // 5. Return scan left -> right at exact same constant speed
          const t = (elapsed - p4) / tScanMs;
          lensCenterX = startX + t * scanDist;
          magOpacity = 1;
          popActive = true;
          const overlap = clamp01((endX + 12 - lensCenterX) / 20);
          pngScanSoften = 1 - overlap * (1 - (isDark ? 0.85 : 0.72));
          setSoulGlyph(showcasePx, 0);
          setMorphVisuals(1, 1, 0);
        } else if (elapsed < p6) {
          // 6. Brief clear showcase pause
          lensCenterX = showcaseX;
          magOpacity = 1;
          setSoulGlyph(showcasePx, 0);
          setMorphVisuals(1, 1, 0);
        } else if (elapsed < p7) {
          // 7. Exact symmetric reverse conversion: handle curls back into down curve, lens shrinks into 'g' glyph
          const revP = 1 - (elapsed - p6) / CONVERT_MS;
          lensCenterX = showcaseX;
          currentLensY = lensCenterY;
          magOpacity = 1;
          const handoff = easeInOutCubic(clamp01(revP / 0.22));
          setSoulGlyph(showcasePx, 0.58 * (1 - handoff));
          const morphT = clamp01(revP / 0.68);
          const pngBlend = easeInOutCubic(clamp01((revP - 0.42) / 0.46));
          const partsOpacity = lerp(0.58, 1, clamp01(revP / 0.28)) * handoff;
          lensScale =
            revP < 0.86 ? 1 : 1 + Math.sin(clamp01((revP - 0.86) / 0.14) * Math.PI) * 0.05;
          setMorphVisuals(morphT, pngBlend, partsOpacity);
        } else {
          // 8. Exact transparent OPPO Sans 4.0 'g' glyph glides straight left back onto the real 'g'
          const u = clamp01((elapsed - p7) / SOUL_MOVE_MS);
          const moveT = easeInOutCubic(u);
          lensCenterX = showcaseX;
          currentLensY = lensCenterY;
          magOpacity = 0;
          lastCharPulse = Math.sin(clamp01((u - 0.65) / 0.35) * Math.PI);
          const glyphAlpha = clamp01((1 - u) / 0.14) * 0.58;
          setSoulGlyph((1 - moveT) * showcasePx, glyphAlpha);
          setMorphVisuals(0, 0, 0);
        }

        const magX = lensCenterX - lensBoxSize * (LENS_CX / 100);
        const magY = currentLensY - lensBoxSize * (LENS_CY / 100);
        mag.style.opacity = magOpacity.toFixed(3);
        mag.style.transform = `translate3d(${magX.toFixed(2)}px, ${magY.toFixed(
          2
        )}px, 0) scale(${lensScale.toFixed(3)})`;

        if (lensImgRef.current && pngScanSoften < 0.999) {
          lensImgRef.current.style.opacity = pngScanSoften.toFixed(3);
        }

        // Update letter transforms: pop cleanly upward directly in front of the blue glass during scan,
        // and give the real 'g' a subtle tactile recoil when its soul departs & returns.
        const popRadius = Math.max(16, lensBoxSize * 0.48);
        for (let i = 0; i < TOTAL_CHARS; i++) {
          const el = charRefs.current[i];
          if (!el) continue;

          if (i === TOTAL_CHARS - 1 && !popActive && lastCharPulse > 0.01) {
            const gScale = 1 - lastCharPulse * 0.08;
            const gLift = lastCharPulse * -1.2;
            el.style.transform = `translate3d(0, ${gLift.toFixed(2)}px, 0) scale(${gScale.toFixed(3)})`;
            el.style.opacity = (1 - lastCharPulse * 0.25).toFixed(3);
            continue;
          }

          el.style.opacity = '1';

          if (!popActive) {
            el.style.transform = 'translate3d(0, 0, 0) scale(1)';
            if (isDark) el.style.textShadow = 'none';
            continue;
          }

          const elRect = el.getBoundingClientRect();
          const charCenterX = elRect.left - boxRect.left + elRect.width * 0.5;
          const dist = Math.abs(lensCenterX - charCenterX);
          const raw = Math.max(0, 1 - dist / popRadius);
          // Linear uniform ramp so every letter moves up and down at the exact same rate
          const boost = raw;
          const liftY = -boost * 3.8;
          const scale = 1 + boost * 0.14;
          el.style.transform = `translate3d(0, ${liftY.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`;
          if (isDark) {
            el.style.textShadow =
              boost > 0.1 ? `0 1px 4px rgba(15, 23, 42, ${(boost * 0.72).toFixed(2)})` : 'none';
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [lensBoxSize, showcasePx, isDark]);

  return (
    <span
      className={`brand-wordmark inline-flex items-center whitespace-nowrap shrink-0 select-none ${textSize} ${
        size === 'sm' ? 'pr-6' : 'pr-0'
      }`}
    >
      <span ref={textBoxRef} className="relative inline-flex items-baseline leading-[1.15] py-1.5">
        {/* Realistic magnifying glass & morphing two-part 'g' assembly sits cleanly behind letters */}
        <span className="pointer-events-none absolute inset-0 z-0 overflow-visible" aria-hidden="true">
          <span
            ref={magRef}
            className="absolute top-0 left-0 will-change-transform"
            style={{
              width: lensBoxSize,
              height: lensBoxSize,
              opacity: 0,
              transformOrigin: `${LENS_CX}% ${LENS_CY}%`,
            }}
          >
            {/* Final photorealistic chrome & blue-glass magnifying lens PNG */}
            <img
              ref={lensImgRef}
              src={REAL_MAGNIFIER_SRC}
              alt=""
              width={lensBoxSize}
              height={lensBoxSize}
              draggable={false}
              decoding="async"
              className="block w-full h-full object-contain pointer-events-none select-none will-change-transform"
              style={{
                opacity: 0,
                filter: isDark
                  ? 'brightness(0.84) contrast(1.08) drop-shadow(0 2px 5px rgba(0, 0, 0, 0.45))'
                  : 'drop-shadow(0 2px 4px rgba(15, 23, 42, 0.16))',
              }}
            />

            {/* Clean, simple two-part 'g' morph (bowl circle -> lens bezel, down curve -> straight handle) */}
            <svg
              viewBox="0 0 100 100"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
            >
              <g ref={partsGroupRef} style={{ opacity: 0 }}>
                {/* Sky-blue optical glass tint rising inside the expanding 'g' bowl */}
                <circle
                  ref={glassTintRef}
                  cx={LENS_CX}
                  cy={G_BOWL_CY}
                  r={G_BOWL_R}
                  fill={isDark ? '#38bdf8' : '#7dd3fc'}
                  style={{ opacity: 0 }}
                />

                {/* Upper-right straight stem tip of 'g' retracts into rim as the lens grows */}
                <line
                  ref={stemStubRef}
                  x1={LENS_CX + G_BOWL_R}
                  y1={G_BOWL_CY - G_BOWL_R + 1.5}
                  x2={LENS_CX + G_BOWL_R}
                  y2={G_BOWL_CY + 2}
                  stroke={isDark ? '#93c5fd' : '#3b82f6'}
                  strokeWidth={G_STROKE}
                  strokeLinecap="round"
                />

                {/* Curved descending tail of 'g' physically unhinges & straightens into the diagonal handle */}
                <path
                  ref={tailRef}
                  d={buildTailPath(0, G_BOWL_CY, G_BOWL_R)}
                  stroke={isDark ? '#93c5fd' : '#3b82f6'}
                  strokeWidth={G_STROKE}
                  strokeLinecap="round"
                  fill="none"
                />

                {/* Circular inner bowl of 'g' expands directly into the chrome bezel rim */}
                <circle
                  ref={bowlRef}
                  cx={LENS_CX}
                  cy={G_BOWL_CY}
                  r={G_BOWL_R}
                  stroke={isDark ? '#93c5fd' : '#3b82f6'}
                  strokeWidth={G_STROKE}
                  fill="none"
                />
              </g>
            </svg>
          </span>
        </span>

        {/* Crisp foreground wordmark letters popping clearly right in front of the blue glass */}
        <span className="relative z-10 inline-flex items-baseline">
          <span className="inline-flex items-baseline">
            {STILL_CHARS.map((ch, idx) => (
              <span
                key={`st-${idx}`}
                ref={(el) => {
                  charRefs.current[idx] = el;
                }}
                className={`inline-block origin-bottom will-change-transform font-semibold ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                {ch}
              </span>
            ))}
          </span>

          <span className="inline-block w-[0.26em]" aria-hidden="true" />

          <span className="inline-flex items-baseline">
            {SEARCHING_CHARS.map((ch, idx) => {
              const globalIdx = STILL_CHARS.length + idx;
              return (
                <span
                  key={`se-${idx}`}
                  ref={(el) => {
                    charRefs.current[globalIdx] = el;
                  }}
                  className={`inline-block origin-bottom will-change-transform font-normal ${
                    isDark ? 'text-blue-400' : 'text-blue-600'
                  }`}
                >
                  {ch}
                </span>
              );
            })}
          </span>
        </span>
        {/* Exact transparent OPPO Sans 4.0 'g' trace peeling directly out of the real 'g' */}
        <span
          ref={soulGlyphRef}
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 left-0 z-20 font-normal leading-[1.15] will-change-transform ${
            isDark ? 'text-blue-400' : 'text-blue-600'
          }`}
          style={{ opacity: 0 }}
        >
          g
        </span>
      </span>
    </span>
  );
};
