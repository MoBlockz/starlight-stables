# Turning Starlight Stables Into a Native iPad App

Starlight Stables is already architected as a self-contained, zero-backend web app (`dist/`) with Retina Canvas scaling, iPad safe-area insets, touch-first controls, offline Service Worker caching, and a native Capacitor bridge (`src/platform/ipad.ts`).

You have **two easy ways** to put it on an iPad:

---

## Option 1: Instant Fullscreen iPad App (PWA — Zero Xcode Needed!)

1. Host the built `dist/` folder on any HTTPS URL (GitHub Pages, Cloudflare Pages, Netlify, or Vercel), or run `npm run preview -- --host` on your local network.
2. Open the URL in **Safari** on the iPad.
3. Tap the **Share** button (square with up arrow) → **Add to Home Screen** → **Add**.
4. Launch **Starlight Stables** from the iPad Home Screen:
   - Opens fullscreen with the custom purple horse icon (`apple-touch-icon-180.png`)
   - Locks nicely in landscape with safe-area padding
   - Saves all horse care, dress-up, and ribbons locally on the iPad
   - Plays offline after the first visit (via `public/sw.js`)

---

## Option 2: Native iPadOS App (Capacitor + Xcode / TestFlight / App Store)

`capacitor.config.ts` is already configured (`webDir: 'dist'`, `appId: 'com.moblockz.starlightstables'`, `allowsLinkPreview: false`, `scrollEnabled: false`).

### Prerequisites
- macOS with **Xcode** installed (from the Mac App Store)
- CocoaPods (`brew install cocoapods`) or Swift Package Manager (Capacitor 7+)
- An Apple ID (free Apple Developer account works for direct USB install to your own iPad; paid account for TestFlight / App Store)

### Steps

1. Install Capacitor packages in the project:
   ```sh
   npm install @capacitor/core @capacitor/ios @capacitor/haptics @capacitor/status-bar
   npm install -D @capacitor/cli
   ```

2. Build the production web bundle and create the native iOS/iPadOS project:
   ```sh
   npm run build
   npx cap add ios
   ```

3. Set iPad orientation & app icon in Xcode:
   ```sh
   npm run cap:open:ios
   ```
   - In Xcode → **Target `App` → General → Deployment Info**, ensure **iPad** is checked and select **Landscape Left** and **Landscape Right** (plus Portrait if desired).
   - Drop `public/icons/icon-512.png` (or a 1024×1024 upscaled version) into `AppIcon` inside `Assets.xcassets`.
   - Select your Apple Team under **Signing & Capabilities**.
   - Plug in your iPad (or choose an **iPad Simulator**), then click **Run (▶)**!

4. Whenever you update the web game later, sync your changes straight into the iPad app in one command:
   ```sh
   npm run cap:sync
   ```

> **Native Haptics automatically activate:** `src/platform/ipad.ts` already detects `window.Capacitor.Plugins.Haptics` and triggers gentle native tactile taps on jumps, Rainbow Gallop, brushing, petting, and royal finish celebrations!
