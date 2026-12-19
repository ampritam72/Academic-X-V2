import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.academicx.vucse',
  appName: 'Academic X',
  webDir: 'dist',
  backgroundColor: '#05091B',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#1854E8',
      overlaysWebView: false,
    },
  },
};

export default config;
