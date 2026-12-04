import { useEffect, useRef } from 'react';
import { BIOMES, getHorseById, type BiomeId, type RideMode, type RidePace } from '../game/catalog';
import { createShowcase3D, type Showcase3DHandle } from '../game3d/showcaseScene';
import { soundEngine } from '../audio/soundEngine';
import { triggerHaptic } from '../platform/ipad';
import type { SaveState } from '../state/saveStore';

interface HomeScreenProps {
  save: SaveState;
  onSelectBiome: (biomeId: BiomeId) => void;
  onSelectPace: (pace: RidePace) => void;
  onSelectMode: (mode: RideMode) => void;
  onToggleSound: () => void;
  onStartRide: () => void;
  onOpenStable: () => void;
  onOpenBoutique: () => void;
  onOpenRibbons: () => void;
}

export function HomeScreen({
  save,
  onSelectBiome,
  onSelectPace,
  onSelectMode,
  onToggleSound,
  onStartRide,
  onOpenStable,
  onOpenBoutique,
  onOpenRibbons,
}: HomeScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<Showcase3DHandle | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = createShowcase3D(
      canvas,
      'home',
      save.horseStyle,
      save.riderStyle,
      save.selectedBiome,
    );
    stageRef.current = stage;

    const resizeNow = () => {
      const rect = canvas.getBoundingClientRect();
      stage.resize(rect.width, rect.height);
    };
    resizeNow();
    window.addEventListener('resize', resizeNow);

    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      stage.renderFrame(dt);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resizeNow);
      stage.dispose();
      stageRef.current = null;
    };
    // Initialized once; live biome/style updates flow through updateStyle below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    stageRef.current?.updateStyle(save.horseStyle, save.riderStyle, save.selectedBiome);
  }, [save.horseStyle, save.riderStyle, save.selectedBiome]);

  const activeHorse = getHorseById(save.horseStyle.horseId);

  return (
    <div className="app-shell">
      <canvas ref={canvasRef} className="fullscreen-canvas" />

      <div className="home-overlay">
        {/* Top Brand Bar */}
        <header className="home-topbar">
          <div className="brand-badge">
            <span style={{ fontSize: 32 }} aria-hidden="true">
              🦄
            </span>
            <div>
              <div className="brand-badge__title">Starlight Stables 3D</div>
              <div className="brand-badge__sub">Riding with {activeHorse.name}</div>
            </div>
          </div>

          <div className="home-topbar__right">
            <button
              type="button"
              className="stat-chip"
              onClick={() => {
                soundEngine.playTap();
                onOpenRibbons();
              }}
              aria-label="Open Ribbon Room"
            >
              <span>🏅</span>
              <span>{save.rosettesEarned}</span>
              <span>⭐</span>
              <span>{save.totalStarsCollected}</span>
            </button>

            <button
              type="button"
              className="icon-circle-btn"
              onClick={() => {
                onToggleSound();
                triggerHaptic('light');
              }}
              aria-label={save.soundEnabled ? 'Mute sound' : 'Turn on sound'}
            >
              {save.soundEnabled ? '🔊' : '🔇'}
            </button>
          </div>
        </header>

        {/* Bottom 3D Valley & Activity Picker */}
        <section className="glass-panel home-deck">
          <div className="biome-strip" role="radiogroup" aria-label="Choose a 3D riding valley">
            {BIOMES.map((biome) => {
              const selected = save.selectedBiome === biome.id;
              const best = save.biomeProgress[biome.id]?.bestStars ?? 0;
              return (
                <button
                  key={biome.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`biome-card ${selected ? 'biome-card--selected' : ''}`}
                  onClick={() => {
                    soundEngine.playTap();
                    triggerHaptic('light');
                    onSelectBiome(biome.id);
                  }}
                >
                  <span className="biome-card__icon" aria-hidden="true">
                    {biome.icon}
                  </span>
                  <span className="biome-card__name">{biome.name}</span>
                  <span className="biome-card__stars" aria-label={`${best} of 3 stars`}>
                    {[1, 2, 3].map((n) => (n <= best ? '⭐' : '☆')).join('')}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="home-actions-row">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <div className="toggle-group" role="group" aria-label="Choose 3D activity">
                <button
                  type="button"
                  className={`toggle-pill ${save.mode === 'race' ? 'toggle-pill--active' : ''}`}
                  onClick={() => {
                    soundEngine.playTap();
                    onSelectMode('race');
                  }}
                >
                  🏁 Track Race
                </button>
                <button
                  type="button"
                  className={`toggle-pill ${save.mode === 'barrels' ? 'toggle-pill--active' : ''}`}
                  onClick={() => {
                    soundEngine.playTap();
                    onSelectMode('barrels');
                  }}
                >
                  🛢️ Barrels
                </button>
                <button
                  type="button"
                  className={`toggle-pill ${save.mode === 'jumping' ? 'toggle-pill--active' : ''}`}
                  onClick={() => {
                    soundEngine.playTap();
                    onSelectMode('jumping');
                  }}
                >
                  ⭐ Jump Show
                </button>
                <button
                  type="button"
                  className={`toggle-pill ${save.mode === 'explore' ? 'toggle-pill--active' : ''}`}
                  onClick={() => {
                    soundEngine.playTap();
                    onSelectMode('explore');
                  }}
                >
                  🌈 Explore
                </button>
              </div>

              <div className="toggle-group" role="group" aria-label="Riding pace">
                <button
                  type="button"
                  className={`toggle-pill ${save.pace === 'trot' ? 'toggle-pill--active' : ''}`}
                  onClick={() => {
                    soundEngine.playTap();
                    onSelectPace('trot');
                  }}
                >
                  🌷 Trot
                </button>
                <button
                  type="button"
                  className={`toggle-pill ${save.pace === 'canter' ? 'toggle-pill--active' : ''}`}
                  onClick={() => {
                    soundEngine.playTap();
                    onSelectPace('canter');
                  }}
                >
                  ✨ Canter
                </button>
              </div>
            </div>

            <div className="home-nav-buttons">
              <button
                type="button"
                className="pill-btn pill-btn--mint"
                onClick={() => {
                  soundEngine.playTap();
                  triggerHaptic('light');
                  onOpenStable();
                }}
              >
                <span>🥕</span> Stable
              </button>

              <button
                type="button"
                className="pill-btn pill-btn--gold"
                onClick={() => {
                  soundEngine.playTap();
                  triggerHaptic('light');
                  onOpenBoutique();
                }}
              >
                <span>👑</span> Dress-Up
              </button>

              <button
                type="button"
                className="pill-btn pill-btn--primary ride-hero-btn"
                onClick={() => {
                  soundEngine.playHappyNeigh();
                  triggerHaptic('medium');
                  onStartRide();
                }}
              >
                <span>🐎</span> Ride 3D!
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
