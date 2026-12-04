# Starlight Stables

A cheerful, pastel fairytale horse riding, stable care, and dress-up web game designed for a 5-year-old playing on iPad (Safari PWA / Capacitor native app) and desktop browser — sharing the warm storybook philosophy of **Unicorn Kingdom**.

## Commands

```sh
npm run dev       # Start local dev server (accessible on LAN for iPad testing)
npm run typecheck # TypeScript strict check
npm test          # Run Vitest game physics, palette & persistence tests
npm run build     # Generate icons, typecheck, and build production bundle to dist/
```

## Design Philosophy

- **Kid-friendly & failure-free:** No harsh game-overs, no scary sounds, no timers that punish. Clipping a jump pops flower petals and gives a joyful hop; finishing always earns celebratory fireworks and a ribbon.
- **No harsh black (`#000000`):** Outlines and text use soft plum ink (`#3B264F`) and dark berry (`#2D1B40`) over lavender, rose-pink, pearl, buttercream, and gold pastels.
- **iPad-first touch ergonomics:** Large touch targets (>= 64px), safe-area padding (`env(safe-area-inset-*)`), `touch-action: none` on game surfaces, lazy Web Audio unlock on first gesture, offline-first PWA service worker, and Capacitor-ready static `dist/` output.
- **Pure client-side, zero external runtime asset failures:** All horse/world art renders crisply on HTML5 Canvas at Retina DPI and all sound effects synthesize gently via Web Audio API.
