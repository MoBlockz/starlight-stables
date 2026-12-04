import { useEffect, useRef, useState } from 'react';
import {
  getHorseById,
  HORSE_ACCESSORIES,
  HORSES,
  MANE_STYLES,
  RIDER_HAIR,
  RIDER_OUTFITS,
  RIDER_SKINS,
  TACK_THEMES,
} from '../game/catalog';
import { createShowcase3D, type Showcase3DHandle } from '../game3d/showcaseScene';
import { soundEngine } from '../audio/soundEngine';
import { triggerHaptic } from '../platform/ipad';
import type { HorseStyleConfig, RiderStyleConfig, SaveState } from '../state/saveStore';

interface BoutiqueScreenProps {
  save: SaveState;
  onUpdateHorseStyle: (patch: Partial<HorseStyleConfig>) => void;
  onUpdateRiderStyle: (patch: Partial<RiderStyleConfig>) => void;
  onGoRide: () => void;
  onExitHome: () => void;
}

type BoutiqueTab = 'horse' | 'mane' | 'tack' | 'outfit' | 'rider';

export function BoutiqueScreen({
  save,
  onUpdateHorseStyle,
  onUpdateRiderStyle,
  onGoRide,
  onExitHome,
}: BoutiqueScreenProps) {
  const [tab, setTab] = useState<BoutiqueTab>('horse');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<Showcase3DHandle | null>(null);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = createShowcase3D(canvas, 'boutique', save.horseStyle, save.riderStyle);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    stageRef.current?.updateStyle(save.horseStyle, save.riderStyle);
  }, [save.horseStyle, save.riderStyle]);

  const triggerDressUpSparkle = () => {
    soundEngine.playSparkle();
    triggerHaptic('light');
    stageRef.current?.triggerSparkleBurst();
  };

  const currentHorse = getHorseById(save.horseStyle.horseId);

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

        <h1 className="subscreen-title">👑 3D Royal Dress-Up Boutique</h1>

        <button
          type="button"
          className="pill-btn pill-btn--primary"
          onClick={() => {
            soundEngine.playHappyNeigh();
            onGoRide();
          }}
        >
          🐎 Ride 3D!
        </button>
      </header>

      <div className="boutique-grid">
        {/* Live 360° Spinnable 3D Preview Stage */}
        <div className="glass-panel boutique-stage">
          <canvas
            ref={canvasRef}
            className="fullscreen-canvas"
            style={{ cursor: 'grab' }}
            onPointerDown={(e) => {
              draggingRef.current = true;
              lastXRef.current = e.clientX;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!draggingRef.current) return;
              const dx = e.clientX - lastXRef.current;
              lastXRef.current = e.clientX;
              stageRef.current?.spinBy(dx * 0.012);
            }}
            onPointerUp={() => {
              draggingRef.current = false;
            }}
            onPointerCancel={() => {
              draggingRef.current = false;
            }}
          />
          <div className="boutique-stage__label">
            <strong style={{ fontSize: 18, color: '#5B2C8E' }}>{currentHorse.name}</strong>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#C84B9E' }}>
              {currentHorse.tagline} • Drag to spin 360° 🔄
            </div>
          </div>
        </div>

        {/* Swatch Customizer */}
        <div className="glass-panel boutique-panel">
          <div className="boutique-tabs" role="tablist">
            {(
              [
                ['horse', '🐴 Horse'],
                ['mane', '🌈 Mane'],
                ['tack', '🎀 Tack & Magic'],
                ['outfit', '👑 Outfit'],
                ['rider', '💛 Rider'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={`pill-btn ${tab === id ? 'pill-btn--active' : ''}`}
                style={{ minHeight: 46, padding: '8px 14px', fontSize: 14 }}
                onClick={() => {
                  soundEngine.playTap();
                  setTab(id);
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="boutique-options">
            {tab === 'horse' &&
              HORSES.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  className={`swatch-card ${
                    save.horseStyle.horseId === h.id ? 'swatch-card--selected' : ''
                  }`}
                  onClick={() => {
                    onUpdateHorseStyle({
                      horseId: h.id,
                      maneId: h.defaultMane,
                      accessoryId: h.defaultAccessory,
                    });
                    triggerDressUpSparkle();
                  }}
                >
                  <span className="swatch-circle-lg" style={{ background: h.coat }} />
                  <span>{h.name}</span>
                </button>
              ))}

            {tab === 'mane' &&
              MANE_STYLES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`swatch-card ${
                    save.horseStyle.maneId === m.id ? 'swatch-card--selected' : ''
                  }`}
                  onClick={() => {
                    onUpdateHorseStyle({ maneId: m.id });
                    triggerDressUpSparkle();
                  }}
                >
                  <span
                    className="swatch-circle-lg"
                    style={{
                      background: m.isRainbow
                        ? 'linear-gradient(135deg, #F279B8, #FFE57F, #8CE0A8, #9DD7FF, #C9A4F7)'
                        : `linear-gradient(135deg, ${m.primary}, ${m.secondary})`,
                    }}
                  />
                  <span>{m.name}</span>
                </button>
              ))}

            {tab === 'tack' && (
              <>
                {TACK_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`swatch-card ${
                      save.horseStyle.tackId === t.id ? 'swatch-card--selected' : ''
                    }`}
                    onClick={() => {
                      onUpdateHorseStyle({ tackId: t.id });
                      triggerDressUpSparkle();
                    }}
                  >
                    <span
                      className="swatch-circle-lg"
                      style={{
                        background: `linear-gradient(135deg, ${t.blanket} 55%, ${t.blanketTrim} 55%)`,
                      }}
                    />
                    <span>{t.name}</span>
                  </button>
                ))}
                {HORSE_ACCESSORIES.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    className={`swatch-card ${
                      save.horseStyle.accessoryId === acc.id ? 'swatch-card--selected' : ''
                    }`}
                    onClick={() => {
                      onUpdateHorseStyle({ accessoryId: acc.id });
                      triggerDressUpSparkle();
                    }}
                  >
                    <span style={{ fontSize: 30 }}>{acc.icon}</span>
                    <span>{acc.name}</span>
                  </button>
                ))}
              </>
            )}

            {tab === 'outfit' &&
              RIDER_OUTFITS.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  className={`swatch-card ${
                    save.riderStyle.outfitId === o.id ? 'swatch-card--selected' : ''
                  }`}
                  onClick={() => {
                    onUpdateRiderStyle({ outfitId: o.id });
                    triggerDressUpSparkle();
                  }}
                >
                  <span style={{ fontSize: 30 }}>{o.icon}</span>
                  <span>{o.name}</span>
                </button>
              ))}

            {tab === 'rider' && (
              <>
                {RIDER_SKINS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`swatch-card ${
                      save.riderStyle.skinId === s.id ? 'swatch-card--selected' : ''
                    }`}
                    onClick={() => {
                      onUpdateRiderStyle({ skinId: s.id });
                      triggerDressUpSparkle();
                    }}
                  >
                    <span className="swatch-circle-lg" style={{ background: s.color }} />
                    <span>{s.name}</span>
                  </button>
                ))}
                {RIDER_HAIR.map((hair) => (
                  <button
                    key={hair.id}
                    type="button"
                    className={`swatch-card ${
                      save.riderStyle.hairId === hair.id ? 'swatch-card--selected' : ''
                    }`}
                    onClick={() => {
                      onUpdateRiderStyle({ hairId: hair.id });
                      triggerDressUpSparkle();
                    }}
                  >
                    <span className="swatch-circle-lg" style={{ background: hair.color }} />
                    <span>{hair.name} Hair</span>
                  </button>
                ))}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
