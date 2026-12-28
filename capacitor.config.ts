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
    webContentsDebuggingEnabled: process.env.CAP_DEBUG === 'true',
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#1854E8',
      overlaysWebView: false,
    },
    FirebaseAuthentication: {
      skipNativeAuth: true,
      providers: ['google.com'],
    },
    LocalNotifications: {
      smallIcon: 'ic_launcher',
      iconColor: '#1A64F0',
    },
  },
};

export default config;
