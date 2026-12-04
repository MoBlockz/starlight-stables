import { useCallback, useEffect, useRef, useState } from 'react';
import { getBiomeById, type RidePace } from '../game/catalog';
import { PHYSICS } from '../game/course';
import { renderRidingScene } from '../game/drawWorld';
import { RideEngine } from '../game/engine';
import { soundEngine } from '../audio/soundEngine';
import { triggerHaptic } from '../platform/ipad';
import type { RideRewardSummary, SaveState } from '../state/saveStore';

interface RideScreenProps {
  save: SaveState;
  onSelectPace: (pace: RidePace) => void;
  onToggleSound: () => void;
  onRideComplete: (summary: RideRewardSummary) => void;
  onExitHome: () => void;
  onGoStable: () => void;
}

interface HudSnapshot {
  progress: number;
  score: number;
  stars: number;
  carrots: number;
  apples: number;
  jumpsCleared: number;
  boostCharge: number;
  isBoosted: boolean;
  canBoost: boolean;
}

export function RideScreen({
  save,
  onSelectPace,
  onToggleSound,
  onRideComplete,
  onExitHome,
  onGoStable,
}: RideScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<RideEngine | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;

  const [rideKey, setRideKey] = useState(0);
  const [reward, setReward] = useState<RideRewardSummary | null>(null);
  const [hud, setHud] = useState<HudSnapshot>({
    progress: 0,
    score: 0,
    stars: 0,
    carrots: 0,
    apples: 0,
    jumpsCleared: 0,
    boostCharge: 0,
    isBoosted: false,
    canBoost: false,
  });

  const completeReportedRef = useRef(false);
  const onRideCompleteRef = useRef(onRideComplete);
  onRideCompleteRef.current = onRideComplete;

  useEffect(() => {
    completeReportedRef.current = false;
    setReward(null);

    const current = saveRef.current;
    const engine = new RideEngine(
      current.selectedBiome,
      current.mode,
      current.pace,
      {
        onHoofbeat: (idx, boosted) => soundEngine.playHoofbeat(idx, boosted),
        onJump: (isDouble) => {
          if (isDouble) soundEngine.playDoubleJump();
          else soundEngine.playJump();
          triggerHaptic('light');
        },
        onCollect: (streak) => {
          soundEngine.playCollect(streak);
        },
        onRainbowGallop: () => {
          soundEngine.playRainbowGallop();
          triggerHaptic('medium');
        },
        onGentleStumble: () => {
          soundEngine.playGentleBoing();
          triggerHaptic('light');
        },
        onSplash: () => {
          soundEngine.playSplash();
        },
        onFirework: () => {
          soundEngine.playFirework();
        },
        onFinish: (summary) => {
          soundEngine.playFanfare();
          triggerHaptic('celebrate');
          if (!completeReportedRef.current) {
            completeReportedRef.current = true;
            onRideCompleteRef.current(summary);
          }
          // Let fireworks sparkle briefly before showing the celebratory rosette card
          window.setTimeout(() => {
            setReward(summary);
          }, 950);
        },
      },
      rideKey,
    );

    engineRef.current = engine;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;

    let rafId = 0;
    let lastTime = performance.now();
    let hudAccumulator = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      engine.step(dt);

      if (canvas && ctx) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(320, Math.round(rect.width));
        const h = Math.max(240, Math.round(rect.height));
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const latest = saveRef.current;
        const shine = latest.horseCare[latest.horseStyle.horseId]?.shine ?? 80;
        renderRidingScene(ctx, w, h, engine, latest.horseStyle, latest.riderStyle, shine);
      }

      hudAccumulator += dt;
      if (hudAccumulator >= 0.08) {
        hudAccumulator = 0;
        setHud({
          progress: engine.progress,
          score: engine.score,
          stars: engine.starsCollected,
          carrots: engine.carrotsCollected,
          apples: engine.applesCollected,
          jumpsCleared: engine.jumpsCleared,
          boostCharge: engine.boostCharge,
          isBoosted: engine.isBoosted,
          canBoost: engine.canActivateBoost,
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [rideKey, save.selectedBiome, save.mode]);

  // Keep engine pace synced if player toggles Trot/Canter mid-ride
  useEffect(() => {
    engineRef.current?.setPace(save.pace);
  }, [save.pace]);

  const handleJump = useCallback(() => {
    soundEngine.unlock();
    engineRef.current?.requestJump();
  }, []);

  const handleBoost = useCallback(() => {
    soundEngine.unlock();
    engineRef.current?.activateRainbowGallop();
  }, []);

  // Desktop keyboard support (Space / Up / W to jump, Right / Shift / Enter for Rainbow Gallop)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        handleJump();
      } else if (e.code === 'ArrowRight' || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Enter') {
        e.preventDefault();
        handleBoost();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleJump, handleBoost]);

  const handleFinishEndless = () => {
    const engine = engineRef.current;
    if (!engine) {
      onExitHome();
      return;
    }
    if (!completeReportedRef.current) {
      completeReportedRef.current = true;
      const summary = engine.buildRewardSummary();
      soundEngine.playFanfare();
      triggerHaptic('celebrate');
      onRideComplete(summary);
      setReward(summary);
    }
  };

  const biome = getBiomeById(save.selectedBiome);

  return (
    <div className="app-shell">
      {/* Tap anywhere on the scenic riding canvas to jump effortlessly! */}
      <canvas
        ref={canvasRef}
        className="fullscreen-canvas"
        onPointerDown={(e) => {
          e.preventDefault();
          handleJump();
        }}
      />

      <div className="ride-hud">
        {/* Top Pastel HUD */}
        <header className="ride-topbar">
          <div className="ride-topbar-group">
            <button
              type="button"
              className="pill-btn"
              onClick={() => {
                soundEngine.playTap();
                if (save.mode === 'endless' && !reward && (hud.score > 0 || hud.jumpsCleared > 0)) {
                  handleFinishEndless();
                } else {
                  onExitHome();
                }
              }}
            >
              {save.mode === 'endless' ? '🏅 Finish Ride' : '🏠 Trails'}
            </button>

            <button
              type="button"
              className="pill-btn"
              onClick={() => {
                soundEngine.playTap();
                onSelectPace(save.pace === 'trot' ? 'canter' : 'trot');
              }}
              aria-label="Switch riding pace"
            >
              {save.pace === 'trot' ? '🌷 Trot' : '✨ Canter'}
            </button>
          </div>

          {save.mode === 'trail' ? (
            <div className="progress-ribbon" aria-label="Trail progress">
              <div
                className="progress-ribbon__fill"
                style={{ width: `${Math.max(4, Math.min(96, hud.progress * 96))}%` }}
              />
              <span
                className="progress-ribbon__horse"
                style={{ left: `${Math.max(6, Math.min(90, hud.progress * 88 + 6))}%` }}
                aria-hidden="true"
              >
                🐎
              </span>
              <span className="progress-ribbon__castle" aria-hidden="true">
                🏰
              </span>
            </div>
          ) : (
            <div className="stat-chip">
              <span>{biome.icon}</span>
              <span>{biome.name}</span>
              <span>•</span>
              <span>✨ {hud.jumpsCleared} Jumps</span>
            </div>
          )}

          <div className="ride-topbar-group">
            <div className="stat-chip" aria-label="Collected treats and stars">
              <span>⭐ {hud.stars}</span>
              <span>🥕 {hud.carrots}</span>
              <span>🍎 {hud.apples}</span>
            </div>

            <button
              type="button"
              className="icon-circle-btn"
              onClick={() => {
                onToggleSound();
                triggerHaptic('light');
              }}
              aria-label={save.soundEnabled ? 'Mute sound' : 'Enable sound'}
            >
              {save.soundEnabled ? '🔊' : '🔇'}
            </button>
          </div>
        </header>

        {/* Giant iPad-First Bottom Thumb Controls */}
        <footer className="ride-controls">
          <button
            type="button"
            className={`boost-thumb-btn ${
              hud.isBoosted
                ? 'boost-thumb-btn--active'
                : hud.canBoost
                  ? 'boost-thumb-btn--ready'
                  : ''
            }`}
            onPointerDown={(e) => {
              e.stopPropagation();
              handleBoost();
            }}
            aria-label="Rainbow Gallop Boost"
          >
            <span style={{ fontWeight: 900, fontSize: 16 }}>
              {hud.isBoosted ? '🌈 Galloping!' : hud.canBoost ? '🌈 TAP GALLOP!' : '🌈 Rainbow'}
            </span>
            <div className="boost-dots" aria-hidden="true">
              {Array.from({ length: PHYSICS.boostChargeRequired }).map((_, idx) => (
                <span
                  key={idx}
                  className={`boost-dot ${
                    hud.isBoosted || idx < hud.boostCharge ? 'boost-dot--filled' : ''
                  }`}
                />
              ))}
            </div>
          </button>

          <button
            type="button"
            className="jump-thumb-btn"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleJump();
            }}
            aria-label="Jump"
          >
            <span className="jump-thumb-btn__icon" aria-hidden="true">
              ⬆️
            </span>
            <span>JUMP!</span>
          </button>
        </footer>
      </div>

      {/* Joyful Royal Finish Celebration Card */}
      {reward && (
        <div className="celebration-backdrop">
          <div className="glass-panel celebration-card">
            <div style={{ fontSize: 42 }} aria-hidden="true">
              🏅✨🏰
            </div>
            <h2 className="subscreen-title">
              {reward.starsAwarded === 3
                ? 'Royal Champion Ride!'
                : reward.starsAwarded === 2
                  ? 'Sparkling Great Ride!'
                  : 'Hooray! You Finished!'}
            </h2>

            <div className="celebration-stars" aria-label={`${reward.starsAwarded} out of 3 stars`}>
              {[1, 2, 3].map((n) => (n <= reward.starsAwarded ? '⭐' : '☆')).join('')}
            </div>

            <p style={{ margin: 0, fontWeight: 700, color: '#5B2C8E' }}>
              {biome.icon} {biome.name} • {reward.jumpsCleared} Lovely Jumps!
            </p>

            <div className="celebration-rewards">
              <span className="stat-chip">🥕 +{Math.max(2, reward.carrotsCollected)} Carrots</span>
              <span className="stat-chip">🍎 +{Math.max(1, reward.applesCollected)} Apples</span>
              <span className="stat-chip">⭐ {reward.starsCollected} Stars</span>
            </div>

            <div className="celebration-actions">
              <button
                type="button"
                className="pill-btn pill-btn--mint"
                onClick={() => {
                  soundEngine.playTap();
                  onGoStable();
                }}
              >
                🥕 Feed &amp; Brush
              </button>

              <button
                type="button"
                className="pill-btn pill-btn--primary"
                onClick={() => {
                  soundEngine.playHappyNeigh();
                  setRideKey((k) => k + 1);
                }}
              >
                🐎 Ride Again
              </button>

              <button
                type="button"
                className="pill-btn"
                onClick={() => {
                  soundEngine.playTap();
                  onExitHome();
                }}
              >
                🗺️ Trails
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
