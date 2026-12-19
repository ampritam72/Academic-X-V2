/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { 
  BookOpen, Code, PieChart, FileText, FileEdit, Bell, 
  Briefcase, CalendarCheck, Building2, Calendar 
} from 'lucide-react';

export const COLORS = {
  primary: '#1A64F0',
  secondary: '#2563EB',
  accent: '#60A5FA',
  background: '#F4F8FF',
  surface: '#FFFFFF',
  text: '#0F172A',
  muted: '#64748B',
};

export const DASHBOARD_CARDS = [
  {
    id: 'routine',
    title: 'Class Routine',
    description: 'Live Slot Schedule',
    icon: Calendar,
    color: 'bg-[#1A64F0]',
    glow: 'shadow-[#1A64F0]/25',
    badgeBg: 'bg-[#EBF3FF] text-[#1A64F0] dark:text-[#60A5FA]',
    path: '/routine',
  },
  {
    id: 'attendance',
    title: 'Attendance',
    description: '75% Guard & Stats',
    icon: CalendarCheck,
    color: 'bg-[#1A64F0]',
    glow: 'shadow-[#1A64F0]/25',
    badgeBg: 'bg-[#EBF3FF] text-[#1A64F0] dark:text-[#60A5FA]',
    path: '/attendance',
  },
  {
    id: 'notices',
    title: 'Notices & CT',
    description: 'Updates & Deadlines',
    icon: Bell,
    color: 'bg-[#1A64F0]',
    glow: 'shadow-[#1A64F0]/25',
    badgeBg: 'bg-[#EBF3FF] text-[#1A64F0] dark:text-[#60A5FA]',
    path: '/notices',
  },
  {
    id: 'all-slides',
    title: 'Resource Hub',
    description: 'Slides & Past Qs',
    icon: FileText,
    color: 'bg-[#1A64F0]',
    glow: 'shadow-[#1A64F0]/25',
    badgeBg: 'bg-[#EBF3FF] text-[#1A64F0] dark:text-[#60A5FA]',
    path: '/all-slides',
  },
  {
    id: 'slide-analyzer',
    title: 'Slide AI',
    description: 'Instant Slide Notes',
    icon: BookOpen,
    color: 'bg-[#1A64F0]',
    glow: 'shadow-[#1A64F0]/25',
    badgeBg: 'bg-[#EBF3FF] text-[#1A64F0] dark:text-[#60A5FA]',
    path: '/slide-analyzer',
  },
  {
    id: 'lr-cover',
    title: 'LR Cover PDF',
    description: 'Cover & Index Gen',
    icon: FileEdit,
    color: 'bg-[#1A64F0]',
    glow: 'shadow-[#1A64F0]/25',
    badgeBg: 'bg-[#EBF3FF] text-[#1A64F0] dark:text-[#60A5FA]',
    path: '/lr-cover',
  },
  {
    id: 'cgpa-calculator',
    title: 'CGPA Calc',
    description: 'Simulate & Export',
    icon: PieChart,
    color: 'bg-[#1A64F0]',
    glow: 'shadow-[#1A64F0]/25',
    badgeBg: 'bg-[#EBF3FF] text-[#1A64F0] dark:text-[#60A5FA]',
    path: '/cgpa-calculator',
  },
  {
    id: 'code-explainer',
    title: 'Code Lab',
    description: 'Debug & Explain',
    icon: Code,
    color: 'bg-[#1A64F0]',
    glow: 'shadow-[#1A64F0]/25',
    badgeBg: 'bg-[#EBF3FF] text-[#1A64F0] dark:text-[#60A5FA]',
    path: '/code-explainer',
  },
  {
    id: 'smart-navigation',
    title: 'Faculty & Labs',
    description: 'VU CSE Directory',
    icon: Building2,
    color: 'bg-[#1A64F0]',
    glow: 'shadow-[#1A64F0]/25',
    badgeBg: 'bg-[#EBF3FF] text-[#1A64F0] dark:text-[#60A5FA]',
    path: '/smart-navigation',
  },
  {
    id: 'resume-builder',
    title: 'CV Builder',
    description: 'ATS Resume PDF',
    icon: Briefcase,
    color: 'bg-[#1A64F0]',
    glow: 'shadow-[#1A64F0]/25',
    badgeBg: 'bg-[#EBF3FF] text-[#1A64F0] dark:text-[#60A5FA]',
    path: '/resume-builder',
  },
];
