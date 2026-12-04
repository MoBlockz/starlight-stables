import { WORLD_3D, type WorldLayout3D } from '../game3d/worldLayout';

interface MiniMapProps {
  layout: WorldLayout3D;
  horseX: number;
  horseZ: number;
  horseHeading: number;
  guideTarget: { x: number; z: number } | null;
}

/**
 * Cute circular storybook radar map showing the Grand Oval Racetrack,
 * Center Jumping Ring, Castle, Stable Barn, Bunnies/Foals & live Horse direction!
 */
export function MiniMap({ layout, horseX, horseZ, horseHeading, guideTarget }: MiniMapProps) {
  const size = 114;
  const cx = size / 2;
  const cy = size / 2;
  const scale = (size * 0.44) / WORLD_3D.valleyRadius;

  const toSvg = (wx: number, wz: number) => ({
    x: cx + wx * scale,
    y: cy + wz * scale,
  });

  const horsePt = toSvg(horseX, horseZ);
  const castlePt = toSvg(layout.castlePos.x, layout.castlePos.z);
  const stablePt = toSvg(layout.stablePos.x, layout.stablePos.z);
  const targetPt = guideTarget ? toSvg(guideTarget.x, guideTarget.z) : null;
  const arrowDeg = 180 - (horseHeading * 180) / Math.PI;

  return (
    <div className="minimap-shell" aria-label="Starlight Valley Map">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Valley meadow circle */}
        <circle cx={cx} cy={cy} r={size * 0.46} fill="#9DE6B8" stroke="#A16AE8" strokeWidth="3" />

        {/* Grand Oval Racetrack */}
        <ellipse
          cx={cx}
          cy={cy}
          rx={WORLD_3D.trackRx * scale}
          ry={WORLD_3D.trackRz * scale}
          fill="none"
          stroke="#F3DFC8"
          strokeWidth="6.5"
        />

        {/* Center Show-Jumping Arena */}
        <circle cx={cx} cy={cy} r={24 * scale} fill="#84DA9F" stroke="#E6D6FC" strokeWidth="1.5" />
        <circle cx={cx} cy={cy} r={4.5} fill="#8EE8E8" />

        {/* Southern Splash Brook */}
        <line
          x1={cx - 46 * scale}
          y1={cy + 61 * scale}
          x2={cx + 46 * scale}
          y2={cy + 61 * scale}
          stroke="#8EE8E8"
          strokeWidth="3"
          strokeLinecap="round"
        />

        {/* Landmark icons */}
        <text x={castlePt.x} y={castlePt.y + 4} textAnchor="middle" fontSize="11">
          🏰
        </text>
        <text x={stablePt.x} y={stablePt.y + 4} textAnchor="middle" fontSize="10">
          🏠
        </text>
        <text x={cx + 70 * scale} y={cy + 14 * scale} textAnchor="middle" fontSize="9">
          🐰
        </text>

        {/* Active next target ring / jump beacon */}
        {targetPt && (
          <circle
            cx={targetPt.x}
            cy={targetPt.y}
            r="5"
            fill="#FFE57F"
            stroke="#F279B8"
            strokeWidth="2"
          />
        )}

        {/* Hero Horse directional marker */}
        <g transform={`translate(${horsePt.x}, ${horsePt.y}) rotate(${arrowDeg})`}>
          <polygon points="0,-6.5 4.8,5 0,2.5 -4.8,5" fill="#7E46C2" stroke="#FFFFFF" strokeWidth="1.5" />
        </g>
      </svg>
    </div>
  );
}
