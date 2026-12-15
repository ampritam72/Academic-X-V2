/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import {
  ChevronLeft,
  Calendar,
  Clock,
  MapPin,
  Heart,
  ExternalLink,
  CalendarPlus,
  Edit3,
  Trash2,
  Users,
  Share2,
  Check,
  Building2,
  AlertCircle,
  Maximize2,
} from 'lucide-react';
import type { Club, ClubEvent } from '../../types';
import { getClubMeta, getEventCountdownBadge, parseClubEventDate } from '../../utils/clubUtils';
import { useAcademicCalendar } from '../../context/CalendarContext';
import { showToast } from '../Toast';
import { copyTextToClipboard } from '../../utils/clipboard';
import { ClubCrest, ImageLightboxModal, type LightboxImageItem } from './ClubVisuals';

interface ClubEventDetailViewProps {
  event: ClubEvent;
  club?: Club | null;
  currentUid?: string;
  canManage: boolean;
  onBack: () => void;
  onOpenClub: (clubId: string) => void;
  onToggleInterested: (event: ClubEvent) => void;
  onEdit: (event: ClubEvent) => void;
  onDelete: (event: ClubEvent) => Promise<void>;
}

export function ClubEventDetailView({
  event,
  club,
  currentUid,
  canManage,
  onBack,
  onOpenClub,
  onToggleInterested,
  onEdit,
  onDelete,
}: ClubEventDetailViewProps) {
  const { createEvent } = useAcademicCalendar();
  const [savedToCalendar, setSavedToCalendar] = useState(false);
  const [savingCal, setSavingCal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<LightboxImageItem | null>(null);

  const parsed = parseClubEventDate(event.date);
  const countdown = getEventCountdownBadge(event.date);
  const isInterested = Boolean(currentUid && event.interestedUids?.includes(currentUid));
  const interestedCount = event.interestedUids?.length || 0;
  const heroImage = event.imageUrl || club?.bannerUrl || '';
  const bannerGradient = club ? getClubMeta(club).bannerGradient : 'from-[#0D3A9C] via-[#1A64F0] to-[#2B7BFF]';

  const handleSaveToCalendar = async () => {
    if (savingCal || savedToCalendar) return;
    setSavingCal(true);
    try {
      await createEvent({
        type: 'presentation',
        title: `${event.title} (${event.clubName})`.slice(0, 160),
        course: event.clubName.slice(0, 120),
        date: parsed.isoDateStr,
        startTime: parsed.startTime24,
        endTime: '',
        allDay: parsed.timeLabel === 'All Day',
        room: event.location.slice(0, 80),
        teacher: club?.leader?.name?.slice(0, 100) || '',
        description: [
          event.description,
          event.registrationUrl ? `Register: ${event.registrationUrl}` : '',
        ]
          .filter(Boolean)
          .join('\n\n')
          .slice(0, 2000),
        submissionInstructions: '',
        examSubtype: '',
        presentationMode: '',
        classType: '',
        priority: 'medium',
        reminder: '1h',
      });
      setSavedToCalendar(true);
      showToast('Added to your Academic Calendar with a 1-hour reminder!', 'success');
    } catch (err) {
      console.error('Failed to add club event to calendar:', err);
      showToast('Could not save event to your calendar.', 'error');
    } finally {
      setSavingCal(false);
    }
  };

  const handleShare = async () => {
    const text = `${event.title}\nOrganized by ${event.clubName}\nDate: ${parsed.dateLabel} · ${parsed.timeLabel}\nVenue: ${event.location}${
      event.registrationUrl ? `\nRegister: ${event.registrationUrl}` : ''
    }`;
    if (navigator.share) {
      try {
        await navigator.share({ title: event.title, text });
        return;
      } catch {
        // User cancelled or unsupported — fall back to clipboard
      }
    }
    const ok = await copyTextToClipboard(text);
    if (ok) {
      showToast('Event details copied to clipboard!', 'success');
    }
  };

  const handleDeleteClick = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      setTimeout(() => setConfirmDelete(false), 4000);
      return;
    }
    setDeleting(true);
    try {
      await onDelete(event);
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-transparent flex flex-col transition-colors">
      {/* Event Hero Banner */}
      <div className="relative h-60 overflow-hidden shrink-0">
        <div className={`absolute inset-0 bg-gradient-to-br ${bannerGradient}`} />
        {heroImage && (
          <img
            src={heroImage}
            alt={event.title}
            onClick={() =>
              setLightboxImage({
                url: heroImage,
                title: event.title,
                caption: `${event.clubName} · ${parsed.dateLabel} (${parsed.timeLabel})`,
                tag: event.category || 'Event Poster',
              })
            }
            className="absolute inset-0 w-full h-full object-cover cursor-zoom-in"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/35 pointer-events-none" />

        {/* Top Bar */}
        <div className="absolute top-[calc(1rem+env(safe-area-inset-top,0px))] inset-x-5 flex items-center justify-between gap-2 z-10">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 bg-slate-950/45 border border-white/25 rounded-full text-white flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
            aria-label="Back"
          >
            <ChevronLeft size={20} />
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleShare}
              className="w-10 h-10 bg-slate-950/45 border border-white/25 rounded-full text-white flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
              aria-label="Share event"
            >
              <Share2 size={16} />
            </button>
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => onEdit(event)}
                  className="w-10 h-10 bg-slate-950/45 border border-white/25 rounded-full text-white flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
                  aria-label="Edit event"
                >
                  <Edit3 size={16} />
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDeleteClick}
                  className={`h-10 px-3 rounded-full border text-xs font-bold flex items-center gap-1.5 active:scale-90 transition-all cursor-pointer ${
                    confirmDelete
                      ? 'bg-rose-600 border-rose-400 text-white'
                      : 'bg-slate-950/45 border-white/25 text-white hover:bg-rose-600/80'
                  }`}
                  aria-label="Delete event"
                >
                  <Trash2 size={15} />
                  {confirmDelete && <span>{deleting ? '...' : 'Confirm'}</span>}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Bottom Hero Title */}
        <div className="absolute bottom-9 inset-x-5 z-10 text-white pointer-events-none">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-md bg-[#1A64F0] text-white text-[10px] font-extrabold uppercase tracking-wider">
                {event.category || 'Campus Event'}
              </span>
              {countdown && countdown.tone !== 'past' ? (
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider font-mono ${
                    countdown.tone === 'live'
                      ? 'bg-emerald-500 text-white'
                      : 'bg-white/20 text-white border border-white/25'
                  }`}
                >
                  {countdown.label}
                </span>
              ) : (
                <span className="text-[11px] font-bold text-blue-100">
                  {parsed.isUpcoming ? 'Upcoming' : 'Past Event'}
                </span>
              )}
            </div>

            {heroImage && (
              <button
                type="button"
                onClick={() =>
                  setLightboxImage({
                    url: heroImage,
                    title: event.title,
                    caption: `${event.clubName} · ${parsed.dateLabel} (${parsed.timeLabel})`,
                    tag: event.category || 'Event Poster',
                  })
                }
                aria-label="Zoom event poster"
                className="pointer-events-auto w-8 h-8 rounded-lg bg-slate-950/55 border border-white/25 text-white flex items-center justify-center hover:bg-slate-950/75 cursor-pointer"
              >
                <Maximize2 size={13} />
              </button>
            )}
          </div>
          <h1 className="text-[20px] font-extrabold tracking-tight leading-snug line-clamp-2">
            {event.title}
          </h1>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 bg-[#F5F8FF] dark:bg-[#070D1F] -mt-5 rounded-t-[26px] px-5 pt-5 safe-bottom-scroll relative z-10 space-y-4">
        {/* Organizer Strip */}
        <button
          type="button"
          onClick={() => onOpenClub(event.clubId)}
          className="w-full ax-card rounded-[18px] p-3.5 flex items-center justify-between gap-3 hover:border-[#1A64F0]/50 transition-colors cursor-pointer text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            {club ? (
              <ClubCrest club={club} size="sm" />
            ) : (
              <div className="w-11 h-11 rounded-[13px] bg-[#EBF3FF] dark:bg-[#17264A] border border-[#C8DCFB] dark:border-[#1D3158] flex items-center justify-center overflow-hidden shrink-0">
                <Building2 size={20} className="text-[#1A64F0] dark:text-[#60A5FA]" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Organized by
              </p>
              <p className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white truncate">
                {event.clubName}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] shrink-0">
            View Club →
          </span>
        </button>

        {/* Action Buttons Row */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onToggleInterested(event)}
            className={`h-11 rounded-[14px] text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer ${
              isInterested
                ? 'bg-[#1A64F0] text-white shadow-[0_6px_16px_rgba(26,100,240,0.3)]'
                : 'ax-card text-[#1A64F0] dark:text-[#60A5FA] border-[#BFD7FC]'
            }`}
          >
            <Heart size={15} className={isInterested ? 'fill-current' : ''} />
            <span>Interested ({interestedCount})</span>
          </button>

          <button
            type="button"
            disabled={savingCal || savedToCalendar}
            onClick={handleSaveToCalendar}
            className={`h-11 rounded-[14px] text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer ${
              savedToCalendar
                ? 'bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'ax-card text-[#0F172A] dark:text-white hover:border-[#1A64F0]/50'
            }`}
          >
            {savedToCalendar ? <Check size={15} /> : <CalendarPlus size={15} className="text-[#1A64F0]" />}
            <span>{savedToCalendar ? 'In Calendar' : savingCal ? 'Saving...' : 'Add to Calendar'}</span>
          </button>
        </div>

        {/* Primary Registration CTA (when available) */}
        {event.registrationUrl && (
          <a
            href={event.registrationUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-12 gradient-btn rounded-[15px] text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2"
          >
            <span>Register for This Event</span>
            <ExternalLink size={15} />
          </a>
        )}

        {/* Structured Date, Time & Venue Card */}
        <section className="ax-card rounded-[20px] p-4 grid grid-cols-2 gap-3.5">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <Calendar size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Date
              </p>
              <p className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white mt-0.5">
                {parsed.dateLabel}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <Clock size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Time
              </p>
              <p className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white mt-0.5">
                {parsed.timeLabel}
              </p>
            </div>
          </div>

          <div className="col-span-2 flex items-start gap-2.5 pt-2.5 border-t border-[#EDF3FC] dark:border-[#1B2A4A]">
            <div className="w-9 h-9 rounded-xl bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <MapPin size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Venue / Location
              </p>
              <p className="text-[13px] font-extrabold text-[#0F172A] dark:text-white mt-0.5">
                {event.location}
              </p>
            </div>
          </div>

          {event.deadline && (
            <div className="col-span-2 flex items-center gap-2 pt-2.5 border-t border-[#EDF3FC] dark:border-[#1B2A4A] text-amber-700 dark:text-amber-300 text-xs font-bold">
              <AlertCircle size={14} className="shrink-0" />
              <span>Registration Deadline: {event.deadline}</span>
            </div>
          )}
        </section>

        {/* About Event */}
        <section className="ax-card rounded-[20px] p-4 space-y-2.5">
          <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
            About Event
          </h2>
          <p className="text-[13.5px] text-[#334155] dark:text-slate-200 leading-relaxed whitespace-pre-line font-medium">
            {event.description}
          </p>
          {event.details && (
            <div className="pt-3 mt-2 border-t border-[#EDF3FC] dark:border-[#1B2A4A]">
              <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA] mb-1.5">
                Schedule &amp; Guidelines
              </h3>
              <p className="text-[13px] text-[#475569] dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {event.details}
              </p>
            </div>
          )}
        </section>

        {/* Guest Speakers */}
        {Array.isArray(event.guests) && event.guests.length > 0 && (
          <section className="ax-card rounded-[20px] p-4 space-y-2.5">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400 flex items-center gap-1.5">
              <Users size={13} className="text-[#1A64F0]" /> Guest Speakers &amp; Mentors
            </h2>
            <div className="flex flex-wrap gap-2">
              {event.guests.map((guest, idx) => (
                <span
                  key={`${guest}-${idx}`}
                  className="px-3 py-1.5 rounded-xl bg-[#EBF3FF] dark:bg-[#17264A] border border-[#C8DCFB] dark:border-[#1D3158] text-[12px] font-bold text-[#0F172A] dark:text-slate-100"
                >
                  {guest}
                </span>
              ))}
            </div>
          </section>
        )}
      </div>

      <ImageLightboxModal image={lightboxImage} onClose={() => setLightboxImage(null)} />
    </div>
  );
}
