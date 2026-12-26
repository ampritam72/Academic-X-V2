/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface FeatureBannerConfig {
  id: string;
  imageSrc: string;
  imageAlt: string;
  /** Set true when the image itself already contains baked-in typography (zero HTML text overlay). */
  fullBleedGraphic?: boolean;
  /** Native aspect ratio of the artwork ('16/9' or '2/1'). Defaults to '2/1'. */
  aspectRatio?: '16/9' | '2/1';
  titleLine1?: string;
  titleAccent?: string;
  subtitle?: string;
  route?: string;
  fallbackGradient: string;
}

/**
 * 4-Slide Home Dashboard Carousel Banners (16:9 full-bleed graphics).
 */
export const DASHBOARD_BANNERS: FeatureBannerConfig[] = [
  {
    id: 'welcome-academic-x',
    imageSrc: '/assets/aistudio/Gemini_Generated_Image_8e99b02bbf74cf98_43ec909d.jpeg',
    imageAlt: 'Welcome to Academic X — Plan smarter. Study better. Achieve more.',
    fullBleedGraphic: true,
    aspectRatio: '16/9',
    route: '/calendar-schedule',
    fallbackGradient: 'from-[#061539] via-[#0E2F76] to-[#1A64F0]',
  },
  {
    id: 'future-starts-today',
    imageSrc: '/assets/aistudio/Gemini_Generated_Image_9831737fbc6b430f_a8fc5d42.jpeg',
    imageAlt: 'Your Future Starts Today — Small steps. Consistent effort. Big results.',
    fullBleedGraphic: true,
    aspectRatio: '16/9',
    route: '/smart-study',
    fallbackGradient: 'from-[#071535] via-[#122D6E] to-[#3B82F6]',
  },
  {
    id: 'question-bank-slide',
    imageSrc: '/assets/aistudio/Gemini_Generated_Image_9831737fbc6b430f__2__e68cf182.jpeg',
    imageAlt: 'CSE Exam Question Bank — 1st–8th Sem · Spring & Summer · Mid & Final.',
    fullBleedGraphic: true,
    aspectRatio: '16/9',
    route: '/all-slides',
    fallbackGradient: 'from-[#061332] via-[#0F2A66] to-[#1A64F0]',
  },
  {
    id: 'campus-clubs-slide',
    imageSrc: '/assets/aistudio/Gemini_Generated_Image_9831737fbc6b430f__1__77c3f024.jpeg',
    imageAlt: 'Campus Clubs & Tech Events — Contests, workshops & student chapters.',
    fullBleedGraphic: true,
    aspectRatio: '16/9',
    route: '/clubs',
    fallbackGradient: 'from-[#071430] via-[#162B66] to-[#2563EB]',
  },
];

export type PageBannerKey =
  | 'tools'
  | 'resources'
  | 'clubs'
  | 'notices'
  | 'smartStudy'
  | 'syllabus'
  | 'directory'
  | 'coverMaker'
  | 'resume'
  | 'studentsCorner'
  | 'jobCorner';

/**
 * Feature-specific banners placed cleanly on key Academic X screens.
 * Pre-designed custom banners use fullBleedGraphic: true with their native 16:9 aspect ratio.
 */
export const PAGE_BANNERS: Record<PageBannerKey, FeatureBannerConfig> = {
  tools: {
    id: 'page-tools',
    imageSrc: '/assets/images/banner_tools.webp',
    imageAlt: 'Academic X Study Toolkit — Routine, CGPA, spending & smart utilities.',
    fullBleedGraphic: true,
    aspectRatio: '16/9',
    fallbackGradient: 'from-[#071330] via-[#0E2B6B] to-[#1A64F0]',
  },
  resources: {
    id: 'page-resources',
    imageSrc: '/assets/images/banner_resources.webp',
    imageAlt: 'Slides & Past Question Bank — 1st–8th Sem · Spring & Summer archive.',
    fullBleedGraphic: true,
    aspectRatio: '16/9',
    fallbackGradient: 'from-[#061332] via-[#0F2A66] to-[#1A64F0]',
  },
  clubs: {
    id: 'page-clubs',
    imageSrc: '/assets/images/banner_clubs.webp',
    imageAlt: 'CSE Clubs & Campus Life — Join chapters, coding contests & seminars.',
    fullBleedGraphic: true,
    aspectRatio: '16/9',
    fallbackGradient: 'from-[#071430] via-[#162B66] to-[#2563EB]',
  },
  notices: {
    id: 'page-notices',
    imageSrc: '/assets/images/banner_notices.webp',
    imageAlt: 'Department Notice Board — Official alerts, CT schedules & deadlines.',
    fullBleedGraphic: true,
    aspectRatio: '16/9',
    fallbackGradient: 'from-[#061433] via-[#102E6E] to-[#1D4ED8]',
  },
  smartStudy: {
    id: 'page-smart-study',
    imageSrc: '/assets/images/banner_smart_study.webp',
    imageAlt: 'Smart Study Power Suite — Turn slides into notes, quizzes & viva prep.',
    fullBleedGraphic: true,
    aspectRatio: '16/9',
    fallbackGradient: 'from-[#071535] via-[#13327A] to-[#2563EB]',
  },
  syllabus: {
    id: 'page-syllabus',
    imageSrc: '/assets/images/banner_syllabus.webp',
    imageAlt: '1st–8th Sem CSE Roadmap — Complete credit distribution & course focus.',
    fullBleedGraphic: true,
    aspectRatio: '16/9',
    fallbackGradient: 'from-[#061332] via-[#0F2D6E] to-[#1A64F0]',
  },
  directory: {
    id: 'page-directory',
    imageSrc: '/assets/images/banner_directory.webp',
    imageAlt: 'Faculty & Campus Directory — Advisors, department offices & quick contacts.',
    fullBleedGraphic: true,
    aspectRatio: '16/9',
    fallbackGradient: 'from-[#061332] via-[#0F2D6E] to-[#1A64F0]',
  },
  coverMaker: {
    id: 'page-cover-maker',
    imageSrc: '/assets/images/banner_cover_maker.webp',
    imageAlt: 'Instant Lab Cover Maker — Generate print-ready university covers fast.',
    fullBleedGraphic: true,
    aspectRatio: '16/9',
    fallbackGradient: 'from-[#071330] via-[#0E2B6B] to-[#1A64F0]',
  },
  resume: {
    id: 'page-resume',
    imageSrc: '/assets/images/banner_resume.webp',
    imageAlt: 'Build Your Tech Resume — Craft clean ATS-ready CVs for internships.',
    fullBleedGraphic: true,
    aspectRatio: '16/9',
    fallbackGradient: 'from-[#071535] via-[#13327A] to-[#2563EB]',
  },
  studentsCorner: {
    id: 'page-students-corner',
    imageSrc: '/assets/images/banner_students_corner.webp',
    imageAlt: 'Students Corner Feed — Help, lost & found, inquiries & campus tips.',
    fullBleedGraphic: true,
    aspectRatio: '16/9',
    fallbackGradient: 'from-[#061332] via-[#0F2A66] to-[#1A64F0]',
  },
  jobCorner: {
    id: 'page-job-corner',
    imageSrc: '/assets/images/banner_job_corner.webp',
    imageAlt: 'Job & Hiring Career Corner — Verified internships, tech roles & direct apply.',
    fullBleedGraphic: true,
    aspectRatio: '16/9',
    fallbackGradient: 'from-[#061539] via-[#0E2F76] to-[#2563EB]',
  },
};
