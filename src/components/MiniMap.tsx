import { WORLD_3D, type WorldLayout3D } from '../game3d/worldLayout';
import type { RemoteRiderSnapshot } from '../game3d/worldScene';

interface MiniMapProps {
  layout: WorldLayout3D;
  horseX: number;
  horseZ: number;
  horseHeading: number;
  guideTarget: { x: number; z: number } | null;
  remotePlayers?: readonly RemoteRiderSnapshot[];
}

/**
 * Circular storybook radar map rendering the biome's actual non-circular 3D spline track,
 * enclosed Show Arena, Castle, Stable Barn, Bunnies, Multiplayer Friends & live Horse arrow!
 */
export function MiniMap({
  layout,
  horseX,
  horseZ,
  horseHeading,
  guideTarget,
  remotePlayers = [],
}: MiniMapProps) {
  const size = 122;
  const cx = size / 2;
  const cy = size / 2;
  const scale = (size * 0.44) / WORLD_3D.valleyRadius;

  const toSvg = (wx: number, wz: number) => ({
    x: cx + wx * scale,
    y: cy + wz * scale,
  });

  // Build exact polyline of the biome's unique non-circular spline racetrack!
  const trackPts = layout.track.samples
    .filter((_, idx) => idx % 2 === 0)
    .map((s) => {
      const p = toSvg(s.x, s.z);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const horsePt = toSvg(horseX, horseZ);
  const castlePt = toSvg(layout.castlePos.x, layout.castlePos.z);
  const stablePt = toSvg(layout.stablePos.x, layout.stablePos.z);
  const targetPt = guideTarget ? toSvg(guideTarget.x, guideTarget.z) : null;
  const arrowDeg = 180 - (horseHeading * 180) / Math.PI;

  return (
    <div className="minimap-shell" aria-label="Starlight Valley Map">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={cx} cy={cy} r={size * 0.46} fill="#9DE6B8" stroke="#A16AE8" strokeWidth="3" />

        {/* Center Show-Jumping & Barrel Arena */}
        <circle
          cx={cx}
          cy={cy}
          r={WORLD_3D.arenaRadius * scale}
          fill="#84DA9F"
          stroke="#E6D6FC"
          strokeWidth="1.5"
        />
        <circle cx={cx} cy={cy} r={4} fill="#8EE8E8" />

        {/* Unique Non-Circular Biome Spline Racetrack */}
        <polygon
          points={trackPts}
          fill="none"
          stroke="#DFC5AA"
          strokeWidth="7.5"
          strokeLinejoin="round"
        />
        <polygon
          points={trackPts}
          fill="none"
          stroke="#FFF4E4"
          strokeWidth="5"
          strokeLinejoin="round"
        />

        {/* Southern Splash Brook */}
        <line
          x1={cx - 46 * scale}
          y1={cy + 68 * scale}
          x2={cx + 46 * scale}
          y2={cy + 68 * scale}
          stroke="#8EE8E8"
          strokeWidth="2.8"
          strokeLinecap="round"
        />

        {/* Landmarks */}
        <text x={castlePt.x} y={castlePt.y + 4} textAnchor="middle" fontSize="11">
          🏰
        </text>
        <text x={stablePt.x} y={stablePt.y + 4} textAnchor="middle" fontSize="10">
          🏠
        </text>

        {/* Active next target ring / barrel / bunny */}
        {targetPt && (
          <circle
            cx={targetPt.x}
            cy={targetPt.y}
            r="4.8"
            fill="#FFE57F"
            stroke="#F279B8"
            strokeWidth="2"
          />
        )}

        {/* Live Remote Multiplayer Friends (rose pink glowing dots!) */}
        {remotePlayers.map((rp) => {
          const pt = toSvg(rp.x, rp.z);
          return (
            <circle
              key={rp.id}
              cx={pt.x}
              cy={pt.y}
              r="4.2"
              fill="#F279B8"
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />
          );
        })}

        {/* Hero Horse directional marker */}
        <g transform={`translate(${horsePt.x}, ${horsePt.y}) rotate(${arrowDeg})`}>
          <polygon
            points="0,-6.5 4.8,5 0,2.5 -4.8,5"
            fill="#7E46C2"
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />
        </g>
      </svg>
    </div>
  );
}
