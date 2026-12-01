/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import AppContent from './AppContent';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <div className="min-h-[100dvh] w-full ax-outer-stage">
          <div className="max-w-[440px] mx-auto min-h-[100dvh] relative shadow-[0_24px_70px_rgba(15,23,42,0.14)] dark:shadow-[0_0_95px_rgba(26,100,240,0.16)] overflow-x-clip text-[#0F172A] dark:text-slate-100 border-x border-[#D4E3FA]/90 dark:border-[#18284B]/90">
            {/* Persistent Rich Ambient Canvas (Mesh + Cobalt Horizon + Subtle Dot Grid) */}
            <div className="vibrant-bg-wrapper" aria-hidden="true">
              <div className="ax-top-horizon" />
              <div className="glow-orb glow-orb-1" />
              <div className="glow-orb glow-orb-2" />
              <div className="glow-orb glow-orb-3" />
              <div className="wave-overlay" />
              <div className="ax-dot-grid" />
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
  );
}
