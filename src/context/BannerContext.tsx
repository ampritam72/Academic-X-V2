/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from './AuthContext';
import {
  DASHBOARD_BANNERS,
  PAGE_BANNERS,
  type FeatureBannerConfig,
  type PageBannerKey,
} from '../data/banners';
import { isSafeImageUrl } from '../utils/academicUtils';

export interface CloudBannerDoc {
  id: string;
  placement: 'dashboard' | 'page';
  slotKey: string;
  imageSrc: string;
  imageAlt: string;
  fullBleedGraphic: boolean;
  titleLine1: string;
  titleAccent: string;
  subtitle: string;
  route: string;
  fallbackGradient: string;
  active: boolean;
  order: number;
  updatedBy?: string;
}

export const PAGE_BANNER_ID_TO_SLOT: Record<string, PageBannerKey> = {
  'page-tools': 'tools',
  'page-resources': 'resources',
  'page-clubs': 'clubs',
  'page-notices': 'notices',
  'page-smart-study': 'smartStudy',
  'page-syllabus': 'syllabus',
  'page-directory': 'directory',
  'page-cover-maker': 'coverMaker',
  'page-resume': 'resume',
  'page-students-corner': 'studentsCorner',
  'page-job-corner': 'jobCorner',
};

export const PAGE_SLOT_LABELS: Record<PageBannerKey, string> = {
  tools: 'Study Tools Hub',
  resources: 'Resource Hub & Question Bank',
  clubs: 'Clubs & Campus Events',
  notices: 'Notice Board & Deadlines',
  smartStudy: 'Smart Study Suite',
  syllabus: 'Syllabus Explorer',
  directory: 'Campus & Faculty Directory',
  coverMaker: 'Lab Cover Maker',
  resume: 'Tech Resume Builder',
  studentsCorner: 'Students Corner Feed',
  jobCorner: 'Job & Internship Corner',
};

interface BannerContextValue {
  cloudBanners: CloudBannerDoc[];
  dashboardBanners: FeatureBannerConfig[];
  hasCloudDashboardBanners: boolean;
  getPageBanner: (fallbackBanner: FeatureBannerConfig) => FeatureBannerConfig;
  getCloudPageOverride: (slotKey: PageBannerKey) => CloudBannerDoc | undefined;
}

const BannerContext = createContext<BannerContextValue>({
  cloudBanners: [],
  dashboardBanners: DASHBOARD_BANNERS,
  hasCloudDashboardBanners: false,
  getPageBanner: (b) => b,
  getCloudPageOverride: () => undefined,
});

const LEGACY_DASHBOARD_BANNER_MAP: Record<string, string> = {
  '/assets/images/banner_welcome.webp': '/assets/aistudio/Gemini_Generated_Image_8e99b02bbf74cf98_43ec909d.jpeg',
  '/assets/images/banner_welcome.png': '/assets/aistudio/Gemini_Generated_Image_8e99b02bbf74cf98_43ec909d.jpeg',
  '/assets/aistudio/banner_welcome_5fb1f001.png': '/assets/aistudio/Gemini_Generated_Image_8e99b02bbf74cf98_43ec909d.jpeg',
  '/assets/images/banner_future.webp': '/assets/aistudio/Gemini_Generated_Image_9831737fbc6b430f_a8fc5d42.jpeg',
  '/assets/images/banner_future.png': '/assets/aistudio/Gemini_Generated_Image_9831737fbc6b430f_a8fc5d42.jpeg',
  '/assets/aistudio/banner_future_86be9f86.png': '/assets/aistudio/Gemini_Generated_Image_9831737fbc6b430f_a8fc5d42.jpeg',
  '/assets/images/banner_dashboard_qbank.webp': '/assets/aistudio/Gemini_Generated_Image_9831737fbc6b430f__2__e68cf182.jpeg',
  '/assets/images/banner_dashboard_qbank.png': '/assets/aistudio/Gemini_Generated_Image_9831737fbc6b430f__2__e68cf182.jpeg',
  '/assets/aistudio/banner_dashboard_qbank_9fc33f6e.png': '/assets/aistudio/Gemini_Generated_Image_9831737fbc6b430f__2__e68cf182.jpeg',
  '/assets/images/banner_dashboard_clubs.webp': '/assets/aistudio/Gemini_Generated_Image_9831737fbc6b430f__1__77c3f024.jpeg',
  '/assets/images/banner_dashboard_clubs.png': '/assets/aistudio/Gemini_Generated_Image_9831737fbc6b430f__1__77c3f024.jpeg',
  '/assets/aistudio/banner_dashboard_clubs_48bb1a3d.png': '/assets/aistudio/Gemini_Generated_Image_9831737fbc6b430f__1__77c3f024.jpeg',
};

function normalizeBannerAssetPath(src: string): string {
  const mapped = LEGACY_DASHBOARD_BANNER_MAP[src.trim()];
  if (mapped) return mapped;
  return src.replace(
    /^\/assets\/images\/(banner_[a-z0-9_]+)\.(png|jpe?g)$/i,
    '/assets/images/$1.webp'
  );
}

function toFeatureBanner(docData: CloudBannerDoc, fallbackGradient: string): FeatureBannerConfig {
  const safeImage = isSafeImageUrl(docData.imageSrc)
    ? normalizeBannerAssetPath(docData.imageSrc)
    : '';
  return {
    id: docData.id,
    imageSrc: safeImage,
    imageAlt: docData.imageAlt || docData.titleLine1 || 'Academic X Banner',
    fullBleedGraphic: Boolean(docData.fullBleedGraphic),
    aspectRatio: docData.fullBleedGraphic ? '16/9' : '2/1',
    titleLine1: docData.titleLine1 || '',
    titleAccent: docData.titleAccent || '',
    subtitle: docData.subtitle || '',
    route: docData.route && docData.route.startsWith('/') ? docData.route : undefined,
    fallbackGradient: docData.fallbackGradient || fallbackGradient,
  };
}

export function BannerProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [cloudBanners, setCloudBanners] = useState<CloudBannerDoc[]>([]);

  useEffect(() => {
    if (!user?.id) {
      setCloudBanners([]);
      return;
    }

    const unsub = onSnapshot(
      query(collection(db, 'app_banners'), limit(40)),
      (snap) => {
        const list = snap.docs.map((d) => {
          const data = d.data() as Partial<CloudBannerDoc>;
          return {
            id: d.id,
            placement: data.placement === 'page' ? 'page' : 'dashboard',
            slotKey: String(data.slotKey || ''),
            imageSrc: String(data.imageSrc || ''),
            imageAlt: String(data.imageAlt || ''),
            fullBleedGraphic: Boolean(data.fullBleedGraphic),
            titleLine1: String(data.titleLine1 || ''),
            titleAccent: String(data.titleAccent || ''),
            subtitle: String(data.subtitle || ''),
            route: String(data.route || ''),
            fallbackGradient:
              String(data.fallbackGradient || '') || 'from-[#061332] via-[#0F2A66] to-[#1A64F0]',
            active: data.active !== false,
            order: typeof data.order === 'number' ? data.order : 10,
            updatedBy: data.updatedBy,
          } as CloudBannerDoc;
        });
        list.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
        setCloudBanners(list);
      },
      (err) => {
        console.warn('app_banners listener fallback:', err);
      }
    );

    return () => unsub();
  }, [user?.id]);

  const dashboardCloudDocs = useMemo(
    () => cloudBanners.filter((b) => b.placement === 'dashboard'),
    [cloudBanners]
  );

  // Permanent built-in Home carousel banners (cannot be overridden by stale cloud slides)
  const dashboardBanners = DASHBOARD_BANNERS;

  const pageOverrideMap = useMemo(() => {
    const map: Partial<Record<PageBannerKey, CloudBannerDoc>> = {};
    for (const b of cloudBanners) {
      if (b.placement === 'page' && b.slotKey && b.slotKey in PAGE_BANNERS) {
        map[b.slotKey as PageBannerKey] = b;
      }
    }
    return map;
  }, [cloudBanners]);

  const value = useMemo<BannerContextValue>(
    () => ({
      cloudBanners,
      dashboardBanners,
      hasCloudDashboardBanners: false,
      getCloudPageOverride: (slotKey: PageBannerKey) => pageOverrideMap[slotKey],
      getPageBanner: (fallbackBanner: FeatureBannerConfig) => {
        const slotKey = PAGE_BANNER_ID_TO_SLOT[fallbackBanner.id];
        if (!slotKey) return fallbackBanner;
        const override = pageOverrideMap[slotKey];
        if (!override || !override.active) return fallbackBanner;
        const resolved = toFeatureBanner(override, fallbackBanner.fallbackGradient);
        return {
          ...fallbackBanner,
          ...resolved,
          imageSrc: resolved.imageSrc || fallbackBanner.imageSrc,
        };
      },
    }),
    [cloudBanners, dashboardBanners, dashboardCloudDocs.length, pageOverrideMap]
  );

  return <BannerContext.Provider value={value}>{children}</BannerContext.Provider>;
}

export function useBanners() {
  return useContext(BannerContext);
}
