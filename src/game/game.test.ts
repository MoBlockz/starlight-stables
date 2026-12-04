import { describe, expect, it } from 'vitest';
import { BIOMES, HORSES, TREATS } from './catalog';
import { PALETTE } from './palette';
import {
  computeSingleJumpApex3D,
  generateWorldLayout3D,
  trackPointAt,
  WORLD_3D,
} from '../game3d/worldLayout';
import { WorldSim3D } from '../game3d/worldSim';
import {
  applyRideRewards,
  applyStableCare,
  createDefaultSaveState,
  loadSaveState,
  persistSaveState,
} from '../state/saveStore';

describe('Starlight Stables 3D — Visual & Storybook Philosophy Invariants', () => {
  it('never uses harsh pure black (#000000) in the palette or catalogs', () => {
    for (const hex of Object.values(PALETTE)) {
      expect(hex.toUpperCase()).not.toBe('#000000');
    }
    for (const horse of HORSES) {
      expect(horse.coat.toUpperCase()).not.toBe('#000000');
      expect(horse.hoof.toUpperCase()).not.toBe('#000000');
      expect(horse.eyeIris.toUpperCase()).not.toBe('#000000');
    }
  });

  it('includes all 5 fairytale 3D biomes and 6 distinct horses', () => {
    expect(BIOMES).toHaveLength(5);
    expect(HORSES).toHaveLength(6);
    expect(new Set(BIOMES.map((b) => b.id)).size).toBe(5);
    expect(new Set(HORSES.map((h) => h.id)).size).toBe(6);
  });
});

describe('Starlight Stables 3D — Valley Layout, Track & Jump Reachability', () => {
  it('generates deterministic 3D valley layouts with clearable hurdles across all 5 biomes', () => {
    const a = generateWorldLayout3D('sakura');
    const b = generateWorldLayout3D('sakura');
    expect(a.trees).toEqual(b.trees);
    expect(a.checkpoints).toEqual(b.checkpoints);

    const apex = computeSingleJumpApex3D();
    expect(apex).toBeGreaterThan(2.2);

    for (const biome of BIOMES) {
      const layout = generateWorldLayout3D(biome.id);
      expect(layout.checkpoints).toHaveLength(WORLD_3D.checkpointCount);
      expect(layout.hurdles.length).toBeGreaterThanOrEqual(WORLD_3D.jumpShowTarget);
      expect(layout.critters.length).toBeGreaterThanOrEqual(6);

      for (const h of layout.hurdles) {
        // Every 3D hurdle is comfortably below single-jump apex height
        expect(h.height).toBeLessThan(apex * 0.72);
      }

      // Every track checkpoint lies strictly inside the safe valley perimeter
      for (const cp of layout.checkpoints) {
        expect(Math.hypot(cp.x, cp.z)).toBeLessThan(WORLD_3D.valleyRadius);
      }
    }
  });
});

describe('Starlight Stables 3D — Steering, Laps, Landmarks & Kid-Friendly Physics', () => {
  it('steers smoothly with keyboard or 360 joystick and never leaves the valley fence', () => {
    const sim = new WorldSim3D('meadow', 'explore', 'canter');
    const startX = sim.x;

    // Drive straight forward for 12 seconds (well past valley radius)
    for (let i = 0; i < 600; i++) {
      sim.step(0.02, { throttle: 1, steer: 0 });
    }

    expect(sim.x).not.toBe(startX);
    expect(Math.hypot(sim.x, sim.z)).toBeLessThanOrEqual(WORLD_3D.valleyRadius + 0.01);

    // 360-degree thumbstick steering turns smoothly
    const headingBefore = sim.heading;
    for (let i = 0; i < 30; i++) {
      sim.step(0.02, { throttle: 0, steer: 0, stickX: 1, stickY: 0 }, headingBefore);
    }
    expect(sim.heading).not.toBeCloseTo(headingBefore, 1);
  });

  it('supports single jump, Starlight Flutter double-jump, and Rainbow Gallop boost', () => {
    const sim = new WorldSim3D('rainbow', 'explore', 'trot');
    sim.requestJump();
    expect(sim.jumpsUsed).toBe(1);

    for (let i = 0; i < 8; i++) sim.step(0.02, { throttle: 1, steer: 0 });
    expect(sim.y).toBeGreaterThan(0.8);

    sim.requestJump();
    expect(sim.jumpsUsed).toBe(2);

    for (let i = 0; i < 120; i++) sim.step(0.02, { throttle: 1, steer: 0 });
    expect(sim.y).toBe(0);
    expect(sim.jumpsUsed).toBe(0);

    sim.boostCharge = WORLD_3D.boostChargeRequired;
    expect(sim.activateRainbowGallop()).toBe(true);
    expect(sim.isBoosted).toBe(true);
  });

  it('completes a full oval track lap when following the checkpoints and triggers fireworks pad', () => {
    let lapsSeen = 0;
    let fireworksFired = 0;
    const sim = new WorldSim3D('meadow', 'race', 'canter', {
      onLapComplete: (lap) => {
        lapsSeen = lap;
      },
      onFirework: () => {
        fireworksFired++;
      },
    });

    // Ride smoothly through every checkpoint around the oval track
    for (let step = 1; step <= WORLD_3D.checkpointCount; step++) {
      const angle = ((step % WORLD_3D.checkpointCount) / WORLD_3D.checkpointCount) * Math.PI * 2;
      const pt = trackPointAt(angle);
      sim.x = pt.x;
      sim.z = pt.z;
      sim.step(0.02, { throttle: 1, steer: 0 });
    }

    expect(lapsSeen).toBe(1);
    expect(sim.lapsCompleted).toBe(1);

    // Trot onto the Castle Fireworks Pad
    const fwPad = sim.layout.pads.find((p) => p.id === 'fireworks')!;
    sim.x = fwPad.x;
    sim.z = fwPad.z;
    sim.step(0.02, { throttle: 0, steer: 0 });
    expect(sim.nearFireworksPad).toBe(true);
    expect(fireworksFired).toBeGreaterThanOrEqual(1);
  });

  it('lets the horse Say Hi to bunnies & foals and triggers cheering hearts', () => {
    let neighCount = 0;
    const sim = new WorldSim3D('meadow', 'explore', 'trot', {
      onSayHi: () => {
        neighCount++;
      },
    });
    const bunny = sim.layout.critters.find((c) => c.kind === 'bunny')!;
    sim.x = bunny.x + 2;
    sim.z = bunny.z;
    sim.triggerSayHi();

    expect(neighCount).toBe(1);
    expect(bunny.cheerTimer).toBeGreaterThan(0);
    expect(sim.particles.length).toBeGreaterThan(0);
  });
});

describe('Starlight Stables 3D — Save Persistence & Stable Care', () => {
  it('recovers gracefully from corrupted storage and upgrades legacy mode values', () => {
    const brokenStorage = { getItem: () => '{not valid json' };
    const recovered = loadSaveState(brokenStorage);
    expect(recovered.horseStyle.horseId).toBe('starlight');
    expect(recovered.mode).toBe('race');

    const memory = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => memory.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memory.set(k, v);
      },
    };

    const rewarded = applyRideRewards(createDefaultSaveState(), {
      biomeId: 'sakura',
      mode: 'race',
      starsAwarded: 3,
      score: 850,
      jumpsCleared: 8,
      starsCollected: 24,
      carrotsCollected: 5,
      applesCollected: 4,
    });
    persistSaveState(rewarded, fakeStorage);

    const loaded = loadSaveState(fakeStorage);
    expect(loaded.biomeProgress.sakura.bestStars).toBe(3);
    expect(loaded.rosettesEarned).toBe(1);
    expect(loaded.treats.carrot).toBe(15);
  });

  it('increases bond & shine in Stable and never lets kids run out of carrots or apples', () => {
    let state = createDefaultSaveState();
    state = { ...state, treats: { ...state.treats, carrot: 1, apple: 1 } };

    const carrot = TREATS.find((t) => t.id === 'carrot')!;
    const afterFeed = applyStableCare(state, {
      type: 'feed',
      treatId: carrot.id,
      bondGain: carrot.bondGain,
    });
    expect(afterFeed.treats.carrot).toBe(1);
    expect(afterFeed.horseCare.starlight.bond).toBeGreaterThan(state.horseCare.starlight.bond);

    const afterBrush = applyStableCare(afterFeed, { type: 'brush', amount: 15 });
    expect(afterBrush.horseCare.starlight.shine).toBeGreaterThan(
      afterFeed.horseCare.starlight.shine,
    );
  });
});
