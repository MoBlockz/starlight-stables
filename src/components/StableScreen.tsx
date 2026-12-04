import { useEffect, useRef, useState } from 'react';
import {
  getHorseById,
  HORSES,
  TREATS,
  type HorseId,
  type TreatDefinition,
} from '../game/catalog';
import { drawHeart, drawHorseAndRider, drawTinyStar, type HorseMood } from '../game/drawHorse';
import { PALETTE } from '../game/palette';
import { soundEngine } from '../audio/soundEngine';
import { triggerHaptic } from '../platform/ipad';
import type { SaveState } from '../state/saveStore';

interface StableScreenProps {
  save: SaveState;
  onSelectHorse: (horseId: HorseId) => void;
  onBrush: () => void;
  onPet: () => void;
  onFeed: (treat: TreatDefinition) => void;
  onGoRide: () => void;
  onGoBoutique: () => void;
  onExitHome: () => void;
}

type CareTool = 'brush' | 'pet';

interface StableSparkle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  shape: 'heart' | 'star' | 'bubble';
  life: number;
  maxLife: number;
}

interface DustSpeck {
  rx: number; // relative to horse center
  ry: number;
  cleaned: boolean;
}

interface FlyingTreat {
  icon: string;
  progress: number;
}

export function StableScreen({
  save,
  onSelectHorse,
  onBrush,
  onPet,
  onFeed,
  onGoRide,
  onGoBoutique,
  onExitHome,
}: StableScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<CareTool>('brush');
  const [cheerMsg, setCheerMsg] = useState<string>('Brush or pet your horse, or share a treat!');

  const saveRef = useRef(save);
  saveRef.current = save;
  const toolRef = useRef(tool);
  toolRef.current = tool;

  const isDraggingRef = useRef(false);
  const pointerPosRef = useRef<{ x: number; y: number } | null>(null);
  const moodRef = useRef<{ mood: HorseMood; until: number }>({ mood: 'happy', until: 0 });
  const sparklesRef = useRef<StableSparkle[]>([]);
  const dustRef = useRef<DustSpeck[]>(createDustSpecks());
  const flyingTreatRef = useRef<FlyingTreat | null>(null);
  const careCooldownRef = useRef(0);

  // Refresh cozy dust specks gently whenever switching horses if shine < 95
  useEffect(() => {
    const shine = saveRef.current.horseCare[save.horseStyle.horseId]?.shine ?? 80;
    dustRef.current = shine < 96 ? createDustSpecks() : [];
  }, [save.horseStyle.horseId]);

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
      const w = Math.max(320, Math.round(rect.width));
      const h = Math.max(260, Math.round(rect.height));
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const floorY = Math.round(h * 0.78);
      const horseX = Math.round(w * 0.5);
      const scale = Math.max(1.25, Math.min(2.0, Math.min(w / 460, h / 320)));

      drawRoyalBarnBackdrop(ctx, w, h, floorY, elapsed);

      const current = saveRef.current;
      const care = current.horseCare[current.horseStyle.horseId] ?? {
        bond: 40,
        shine: 80,
        treatsEaten: 0,
      };
      const activeMood: HorseMood = now < moodRef.current.until ? moodRef.current.mood : 'happy';

      // Subtle look toward pointer
      let lookAngle = 0;
      if (pointerPosRef.current) {
        lookAngle = Math.max(-0.14, Math.min(0.14, (pointerPosRef.current.y - (floorY - 120 * scale)) / 650));
      }

      // Soft barn floor shadow
      ctx.fillStyle = 'rgba(59, 38, 79, 0.16)';
      ctx.beginPath();
      ctx.ellipse(horseX, floorY + 6, 78 * scale * 0.65, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      drawHorseAndRider(ctx, {
        x: horseX,
        y: floorY,
        scale,
        gaitPhase: 0,
        airborne: false,
        isMoving: false,
        rainbowBoost: care.bond >= 95,
        showRider: false,
        mood: activeMood,
        time: elapsed,
        shineLevel: care.shine,
        lookAngle,
        horseStyle: current.horseStyle,
        riderStyle: current.riderStyle,
      });

      // Draw gentle pastel hay/blossom specks to brush away!
      for (const speck of dustRef.current) {
        if (speck.cleaned) continue;
        const sx = horseX + speck.rx * scale;
        const sy = floorY + speck.ry * scale;
        ctx.fillStyle = PALETTE.woodWarm;
        ctx.beginPath();
        ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.cottonPink;
        ctx.beginPath();
        ctx.arc(sx + 4, sy - 2, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Animated flying treat heading to the horse's nose!
      if (flyingTreatRef.current) {
        flyingTreatRef.current.progress += dt * 2.1;
        const t = Math.min(1, flyingTreatRef.current.progress);
        const startX = w * 0.72;
        const startY = h * 0.86;
        const targetX = horseX + 68 * scale;
        const targetY = floorY - 96 * scale;
        const tx = startX + (targetX - startX) * t;
        const ty = startY + (targetY - startY) * t - Math.sin(t * Math.PI) * 90;

        ctx.font = '40px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(flyingTreatRef.current.icon, tx, ty);

        if (t >= 1) {
          flyingTreatRef.current = null;
          moodRef.current = { mood: 'munching', until: performance.now() + 1400 };
          soundEngine.playCrunch();
          spawnStableSparkles(sparklesRef.current, targetX, targetY, 12, 'heart');
        }
      }

      // Draw interactive brush/heart cursor while rubbing on horse
      if (isDraggingRef.current && pointerPosRef.current) {
        ctx.font = '34px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          toolRef.current === 'brush' ? '🪥' : '💖',
          pointerPosRef.current.x,
          pointerPosRef.current.y - 8,
        );
      }

      // Update & draw sparkles/hearts/bubbles
      for (const s of sparklesRef.current) {
        s.life += dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        const alpha = Math.max(0, 1 - s.life / s.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (s.shape === 'heart') {
          drawHeart(ctx, s.x, s.y, s.size, s.color);
        } else if (s.shape === 'star') {
          drawTinyStar(ctx, s.x, s.y, s.size, s.color);
        } else {
          ctx.strokeStyle = PALETTE.sparkleWhite;
          ctx.fillStyle = 'rgba(201, 164, 247, 0.45)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
      sparklesRef.current = sparklesRef.current.filter((s) => s.life < s.maxLife);

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const interactAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    pointerPosRef.current = { x: px, y: py };

    const w = rect.width;
    const h = rect.height;
    const floorY = Math.round(h * 0.78);
    const horseX = Math.round(w * 0.5);
    const scale = Math.max(1.25, Math.min(2.0, Math.min(w / 460, h / 320)));

    // Generous cozy hit area covering horse torso, neck & head
    const dx = Math.abs(px - (horseX + 12 * scale));
    const dy = Math.abs(py - (floorY - 68 * scale));
    if (dx > 88 * scale || dy > 66 * scale) return;

    const now = performance.now();
    moodRef.current = { mood: 'bliss', until: now + 900 };

    if (toolRef.current === 'brush') {
      soundEngine.playBrush();
      spawnStableSparkles(sparklesRef.current, px, py, 2, 'bubble');
      for (const speck of dustRef.current) {
        if (speck.cleaned) continue;
        const sx = horseX + speck.rx * scale;
        const sy = floorY + speck.ry * scale;
        if (Math.hypot(px - sx, py - sy) < 38) {
          speck.cleaned = true;
          spawnStableSparkles(sparklesRef.current, sx, sy, 6, 'star');
        }
      }
      if (now - careCooldownRef.current > 420) {
        careCooldownRef.current = now;
        onBrush();
        setCheerMsg(`✨ ${getHorseById(save.horseStyle.horseId).name}'s coat is glowing!`);
      }
    } else {
      soundEngine.playSparkle();
      spawnStableSparkles(sparklesRef.current, px, py, 3, 'heart');
      if (now - careCooldownRef.current > 480) {
        careCooldownRef.current = now;
        onPet();
        triggerHaptic('light');
        setCheerMsg(`💖 ${getHorseById(save.horseStyle.horseId).name} loves gentle pets!`);
      }
    }
  };

  const handleFeedTreat = (treat: TreatDefinition) => {
    soundEngine.unlock();
    if (save.treats[treat.id] <= 0) return;
    flyingTreatRef.current = { icon: treat.icon, progress: 0 };
    onFeed(treat);
    triggerHaptic('light');
    setCheerMsg(`${treat.icon} Yum! ${getHorseById(save.horseStyle.horseId).name} loved the ${treat.name}!`);
  };

  const horse = getHorseById(save.horseStyle.horseId);
  const care = save.horseCare[save.horseStyle.horseId] ?? { bond: 40, shine: 80, treatsEaten: 0 };
  const heartsFull = Math.max(1, Math.min(5, Math.round(care.bond / 20)));

  return (
    <div className="app-shell">
      <canvas
        ref={canvasRef}
        className="fullscreen-canvas"
        onPointerDown={(e) => {
          soundEngine.unlock();
          isDraggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          interactAt(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!isDraggingRef.current) return;
          interactAt(e.clientX, e.clientY);
        }}
        onPointerUp={() => {
          isDraggingRef.current = false;
        }}
        onPointerCancel={() => {
          isDraggingRef.current = false;
        }}
      />

      <div className="stable-overlay">
        {/* Top Bar: Back + 6 Stall Switcher + Bond/Shine Meters */}
        <header className="stable-top">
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

          <div className="stall-switcher" role="tablist" aria-label="Choose a horse in the stable">
            {HORSES.map((h) => {
              const active = h.id === save.horseStyle.horseId;
              return (
                <button
                  key={h.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`stall-chip ${active ? 'stall-chip--active' : ''}`}
                  onClick={() => {
                    soundEngine.playHappyNeigh();
                    triggerHaptic('light');
                    onSelectHorse(h.id);
                    setCheerMsg(`🐴 Hello ${h.name}! Ready for brushes & treats!`);
                  }}
                >
                  <span className="swatch-dot" style={{ background: h.coat }} />
                  <span>{h.name}</span>
                </button>
              );
            })}
          </div>

          <div className="glass-panel stable-meters">
            <div>
              <div style={{ fontSize: 12, fontWeight: 900, color: '#C84B9E' }}>
                {'💖'.repeat(heartsFull)}
                {'🤍'.repeat(5 - heartsFull)}
              </div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#5B2C8E' }}>
                {horse.name}&apos;s Bond
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#5B2C8E', marginBottom: 3 }}>
                ✨ Coat Shine
              </div>
              <div className="meter-bar">
                <div
                  className="meter-bar__fill"
                  style={{
                    width: `${care.shine}%`,
                    background: 'linear-gradient(90deg, #F9B4D8 0%, #FFE57F 100%)',
                  }}
                />
              </div>
            </div>
          </div>
        </header>

        {/* Bottom Care Dock */}
        <footer className="glass-panel stable-dock">
          <div className="stable-tools">
            <button
              type="button"
              className={`pill-btn ${tool === 'brush' ? 'pill-btn--active' : ''}`}
              onClick={() => {
                soundEngine.playTap();
                setTool('brush');
                setCheerMsg(`🪥 Rub gently over ${horse.name} to brush & sparkle!`);
              }}
            >
              🪥 Brush
            </button>
            <button
              type="button"
              className={`pill-btn ${tool === 'pet' ? 'pill-btn--active' : ''}`}
              onClick={() => {
                soundEngine.playTap();
                setTool('pet');
                setCheerMsg(`💖 Rub ${horse.name}'s nose & neck for happy hearts!`);
              }}
            >
              💖 Pet
            </button>
            <span style={{ fontWeight: 800, fontSize: 14, color: '#5B2C8E', padding: '0 4px' }}>
              {cheerMsg}
            </span>
          </div>

          <div className="stable-treats">
            {TREATS.map((t) => {
              const qty = save.treats[t.id] ?? 0;
              return (
                <button
                  key={t.id}
                  type="button"
                  className="treat-btn"
                  disabled={qty <= 0}
                  onClick={() => handleFeedTreat(t)}
                  title={`Feed ${t.name}`}
                >
                  <span style={{ fontSize: 22 }}>{t.icon}</span>
                  <span>×{qty}</span>
                </button>
              );
            })}

            <button
              type="button"
              className="pill-btn pill-btn--gold"
              onClick={() => {
                soundEngine.playTap();
                onGoBoutique();
              }}
            >
              👑 Dress-Up
            </button>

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
          </div>
        </footer>
      </div>
    </div>
  );
}

function createDustSpecks(): DustSpeck[] {
  return [
    { rx: -28, ry: -62, cleaned: false },
    { rx: -6, ry: -56, cleaned: false },
    { rx: 14, ry: -64, cleaned: false },
    { rx: -18, ry: -72, cleaned: false },
    { rx: 32, ry: -82, cleaned: false },
  ];
}

function spawnStableSparkles(
  list: StableSparkle[],
  x: number,
  y: number,
  count: number,
  shape: StableSparkle['shape'],
) {
  const colors = [PALETTE.rosePink, PALETTE.goldBright, PALETTE.lavender, PALETTE.aquaPastel];
  for (let i = 0; i < count; i++) {
    list.push({
      x: x + (Math.random() - 0.5) * 28,
      y: y + (Math.random() - 0.5) * 24,
      vx: (Math.random() - 0.5) * 70,
      vy: -50 - Math.random() * 75,
      size: 6 + Math.random() * 5,
      color: colors[i % colors.length],
      shape,
      life: 0,
      maxLife: 0.75 + Math.random() * 0.4,
    });
  }
}

function drawRoyalBarnBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  floorY: number,
  time: number,
) {
  // Cozy pastel cherry-wood barn wall
  const wallGrad = ctx.createLinearGradient(0, 0, 0, floorY);
  wallGrad.addColorStop(0, '#F5E7FF');
  wallGrad.addColorStop(0.55, '#FBE6F1');
  wallGrad.addColorStop(1, '#F3DFC8');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, floorY);

  // Subtle vertical pastel wood planking
  ctx.strokeStyle = 'rgba(159, 119, 189, 0.16)';
  ctx.lineWidth = 2;
  for (let x = 0; x < w; x += 58) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, floorY);
    ctx.stroke();
  }

  // Two arched stained-glass barn windows showing dreamy lavender sky
  const windows = [w * 0.2, w * 0.8];
  for (const wx of windows) {
    ctx.save();
    ctx.translate(wx, floorY * 0.36);
    const sky = ctx.createLinearGradient(0, -64, 0, 54);
    sky.addColorStop(0, PALETTE.skyPastel);
    sky.addColorStop(1, PALETTE.blushPink);
    ctx.fillStyle = sky;
    ctx.strokeStyle = PALETTE.purpleRoyal;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(-48, -64, 96, 116, [48, 48, 8, 8]);
    ctx.fill();
    ctx.stroke();

    // Window panes
    ctx.beginPath();
    ctx.moveTo(0, -64);
    ctx.lineTo(0, 52);
    ctx.moveTo(-48, -6);
    ctx.lineTo(48, -6);
    ctx.stroke();
    ctx.restore();
  }

  // Glowing hanging barn lanterns
  for (const lx of [w * 0.36, w * 0.64]) {
    const sway = Math.sin(time * 1.8 + lx) * 3;
    ctx.strokeStyle = PALETTE.purpleDeep;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lx, 0);
    ctx.lineTo(lx + sway, 68);
    ctx.stroke();

    const glow = ctx.createRadialGradient(lx + sway, 80, 4, lx + sway, 80, 42);
    glow.addColorStop(0, 'rgba(255, 229, 127, 0.95)');
    glow.addColorStop(1, 'rgba(255, 229, 127, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx + sway, 80, 42, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.goldBright;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(lx + sway - 10, 68, 20, 24, 6);
    ctx.fill();
    ctx.stroke();
  }

  // Cozy golden hay bale on the left & cute peeking baby foal on the right!
  ctx.fillStyle = '#F7DA8C';
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(w * 0.08, floorY - 52, 86, 54, 10);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = PALETTE.rosePink;
  ctx.beginPath();
  ctx.moveTo(w * 0.08 + 24, floorY - 52);
  ctx.lineTo(w * 0.08 + 24, floorY + 2);
  ctx.moveTo(w * 0.08 + 60, floorY - 52);
  ctx.lineTo(w * 0.08 + 60, floorY + 2);
  ctx.stroke();

  // Adorable peeking baby foal on the right stall half-door!
  const foalX = w * 0.84;
  const foalBob = Math.sin(time * 2.8) * 3;
  ctx.save();
  ctx.translate(foalX, floorY - 58 + foalBob);
  ctx.fillStyle = PALETTE.lavenderSoft;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, -18, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Cute tiny unicorn horn
  ctx.fillStyle = PALETTE.goldBright;
  ctx.beginPath();
  ctx.moveTo(-4, -34);
  ctx.lineTo(0, -48);
  ctx.lineTo(4, -34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Eyes & pink blush
  ctx.fillStyle = PALETTE.eyeDark;
  ctx.beginPath();
  ctx.arc(-6, -20, 2.8, 0, Math.PI * 2);
  ctx.arc(6, -20, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.sparkleWhite;
  ctx.beginPath();
  ctx.arc(-7, -21, 1, 0, Math.PI * 2);
  ctx.arc(5, -21, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.blush;
  ctx.beginPath();
  ctx.ellipse(-10, -14, 3.5, 2, 0, 0, Math.PI * 2);
  ctx.ellipse(10, -14, 3.5, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Half-door stall wall in front of baby foal
  ctx.fillStyle = PALETTE.woodBlossom;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(foalX - 46, floorY - 62, 92, 64, 8);
  ctx.fill();
  ctx.stroke();

  // Warm lilac-stone barn aisle floor with royal purple & pink carpet runner
  ctx.fillStyle = '#E9DFF7';
  ctx.fillRect(0, floorY, w, h - floorY);
  ctx.fillStyle = PALETTE.lavender;
  ctx.fillRect(w * 0.22, floorY + 6, w * 0.56, h - floorY);
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w * 0.24, floorY + 6);
  ctx.lineTo(w * 0.24, h);
  ctx.moveTo(w * 0.76, floorY + 6);
  ctx.lineTo(w * 0.76, h);
  ctx.stroke();
}
