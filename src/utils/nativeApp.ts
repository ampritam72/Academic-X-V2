/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';

/**
 * Synchronizes the native Android/iOS status bar with the Academic X header color.
 * No-op on standard web browsers.
 */
export async function syncNativeStatusBar(theme: 'light' | 'dark'): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({
      color: theme === 'dark' ? '#071033' : '#1854E8',
    });
  } catch {
    // Ignore status bar errors on unsupported WebView shells
  }
}

/**
 * Wires the Android hardware Back button to close modals/subpages cleanly
 * before exiting the app. Returns a cleanup function.
 */
export function setupNativeBackButton(onBackPress: () => boolean): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  let disposed = false;
  let handle: PluginListenerHandle | null = null;

  CapacitorApp.addListener('backButton', () => {
    const handled = onBackPress();
    if (!handled) {
      void CapacitorApp.exitApp();
    }
  })
    .then((listener) => {
      if (disposed) {
        void listener.remove();
      } else {
        handle = listener;
      }
    })
    .catch(() => {
      // Ignore listener registration errors outside native shell
    });

  return () => {
    disposed = true;
    if (handle) {
      void handle.remove();
      handle = null;
    }
  };
}
