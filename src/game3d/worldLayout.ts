import { createRng, hashString } from '../game/prng';
import type { BiomeId } from '../game/catalog';
import {
  buildBiomeTrack3D,
  minDistanceToTrack,
  type SplineTrack3D,
} from './tracks';

/**
 * Spatial layout & geometry of the upgraded 3D Starlight Valley Riding Park:
 * - Biome-specific non-circular spline racetrack (Cloverleaf, Figure-8 Overpass, Ice Tunnel, Canyon, Double-Chicane)
 * - Enclosed Center Show-Jumping & Barrel Racing Arena (r = 25)
 * - Interactive Landmarks, Cozy Mini-Quests, Following Baby Foal & Friendly AI Race Pals!
 */

export const WORLD_3D = {
  valleyRadius: 96,
  arenaRadius: 24.5,
  checkpointCount: 10,
  raceTotalLaps: 2,
  jumpShowTarget: 6,
  barrelCount: 3,
  // Horse physics in world meters
  gravity: 28,
  jumpVelocity: 11.4,
  doubleJumpVelocity: 8.8,
  trotSpeed: 14.0,
  canterSpeed: 19.6,
  reverseSpeed: 5.5,
  boostMultiplier: 1.38,
  boostChargeRequired: 5,
  boostDuration: 6.0,
  turnRate: 2.45,
} as const;

export interface Vec2 {
  x: number;
  z: number;
}

export interface TrackCheckpoint {
  index: number;
  sampleIndex: number;
  x: number;
  y: number;
  z: number;
  heading: number;
}

export interface ArenaHurdle {
  id: number;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  width: number;
  height: number;
  kind: 'hurdle' | 'rainbowHoop' | 'flowerWall' | 'log';
  zone: 'arena' | 'track';
  clearedCooldown: number;
  orderIndex?: number;
}

export interface BarrelTarget {
  index: number; // 0, 1, 2 (Classic cloverleaf triangle!)
  x: number;
  z: number;
  color: string;
  rounded: boolean;
  angleAccum: number;
  lastAngle: number | null;
}

export interface WorldCollectible3D {
  id: number;
  x: number;
  y: number;
  z: number;
  kind: 'star' | 'carrot' | 'apple' | 'heart';
  collected: boolean;
  respawnTimer: number;
  phase: number;
}

export interface CritterFriend3D {
  id: number;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  heading: number;
  kind: 'bunny' | 'foal' | 'princess' | 'prince';
  tint: number;
  phase: number;
  cheerTimer: number;
  foundForQuest?: boolean;
}

export interface InteractivePad {
  id: 'fireworks' | 'stable' | 'bridge';
  x: number;
  z: number;
  radius: number;
  label: string;
}

export interface SceneryTree3D {
  x: number;
  z: number;
  scale: number;
  variant: number;
}

export interface WorldLayout3D {
  biomeId: BiomeId;
  track: SplineTrack3D;
  checkpoints: TrackCheckpoint[];
  hurdles: ArenaHurdle[];
  barrels: BarrelTarget[];
  collectibles: WorldCollectible3D[];
  critters: CritterFriend3D[];
  pads: InteractivePad[];
  trees: SceneryTree3D[];
  castlePos: Vec2;
  stablePos: Vec2;
  gazeboPos: Vec2;
  pondPos: Vec2;
  pondRadius: number;
  brookPoints: Vec2[];
}

export function computeSingleJumpApex3D(): number {
  return (WORLD_3D.jumpVelocity * WORLD_3D.jumpVelocity) / (2 * WORLD_3D.gravity);
}

export function generateWorldLayout3D(biomeId: BiomeId): WorldLayout3D {
  const rng = createRng(hashString(`starlight-3d-v2-${biomeId}`));
  const track = buildBiomeTrack3D(biomeId);

  // 1. 10 evenly spaced checkpoints right along the biome's non-circular spline track!
  const checkpoints: TrackCheckpoint[] = [];
  for (let i = 0; i < WORLD_3D.checkpointCount; i++) {
    const sIdx = Math.floor((i / WORLD_3D.checkpointCount) * track.samples.length);
    const s = track.samples[sIdx];
    checkpoints.push({
      index: i,
      sampleIndex: sIdx,
      x: s.x,
      y: s.y,
      z: s.z,
      heading: s.heading,
    });
  }

  // 2. Center Show-Jumping Arena Hurdles (6 scenic hurdles inside r=24.5) + 2 Track Jumps
  const tJump1 = track.samples[Math.floor(track.samples.length * 0.27)];
  const tJump2 = track.samples[Math.floor(track.samples.length * 0.77)];

  const hurdles: ArenaHurdle[] = [
    { id: 1, x: -14, y: 0, z: 10, rotationY: 0.42, width: 6.0, height: 1.32, kind: 'hurdle', zone: 'arena', clearedCooldown: 0, orderIndex: 0 },
    { id: 2, x: 0, y: 0, z: 15, rotationY: 0, width: 6.2, height: 1.38, kind: 'rainbowHoop', zone: 'arena', clearedCooldown: 0, orderIndex: 1 },
    { id: 3, x: 15, y: 0, z: 8, rotationY: -0.48, width: 6.0, height: 1.34, kind: 'flowerWall', zone: 'arena', clearedCooldown: 0, orderIndex: 2 },
    { id: 4, x: 14, y: 0, z: -10, rotationY: 0.48, width: 6.0, height: 1.38, kind: 'hurdle', zone: 'arena', clearedCooldown: 0, orderIndex: 3 },
    { id: 5, x: 0, y: 0, z: -15, rotationY: 0, width: 6.2, height: 1.4, kind: 'rainbowHoop', zone: 'arena', clearedCooldown: 0, orderIndex: 4 },
    { id: 6, x: -15, y: 0, z: -8, rotationY: -0.45, width: 5.8, height: 1.28, kind: 'log', zone: 'arena', clearedCooldown: 0, orderIndex: 5 },
    // 2 wide playful jumps right on the spline racetrack!
    {
      id: 7,
      x: tJump1.x,
      y: tJump1.y,
      z: tJump1.z,
      rotationY: tJump1.heading,
      width: 6.6,
      height: 1.24,
      kind: 'hurdle',
      zone: 'track',
      clearedCooldown: 0,
    },
    {
      id: 8,
      x: tJump2.x,
      y: tJump2.y,
      z: tJump2.z,
      rotationY: tJump2.heading,
      width: 6.6,
      height: 1.24,
      kind: 'flowerWall',
      zone: 'track',
      clearedCooldown: 0,
    },
  ];

  // 3. Classic 3-Barrel Cloverleaf Triangle inside the Show Arena!
  const barrels: BarrelTarget[] = [
    { index: 0, x: 10.5, z: 2.5, color: '#F279B8', rounded: false, angleAccum: 0, lastAngle: null },
    { index: 1, x: -10.5, z: 2.5, color: '#A16AE8', rounded: false, angleAccum: 0, lastAngle: null },
    { index: 2, x: 0, z: -12.5, color: '#F5C542', rounded: false, angleAccum: 0, lastAngle: null },
  ];

  // 4. Floating 3D Collectibles along the spline track, over hurdles, and in the Orchard!
  const collectibles: WorldCollectible3D[] = [];
  let nextColId = 1;

  for (let i = 0; i < 24; i++) {
    const s = track.samples[Math.floor(((i + 0.5) / 24) * track.samples.length)];
    const kind = i % 5 === 0 ? 'carrot' : i % 7 === 0 ? 'apple' : 'star';
    collectibles.push({
      id: nextColId++,
      x: s.x,
      y: s.y + 1.65,
      z: s.z,
      kind,
      collected: false,
      respawnTimer: 0,
      phase: i * 0.6,
    });
  }

  for (const h of hurdles) {
    collectibles.push({
      id: nextColId++,
      x: h.x,
      y: h.y + h.height + 1.75,
      z: h.z,
      kind: h.kind === 'rainbowHoop' ? 'heart' : 'star',
      collected: false,
      respawnTimer: 0,
      phase: h.id * 0.9,
    });
  }

  const orchardSpots: [number, number, 'carrot' | 'apple' | 'heart'][] = [
    [80, -10, 'apple'],
    [84, -2, 'carrot'],
    [78, -22, 'apple'],
    [86, -18, 'carrot'],
    [82, 8, 'heart'],
    [76, 18, 'carrot'],
  ];
  for (const [ox, oz, kind] of orchardSpots) {
    collectibles.push({
      id: nextColId++,
      x: ox,
      y: 1.45,
      z: oz,
      kind,
      collected: false,
      respawnTimer: 0,
      phase: rng() * Math.PI * 2,
    });
  }

  // 5. Interactive Landmarks safely placed clear of every biome's spline track!
  const castlePos: Vec2 = { x: 0, z: -84 };
  const stablePos: Vec2 = { x: -84, z: 6 };
  const gazeboPos: Vec2 = { x: -72, z: 62 };
  const pondPos: Vec2 = { x: 0, z: 0 };
  const pondRadius = 4.4;

  const pads: InteractivePad[] = [
    { id: 'fireworks', x: 0, z: -69, radius: 5.8, label: '🎆 Castle Fireworks!' },
    { id: 'stable', x: -72, z: 6, radius: 5.8, label: '🥕 Visit Royal Stable' },
    { id: 'bridge', x: 0, z: 68, radius: 6.5, label: '💦 Splash Brook & Bridge' },
  ];

  const brookPoints: Vec2[] = [];
  for (let i = -5; i <= 5; i++) {
    brookPoints.push({ x: i * 11, z: 68 + Math.sin(i * 0.65) * 4.0 });
  }

  // 6. Hopping Bunnies (also used for Cozy Bunny-Finding Quest!), Baby Foals & Royal Friends
  const critters: CritterFriend3D[] = [
    { id: 1, homeX: 80, homeZ: 24, x: 80, z: 24, heading: 0.4, kind: 'foal', tint: 0, phase: 0.2, cheerTimer: 0 },
    { id: 2, homeX: 84, homeZ: 32, x: 84, z: 32, heading: 2.1, kind: 'foal', tint: 1, phase: 1.5, cheerTimer: 0 },
    { id: 3, homeX: 74, homeZ: 34, x: 74, z: 34, heading: 1.1, kind: 'bunny', tint: 0, phase: 0.6, cheerTimer: 0, foundForQuest: false },
    { id: 4, homeX: -54, homeZ: 68, x: -54, z: 68, heading: 3.0, kind: 'bunny', tint: 1, phase: 2.3, cheerTimer: 0, foundForQuest: false },
    { id: 5, homeX: 46, homeZ: -74, x: 46, z: -74, heading: 4.5, kind: 'bunny', tint: 2, phase: 3.1, cheerTimer: 0, foundForQuest: false },
    { id: 6, homeX: -60, homeZ: -62, x: -60, z: -62, heading: 0.8, kind: 'bunny', tint: 3, phase: 4.0, cheerTimer: 0, foundForQuest: false },
    { id: 7, homeX: -12, homeZ: -68, x: -12, z: -68, heading: 0.2, kind: 'princess', tint: 0, phase: 0.4, cheerTimer: 0 },
    { id: 8, homeX: 12, homeZ: -68, x: 12, z: -68, heading: -0.2, kind: 'prince', tint: 1, phase: 1.2, cheerTimer: 0 },
  ];

  // 7. Rich outer & scenic storybook trees (guaranteed clear of spline track, arena & landmarks!)
  const trees: SceneryTree3D[] = [];
  for (let i = 0; i < 84; i++) {
    const angle = (i / 84) * Math.PI * 2 + (rng() - 0.5) * 0.08;
    const radius = 32 + rng() * 60;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;

    if (Math.hypot(tx, tz) < WORLD_3D.arenaRadius + 5) continue;
    if (minDistanceToTrack(track, tx, tz) < track.halfWidth + 5.5) continue;
    if (Math.hypot(tx - castlePos.x, tz - castlePos.z) < 22) continue;
    if (Math.hypot(tx - stablePos.x, tz - stablePos.z) < 18) continue;
    if (Math.hypot(tx - gazeboPos.x, tz - gazeboPos.z) < 13) continue;
    if (Math.abs(tz - 68) < 9 && Math.abs(tx) < 55) continue;

    trees.push({
      x: tx,
      z: tz,
      scale: 0.9 + rng() * 0.6,
      variant: Math.floor(rng() * 3),
    });
  }

  return {
    biomeId,
    track,
    checkpoints,
    hurdles,
    barrels,
    collectibles,
    critters,
    pads,
    trees,
    castlePos,
    stablePos,
    gazeboPos,
    pondPos,
    pondRadius,
    brookPoints,
  };
}
