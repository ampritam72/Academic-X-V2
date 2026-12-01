/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { 
  BookOpen, Code, PieChart, FileText, FileEdit, Bell, 
  Briefcase, CalendarCheck, Building2, Calendar 
} from 'lucide-react';

export const COLORS = {
  primary: '#0866F5',
  secondary: '#1683FF',
  accent: '#60B8FF',
  background: '#F4F8FF',
  surface: '#FFFFFF',
  text: '#0F172A',
  muted: '#64748B',
};

export const DASHBOARD_CARDS = [
  {
    id: 'notices',
    title: 'Notices & CT',
    description: 'Updates & Deadlines',
    icon: Bell,
    color: 'bg-gradient-to-br from-[#1683FF] via-[#0866F5] to-[#0755D4]',
    glow: 'shadow-[#0866F5]/25',
    badgeBg: 'bg-[#EFF6FF] text-[#0866F5] dark:text-[#60B8FF]',
    path: '/notices',
  },
  {
    id: 'attendance',
    title: 'Attendance',
    description: '75% Guard & Stats',
    icon: CalendarCheck,
    color: 'bg-gradient-to-br from-[#0EA5E9] via-[#0866F5] to-[#1D4ED8]',
    glow: 'shadow-[#0866F5]/25',
    badgeBg: 'bg-[#EFF6FF] text-[#0866F5] dark:text-[#60B8FF]',
    path: '/attendance',
  },
  {
    id: 'lr-cover',
    title: 'LR Cover PDF',
    description: 'Cover & Index Gen',
    icon: FileEdit,
    color: 'bg-gradient-to-br from-[#2563EB] via-[#0866F5] to-[#1683FF]',
    glow: 'shadow-[#0866F5]/25',
    badgeBg: 'bg-[#EFF6FF] text-[#0866F5] dark:text-[#60B8FF]',
    path: '/lr-cover',
  },
  {
    id: 'all-slides',
    title: 'Resource Hub',
    description: 'Slides & Past Qs',
    icon: FileText,
    color: 'bg-gradient-to-br from-[#38BDF8] via-[#1683FF] to-[#0866F5]',
    glow: 'shadow-[#1683FF]/25',
    badgeBg: 'bg-[#EFF6FF] text-[#0866F5] dark:text-[#60B8FF]',
    path: '/all-slides',
  },
  {
    id: 'slide-analyzer',
    title: 'Slide AI',
    description: 'Instant Slide Notes',
    icon: BookOpen,
    color: 'bg-gradient-to-br from-[#0866F5] via-[#2563EB] to-[#1E40AF]',
    glow: 'shadow-[#0866F5]/25',
    badgeBg: 'bg-[#EFF6FF] text-[#0866F5] dark:text-[#60B8FF]',
    path: '/slide-analyzer',
  },
  {
    id: 'cgpa-calculator',
    title: 'CGPA Calc',
    description: 'Simulate & Export',
    icon: PieChart,
    color: 'bg-gradient-to-br from-[#1683FF] via-[#0866F5] to-[#0B57D0]',
    glow: 'shadow-[#0866F5]/25',
    badgeBg: 'bg-[#EFF6FF] text-[#0866F5] dark:text-[#60B8FF]',
    path: '/cgpa-calculator',
  },
  {
    id: 'code-explainer',
    title: 'Code Lab',
    description: 'Debug & Explain',
    icon: Code,
    color: 'bg-gradient-to-br from-[#1D4ED8] via-[#0866F5] to-[#0284C7]',
    glow: 'shadow-[#0866F5]/25',
    badgeBg: 'bg-[#EFF6FF] text-[#0866F5] dark:text-[#60B8FF]',
    path: '/code-explainer',
  },
  {
    id: 'resume-builder',
    title: 'CV Builder',
    description: 'ATS Resume PDF',
    icon: Briefcase,
    color: 'bg-gradient-to-br from-[#0284C7] via-[#0866F5] to-[#1D4ED8]',
    glow: 'shadow-[#0866F5]/25',
    badgeBg: 'bg-[#EFF6FF] text-[#0866F5] dark:text-[#60B8FF]',
    path: '/resume-builder',
  },
  {
    id: 'smart-navigation',
    title: 'Faculty & Labs',
    description: 'VU CSE Directory',
    icon: Building2,
    color: 'bg-gradient-to-br from-[#0866F5] via-[#1D4ED8] to-[#1E3A8A]',
    glow: 'shadow-[#0866F5]/25',
    badgeBg: 'bg-[#EFF6FF] text-[#0866F5] dark:text-[#60B8FF]',
    path: '/smart-navigation',
  },
  {
    id: 'routine',
    title: 'Class Routine',
    description: 'Live Slot Schedule',
    icon: Calendar,
    color: 'bg-gradient-to-br from-[#1E40AF] via-[#0866F5] to-[#1683FF]',
    glow: 'shadow-[#0866F5]/25',
    badgeBg: 'bg-[#EFF6FF] text-[#0866F5] dark:text-[#60B8FF]',
    path: '/routine',
  },
];
