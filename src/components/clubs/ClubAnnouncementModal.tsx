/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Upload, Megaphone, Pin } from 'lucide-react';
import type { ClubAnnouncement, ClubAnnouncementCategory } from '../../types';
import {
  CLUB_ANNOUNCEMENT_CATEGORIES,
  validateClubAnnouncementInput,
} from '../../utils/clubUtils';
import { compressImage, IMAGE_COMPRESSION_PRESETS } from '../../utils/imageCompressor';
import { ModalPortal } from '../ModalPortal';
import { showToast } from '../Toast';

interface ClubAnnouncementModalProps {
  open: boolean;
  editingPost?: ClubAnnouncement | null;
  clubName: string;
  onClose: () => void;
  onSubmit: (input: {
    title: string;
    content: string;
    category: ClubAnnouncementCategory;
    imageUrl?: string;
    linkUrl?: string;
    pinned?: boolean;
  }) => Promise<void>;
}

export function ClubAnnouncementModal({
  open,
  editingPost,
  clubName,
  onClose,
  onSubmit,
}: ClubAnnouncementModalProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ClubAnnouncementCategory>('Announcement');
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [pinned, setPinned] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingPost) {
      setTitle(editingPost.title || '');
      setCategory(editingPost.category || 'Announcement');
      setContent(editingPost.content || '');
      setImageUrl(editingPost.imageUrl || '');
      setLinkUrl(editingPost.linkUrl || '');
      setPinned(Boolean(editingPost.pinned));
    } else {
      setTitle('');
      setCategory('Announcement');
      setContent('');
      setImageUrl('');
      setLinkUrl('');
      setPinned(false);
    }
  }, [open, editingPost]);

  const handleUploadPhoto = async (file: File) => {
    try {
      const compressed = await compressImage(file, IMAGE_COMPRESSION_PRESETS.clubBanner);
      setImageUrl(compressed.dataUrl);
      showToast('Photo attached!', 'success');
    } catch {
      showToast('Could not process image.', 'error');
    }
  };

  const handleSave = async () => {
    const err = validateClubAnnouncementInput({ title, content, imageUrl, linkUrl });
    if (err) {
      showToast(err, 'error');
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        title,
        content,
        category,
        imageUrl,
        linkUrl,
        pinned,
      });
      onClose();
    } catch (e: any) {
      showToast(e?.message || 'Could not publish club update.', 'error');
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
              <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                    <Megaphone size={17} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-extrabold tracking-tight leading-tight truncate">
                      {editingPost ? 'Edit Club Update' : 'Post Club Update'}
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
                    Update Category
                  </label>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {CLUB_ANNOUNCEMENT_CATEGORIES.map((cat) => (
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

                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                    Headline *
                  </label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Executive Member Recruitment — Spring 2026"
                    className="w-full ax-input p-3 rounded-xl text-xs font-bold mt-1"
                  />
                </div>

                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                    Details / Announcement *
                  </label>
                  <textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Share workshop schedules, recruitment instructions, or club achievements..."
                    className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1 h-28"
                  />
                </div>

                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                    Action Link (Optional)
                  </label>
                  <input
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://forms.gle/... or slides/resource URL"
                    className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1"
                  />
                </div>

                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                    Photo Attachment (Optional)
                  </label>
                  <div className="flex items-center gap-2 mt-1">
                    <input
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="https://... or upload image"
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
                          if (file) void handleUploadPhoto(file);
                        }}
                      />
                    </label>
                  </div>
                  {imageUrl && (
                    <div className="mt-2 relative rounded-xl overflow-hidden border border-[#D4E3FA] dark:border-[#1D3158] h-28">
                      <img src={imageUrl} alt="Attachment preview" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setImageUrl('')}
                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-slate-950/70 text-white flex items-center justify-center cursor-pointer"
                        aria-label="Remove photo"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  )}
                </div>

                <label className="flex items-center justify-between p-3 rounded-xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#DCE8FA] dark:border-[#1D3158] cursor-pointer">
                  <span className="flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-white">
                    <Pin size={14} className="text-[#1A64F0]" /> Pin this update to top of feed
                  </span>
                  <input
                    type="checkbox"
                    checked={pinned}
                    onChange={(e) => setPinned(e.target.checked)}
                    className="w-4 h-4 accent-[#1A64F0]"
                  />
                </label>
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
                  onClick={handleSave}
                  className="flex-1 py-3 gradient-btn rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Publishing...' : editingPost ? 'Save Update' : 'Publish Update'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
