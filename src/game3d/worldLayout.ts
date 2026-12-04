import { createRng, hashString } from '../game/prng';
import type { BiomeId } from '../game/catalog';

/**
 * Spatial layout & mathematical geometry of the 3D Starlight Valley Riding Park.
 * Pure TypeScript (no Three.js runtime required) so Vitest can verify all
 * clearance, boundary, track, and landmark invariants headlessly!
 */

export const WORLD_3D = {
  valleyRadius: 94,
  trackRx: 55,
  trackRz: 39,
  trackHalfWidth: 6.2,
  checkpointCount: 10,
  raceTotalLaps: 2,
  jumpShowTarget: 6,
  // Horse physics in meters/world-units
  gravity: 28,
  jumpVelocity: 11.4,
  doubleJumpVelocity: 8.8,
  trotSpeed: 13.5,
  canterSpeed: 18.8,
  reverseSpeed: 5.5,
  boostMultiplier: 1.38,
  boostChargeRequired: 5,
  boostDuration: 6.0,
  turnRate: 2.35, // rad/s — smooth & gentle for 5-year-olds
} as const;

export interface Vec2 {
  x: number;
  z: number;
}

export interface TrackCheckpoint {
  index: number;
  x: number;
  z: number;
  angle: number; // parametric angle on oval
  heading: number; // direction of travel along track (atan2(dx, dz))
}

export interface ArenaHurdle {
  id: number;
  x: number;
  z: number;
  rotationY: number; // orientation of hurdle pole (horse jumps perpendicular to pole)
  width: number;
  height: number;
  kind: 'hurdle' | 'rainbowHoop' | 'flowerWall' | 'log';
  zone: 'arena' | 'track';
  clearedCooldown: number;
  orderIndex?: number; // 0..5 for Jump Show sequence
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
  checkpoints: TrackCheckpoint[];
  hurdles: ArenaHurdle[];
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

/** Parametric point on the oval Starlight Racetrack. Angle 0 = South start arch going East (+X). */
export function trackPointAt(t: number): Vec2 {
  // Start at south straightaway (x = 0, z = +trackRz) moving counter-clockwise (+X -> North -> -X -> South)
  const theta = Math.PI * 0.5 - t;
  return {
    x: Math.cos(theta) * WORLD_3D.trackRx,
    z: Math.sin(theta) * WORLD_3D.trackRz,
  };
}

/** Forward travel heading (atan2(dx, dz)) along the track at parametric angle t */
export function trackHeadingAt(t: number): number {
  const a = trackPointAt(t - 0.01);
  const b = trackPointAt(t + 0.01);
  return Math.atan2(b.x - a.x, b.z - a.z);
}

/** Signed distance from the oval track centerline (0 = dead center on dirt track) */
export function distanceToTrackCenter(x: number, z: number): number {
  const nx = x / WORLD_3D.trackRx;
  const nz = z / WORLD_3D.trackRz;
  const r = Math.hypot(nx, nz);
  if (r < 0.0001) return Math.min(WORLD_3D.trackRx, WORLD_3D.trackRz);
  // Approximate Euclidean distance to ellipse
  const avgR = (WORLD_3D.trackRx + WORLD_3D.trackRz) * 0.5;
  return Math.abs(r - 1) * avgR;
}

export function computeSingleJumpApex3D(): number {
  return (WORLD_3D.jumpVelocity * WORLD_3D.jumpVelocity) / (2 * WORLD_3D.gravity);
}

export function generateWorldLayout3D(biomeId: BiomeId): WorldLayout3D {
  const rng = createRng(hashString(`starlight-3d-${biomeId}`));

  // 1. 10 evenly spaced checkpoints around the Grand Oval Racetrack
  const checkpoints: TrackCheckpoint[] = [];
  for (let i = 0; i < WORLD_3D.checkpointCount; i++) {
    const angle = (i / WORLD_3D.checkpointCount) * Math.PI * 2;
    const pt = trackPointAt(angle);
    checkpoints.push({
      index: i,
      x: pt.x,
      z: pt.z,
      angle,
      heading: trackHeadingAt(angle),
    });
  }

  // 2. Show-Jumping Arena hurdles inside the center meadow + 2 optional playful track jumps
  const hurdles: ArenaHurdle[] = [
    // Center Show-Jumping Arena (6 scenic hurdles in a gentle figure-loop!)
    { id: 1, x: -16, z: 10, rotationY: 0.35, width: 6.2, height: 1.35, kind: 'hurdle', zone: 'arena', clearedCooldown: 0, orderIndex: 0 },
    { id: 2, x: 0, z: 14, rotationY: 0, width: 6.4, height: 1.4, kind: 'rainbowHoop', zone: 'arena', clearedCooldown: 0, orderIndex: 1 },
    { id: 3, x: 18, z: 8, rotationY: -0.45, width: 6.2, height: 1.35, kind: 'flowerWall', zone: 'arena', clearedCooldown: 0, orderIndex: 2 },
    { id: 4, x: 16, z: -10, rotationY: 0.45, width: 6.2, height: 1.4, kind: 'hurdle', zone: 'arena', clearedCooldown: 0, orderIndex: 3 },
    { id: 5, x: 0, z: -13, rotationY: 0, width: 6.4, height: 1.45, kind: 'rainbowHoop', zone: 'arena', clearedCooldown: 0, orderIndex: 4 },
    { id: 6, x: -18, z: -8, rotationY: -0.45, width: 6.0, height: 1.3, kind: 'log', zone: 'arena', clearedCooldown: 0, orderIndex: 5 },
    // 2 wide festive jumps on the north & east track straights (optional — plenty of room beside or over!)
    { id: 7, x: 0, z: -WORLD_3D.trackRz, rotationY: Math.PI * 0.5, width: 6.8, height: 1.25, kind: 'hurdle', zone: 'track', clearedCooldown: 0 },
    { id: 8, x: WORLD_3D.trackRx, z: 0, rotationY: 0, width: 6.8, height: 1.25, kind: 'flowerWall', zone: 'track', clearedCooldown: 0 },
  ];

  // 3. Generous floating collectibles (stars around track, jump arcs over hurdles, treats in Orchard!)
  const collectibles: WorldCollectible3D[] = [];
  let nextColId = 1;

  // Stars & treats along the oval track
  for (let i = 0; i < 20; i++) {
    const angle = ((i + 0.5) / 20) * Math.PI * 2;
    const pt = trackPointAt(angle);
    const kind = i % 5 === 0 ? 'carrot' : i % 7 === 0 ? 'apple' : 'star';
    collectibles.push({
      id: nextColId++,
      x: pt.x,
      y: 1.6,
      z: pt.z,
      kind,
      collected: false,
      respawnTimer: 0,
      phase: i * 0.6,
    });
  }

  // Reward star & heart directly over every hurdle so jumping feels magical!
  for (const h of hurdles) {
    collectibles.push({
      id: nextColId++,
      x: h.x,
      y: h.height + 1.8,
      z: h.z,
      kind: h.kind === 'rainbowHoop' ? 'heart' : 'star',
      collected: false,
      respawnTimer: 0,
      phase: h.id * 0.9,
    });
  }

  // Treat Orchard cluster (east-northeast meadow)
  const orchardSpots: [number, number, 'carrot' | 'apple' | 'heart'][] = [
    [68, -28, 'apple'],
    [74, -22, 'carrot'],
    [64, -36, 'apple'],
    [76, -34, 'carrot'],
    [71, -42, 'heart'],
    [58, -44, 'carrot'],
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

  // 4. Interactive Landmarks
  const castlePos: Vec2 = { x: 0, z: -74 };
  const stablePos: Vec2 = { x: -78, z: -4 };
  const gazeboPos: Vec2 = { x: -66, z: 46 };
  const pondPos: Vec2 = { x: 0, z: 0 }; // sparkling center fountain-pond
  const pondRadius = 5.4;

  const pads: InteractivePad[] = [
    { id: 'fireworks', x: 0, z: -57, radius: 5.5, label: '🎆 Castle Fireworks!' },
    { id: 'stable', x: -65, z: -4, radius: 5.5, label: '🥕 Visit Royal Stable' },
    { id: 'bridge', x: 0, z: 61, radius: 6.5, label: '💦 Splash Brook & Bridge' },
  ];

  // Sparkling brook winding along the southern meadow
  const brookPoints: Vec2[] = [];
  for (let i = -5; i <= 5; i++) {
    const bx = i * 11;
    const bz = 61 + Math.sin(i * 0.65) * 4.5;
    brookPoints.push({ x: bx, z: bz });
  }

  // 5. Animated hopping bunnies, baby unicorn foals & cheering royal friends!
  const critters: CritterFriend3D[] = [
    { id: 1, homeX: 70, homeZ: 12, x: 70, z: 12, heading: 0.4, kind: 'foal', tint: 0, phase: 0.2, cheerTimer: 0 },
    { id: 2, homeX: 75, homeZ: 20, x: 75, z: 20, heading: 2.1, kind: 'foal', tint: 1, phase: 1.5, cheerTimer: 0 },
    { id: 3, homeX: 66, homeZ: 22, x: 66, z: 22, heading: 1.1, kind: 'bunny', tint: 0, phase: 0.6, cheerTimer: 0 },
    { id: 4, homeX: 74, homeZ: 6, x: 74, z: 6, heading: 3.0, kind: 'bunny', tint: 1, phase: 2.3, cheerTimer: 0 },
    { id: 5, homeX: 64, homeZ: 4, x: 64, z: 4, heading: 4.5, kind: 'bunny', tint: 2, phase: 3.1, cheerTimer: 0 },
    { id: 6, homeX: -62, homeZ: 36, x: -62, z: 36, heading: 0.8, kind: 'bunny', tint: 3, phase: 4.0, cheerTimer: 0 },
    { id: 7, homeX: -12, homeZ: -54, x: -12, z: -54, heading: 0.2, kind: 'princess', tint: 0, phase: 0.4, cheerTimer: 0 },
    { id: 8, homeX: 12, homeZ: -54, x: 12, z: -54, heading: -0.2, kind: 'prince', tint: 1, phase: 1.2, cheerTimer: 0 },
    { id: 9, homeX: -14, homeZ: 48, x: -14, z: 48, heading: 0.1, kind: 'princess', tint: 2, phase: 2.0, cheerTimer: 0 },
  ];

  // 6. Outer-ring storybook trees (carefully kept OFF the track, arena, landmarks & pads!)
  const trees: SceneryTree3D[] = [];
  for (let i = 0; i < 64; i++) {
    const angle = (i / 64) * Math.PI * 2 + (rng() - 0.5) * 0.08;
    const radius = 72 + rng() * 20;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;

    if (distanceToTrackCenter(tx, tz) < WORLD_3D.trackHalfWidth + 6) continue;
    if (Math.hypot(tx - castlePos.x, tz - castlePos.z) < 22) continue;
    if (Math.hypot(tx - stablePos.x, tz - stablePos.z) < 18) continue;
    if (Math.hypot(tx - gazeboPos.x, tz - gazeboPos.z) < 14) continue;
    if (Math.abs(tz - 61) < 10 && Math.abs(tx) < 55) continue;

    trees.push({
      x: tx,
      z: tz,
      scale: 0.85 + rng() * 0.55,
      variant: Math.floor(rng() * 3),
    });
  }

  return {
    biomeId,
    checkpoints,
    hurdles,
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
