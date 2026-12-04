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
import { drawHorseAndRider, drawTinyStar } from '../game/drawHorse';
import { PALETTE, RAINBOW_RIBBON_COLORS } from '../game/palette';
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

interface PoofSparkle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
}

export function BoutiqueScreen({
  save,
  onUpdateHorseStyle,
  onUpdateRiderStyle,
  onGoRide,
  onExitHome,
}: BoutiqueScreenProps) {
  const [tab, setTab] = useState<BoutiqueTab>('horse');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;
  const poofsRef = useRef<PoofSparkle[]>([]);

  const triggerDressUpSparkle = () => {
    soundEngine.playSparkle();
    triggerHaptic('light');
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = rect.width * 0.5;
    const cy = rect.height * 0.52;
    for (let i = 0; i < 16; i++) {
      const angle = (Math.PI * 2 * i) / 16;
      const spd = 70 + Math.random() * 90;
      poofsRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 6 + Math.random() * 5,
        color: RAINBOW_RIBBON_COLORS[i % RAINBOW_RIBBON_COLORS.length],
        life: 0,
      });
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    const start = lastTime;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const elapsed = (now - start) / 1000;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(260, Math.round(rect.width));
      const h = Math.max(210, Math.round(rect.height));
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Dreamy boutique backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#EFE4FF');
      bg.addColorStop(0.6, '#FFE8F4');
      bg.addColorStop(1, '#FFF6E8');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Floating twinkling background stars
      for (let i = 0; i < 10; i++) {
        const sx = ((i * 73 + 30) % (w - 40)) + 20;
        const sy = 26 + ((i * 41) % Math.max(80, h * 0.45));
        const r = 3 + Math.sin(elapsed * 3 + i) * 1.5;
        drawTinyStar(ctx, sx, sy, Math.max(1.5, r), PALETTE.goldBright);
      }

      // Pastel pedestal rug
      const groundY = Math.round(h * 0.72);
      ctx.fillStyle = PALETTE.lavenderSoft;
      ctx.strokeStyle = PALETTE.purpleBright;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, groundY + 6, Math.min(w * 0.38, 140), 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const scale = Math.max(1.0, Math.min(1.6, Math.min(w / 320, h / 250)));
      const latest = saveRef.current;
      drawHorseAndRider(ctx, {
        x: w * 0.5,
        y: groundY,
        scale,
        gaitPhase: elapsed * 2.2,
        isMoving: false,
        showRider: true,
        mood: 'happy',
        time: elapsed,
        shineLevel: 95,
        horseStyle: latest.horseStyle,
        riderStyle: latest.riderStyle,
      });

      // Dress-up sparkle poof
      for (const p of poofsRef.current) {
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const alpha = Math.max(0, 1 - p.life / 0.65);
        ctx.save();
        ctx.globalAlpha = alpha;
        drawTinyStar(ctx, p.x, p.y, p.size, p.color);
        ctx.restore();
      }
      poofsRef.current = poofsRef.current.filter((p) => p.life < 0.65);

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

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

        <h1 className="subscreen-title">👑 Royal Dress-Up Boutique</h1>

        <button
          type="button"
          className="pill-btn pill-btn--primary"
          onClick={() => {
            soundEngine.playHappyNeigh();
            onGoRide();
          }}
        >
          🐎 Ride!
        </button>
      </header>

      <div className="boutique-grid">
        {/* Live Preview Stage */}
        <div className="glass-panel boutique-stage">
          <canvas ref={canvasRef} className="fullscreen-canvas" />
          <div className="boutique-stage__label">
            <strong style={{ fontSize: 18, color: '#5B2C8E' }}>{currentHorse.name}</strong>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#C84B9E' }}>
              {currentHorse.tagline}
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
