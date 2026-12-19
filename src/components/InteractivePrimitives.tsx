/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {
  useEffect,
  useId,
  useRef,
  useState,
  ReactNode,
  MouseEvent,
} from 'react';
import {
  motion,
  AnimatePresence,
  useReducedMotion,
  animate,
  PanInfo,
} from 'motion/react';
import { ModalPortal } from './ModalPortal';

/* -------------------------------------------------------------------------- */
/* 1. AnimatedCounter                                                         */
/* -------------------------------------------------------------------------- */
interface AnimatedCounterProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  duration?: number;
}

export function AnimatedCounter({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
  duration = 0.85,
}: AnimatedCounterProps) {
  const prefersReduced = useReducedMotion();
  const [displayValue, setDisplayValue] = useState<number>(prefersReduced ? value : 0);
  const prevValueRef = useRef<number>(prefersReduced ? value : 0);

  useEffect(() => {
    const safeTarget = Number.isFinite(value) ? value : 0;
    if (prefersReduced) {
      setDisplayValue(safeTarget);
      prevValueRef.current = safeTarget;
      return;
    }

    const from = prevValueRef.current;
    const controls = animate(from, safeTarget, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        setDisplayValue(latest);
      },
      onComplete: () => {
        prevValueRef.current = safeTarget;
      },
    });

    return () => {
      controls.stop();
    };
  }, [value, duration, prefersReduced]);

  const formatted = displayValue.toFixed(decimals);

  return (
    <span className={`font-mono tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. RadialGauge (Smooth stroke-dasharray & stroke-dashoffset transitions)   */
/* -------------------------------------------------------------------------- */
interface RadialGaugeProps {
  progress: number; // 0 to 100
  size?: number;
  strokeWidth?: number;
  trackClassName?: string;
  fromColor?: string;
  toColor?: string;
  children?: ReactNode;
  className?: string;
}

export function RadialGauge({
  progress,
  size = 56,
  strokeWidth = 6,
  trackClassName = 'text-slate-200/80 dark:text-slate-800',
  fromColor = 'var(--accent-primary)',
  toColor = 'var(--accent-secondary)',
  children,
  className = '',
}: RadialGaugeProps) {
  const gradId = useId().replace(/:/g, '');
  const prefersReduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, progress));
  const center = size / 2;
  const radius = center - strokeWidth;
  const circumference = 2 * Math.PI * radius;
  const activeArc = (circumference * clamped) / 100;
  const targetDashArray = `${activeArc} ${circumference}`;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <defs>
          <linearGradient id={`gauge-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={fromColor} />
            <stop offset="100%" stopColor={toColor} />
          </linearGradient>
        </defs>
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="transparent"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className={trackClassName}
        />
        <motion.circle
          cx={center}
          cy={center}
          r={radius}
          fill="transparent"
          stroke={`url(#gauge-${gradId})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          initial={{
            strokeDasharray: prefersReduced ? targetDashArray : `0 ${circumference}`,
            strokeDashoffset: 0,
          }}
          animate={{
            strokeDasharray: targetDashArray,
            strokeDashoffset: 0,
          }}
          transition={
            prefersReduced
              ? { duration: 0 }
              : { type: 'spring', stiffness: 105, damping: 20, mass: 0.9 }
          }
        />
      </svg>
      {children && (
        <div className="absolute inset-0 flex items-center justify-center">{children}</div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. TiltCard (Smooth Spring 3D Pointer Parallax + Hover Lift)               */
/* -------------------------------------------------------------------------- */
interface TiltCardProps {
  children: ReactNode;
  className?: string;
  wrapperClassName?: string;
  maxTilt?: number;
  glare?: boolean;
}

export function TiltCard({
  children,
  className = '',
  wrapperClassName = 'w-full',
  maxTilt = 3,
}: TiltCardProps) {
  const prefersReduced = useReducedMotion();
  const [tilt, setTilt] = useState<{ rx: number; ry: number; hovered: boolean }>({
    rx: 0,
    ry: 0,
    hovered: false,
  });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReduced || e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-py * maxTilt * 2).toFixed(2)),
      ry: Number((px * maxTilt * 2).toFixed(2)),
      hovered: true,
    });
  };

  const resetTilt = () => {
    if (tilt.hovered || tilt.rx !== 0 || tilt.ry !== 0) {
      setTilt({ rx: 0, ry: 0, hovered: false });
    }
  };

  return (
    <div className={`perspective-1200 ${wrapperClassName}`}>
      <motion.div
        onPointerMove={handlePointerMove}
        onPointerLeave={resetTilt}
        animate={
          prefersReduced
            ? undefined
            : {
                rotateX: tilt.rx,
                rotateY: tilt.ry,
                y: tilt.hovered ? -2 : 0,
                scale: tilt.hovered ? 1.007 : 1,
              }
        }
        whileTap={prefersReduced ? undefined : { scale: 0.988 }}
        transition={{ type: 'spring', stiffness: 360, damping: 26, mass: 0.7 }}
        className={`relative ${className}`}
      >
        {children}
      </motion.div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. TapRippleButton (Localized Ink Ripple from Tap Coordinate)              */
/* -------------------------------------------------------------------------- */
interface Ripple {
  id: number;
  x: number;
  y: number;
  size: number;
}

interface TapRippleButtonProps
  extends Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    'onAnimationStart' | 'onDragStart' | 'onDragEnd' | 'onDrag'
  > {
  children: ReactNode;
  className?: string;
  whileTapScale?: number;
  hoverY?: number;
}

export function TapRippleButton({
  children,
  className = '',
  whileTapScale = 0.945,
  hoverY = -3,
  onClick,
  ...rest
}: TapRippleButtonProps) {
  const prefersReduced = useReducedMotion();
  const [ripples, setRipples] = useState<Ripple[]>([]);

  const spawnRipple = (e: MouseEvent<HTMLButtonElement>) => {
    if (prefersReduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
    const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
    const id = Date.now() + Math.random();
    setRipples((prev) => [...prev.slice(-3), { id, x, y, size }]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 520);
  };

  return (
    <motion.button
      whileHover={prefersReduced ? undefined : { y: hoverY, scale: 1.02 }}
      whileTap={prefersReduced ? undefined : { scale: whileTapScale }}
      transition={{ type: 'spring', stiffness: 470, damping: 22, mass: 0.72 }}
      onClick={(e) => {
        spawnRipple(e);
        onClick?.(e);
      }}
      className={`relative overflow-hidden ${className}`}
      {...(rest as any)}
    >
      {children}
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          className="tap-ripple-circle"
          style={{
            left: r.x,
            top: r.y,
            width: r.size,
            height: r.size,
          }}
        />
      ))}
    </motion.button>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. ClayHoverCard (Tactile Glass + Clay Surface Motion Wrapper)             */
/* -------------------------------------------------------------------------- */
interface ClayHoverCardProps {
  children: ReactNode;
  className?: string;
  hoverY?: number;
  onClick?: () => void;
}

export function ClayHoverCard({
  children,
  className = '',
  hoverY = -3.5,
  onClick,
}: ClayHoverCardProps) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      onClick={onClick}
      whileHover={prefersReduced ? undefined : { y: hoverY, scale: 1.016 }}
      whileTap={prefersReduced ? undefined : { scale: 0.965 }}
      transition={{ type: 'spring', stiffness: 440, damping: 24 }}
      className={`clay-glass ${className}`}
    >
      {children}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. AnimatedCheckmark (SVG pathLength Spring Draw Micro-Feedback)           */
/* -------------------------------------------------------------------------- */
interface AnimatedCheckmarkProps {
  size?: number;
  className?: string;
  strokeWidth?: number;
}

export function AnimatedCheckmark({
  size = 14,
  className = 'text-emerald-500',
  strokeWidth = 2.8,
}: AnimatedCheckmarkProps) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      initial={prefersReduced ? false : { scale: 0.7, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 480, damping: 24 }}
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <motion.path
        d="M5 13l4 4L19 7"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={prefersReduced ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={
          prefersReduced
            ? { duration: 0 }
            : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }
        }
      />
    </motion.svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. LivePulseDot (Radar Beacon for Live Classes & Active Timeline Nodes)    */
/* -------------------------------------------------------------------------- */
interface LivePulseDotProps {
  colorClass?: string;
  ringClass?: string;
  sizeClass?: string;
  className?: string;
}

export function LivePulseDot({
  colorClass = 'bg-emerald-400',
  ringClass = 'bg-emerald-400/70',
  sizeClass = 'w-2 h-2',
  className = '',
}: LivePulseDotProps) {
  const prefersReduced = useReducedMotion();
  return (
    <span className={`relative inline-flex items-center justify-center shrink-0 ${sizeClass} ${className}`}>
      {!prefersReduced && (
        <motion.span
          aria-hidden="true"
          className={`absolute inset-0 rounded-full ${ringClass}`}
          animate={{ scale: [1, 2.35, 2.35], opacity: [0.75, 0, 0] }}
          transition={{ duration: 1.9, repeat: Infinity, ease: 'easeOut' }}
        />
      )}
      <span className={`relative rounded-full w-full h-full ${colorClass}`} />
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. DraggableBottomSheet (Native Drag-Down-to-Dismiss Mobile Sheet)         */
/* -------------------------------------------------------------------------- */
interface DraggableBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  className?: string;
}

export function DraggableBottomSheet({
  isOpen,
  onClose,
  title,
  children,
  className = '',
}: DraggableBottomSheetProps) {
  const prefersReduced = useReducedMotion();

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 90 || info.velocity.y > 400) {
      onClose();
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm z-[100] flex items-end justify-center"
            onClick={onClose}
          >
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { y: '100%' }}
            animate={{ y: 0, opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { y: '100%' }}
            transition={
              prefersReduced
                ? { duration: 0.14 }
                : { type: 'spring', damping: 30, stiffness: 320 }
            }
            drag={prefersReduced ? false : 'y'}
            dragConstraints={{ top: 0, bottom: 260 }}
            dragElastic={{ top: 0.04, bottom: 0.25 }}
            onDragEnd={handleDragEnd}
            className={`w-full max-w-[440px] ax-modal-card rounded-t-[26px] overflow-hidden touch-none ${className}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ax-brand-header px-6 pt-3 pb-4 text-white">
              <div className="w-11 h-1.5 bg-white/40 rounded-full mx-auto mb-3 cursor-grab active:cursor-grabbing" />
              {title && (
                <h3 className="text-[16px] font-extrabold text-white text-center">
                  {title}
                </h3>
              )}
            </div>
            <div className="p-6 pb-[calc(2rem+env(safe-area-inset-bottom,0px))]">
              {children}
            </div>
          </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}


