/**
 * iPad & Native Capacitor Platform Bridge.
 * Keeps browser PWA play smooth today and makes native Capacitor iPadOS plugins
 * (Haptics, StatusBar, SplashScreen) drop in cleanly with zero game-code rewrites.
 */

export type HapticKind = 'light' | 'medium' | 'celebrate';

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      Haptics?: {
        impact?: (opts: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
        notification?: (opts: { type: 'SUCCESS' | 'WARNING' }) => Promise<void>;
      };
    };
  };
}

export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as CapacitorWindow).Capacitor?.isNativePlatform?.());
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(nav.standalone) ||
    window.matchMedia?.('(display-mode: standalone)').matches === true
  );
}

export function triggerHaptic(kind: HapticKind = 'light') {
  if (typeof window === 'undefined') return;
  const capHaptics = (window as CapacitorWindow).Capacitor?.Plugins?.Haptics;
  if (capHaptics) {
    if (kind === 'celebrate' && capHaptics.notification) {
      void capHaptics.notification({ type: 'SUCCESS' }).catch(() => {});
      return;
    }
    if (capHaptics.impact) {
      void capHaptics
        .impact({ style: kind === 'medium' ? 'MEDIUM' : 'LIGHT' })
        .catch(() => {});
      return;
    }
  }
  // Gentle fallback for devices supporting Web Vibration API (no-op on Safari)
  if ('vibrate' in navigator && typeof navigator.vibrate === 'function') {
    navigator.vibrate(kind === 'celebrate' ? [15, 30, 20] : kind === 'medium' ? 14 : 8);
  }
}

export function registerOfflineServiceWorker() {
  if (typeof window === 'undefined') return;
  if (!('serviceWorker' in navigator)) return;
  // Only register in production builds (never fight Vite dev HMR)
  if (!import.meta.env.PROD) return;
  if (isNativeApp()) return;

  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

export function installIpadGestureGuards() {
  if (typeof document === 'undefined') return;
  // Prevent accidental Safari pinch-zoom gesture while little hands tap jump & gallop
  const preventGesture = (e: Event) => e.preventDefault();
  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });
}
