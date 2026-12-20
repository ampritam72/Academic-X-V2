/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft,
  Image as ImageIcon,
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
  UploadCloud,
  Eye,
  EyeOff,
  X,
  LayoutGrid,
  SlidersHorizontal,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import {
  useBanners,
  PAGE_SLOT_LABELS,
  type CloudBannerDoc,
} from '../context/BannerContext';
import {
  DASHBOARD_BANNERS,
  PAGE_BANNERS,
  type FeatureBannerConfig,
  type PageBannerKey,
} from '../data/banners';
import { ModalPortal } from '../components/ModalPortal';
import { PageFeatureBanner } from '../components/PageFeatureBanner';
import { showToast } from '../components/Toast';
import { compressImage } from '../utils/imageCompressor';
import { isSafeImageUrl } from '../utils/academicUtils';
import { recordAuditLog } from '../lib/roleService';

interface AdminBannerManagerProps {
  onBack: () => void;
}

const ROUTE_OPTIONS = [
  { label: 'No Link (Display Only)', value: '' },
  { label: 'Calendar & Schedule', value: '/calendar-schedule' },
  { label: 'Smart Study Suite', value: '/smart-study' },
  { label: 'Slides & Question Bank', value: '/all-slides' },
  { label: 'Campus Clubs', value: '/clubs' },
  { label: 'Notice Board', value: '/notices' },
  { label: 'Study Tools', value: '/tools' },
  { label: 'Campus Directory', value: '/smart-navigation' },
  { label: 'Academic Calendar', value: '/academic-calendar' },
  { label: 'Resume Builder', value: '/resume-builder' },
  { label: 'Students Corner', value: '/students-corner' },
  { label: 'Job & Hiring Corner', value: '/job-corner' },
];

const GRADIENT_PRESETS = [
  { label: 'Midnight Royal', value: 'from-[#061332] via-[#0F2A66] to-[#1A64F0]' },
  { label: 'Deep Cobalt', value: 'from-[#071535] via-[#13327A] to-[#2563EB]' },
  { label: 'Ocean Sapphire', value: 'from-[#061539] via-[#0E2F76] to-[#3B82F6]' },
  { label: 'Royal Navy', value: 'from-[#0A193A] via-[#134AC0] to-[#1A64F0]' },
];

const PAGE_SLOTS = Object.keys(PAGE_BANNERS) as PageBannerKey[];

export function AdminBannerManager({ onBack }: AdminBannerManagerProps) {
  const { user } = useAuth();
  const { cloudBanners, hasCloudDashboardBanners, getCloudPageOverride } = useBanners();
  const isAdmin = Boolean(user?.roles?.includes('Admin'));

  const [tab, setTab] = useState<'dashboard' | 'pages'>('dashboard');
  const [seeding, setSeeding] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Modal editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [editorPlacement, setEditorPlacement] = useState<'dashboard' | 'page'>('dashboard');
  const [editorSlotKey, setEditorSlotKey] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [compressing, setCompressing] = useState(false);

  const [form, setForm] = useState({
    imageSrc: '',
    imageAlt: '',
    fullBleedGraphic: false,
    titleLine1: '',
    titleAccent: '',
    subtitle: '',
    route: '',
    fallbackGradient: GRADIENT_PRESETS[0].value,
    active: true,
    order: 1,
  });

  const dashboardCloudSlides = cloudBanners.filter((b) => b.placement === 'dashboard');

  if (!isAdmin) {
    return (
      <div className="min-h-[100dvh] bg-transparent flex items-center justify-center p-6 text-center">
        <div className="clay-glass rounded-[24px] p-6 max-w-xs space-y-3">
          <h2 className="text-base font-extrabold text-[#0F172A] dark:text-white">Admin Only</h2>
          <p className="text-xs text-[#64748B]">Only administrators can manage dynamic app banners.</p>
          <button
            type="button"
            onClick={onBack}
            className="w-full py-2.5 rounded-xl gradient-btn text-xs font-bold"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  const openNewDashboardSlide = () => {
    setEditingDocId(null);
    setEditorPlacement('dashboard');
    setEditorSlotKey('');
    setForm({
      imageSrc: '',
      imageAlt: '',
      fullBleedGraphic: false,
      titleLine1: '',
      titleAccent: '',
      subtitle: '',
      route: '/notices',
      fallbackGradient: GRADIENT_PRESETS[0].value,
      active: true,
      order: dashboardCloudSlides.length + 1,
    });
    setEditorOpen(true);
  };

  const openEditDashboardSlide = (slide: CloudBannerDoc) => {
    setEditingDocId(slide.id);
    setEditorPlacement('dashboard');
    setEditorSlotKey('');
    setForm({
      imageSrc: slide.imageSrc,
      imageAlt: slide.imageAlt,
      fullBleedGraphic: slide.fullBleedGraphic,
      titleLine1: slide.titleLine1,
      titleAccent: slide.titleAccent,
      subtitle: slide.subtitle,
      route: slide.route,
      fallbackGradient: slide.fallbackGradient || GRADIENT_PRESETS[0].value,
      active: slide.active,
      order: slide.order,
    });
    setEditorOpen(true);
  };

  const openEditPageSlot = (slotKey: PageBannerKey) => {
    const existing = getCloudPageOverride(slotKey);
    const fallback = PAGE_BANNERS[slotKey];
    setEditingDocId(`page_${slotKey}`);
    setEditorPlacement('page');
    setEditorSlotKey(slotKey);
    setForm({
      imageSrc: existing?.imageSrc || (typeof fallback.imageSrc === 'string' && fallback.imageSrc.startsWith('/') ? fallback.imageSrc : ''),
      imageAlt: existing?.imageAlt || fallback.imageAlt,
      fullBleedGraphic: existing ? existing.fullBleedGraphic : Boolean(fallback.fullBleedGraphic),
      titleLine1: existing ? existing.titleLine1 : fallback.titleLine1 || '',
      titleAccent: existing ? existing.titleAccent : fallback.titleAccent || '',
      subtitle: existing ? existing.subtitle : fallback.subtitle || '',
      route: '',
      fallbackGradient: existing?.fallbackGradient || fallback.fallbackGradient,
      active: existing ? existing.active : true,
      order: 1,
    });
    setEditorOpen(true);
  };

  const handleImagePick = async (file: File | null) => {
    if (!file) return;
    setCompressing(true);
    try {
      // Keep base64 dataUrl strictly under Firestore's 200,000 character rule (~135 KB binary)
      const result = await compressImage(file, {
        maxWidth: 1200,
        maxHeight: 600,
        quality: 0.88,
        minQuality: 0.72,
        maxSizeKB: 115,
        hardMaxKB: 135,
      });
      if (!result.dataUrl || result.dataUrl.length > 195000) {
        showToast('Image is still too large after compression. Try a simpler image or HTTPS URL.', 'error');
        return;
      }
      setForm((prev) => ({
        ...prev,
        imageSrc: result.dataUrl,
        imageAlt: prev.imageAlt || file.name.replace(/\.[^/.]+$/, '').slice(0, 140),
      }));
      const savedNote = result.savedPercent >= 5 ? ` (${result.savedPercent}% smaller)` : '';
      showToast(`Banner image optimized${savedNote}!`, 'success');
    } catch (err) {
      console.error('Banner image compress error:', err);
      showToast('Failed to process image.', 'error');
    } finally {
      setCompressing(false);
    }
  };

  const handleSeedDefaultDashboard = async () => {
    if (!user?.id || seeding) return;
    setSeeding(true);
    try {
      const batch = writeBatch(db);
      DASHBOARD_BANNERS.forEach((b, idx) => {
        // Keep only portable URLs (/assets/...) or empty so built-in gradient works cleanly
        const portableImg =
          typeof b.imageSrc === 'string' && (b.imageSrc.startsWith('/assets/') || b.imageSrc.startsWith('https://'))
            ? b.imageSrc
            : '';
        batch.set(doc(db, 'app_banners', `dash_default_${idx + 1}`), {
          placement: 'dashboard',
          slotKey: '',
          imageSrc: portableImg,
          imageAlt: b.imageAlt.slice(0, 140),
          fullBleedGraphic: Boolean(b.fullBleedGraphic && portableImg),
          titleLine1: (b.titleLine1 || '').slice(0, 80),
          titleAccent: (b.titleAccent || '').slice(0, 80),
          subtitle: (b.subtitle || '').slice(0, 180),
          route: b.route || '',
          fallbackGradient: b.fallbackGradient.slice(0, 120),
          active: true,
          order: idx + 1,
          updatedBy: user.id,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      await recordAuditLog({
        actorUid: user.id,
        actorName: user.fullName,
        action: 'seed_app_banners',
        targetType: 'app_banners',
        targetId: 'dashboard_defaults',
        details: 'Published default Home carousel slides to Firestore',
      });
      showToast('Default Home carousel slides published!', 'success');
    } catch (err) {
      console.error('Seed banners error:', err);
      showToast('Failed to publish default slides.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveBanner = async () => {
    if (!user?.id || saving) return;
    const cleanImg = form.imageSrc.trim();
    if (cleanImg && !isSafeImageUrl(cleanImg)) {
      showToast('Image must be a valid HTTPS URL, /assets/ path, or uploaded image.', 'error');
      return;
    }
    if (cleanImg.length > 200000) {
      showToast('Image payload exceeds 200 KB limit. Upload a smaller image or paste an HTTPS URL.', 'error');
      return;
    }
    const cleanRoute = form.route.trim();
    if (cleanRoute && !/^\/[a-zA-Z0-9_\-/]*$/.test(cleanRoute)) {
      showToast('Route must start with / (e.g. /notices).', 'error');
      return;
    }

    const titleLine1 = form.titleLine1.trim().slice(0, 80);
    const titleAccent = form.titleAccent.trim().slice(0, 80);
    const subtitle = form.subtitle.trim().slice(0, 180);
    const imageAlt = (form.imageAlt.trim() || `${titleLine1} ${titleAccent}`.trim() || 'Academic X Banner').slice(0, 140);

    if (!cleanImg && !titleLine1 && !titleAccent) {
      showToast('Add a banner image or headline text before saving.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        placement: editorPlacement,
        slotKey: editorPlacement === 'page' ? editorSlotKey : '',
        imageSrc: cleanImg,
        imageAlt,
        fullBleedGraphic: Boolean(form.fullBleedGraphic),
        titleLine1,
        titleAccent,
        subtitle,
        route: editorPlacement === 'dashboard' ? cleanRoute : '',
        fallbackGradient: form.fallbackGradient.slice(0, 120),
        active: Boolean(form.active),
        order: Math.max(0, Math.min(100, Math.round(Number(form.order) || 1))),
        updatedBy: user.id,
        updatedAt: serverTimestamp(),
      };

      if (editorPlacement === 'page' && editorSlotKey) {
        await setDoc(doc(db, 'app_banners', `page_${editorSlotKey}`), payload);
        await recordAuditLog({
          actorUid: user.id,
          actorName: user.fullName,
          action: 'update_page_banner',
          targetType: 'app_banners',
          targetId: `page_${editorSlotKey}`,
          details: `Updated ${PAGE_SLOT_LABELS[editorSlotKey as PageBannerKey] || editorSlotKey} banner`,
        });
        showToast('Page banner updated live!', 'success');
      } else if (editingDocId) {
        await updateDoc(doc(db, 'app_banners', editingDocId), payload);
        showToast('Carousel slide updated!', 'success');
      } else {
        const created = await addDoc(collection(db, 'app_banners'), payload);
        await recordAuditLog({
          actorUid: user.id,
          actorName: user.fullName,
          action: 'create_dashboard_banner',
          targetType: 'app_banners',
          targetId: created.id,
          details: `Added Home carousel slide: ${imageAlt}`,
        });
        showToast('New Home carousel banner published!', 'success');
      }
      setEditorOpen(false);
    } catch (err) {
      console.error('Save banner error:', err);
      showToast('Failed to save banner.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (slide: CloudBannerDoc) => {
    if (!user?.id) return;
    try {
      await updateDoc(doc(db, 'app_banners', slide.id), {
        active: !slide.active,
        updatedBy: user.id,
        updatedAt: serverTimestamp(),
      });
      showToast(slide.active ? 'Banner hidden from users' : 'Banner is now live', 'info');
    } catch {
      showToast('Failed to update banner visibility.', 'error');
    }
  };

  const handleDeleteBanner = async (id: string, label: string) => {
    if (!user?.id) return;
    try {
      await deleteDoc(doc(db, 'app_banners', id));
      setConfirmDeleteId(null);
      await recordAuditLog({
        actorUid: user.id,
        actorName: user.fullName,
        action: 'delete_app_banner',
        targetType: 'app_banners',
        targetId: id,
        details: `Deleted banner: ${label}`,
      });
      showToast('Banner removed', 'info');
    } catch {
      showToast('Failed to delete banner.', 'error');
    }
  };

  const previewBanner: FeatureBannerConfig = {
    id: 'preview-banner',
    imageSrc: form.imageSrc || (editorPlacement === 'page' && editorSlotKey ? PAGE_BANNERS[editorSlotKey as PageBannerKey]?.imageSrc || '' : ''),
    imageAlt: form.imageAlt || 'Preview',
    fullBleedGraphic: form.fullBleedGraphic,
    aspectRatio: form.fullBleedGraphic ? '16/9' : '2/1',
    titleLine1: form.titleLine1,
    titleAccent: form.titleAccent,
    subtitle: form.subtitle,
    fallbackGradient: form.fallbackGradient,
  };

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <header className="px-5 safe-top-header ax-brand-header text-white flex items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go Back"
            className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/25 rounded-[13px] flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="min-w-0">
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
              Banner Manager
            </h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">
              Live Home Carousel &amp; Page Banners
            </p>
          </div>
        </div>
        {tab === 'dashboard' && (
          <button
            type="button"
            onClick={openNewDashboardSlide}
            className="px-3 py-2 rounded-[12px] bg-white hover:bg-[#EBF3FF] text-[#1A64F0] text-[11.5px] font-extrabold flex items-center gap-1 shadow-sm active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            <Plus size={14} strokeWidth={2.6} /> Add Slide
          </button>
        )}
      </header>

      <div className="p-5 space-y-4">
        {/* Switcher */}
        <div className="bg-[#EBF3FF] dark:bg-[#111B33] p-1 rounded-[14px] grid grid-cols-2 gap-1 border border-[#DCE8FA] dark:border-[#1E2E52]">
          <button
            type="button"
            onClick={() => setTab('dashboard')}
            className={`py-2.5 rounded-[10px] text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
              tab === 'dashboard'
                ? 'bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white shadow-sm'
                : 'text-[#475569] dark:text-slate-400'
            }`}
          >
            <SlidersHorizontal size={14} /> Home Carousel ({hasCloudDashboardBanners ? dashboardCloudSlides.length : DASHBOARD_BANNERS.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('pages')}
            className={`py-2.5 rounded-[10px] text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
              tab === 'pages'
                ? 'bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white shadow-sm'
                : 'text-[#475569] dark:text-slate-400'
            }`}
          >
            <LayoutGrid size={14} /> Page Banners ({PAGE_SLOTS.length})
          </button>
        </div>

        {tab === 'dashboard' ? (
          <div className="space-y-3.5">
            {!hasCloudDashboardBanners && (
              <div className="clay-glass p-4 rounded-[20px] border border-[#BFD6FA] dark:border-blue-500/30 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#1A64F0] text-white flex items-center justify-center shrink-0 clay-icon-well">
                    <ImageIcon size={17} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-extrabold text-[#0F172A] dark:text-white">
                      Using Built-In Home Carousel (4 Slides)
                    </h3>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5 leading-relaxed">
                      Add your own live carousel slide or publish the starter slides to Firestore so you can customize, reorder, or hide any slide anytime.
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSeedDefaultDashboard}
                    disabled={seeding}
                    className="flex-1 py-2.5 rounded-xl bg-[#EBF3FF] dark:bg-slate-800 border border-[#D4E4FC] dark:border-slate-700 text-[#1A64F0] dark:text-[#60A5FA] text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <UploadCloud size={14} /> {seeding ? 'Publishing...' : 'Publish Starter Slides'}
                  </button>
                  <button
                    type="button"
                    onClick={openNewDashboardSlide}
                    className="flex-1 py-2.5 rounded-xl gradient-btn text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Plus size={14} /> Create Custom Slide
                  </button>
                </div>
              </div>
            )}

            {hasCloudDashboardBanners ? (
              dashboardCloudSlides.map((slide) => (
                <div key={slide.id} className="clay-glass p-3.5 rounded-[22px] space-y-3">
                  <PageFeatureBanner
                    banner={{
                      id: slide.id,
                      imageSrc: slide.imageSrc,
                      imageAlt: slide.imageAlt,
                      fullBleedGraphic: slide.fullBleedGraphic,
                      titleLine1: slide.titleLine1,
                      titleAccent: slide.titleAccent,
                      subtitle: slide.subtitle,
                      fallbackGradient: slide.fallbackGradient,
                    }}
                  />
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#0F172A] dark:text-white truncate">
                        #{slide.order} · {slide.titleLine1 || slide.imageAlt || 'Custom Slide'}
                      </p>
                      <p className="text-[10.5px] text-[#64748B] font-medium">
                        {slide.active ? 'Live on Home' : 'Hidden'} · Route: {slide.route || 'None'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(slide)}
                        className={`p-2 rounded-[10px] border text-xs ${
                          slide.active
                            ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                        }`}
                        title={slide.active ? 'Hide Slide' : 'Show Slide'}
                      >
                        {slide.active ? <Eye size={14} /> : <EyeOff size={14} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditDashboardSlide(slide)}
                        className="p-2 rounded-[10px] bg-[#EBF3FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[#1A64F0] dark:text-[#60A5FA]"
                        title="Edit Slide"
                      >
                        <Pencil size={14} />
                      </button>
                      {confirmDeleteId === slide.id ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteBanner(slide.id, slide.imageAlt)}
                          className="px-2.5 py-1.5 rounded-[10px] bg-rose-500 text-white text-[10px] font-bold"
                        >
                          Delete?
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(slide.id)}
                          className="p-2 rounded-[10px] bg-rose-50 dark:bg-rose-500/10 text-rose-500"
                          title="Delete Slide"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="space-y-3">
                {DASHBOARD_BANNERS.map((b, i) => (
                  <div key={b.id} className="clay-glass p-3 rounded-[22px] space-y-2 opacity-90">
                    <PageFeatureBanner banner={b} />
                    <p className="text-[11px] font-bold text-[#64748B] px-1">
                      Built-in Slide #{i + 1} · Target: {b.route || 'None'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3.5">
            {PAGE_SLOTS.map((slotKey) => {
              const override = getCloudPageOverride(slotKey);
              const fallback = PAGE_BANNERS[slotKey];
              return (
                <div key={slotKey} className="clay-glass p-3.5 rounded-[22px] space-y-2.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#0F172A] dark:text-white truncate">
                        {PAGE_SLOT_LABELS[slotKey]}
                      </p>
                      <span
                        className={`text-[10px] font-bold ${
                          override ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#64748B]'
                        }`}
                      >
                        {override ? 'Customized in Cloud' : 'Built-in Default'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {override && (
                        <button
                          type="button"
                          onClick={() => handleDeleteBanner(override.id, PAGE_SLOT_LABELS[slotKey])}
                          className="px-2.5 py-1.5 rounded-[10px] bg-slate-100 dark:bg-slate-800 text-[#475569] dark:text-slate-300 text-[10.5px] font-bold flex items-center gap-1"
                          title="Reset to Built-in Default"
                        >
                          <RotateCcw size={12} /> Reset
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditPageSlot(slotKey)}
                        className="px-3 py-1.5 rounded-[10px] bg-[#EBF3FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[#1A64F0] dark:text-[#60A5FA] text-[11px] font-bold flex items-center gap-1"
                      >
                        <Pencil size={12} /> Customize
                      </button>
                    </div>
                  </div>
                  <PageFeatureBanner banner={fallback} />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Banner Modal */}
      <ModalPortal>
        <AnimatePresence>
          {editorOpen && (
            <div
              onClick={() => !saving && !compressing && setEditorOpen(false)}
              className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 safe-top safe-bottom"
            >
              <motion.div
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.94, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="ax-modal-card w-full max-w-md rounded-[24px] overflow-hidden max-h-[90dvh] flex flex-col"
              >
              <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h2 className="text-[15.5px] font-extrabold text-white truncate">
                    {editorPlacement === 'page'
                      ? `Customize ${PAGE_SLOT_LABELS[editorSlotKey as PageBannerKey] || 'Page'} Banner`
                      : editingDocId
                      ? 'Edit Carousel Slide'
                      : 'New Home Carousel Slide'}
                  </h2>
                  <p className="text-[11px] font-semibold text-blue-100 mt-0.5">
                    Live Banner Studio
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  aria-label="Close banner editor"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white shrink-0 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-5 overflow-y-auto no-scrollbar space-y-3.5">

              {/* Live 2:1 Preview */}
              <PageFeatureBanner banner={previewBanner} disableCloudOverride />

              {/* Upload compressed banner image */}
              <div className="p-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800/70 border border-dashed border-[#BFD6FA] dark:border-slate-700 space-y-2">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] flex items-center gap-1.5">
                    <ImageIcon size={15} />
                    {compressing ? 'Optimizing image...' : 'Upload Custom Banner (Auto-Compressed 16:9)'}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-[#EBF3FF] dark:bg-slate-700 text-[10px] font-bold text-[#1A64F0] dark:text-[#60A5FA] shrink-0">
                    Choose
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleImagePick(e.target.files?.[0] || null)}
                  />
                </label>
                <input
                  placeholder="Or paste HTTPS image URL (leave blank to keep default)"
                  value={form.imageSrc.startsWith('data:') ? '' : form.imageSrc}
                  onChange={(e) => setForm({ ...form, imageSrc: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-[#DCE8FA] dark:border-slate-700 text-[11.5px] font-medium text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                />
                {form.imageSrc.startsWith('data:') && (
                  <div className="flex items-center justify-between text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                    <span>Custom compressed graphic attached ({Math.round(form.imageSrc.length / 1024)} KB)</span>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, imageSrc: '' })}
                      className="text-rose-500 font-bold"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              {/* Full-bleed toggle */}
              <label className="flex items-center justify-between p-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800/70 border border-[#DCE8FA] dark:border-slate-700 cursor-pointer">
                <div>
                  <p className="text-xs font-extrabold text-[#0F172A] dark:text-white">Full-Bleed Graphic Mode</p>
                  <p className="text-[10.5px] text-[#64748B]">Hide text overlay if your banner image already has text</p>
                </div>
                <input
                  type="checkbox"
                  checked={form.fullBleedGraphic}
                  onChange={(e) => setForm({ ...form, fullBleedGraphic: e.target.checked })}
                  className="w-4 h-4 accent-[#1A64F0]"
                />
              </label>

              {!form.fullBleedGraphic && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      placeholder="Headline Line 1"
                      value={form.titleLine1}
                      onChange={(e) => setForm({ ...form, titleLine1: e.target.value })}
                      maxLength={80}
                      className="h-10 px-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                    />
                    <input
                      placeholder="Accent Line (Blue Glow)"
                      value={form.titleAccent}
                      onChange={(e) => setForm({ ...form, titleAccent: e.target.value })}
                      maxLength={80}
                      className="h-10 px-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                    />
                  </div>
                  <input
                    placeholder="Short Subtitle"
                    value={form.subtitle}
                    onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                    maxLength={180}
                    className="w-full h-10 px-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-medium text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold uppercase text-[#64748B] ml-1 mb-1 block">
                    Fallback Theme
                  </label>
                  <select
                    value={form.fallbackGradient}
                    onChange={(e) => setForm({ ...form, fallbackGradient: e.target.value })}
                    className="w-full h-10 px-2.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
                  >
                    {GRADIENT_PRESETS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>

                {editorPlacement === 'dashboard' ? (
                  <div>
                    <label className="text-[10px] font-bold uppercase text-[#64748B] ml-1 mb-1 block">
                      Slide Order
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={form.order}
                      onChange={(e) => setForm({ ...form, order: Number(e.target.value) || 1 })}
                      className="w-full h-10 px-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
                    />
                  </div>
                ) : (
                  <div className="flex items-end pb-1">
                    <label className="flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.active}
                        onChange={(e) => setForm({ ...form, active: e.target.checked })}
                        className="w-4 h-4 accent-[#1A64F0]"
                      />
                      Active Override
                    </label>
                  </div>
                )}
              </div>

              {editorPlacement === 'dashboard' && (
                <div>
                  <label className="text-[10px] font-bold uppercase text-[#64748B] ml-1 mb-1 block">
                    Tap Destination Screen
                  </label>
                  <select
                    value={form.route}
                    onChange={(e) => setForm({ ...form, route: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
                  >
                    {ROUTE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="flex-1 py-3 rounded-xl bg-[#EDF3FC] dark:bg-slate-800 text-xs font-bold text-[#475569] dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveBanner}
                  disabled={saving || compressing}
                  className="flex-1 py-3 rounded-xl gradient-btn text-xs font-bold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Live Banner'}
                </button>
              </div>
              </div>
            </motion.div>
          </div>
        )}
        </AnimatePresence>
      </ModalPortal>
    </div>
  );
}
