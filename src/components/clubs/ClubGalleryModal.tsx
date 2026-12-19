/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Camera, Upload, X } from 'lucide-react';
import type { ClubGalleryTag } from '../../types';
import { CLUB_GALLERY_TAGS, validateClubGalleryInput } from '../../utils/clubUtils';
import { compressImage, IMAGE_COMPRESSION_PRESETS } from '../../utils/imageCompressor';
import { ModalPortal } from '../ModalPortal';
import { showToast } from '../Toast';

interface ClubGalleryModalProps {
  open: boolean;
  clubName: string;
  onClose: () => void;
  onSubmit: (input: {
    imageUrl: string;
    caption: string;
    tag: ClubGalleryTag;
  }) => Promise<void>;
}

export function ClubGalleryModal({
  open,
  clubName,
  onClose,
  onSubmit,
}: ClubGalleryModalProps) {
  const [imageUrl, setImageUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [tag, setTag] = useState<ClubGalleryTag>('Event');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setImageUrl('');
    setCaption('');
    setTag('Event');
  }, [open]);

  const handleUpload = async (file: File) => {
    try {
      const compressed = await compressImage(file, IMAGE_COMPRESSION_PRESETS.clubBanner);
      setImageUrl(compressed.dataUrl);
      showToast('Photo ready!', 'success');
    } catch {
      showToast('Could not process photo.', 'error');
    }
  };

  const handleSave = async () => {
    const err = validateClubGalleryInput({ imageUrl, caption });
    if (err) {
      showToast(err, 'error');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({ imageUrl, caption, tag });
      onClose();
    } catch (e: any) {
      showToast(e?.message || 'Could not add highlight photo.', 'error');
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
            className="fixed inset-0 z-[115] flex items-center justify-center px-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] bg-slate-950/65 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="ax-modal-card w-full max-w-md rounded-[24px] overflow-hidden flex flex-col max-h-[88dvh]"
            >
              <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                    <Camera size={17} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-extrabold tracking-tight leading-tight truncate">
                      Add Club Highlight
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

              <div className="p-5 space-y-3.5 overflow-y-auto no-scrollbar">
                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                    Highlight Tag
                  </label>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {CLUB_GALLERY_TAGS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setTag(item)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                          tag === item
                            ? 'bg-[#1A64F0] text-white'
                            : 'bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA]'
                        }`}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                    Photo *
                  </label>
                  <div className="flex items-center gap-2 mt-1">
                    <input
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="https://... or upload photo"
                      className="flex-1 ax-input p-3 rounded-xl text-xs font-medium"
                    />
                    <label className="shrink-0 w-11 h-11 bg-[#1A64F0] border border-[#C8DCFB] dark:border-[#1D3158] rounded-xl flex items-center justify-center text-white cursor-pointer clay-icon-well">
                      <Upload size={16} />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUpload(file);
                        }}
                      />
                    </label>
                  </div>

                  {imageUrl && (
                    <div className="mt-2.5 relative rounded-2xl overflow-hidden border border-[#DCE8FA] dark:border-[#1D3158] aspect-[16/10] bg-slate-100 dark:bg-[#0D162D]">
                      <img src={imageUrl} alt="Highlight preview" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setImageUrl('')}
                        aria-label="Remove photo"
                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-slate-950/70 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                    Caption *
                  </label>
                  <input
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="e.g. React Bootcamp 2026 — Lab 302 group photo"
                    maxLength={220}
                    className="w-full ax-input p-3 rounded-xl text-xs font-bold mt-1"
                  />
                </div>
              </div>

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
                  onClick={() => void handleSave()}
                  className="flex-1 py-3 gradient-btn rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Adding...' : 'Add to Gallery'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
