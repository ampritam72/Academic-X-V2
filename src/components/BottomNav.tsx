/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Home, LayoutGrid, Users, MessageCircle, User } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

interface BottomNavProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  chatUnreadCount?: number;
}

export function BottomNav({ activeTab, onTabChange, chatUnreadCount = 0 }: BottomNavProps) {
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
          const showBadge = tab.id === 'chat' && chatUnreadCount > 0;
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
                      : { type: 'spring', stiffness: 460, damping: 34 }
                  }
                  className="absolute inset-x-1 inset-y-0.5 rounded-[14px] bg-[#1A64F0] shadow-[0_4px_12px_-3px_rgba(26,100,240,0.48)]"
                />
              )}
              <div className="relative z-10 flex items-center justify-center">
                <Icon
                  size={19}
                  strokeWidth={isActive ? 2.3 : 1.9}
                  className={`transition-colors duration-150 ${
                    isActive
                      ? 'text-white'
                      : 'text-[#64748B] dark:text-slate-400 group-hover:text-[#1A64F0] dark:group-hover:text-[#60A5FA]'
                  }`}
                />
                {showBadge && (
                  <span
                    aria-label={`${chatUnreadCount} unread chats`}
                    className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#EF4444] text-white text-[9.5px] font-extrabold flex items-center justify-center ring-2 ring-white dark:ring-[#0C142B] tabular-nums"
                  >
                    {chatUnreadCount > 9 ? '9+' : chatUnreadCount}
                  </span>
                )}
              </div>
              <span
                className={`relative z-10 text-[10.5px] leading-tight tracking-tight whitespace-nowrap transition-colors ${
                  isActive
                    ? 'font-bold text-white'
                    : 'font-semibold text-[#64748B] dark:text-slate-400 group-hover:text-[#1A64F0] dark:group-hover:text-[#60A5FA]'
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
