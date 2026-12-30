import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.deskarcade.app',
  appName: 'Desk Arcade',
  webDir: 'dist',
  server: {
    androidScheme: 'http',
    cleartext: true,
    allowNavigation: ['127.0.0.1', 'localhost', '192.168.*', '10.*', '172.*'],
  },
  android: {
    backgroundColor: '#0B0E14',
    allowMixedContent: true,
  },
};

export default config;

