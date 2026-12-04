# Starlight Stables — Fairytale Horse Riding

A cozy, kid-friendly pastel horse riding, stable care, and dress-up web game built for **iPad** and desktop browsers — designed with the same joyful, failure-free storybook philosophy as **Unicorn Kingdom**.

## Features

- **5 Storybook Riding Trails:**
  - **Lavender Meadow** — Purple wildflowers, hopping bunnies, picket fences & castle spires
  - **Sakura Blossom Trail** — Drifting cherry petals & cozy blossom pagodas
  - **Crystal Snow Valley** — Lavender aurora sky, sparkle snowflakes & ice palace
  - **Rose-Gold Dunes** — Peach sunset skies, palm oases & glowing sunset domes
  - **Rainbow Garden** — Pastel rainbow arc, floating bubbles & crystal blooms
- **Effortless, Failure-Free Riding Controls:**
  - Tap anywhere on the screen (or the big **JUMP!** thumb button / `Space` / `↑`) to leap cleanly over flower hurdles, mossy logs, hedges, and splashy brooks — tap again mid-air for a sparkly **Starlight Flutter** double-jump!
  - Collect Sparkle Carrots, Honey Apples, Stars & Hearts to charge **Rainbow Gallop** (trailing pastel rainbows + sparkle magnet!).
  - Switch anytime between **Trail Ride** (short joyful course ending in Castle Fireworks & a Rosette Ribbon!) and **Free Ride** (endless scenic riding), and between **Gentle Trot** and **Happy Canter**.
  - Clipping a jump pops cheerful flower petals and gives a playful hop — zero game-overs, zero harsh buzzers.
- **Royal Stable & Care:**
  - Switch between **6 adorable horses** (*Starlight*, *Clover*, *Blossom*, *Buttercup*, *Moonbeam*, *Berry*) with a baby unicorn foal peeking from the next stall!
  - Rub with the **Sparkle Brush** to shine their coat, **Pet** for ear wiggles & floating hearts, and **Feed** Sparkle Carrots, Honey Apples, Starlight Cookies, or Unicorn Cake.
- **Royal Dress-Up Boutique:**
  - Customize horse coats, 6 mane styles (including Rainbow Magic!), 6 royal saddle & blanket sets, 6 horse accessories (Magic Unicorn Horn, Flower Crown, Royal Tiara, Fairy Butterfly Wings, Satin Bows, or Classic Horse), plus Princess, Prince, Equestrian, Fairy & Sunset rider outfits with inclusive skin tones & hair colors.
- **Built for iPad Today & Native App Store Tomorrow:**
  - Works offline on iPad Home Screen as a fullscreen landscape PWA (`manifest.webmanifest` + Service Worker + Retina Canvas + lazy Web Audio unlock + safe-area insets).
  - Pre-configured with `capacitor.config.ts` and a native Haptics bridge (`src/platform/ipad.ts`) to wrap into a native iPadOS `.ipa` via Capacitor & Xcode with zero rewrites.

## Quick Start

```sh
npm install
npm run dev
```

To test directly on an iPad on the same Wi-Fi network:

```sh
npm run dev -- --host
```

Open the printed local `http://<your-mac-ip>:5173` URL in iPad Safari, then tap **Share → Add to Home Screen** for fullscreen offline play!

## Verification & Build

```sh
npm run typecheck
npm test
npm run build
```

## Turning This Into a Native iPad App

See [docs/IPAD_PACKAGING.md](./docs/IPAD_PACKAGING.md) for the complete Capacitor + Xcode step-by-step guide.
