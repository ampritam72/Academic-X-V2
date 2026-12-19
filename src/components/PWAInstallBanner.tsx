/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { Smartphone, X, Share } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { showToast } from './Toast';
import { TapRippleButton } from './InteractivePrimitives';
import { ModalPortal } from './ModalPortal';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

let deferredPromptGlobal: BeforeInstallPromptEvent | null = null;

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    deferredPromptGlobal
  );
  const [isInstallable, setIsInstallable] = useState(!!deferredPromptGlobal);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    if (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone
    ) {
      setIsInstalled(true);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      deferredPromptGlobal = e as BeforeInstallPromptEvent;
      setDeferredPrompt(deferredPromptGlobal);
      setIsInstallable(true);
    };

    const handleAppInstalled = () => {
      deferredPromptGlobal = null;
      setDeferredPrompt(null);
      setIsInstallable(false);
      setIsInstalled(true);
      showToast('Academic X installed successfully!', 'success');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const promptInstall = async () => {
    if (!deferredPrompt) {
      showToast('To install: tap browser menu (⋮ or Share) → "Add to Home Screen"', 'info');
      return;
    }
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      deferredPromptGlobal = null;
      setDeferredPrompt(null);
      setIsInstallable(false);
    }
  };

  return { isInstallable, isInstalled, promptInstall };
}

export function PWAInstallBanner({ className = 'mx-5 mb-4' }: { className?: string }) {
  const { isInstallable, isInstalled, promptInstall } = usePWAInstall();
  const prefersReduced = useReducedMotion();
  const [dismissed, setDismissed] = useState(
    () => sessionStorage.getItem('pwa_banner_dismissed') === '1'
  );
  const [showGuide, setShowGuide] = useState(false);
  const [logoErr, setLogoErr] = useState(false);

  if (isInstalled || dismissed) return null;

  const handleDismiss = () => {
    sessionStorage.setItem('pwa_banner_dismissed', '1');
    setDismissed(true);
  };

  return (
    <>
      <motion.div
        initial={prefersReduced ? false : { opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
        whileHover={prefersReduced ? undefined : { y: -1.5 }}
        className={`hybrid-card p-3 rounded-[20px] flex items-center justify-between gap-2.5 ${className}`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 overflow-hidden shadow-sm border border-[#D4E4FC] dark:border-[#1E2E52]">
            {!logoErr ? (
              <img
                src="/assets/images/logo.png"
                alt="Academic X"
                className="w-full h-full object-cover"
                onError={() => setLogoErr(true)}
              />
            ) : (
              <span className="text-xs font-extrabold text-[#1A64F0]">AX</span>
            )}
          </div>
          <div className="min-w-0">
            <h4 className="text-[13px] font-bold text-[#0F172A] dark:text-white tracking-tight truncate">
              Install Academic X
            </h4>
            <p className="text-[11px] text-[#475569] dark:text-slate-400 font-medium truncate">
              Get a faster, app-like experience on your device.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <TapRippleButton
            hoverY={-1}
            type="button"
            onClick={() => {
              if (isInstallable) {
                promptInstall();
              } else {
                setShowGuide(true);
              }
            }}
            className="gradient-btn clay-icon px-4 py-1.5 min-h-[34px] rounded-full text-white text-[12px] font-bold"
          >
            Install
          </TapRippleButton>
          <button
            type="button"
            onClick={handleDismiss}
            className="p-1.5 text-[#64748B] hover:text-[#0F172A] dark:hover:text-white rounded-lg transition-colors"
            aria-label="Dismiss install banner"
          >
            <X size={16} />
          </button>
        </div>
      </motion.div>

      <PWAInstallGuideModal isOpen={showGuide} onClose={() => setShowGuide(false)} />
    </>
  );
}

export function PWAInstallGuideModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const prefersReduced = useReducedMotion();
  return (
    <ModalPortal>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-md p-6 flex items-center justify-center"
            onClick={onClose}
          >
            <motion.div
              initial={prefersReduced ? false : { scale: 0.94, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={prefersReduced ? undefined : { scale: 0.94, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="hybrid-card w-full max-w-sm rounded-3xl p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#1A64F0] clay-icon-well text-white flex items-center justify-center">
                    <Smartphone size={18} />
                  </div>
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                    Install on Your Phone
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                  aria-label="Close install guide"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="space-y-3 text-xs text-[#475569] dark:text-slate-300 font-medium leading-relaxed">
                <div className="clay-well p-3.5 rounded-2xl">
                  <p className="font-bold text-[#0F172A] dark:text-white mb-1">
                    Android (Chrome / Edge):
                  </p>
                  <p>
                    Tap the top-right browser menu <strong>(⋮)</strong> and select{' '}
                    <strong>&quot;Install app&quot;</strong> or{' '}
                    <strong>&quot;Add to Home screen&quot;</strong>.
                  </p>
                </div>
                <div className="clay-well p-3.5 rounded-2xl">
                  <p className="font-bold text-[#0F172A] dark:text-white mb-1 flex items-center gap-1">
                    iOS (Safari): <Share size={13} className="text-[#1A64F0]" />
                  </p>
                  <p>
                    Tap the <strong>Share</strong> button at the bottom of Safari and choose{' '}
                    <strong>&quot;Add to Home Screen&quot;</strong>.
                  </p>
                </div>
              </div>
              <TapRippleButton
                hoverY={-1}
                type="button"
                onClick={onClose}
                className="gradient-btn clay-icon w-full py-3 rounded-xl text-white text-xs font-bold"
              >
                Got It
              </TapRippleButton>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
