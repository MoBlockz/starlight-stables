# Starlight Stables 3D — Fairytale Horse Riding

A cozy, kid-friendly **3D WebGL** horse riding, oval racetrack, show-jumping arena, stable care, and dress-up game built with Three.js + React + TypeScript for **iPad** and desktop browsers — sharing the cheerful, failure-free storybook philosophy of **Unicorn Kingdom**.

## Features

- **Real 3D Free-Roaming Riding Park (5 Fairytale Biomes):**
  - Explore **Lavender Meadow**, **Sakura Blossom Trail**, **Crystal Snow Valley**, **Rose-Gold Dunes**, and **Rainbow Garden** in full 3D!
  - **Grand Oval Riding Track:** Steer freely around the rail-fenced oval racetrack through glowing golden rings, directional chevrons, and the twin-spire **Royal Start/Finish Arch** to complete laps and trigger celebratory fireworks!
  - **Center Show-Jumping Arena:** Ride right off the track through wide open gates into the center ring with striped show hurdles, rainbow jump hoops, flower walls, mossy logs, and a sparkling splash fountain pond!
  - **Interactive 3D Landmarks:** Ride up to the **Grand Fairytale Castle Fireworks Pad** to launch 3D fireworks anytime, trot to the **Royal Stable Barn** gate to groom & feed your horses, cross the **Arched Wooden Bridge** or splash through the shallow brook, gather respawning treats in the **Treat Orchard**, and press **Say Hi!** near hopping 3D bunnies, baby unicorn foals, and waving Princes & Princesses!
- **iPad-First 3D Controls (+ Desktop Keyboard):**
  - **iPad / Touch:** Smooth 360° virtual riding thumbstick on the left + giant **JUMP!** (tap twice for Starlight Flutter!), **Rainbow Gallop**, and **Say Hi!** buttons on the right, plus a circular **Valley Mini-Map** and camera angle toggle!
  - **Desktop Keyboard:** `WASD` or Arrow keys to steer & run, `Space` to jump, `E` / `Enter` for Rainbow Gallop, `H` to Say Hi!
- **3D Royal Stable & 360° Dress-Up Boutique:**
  - Switch between **6 adorable 3D horses** (*Starlight*, *Clover*, *Blossom*, *Buttercup*, *Moonbeam*, *Berry*) inside a 3D pastel barn with a peeking baby unicorn foal!
  - Rub directly on your 3D horse to brush away 3D dust puffs into glittering bubbles, pet for ear wiggles & hearts, turn your horse around, and toss 3D Sparkle Carrots, Honey Apples, Starlight Cookies, or Unicorn Cake!
  - Drag to spin your 3D horse & rider **360°** in the Boutique while styling coats, manes (including Rainbow Magic!), royal saddle blankets, 3D Unicorn Horns, Flower Crowns, Tiaras, flapping Fairy Butterfly Wings, Satin Bows, and Princess/Prince/Equestrian rider outfits!
- **Built for iPad Today & Native App Store Tomorrow:**
  - Fullscreen offline PWA (`manifest.webmanifest`, `sw.js`, Apple Touch Icon, safe-area insets, lazy Web Audio unlock).
  - Pre-wired `capacitor.config.ts` and native Haptics bridge (`src/platform/ipad.ts`) for packaging as a native iPadOS `.ipa` — see [docs/IPAD_PACKAGING.md](./docs/IPAD_PACKAGING.md).

## Quick Start

```sh
npm install
npm run dev -- --host --port 5173
```

## Verification & Build

```sh
npm run typecheck
npm test
npm run build
```
