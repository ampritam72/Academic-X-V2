/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { FeatureBannerConfig } from '../data/banners';
import { useBanners } from '../context/BannerContext';

interface PageFeatureBannerProps {
  banner: FeatureBannerConfig;
  onClick?: () => void;
  className?: string;
  disableCloudOverride?: boolean;
}

/**
 * Full-bleed 2:1 visual feature banner styled to match the deep midnight-blue Academic X banner system.
 * Renders pure graphic when `banner.fullBleedGraphic` is true, or pairs razor-sharp left-aligned typography
 * with the matching deep-navy negative space of generated artworks.
 * Automatically reflects live Firestore overrides configured in Admin Banner Manager.
 */
export function PageFeatureBanner({
  banner,
  onClick,
  className = '',
  disableCloudOverride = false,
}: PageFeatureBannerProps) {
  const prefersReduced = useReducedMotion();
  const { getPageBanner } = useBanners();
  const resolved = disableCloudOverride ? banner : getPageBanner(banner);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolved.imageSrc]);

  const interactive = Boolean(onClick);

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      whileTap={interactive && !prefersReduced ? { scale: 0.988 } : undefined}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      className={`relative w-full ${
        resolved.aspectRatio === '16/9' ? 'aspect-[16/9]' : 'aspect-[2/1]'
      } rounded-[22px] overflow-hidden border border-[#C6DAFC]/75 dark:border-[#243B6A]/85 shadow-[0_14px_32px_-12px_rgba(10,25,64,0.34)] dark:shadow-[0_16px_38px_-10px_rgba(0,0,0,0.62)] bg-[#061332] select-none ${
        interactive ? 'cursor-pointer focus-visible:outline-2 focus-visible:outline-[#60A5FA]' : ''
      } ${className}`}
    >
      {/* Fallback gradient surface */}
      <div
        className={`absolute inset-0 bg-gradient-to-br ${resolved.fallbackGradient}`}
        aria-hidden="true"
      />

      {!imgFailed && resolved.imageSrc && (
        <img
          src={resolved.imageSrc}
          alt={resolved.imageAlt}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
        />
      )}

      {/* Subtle glass rim highlight */}
      <div
        aria-hidden="true"
        className="absolute inset-0 rounded-[22px] ring-1 ring-inset ring-white/15 pointer-events-none z-20"
      />

      {!resolved.fullBleedGraphic && (
        <>
          {/* Measured left-side scrim matching the deep midnight navy left negative space */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#05102B]/90 via-[#071638]/62 to-transparent pointer-events-none"
          />

          <div className="relative z-10 h-full px-5 py-4 flex flex-col justify-center max-w-[65%]">
            {resolved.titleLine1 && (
              <p className="text-[19px] sm:text-[21px] font-extrabold text-white tracking-tight leading-[1.12] drop-shadow-[0_2px_10px_rgba(0,0,0,0.4)]">
                {resolved.titleLine1}
              </p>
            )}
            {resolved.titleAccent && (
              <p className="text-[19px] sm:text-[21px] font-extrabold tracking-tight leading-[1.14] bg-gradient-to-r from-[#38BDF8] via-[#60A5FA] to-[#A78BFA] bg-clip-text text-transparent">
                {resolved.titleAccent}
              </p>
            )}
            <div
              aria-hidden="true"
              className="w-28 h-[2px] rounded-full bg-gradient-to-r from-[#38BDF8] via-[#60A5FA]/80 to-transparent my-2 shadow-[0_0_10px_rgba(56,189,248,0.65)]"
            />
            {resolved.subtitle && (
              <p className="text-[11.5px] font-medium text-slate-200/92 leading-snug line-clamp-2">
                {resolved.subtitle}
              </p>
            )}
          </div>
        </>
      )}
    </motion.div>
  );
}
