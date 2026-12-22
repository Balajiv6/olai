import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.bal.olie.app',
  appName: 'Olai',
  webDir: 'dist',
  // No server needed - fully offline app
  server: {
    androidScheme: 'https',
    // Disable external connections for offline mode
    cleartext: false,
    allowNavigation: [],
  },
  plugins: {
    CapacitorCookies: {
      enabled: true,
    },
    CapacitorHttp: {
      enabled: false, // Disabled for offline mode
    },
    CapacitorSQLite: {
      // iOS database location
      iosDatabaseLocation: 'Library/CapacitorDatabase',
      // Enable encryption for sensitive data
      iosIsEncryption: false,
      // Biometric authentication for database (optional)
      iosBiometric: {
        biometricAuth: false,
        biometricTitle: 'Biometric login for Olai',
      },
      // Android settings
      androidIsEncryption: false,
      androidBiometric: {
        biometricAuth: false,
        biometricTitle: 'Biometric login for Olai',
      },
    },
    // Filesystem plugin for document storage
    Filesystem: {
      // Default directory for file operations
      directory: 'DOCUMENTS',
    },
  },
  // Android specific configuration
  android: {
    backgroundColor: '#0b1220',
    allowMixedContent: false,
    // Offline mode
    webContentsDebuggingEnabled: false,
  },
  // iOS specific configuration
  ios: {
    // Dark brand background so no white bars show around the app, and the web layer draws edge to edge:
    // the page handles the notch and home indicator itself with env(safe-area-inset-*) (viewport-fit=cover).
    backgroundColor: '#0b1220',
    contentInset: 'never',
    // Enable Files app integration
    allowsLinkPreview: true,
    // Performance optimizations
    limitsNavigationsToAppBoundDomains: true,
    // Scroll settings for better performance
    scrollEnabled: true,
  },
};

export default config;
