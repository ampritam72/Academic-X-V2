/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Calendar, Clock, MapPin, Heart, ExternalLink } from 'lucide-react';
import type { ClubEvent } from '../../types';
import { getEventCountdownBadge, parseClubEventDate } from '../../utils/clubUtils';

interface ClubEventCardProps {
  key?: React.Key;
  event: ClubEvent;
  currentUid?: string;
  minimal?: boolean;
  onClick?: () => void;
  onToggleInterested?: (event: ClubEvent) => void;
}

export function ClubEventCard({
  event,
  currentUid,
  minimal = false,
  onClick,
  onToggleInterested,
}: ClubEventCardProps) {
  const prefersReduced = useReducedMotion();
  const parsed = parseClubEventDate(event.date);
  const countdown = getEventCountdownBadge(event.date);
  const isInterested = Boolean(currentUid && event.interestedUids?.includes(currentUid));
  const interestedCount = event.interestedUids?.length || 0;

  return (
    <motion.div
      whileHover={prefersReduced || !onClick ? undefined : { y: -2 }}
      whileTap={prefersReduced || !onClick ? undefined : { scale: 0.985 }}
      onClick={onClick}
      className={`ax-card rounded-[20px] p-3.5 transition-all ${
        onClick ? 'cursor-pointer hover:border-[#1A64F0]/50' : ''
      } ${minimal ? 'opacity-85' : ''}`}
    >
      <div className="flex items-start gap-3.5">
        {/* Date Block or Event Poster Thumbnail */}
        {event.imageUrl && !minimal ? (
          <div className="relative w-16 h-16 shrink-0 rounded-[14px] overflow-hidden border border-[#D4E3FA] dark:border-[#1D3158] bg-[#EBF3FF] dark:bg-[#142240]">
            <img
              src={event.imageUrl}
              alt={event.title}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
            <div className="absolute bottom-0 inset-x-0 bg-[#1A64F0]/92 text-white text-center py-0.5 text-[9px] font-extrabold tracking-wider font-mono">
              {parsed.dayNum} {parsed.monthShort}
            </div>
          </div>
        ) : (
          <div
            className={`w-14 h-14 shrink-0 rounded-[14px] flex flex-col items-center justify-center border font-mono ${
              minimal
                ? 'bg-slate-100 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                : 'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border-[#C8DCFB] dark:border-[#1A64F0]/40 text-[#1A64F0] dark:text-[#60A5FA]'
            }`}
          >
            <span className="text-[10px] font-extrabold tracking-wider uppercase leading-none">
              {parsed.monthShort}
            </span>
            <span className="text-[19px] font-extrabold leading-tight mt-0.5 tabular-nums">
              {parsed.dayNum}
            </span>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-1.5 min-w-0">
              {event.category && (
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA] shrink-0">
                  {event.category}
                </span>
              )}
              {event.category && <span className="text-slate-300 dark:text-slate-600 shrink-0">•</span>}
              <span className="text-[10.5px] font-bold text-[#64748B] dark:text-slate-400 truncate">
                {event.clubName}
              </span>
            </div>

            {!minimal && countdown && countdown.tone !== 'past' && (
              <span
                className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wide font-mono tabular-nums ${
                  countdown.tone === 'live'
                    ? 'bg-emerald-600 text-white'
                    : countdown.tone === 'soon'
                    ? 'bg-[#1A64F0] text-white'
                    : 'bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA]'
                }`}
              >
                {countdown.label}
              </span>
            )}
          </div>

          <h4
            className={`font-extrabold text-[#0F172A] dark:text-white tracking-tight leading-snug ${
              minimal ? 'text-[13px] line-clamp-1' : 'text-[14.5px] line-clamp-2'
            }`}
          >
            {event.title}
          </h4>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Clock size={12} className="text-[#1A64F0] shrink-0" />
              {parsed.timeLabel}
            </span>
            <span className="inline-flex items-center gap-1 truncate max-w-[180px]">
              <MapPin size={12} className="text-[#1A64F0] shrink-0" />
              <span className="truncate">{event.location}</span>
            </span>
            {minimal && (
              <span className="inline-flex items-center gap-1">
                <Calendar size={12} className="text-slate-400 shrink-0" />
                {parsed.dateLabel}
              </span>
            )}
          </div>

          {!minimal && (
            <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-[#EDF3FC] dark:border-[#1B2A4A]">
              <div className="flex items-center gap-2">
                {onToggleInterested && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleInterested(event);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all active:scale-95 cursor-pointer ${
                      isInterested
                        ? 'bg-[#1A64F0] text-white shadow-sm'
                        : 'bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] hover:bg-[#DCE9FF]'
                    }`}
                  >
                    <Heart size={12} className={isInterested ? 'fill-current' : ''} />
                    <span>{isInterested ? 'Interested' : 'Interested'}</span>
                    <span className="font-mono tabular-nums opacity-90">({interestedCount})</span>
                  </button>
                )}
              </div>

              {event.registrationUrl ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA]">
                  Register <ExternalLink size={11} />
                </span>
              ) : (
                <span className="text-[11px] font-bold text-[#64748B] dark:text-slate-400">
                  View details →
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
