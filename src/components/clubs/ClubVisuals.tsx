/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Maximize2, X } from 'lucide-react';
import type { Club } from '../../types';
import { getClubMeta, type ClubCoverPattern } from '../../utils/clubUtils';
import { ModalPortal } from '../ModalPortal';

function CoverPatternSvg({ pattern }: { pattern: ClubCoverPattern }) {
  if (pattern === 'circuit') {
    return (
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none select-none"
        viewBox="0 0 400 180"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <g stroke="white" strokeOpacity="0.16" strokeWidth="1.2" fill="none">
          <path d="M0 42 H88 L112 66 H204 L228 42 H316 L342 68 H400" />
          <path d="M0 124 H64 L92 96 H178 L206 124 H296 L320 100 H400" />
          <path d="M144 0 V42 M268 124 V180 M342 0 V42" />
          <circle cx="88" cy="42" r="3.5" fill="white" fillOpacity="0.22" />
          <circle cx="204" cy="66" r="3.5" fill="white" fillOpacity="0.22" />
          <circle cx="92" cy="96" r="3.5" fill="white" fillOpacity="0.22" />
          <circle cx="296" cy="124" r="3.5" fill="white" fillOpacity="0.22" />
          <circle cx="342" cy="68" r="3.5" fill="white" fillOpacity="0.22" />
        </g>
      </svg>
    );
  }

  if (pattern === 'nodes') {
    return (
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none select-none"
        viewBox="0 0 400 180"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <g stroke="white" strokeOpacity="0.15" strokeWidth="1.1" fill="none">
          <line x1="42" y1="36" x2="128" y2="74" />
          <line x1="128" y1="74" x2="212" y2="32" />
          <line x1="212" y1="32" x2="314" y2="62" />
          <line x1="128" y1="74" x2="178" y2="144" />
          <line x1="212" y1="32" x2="262" y2="134" />
          <line x1="262" y1="134" x2="358" y2="112" />
          <line x1="314" y1="62" x2="358" y2="112" />
          <line x1="42" y1="36" x2="72" y2="138" />
          <line x1="72" y1="138" x2="178" y2="144" />
        </g>
        <g fill="white" fillOpacity="0.24">
          <circle cx="42" cy="36" r="4" />
          <circle cx="128" cy="74" r="5" />
          <circle cx="212" cy="32" r="4" />
          <circle cx="314" cy="62" r="5" />
          <circle cx="358" cy="112" r="4" />
          <circle cx="262" cy="134" r="4.5" />
          <circle cx="178" cy="144" r="4" />
          <circle cx="72" cy="138" r="3.5" />
        </g>
      </svg>
    );
  }

  if (pattern === 'rings') {
    return (
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none select-none"
        viewBox="0 0 400 180"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <g stroke="white" strokeOpacity="0.16" strokeWidth="1.2" fill="none">
          <circle cx="330" cy="40" r="36" />
          <circle cx="330" cy="40" r="68" />
          <circle cx="330" cy="40" r="102" />
          <circle cx="64" cy="156" r="42" />
          <circle cx="64" cy="156" r="78" />
        </g>
      </svg>
    );
  }

  if (pattern === 'waves') {
    return (
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none select-none"
        viewBox="0 0 400 180"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <g stroke="white" strokeOpacity="0.16" strokeWidth="1.25" fill="none">
          <path d="M0 44 Q 65 18, 130 44 T 260 44 T 400 44" />
          <path d="M0 84 Q 65 58, 130 84 T 260 84 T 400 84" />
          <path d="M0 124 Q 65 98, 130 124 T 260 124 T 400 124" />
          <path d="M0 162 Q 65 138, 130 162 T 260 162 T 400 162" />
        </g>
      </svg>
    );
  }

  // Default: crisp architectural grid
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      viewBox="0 0 400 180"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <pattern id="clubArchGrid" width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M 32 0 L 0 0 0 32" fill="none" stroke="white" strokeOpacity="0.15" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="400" height="180" fill="url(#clubArchGrid)" />
      <g stroke="white" strokeOpacity="0.2" strokeWidth="1.2" fill="none">
        <path d="M260 0 L400 140" />
        <path d="M300 0 L400 100" />
      </g>
    </svg>
  );
}

interface ClubCoverGraphicProps {
  club: Club;
  className?: string;
  onZoom?: (url: string) => void;
  showWatermark?: boolean;
}

export function ClubCoverGraphic({
  club,
  className = '',
  onZoom,
  showWatermark = true,
}: ClubCoverGraphicProps) {
  const meta = getClubMeta(club);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [club.bannerUrl]);

  const hasValidBanner = Boolean(club.bannerUrl && !imgFailed);

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <div className={`absolute inset-0 bg-gradient-to-br ${meta.bannerGradient}`} />
      <CoverPatternSvg pattern={meta.pattern} />

      {showWatermark && !hasValidBanner && (
        <span
          aria-hidden="true"
          className="absolute right-4 bottom-2 font-mono font-black tracking-widest text-white/[0.12] text-[44px] leading-none select-none pointer-events-none"
        >
          {meta.monogram}
        </span>
      )}

      {hasValidBanner && (
        <img
          src={club.bannerUrl}
          alt={club.name}
          onClick={onZoom ? () => onZoom(club.bannerUrl!) : undefined}
          className={`absolute inset-0 w-full h-full object-cover ${onZoom ? 'cursor-zoom-in' : ''}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
        />
      )}

      <div className="absolute inset-0 bg-gradient-to-b from-slate-950/35 via-transparent to-slate-950/60 pointer-events-none" />

      {hasValidBanner && onZoom && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onZoom(club.bannerUrl!);
          }}
          aria-label="Zoom club cover photo"
          className="absolute bottom-3 right-3 z-10 w-8 h-8 rounded-lg bg-slate-950/55 border border-white/25 text-white flex items-center justify-center hover:bg-slate-950/75 transition-colors cursor-pointer"
        >
          <Maximize2 size={13} />
        </button>
      )}
    </div>
  );
}

interface ClubCrestProps {
  club: Club;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function ClubCrest({ club, size = 'md', className = '' }: ClubCrestProps) {
  const meta = getClubMeta(club);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [club.logoUrl]);

  const sizeStyles =
    size === 'lg'
      ? 'w-20 h-20 rounded-[20px] border-[3px] text-[20px]'
      : size === 'sm'
      ? 'w-11 h-11 rounded-[13px] border text-[11px]'
      : 'w-14 h-14 rounded-[16px] border-[2.5px] text-[14px]';

  const hasLogo = Boolean(club.logoUrl && !imgFailed);

  return (
    <div
      className={`shrink-0 overflow-hidden flex items-center justify-center relative select-none ${sizeStyles} ${
        hasLogo
          ? 'bg-white dark:bg-[#142240] border-white dark:border-[#0F1B33]'
          : `bg-gradient-to-br ${meta.bannerGradient} border-white dark:border-[#0F1B33] text-white`
      } ${className}`}
    >
      {hasLogo ? (
        <img
          src={club.logoUrl}
          alt={`${club.name} crest`}
          className="w-full h-full object-cover bg-white"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <>
          <div
            aria-hidden="true"
            className="absolute inset-1 rounded-[inherit] border border-white/25 pointer-events-none"
          />
          <span className="font-mono font-black tracking-tight leading-none drop-shadow-sm">
            {meta.monogram.slice(0, 4)}
          </span>
        </>
      )}
    </div>
  );
}

export interface LightboxImageItem {
  url: string;
  title?: string;
  caption?: string;
  tag?: string;
}

interface ImageLightboxModalProps {
  image: LightboxImageItem | null;
  onClose: () => void;
}

export function ImageLightboxModal({ image, onClose }: ImageLightboxModalProps) {
  useEffect(() => {
    if (!image) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [image, onClose]);

  return (
    <ModalPortal>
      <AnimatePresence>
        {image && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-[140] bg-slate-950/92 backdrop-blur-sm flex flex-col items-center justify-center p-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl flex flex-col items-center gap-3"
            >
              <div className="ax-brand-header w-full max-w-lg rounded-[18px] px-4 py-2.5 flex items-center justify-between gap-3 text-white shadow-[0_12px_28px_-10px_rgba(26,100,240,0.65)]">
                <div className="flex items-center gap-2 min-w-0">
                  {image.tag && (
                    <span className="px-2 py-0.5 rounded-md bg-white/20 border border-white/25 text-white text-[10px] font-extrabold uppercase tracking-wider shrink-0">
                      {image.tag}
                    </span>
                  )}
                  <p className="text-[13px] font-extrabold text-white truncate">
                    {image.title || 'Highlight Preview'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close image viewer"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center active:scale-90 transition-all cursor-pointer shrink-0"
                >
                  <X size={16} />
                </button>
              </div>

              <img
                src={image.url}
                alt={image.title || image.caption || 'Preview'}
                className="max-h-[70dvh] w-auto max-w-full rounded-2xl object-contain border-2 border-[#60A5FA]/75 shadow-[0_0_32px_rgba(26,100,240,0.45)] bg-slate-900"
                referrerPolicy="no-referrer"
              />

              {image.caption && (
                <div className="w-full max-w-lg rounded-2xl bg-[#0B1641]/92 border-[1.5px] border-[#60A5FA]/45 px-4 py-3 text-left">
                  <p className="text-[12px] text-blue-100 leading-relaxed">
                    {image.caption}
                  </p>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
