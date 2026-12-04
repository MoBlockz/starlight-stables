import { useCallback, useEffect, useRef, useState } from 'react';
import { getBiomeById, type RideMode, type RidePace } from '../game/catalog';
import { createWorldScene3D, type WorldScene3DHandle } from '../game3d/worldScene';
import { WORLD_3D } from '../game3d/worldLayout';
import { WorldSim3D, type ControlInput3D } from '../game3d/worldSim';
import { soundEngine } from '../audio/soundEngine';
import { triggerHaptic } from '../platform/ipad';
import type { RideRewardSummary, SaveState } from '../state/saveStore';
import { MiniMap } from './MiniMap';

interface RideScreenProps {
  save: SaveState;
  onSelectPace: (pace: RidePace) => void;
  onSelectMode: (mode: RideMode) => void;
  onToggleSound: () => void;
  onRideComplete: (summary: RideRewardSummary) => void;
  onExitHome: () => void;
  onGoStable: () => void;
}

interface Hud3DSnapshot {
  x: number;
  z: number;
  heading: number;
  score: number;
  stars: number;
  carrots: number;
  apples: number;
  jumpsCleared: number;
  lapsCompleted: number;
  jumpShowCompleted: number;
  boostCharge: number;
  isBoosted: boolean;
  canBoost: boolean;
  nearStablePad: boolean;
  nearFireworksPad: boolean;
  toastText: string | null;
  guideTarget: { x: number; z: number } | null;
}

export function RideScreen({
  save,
  onSelectPace,
  onSelectMode,
  onToggleSound,
  onRideComplete,
  onExitHome,
  onGoStable,
}: RideScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<WorldSim3D | null>(null);
  const sceneRef = useRef<WorldScene3DHandle | null>(null);

  const keysRef = useRef<Set<string>>(new Set());
  const stickRef = useRef<{ x: number; y: number; active: boolean; pointerId: number | null }>({
    x: 0,
    y: 0,
    active: false,
    pointerId: null,
  });
  const [stickVisual, setStickVisual] = useState({ x: 0, y: 0, active: false });
  const [wideCam, setWideCam] = useState(false);
  const [reward, setReward] = useState<RideRewardSummary | null>(null);
  const [simVersion, setSimVersion] = useState(0);

  const saveRef = useRef(save);
  saveRef.current = save;
  const onRideCompleteRef = useRef(onRideComplete);
  onRideCompleteRef.current = onRideComplete;

  const [hud, setHud] = useState<Hud3DSnapshot>({
    x: 0,
    z: WORLD_3D.trackRz,
    heading: Math.PI * 0.5,
    score: 0,
    stars: 0,
    carrots: 0,
    apples: 0,
    jumpsCleared: 0,
    lapsCompleted: 0,
    jumpShowCompleted: 0,
    boostCharge: 0,
    isBoosted: false,
    canBoost: false,
    nearStablePad: false,
    nearFireworksPad: false,
    toastText: null,
    guideTarget: null,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setReward(null);

    const current = saveRef.current;
    const sim = new WorldSim3D(current.selectedBiome, current.mode, current.pace, {
      onHoofbeat: (step, boosted) => soundEngine.playHoofbeat(step, boosted),
      onJump: (isDouble) => {
        if (isDouble) soundEngine.playDoubleJump();
        else soundEngine.playJump();
        triggerHaptic('light');
      },
      onCollect: (streak) => soundEngine.playCollect(streak),
      onRainbowGallop: () => {
        soundEngine.playRainbowGallop();
        triggerHaptic('medium');
      },
      onGentleStumble: () => {
        soundEngine.playGentleBoing();
        triggerHaptic('light');
      },
      onSplash: () => soundEngine.playSplash(),
      onSayHi: () => {
        soundEngine.playHappyNeigh();
        triggerHaptic('light');
      },
      onFirework: () => {
        soundEngine.playFirework();
        triggerHaptic('medium');
      },
      onLapComplete: () => {
        soundEngine.playFanfare();
        triggerHaptic('celebrate');
      },
      onActivityWin: (summary) => {
        soundEngine.playFanfare();
        triggerHaptic('celebrate');
        onRideCompleteRef.current(summary);
        window.setTimeout(() => setReward(summary), 900);
      },
    });
    simRef.current = sim;

    const world3d = createWorldScene3D(canvas, sim, current.horseStyle, current.riderStyle);
    sceneRef.current = world3d;

    const resizeNow = () => {
      const rect = canvas.getBoundingClientRect();
      world3d.resize(rect.width, rect.height);
    };
    resizeNow();
    window.addEventListener('resize', resizeNow);

    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const keys = keysRef.current;
      const forwardKey = keys.has('KeyW') || keys.has('ArrowUp');
      const backKey = keys.has('KeyS') || keys.has('ArrowDown');
      const leftKey = keys.has('KeyA') || keys.has('ArrowLeft');
      const rightKey = keys.has('KeyD') || keys.has('ArrowRight');
      const sprintKey = keys.has('ShiftLeft') || keys.has('ShiftRight');

      const input: ControlInput3D = {
        throttle: (forwardKey ? 1 : 0) - (backKey ? 1 : 0),
        steer: (rightKey ? 1 : 0) - (leftKey ? 1 : 0),
        stickX: stickRef.current.active ? stickRef.current.x : 0,
        stickY: stickRef.current.active ? stickRef.current.y : 0,
        sprint: sprintKey,
      };

      sim.step(dt, input, world3d.cameraYaw);
      world3d.syncAndRender(sim, dt);

      hudTimer += dt;
      if (hudTimer >= 0.08) {
        hudTimer = 0;
        setHud({
          x: sim.x,
          z: sim.z,
          heading: sim.heading,
          score: sim.score,
          stars: sim.starsCollected,
          carrots: sim.carrotsCollected,
          apples: sim.applesCollected,
          jumpsCleared: sim.jumpsCleared,
          lapsCompleted: sim.lapsCompleted,
          jumpShowCompleted: sim.jumpShowCompleted,
          boostCharge: sim.boostCharge,
          isBoosted: sim.isBoosted,
          canBoost: sim.canActivateBoost,
          nearStablePad: sim.nearStablePad,
          nearFireworksPad: sim.nearFireworksPad,
          toastText: sim.toast ? sim.toast.text : null,
          guideTarget: sim.activeGuideTarget,
        });
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resizeNow);
      world3d.dispose();
      sceneRef.current = null;
      simRef.current = null;
    };
  }, [save.selectedBiome, simVersion]);

  useEffect(() => {
    simRef.current?.setPace(save.pace);
  }, [save.pace]);

  useEffect(() => {
    if (simRef.current && simRef.current.mode !== save.mode) {
      simRef.current.setMode(save.mode);
    }
  }, [save.mode]);

  useEffect(() => {
    sceneRef.current?.setCameraMode(wideCam);
  }, [wideCam]);

  const handleJump = useCallback(() => {
    soundEngine.unlock();
    simRef.current?.requestJump();
  }, []);

  const handleBoost = useCallback(() => {
    soundEngine.unlock();
    simRef.current?.activateRainbowGallop();
  }, []);

  const handleSayHi = useCallback(() => {
    soundEngine.unlock();
    simRef.current?.triggerSayHi();
  }, []);

  // Desktop keyboard controls (WASD / Arrows steer & run, Space jumps, E/Enter Rainbow Gallop, H Say Hi)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current.add(e.code);
      if (e.repeat) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleJump();
      } else if (e.code === 'KeyE' || e.code === 'Enter') {
        e.preventDefault();
        handleBoost();
      } else if (e.code === 'KeyH' || e.code === 'KeyF') {
        e.preventDefault();
        handleSayHi();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleJump, handleBoost, handleSayHi]);

  // Smooth 360° Virtual Thumbstick handler (works seamlessly on iPad touch AND mouse drag!)
  const updateJoystickFromPointer = (el: HTMLDivElement, clientX: number, clientY: number) => {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const nx = dist > 0.001 ? (dx / dist) * (clamped / maxR) : 0;
    const ny = dist > 0.001 ? (dy / dist) * (clamped / maxR) : 0;
    stickRef.current.x = nx;
    stickRef.current.y = ny;
    setStickVisual({ x: nx * maxR, y: ny * maxR, active: true });
  };

  const releaseJoystick = () => {
    stickRef.current = { x: 0, y: 0, active: false, pointerId: null };
    setStickVisual({ x: 0, y: 0, active: false });
  };

  const handleSaveAndExit = (goToStable: boolean) => {
    const sim = simRef.current;
    if (sim && (sim.score > 0 || sim.carrotsCollected > 0 || sim.applesCollected > 0 || sim.starsCollected > 0)) {
      onRideComplete(sim.buildRewardSummary());
    }
    if (goToStable) onGoStable();
    else onExitHome();
  };

  const biome = getBiomeById(save.selectedBiome);

  return (
    <div className="app-shell">
      <canvas ref={canvasRef} className="fullscreen-canvas" />

      <div className="ride-hud">
        {/* Top Interactive Bar */}
        <header className="ride-topbar">
          <div className="ride-topbar-group" style={{ flexWrap: 'wrap' }}>
            <button
              type="button"
              className="pill-btn"
              onClick={() => {
                soundEngine.playTap();
                handleSaveAndExit(false);
              }}
            >
              🏠 Home
            </button>

            {/* Instant 3D Activity Switcher */}
            <div className="toggle-group" role="group" aria-label="3D riding activity">
              <button
                type="button"
                className={`toggle-pill ${save.mode === 'race' ? 'toggle-pill--active' : ''}`}
                onClick={() => {
                  soundEngine.playTap();
                  onSelectMode('race');
                }}
              >
                🏁 Track ({hud.lapsCompleted}/{WORLD_3D.raceTotalLaps})
              </button>
              <button
                type="button"
                className={`toggle-pill ${save.mode === 'jumping' ? 'toggle-pill--active' : ''}`}
                onClick={() => {
                  soundEngine.playTap();
                  onSelectMode('jumping');
                }}
              >
                ⭐ Arena ({hud.jumpShowCompleted}/{WORLD_3D.jumpShowTarget})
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
          </div>

          <div className="ride-topbar-group">
            <div className="stat-chip">
              <span>⭐ {hud.stars}</span>
              <span>🥕 {hud.carrots}</span>
              <span>🍎 {hud.apples}</span>
            </div>

            <button
              type="button"
              className="pill-btn"
              style={{ minHeight: 46, padding: '6px 14px', fontSize: 14 }}
              onClick={() => {
                soundEngine.playTap();
                onSelectPace(save.pace === 'trot' ? 'canter' : 'trot');
              }}
            >
              {save.pace === 'trot' ? '🌷 Trot' : '✨ Canter'}
            </button>

            <button
              type="button"
              className="icon-circle-btn"
              style={{ width: 46, height: 46, fontSize: 20 }}
              onClick={() => {
                soundEngine.playTap();
                setWideCam((v) => !v);
              }}
              aria-label="Toggle camera angle"
              title="Toggle Follow / Wide Camera"
            >
              🎥
            </button>

            <button
              type="button"
              className="icon-circle-btn"
              style={{ width: 46, height: 46, fontSize: 20 }}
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

        {/* Center Floating Toast + Interactive Landmark Prompts + Mini-Map */}
        <div className="ride-middle-layer">
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            {hud.toastText && <div className="toast-banner-3d">{hud.toastText}</div>}

            {hud.nearStablePad && (
              <button
                type="button"
                className="pill-btn pill-btn--mint landmark-prompt-btn"
                onClick={() => {
                  soundEngine.playHappyNeigh();
                  handleSaveAndExit(true);
                }}
              >
                🥕 Enter Royal Stable!
              </button>
            )}

            {hud.nearFireworksPad && (
              <button
                type="button"
                className="pill-btn pill-btn--gold landmark-prompt-btn"
                onClick={() => simRef.current?.launchCastleFireworks()}
              >
                🎆 Launch Castle Fireworks!
              </button>
            )}
          </div>

          {simRef.current && (
            <MiniMap
              layout={simRef.current.layout}
              horseX={hud.x}
              horseZ={hud.z}
              horseHeading={hud.heading}
              guideTarget={hud.guideTarget}
            />
          )}
        </div>

        {/* Bottom iPad-First 3D Steering Joystick + Action Buttons */}
        <footer className="ride-controls-3d">
          {/* Left Thumb: Smooth 360° Virtual Riding Joystick */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <div
              className={`joystick-base ${stickVisual.active ? 'joystick-base--active' : ''}`}
              onPointerDown={(e) => {
                e.preventDefault();
                soundEngine.unlock();
                stickRef.current.active = true;
                stickRef.current.pointerId = e.pointerId;
                e.currentTarget.setPointerCapture(e.pointerId);
                updateJoystickFromPointer(e.currentTarget, e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (!stickRef.current.active || stickRef.current.pointerId !== e.pointerId) return;
                updateJoystickFromPointer(e.currentTarget, e.clientX, e.clientY);
              }}
              onPointerUp={releaseJoystick}
              onPointerCancel={releaseJoystick}
              aria-label="Steer your horse"
            >
              <span className="joystick-arrows" aria-hidden="true">
                ▲
              </span>
              <div
                className="joystick-knob"
                style={{
                  transform: `translate(${stickVisual.x}px, ${stickVisual.y}px)`,
                }}
              >
                🐎
              </div>
            </div>
            <span className="controls-hint-chip">Drag Stick or WASD / Arrows</span>
          </div>

          {/* Right Thumb Cluster: Say Hi + Rainbow Gallop + Giant Jump! */}
          <div className="right-action-cluster">
            <button
              type="button"
              className="say-hi-btn"
              onPointerDown={(e) => {
                e.preventDefault();
                handleSayHi();
              }}
              aria-label="Say hi and neigh"
            >
              <span style={{ fontSize: 26 }}>💖</span>
              <span>Say Hi!</span>
            </button>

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
                e.preventDefault();
                handleBoost();
              }}
              aria-label="Rainbow Gallop Boost"
            >
              <span style={{ fontWeight: 900, fontSize: 15 }}>
                {hud.isBoosted ? '🌈 Galloping!' : hud.canBoost ? '🌈 TAP GALLOP!' : '🌈 Rainbow'}
              </span>
              <div className="boost-dots" aria-hidden="true">
                {Array.from({ length: WORLD_3D.boostChargeRequired }).map((_, idx) => (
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
                handleJump();
              }}
              aria-label="Jump"
            >
              <span className="jump-thumb-btn__icon" aria-hidden="true">
                ⬆️
              </span>
              <span>JUMP!</span>
            </button>
          </div>
        </footer>
      </div>

      {/* Royal Champion Celebration Card */}
      {reward && (
        <div className="celebration-backdrop">
          <div className="glass-panel celebration-card">
            <div style={{ fontSize: 44 }} aria-hidden="true">
              🏆✨🏰
            </div>
            <h2 className="subscreen-title">
              {save.mode === 'race'
                ? 'Royal Track Champion!'
                : save.mode === 'jumping'
                  ? 'Show-Jumping Champion!'
                  : 'Sparkling Valley Ride!'}
            </h2>
            <div className="celebration-stars" aria-label={`${reward.starsAwarded} out of 3 stars`}>
              {[1, 2, 3].map((n) => (n <= reward.starsAwarded ? '⭐' : '☆')).join('')}
            </div>
            <p style={{ margin: 0, fontWeight: 700, color: '#5B2C8E' }}>
              {biome.icon} {biome.name} • {reward.jumpsCleared} Jumps • {reward.starsCollected} Stars
            </p>
            <div className="celebration-rewards">
              <span className="stat-chip">🥕 +{Math.max(2, reward.carrotsCollected)} Carrots</span>
              <span className="stat-chip">🍎 +{Math.max(1, reward.applesCollected)} Apples</span>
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
                  setReward(null);
                  setSimVersion((v) => v + 1);
                }}
              >
                🐎 Keep Riding!
              </button>
              <button
                type="button"
                className="pill-btn"
                onClick={() => {
                  soundEngine.playTap();
                  onExitHome();
                }}
              >
                🗺️ Biomes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
