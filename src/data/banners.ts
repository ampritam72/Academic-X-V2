/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import axBannerQbank from '../assets/images/ax_banner_qbank_1796082283952.jpg';
import axBannerClubs from '../assets/images/ax_banner_clubs_1796082286083.jpg';
import axBannerTools from '../assets/images/ax_banner_tools_1796082285832.jpg';
import axBannerNotices from '../assets/images/ax_banner_notices_1796082287480.jpg';
import axBannerStudySuite from '../assets/images/ax_banner_study_suite_1796082287947.jpg';
import axBannerCampusHub from '../assets/images/ax_banner_campus_hub_1796082289718.jpg';

const DEMO_WELCOME_BANNER =
  '/assets/aistudio/file_00000000f90c8211ab535beb594deffd_279b841d.png';
const DEMO_FUTURE_BANNER =
  '/assets/aistudio/file_00000000b09882119bf0017fe6b0f132_35b7c7a5.png';

export interface FeatureBannerConfig {
  id: string;
  imageSrc: string;
  imageAlt: string;
  /** Set true when the image itself already contains baked-in typography (zero HTML text overlay). */
  fullBleedGraphic?: boolean;
  titleLine1?: string;
  titleAccent?: string;
  subtitle?: string;
  route?: string;
  fallbackGradient: string;
}

/**
 * 4-Slide Home Dashboard Carousel Banners (2:1 aspect ratio).
 * Includes the user's 2 demo banners + 2 matched deep-blue Academic X feature banners.
 */
export const DASHBOARD_BANNERS: FeatureBannerConfig[] = [
  {
    id: 'welcome-academic-x',
    imageSrc: DEMO_WELCOME_BANNER,
    imageAlt: 'Welcome to Academic X — Plan smarter. Study better. Achieve more.',
    fullBleedGraphic: true,
    route: '/calendar-schedule',
    fallbackGradient: 'from-[#061539] via-[#0E2F76] to-[#1A64F0]',
  },
  {
    id: 'future-starts-today',
    imageSrc: DEMO_FUTURE_BANNER,
    imageAlt: 'Your Future Starts Today — Small steps. Consistent effort. Big results.',
    fullBleedGraphic: true,
    route: '/smart-study',
    fallbackGradient: 'from-[#071535] via-[#122D6E] to-[#3B82F6]',
  },
  {
    id: 'question-bank-slide',
    imageSrc: axBannerQbank,
    imageAlt: 'CSE Question Bank Archive',
    titleLine1: 'CSE Exam',
    titleAccent: 'Question Bank',
    subtitle: '1st–8th Sem · Spring & Summer · Mid & Final.',
    route: '/all-slides',
    fallbackGradient: 'from-[#061332] via-[#0F2A66] to-[#1A64F0]',
  },
  {
    id: 'campus-clubs-slide',
    imageSrc: axBannerClubs,
    imageAlt: 'CSE Clubs & Campus Tech Events',
    titleLine1: 'Campus Clubs',
    titleAccent: '& Tech Events',
    subtitle: 'Contests, workshops & student chapters.',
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
  | 'resume';

/**
 * Feature-specific 2:1 banners placed cleanly on key Academic X screens.
 * To replace any banner with a custom pre-designed graphic, swap imageSrc and set fullBleedGraphic: true.
 */
export const PAGE_BANNERS: Record<PageBannerKey, FeatureBannerConfig> = {
  tools: {
    id: 'page-tools',
    imageSrc: axBannerTools,
    imageAlt: 'Academic X Study Toolkit',
    titleLine1: 'Academic X',
    titleAccent: 'Study Toolkit',
    subtitle: 'Routine, CGPA, spending & smart utilities.',
    fallbackGradient: 'from-[#071330] via-[#0E2B6B] to-[#1A64F0]',
  },
  resources: {
    id: 'page-resources',
    imageSrc: axBannerQbank,
    imageAlt: 'Slides and Question Bank Archive',
    titleLine1: 'Slides & Past',
    titleAccent: 'Question Bank',
    subtitle: '1st–8th Sem · Spring & Summer archive.',
    fallbackGradient: 'from-[#061332] via-[#0F2A66] to-[#1A64F0]',
  },
  clubs: {
    id: 'page-clubs',
    imageSrc: axBannerClubs,
    imageAlt: 'Campus Clubs and Tech Events',
    titleLine1: 'CSE Clubs',
    titleAccent: '& Campus Life',
    subtitle: 'Join chapters, coding contests & seminars.',
    fallbackGradient: 'from-[#071430] via-[#162B66] to-[#2563EB]',
  },
  notices: {
    id: 'page-notices',
    imageSrc: axBannerNotices,
    imageAlt: 'Department Notices and Exam Alerts',
    titleLine1: 'Department',
    titleAccent: 'Notice Board',
    subtitle: 'Official alerts, CT schedules & deadlines.',
    fallbackGradient: 'from-[#061433] via-[#102E6E] to-[#1D4ED8]',
  },
  smartStudy: {
    id: 'page-smart-study',
    imageSrc: axBannerStudySuite,
    imageAlt: 'Smart Study Suite',
    titleLine1: 'Smart Study',
    titleAccent: 'Power Suite',
    subtitle: 'Turn slides into notes, quizzes & viva prep.',
    fallbackGradient: 'from-[#071535] via-[#13327A] to-[#2563EB]',
  },
  syllabus: {
    id: 'page-syllabus',
    imageSrc: axBannerCampusHub,
    imageAlt: '1st to 8th Semester CSE Syllabus',
    titleLine1: '1st–8th Sem',
    titleAccent: 'CSE Roadmap',
    subtitle: 'Complete credit distribution & course focus.',
    fallbackGradient: 'from-[#061332] via-[#0F2D6E] to-[#1A64F0]',
  },
  directory: {
    id: 'page-directory',
    imageSrc: axBannerCampusHub,
    imageAlt: 'Campus and Faculty Directory',
    titleLine1: 'Faculty &',
    titleAccent: 'Campus Directory',
    subtitle: 'Advisors, department offices & quick contacts.',
    fallbackGradient: 'from-[#061332] via-[#0F2D6E] to-[#1A64F0]',
  },
  coverMaker: {
    id: 'page-cover-maker',
    imageSrc: axBannerTools,
    imageAlt: 'Lab Report and Assignment Cover Maker',
    titleLine1: 'Instant Lab',
    titleAccent: 'Cover Maker',
    subtitle: 'Generate print-ready university covers fast.',
    fallbackGradient: 'from-[#071330] via-[#0E2B6B] to-[#1A64F0]',
  },
  resume: {
    id: 'page-resume',
    imageSrc: axBannerStudySuite,
    imageAlt: 'Tech Resume Builder',
    titleLine1: 'Build Your',
    titleAccent: 'Tech Resume',
    subtitle: 'Craft clean ATS-ready CVs for internships.',
    fallbackGradient: 'from-[#071535] via-[#13327A] to-[#2563EB]',
  },
};
