import { BIOMES, HORSES, type BiomeDefinition, type BiomeId } from '../game/catalog';
import { soundEngine } from '../audio/soundEngine';
import { isStandalonePwa } from '../platform/ipad';
import type { SaveState } from '../state/saveStore';

interface RibbonsScreenProps {
  save: SaveState;
  onPlayBiome: (biomeId: BiomeId) => void;
  onExitHome: () => void;
}

function RoyalRosette({
  biome,
  stars,
  earned,
}: {
  biome: BiomeDefinition;
  stars: number;
  earned: boolean;
}) {
  const outerColor = earned ? biome.accentColor : biome.skyMid;
  const innerColor = earned ? biome.castleRoof : biome.accentColor;
  const tailLeft = earned ? biome.castleRoof : biome.accentColor;
  const tailRight = earned ? biome.accentColor : biome.skyMid;
  const goldTrim = earned ? '#F5C542' : '#D9BEF7';
  const goldLight = earned ? '#FFE98A' : '#FFF8FE';

  // 16 pleated rosette petals around (56, 48)
  const pleats = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    const cx = 56 + Math.cos(a) * 32;
    const cy = 48 + Math.sin(a) * 32;
    return { cx, cy, key: i };
  });

  return (
    <svg
      className={`rosette-svg ${earned ? 'rosette-svg--earned' : ''}`}
      viewBox="0 0 112 126"
      width="98"
      height="110"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`med-${biome.id}`} cx="38%" cy="32%" r="70%">
          <stop offset="0%" stopColor="#FFFDFB" stopOpacity="0.55" />
          <stop offset="48%" stopColor={outerColor} stopOpacity="1" />
          <stop offset="100%" stopColor={innerColor} stopOpacity="1" />
        </radialGradient>
      </defs>

      {/* Left notched satin ribbon tail */}
      <path
        d="M42 74 L24 121 L38 112 L49 124 L56 78 Z"
        fill={tailLeft}
        stroke="#5B2C8E"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M44 77 L33 114" stroke={goldLight} strokeWidth="2.4" strokeLinecap="round" opacity="0.8" />

      {/* Right notched satin ribbon tail */}
      <path
        d="M70 74 L88 121 L74 112 L63 124 L56 78 Z"
        fill={tailRight}
        stroke="#5B2C8E"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M68 77 L79 114" stroke={goldLight} strokeWidth="2.4" strokeLinecap="round" opacity="0.8" />

      {/* Outer scalloped pleated rosette */}
      {pleats.map((p) => (
        <circle
          key={p.key}
          cx={p.cx}
          cy={p.cy}
          r="9.5"
          fill={p.key % 2 === 0 ? outerColor : innerColor}
          stroke="#5B2C8E"
          strokeWidth="1.6"
        />
      ))}

      {/* Main rosette disc + gold filigree ring */}
      <circle cx="56" cy="48" r="32" fill={`url(#med-${biome.id})`} stroke="#5B2C8E" strokeWidth="2.2" />
      <circle
        cx="56"
        cy="48"
        r="26"
        fill="none"
        stroke={goldTrim}
        strokeWidth="3"
        strokeDasharray={earned ? 'none' : '4 3'}
      />
      <circle cx="56" cy="48" r="21" fill="#FFF9FE" stroke={goldTrim} strokeWidth="2" />

      {/* Center Biome Crest */}
      <text
        x="56"
        y="55"
        textAnchor="middle"
        fontSize="24"
        style={{ opacity: earned ? 1 : 0.72 }}
      >
        {biome.icon}
      </text>

      {/* Top mini crown sparkle when 3 stars earned */}
      {stars >= 3 && (
        <path
          d="M44 13 L48 4 L56 10 L64 4 L68 13 Z"
          fill="#FFE57F"
          stroke="#7E46C2"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

function StarRow({ count }: { count: number }) {
  return (
    <div className="rosette-stars" aria-label={`${count} of 3 stars`}>
      {[1, 2, 3].map((n) => {
        const filled = n <= count;
        return (
          <svg key={n} viewBox="0 0 28 28" width="24" height="24" aria-hidden="true">
            <path
              d="M14 2.5 L17.4 9.5 L25 10.6 L19.5 16 L20.8 23.6 L14 20 L7.2 23.6 L8.5 16 L3 10.6 L10.6 9.5 Z"
              fill={filled ? '#FFE57F' : '#F3ECFF'}
              stroke={filled ? '#D99B26' : '#C9A4F7'}
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
        );
      })}
    </div>
  );
}

export function RibbonsScreen({ save, onPlayBiome, onExitHome }: RibbonsScreenProps) {
  const standalone = isStandalonePwa();

  return (
    <div className="subscreen-shell ribbons-shell">
      <header className="subscreen-header">
        <button
          type="button"
          className="pill-btn"
          onClick={() => {
            soundEngine.playTap();
            onExitHome();
          }}
        >
          🏠 Home
        </button>

        <h1 className="subscreen-title">🏅 Royal Ribbon Room</h1>

        <div className="stat-chip">
          <span>🏅</span>
          <span>{save.rosettesEarned} Rosettes</span>
        </div>
      </header>

      <div className="ribbons-scroll">
        <div className="ribbons-summary">
          <div className="glass-panel summary-tile">
            <span className="summary-tile__badge" style={{ background: '#F3E5FF' }}>
              🐎
            </span>
            <span className="summary-tile__value">{save.totalRides}</span>
            <span className="summary-tile__label">Joyful Rides</span>
          </div>
          <div className="glass-panel summary-tile">
            <span className="summary-tile__badge" style={{ background: '#FFE7F4' }}>
              ✨
            </span>
            <span className="summary-tile__value">{save.totalJumpsCleared}</span>
            <span className="summary-tile__label">Lovely Jumps</span>
          </div>
          <div className="glass-panel summary-tile">
            <span className="summary-tile__badge" style={{ background: '#FFF4CC' }}>
              ⭐
            </span>
            <span className="summary-tile__value">{save.totalStarsCollected}</span>
            <span className="summary-tile__label">Stars Collected</span>
          </div>
          <div className="glass-panel summary-tile">
            <span className="summary-tile__badge" style={{ background: '#E6FAEE' }}>
              🥕
            </span>
            <span className="summary-tile__value">{save.treats.carrot + save.treats.apple}</span>
            <span className="summary-tile__label">Treats in Basket</span>
          </div>
        </div>

        <div className="ribbons-grid">
          {BIOMES.map((biome) => {
            const prog = save.biomeProgress[biome.id];
            const stars = prog?.bestStars ?? 0;
            const earned = (prog?.completions ?? 0) > 0;
            return (
              <div
                key={biome.id}
                className={`glass-panel ribbon-card ${earned ? 'ribbon-card--earned' : ''}`}
              >
                <RoyalRosette biome={biome} stars={stars} earned={earned} />
                <strong style={{ fontSize: 17, color: '#5B2C8E' }}>{biome.name}</strong>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#7E46C2' }}>
                  {biome.subtitle}
                </span>
                <StarRow count={stars} />
                <div className="ribbon-card__status">
                  {earned ? `🏆 Completed ${prog.completions}×` : '✨ Ready for your first ride!'}
                </div>
                <button
                  type="button"
                  className="pill-btn pill-btn--primary"
                  style={{ minHeight: 44, padding: '6px 18px', fontSize: 14, marginTop: 4 }}
                  onClick={() => {
                    soundEngine.playHappyNeigh();
                    onPlayBiome(biome.id);
                  }}
                >
                  🐎 Ride Trail
                </button>
              </div>
            );
          })}
        </div>

        <div className="glass-panel" style={{ padding: 16 }}>
          <h2 style={{ margin: '0 0 12px 0', fontSize: 18, color: '#5B2C8E' }}>
            💖 Stable Friends Bond
          </h2>
          <div className="bond-friends-grid">
            {HORSES.map((h) => {
              const bond = save.horseCare[h.id]?.bond ?? 40;
              const hearts = Math.max(1, Math.min(5, Math.round(bond / 20)));
              return (
                <div key={h.id} className="bond-friend-card">
                  <div className="bond-friend-card__top">
                    <span
                      className="swatch-dot"
                      style={{ background: h.coat, width: 22, height: 22 }}
                    />
                    <strong style={{ fontSize: 14, color: '#5B2C8E' }}>{h.name}</strong>
                  </div>
                  <div className="bond-friend-card__hearts">{'💖'.repeat(hearts)}</div>
                  <div className="bond-friend-card__bar">
                    <div
                      className="bond-friend-card__fill"
                      style={{
                        width: `${Math.min(100, bond)}%`,
                        background: `linear-gradient(90deg, ${h.coat} 0%, ${h.coatShade} 100%)`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {!standalone && (
          <div className="glass-panel ipad-tip-banner">
            <span style={{ fontSize: 28 }}>📱</span>
            <span>
              <strong>Play Fullscreen on iPad:</strong> Open in Safari, tap the{' '}
              <strong>Share</strong> button, and choose <strong>Add to Home Screen</strong> — works
              offline too!
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
