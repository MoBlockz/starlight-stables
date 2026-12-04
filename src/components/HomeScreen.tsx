import { useEffect, useRef } from 'react';
import { BIOMES, getHorseById, type BiomeId, type RideMode, type RidePace } from '../game/catalog';
import { renderHomeShowcase } from '../game/drawWorld';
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
  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect.width));
      const h = Math.max(240, Math.round(rect.height));

      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const current = saveRef.current;
      const shine = current.horseCare[current.horseStyle.horseId]?.shine ?? 80;
      renderHomeShowcase(
        ctx,
        w,
        h,
        current.selectedBiome,
        (now - start) / 1000,
        current.horseStyle,
        current.riderStyle,
        shine,
      );

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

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
              <div className="brand-badge__title">Starlight Stables</div>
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

        {/* Bottom Storybook Trail Picker & Actions */}
        <section className="glass-panel home-deck">
          <div className="biome-strip" role="radiogroup" aria-label="Choose a riding trail">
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
              <div className="toggle-group" role="group" aria-label="Ride mode">
                <button
                  type="button"
                  className={`toggle-pill ${save.mode === 'trail' ? 'toggle-pill--active' : ''}`}
                  onClick={() => {
                    soundEngine.playTap();
                    onSelectMode('trail');
                  }}
                >
                  🏰 Trail Ride
                </button>
                <button
                  type="button"
                  className={`toggle-pill ${save.mode === 'endless' ? 'toggle-pill--active' : ''}`}
                  onClick={() => {
                    soundEngine.playTap();
                    onSelectMode('endless');
                  }}
                >
                  🌈 Free Ride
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
                <span>🐎</span> Ride!
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
