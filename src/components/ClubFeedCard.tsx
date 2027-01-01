/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ExternalLink, ImageOff, Users } from 'lucide-react';
import { ClubFeedPost } from '../types';
import { SkeletonBone } from './SkeletonLoaders';
import { getApiUrl } from '../utils/apiBase';

export type { ClubFeedPost };

const FB_HTML_HOSTS = new Set([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'web.facebook.com',
  'fb.com',
  'www.fb.com',
  'fb.watch',
  'l.facebook.com',
  'lm.facebook.com',
]);

function isFbHtmlPageLink(rawUrl?: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return FB_HTML_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function isFbCdnHost(rawUrl?: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const host = new URL(rawUrl.trim()).hostname.toLowerCase();
    return (
      host.endsWith('.fbcdn.net') ||
      host.endsWith('.fbsbx.com') ||
      host === 'lookaside.fbsbx.com' ||
      host === 'lookaside.instagram.com'
    );
  } catch {
    return false;
  }
}

export interface ClubFeedCardProps {
  /** Post metadata fetched from the club scraper or cache */
  post?: ClubFeedPost | null;
  /** Shows the clay-glass skeleton loader while scraper data is fetching */
  isLoading?: boolean;
  /** Whether the skeleton should reserve space for a media preview image */
  skeletonShowImage?: boolean;
  /** Maximum characters shown before collapsing behind "Read more" */
  maxSnippetLength?: number;
  /** Optional custom handler when the user clicks "View Post" */
  onViewPost?: (post: ClubFeedPost) => void;
  /** Optional extra classes on the outer card container */
  className?: string;
  key?: React.Key;
}

function getSafeExternalUrl(rawUrl?: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function formatPublishedLabel(rawDate?: string): string {
  if (!rawDate) return 'Recent update';
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return rawDate.trim();
  }

  const diffMs = Date.now() - parsed.getTime();
  if (diffMs >= 0) {
    const diffMins = Math.floor(diffMs / 60_000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
  }

  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: parsed.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

function formatCompactCount(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(value);
}

export function ClubFeedCardSkeleton({
  showImage = true,
  className = '',
}: {
  showImage?: boolean;
  className?: string;
  key?: React.Key;
}) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.article
      initial={prefersReduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={prefersReduced ? undefined : { opacity: 0 }}
      transition={{ duration: 0.18 }}
      role="status"
      aria-busy="true"
      aria-label="Loading club post"
      className={`clay-glass rounded-[20px] overflow-hidden ${className}`}
    >
      {/* Header metadata skeleton */}
      <div className="px-4 pt-4 pb-3 flex items-center gap-3">
        <SkeletonBone className="w-9 h-9 rounded-[11px] shrink-0" />
        <div className="flex-1 min-w-0 space-y-1.5">
          <SkeletonBone className="h-3.5 w-2/5 rounded-md" />
          <SkeletonBone className="h-3 w-1/3 rounded-md" />
        </div>
      </div>

      {/* Optional post image skeleton */}
      {showImage && (
        <div className="w-full aspect-[16/10]">
          <SkeletonBone className="w-full h-full rounded-none" />
        </div>
      )}

      {/* Text snippet & action footer skeleton */}
      <div className="p-4 space-y-3.5">
        <div className="space-y-2">
          <SkeletonBone className="h-3.5 w-full rounded-md" />
          <SkeletonBone className="h-3.5 w-11/12 rounded-md" />
          <SkeletonBone className="h-3.5 w-2/3 rounded-md" />
        </div>

        <div className="pt-3 border-t border-[#E2E8F0]/80 dark:border-white/[0.08] flex items-center justify-between gap-3">
          <SkeletonBone className="h-3.5 w-28 rounded-md" />
          <SkeletonBone className="h-10 w-28 rounded-[12px] shrink-0" />
        </div>
      </div>
    </motion.article>
  );
}

export function ClubFeedListSkeleton({
  count = 3,
  className = '',
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div className={`space-y-3.5 ${className}`} aria-busy="true" aria-label="Loading club feed">
      {Array.from({ length: count }).map((_, index) => (
        <ClubFeedCardSkeleton key={index} showImage={index % 2 === 0} />
      ))}
    </div>
  );
}

export function ClubFeedCard({
  post,
  isLoading = false,
  skeletonShowImage = true,
  maxSnippetLength = 180,
  onViewPost,
  className = '',
}: ClubFeedCardProps) {
  const prefersReduced = useReducedMotion();
  const [isExpanded, setIsExpanded] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [usedProxy, setUsedProxy] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const normalizedImageUrl = useMemo(() => {
    const raw = (post?.imageUrl || '').trim();
    if (!raw || isFbHtmlPageLink(raw)) return '';
    return getSafeExternalUrl(raw) || '';
  }, [post?.imageUrl]);

  const activeImageSrc = useMemo(() => {
    if (!normalizedImageUrl) return '';
    if (usedProxy && isFbCdnHost(normalizedImageUrl)) {
      try { return getApiUrl(`/api/fb-image?url=${encodeURIComponent(normalizedImageUrl)}`); }
      catch { return ''; }
    }
    return normalizedImageUrl;
  }, [normalizedImageUrl, usedProxy]);

  useEffect(() => {
    setImageLoaded(false);
    setImageError(false);
    setUsedProxy(false);
  }, [post?.imageUrl]);

  useEffect(() => {
    setLogoError(false);
  }, [post?.clubLogoUrl]);

  useEffect(() => {
    setIsExpanded(false);
  }, [post?.id]);

  const safePostUrl = useMemo(() => getSafeExternalUrl(post?.postUrl), [post?.postUrl]);
  const publishedLabel = useMemo(() => formatPublishedLabel(post?.publishedAt), [post?.publishedAt]);

  const normalizedText = useMemo(() => (post?.text || '').trim(), [post?.text]);
  const shouldTruncate = normalizedText.length > maxSnippetLength;
  const visibleSnippet = useMemo(() => {
    if (!shouldTruncate || isExpanded) return normalizedText;
    const sliced = normalizedText.slice(0, maxSnippetLength);
    const lastSpace = sliced.lastIndexOf(' ');
    return `${(lastSpace > maxSnippetLength * 0.6 ? sliced.slice(0, lastSpace) : sliced).trimEnd()}...`;
  }, [normalizedText, shouldTruncate, isExpanded, maxSnippetLength]);

  const engagementParts = useMemo(() => {
    if (!post) return [];
    const parts: string[] = [];
    if (typeof post.reactionsCount === 'number' && post.reactionsCount >= 0) {
      parts.push(
        `${formatCompactCount(post.reactionsCount)} ${post.reactionsCount === 1 ? 'reaction' : 'reactions'}`
      );
    }
    if (typeof post.commentsCount === 'number' && post.commentsCount >= 0) {
      parts.push(
        `${formatCompactCount(post.commentsCount)} ${post.commentsCount === 1 ? 'comment' : 'comments'}`
      );
    }
    if (typeof post.sharesCount === 'number' && post.sharesCount > 0) {
      parts.push(
        `${formatCompactCount(post.sharesCount)} ${post.sharesCount === 1 ? 'share' : 'shares'}`
      );
    }
    return parts;
  }, [post]);

  const handleActionClick = (e: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => {
    if (!post) return;
    if (onViewPost) {
      e.preventDefault();
      onViewPost(post);
    }
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {isLoading || !post ? (
        <ClubFeedCardSkeleton
          key="club-feed-skeleton"
          showImage={skeletonShowImage}
          className={className}
        />
      ) : (
        <motion.article
          key={`club-feed-post-${post.id}`}
          initial={prefersReduced ? false : { opacity: 0, y: 12, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          whileHover={prefersReduced ? undefined : { y: -3, scale: 1.008 }}
          whileTap={prefersReduced ? undefined : { scale: 0.988 }}
          transition={{ type: 'spring', stiffness: 380, damping: 28 }}
          className={`clay-glass clay-hover rounded-[20px] overflow-hidden ${className}`}
        >
          {/* Club Identity & Unboxed Post Metadata Header */}
          <header className="px-4 pt-4 pb-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-[11px] bg-gradient-to-br from-[#2B7BFF] to-[#1A64F0] border border-[#8BB8FE] dark:border-[#2563EB] clay-icon-well flex items-center justify-center text-white overflow-hidden shrink-0">
              {post.clubLogoUrl && !logoError ? (
                <img
                  src={post.clubLogoUrl}
                  alt={post.clubName ? `${post.clubName} logo` : 'Club logo'}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="w-full h-full object-cover bg-white"
                />
              ) : (
                <Users size={17} aria-hidden="true" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <h3 className="text-[13.5px] font-bold text-[#0F172A] dark:text-slate-100 leading-tight truncate">
                {post.clubName || 'Campus Club Update'}
              </h3>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] font-medium text-[#64748B] dark:text-slate-400 truncate">
                <time dateTime={post.publishedAt} className="font-mono tabular-nums truncate">
                  {publishedLabel}
                </time>
                <span aria-hidden="true">·</span>
                <span className="truncate">Facebook</span>
              </div>
            </div>
          </header>

          {/* Post Media with Shimmer Decode State, Proxy Retry & Resilient Fallback */}
          {activeImageSrc && (
            <div className="relative w-full aspect-[16/10] bg-[#EBF3FF] dark:bg-slate-800/80 overflow-hidden">
              {!imageLoaded && !imageError && (
                <SkeletonBone className="absolute inset-0 w-full h-full rounded-none" />
              )}

              {imageError ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-4 text-center bg-gradient-to-br from-[#EBF3FF] via-[#E5F0FF] to-[#DBEAFE] dark:from-slate-800 dark:via-slate-900 dark:to-[#0A1328] text-[#475569] dark:text-slate-300">
                  <ImageOff size={22} className="text-[#1A64F0] dark:text-[#60A5FA]" aria-hidden="true" />
                  <span className="text-[12px] font-semibold">
                    Media preview unavailable
                  </span>
                </div>
              ) : (
                <img
                  src={activeImageSrc}
                  alt={
                    normalizedText
                      ? `${post.clubName || 'Club'} post visual: ${normalizedText.slice(0, 80)}`
                      : `${post.clubName || 'Club'} Facebook post`
                  }
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onLoad={() => setImageLoaded(true)}
                  onError={() => {
                    if (!usedProxy && isFbCdnHost(normalizedImageUrl)) {
                      setUsedProxy(true);
                      setImageLoaded(false);
                      return;
                    }
                    setImageError(true);
                    setImageLoaded(true);
                  }}
                  className={`w-full h-full object-cover transition-opacity duration-200 ${
                    imageLoaded ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              )}
            </div>
          )}

          {/* Post Text Snippet & Footer Action */}
          <div className="p-4 space-y-3.5">
            {normalizedText ? (
              <div>
                <p className="text-[13.5px] leading-[1.6] text-[#334155] dark:text-slate-200 whitespace-pre-line break-words">
                  {visibleSnippet}
                </p>
                {shouldTruncate && (
                  <button
                    type="button"
                    onClick={() => setIsExpanded((prev) => !prev)}
                    className="mt-1 inline-flex items-center min-h-[40px] text-[12px] font-bold text-[#1A64F0] dark:text-[#60A5FA] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A64F0] rounded-md"
                  >
                    {isExpanded ? 'Show less' : 'Read more'}
                  </button>
                )}
              </div>
            ) : (
              <p className="text-[13px] text-[#64748B] dark:text-slate-400">
                Shared a media update on Facebook.
              </p>
            )}

            <footer className="pt-3 border-t border-[#E2E8F0]/80 dark:border-white/[0.08] flex items-center justify-between gap-3">
              <div className="min-w-0 flex items-center gap-1.5 text-[11.5px] font-medium text-[#64748B] dark:text-slate-400 font-mono tabular-nums truncate">
                {engagementParts.length > 0 ? (
                  engagementParts.map((part, index) => (
                    <React.Fragment key={part}>
                      {index > 0 && <span aria-hidden="true">·</span>}
                      <span className="truncate">{part}</span>
                    </React.Fragment>
                  ))
                ) : (
                  <span className="font-sans truncate">Official Page Post</span>
                )}
              </div>

              {onViewPost ? (
                <button
                  type="button"
                  onClick={handleActionClick}
                  className="gradient-btn min-h-[40px] px-4 py-2 rounded-[12px] text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A64F0] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
                >
                  <span>View Post</span>
                  <ExternalLink size={14} aria-hidden="true" />
                </button>
              ) : safePostUrl ? (
                <a
                  href={safePostUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="gradient-btn min-h-[40px] px-4 py-2 rounded-[12px] text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A64F0] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"
                >
                  <span>View Post</span>
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="min-h-[40px] px-4 py-2 rounded-[12px] text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed"
                >
                  <span>View Post</span>
                  <ExternalLink size={14} aria-hidden="true" />
                </button>
              )}
            </footer>
          </div>
        </motion.article>
      )}
    </AnimatePresence>
  );
}

export default ClubFeedCard;
