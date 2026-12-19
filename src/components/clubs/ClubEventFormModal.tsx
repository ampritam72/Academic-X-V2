/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Upload, Calendar, Image as ImageIcon } from 'lucide-react';
import type { ClubEvent, ClubEventCategory } from '../../types';
import { CLUB_EVENT_CATEGORIES, validateClubEventInput } from '../../utils/clubUtils';
import type { SaveClubEventInput } from '../../services/clubService';
import { compressImage, IMAGE_COMPRESSION_PRESETS } from '../../utils/imageCompressor';
import { ModalPortal } from '../ModalPortal';
import { showToast } from '../Toast';

interface ClubEventFormModalProps {
  open: boolean;
  editingEvent?: ClubEvent | null;
  clubName: string;
  onClose: () => void;
  onSubmit: (input: SaveClubEventInput) => Promise<void>;
}

export function ClubEventFormModal({
  open,
  editingEvent,
  clubName,
  onClose,
  onSubmit,
}: ClubEventFormModalProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ClubEventCategory>('Workshop');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [location, setLocation] = useState('');
  const [registrationUrl, setRegistrationUrl] = useState('');
  const [deadline, setDeadline] = useState('');
  const [details, setDetails] = useState('');
  const [guestsText, setGuestsText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingEvent) {
      setTitle(editingEvent.title || '');
      setCategory(editingEvent.category || 'Workshop');
      setDescription(editingEvent.description || '');
      setDate(editingEvent.date || '');
      setLocation(editingEvent.location || '');
      setRegistrationUrl(editingEvent.registrationUrl || '');
      setDeadline(editingEvent.deadline || '');
      setDetails(editingEvent.details || '');
      setGuestsText(Array.isArray(editingEvent.guests) ? editingEvent.guests.join(', ') : '');
      setImageUrl(editingEvent.imageUrl || '');
    } else {
      setTitle('');
      setCategory('Workshop');
      setDescription('');
      setDate('');
      setLocation('');
      setRegistrationUrl('');
      setDeadline('');
      setDetails('');
      setGuestsText('');
      setImageUrl('');
    }
  }, [open, editingEvent]);

  const handleUploadPoster = async (file: File) => {
    try {
      const compressed = await compressImage(file, IMAGE_COMPRESSION_PRESETS.clubBanner);
      setImageUrl(compressed.dataUrl);
      showToast('Event poster compressed & attached!', 'success');
    } catch {
      showToast('Could not process poster image.', 'error');
    }
  };

  const handleSave = async () => {
    const err = validateClubEventInput({
      title,
      description,
      date,
      location,
      imageUrl,
      registrationUrl,
    });
    if (err) {
      showToast(err, 'error');
      return;
    }

    setSaving(true);
    try {
      const guests = guestsText
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean);

      await onSubmit({
        title,
        category,
        description,
        date,
        location,
        registrationUrl,
        deadline,
        details,
        guests,
        imageUrl,
      });
      onClose();
    } catch (e: any) {
      showToast(e?.message || 'Failed to save event.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {open && (
          <div
            onClick={() => !saving && onClose()}
            className="fixed inset-0 z-[110] flex items-center justify-center px-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] bg-slate-950/65 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="ax-modal-card w-full max-w-md rounded-[24px] overflow-hidden flex flex-col max-h-[88dvh]"
            >
              {/* Modal Header */}
              <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                    <Calendar size={17} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-extrabold tracking-tight leading-tight truncate">
                      {editingEvent ? 'Edit Club Event' : 'Publish Club Event'}
                    </h2>
                    <p className="text-[11px] text-blue-100 truncate">{clubName}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white cursor-pointer"
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Form Body */}
              <div className="p-5 space-y-3.5 overflow-y-auto no-scrollbar">
                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                    Event Title *
                  </label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. React & Firebase Hands-on Bootcamp"
                    className="w-full ax-input p-3 rounded-xl text-xs font-bold mt-1"
                  />
                </div>

                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                    Category
                  </label>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {CLUB_EVENT_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                          category === cat
                            ? 'bg-[#1A64F0] text-white'
                            : 'bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                      Date &amp; Time *
                    </label>
                    <input
                      type="datetime-local"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full ax-input p-3 rounded-xl text-xs font-bold mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                      Venue / Location *
                    </label>
                    <input
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g. VU Auditorium / Lab 402"
                      className="w-full ax-input p-3 rounded-xl text-xs font-bold mt-1"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                    Description *
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="What will students learn or experience at this event?"
                    className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1 h-22"
                  />
                </div>

                {/* Event Poster Upload */}
                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                    Event Poster / Banner (Optional)
                  </label>
                  <div className="flex items-center gap-2 mt-1">
                    <input
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="Paste https:// image URL or upload poster"
                      className="flex-1 ax-input p-3 rounded-xl text-xs font-medium"
                    />
                    <label className="shrink-0 w-11 h-11 bg-[#1A64F0] border border-[#C8DCFB] dark:border-[#1D3158] rounded-xl flex items-center justify-center text-white cursor-pointer active:scale-95 clay-icon-well">
                      <Upload size={16} />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUploadPoster(file);
                        }}
                      />
                    </label>
                  </div>
                  {imageUrl && (
                    <div className="mt-2 relative rounded-xl overflow-hidden border border-[#D4E3FA] dark:border-[#1D3158] h-28 bg-slate-100 dark:bg-slate-900">
                      <img src={imageUrl} alt="Poster preview" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setImageUrl('')}
                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-slate-950/70 text-white flex items-center justify-center cursor-pointer"
                        aria-label="Remove poster"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                      Registration Link (Optional)
                    </label>
                    <input
                      value={registrationUrl}
                      onChange={(e) => setRegistrationUrl(e.target.value)}
                      placeholder="https://forms.gle/..."
                      className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                      Deadline Note (Optional)
                    </label>
                    <input
                      value={deadline}
                      onChange={(e) => setDeadline(e.target.value)}
                      placeholder="e.g. 20 Dec, 11:59 PM"
                      className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                    Guest Speakers (Comma separated, optional)
                  </label>
                  <input
                    value={guestsText}
                    onChange={(e) => setGuestsText(e.target.value)}
                    placeholder="e.g. Dr. A.H.M. Rahmatullah Imon, Senior SWE at Cefalo"
                    className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1"
                  />
                </div>

                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                    Schedule / Guidelines (Optional)
                  </label>
                  <textarea
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder="Bring your laptop, certificate provided to attendees..."
                    className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1 h-18"
                  />
                </div>

                {!imageUrl && (
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400 flex items-center gap-1.5">
                    <ImageIcon size={13} className="text-[#1A64F0]" />
                    If no poster is uploaded, the club&apos;s banner will be used automatically.
                  </p>
                )}
              </div>

              {/* Footer */}
              <div className="px-5 py-3.5 border-t border-[#E6EEF9] dark:border-[#1D3158] flex gap-2.5 shrink-0 bg-white dark:bg-[#0F1B33]">
                <button
                  type="button"
                  disabled={saving}
                  onClick={onClose}
                  className="flex-1 py-3 bg-[#EDF3FC] dark:bg-[#17264A] text-[#475569] dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="flex-1 py-3 gradient-btn rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingEvent ? 'Save Changes' : 'Publish Event'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
