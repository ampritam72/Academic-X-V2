/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Home, LayoutGrid, Users, MessageCircle, User } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

interface BottomNavProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

export function BottomNav({ activeTab, onTabChange }: BottomNavProps) {
  const prefersReduced = useReducedMotion();
  const tabs = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'tools', label: 'Tools', icon: LayoutGrid },
    { id: 'clubs', label: 'Clubs', icon: Users },
    { id: 'chat', label: 'Chat', icon: MessageCircle },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <div className="fixed bottom-0 inset-x-0 z-[45] max-w-[440px] mx-auto px-3.5 pb-[calc(0.65rem+env(safe-area-inset-bottom,0px))] pointer-events-none">
      <nav
        aria-label="Main navigation"
        className="clay-nav-dock rounded-[24px] px-1.5 py-1.5 grid grid-cols-5 items-center pointer-events-auto"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <motion.button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              whileTap={prefersReduced ? undefined : { scale: 0.93 }}
              transition={{ type: 'spring', stiffness: 460, damping: 28 }}
              className="relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-[18px] select-none group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A64F0]/50"
            >
              {isActive && (
                <motion.div
                  layoutId="bottomNavActivePill"
                  transition={
                    prefersReduced
                      ? { duration: 0.08 }
                      : { type: 'spring', stiffness: 440, damping: 32 }
                  }
                  className="absolute inset-x-1 inset-y-0.5 rounded-[16px] bg-gradient-to-b from-[#EBF3FF] to-[#DCEBFF] dark:from-[#1A64F0]/32 dark:to-[#1A64F0]/18 border border-[#C6DDFC] dark:border-[#60A5FA]/35 shadow-[0_4px_12px_-4px_rgba(26,100,240,0.32)]"
                />
              )}
              <Icon
                size={19}
                strokeWidth={isActive ? 2.35 : 1.9}
                className={`relative z-10 transition-colors duration-150 ${
                  isActive
                    ? 'text-[#1A64F0] dark:text-[#7BB4FF]'
                    : 'text-[#64748B] dark:text-slate-400 group-hover:text-[#0F172A] dark:group-hover:text-slate-200'
                }`}
              />
              <span
                className={`relative z-10 text-[10.5px] leading-tight tracking-tight whitespace-nowrap transition-colors ${
                  isActive
                    ? 'font-bold text-[#1A64F0] dark:text-[#93C5FD]'
                    : 'font-semibold text-[#64748B] dark:text-slate-400 group-hover:text-[#0F172A] dark:group-hover:text-slate-200'
                }`}
              >
                {tab.label}
              </span>
            </motion.button>
          );
        })}
      </nav>
    </div>
  );
}
