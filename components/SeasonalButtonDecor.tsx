import React, { useEffect, useRef, useState } from 'react';
import { ButtonTheme, SeasonalPreset } from '../types';

export interface SeasonalPresetMeta {
  id: SeasonalPreset;
  name: string;
  description: string;
  swatch: string;
  pillClass: string;
  orbitLabel: string;
  crackColor: string;
  traceColor: string;
  particleColor: string;
}

export const SEASONAL_PRESETS: SeasonalPresetMeta[] = [
  {
    id: 'none',
    name: 'Standard (Clean)',
    description: 'Default store styling with no seasonal animation.',
    swatch: 'from-slate-200 to-slate-300',
    pillClass: '',
    orbitLabel: 'No orbiting icon',
    crackColor: 'transparent',
    traceColor: 'transparent',
    particleColor: 'transparent',
  },
  {
    id: 'frost_santa',
    name: 'Christmas Frost (Santa Sleigh)',
    description: 'Icy frosted sapphire glass with mini pixel Santa & reindeer orbiting the button.',
    swatch: 'from-[#071c33] via-[#0c2d4d] to-sky-400',
    pillClass:
      'bg-gradient-to-b from-[#071c33] via-[#0c2d4d] to-[#0a233d] hover:from-[#0a2745] hover:via-[#103b63] hover:to-[#0c2b4a] backdrop-blur-xl backdrop-saturate-150 border border-sky-300/80 text-white animate-frost-glow',
    orbitLabel: 'Mini Santa sleigh & reindeer',
    crackColor: 'rgba(224,242,254,0.34)',
    traceColor: 'rgba(125,211,252,0.9)',
    particleColor: 'bg-sky-100/85',
  },
  {
    id: 'diwali_diya',
    name: 'Diwali Warm Glow (Diya)',
    description: 'Festive deep amber glass with a glowing diya lamp orbiting the rim.',
    swatch: 'from-[#451a03] via-[#78350f] to-amber-400',
    pillClass:
      'bg-gradient-to-b from-[#3f1603] via-[#6b2d08] to-[#451a03] hover:from-[#541f06] hover:via-[#85390b] hover:to-[#5a2206] backdrop-blur-xl backdrop-saturate-150 border border-amber-300/80 text-amber-50 animate-diwali-glow',
    orbitLabel: 'Glowing mini diya lamp',
    crackColor: 'rgba(254,240,138,0.28)',
    traceColor: 'rgba(251,191,36,0.92)',
    particleColor: 'bg-amber-200/90',
  },
  {
    id: 'new_year',
    name: 'New Year Midnight (Gold Star)',
    description: 'Deep midnight glass with shimmering gold borders and a twinkling orbiting star.',
    swatch: 'from-slate-950 via-indigo-950 to-amber-300',
    pillClass:
      'bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-900 hover:from-slate-900 hover:via-indigo-900 hover:to-slate-800 backdrop-blur-xl backdrop-saturate-150 border border-amber-300/75 text-white animate-diwali-glow',
    orbitLabel: 'Spinning golden star spark',
    crackColor: 'rgba(253,230,138,0.25)',
    traceColor: 'rgba(250,204,21,0.9)',
    particleColor: 'bg-yellow-100/90',
  },
  {
    id: 'circuit_frost',
    name: 'Tech Circuit Frost',
    description: 'Sleek dark sapphire glass with glowing PCB pulses and an orbiting energy orb.',
    swatch: 'from-slate-900 via-cyan-950 to-cyan-400',
    pillClass:
      'bg-gradient-to-b from-slate-950 via-cyan-950 to-slate-900 hover:from-slate-900 hover:via-cyan-900 hover:to-slate-800 backdrop-blur-xl backdrop-saturate-150 border border-cyan-300/75 text-white animate-frost-glow',
    orbitLabel: 'Glowing cyan energy orb',
    crackColor: 'rgba(103,232,249,0.28)',
    traceColor: 'rgba(34,211,238,0.95)',
    particleColor: 'bg-cyan-200/85',
  },
  {
    id: 'spring_sakura',
    name: 'Spring Blossom (Petal)',
    description: 'Soft deep-rose frosted glass with a floating blossom petal orbiting the rim.',
    swatch: 'from-[#4c0519] via-[#831843] to-pink-300',
    pillClass:
      'bg-gradient-to-b from-[#4a0b24] via-[#70163b] to-[#4c0519] hover:from-[#601030] hover:via-[#8a1c49] hover:to-[#5e0820] backdrop-blur-xl backdrop-saturate-150 border border-pink-300/80 text-pink-50 animate-sakura-glow',
    orbitLabel: 'Floating blossom petal',
    crackColor: 'rgba(251,207,232,0.3)',
    traceColor: 'rgba(244,114,182,0.9)',
    particleColor: 'bg-pink-100/90',
  },
];

export const DEFAULT_BUTTON_THEMES: Record<string, ButtonTheme> = {
  custom_project: {
    id: 'custom_project',
    label: 'Custom Project Floating Button',
    buttonText: '',
    preset: 'frost_santa',
    enabled: true,
    animationEnabled: true,
    orbitDirection: 'ccw',
    orbitSpeedSec: 8,
  },
  buy_now: {
    id: 'buy_now',
    label: 'Buy Now Button (Product Cards)',
    buttonText: '',
    preset: 'none',
    enabled: false,
    animationEnabled: true,
    orbitDirection: 'ccw',
    orbitSpeedSec: 9,
  },
  add_to_cart: {
    id: 'add_to_cart',
    label: 'Add to Cart Button (Product Cards)',
    buttonText: '',
    preset: 'none',
    enabled: false,
    animationEnabled: true,
    orbitDirection: 'ccw',
    orbitSpeedSec: 9,
  },
};

export function getPresetMeta(preset: SeasonalPreset): SeasonalPresetMeta {
  return SEASONAL_PRESETS.find((p) => p.id === preset) || SEASONAL_PRESETS[0];
}

export function isThemeActive(theme?: ButtonTheme | null): boolean {
  return Boolean(theme && theme.enabled && theme.preset !== 'none');
}

const MiniSantaSleighSvg: React.FC<{ compact?: boolean }> = ({ compact }) => (
  <svg
    viewBox="0 0 62 20"
    shapeRendering="crispEdges"
    className={`${compact ? 'w-[30px] h-[10px]' : 'w-[40px] h-[13px]'} overflow-visible drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]`}
  >
    <rect x="0" y="16" width="1.5" height="1.5" fill="#e0f2fe" opacity="0.7" />
    <rect x="4" y="14" width="1.5" height="1.5" fill="#bae6fd" opacity="0.85" />
    <rect x="7" y="17" width="1" height="1" fill="#ffffff" opacity="0.95" />
    <circle cx="34" cy="12" r="5.5" fill="rgba(251,191,36,0.34)" className="animate-lantern-flicker" />
    <circle cx="34" cy="12" r="2.8" fill="rgba(254,240,138,0.7)" className="animate-lantern-flicker" />
    <rect x="10" y="17" width="22" height="1.5" fill="#f59e0b" />
    <rect x="31" y="15.5" width="2" height="1.5" fill="#fbbf24" />
    <rect x="13" y="15" width="1.5" height="2" fill="#d97706" />
    <rect x="26" y="15" width="1.5" height="2" fill="#d97706" />
    <rect x="10" y="11" width="21" height="4.5" fill="#dc2626" />
    <rect x="9" y="9" width="3" height="2.5" fill="#b91c1c" />
    <rect x="29" y="9.5" width="3" height="2" fill="#ef4444" />
    <rect x="10" y="11" width="21" height="1" fill="#fde68a" />
    <rect x="12" y="7" width="4" height="4" fill="#16a34a" />
    <rect x="13.5" y="7" width="1" height="4" fill="#facc15" />
    <rect x="15.5" y="8" width="3.5" height="3" fill="#38bdf8" />
    <rect x="16.75" y="8" width="1" height="3" fill="#ffffff" />
    <rect x="20" y="8" width="5" height="3.5" fill="#ef4444" />
    <rect x="20" y="9" width="5" height="1" fill="#1e293b" />
    <rect x="22" y="9" width="1.2" height="1" fill="#facc15" />
    <rect x="21" y="5" width="3.5" height="3" fill="#fed7aa" />
    <rect x="21" y="7" width="4" height="2" fill="#ffffff" />
    <rect x="23.5" y="5.8" width="0.8" height="0.8" fill="#0f172a" />
    <rect x="20.5" y="4" width="4.5" height="1.2" fill="#f8fafc" />
    <rect x="21" y="2.5" width="3.5" height="1.8" fill="#ef4444" />
    <rect x="19.5" y="2" width="1.6" height="1.6" fill="#dc2626" />
    <rect x="18.2" y="2.5" width="1.4" height="1.4" fill="#ffffff" />
    <rect x="33" y="10.5" width="2" height="3" fill="#fef08a" />
    <rect x="32.5" y="9.8" width="3" height="0.8" fill="#78350f" />
    <rect x="25.5" y="9.5" width="19" height="0.8" fill="#fde68a" opacity="0.85" />
    <rect x="51" y="3" width="1" height="3" fill="#fef3c7" />
    <rect x="50" y="2.5" width="1" height="1.5" fill="#fef3c7" />
    <rect x="53" y="3" width="1" height="2.8" fill="#fef3c7" />
    <rect x="54" y="2.5" width="1" height="1.5" fill="#fef3c7" />
    <rect x="51" y="6" width="5" height="3.2" fill="#b45309" />
    <rect x="53.5" y="6.8" width="0.9" height="0.9" fill="#0f172a" />
    <rect x="56" y="7" width="1.6" height="1.6" fill="#ef4444" />
    <circle cx="56.8" cy="7.8" r="2.4" fill="rgba(239,68,68,0.5)" className="animate-lantern-flicker" />
    <rect x="49.5" y="8.5" width="2.8" height="3.2" fill="#92400e" />
    <rect x="42.5" y="10.5" width="9" height="3.8" fill="#b45309" />
    <rect x="41.2" y="10.2" width="1.6" height="1.6" fill="#fef3c7" />
    <rect x="42.5" y="14.3" width="1.5" height="3.5" fill="#78350f" />
    <rect x="44.8" y="14.3" width="1.5" height="2.5" fill="#92400e" />
    <rect x="49" y="14.3" width="1.5" height="2.5" fill="#92400e" />
    <rect x="51" y="14" width="1.5" height="3.5" fill="#78350f" />
  </svg>
);

const MiniDiyaSvg: React.FC<{ compact?: boolean }> = ({ compact }) => (
  <svg
    viewBox="0 0 24 22"
    className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} drop-shadow-[0_0_6px_rgba(251,191,36,0.9)]`}
  >
    <circle cx="12" cy="8" r="6" fill="rgba(251,191,36,0.35)" className="animate-lantern-flicker" />
    <path d="M12 2 C14.5 5.5 15 8.2 12 10.5 C9 8.2 9.5 5.5 12 2 Z" fill="#fef08a" className="animate-lantern-flicker" />
    <path d="M12 5 C13.2 6.8 13.4 8.2 12 9.5 C10.6 8.2 10.8 6.8 12 5 Z" fill="#f97316" />
    <path d="M3 12 Q12 20 21 12 L19 11 Q12 14.5 5 11 Z" fill="#b45309" />
    <path d="M5 11 Q12 14.5 19 11" stroke="#fde68a" strokeWidth="1" fill="none" />
  </svg>
);

const MiniStarSvg: React.FC<{ compact?: boolean }> = ({ compact }) => (
  <svg
    viewBox="0 0 20 20"
    className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} animate-lantern-flicker drop-shadow-[0_0_6px_rgba(253,224,71,0.95)]`}
  >
    <path
      d="M10 1 L12.3 7.2 L19 7.8 L13.8 12 L15.5 18.5 L10 14.8 L4.5 18.5 L6.2 12 L1 7.8 L7.7 7.2 Z"
      fill="#fef08a"
      stroke="#f59e0b"
      strokeWidth="0.9"
    />
  </svg>
);

const MiniCircuitOrbSvg: React.FC<{ compact?: boolean }> = ({ compact }) => (
  <svg
    viewBox="0 0 18 18"
    className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} drop-shadow-[0_0_8px_rgba(34,211,238,0.95)]`}
  >
    <circle cx="9" cy="9" r="7" fill="rgba(34,211,238,0.28)" className="animate-lantern-flicker" />
    <circle cx="9" cy="9" r="3.6" fill="#67e8f9" />
    <circle cx="9" cy="9" r="1.8" fill="#ffffff" />
  </svg>
);

const MiniPetalSvg: React.FC<{ compact?: boolean }> = ({ compact }) => (
  <svg
    viewBox="0 0 18 18"
    className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} drop-shadow-[0_0_5px_rgba(244,114,182,0.85)]`}
  >
    <path d="M9 1 C14 4 15 11 9 16 C3 11 4 4 9 1 Z" fill="#fbcfe8" />
    <path d="M9 3 C11.5 5.5 12 10 9 13.5 C6 10 6.5 5.5 9 3 Z" fill="#f472b6" opacity="0.6" />
  </svg>
);

function renderOrbitMascot(preset: SeasonalPreset, compact?: boolean): React.ReactNode {
  switch (preset) {
    case 'frost_santa':
      return <MiniSantaSleighSvg compact={compact} />;
    case 'diwali_diya':
      return <MiniDiyaSvg compact={compact} />;
    case 'new_year':
      return <MiniStarSvg compact={compact} />;
    case 'circuit_frost':
      return <MiniCircuitOrbSvg compact={compact} />;
    case 'spring_sakura':
      return <MiniPetalSvg compact={compact} />;
    default:
      return null;
  }
}

interface SeasonalButtonInnerProps {
  theme?: ButtonTheme | null;
  roundedClass?: string;
}

/**
 * Inside-the-pill clipped effects (frost cracks, glow rim traces, falling snow/particles, sheen sweep).
 */
export const SeasonalButtonInner: React.FC<SeasonalButtonInnerProps> = ({
  theme,
  roundedClass = 'rounded-full',
}) => {
  if (!theme || !isThemeActive(theme)) return null;
  const meta = getPresetMeta(theme.preset);

  return (
    <span aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden ${roundedClass} z-0`}>
      <span className="absolute inset-0 bg-gradient-to-b from-white/15 via-transparent to-black/10" />
      <svg
        viewBox="0 0 180 48"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full opacity-90"
      >
        <path d="M 4 8 L 16 17 L 23 20 M 16 17 L 12 24" fill="none" stroke={meta.crackColor} strokeWidth="0.9" />
        <path d="M 176 8 L 164 17 L 156 20 M 164 17 L 168 24" fill="none" stroke={meta.crackColor} strokeWidth="0.9" />
        <path
          d="M -4 4 L 30 4 L 42 2 L 138 2 L 150 4 L 184 4"
          fill="none"
          stroke={meta.traceColor}
          strokeWidth="1.2"
          strokeLinecap="round"
          className="animate-signal-trace"
        />
        <path
          d="M -4 44 L 32 44 L 44 46 L 136 46 L 148 44 L 184 44"
          fill="none"
          stroke={meta.traceColor}
          strokeWidth="1.2"
          strokeLinecap="round"
          className="animate-signal-trace-slow"
        />
      </svg>

      {theme.animationEnabled && (
        <>
          <span
            className={`absolute top-0 left-3 w-1 h-1 rounded-full ${meta.particleColor} animate-snow-fall`}
          />
          <span
            className={`absolute top-0 left-1/4 w-1 h-1 rounded-full ${meta.particleColor} animate-snow-fall`}
            style={{ animationDelay: '1.2s' }}
          />
          <span
            className={`absolute top-0 right-1/4 w-1 h-1 rounded-full ${meta.particleColor} animate-snow-fall`}
            style={{ animationDelay: '0.6s' }}
          />
          <span
            className={`absolute top-0 right-3 w-1 h-1 rounded-full ${meta.particleColor} animate-snow-fall`}
            style={{ animationDelay: '2.1s' }}
          />
          <span className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-frost-sheen" />
        </>
      )}
    </span>
  );
};

interface SeasonalButtonOrbitProps {
  theme?: ButtonTheme | null;
  compact?: boolean;
  roundedPx?: number;
}

function buildTrackPath(width: number, height: number, inset: number, radiusPx: number, ccw: boolean): string {
  const x0 = inset;
  const y0 = inset;
  const w = Math.max(4, width - inset * 2);
  const h = Math.max(4, height - inset * 2);
  const r = Math.min(radiusPx, w / 2, h / 2);
  const x1 = x0 + w;
  const y1 = y0 + h;

  if (ccw) {
    // Exact ANTI-CLOCKWISE perimeter: bottom (L->R) -> right arc (B->T) -> top (R->L) -> left arc (T->B)
    return `M ${x0 + r},${y1} L ${x1 - r},${y1} A ${r},${r} 0 0 0 ${x1 - r},${y0} L ${x0 + r},${y0} A ${r},${r} 0 0 0 ${x0 + r},${y1} Z`;
  }
  // Exact CLOCKWISE perimeter: top (L->R) -> right arc (T->B) -> bottom (R->L) -> left arc (B->T)
  return `M ${x0 + r},${y0} L ${x1 - r},${y0} A ${r},${r} 0 0 1 ${x1 - r},${y1} L ${x0 + r},${y1} A ${r},${r} 0 0 1 ${x0 + r},${y0} Z`;
}

/**
 * Rides the seasonal mascot smoothly along the EXACT rounded button border like a train on a rail.
 * Runners stay planted flat on the border track around every straight and curved corner (anti-clockwise by default).
 */
export const SeasonalButtonOrbit: React.FC<SeasonalButtonOrbitProps> = ({
  theme,
  compact,
  roundedPx,
}) => {
  const trackRef = useRef<HTMLSpanElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize((prev) =>
          Math.abs(prev.w - rect.width) > 0.5 || Math.abs(prev.h - rect.height) > 0.5
            ? { w: rect.width, h: rect.height }
            : prev
        );
      }
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [theme?.id, theme?.buttonText, theme?.enabled, theme?.animationEnabled]);

  if (!theme || !isThemeActive(theme) || !theme.animationEnabled) return null;

  const speed = Math.min(24, Math.max(4, Number(theme.orbitSpeedSec) || 8));
  const isCCW = theme.orbitDirection !== 'cw';
  const radius = roundedPx !== undefined ? roundedPx : size.h / 2;
  const inset = compact ? 1.5 : 2;
  const trackPath =
    size.w > 0 && size.h > 0 ? buildTrackPath(size.w, size.h, inset, radius, isCCW) : '';

  return (
    <span
      ref={trackRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-visible z-30"
    >
      {trackPath && (
        <span
          className="absolute top-0 left-0 animate-track-rail will-change-[offset-distance]"
          style={{
            offsetPath: `path("${trackPath}")`,
            offsetRotate: isCCW ? 'auto' : 'auto 180deg',
            offsetAnchor: '50% 92%',
            animationDuration: `${speed}s`,
          }}
        >
          <span className={`block leading-none ${isCCW ? '' : '-scale-x-100'}`}>
            {renderOrbitMascot(theme.preset, compact)}
          </span>
        </span>
      )}
    </span>
  );
};
