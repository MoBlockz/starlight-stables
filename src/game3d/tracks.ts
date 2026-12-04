import type { BiomeId } from '../game/catalog';

/**
 * Pure TypeScript Closed 3D Catmull-Rom Spline Track Engine.
 * Gives every biome its own distinct, non-circular racetrack with S-curves,
 * hairpins, rolling hills, bridges, tunnels, and solid corridor rail boundaries!
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface TrackSample {
  index: number;
  t: number; // 0..1
  x: number;
  y: number;
  z: number;
  tx: number; // unit tangent X
  tz: number; // unit tangent Z
  nx: number; // unit outward/right normal X
  nz: number; // unit outward/right normal Z
  heading: number; // atan2(tx, tz)
  isBridge: boolean;
  isTunnel: boolean;
}

export interface SplineTrack3D {
  biomeId: BiomeId;
  name: string;
  halfWidth: number;
  samples: TrackSample[];
  totalLength: number;
  hasOverpass: boolean;
  tunnelSampleRange: [number, number] | null;
  boostPadIndices: number[];
}

export interface TrackProjection {
  sampleIndex: number;
  t: number;
  point: TrackSample;
  signedLateral: number; // + right, - left of centerline
  distance: number;
  elevationY: number;
}

const SAMPLE_COUNT = 160;

/** Distinct, exciting non-circular control-point circuits for all 5 biomes! */
function getBiomeControlPoints(biomeId: BiomeId): {
  name: string;
  points: Vec3[];
  tunnelRange: [number, number] | null;
  hasOverpass: boolean;
} {
  switch (biomeId) {
    case 'meadow':
      // Cloverleaf Castle Circuit: sweeping S-curves, rolling hill bridge & castle hairpin!
      return {
        name: 'Cloverleaf Castle Circuit',
        hasOverpass: false,
        tunnelRange: null,
        points: [
          { x: 0, y: 0, z: 44 },
          { x: 34, y: 0, z: 48 },
          { x: 64, y: 0, z: 34 },
          { x: 52, y: 0.9, z: 6 },
          { x: 74, y: 1.8, z: -18 },
          { x: 58, y: 0.6, z: -48 },
          { x: 24, y: 0, z: -38 },
          { x: 0, y: 0, z: -56 },
          { x: -26, y: 0, z: -38 },
          { x: -60, y: 0.8, z: -46 },
          { x: -72, y: 2.2, z: -14 }, // Western hill crest!
          { x: -50, y: 0.4, z: 14 },
          { x: -64, y: 0, z: 42 },
          { x: -32, y: 0, z: 48 },
        ],
      };

    case 'sakura':
      // True Elevated Blossom Overpass Figure-8 Loop! (Upper cherry bridge crosses over lower petal lane at z=-46!)
      return {
        name: 'Sakura Bridge Overpass',
        hasOverpass: true,
        tunnelRange: null,
        points: [
          { x: 0, y: 0, z: 44 },
          { x: 42, y: 0, z: 46 },
          { x: 72, y: 0, z: 16 },
          { x: 62, y: 0, z: -26 },
          { x: 28, y: 0, z: -44 },
          { x: 0, y: 0, z: -46 },     // Lower underpass lane!
          { x: -34, y: 0, z: -48 },
          { x: -66, y: 0.6, z: -64 },
          { x: -42, y: 2.8, z: -78 }, // Climbing toward blossom bridge!
          { x: 0, y: 4.6, z: -46 },   // Elevated Sakura Overpass Bridge crossing cleanly above!
          { x: 36, y: 2.2, z: -66 },
          { x: 16, y: 0.4, z: -80 },
          { x: -26, y: 0, z: -68 },
          { x: -64, y: 0, z: -24 },
          { x: -70, y: 0, z: 22 },
          { x: -40, y: 0, z: 46 },
        ],
      };

    case 'snow':
      // Glacier Switchback & Sparkling Crystal Ice Tunnel!
      return {
        name: 'Glacier Ice Tunnel Run',
        hasOverpass: false,
        tunnelRange: [56, 78],
        points: [
          { x: 0, y: 0, z: 44 },
          { x: 38, y: 0, z: 50 },
          { x: 72, y: 1.2, z: 24 },
          { x: 54, y: 2.6, z: -2 },
          { x: 76, y: 1.8, z: -34 },
          { x: 44, y: 0.4, z: -56 }, // Entering Sparkling Ice Crystal Tunnel!
          { x: 0, y: 0, z: -60 },    // Inside Ice Tunnel!
          { x: -42, y: 0.5, z: -54 },
          { x: -74, y: 2.4, z: -28 },
          { x: -50, y: 1.4, z: 2 },
          { x: -72, y: 0.4, z: 32 },
          { x: -38, y: 0, z: 50 },
        ],
      };

    case 'sunset':
      // Oasis Canyon Switchback Speedway with rolling desert dunes!
      return {
        name: 'Oasis Canyon Loop',
        hasOverpass: false,
        tunnelRange: null,
        points: [
          { x: 0, y: 0, z: 44 },
          { x: 44, y: 0.8, z: 42 },
          { x: 76, y: 2.5, z: 12 },
          { x: 54, y: 0.5, z: -12 },
          { x: 74, y: 2.2, z: -42 },
          { x: 36, y: 1.4, z: -62 },
          { x: 0, y: 0, z: -48 },
          { x: -34, y: 1.2, z: -64 },
          { x: -72, y: 2.6, z: -38 },
          { x: -52, y: 0.6, z: -4 },
          { x: -74, y: 1.8, z: 28 },
          { x: -42, y: 0.4, z: 48 },
        ],
      };

    case 'rainbow':
      // Starlight Double-Chicane Rainbow Speedway!
      return {
        name: 'Starlight Ribbon Speedway',
        hasOverpass: false,
        tunnelRange: [96, 112],
        points: [
          { x: 0, y: 0, z: 44 },
          { x: 32, y: 0, z: 56 },
          { x: 68, y: 1.4, z: 38 },
          { x: 52, y: 0.4, z: 12 },
          { x: 76, y: 1.6, z: -14 },
          { x: 56, y: 0.8, z: -46 },
          { x: 18, y: 0, z: -40 },
          { x: -4, y: 1.4, z: -64 },
          { x: -46, y: 1.8, z: -56 },
          { x: -72, y: 0.6, z: -22 },
          { x: -50, y: 0, z: 6 },
          { x: -72, y: 1.2, z: 34 },
          { x: -36, y: 0.4, z: 54 },
        ],
      };
  }
}

/** Catmull-Rom closed spline interpolation for a single scalar component */
function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export function buildBiomeTrack3D(biomeId: BiomeId): SplineTrack3D {
  const spec = getBiomeControlPoints(biomeId);
  const pts = spec.points;
  const n = pts.length;
  const raw: Vec3[] = [];

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const u = (i / SAMPLE_COUNT) * n;
    const seg = Math.floor(u) % n;
    const localT = u - Math.floor(u);
    const p0 = pts[(seg - 1 + n) % n];
    const p1 = pts[seg];
    const p2 = pts[(seg + 1) % n];
    const p3 = pts[(seg + 2) % n];
    raw.push({
      x: catmullRom(p0.x, p1.x, p2.x, p3.x, localT),
      y: Math.max(0, catmullRom(p0.y, p1.y, p2.y, p3.y, localT)),
      z: catmullRom(p0.z, p1.z, p2.z, p3.z, localT),
    });
  }

  let totalLength = 0;
  const samples: TrackSample[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = raw[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const curr = raw[i];
    const next = raw[(i + 1) % SAMPLE_COUNT];
    totalLength += Math.hypot(next.x - curr.x, next.z - curr.z);

    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    // Right-hand normal perpendicular to forward tangent (tx, tz)
    const nx = -tz;
    const nz = tx;

    const isTunnel =
      spec.tunnelRange !== null && i >= spec.tunnelRange[0] && i <= spec.tunnelRange[1];
    const isBridge = curr.y > 1.05;

    samples.push({
      index: i,
      t: i / SAMPLE_COUNT,
      x: curr.x,
      y: curr.y,
      z: curr.z,
      tx,
      tz,
      nx,
      nz,
      heading: Math.atan2(tx, tz),
      isBridge,
      isTunnel,
    });
  }

  // Place 4 fun glowing Rainbow Speed-Boost Pads spaced around the circuit!
  const boostPadIndices = [
    Math.floor(SAMPLE_COUNT * 0.16),
    Math.floor(SAMPLE_COUNT * 0.42),
    Math.floor(SAMPLE_COUNT * 0.68),
    Math.floor(SAMPLE_COUNT * 0.89),
  ];

  return {
    biomeId,
    name: spec.name,
    halfWidth: 6.4,
    samples,
    totalLength,
    hasOverpass: spec.hasOverpass,
    tunnelSampleRange: spec.tunnelRange,
    boostPadIndices,
  };
}

/**
 * Projects a world (x, y, z) position onto the nearest spline track sample.
 * When `hintIndex` is provided on an overpass Figure-8 track, prefers samples near
 * the horse's current elevation/progress so crossing bridges stays rock-steady!
 */
export function projectOntoTrack(
  track: SplineTrack3D,
  x: number,
  z: number,
  currentGroundY = 0,
  hintIndex?: number,
): TrackProjection {
  const samples = track.samples;
  let bestIdx = 0;
  let bestScore = Infinity;

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const d2d = Math.hypot(x - s.x, z - s.z);
    // On overpass tracks, gently prefer the deck matching current elevation / recent index
    let score = d2d;
    if (track.hasOverpass) {
      const elevPenalty = Math.abs(s.y - currentGroundY) * 2.4;
      let idxPenalty = 0;
      if (hintIndex !== undefined) {
        const ringDelta = Math.min(
          Math.abs(i - hintIndex),
          samples.length - Math.abs(i - hintIndex),
        );
        if (ringDelta > 30) idxPenalty = 8;
      }
      score = d2d + elevPenalty + idxPenalty;
    }
    if (score < bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  const pt = samples[bestIdx];
  const dx = x - pt.x;
  const dz = z - pt.z;
  const signedLateral = dx * pt.nx + dz * pt.nz;
  const distance = Math.hypot(dx, dz);

  return {
    sampleIndex: bestIdx,
    t: pt.t,
    point: pt,
    signedLateral,
    distance,
    elevationY: pt.y,
  };
}

/** Minimum horizontal distance from (x, z) to any sample on the track */
export function minDistanceToTrack(track: SplineTrack3D, x: number, z: number): number {
  let minD = Infinity;
  for (const s of track.samples) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < minD) minD = d;
  }
  return minD;
}
