import { getBiomeById, type BiomeId, type RidePace } from './catalog';
import { createRng, hashString } from './prng';

/**
 * Core kid-friendly riding physics constants.
 * Tuned so single jumps have > 2.2x height margin and > 3x horizontal clearance
 * over every hurdle — forgiving and buoyant for a 5-year-old on iPad!
 */
export const PHYSICS = {
  gravity: 1900,
  jumpVelocity: 780,
  doubleJumpVelocity: 600,
  jumpBufferSeconds: 0.2,
  coyoteSeconds: 0.14,
  speedTrot: 310,
  speedCanter: 400,
  boostMultiplier: 1.32,
  boostChargeRequired: 5,
  boostDurationSeconds: 5.5,
  minObstacleSpacing: 460,
  maxObstacleHeight: 66,
  maxObstacleWidth: 78,
} as const;

export type ObstacleKind = 'hurdle' | 'log' | 'brook' | 'hedge';
export type CollectibleKind = 'star' | 'carrot' | 'apple' | 'heart';
export type CheerFriendKind = 'bunny' | 'foal' | 'princess' | 'prince';

export interface CourseObstacle {
  id: number;
  x: number;
  width: number;
  height: number;
  kind: ObstacleKind;
  variant: number;
  cleared: boolean;
  brushed: boolean;
  petalBurst: number;
}

export interface CourseCollectible {
  id: number;
  x: number;
  yOffset: number; // height above ground
  kind: CollectibleKind;
  collected: boolean;
  bobPhase: number;
}

export interface CheerFriend {
  id: number;
  x: number;
  kind: CheerFriendKind;
  tint: number;
  phase: number;
}

export interface GeneratedCourse {
  biomeId: BiomeId;
  finishX: number;
  obstacles: CourseObstacle[];
  collectibles: CourseCollectible[];
  friends: CheerFriend[];
}

export function getPaceSpeed(pace: RidePace): number {
  return pace === 'canter' ? PHYSICS.speedCanter : PHYSICS.speedTrot;
}

/** Theoretical max jump apex height (px) for reachability verification */
export function computeSingleJumpApex(): number {
  return (PHYSICS.jumpVelocity * PHYSICS.jumpVelocity) / (2 * PHYSICS.gravity);
}

/** Theoretical single-jump air duration (seconds) */
export function computeSingleJumpAirTime(): number {
  return (2 * PHYSICS.jumpVelocity) / PHYSICS.gravity;
}

export function generateCourse(biomeId: BiomeId, seedOffset = 0): GeneratedCourse {
  const biome = getBiomeById(biomeId);
  const finishX = biome.trailLength;
  const rng = createRng(hashString(`starlight-${biomeId}`) + seedOffset * 7919);

  const obstacles: CourseObstacle[] = [];
  const collectibles: CourseCollectible[] = [];
  const friends: CheerFriend[] = [];

  let nextObstacleId = 1;
  let nextCollectibleId = 1;
  let nextFriendId = 1;

  // Warm welcoming intro ribbon of 3 floating stars before the very first jump
  for (let i = 0; i < 3; i++) {
    collectibles.push({
      id: nextCollectibleId++,
      x: 420 + i * 95,
      yOffset: 62 + Math.sin(i * 0.9) * 14,
      kind: i === 2 ? 'carrot' : 'star',
      collected: false,
      bobPhase: i * 0.8,
    });
  }

  const obstacleKinds = getBiomeObstaclePool(biomeId);
  let cursorX = 960;

  while (cursorX < finishX - 640) {
    const kind = obstacleKinds[Math.floor(rng() * obstacleKinds.length)];
    const dims = getObstacleDimensions(kind, rng);

    obstacles.push({
      id: nextObstacleId++,
      x: cursorX,
      width: dims.width,
      height: dims.height,
      kind,
      variant: Math.floor(rng() * 3),
      cleared: false,
      brushed: false,
      petalBurst: 0,
    });

    // Place a cheerful guiding arc of collectibles directly over the jump
    // so a 5-year-old intuitively sees where to leap!
    const arcCount = 3;
    for (let i = 0; i < arcCount; i++) {
      const t = (i - 1) * 0.85; // -0.85, 0, +0.85
      const arcX = cursorX + dims.width * 0.5 + t * 76;
      const peakY = dims.height + 74;
      const arcY = peakY - t * t * 34;
      const kindChoice: CollectibleKind =
        i === 1
          ? rng() < 0.38
            ? 'carrot'
            : rng() < 0.65
              ? 'apple'
              : 'heart'
          : 'star';

      collectibles.push({
        id: nextCollectibleId++,
        x: arcX,
        yOffset: arcY,
        kind: kindChoice,
        collected: false,
        bobPhase: rng() * Math.PI * 2,
      });
    }

    // Add a cozy ground/low-hop treat ribbon between jumps half the time
    const spacing = PHYSICS.minObstacleSpacing + Math.floor(rng() * 210);
    const midX = cursorX + spacing * 0.54;
    if (midX < finishX - 420 && rng() < 0.72) {
      for (let j = 0; j < 2; j++) {
        collectibles.push({
          id: nextCollectibleId++,
          x: midX + j * 76,
          yOffset: 54 + (j % 2) * 18,
          kind: j === 1 && rng() < 0.45 ? 'carrot' : 'star',
          collected: false,
          bobPhase: rng() * Math.PI * 2,
        });
      }
    }

    // Add a cheering bunny, baby foal, or royal friend along the meadow fence
    if (rng() < 0.65) {
      const friendPool: CheerFriendKind[] = ['bunny', 'foal', 'princess', 'prince'];
      friends.push({
        id: nextFriendId++,
        x: cursorX + spacing * 0.48,
        kind: friendPool[Math.floor(rng() * friendPool.length)],
        tint: Math.floor(rng() * 4),
        phase: rng() * Math.PI * 2,
      });
    }

    cursorX += spacing;
  }

  // Final victory runway stars leading right through the Royal Ribbon Arch!
  for (let i = 0; i < 4; i++) {
    collectibles.push({
      id: nextCollectibleId++,
      x: finishX - 420 + i * 95,
      yOffset: 62 + (i % 2) * 28,
      kind: i === 3 ? 'heart' : 'star',
      collected: false,
      bobPhase: i * 0.7,
    });
  }

  return { biomeId, finishX, obstacles, collectibles, friends };
}

/** Generate an incremental chunk of obstacles & collectibles for Endless Free Ride */
export function appendEndlessSegment(
  biomeId: BiomeId,
  startX: number,
  segmentLength: number,
  seed: number,
  nextIds: { obstacle: number; collectible: number; friend: number },
): {
  obstacles: CourseObstacle[];
  collectibles: CourseCollectible[];
  friends: CheerFriend[];
} {
  const rng = createRng(hashString(`endless-${biomeId}`) ^ (seed * 2654435761));
  const pool = getBiomeObstaclePool(biomeId);
  const obstacles: CourseObstacle[] = [];
  const collectibles: CourseCollectible[] = [];
  const friends: CheerFriend[] = [];

  let cursorX = startX;
  const endX = startX + segmentLength;

  while (cursorX < endX) {
    const kind = pool[Math.floor(rng() * pool.length)];
    const dims = getObstacleDimensions(kind, rng);
    obstacles.push({
      id: nextIds.obstacle++,
      x: cursorX,
      width: dims.width,
      height: dims.height,
      kind,
      variant: Math.floor(rng() * 3),
      cleared: false,
      brushed: false,
      petalBurst: 0,
    });

    for (let i = 0; i < 3; i++) {
      const t = (i - 1) * 0.85;
      collectibles.push({
        id: nextIds.collectible++,
        x: cursorX + dims.width * 0.5 + t * 76,
        yOffset: dims.height + 74 - t * t * 34,
        kind: i === 1 ? (rng() < 0.5 ? 'carrot' : 'apple') : 'star',
        collected: false,
        bobPhase: rng() * Math.PI * 2,
      });
    }

    const spacing = PHYSICS.minObstacleSpacing + Math.floor(rng() * 230);
    if (rng() < 0.55) {
      const friendPool: CheerFriendKind[] = ['bunny', 'foal', 'princess', 'prince'];
      friends.push({
        id: nextIds.friend++,
        x: cursorX + spacing * 0.5,
        kind: friendPool[Math.floor(rng() * friendPool.length)],
        tint: Math.floor(rng() * 4),
        phase: rng() * Math.PI * 2,
      });
    }

    cursorX += spacing;
  }

  return { obstacles, collectibles, friends };
}

function getBiomeObstaclePool(biomeId: BiomeId): ObstacleKind[] {
  switch (biomeId) {
    case 'meadow':
      return ['hurdle', 'log', 'brook', 'hedge'];
    case 'sakura':
      return ['hurdle', 'brook', 'hedge', 'log'];
    case 'snow':
      return ['hedge', 'hurdle', 'brook', 'log'];
    case 'sunset':
      return ['hurdle', 'brook', 'log', 'hedge'];
    case 'rainbow':
      return ['hurdle', 'hedge', 'brook', 'hurdle'];
  }
}

function getObstacleDimensions(kind: ObstacleKind, rng: () => number): { width: number; height: number } {
  switch (kind) {
    case 'hurdle':
      return { width: 48 + Math.floor(rng() * 14), height: 50 + Math.floor(rng() * 14) };
    case 'log':
      return { width: 58 + Math.floor(rng() * 16), height: 42 + Math.floor(rng() * 12) };
    case 'brook':
      return { width: 64 + Math.floor(rng() * 14), height: 22 };
    case 'hedge':
      return { width: 54 + Math.floor(rng() * 16), height: 46 + Math.floor(rng() * 16) };
  }
}
