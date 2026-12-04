import { describe, expect, it } from 'vitest';
import { BIOMES, HORSES, TREATS } from './catalog';
import {
  computeSingleJumpAirTime,
  computeSingleJumpApex,
  generateCourse,
  getPaceSpeed,
  PHYSICS,
} from './course';
import { RideEngine } from './engine';
import { PALETTE } from './palette';
import {
  applyRideRewards,
  applyStableCare,
  createDefaultSaveState,
  loadSaveState,
  persistSaveState,
} from '../state/saveStore';

describe('Starlight Stables — Visual & Storybook Philosophy Invariants', () => {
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

  it('includes all 5 fairytale biomes and 6 distinct horses', () => {
    expect(BIOMES).toHaveLength(5);
    expect(HORSES).toHaveLength(6);
    expect(new Set(BIOMES.map((b) => b.id)).size).toBe(5);
    expect(new Set(HORSES.map((h) => h.id)).size).toBe(6);
  });
});

describe('Starlight Stables — Course Generation & Jump Reachability', () => {
  it('is 100% deterministic for a given biome and seed', () => {
    const a = generateCourse('sakura', 0);
    const b = generateCourse('sakura', 0);
    expect(a.obstacles).toEqual(b.obstacles);
    expect(a.collectibles).toEqual(b.collectibles);
    expect(a.friends).toEqual(b.friends);
  });

  it('guarantees every obstacle across all 5 biomes is comfortably clearable in a single jump', () => {
    const apex = computeSingleJumpApex();
    const airTime = computeSingleJumpAirTime();
    const trotSpan = getPaceSpeed('trot') * airTime;

    expect(apex).toBeGreaterThan(140);
    expect(trotSpan).toBeGreaterThan(220);

    for (const biome of BIOMES) {
      const course = generateCourse(biome.id, 0);
      expect(course.obstacles.length).toBeGreaterThanOrEqual(8);

      for (let i = 0; i < course.obstacles.length; i++) {
        const obs = course.obstacles[i];
        // Every obstacle height has >= 2x clearance margin under single-jump apex
        expect(obs.height).toBeLessThanOrEqual(apex * 0.5);
        // Every obstacle width is easily spanned horizontally
        expect(obs.width).toBeLessThanOrEqual(trotSpan * 0.45);
        // Minimum breathing space between obstacles
        if (i > 0) {
          expect(obs.x - course.obstacles[i - 1].x).toBeGreaterThanOrEqual(
            PHYSICS.minObstacleSpacing,
          );
        }
      }
    }
  });
});

describe('Starlight Stables — Kid-Friendly Riding Engine', () => {
  it('supports single jump and Starlight Flutter double-jump cleanly back to ground', () => {
    const engine = new RideEngine('meadow', 'trail', 'trot');
    engine.requestJump();
    expect(engine.jumpsUsed).toBe(1);

    for (let i = 0; i < 8; i++) engine.step(0.02);
    const heightBeforeDouble = engine.jumpY;
    expect(heightBeforeDouble).toBeGreaterThan(20);

    engine.requestJump();
    expect(engine.jumpsUsed).toBe(2);
    expect(engine.verticalVel).toBeGreaterThan(PHYSICS.doubleJumpVelocity * 0.9);

    // Step until horse lands safely
    for (let i = 0; i < 120; i++) engine.step(0.02);
    expect(engine.jumpY).toBe(0);
    expect(engine.jumpsUsed).toBe(0);
  });

  it('is failure-free: riding without pressing jump still finishes joyfully with >= 1 star', () => {
    let finishedSummary: ReturnType<RideEngine['buildRewardSummary']> | null = null;
    const engine = new RideEngine('meadow', 'trail', 'canter', {
      onFinish: (summary) => {
        finishedSummary = summary;
      },
    });

    // Simulate up to 35 seconds of riding with zero player input
    for (let i = 0; i < 1750 && !engine.finished; i++) {
      engine.step(0.02);
    }

    expect(engine.finished).toBe(true);
    expect(engine.score).toBeGreaterThanOrEqual(0);
    expect(finishedSummary).not.toBeNull();
    expect(finishedSummary!.starsAwarded).toBeGreaterThanOrEqual(1);
  });

  it('activates Rainbow Gallop after collecting 5 items and extends Endless rides smoothly', () => {
    const engine = new RideEngine('rainbow', 'endless', 'canter');
    engine.boostCharge = PHYSICS.boostChargeRequired;
    expect(engine.canActivateBoost).toBe(true);

    const activated = engine.activateRainbowGallop();
    expect(activated).toBe(true);
    expect(engine.isBoosted).toBe(true);

    const initialCursor = engine.endlessCursorX;
    for (let i = 0; i < 1100; i++) {
      engine.step(0.02);
    }
    expect(engine.endlessCursorX).toBeGreaterThan(initialCursor);
    expect(engine.finished).toBe(false);
  });
});

describe('Starlight Stables — Save Persistence & Stable Care', () => {
  it('recovers gracefully from corrupted storage and persists valid updates', () => {
    const brokenStorage = { getItem: () => '{not valid json' };
    const recovered = loadSaveState(brokenStorage);
    expect(recovered.horseStyle.horseId).toBe('starlight');
    expect(recovered.treats.carrot).toBeGreaterThanOrEqual(3);

    const memory = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => memory.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memory.set(k, v);
      },
    };

    const rewarded = applyRideRewards(createDefaultSaveState(), {
      biomeId: 'sakura',
      mode: 'trail',
      starsAwarded: 3,
      score: 850,
      jumpsCleared: 11,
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
    expect(afterFeed.treats.carrot).toBe(1); // never drops to 0!
    expect(afterFeed.horseCare.starlight.bond).toBeGreaterThan(state.horseCare.starlight.bond);

    const afterBrush = applyStableCare(afterFeed, { type: 'brush', amount: 15 });
    expect(afterBrush.horseCare.starlight.shine).toBeGreaterThan(
      afterFeed.horseCare.starlight.shine,
    );
  });
});
