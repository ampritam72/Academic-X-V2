/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { flushSync } from 'react-dom';

export type Theme = 'light' | 'dark';

type ThemeClickOrigin =
  | React.MouseEvent<HTMLElement>
  | MouseEvent
  | { clientX: number; clientY: number };

interface ThemeContextType {
  theme: Theme;
  toggleTheme: (origin?: ThemeClickOrigin) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function applyThemeToDOM(t: Theme) {
  const root = window.document.documentElement;
  if (t === 'dark') {
    root.classList.add('dark');
    root.classList.remove('light');
  } else {
    root.classList.remove('dark');
    root.classList.add('light');
  }
  root.setAttribute('data-accent', 'cyan');

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', t === 'dark' ? '#071033' : '#1854E8');
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('theme');
    return (saved as Theme) || 'light';
  });

  useEffect(() => {
    localStorage.setItem('theme', theme);
    localStorage.removeItem('academicx_accent');
    applyThemeToDOM(theme);
  }, [theme]);

  const toggleTheme = (origin?: ThemeClickOrigin) => {
    const newTheme: Theme = theme === 'light' ? 'dark' : 'light';
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (!document.startViewTransition || prefersReduced) {
      applyThemeToDOM(newTheme);
      setTheme(newTheme);
      return;
    }

    const x =
      origin && typeof origin.clientX === 'number' && origin.clientX > 0
        ? origin.clientX
        : window.innerWidth - 48;
    const y =
      origin && typeof origin.clientY === 'number' && origin.clientY > 0
        ? origin.clientY
        : 48;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const transition = document.startViewTransition(() => {
      applyThemeToDOM(newTheme);
      flushSync(() => {
        setTheme(newTheme);
      });
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 460,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      })
      .catch(() => {
        // Fallback silently if transition is interrupted
      });
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
