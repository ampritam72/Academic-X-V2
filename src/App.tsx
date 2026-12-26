/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AmbientBackground } from './components/AmbientBackground';
import { GlobalClickFeedback } from './components/GlobalClickFeedback';
import AppContent from './AppContent';

export default function App() {
  useEffect(() => {
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason as { name?: string; message?: string } | undefined;
      if (reason?.name === 'AbortError') {
        event.preventDefault();
        return;
      }
      const msg = String(reason?.message || reason || '');
      if (
        msg.includes('Failed to fetch dynamically imported module') ||
        msg.includes('Importing a module script failed') ||
        msg.includes('ChunkLoadError')
      ) {
        try {
          const lastReload = Number(sessionStorage.getItem('ax_chunk_reload_ts') || 0);
          if (!lastReload || Date.now() - lastReload > 30000) {
            sessionStorage.setItem('ax_chunk_reload_ts', String(Date.now()));
            window.location.reload();
          }
        } catch {
          // ignore storage errors
        }
        return;
      }
      console.error('Unhandled async error caught globally:', reason);
    };

    window.addEventListener('unhandledrejection', onUnhandledRejection);
    return () => {
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <AuthProvider>
          <GlobalClickFeedback />
          <div className="min-h-[100dvh] w-full ax-outer-stage">
            <div className="max-w-[440px] mx-auto min-h-[100dvh] relative shadow-[0_24px_70px_rgba(11,18,40,0.14)] dark:shadow-[0_0_95px_rgba(26,100,240,0.2)] overflow-x-clip text-[#0B1228] dark:text-slate-100 border-x border-[#D7E3FC]/90 dark:border-[#182958]/90">
              {/* Layered Academic X Canvas with Shapes, Shades & Icons */}
              <div className="vibrant-bg-wrapper" aria-hidden="true">
                <AmbientBackground />
              </div>

              <div className="relative z-10 w-full h-full min-h-[100dvh]">
                <ErrorBoundary>
                  <AppContent />
                </ErrorBoundary>
              </div>
            </div>
          </div>
        </AuthProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
