import { describe, expect, it } from 'vitest';
import { BIOMES, HORSES, TREATS } from './catalog';
import { PALETTE } from './palette';
import { projectOntoTrack } from '../game3d/tracks';
import {
  computeSingleJumpApex3D,
  generateWorldLayout3D,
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

  it('gives all 5 biomes distinct non-circular spline racetracks with clearable hurdles', () => {
    const apex = computeSingleJumpApex3D();
    expect(apex).toBeGreaterThan(2.2);

    const trackNames = new Set<string>();
    for (const biome of BIOMES) {
      const layout = generateWorldLayout3D(biome.id);
      trackNames.add(layout.track.name);
      expect(layout.checkpoints).toHaveLength(WORLD_3D.checkpointCount);
      expect(layout.barrels).toHaveLength(WORLD_3D.barrelCount);
      expect(layout.track.boostPadIndices.length).toBeGreaterThanOrEqual(4);

      for (const h of layout.hurdles) {
        expect(h.height).toBeLessThan(apex * 0.72);
      }

      // Non-circular check: radial distance from origin varies significantly around every track,
      // AND every single track sample stays strictly inside valleyRadius (with generous clearance from mountains)!
      const radii = layout.track.samples.map((s) => Math.hypot(s.x, s.z));
      const minR = Math.min(...radii);
      const maxR = Math.max(...radii);
      expect(maxR - minR).toBeGreaterThan(18);
      expect(maxR).toBeLessThan(86);

      // Every single scenery tree stays cleanly off the racetrack!
      for (const t of layout.trees) {
        const minD = Math.min(
          ...layout.track.samples.map((s) => Math.hypot(t.x - s.x, t.z - s.z)),
        );
        expect(minD).toBeGreaterThanOrEqual(layout.track.halfWidth + 5.0);
      }
    }

    expect(trackNames.size).toBe(5);
    // Sakura track features a real elevated overpass bridge!
    const sakura = generateWorldLayout3D('sakura');
    expect(sakura.track.hasOverpass).toBe(true);
    expect(Math.max(...sakura.track.samples.map((s) => s.y))).toBeGreaterThan(4.0);
  });
});

describe('Starlight Stables 3D — Solid Boundaries & Collision Enforcement', () => {
  it('keeps horse strictly inside the spline track guardrails during Track Race', () => {
    const sim = new WorldSim3D('meadow', 'race', 'canter');
    // Steer aggressively hard right into the guardrail for 4 seconds!
    for (let i = 0; i < 200; i++) {
      sim.step(0.02, { throttle: 1, steer: 1 });
      const proj = projectOntoTrack(
        sim.layout.track,
        sim.x,
        sim.z,
        sim.groundY,
        sim.lastTrackSampleIndex,
      );
      expect(Math.abs(proj.signedLateral)).toBeLessThanOrEqual(sim.layout.track.halfWidth + 0.05);
    }
  });

  it('keeps horse strictly inside the Show Arena fence during Jump Show and Barrel Racing', () => {
    for (const mode of ['jumping', 'barrels'] as const) {
      const sim = new WorldSim3D('sakura', mode, 'canter');
      for (let i = 0; i < 300; i++) {
        sim.step(0.02, { throttle: 1, steer: 0 });
        expect(Math.hypot(sim.x, sim.z)).toBeLessThanOrEqual(WORLD_3D.arenaRadius + 0.05);
      }
    }
  });

  it('keeps horse strictly inside valley perimeter and outside castle walls in Free Explore', () => {
    const sim = new WorldSim3D('snow', 'explore', 'canter');
    for (let i = 0; i < 600; i++) {
      sim.step(0.02, { throttle: 1, steer: 0 });
      expect(Math.hypot(sim.x, sim.z)).toBeLessThanOrEqual(WORLD_3D.valleyRadius + 0.05);
      expect(
        Math.hypot(sim.x - sim.layout.castlePos.x, sim.z - sim.layout.castlePos.z),
      ).toBeGreaterThanOrEqual(13.0);
    }
  });
});

describe('Starlight Stables 3D — Popular Mechanics (Barrels, Foal, AI Racers, Laps & Quests)', () => {
  it('completes Barrel Racing cleanly when rounding all 3 barrels and crossing finish', () => {
    let won = false;
    const sim = new WorldSim3D('meadow', 'barrels', 'canter', {
      onActivityWin: () => {
        won = true;
      },
    });

    // Orbit smoothly around each barrel in sequence
    for (const barrel of sim.layout.barrels) {
      for (let step = 0; step <= 24; step++) {
        const a = (step / 24) * Math.PI * 1.5;
        sim.x = barrel.x + Math.cos(a) * 3.2;
        sim.z = barrel.z + Math.sin(a) * 3.2;
        sim.step(0.02, { throttle: 0, steer: 0 });
      }
      expect(barrel.rounded).toBe(true);
    }

    expect(sim.barrelDashReady).toBe(true);
    sim.x = 0;
    sim.z = 17;
    sim.step(0.02, { throttle: 0, steer: 0 });
    expect(won).toBe(true);
  });

  it('completes a spline track lap, updates AI racers, and keeps Baby Foal following behind', () => {
    let lapsSeen = 0;
    const sim = new WorldSim3D('rainbow', 'race', 'canter', {
      onLapComplete: (lap) => {
        lapsSeen = lap;
      },
    });
    const aiInitialProg = sim.aiRacers[0].trackProgress;

    for (let step = 1; step <= WORLD_3D.checkpointCount; step++) {
      const cp = sim.layout.checkpoints[step % WORLD_3D.checkpointCount];
      sim.x = cp.x;
      sim.z = cp.z;
      sim.groundY = cp.y;
      sim.lastTrackSampleIndex = cp.sampleIndex;
      sim.step(0.02, { throttle: 1, steer: 0 });
    }

    expect(lapsSeen).toBe(1);
    expect(sim.aiRacers[0].trackProgress).not.toBe(aiInitialProg);

    // Baby foal follows smoothly behind hero
    sim.setMode('explore');
    const foalStartX = sim.foal.x;
    for (let i = 0; i < 60; i++) sim.step(0.02, { throttle: 1, steer: 0 });
    expect(sim.foal.x).not.toBe(foalStartX);
  });

  it('tracks Cozy Bunny-Finding Quest and Happy Horse Bonus', () => {
    const sim = new WorldSim3D('meadow', 'explore', 'trot', {}, true);
    expect(sim.boostCharge).toBe(2);

    const bunnies = sim.layout.critters.filter((c) => c.kind === 'bunny');
    for (const b of bunnies) {
      sim.x = b.x + 1;
      sim.z = b.z;
      sim.step(0.02, { throttle: 0, steer: 0 });
    }
    expect(sim.quest.completedCount).toBeGreaterThanOrEqual(1);
    expect(sim.quest.id).toBe('treats');
  });
});

describe('Starlight Stables 3D — Save Persistence & Stable Care', () => {
  it('recovers gracefully from corrupted storage and persists valid updates', () => {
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
      mode: 'barrels',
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

  it('never lets kids run out of carrots or apples in the Stable', () => {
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
  });
});
