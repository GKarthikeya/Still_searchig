import React, { useEffect, useState, useCallback, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';

export interface TourStep {
  id: string;
  selector: string;
  title: string;
  description: string;
}

// Start with Custom Project first as requested, then walk through core store controls
const DEFAULT_TOUR_STEPS: TourStep[] = [
  {
    id: 'custom-project',
    selector: '[data-tour="custom-project"]',
    title: 'Request a Custom Project',
    description: 'Share your project idea here and our team will build it for you.',
  },
  {
    id: 'search',
    selector: '[data-tour="search"]',
    title: 'Search Components',
    description: 'Quickly find boards, sensors, modules, and kits by name.',
  },
  {
    id: 'ideas',
    selector: '[data-tour="ideas"]',
    title: 'Project Ideas',
    description: 'Browse curated project ideas and inspiration before you order.',
  },
  {
    id: 'cart',
    selector: '[data-tour="cart"]',
    title: 'Your Cart',
    description: 'Review your items and check out via UPI or Cash on Delivery.',
  },
  {
    id: 'account',
    selector: '[data-tour="account"]',
    title: 'Account & Orders',
    description: 'Sign in to save your delivery address and track your orders.',
  },
];

export const INTRO_TOUR_STORAGE_KEY = 'ss_intro_tour_v1_done';

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface CalloutGeometry {
  textLeft: number;
  textTop: number;
  textWidth: number;
  align: 'left' | 'right' | 'center';
  arrowPath: string;
  arrowHead: { x: number; y: number; angle: number };
}

function findVisibleTarget(selector: string): HTMLElement | null {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector));
  for (const el of nodes) {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return el;
  }
  return null;
}

function computeCalloutAndArrow(target: RectBox, vw: number, vh: number): CalloutGeometry {
  const cx = target.left + target.width / 2;
  const cy = target.top + target.height / 2;
  const isBottomHalf = cy > vh * 0.55;
  const isRightSide = cx > vw * 0.58;
  const isLeftSide = cx < vw * 0.42;

  const textWidth = Math.min(280, vw - 40);
  const approxTextHeight = 96;

  let textLeft: number;
  let textTop: number;
  let align: 'left' | 'right' | 'center' = 'center';

  if (isBottomHalf) {
    // Target is near bottom (e.g. floating Custom Project pill) -> place text above & slightly left
    textTop = Math.max(88, target.top - approxTextHeight - 76);
    if (isRightSide) {
      textLeft = Math.max(20, Math.min(vw - textWidth - 28, cx - textWidth * 0.85));
      align = 'left';
    } else if (isLeftSide) {
      textLeft = Math.max(20, Math.min(vw - textWidth - 20, cx - textWidth * 0.15));
      align = 'left';
    } else {
      textLeft = Math.max(20, Math.min(vw - textWidth - 20, cx - textWidth / 2));
      align = 'center';
    }
  } else {
    // Target is near top (Search, Project Ideas, Cart, Account) -> place text below
    textTop = Math.min(vh - approxTextHeight - 108, target.top + target.height + 76);
    if (isRightSide) {
      textLeft = Math.max(20, Math.min(vw - textWidth - 24, target.left + target.width - textWidth));
      align = 'right';
    } else if (isLeftSide) {
      textLeft = Math.max(20, Math.min(vw - textWidth - 24, target.left));
      align = 'left';
    } else {
      textLeft = Math.max(20, Math.min(vw - textWidth - 20, cx - textWidth / 2));
      align = 'center';
    }
  }

  // Smooth curled Bezier arrow connecting the floating copy to the spotlighted element
  let sx: number;
  let sy: number;
  let ex: number;
  let ey: number;
  let c1x: number;
  let c1y: number;
  let c2x: number;
  let c2y: number;

  if (isBottomHalf) {
    // Arrow starts below the text and curls gracefully down into the top of the target
    sx = align === 'right' ? textLeft + textWidth * 0.72 : textLeft + textWidth * 0.52;
    sy = textTop + approxTextHeight + 6;
    ex = Math.max(target.left + 18, Math.min(target.left + target.width - 18, cx));
    ey = target.top - 10;

    // Give it a stylish swooping curve
    const sway = isRightSide ? -46 : 46;
    c1x = sx + sway;
    c1y = sy + (ey - sy) * 0.42;
    c2x = ex + sway * 0.35;
    c2y = ey - Math.max(26, (ey - sy) * 0.32);
  } else {
    // Arrow starts above the text and curls gracefully up into the bottom of the target
    sx = align === 'right' ? textLeft + textWidth * 0.72 : align === 'left' ? textLeft + textWidth * 0.32 : textLeft + textWidth * 0.52;
    sy = textTop - 8;
    ex = Math.max(target.left + 16, Math.min(target.left + target.width - 16, cx));
    ey = target.top + target.height + 10;

    const sway = isRightSide ? 42 : -42;
    c1x = sx + sway;
    c1y = sy + (ey - sy) * 0.38;
    c2x = ex + sway * 0.35;
    c2y = ey + Math.max(24, (sy - ey) * 0.32);
  }

  // Tangent at t=1 is along (ex - c2x, ey - c2y)
  const angle = Math.atan2(ey - c2y, ex - c2x);
  const arrowPath = `M ${sx.toFixed(1)} ${sy.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${ex.toFixed(1)} ${ey.toFixed(1)}`;

  return {
    textLeft,
    textTop,
    textWidth,
    align,
    arrowPath,
    arrowHead: { x: ex, y: ey, angle },
  };
}

interface SiteIntroTourProps {
  open: boolean;
  onClose: () => void;
  steps?: TourStep[];
}

export const SiteIntroTour: React.FC<SiteIntroTourProps> = ({
  open,
  onClose,
  steps = DEFAULT_TOUR_STEPS,
}) => {
  const [activeSteps, setActiveSteps] = useState<TourStep[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState<{ vw: number; vh: number }>({
    vw: typeof window !== 'undefined' ? window.innerWidth : 1024,
    vh: typeof window !== 'undefined' ? window.innerHeight : 768,
  });

  const finishTour = useCallback(() => {
    try {
      window.localStorage.setItem(INTRO_TOUR_STORAGE_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      const visible = steps.filter((s) => Boolean(findVisibleTarget(s.selector)));
      if (visible.length === 0) {
        finishTour();
        return;
      }
      setActiveSteps(visible);
      setStepIndex(0);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, steps, finishTour]);

  const currentStep = activeSteps[stepIndex];

  const measure = useCallback(() => {
    if (!currentStep) return;
    const el = findVisibleTarget(currentStep.selector);
    if (!el) return;

    const raw = el.getBoundingClientRect();
    const pad = 6;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport({ vw, vh });

    setTargetRect({
      top: Math.max(4, raw.top - pad),
      left: Math.max(4, raw.left - pad),
      width: Math.min(vw - 8, raw.width + pad * 2),
      height: Math.min(vh - 8, raw.height + pad * 2),
    });
  }, [currentStep]);

  useEffect(() => {
    if (!open || !currentStep) return;
    const el = findVisibleTarget(currentStep.selector);
    if (!el) return;

    const raw = el.getBoundingClientRect();
    const inView = raw.top >= 64 && raw.bottom <= window.innerHeight - 20;
    if (!inView) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }

    measure();
    const t1 = window.setTimeout(measure, 160);
    const t2 = window.setTimeout(measure, 380);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [open, currentStep, measure]);

  useLayoutEffect(() => {
    if (!open || !currentStep) return;
    measure();
  }, [open, currentStep, stepIndex, measure]);

  useEffect(() => {
    if (!open) return;
    const onResizeOrScroll = () => measure();
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);
    return () => {
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
    };
  }, [open, measure]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finishTour();
      if (e.key === 'ArrowRight') {
        if (stepIndex < activeSteps.length - 1) setStepIndex((i) => i + 1);
        else finishTour();
      }
      if (e.key === 'ArrowLeft' && stepIndex > 0) {
        setStepIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, stepIndex, activeSteps.length, finishTour]);

  if (!open || !currentStep || !targetRect || typeof document === 'undefined') return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === activeSteps.length - 1;
  const callout = computeCalloutAndArrow(targetRect, viewport.vw, viewport.vh);

  // Build crisp open arrowhead lines pointing toward target
  const headLen = 11;
  const a1 = callout.arrowHead.angle - Math.PI / 6;
  const a2 = callout.arrowHead.angle + Math.PI / 6;
  const hx1 = callout.arrowHead.x - headLen * Math.cos(a1);
  const hy1 = callout.arrowHead.y - headLen * Math.sin(a1);
  const hx2 = callout.arrowHead.x - headLen * Math.cos(a2);
  const hy2 = callout.arrowHead.y - headLen * Math.sin(a2);
  const headPath = `M ${hx1.toFixed(1)} ${hy1.toFixed(1)} L ${callout.arrowHead.x.toFixed(1)} ${callout.arrowHead.y.toFixed(1)} L ${hx2.toFixed(1)} ${hy2.toFixed(1)}`;

  const isCustomPill = currentStep.id === 'custom-project';
  const spotlightRadius = isCustomPill ? '9999px' : '14px';

  return createPortal(
    <div
      className="fixed inset-0 z-[140] select-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="coachmark-title"
    >
      {/* Intercept background clicks safely */}
      <div className="fixed inset-0 bg-transparent" onClick={(e) => e.stopPropagation()} />

      {/* Full transparent gray screen cutout around the highlighted control */}
      <div
        aria-hidden="true"
        className="fixed pointer-events-none transition-all duration-300 ease-out ring-2 ring-white/95"
        style={{
          top: targetRect.top,
          left: targetRect.left,
          width: targetRect.width,
          height: targetRect.height,
          borderRadius: spotlightRadius,
          boxShadow: '0 0 0 9999px rgba(51, 65, 85, 0.72), 0 0 28px rgba(255, 255, 255, 0.22)',
        }}
      />

      {/* Top-right Skip button in calm gray */}
      <button
        type="button"
        onClick={finishTour}
        className="fixed top-4 right-4 sm:top-6 sm:right-6 z-20 px-4 py-1.5 rounded-full bg-slate-500/45 hover:bg-slate-500/65 text-slate-100 border border-white/25 backdrop-blur-sm text-xs sm:text-sm font-semibold transition"
      >
        Skip
      </button>

      {/* Hand-drawn curled arrow pointing cleanly to the highlighted option */}
      <svg
        aria-hidden="true"
        className="fixed inset-0 w-full h-full pointer-events-none z-10"
        viewBox={`0 0 ${viewport.vw} ${viewport.vh}`}
      >
        <path
          d={callout.arrowPath}
          fill="none"
          stroke="rgba(255,255,255,0.92)"
          strokeWidth={2.4}
          strokeLinecap="round"
        />
        <path
          d={headPath}
          fill="none"
          stroke="rgba(255,255,255,0.95)"
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {/* Clean floating coach-mark typography directly on the transparent gray screen */}
      <div
        className={`fixed z-20 transition-all duration-300 ease-out ${
          callout.align === 'right'
            ? 'text-right'
            : callout.align === 'center'
            ? 'text-center'
            : 'text-left'
        }`}
        style={{
          top: callout.textTop,
          left: callout.textLeft,
          width: callout.textWidth,
        }}
      >
        <div
          className={`text-[11px] font-semibold uppercase tracking-widest text-slate-200/80 mb-1 ${
            callout.align === 'right' ? 'justify-end' : callout.align === 'center' ? 'justify-center' : 'justify-start'
          } flex items-center gap-1.5`}
        >
          <span>{stepIndex + 1} of {activeSteps.length}</span>
        </div>
        <h3
          id="coachmark-title"
          className="text-lg sm:text-xl font-extrabold text-white tracking-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
        >
          {currentStep.title}
        </h3>
        <p className="text-xs sm:text-sm text-slate-100/90 mt-1.5 leading-relaxed drop-shadow-[0_1px_4px_rgba(0,0,0,0.35)]">
          {currentStep.description}
        </p>
      </div>

      {/* Minimal navigation bar positioned clear of the highlighted target on all screen sizes */}
      <div
        className={`fixed bottom-6 z-20 flex items-center gap-2.5 ${
          isCustomPill
            ? 'left-4 sm:left-1/2 sm:-translate-x-1/2'
            : 'left-1/2 -translate-x-1/2'
        }`}
      >
        {!isFirst && (
          <button
            type="button"
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            className="px-4 py-2 rounded-full bg-slate-500/45 hover:bg-slate-500/65 text-white border border-white/25 backdrop-blur-sm text-xs font-semibold transition"
          >
            Back
          </button>
        )}

        <div className="flex items-center gap-1.5 px-2">
          {activeSteps.map((s, idx) => (
            <span
              key={s.id}
              className={`h-1.5 rounded-full transition-all duration-200 ${
                idx === stepIndex ? 'w-5 bg-white' : 'w-1.5 bg-white/40'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            if (isLast) finishTour();
            else setStepIndex((i) => i + 1);
          }}
          className="px-5 py-2 rounded-full bg-white hover:bg-slate-100 text-slate-900 text-xs sm:text-sm font-bold transition shadow-lg"
        >
          {isLast ? 'Got it' : 'Next'}
        </button>
      </div>
    </div>,
    document.body
  );
};
