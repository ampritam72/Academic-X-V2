/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { FeatureBannerConfig } from '../data/banners';
import { useBanners } from '../context/BannerContext';

interface DashboardBannerCarouselProps {
  onNavigate: (path: string) => void;
  items?: FeatureBannerConfig[];
  autoPlayMs?: number;
}

const SWIPE_THRESHOLD = 45;

export function DashboardBannerCarousel({
  onNavigate,
  items,
  autoPlayMs = 5000,
}: DashboardBannerCarouselProps) {
  const { dashboardBanners } = useBanners();
  const resolvedItems = items && items.length > 0 ? items : dashboardBanners;
  const prefersReduced = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [isPaused, setIsPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const didDragRef = useRef(false);

  const count = resolvedItems.length;

  useEffect(() => {
    if (activeIndex >= count && count > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, count]);

  const goTo = useCallback(
    (nextIndex: number) => {
      if (count <= 1) return;
      const wrapped = ((nextIndex % count) + count) % count;
      setDirection(nextIndex >= activeIndex ? 1 : -1);
      setActiveIndex(wrapped);
    },
    [activeIndex, count]
  );

  const handleNext = useCallback(() => {
    setDirection(1);
    setActiveIndex((prev) => (prev + 1) % count);
  }, [count]);

  const handlePrev = useCallback(() => {
    setDirection(-1);
    setActiveIndex((prev) => (prev - 1 + count) % count);
  }, [count]);

  useEffect(() => {
    if (count <= 1 || isPaused || prefersReduced) return;
    const timer = window.setInterval(() => {
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % count);
    }, autoPlayMs);
    return () => window.clearInterval(timer);
  }, [count, isPaused, prefersReduced, autoPlayMs]);

  if (count === 0) return null;

  const safeIndex = activeIndex < count ? activeIndex : 0;
  const current = resolvedItems[safeIndex];
  const imageBroken = !current.imageSrc || Boolean(failedImages[current.id]);

  const handleDragStart = () => {
    didDragRef.current = false;
    setIsPaused(true);
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    setIsPaused(false);
    if (Math.abs(info.offset.x) > 10) {
      didDragRef.current = true;
    }
    if (info.offset.x < -SWIPE_THRESHOLD || info.velocity.x < -300) {
      handleNext();
    } else if (info.offset.x > SWIPE_THRESHOLD || info.velocity.x > 300) {
      handlePrev();
    }
  };

  const handleCardActivate = () => {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    if (current.route) {
      onNavigate(current.route);
    }
  };

  return (
    <section
      aria-label="Featured Highlights"
      aria-roledescription="carousel"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
      className="select-none"
    >
      <div
        className={`relative rounded-[22px] overflow-hidden border border-[#C6DAFC]/80 dark:border-[#243B6A]/85 bg-[#061332] shadow-[0_14px_34px_-12px_rgba(10,25,64,0.36)] dark:shadow-[0_18px_40px_-10px_rgba(0,0,0,0.68)] ${
          current.aspectRatio === '2/1' ? 'aspect-[2/1]' : 'aspect-[16/9]'
        }`}
      >
        <AnimatePresence initial={false} custom={direction} mode="popLayout">
          <motion.div
            key={current.id}
            custom={direction}
            variants={{
              enter: (dir: number) => ({
                x: prefersReduced ? 0 : dir > 0 ? '100%' : '-100%',
                opacity: prefersReduced ? 0 : 0.72,
              }),
              center: {
                x: 0,
                opacity: 1,
              },
              exit: (dir: number) => ({
                x: prefersReduced ? 0 : dir > 0 ? '-100%' : '100%',
                opacity: prefersReduced ? 0 : 0.45,
              }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={
              prefersReduced
                ? { duration: 0.16 }
                : { duration: 0.34, ease: [0.22, 1, 0.36, 1] }
            }
            drag={count > 1 ? 'x' : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.18}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            role="button"
            tabIndex={0}
            onClick={handleCardActivate}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleCardActivate();
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                handleNext();
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                handlePrev();
              }
            }}
            className="absolute inset-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#60A5FA]"
          >
            {/* Fallback gradient */}
            <div
              className={`absolute inset-0 bg-gradient-to-br ${current.fallbackGradient}`}
              aria-hidden="true"
            />

            {!imageBroken && (
              <img
                src={current.imageSrc}
                alt={current.imageAlt}
                referrerPolicy="no-referrer"
                draggable={false}
                onError={() =>
                  setFailedImages((prev) => ({ ...prev, [current.id]: true }))
                }
                className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
              />
            )}

            {/* Inner crisp glass rim */}
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-[22px] ring-1 ring-inset ring-white/15 pointer-events-none z-20"
            />

            {/* Render clean matching typography ONLY for slides without baked-in text */}
            {!current.fullBleedGraphic && (
              <>
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-r from-[#05102B]/90 via-[#071638]/62 to-transparent pointer-events-none"
                />
                <div className="relative z-10 h-full px-5 py-4 flex flex-col justify-center max-w-[66%]">
                  {current.titleLine1 && (
                    <p className="text-[19px] sm:text-[21px] font-extrabold text-white tracking-tight leading-[1.12] drop-shadow-[0_2px_10px_rgba(0,0,0,0.4)]">
                      {current.titleLine1}
                    </p>
                  )}
                  {current.titleAccent && (
                    <p className="text-[19px] sm:text-[21px] font-extrabold tracking-tight leading-[1.14] bg-gradient-to-r from-[#38BDF8] via-[#60A5FA] to-[#A78BFA] bg-clip-text text-transparent">
                      {current.titleAccent}
                    </p>
                  )}
                  <div
                    aria-hidden="true"
                    className="w-28 h-[2px] rounded-full bg-gradient-to-r from-[#38BDF8] via-[#60A5FA]/80 to-transparent my-2 shadow-[0_0_10px_rgba(56,189,248,0.65)]"
                  />
                  {current.subtitle && (
                    <p className="text-[11.5px] font-medium text-slate-200/92 leading-snug line-clamp-2">
                      {current.subtitle}
                    </p>
                  )}
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Subtle desktop/tablet arrow controls */}
        {count > 1 && (
          <div className="hidden sm:flex items-center gap-1 absolute bottom-2.5 right-2.5 z-20">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handlePrev();
              }}
              aria-label="Previous banner"
              className="w-10 h-10 rounded-full bg-[#061332]/55 hover:bg-[#061332]/82 backdrop-blur-sm border border-white/15 text-white flex items-center justify-center transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleNext();
              }}
              aria-label="Next banner"
              className="w-10 h-10 rounded-full bg-[#061332]/55 hover:bg-[#061332]/82 backdrop-blur-sm border border-white/15 text-white flex items-center justify-center transition-colors"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>

      {/* Bottom Slide Indicators + Slide Counter */}
      {count > 1 && (
        <div className="flex items-center justify-between px-1 mt-1.5">
          <div className="flex items-center gap-0.5" role="tablist" aria-label="Banner slides">
            {resolvedItems.map((item, idx) => {
              const isActive = idx === safeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`View slide ${idx + 1}: ${item.imageAlt}`}
                  onClick={() => goTo(idx)}
                  className="min-w-[28px] min-h-[28px] flex items-center justify-center"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all duration-200 ${
                      isActive
                        ? 'w-6 bg-[#1A64F0] dark:bg-[#60A5FA] shadow-[0_0_8px_rgba(26,100,240,0.45)]'
                        : 'w-1.5 bg-[#BFD4F6] dark:bg-slate-700'
                    }`}
                  />
                </button>
              );
            })}
          </div>
          <span className="text-[11px] font-semibold font-mono tabular-nums text-[#64748B] dark:text-slate-400">
            {safeIndex + 1} / {count}
          </span>
        </div>
      )}
    </section>
  );
}
