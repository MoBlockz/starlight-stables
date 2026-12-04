import { BIOMES, HORSES, type BiomeId } from '../game/catalog';
import { soundEngine } from '../audio/soundEngine';
import { isStandalonePwa } from '../platform/ipad';
import type { SaveState } from '../state/saveStore';

interface RibbonsScreenProps {
  save: SaveState;
  onPlayBiome: (biomeId: BiomeId) => void;
  onExitHome: () => void;
}

export function RibbonsScreen({ save, onPlayBiome, onExitHome }: RibbonsScreenProps) {
  const standalone = isStandalonePwa();

  return (
    <div className="subscreen-shell">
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
            <span className="summary-tile__value">🐎 {save.totalRides}</span>
            <span className="summary-tile__label">Joyful Rides</span>
          </div>
          <div className="glass-panel summary-tile">
            <span className="summary-tile__value">✨ {save.totalJumpsCleared}</span>
            <span className="summary-tile__label">Lovely Jumps</span>
          </div>
          <div className="glass-panel summary-tile">
            <span className="summary-tile__value">⭐ {save.totalStarsCollected}</span>
            <span className="summary-tile__label">Stars Collected</span>
          </div>
          <div className="glass-panel summary-tile">
            <span className="summary-tile__value">🥕 {save.treats.carrot + save.treats.apple}</span>
            <span className="summary-tile__label">Treats in Basket</span>
          </div>
        </div>

        <div className="ribbons-grid">
          {BIOMES.map((biome) => {
            const prog = save.biomeProgress[biome.id];
            const stars = prog?.bestStars ?? 0;
            return (
              <div key={biome.id} className="glass-panel ribbon-card">
                <span style={{ fontSize: 38 }}>{biome.icon}</span>
                <strong style={{ fontSize: 17, color: '#5B2C8E' }}>{biome.name}</strong>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#7E46C2' }}>
                  {biome.subtitle}
                </span>
                <div style={{ fontSize: 24, letterSpacing: 4 }}>
                  {[1, 2, 3].map((n) => (n <= stars ? '⭐' : '☆')).join('')}
                </div>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#C84B9E' }}>
                  {prog?.completions ? `Completed ${prog.completions}×` : 'Ready for your first ride!'}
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
          <h2 style={{ margin: '0 0 10px 0', fontSize: 18, color: '#5B2C8E' }}>
            💖 Stable Friends Bond
          </h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {HORSES.map((h) => {
              const bond = save.horseCare[h.id]?.bond ?? 40;
              const hearts = Math.max(1, Math.min(5, Math.round(bond / 20)));
              return (
                <div key={h.id} className="stat-chip" style={{ borderColor: '#C9A4F7' }}>
                  <span className="swatch-dot" style={{ background: h.coat }} />
                  <span>{h.name}</span>
                  <span>{'💖'.repeat(hearts)}</span>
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
