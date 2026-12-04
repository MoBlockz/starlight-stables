/**
 * Capacitor configuration for packaging Starlight Stables as a native iPadOS app.
 * See docs/IPAD_PACKAGING.md for step-by-step Xcode / TestFlight / iPad installation.
 */
const config = {
  appId: 'com.moblockz.starlightstables',
  appName: 'Starlight Stables',
  webDir: 'dist',
  backgroundColor: '#F4ECFF',
  ios: {
    contentInset: 'never',
    allowsLinkPreview: false,
    scrollEnabled: false,
    preferredContentMode: 'mobile',
  },
  server: {
    iosScheme: 'capacitor',
  },
};

export default config;
