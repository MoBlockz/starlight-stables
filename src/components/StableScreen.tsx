import { useEffect, useRef, useState } from 'react';
import {
  getHorseById,
  HORSES,
  TREATS,
  type HorseId,
  type TreatDefinition,
} from '../game/catalog';
import { createShowcase3D, type Showcase3DHandle } from '../game3d/showcaseScene';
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

type CareTool = 'brush' | 'wash' | 'pet' | 'spin';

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
  const stageRef = useRef<Showcase3DHandle | null>(null);
  const [tool, setTool] = useState<CareTool>('brush');
  const [cheerMsg, setCheerMsg] = useState<string>('Rub gently on your 3D horse to brush or pet!');

  const toolRef = useRef(tool);
  toolRef.current = tool;
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const careCooldownRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const stage = createShowcase3D(canvas, 'stable', save.horseStyle, save.riderStyle);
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

  const interactAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    if (toolRef.current === 'spin') {
      const dx = clientX - lastXRef.current;
      lastXRef.current = clientX;
      stage.spinBy(dx * 0.012);
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);

    const res = stage.interactStableAt(ndcX, ndcY, toolRef.current);
    if (!res.hit) return;

    const now = performance.now();
    const horseName = getHorseById(save.horseStyle.horseId).name;

    if (toolRef.current === 'brush' || toolRef.current === 'wash') {
      if (toolRef.current === 'wash') soundEngine.playSplash();
      else soundEngine.playBrush();
      if (res.cleanedDust) {
        soundEngine.playSparkle();
        triggerHaptic('light');
      }
      if (now - careCooldownRef.current > 420) {
        careCooldownRef.current = now;
        onBrush();
        setCheerMsg(
          toolRef.current === 'wash'
            ? `🧼 Bubble bath! ${horseName} is squeaky clean!`
            : `✨ ${horseName}'s coat is sparkling clean!`,
        );
      }
    } else {
      if (now - careCooldownRef.current > 460) {
        careCooldownRef.current = now;
        soundEngine.playSparkle();
        triggerHaptic('light');
        onPet();
        setCheerMsg(`💖 ${horseName} wiggles their ears happily!`);
      }
    }
  };

  const handleFeedTreat = (treat: TreatDefinition) => {
    soundEngine.unlock();
    if (save.treats[treat.id] <= 0) return;
    stageRef.current?.triggerMunch(treat.color);
    onFeed(treat);
    triggerHaptic('light');
    window.setTimeout(() => soundEngine.playCrunch(), 420);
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
          draggingRef.current = true;
          lastXRef.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
          interactAt(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          interactAt(e.clientX, e.clientY);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
      />

      <div className="stable-overlay">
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

        <footer className="glass-panel stable-dock">
          <div className="stable-tools">
            <button
              type="button"
              className={`pill-btn ${tool === 'brush' ? 'pill-btn--active' : ''}`}
              onClick={() => {
                soundEngine.playTap();
                setTool('brush');
                setCheerMsg(`🪥 Rub gently over ${horse.name} to brush away dust!`);
              }}
            >
              🪥 Brush
            </button>
            <button
              type="button"
              className={`pill-btn ${tool === 'wash' ? 'pill-btn--active' : ''}`}
              onClick={() => {
                soundEngine.playTap();
                setTool('wash');
                setCheerMsg(`🧼 Rub ${horse.name} with sparkly soap bubbles!`);
              }}
            >
              🧼 Wash
            </button>
            <button
              type="button"
              className={`pill-btn ${tool === 'pet' ? 'pill-btn--active' : ''}`}
              onClick={() => {
                soundEngine.playTap();
                setTool('pet');
                setCheerMsg(`💖 Rub ${horse.name}'s forehead & neck for happy hearts!`);
              }}
            >
              💖 Pet
            </button>
            <button
              type="button"
              className={`pill-btn ${tool === 'spin' ? 'pill-btn--active' : ''}`}
              onClick={() => {
                soundEngine.playTap();
                setTool('spin');
                setCheerMsg(`🔄 Drag left or right to turn ${horse.name} around!`);
              }}
            >
              🔄 Turn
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
              🐎 Ride 3D!
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
