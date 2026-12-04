import { getBiomeById, type BiomeDefinition, type BiomeId } from './catalog';
import type { CheerFriend, CourseCollectible, CourseObstacle } from './course';
import { drawHeart, drawHorseAndRider, drawTinyStar } from './drawHorse';
import type { RideEngine, WorldParticle } from './engine';
import { PALETTE, RAINBOW_RIBBON_COLORS } from './palette';
import type { HorseStyleConfig, RiderStyleConfig } from '../state/saveStore';

/**
 * Renders the full 5-biome parallax storybook riding world onto a responsive Retina Canvas.
 */
export function renderRidingScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  engine: RideEngine,
  horseStyle: HorseStyleConfig,
  riderStyle: RiderStyleConfig,
  shineLevel: number,
) {
  const biome = getBiomeById(engine.biomeId);
  const groundY = Math.round(height * 0.78);
  const horseScreenX = Math.round(Math.min(width * 0.28, 290));
  const cameraX = engine.worldX - horseScreenX;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Sky gradient + sun/aurora/rainbow + fluffy clouds
  drawBiomeSky(ctx, width, groundY, biome, engine.elapsed);

  // 2. Far parallax mountains & Fairytale Biome Castles
  drawFarLandscape(ctx, width, groundY, biome, cameraX * 0.14);

  // 3. Midground hills & biome trees / gazebos
  drawMidLandscape(ctx, width, groundY, biome, cameraX * 0.35, engine.elapsed);

  // 4. Near fence, wildflowers & cheering bunnies/foals/villagers
  drawNearScenery(ctx, width, groundY, biome, cameraX * 0.72, engine.elapsed);
  drawCheeringFriends(ctx, width, groundY, cameraX, engine.friends, engine.elapsed);

  // 5. Riding path & textured meadow floor
  drawGroundAndPath(ctx, width, height, groundY, biome, cameraX);

  // 6. Finish Royal Ribbon Arch (Trail mode)
  if (engine.mode === 'trail') {
    const finishScreenX = engine.finishX - cameraX;
    if (finishScreenX > -160 && finishScreenX < width + 220) {
      drawFinishArch(ctx, finishScreenX, groundY, biome, engine.elapsed, engine.finished);
    }
  }

  // 7. Obstacles (with joyful leap-flower guides!)
  for (const obs of engine.obstacles) {
    const sx = obs.x - cameraX;
    if (sx + obs.width < -80 || sx > width + 100) continue;
    drawObstacle(ctx, sx, groundY, obs, biome, engine.elapsed);
  }

  // 8. Collectibles (sparkling stars, carrots, honey apples, hearts)
  for (const c of engine.collectibles) {
    if (c.collected) continue;
    const sx = c.x - cameraX;
    if (sx < -50 || sx > width + 50) continue;
    const bobY = groundY - c.yOffset - Math.sin(engine.elapsed * 3.8 + c.bobPhase) * 8;
    drawCollectible(ctx, sx, bobY, c, engine.elapsed);
  }

  // 9. Rainbow Gallop flowing ribbon trail behind hooves
  if (engine.rainbowTrail.length > 1) {
    drawRainbowRibbonTrail(ctx, engine.rainbowTrail, cameraX, groundY);
  }

  // 10. Soft oval ground shadow beneath horse (shrinks gracefully as horse jumps!)
  const shadowScale = Math.max(0.42, 1 - engine.jumpY / 260);
  ctx.fillStyle = 'rgba(59, 38, 79, 0.18)';
  ctx.beginPath();
  ctx.ellipse(horseScreenX, groundY + 4, 52 * shadowScale, 11 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // 11. Hero Horse & Rider!
  const horseScale = Math.max(0.82, Math.min(1.16, height / 520));
  drawHorseAndRider(ctx, {
    x: horseScreenX,
    y: groundY - engine.jumpY,
    scale: horseScale,
    gaitPhase: engine.gaitPhase,
    airborne: engine.jumpY > 2,
    verticalVel: engine.verticalVel,
    isMoving: !engine.finished || engine.celebrateTimer < 1.2,
    rainbowBoost: engine.isBoosted,
    showRider: true,
    mood: engine.mood,
    time: engine.elapsed,
    shineLevel,
    horseStyle,
    riderStyle,
  });

  // 12. Foreground particles (sparkles, hearts, splashes, petals, fireworks!)
  drawWorldParticles(ctx, engine.particles, cameraX, groundY);

  // 13. Ambient biome magic (drifting sakura petals, snowflakes, butterflies, bubbles)
  drawAmbientBiomeParticles(ctx, width, groundY, biome, engine.elapsed);

  // 14. Cheerful floating praise banner
  if (engine.toast) {
    const progress = engine.toast.age / engine.toast.maxAge;
    const alpha = progress < 0.15 ? progress / 0.15 : Math.max(0, 1 - (progress - 0.55) / 0.45);
    const lift = progress * 34;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '800 24px "Nunito", "Quicksand", "Avenir Next", system-ui, sans-serif';
    ctx.textAlign = 'center';
    const tx = horseScreenX + 55;
    const ty = groundY - engine.jumpY - 148 * horseScale - lift;
    ctx.lineWidth = 6;
    ctx.strokeStyle = PALETTE.pearl;
    ctx.strokeText(engine.toast.text, tx, ty);
    ctx.fillStyle = PALETTE.purpleDeep;
    ctx.fillText(engine.toast.text, tx, ty);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Renders the cozy scenic backdrop for the Home screen with the horse peacefully trotting.
 */
export function renderHomeShowcase(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  biomeId: BiomeId,
  time: number,
  horseStyle: HorseStyleConfig,
  riderStyle: RiderStyleConfig,
  shineLevel: number,
) {
  const biome = getBiomeById(biomeId);
  // Keep horse, hooves, and sunlit riding path clearly framed above the bottom menu deck
  const groundY = Math.round(height * 0.63);
  const scrollX = time * 68;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  drawBiomeSky(ctx, width, groundY, biome, time);
  drawFarLandscape(ctx, width, groundY, biome, scrollX * 0.2);
  drawMidLandscape(ctx, width, groundY, biome, scrollX * 0.45, time);
  drawNearScenery(ctx, width, groundY, biome, scrollX * 0.85, time);
  drawGroundAndPath(ctx, width, height, groundY, biome, scrollX);

  const horseX = width * 0.5;
  const scale = Math.max(1.0, Math.min(1.42, height / 420));
  ctx.fillStyle = 'rgba(59, 38, 79, 0.18)';
  ctx.beginPath();
  ctx.ellipse(horseX, groundY + 5, 58 * scale * 0.85, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  drawHorseAndRider(ctx, {
    x: horseX,
    y: groundY,
    scale,
    gaitPhase: time * 4.4,
    airborne: false,
    isMoving: true,
    rainbowBoost: false,
    showRider: true,
    mood: 'happy',
    time,
    shineLevel,
    horseStyle,
    riderStyle,
  });

  drawAmbientBiomeParticles(ctx, width, groundY, biome, time);
  ctx.restore();
}

function drawBiomeSky(
  ctx: CanvasRenderingContext2D,
  width: number,
  groundY: number,
  biome: BiomeDefinition,
  time: number,
) {
  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, biome.skyTop);
  sky.addColorStop(0.55, biome.skyMid);
  sky.addColorStop(1, biome.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, groundY + 12);

  // Rainbow Garden signature pastel rainbow arc!
  if (biome.id === 'rainbow') {
    const cx = width * 0.62;
    const cy = groundY * 0.92;
    const baseR = Math.min(width, groundY * 1.45) * 0.68;
    ctx.save();
    ctx.globalAlpha = 0.45;
    RAINBOW_RIBBON_COLORS.forEach((col, i) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR - i * 13, Math.PI, Math.PI * 2);
      ctx.stroke();
    });
    ctx.restore();
  }

  // Crystal Snow pastel aurora ribbons
  if (biome.id === 'snow') {
    ctx.save();
    ctx.globalAlpha = 0.32;
    for (let band = 0; band < 2; band++) {
      const grad = ctx.createLinearGradient(0, 40, width, 160);
      grad.addColorStop(0, PALETTE.aquaPastel);
      grad.addColorStop(0.5, PALETTE.cottonPink);
      grad.addColorStop(1, PALETTE.lavender);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 34;
      ctx.beginPath();
      for (let x = 0; x <= width; x += 48) {
        const y = 78 + band * 44 + Math.sin(x * 0.008 + time * 0.8 + band * 2) * 26;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Smiling sun or dreamy crescent moon
  const orbX = width * 0.82;
  const orbY = groundY * 0.24;
  const glow = ctx.createRadialGradient(orbX, orbY, 12, orbX, orbY, 74);
  glow.addColorStop(0, biome.id === 'snow' ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 240, 153, 0.95)');
  glow.addColorStop(1, 'rgba(255, 240, 153, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(orbX, orbY, 74, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = biome.id === 'snow' ? PALETTE.pearl : PALETTE.butterYellow;
  ctx.beginPath();
  ctx.arc(orbX, orbY, 32, 0, Math.PI * 2);
  ctx.fill();

  // Twinkling sky stars for snow/sunset/rainbow
  if (biome.id === 'snow' || biome.id === 'sunset' || biome.id === 'rainbow') {
    for (let i = 0; i < 12; i++) {
      const sx = ((i * 173 + 60) % Math.max(300, width));
      const sy = 26 + ((i * 71) % Math.max(90, groundY * 0.42));
      const r = 2.5 + Math.sin(time * 2.5 + i) * 1.5;
      drawTinyStar(ctx, sx, sy, Math.max(1.5, r), 'rgba(255,255,255,0.8)');
    }
  }

  // Soft storybook clouds
  ctx.fillStyle = 'rgba(255, 252, 255, 0.82)';
  for (let i = 0; i < 5; i++) {
    const span = width + 240;
    const cx = (((i * 290 - time * (10 + i * 2)) % span) + span) % span - 120;
    const cy = 54 + (i % 3) * 42;
    drawFluffyCloud(ctx, cx, cy, 0.85 + (i % 2) * 0.3);
  }
}

function drawFluffyCloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  const puffs = [
    [0, 0, 22],
    [22, -8, 26],
    [48, -2, 22],
    [24, 10, 22],
  ] as const;
  for (const [px, py, r] of puffs) {
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFarLandscape(
  ctx: CanvasRenderingContext2D,
  width: number,
  groundY: number,
  biome: BiomeDefinition,
  scrollX: number,
) {
  // Dreamy rolling hills
  ctx.fillStyle = biome.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  for (let x = 0; x <= width + 40; x += 40) {
    const wx = x + scrollX;
    const h = 88 + Math.sin(wx * 0.0032) * 34 + Math.cos(wx * 0.0017) * 22;
    ctx.lineTo(x, groundY - h);
  }
  ctx.lineTo(width, groundY);
  ctx.closePath();
  ctx.fill();

  // Periodic Fairytale Biome Castle silhouettes on distant hilltops!
  const spacing = 720;
  const firstIdx = Math.floor((scrollX - 180) / spacing);
  const lastIdx = Math.ceil((scrollX + width + 180) / spacing);
  for (let idx = firstIdx; idx <= lastIdx; idx++) {
    const sx = idx * spacing - scrollX;
    const hillH = 88 + Math.sin(idx * spacing * 0.0032) * 34 + Math.cos(idx * spacing * 0.0017) * 22;
    drawFairytaleCastle(ctx, sx, groundY - hillH + 14, biome);
  }
}

function drawFairytaleCastle(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  biome: BiomeDefinition,
) {
  ctx.save();
  ctx.translate(x, baseY);
  ctx.fillStyle = biome.castleColor;
  ctx.strokeStyle = 'rgba(91, 44, 142, 0.35)';
  ctx.lineWidth = 2;

  // Main keep
  ctx.beginPath();
  ctx.roundRect(-38, -56, 76, 56, [6, 6, 0, 0]);
  ctx.fill();
  ctx.stroke();

  // Left, Center, Right spires
  const towers = [
    { tx: -42, w: 20, h: 74 },
    { tx: -12, w: 24, h: 92 },
    { tx: 22, w: 20, h: 74 },
  ];
  for (const t of towers) {
    ctx.fillStyle = biome.castleColor;
    ctx.fillRect(t.tx, -t.h, t.w, t.h);
    ctx.strokeRect(t.tx, -t.h, t.w, t.h);

    // Roof spire (curved pagoda for Sakura, dome for Sunset, pointed spire otherwise)
    ctx.fillStyle = biome.castleRoof;
    ctx.beginPath();
    if (biome.id === 'sunset') {
      ctx.arc(t.tx + t.w / 2, -t.h, t.w * 0.65, Math.PI, 0);
    } else if (biome.id === 'sakura') {
      ctx.moveTo(t.tx - 8, -t.h + 2);
      ctx.quadraticCurveTo(t.tx + t.w / 2, -t.h - 20, t.tx + t.w + 8, -t.h + 2);
    } else {
      ctx.moveTo(t.tx - 4, -t.h);
      ctx.lineTo(t.tx + t.w / 2, -t.h - 28);
      ctx.lineTo(t.tx + t.w + 4, -t.h);
    }
    ctx.closePath();
    ctx.fill();

    // Little waving pennant flag
    ctx.fillStyle = PALETTE.goldBright;
    ctx.beginPath();
    ctx.moveTo(t.tx + t.w / 2, -t.h - 28);
    ctx.lineTo(t.tx + t.w / 2 + 12, -t.h - 24);
    ctx.lineTo(t.tx + t.w / 2, -t.h - 20);
    ctx.closePath();
    ctx.fill();
  }

  // Glowing castle arched gate
  ctx.fillStyle = PALETTE.goldBright;
  ctx.beginPath();
  ctx.roundRect(-10, -26, 20, 26, [10, 10, 0, 0]);
  ctx.fill();
  ctx.restore();
}

function drawMidLandscape(
  ctx: CanvasRenderingContext2D,
  width: number,
  groundY: number,
  biome: BiomeDefinition,
  scrollX: number,
  time: number,
) {
  ctx.fillStyle = biome.hillMid;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  for (let x = 0; x <= width + 32; x += 32) {
    const wx = x + scrollX;
    const h = 44 + Math.sin(wx * 0.0055 + 1.2) * 20;
    ctx.lineTo(x, groundY - h);
  }
  ctx.lineTo(width, groundY);
  ctx.closePath();
  ctx.fill();

  // Storybook biome trees along the rolling hills
  const treeStep = 195;
  const first = Math.floor((scrollX - 100) / treeStep);
  const last = Math.ceil((scrollX + width + 100) / treeStep);
  for (let i = first; i <= last; i++) {
    const sx = i * treeStep - scrollX;
    const sway = Math.sin(time * 1.6 + i) * 2.5;
    const hillH = 38 + Math.sin(i * treeStep * 0.0055 + 1.2) * 18;
    drawBiomeTree(ctx, sx, groundY - hillH + 8, biome.id, sway, i);
  }
}

function drawBiomeTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  biomeId: BiomeId,
  sway: number,
  variant: number,
) {
  ctx.save();
  ctx.translate(x, y);

  // Pastel trunk
  ctx.fillStyle = biomeId === 'snow' ? PALETTE.stoneDark : PALETTE.woodBark;
  ctx.beginPath();
  ctx.roundRect(-6, -42, 12, 44, 5);
  ctx.fill();

  if (biomeId === 'snow') {
    const layers = [
      { ly: -30, w: 30, h: 28, c: '#C6E7FF' },
      { ly: -52, w: 24, h: 26, c: '#DFF2FF' },
      { ly: -72, w: 18, h: 24, c: '#FFFFFF' },
    ];
    for (const l of layers) {
      ctx.fillStyle = l.c;
      ctx.beginPath();
      ctx.moveTo(-l.w + sway * 0.3, l.ly);
      ctx.lineTo(sway, l.ly - l.h);
      ctx.lineTo(l.w + sway * 0.3, l.ly);
      ctx.closePath();
      ctx.fill();
    }
  } else if (biomeId === 'sunset') {
    // Graceful oasis palm fronds
    const frondColors = ['#7AD9A6', '#9CE6B4', '#FFE57F'];
    for (let f = -2; f <= 2; f++) {
      ctx.fillStyle = frondColors[Math.abs(f) % frondColors.length];
      ctx.save();
      ctx.translate(0, -42);
      ctx.rotate(f * 0.48 + sway * 0.03);
      ctx.beginPath();
      ctx.ellipse(20, 0, 22, 7, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else {
    // Fluffy storybook puff crown (Sakura pink, Meadow mint/lavender, Rainbow pastel)
    const canopyColor =
      biomeId === 'sakura'
        ? variant % 2 === 0
          ? PALETTE.cottonPink
          : PALETTE.blushPink
        : biomeId === 'rainbow'
          ? RAINBOW_RIBBON_COLORS[Math.abs(variant) % RAINBOW_RIBBON_COLORS.length]
          : variant % 3 === 0
            ? PALETTE.lavender
            : PALETTE.leafMint;

    ctx.fillStyle = canopyColor;
    for (const [cx, cy, r] of [
      [-14 + sway, -48, 22],
      [14 + sway, -48, 22],
      [sway, -64, 24],
    ] as const) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawNearScenery(
  ctx: CanvasRenderingContext2D,
  width: number,
  groundY: number,
  biome: BiomeDefinition,
  scrollX: number,
  time: number,
) {
  // Low cozy hillside strip
  ctx.fillStyle = biome.hillNear;
  ctx.fillRect(0, groundY - 22, width, 26);

  // Cute pearl & lavender storybook picket fence behind the riding track
  const postStep = 64;
  const first = Math.floor((scrollX - 40) / postStep);
  const last = Math.ceil((scrollX + width + 40) / postStep);

  ctx.fillStyle = PALETTE.pearl;
  ctx.strokeStyle = 'rgba(91, 44, 142, 0.3)';
  ctx.lineWidth = 2;
  // Horizontal rails
  ctx.fillRect(0, groundY - 34, width, 6);
  ctx.fillRect(0, groundY - 20, width, 6);

  for (let i = first; i <= last; i++) {
    const px = i * postStep - scrollX;
    ctx.fillStyle = PALETTE.pearl;
    ctx.beginPath();
    ctx.roundRect(px - 5, groundY - 46, 10, 44, [5, 5, 1, 1]);
    ctx.fill();
    ctx.stroke();

    // Alternating cute wildflower blossoms along the fence
    if (i % 2 === 0) {
      const bob = Math.sin(time * 2.5 + i) * 1.5;
      ctx.fillStyle = i % 4 === 0 ? PALETTE.rosePink : biome.accentColor;
      ctx.beginPath();
      ctx.arc(px + 28, groundY - 12 + bob, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.goldBright;
      ctx.beginPath();
      ctx.arc(px + 28, groundY - 12 + bob, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawCheeringFriends(
  ctx: CanvasRenderingContext2D,
  width: number,
  groundY: number,
  cameraX: number,
  friends: readonly CheerFriend[],
  time: number,
) {
  for (const f of friends) {
    const sx = f.x - cameraX;
    if (sx < -60 || sx > width + 60) continue;
    const hop = Math.abs(Math.sin(time * 4.5 + f.phase)) * 10;

    ctx.save();
    ctx.translate(sx, groundY - 18 - hop);
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;

    if (f.kind === 'bunny') {
      const coat = [PALETTE.pearl, PALETTE.blushPink, PALETTE.lavenderSoft, PALETTE.peachCream][
        f.tint % 4
      ];
      // Long floppy bunny ears
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.ellipse(-4, -22, 3.5, 10, -0.15, 0, Math.PI * 2);
      ctx.ellipse(4, -22, 3.5, 10, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Fluffy round bunny body
      ctx.beginPath();
      ctx.arc(0, -6, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Cute bunny eyes & pink blush
      ctx.fillStyle = PALETTE.eyeDark;
      ctx.beginPath();
      ctx.arc(-3, -8, 1.5, 0, Math.PI * 2);
      ctx.arc(3, -8, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.blush;
      ctx.beginPath();
      ctx.arc(-5.5, -5.5, 1.8, 0, Math.PI * 2);
      ctx.arc(5.5, -5.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (f.kind === 'foal') {
      // Adorable cheering baby foal peeking over the fence!
      const coat = [PALETTE.lavender, PALETTE.cottonPink, PALETTE.woodCream, PALETTE.pearl][
        f.tint % 4
      ];
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.ellipse(0, -10, 14, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(10, -21, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Tiny golden baby horn!
      ctx.fillStyle = PALETTE.goldBright;
      ctx.beginPath();
      ctx.moveTo(11, -27);
      ctx.lineTo(15, -35);
      ctx.lineTo(16, -26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.eyeDark;
      ctx.beginPath();
      ctx.arc(12, -22, 1.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Waving royal villager (Princess or Prince!)
      const isPrincess = f.kind === 'princess';
      ctx.fillStyle = isPrincess ? PALETTE.rosePink : PALETTE.purpleRoyal;
      ctx.beginPath();
      ctx.roundRect(-8, -22, 16, 20, 6);
      ctx.fill();
      ctx.stroke();
      // Waving arm
      const wave = Math.sin(time * 9 + f.phase) * 0.4;
      ctx.save();
      ctx.translate(7, -18);
      ctx.rotate(-0.8 + wave);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(10, -6);
      ctx.stroke();
      ctx.restore();
      // Head & little golden crown
      ctx.fillStyle = PALETTE.skinLight;
      ctx.beginPath();
      ctx.arc(0, -29, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.goldBright;
      ctx.beginPath();
      ctx.moveTo(-5, -35);
      ctx.lineTo(-3, -41);
      ctx.lineTo(0, -37);
      ctx.lineTo(3, -41);
      ctx.lineTo(5, -35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }
}

function drawGroundAndPath(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  groundY: number,
  biome: BiomeDefinition,
  cameraX: number,
) {
  // Lush grass/snow/sand foreground apron
  ctx.fillStyle = biome.groundTop;
  ctx.fillRect(0, groundY - 4, width, height - groundY + 10);

  // Soft pastel dirt/petal/crystal riding path band
  ctx.fillStyle = biome.pathEdge;
  ctx.fillRect(0, groundY - 2, width, 34);
  ctx.fillStyle = biome.pathColor;
  ctx.fillRect(0, groundY + 2, width, 24);

  // Lower lush grass footer
  ctx.fillStyle = biome.groundMain;
  ctx.fillRect(0, groundY + 30, width, height - (groundY + 30));

  // Scrolling path pebbles & sparkle tufts so speed feels lively & smooth
  const step = 92;
  const first = Math.floor((cameraX - 40) / step);
  const last = Math.ceil((cameraX + width + 40) / step);
  for (let i = first; i <= last; i++) {
    const px = i * step - cameraX;
    ctx.fillStyle = biome.pathEdge;
    ctx.beginPath();
    ctx.ellipse(px, groundY + 14 + (i % 2) * 5, 11, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Foreground meadow grass blades & blossoms
    ctx.fillStyle = i % 3 === 0 ? PALETTE.blushPink : PALETTE.butterYellow;
    ctx.beginPath();
    ctx.arc(px + 34, groundY + 48 + (i % 3) * 14, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawObstacle(
  ctx: CanvasRenderingContext2D,
  sx: number,
  groundY: number,
  obs: CourseObstacle,
  biome: BiomeDefinition,
  time: number,
) {
  ctx.save();

  // Friendly glowing golden leap-marker star slightly BEFORE the obstacle!
  if (!obs.cleared && !obs.brushed) {
    const pulse = 0.7 + 0.3 * Math.sin(time * 6 + obs.id);
    drawTinyStar(ctx, sx - 58, groundY + 8, 7 * pulse, PALETTE.goldBright);
  }

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.6;

  if (obs.kind === 'hurdle') {
    const topY = groundY - obs.height;
    // Left & right pastel show-jump standards with heart finials
    ctx.fillStyle = PALETTE.pearl;
    ctx.beginPath();
    ctx.roundRect(sx + 2, topY - 8, 10, obs.height + 12, 4);
    ctx.roundRect(sx + obs.width - 12, topY - 8, 10, obs.height + 12, 4);
    ctx.fill();
    ctx.stroke();

    // Striped candy-pastel poles
    const stripeA = obs.variant === 0 ? PALETTE.purpleBright : obs.variant === 1 ? PALETTE.rosePink : biome.accentColor;
    const poles = [topY + 4, topY + 24];
    for (const py of poles) {
      if (py > groundY - 8) continue;
      ctx.fillStyle = PALETTE.pearl;
      ctx.beginPath();
      ctx.roundRect(sx + 6, py, obs.width - 12, 11, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = stripeA;
      ctx.fillRect(sx + 16, py + 1.5, 10, 8);
      if (obs.width > 50) ctx.fillRect(sx + 34, py + 1.5, 10, 8);
    }

    // Flower box at bottom of hurdle
    ctx.fillStyle = PALETTE.meadowGreen;
    ctx.beginPath();
    ctx.roundRect(sx + 4, groundY - 12, obs.width - 8, 14, 6);
    ctx.fill();
    ctx.stroke();
    drawHeart(ctx, sx + obs.width * 0.5, topY - 4, 5.5, PALETTE.rosePink);
  } else if (obs.kind === 'log') {
    const topY = groundY - obs.height;
    ctx.fillStyle = PALETTE.woodWarm;
    ctx.beginPath();
    ctx.roundRect(sx, topY, obs.width, obs.height + 4, 14);
    ctx.fill();
    ctx.stroke();

    // Cute wood ring end + soft moss top + pink mushrooms
    ctx.fillStyle = PALETTE.woodCream;
    ctx.beginPath();
    ctx.ellipse(sx + obs.width - 10, topY + obs.height * 0.5, 8, obs.height * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.mintGrass;
    ctx.beginPath();
    ctx.roundRect(sx + 6, topY - 3, obs.width - 22, 10, 5);
    ctx.fill();
    ctx.fillStyle = PALETTE.rosePink;
    ctx.beginPath();
    ctx.arc(sx + 18, topY - 4, 6, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
  } else if (obs.kind === 'brook') {
    // Shimmering turquoise-lavender splash stream
    const grad = ctx.createLinearGradient(sx, groundY - 4, sx + obs.width, groundY + 18);
    grad.addColorStop(0, PALETTE.skyPastel);
    grad.addColorStop(0.5, PALETTE.aquaPastel);
    grad.addColorStop(1, PALETTE.lavender);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(sx + obs.width * 0.5, groundY + 10, obs.width * 0.54, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.sparkleWhite;
    ctx.lineWidth = 2.2;
    const ripple = Math.sin(time * 5 + obs.id) * 4;
    ctx.beginPath();
    ctx.moveTo(sx + 14 + ripple, groundY + 9);
    ctx.lineTo(sx + obs.width - 14 + ripple, groundY + 9);
    ctx.stroke();
  } else {
    // Cozy pastel flower hedge / snow crystal hedge
    const topY = groundY - obs.height;
    ctx.fillStyle = biome.id === 'snow' ? '#D6EEFF' : PALETTE.meadowGreen;
    ctx.beginPath();
    ctx.roundRect(sx, topY + 8, obs.width, obs.height - 4, 16);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx + obs.width * 0.3, topY + 12, 14, 0, Math.PI * 2);
    ctx.arc(sx + obs.width * 0.68, topY + 12, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Blossoms on top
    const dotCol = biome.id === 'snow' ? PALETTE.lavender : PALETTE.cottonPink;
    drawTinyStar(ctx, sx + obs.width * 0.32, topY + 14, 6, dotCol);
    drawTinyStar(ctx, sx + obs.width * 0.68, topY + 18, 6, PALETTE.goldBright);
  }

  ctx.restore();
}

function drawCollectible(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  item: CourseCollectible,
  time: number,
) {
  ctx.save();
  ctx.translate(x, y);

  // Soft pastel halo
  ctx.fillStyle = 'rgba(255, 240, 153, 0.28)';
  ctx.beginPath();
  ctx.arc(0, 0, 20 + Math.sin(time * 5 + item.id) * 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.2;

  if (item.kind === 'star') {
    ctx.rotate(Math.sin(time * 3 + item.id) * 0.2);
    ctx.fillStyle = PALETTE.goldBright;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 14 : 6.5;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (item.kind === 'carrot') {
    ctx.rotate(-0.45);
    // Leaf tuft
    ctx.fillStyle = PALETTE.mintGrass;
    ctx.beginPath();
    ctx.ellipse(-2, -13, 4, 7, -0.3, 0, Math.PI * 2);
    ctx.ellipse(3, -13, 4, 7, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Carrot body
    ctx.fillStyle = '#FFA463';
    ctx.beginPath();
    ctx.moveTo(-7, -8);
    ctx.quadraticCurveTo(0, -10, 7, -8);
    ctx.lineTo(0, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (item.kind === 'apple') {
    ctx.fillStyle = '#F57397';
    ctx.beginPath();
    ctx.arc(-3.5, 2, 9.5, 0, Math.PI * 2);
    ctx.arc(3.5, 2, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Cute shine & green leaf
    ctx.fillStyle = PALETTE.sparkleWhite;
    ctx.beginPath();
    ctx.arc(-4.5, -2, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.mintGrass;
    ctx.beginPath();
    ctx.ellipse(5, -10, 5.5, 3, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    drawHeart(ctx, 0, 2, 15, PALETTE.rosePink);
    drawTinyStar(ctx, -4, -3, 3.5, PALETTE.sparkleWhite);
  }

  ctx.restore();
}

function drawFinishArch(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  biome: BiomeDefinition,
  time: number,
  finished: boolean,
) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3;

  // Grand pearl & gold arch pillars
  ctx.fillStyle = PALETTE.pearl;
  ctx.beginPath();
  ctx.roundRect(-58, -195, 18, 200, 6);
  ctx.roundRect(40, -195, 18, 200, 6);
  ctx.fill();
  ctx.stroke();

  // Top storybook arch rainbow banner
  ctx.strokeStyle = biome.accentColor;
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(0, -182, 50, Math.PI, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, -182, 50, Math.PI, Math.PI * 2);
  ctx.stroke();

  // Floating star crown at top of arch
  const pulse = 1 + Math.sin(time * 5) * 0.12;
  drawTinyStar(ctx, 0, -236, 16 * pulse, PALETTE.goldBright);

  // Celebratory silk ribbon across arch (opens happily when crossed!)
  if (!finished) {
    ctx.strokeStyle = PALETTE.rosePink;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-40, -48);
    ctx.quadraticCurveTo(0, -40 + Math.sin(time * 5) * 5, 40, -48);
    ctx.stroke();
  }

  ctx.restore();
}

function drawRainbowRibbonTrail(
  ctx: CanvasRenderingContext2D,
  points: readonly { x: number; y: number; age: number }[],
  cameraX: number,
  groundY: number,
) {
  ctx.save();
  RAINBOW_RIBBON_COLORS.forEach((col, band) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    points.forEach((pt, idx) => {
      const sx = pt.x - cameraX;
      const sy = groundY - pt.y + (band - 2.5) * 5;
      if (idx === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
  });
  ctx.restore();
}

function drawWorldParticles(
  ctx: CanvasRenderingContext2D,
  particles: readonly WorldParticle[],
  cameraX: number,
  groundY: number,
) {
  for (const p of particles) {
    const sx = p.x - cameraX;
    const sy = groundY - p.y;
    ctx.save();
    ctx.globalAlpha = p.alpha;
    if (p.shape === 'star') {
      drawTinyStar(ctx, sx, sy, p.size, p.color);
    } else if (p.shape === 'heart') {
      drawHeart(ctx, sx, sy, p.size * 1.1, p.color);
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawAmbientBiomeParticles(
  ctx: CanvasRenderingContext2D,
  width: number,
  groundY: number,
  biome: BiomeDefinition,
  time: number,
) {
  const count = 14;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const speedX = biome.ambientParticle === 'snow' ? 18 : 34;
    const px = (((i * 157 - time * speedX + Math.sin(time + i) * 28) % (width + 60)) + (width + 60)) % (width + 60) - 30;
    const py =
      biome.ambientParticle === 'bubble'
        ? groundY - (((i * 83 + time * 26) % (groundY - 40)) + 20)
        : (((i * 71 + time * (biome.ambientParticle === 'snow' ? 32 : 22)) % (groundY - 20)) + 16);

    if (biome.ambientParticle === 'petal') {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.cottonPink : PALETTE.blushPink;
      ctx.beginPath();
      ctx.ellipse(px, py, 6, 3.5, time * 2 + i, 0, Math.PI * 2);
      ctx.fill();
    } else if (biome.ambientParticle === 'snow') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(px, py, 3.5 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    } else if (biome.ambientParticle === 'bubble') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.fillStyle = 'rgba(201, 164, 247, 0.25)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, 7 + (i % 4) * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (biome.ambientParticle === 'butterfly') {
      const wing = 4 + Math.abs(Math.sin(time * 9 + i)) * 5;
      ctx.fillStyle = i % 2 === 0 ? PALETTE.rosePink : PALETTE.lavender;
      ctx.beginPath();
      ctx.ellipse(px - 3, py, wing, 4, -0.3, 0, Math.PI * 2);
      ctx.ellipse(px + 3, py, wing, 4, 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      drawTinyStar(ctx, px, py, 4 + Math.sin(time * 4 + i) * 1.5, PALETTE.goldBright);
    }
  }
  ctx.restore();
}
