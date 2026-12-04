import {
  getHairById,
  getHorseById,
  getManeById,
  getOutfitById,
  getSkinById,
  getTackById,
} from './catalog';
import { PALETTE, RAINBOW_RIBBON_COLORS } from './palette';
import type { HorseStyleConfig, RiderStyleConfig } from '../state/saveStore';

export type HorseMood = 'happy' | 'bliss' | 'munching' | 'excited' | 'oops';

export interface DrawHorseOptions {
  x: number;
  y: number; // hoof ground baseline
  scale?: number;
  gaitPhase: number;
  airborne?: boolean;
  verticalVel?: number;
  isMoving?: boolean;
  rainbowBoost?: boolean;
  showRider?: boolean;
  mood?: HorseMood;
  time?: number;
  shineLevel?: number;
  lookAngle?: number; // subtle head nod/look in stable
  horseStyle: HorseStyleConfig;
  riderStyle: RiderStyleConfig;
}

/**
 * Renders an articulated, storybook-cute pastel horse + optional rider onto a 2D Canvas.
 * Follows Unicorn Kingdom's art rules:
 * - Soft plum ink outlines (#3B264F), never harsh black (#000000).
 * - Big sparkling eyes with white upper-left catchlights & rosy blushing cheeks.
 * - Articulated 4-leg stride + tuck-in jump arc + flowing animated mane/tail.
 */
export function drawHorseAndRider(ctx: CanvasRenderingContext2D, opts: DrawHorseOptions) {
  const {
    x,
    y,
    scale = 1,
    gaitPhase,
    airborne = false,
    verticalVel = 0,
    isMoving = true,
    rainbowBoost = false,
    showRider = true,
    mood = 'happy',
    time = 0,
    shineLevel = 80,
    lookAngle = 0,
    horseStyle,
    riderStyle,
  } = opts;

  const horse = getHorseById(horseStyle.horseId);
  const mane = getManeById(horseStyle.maneId);
  const tack = getTackById(horseStyle.tackId);
  const outfit = getOutfitById(riderStyle.outfitId);
  const skinColor = getSkinById(riderStyle.skinId);
  const hairColor = getHairById(riderStyle.hairId);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft body bob & jump pitch
  const idleBreath = Math.sin(time * 2.4) * 1.8;
  const strideBob = isMoving && !airborne ? Math.abs(Math.sin(gaitPhase)) * -6.5 : idleBreath;
  const bodyPitch = airborne
    ? Math.max(-0.26, Math.min(0.2, -verticalVel / 2200))
    : isMoving
      ? Math.sin(gaitPhase) * 0.045
      : 0;

  // Rainbow aura behind horse when Rainbow Gallop is active
  if (rainbowBoost) {
    const glow = ctx.createRadialGradient(0, -64, 14, 0, -64, 92);
    glow.addColorStop(0, 'rgba(255, 229, 127, 0.45)');
    glow.addColorStop(0.55, 'rgba(242, 121, 184, 0.22)');
    glow.addColorStop(1, 'rgba(201, 164, 247, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -64, 92, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.translate(0, strideBob);
  ctx.rotate(bodyPitch);

  // Compute articulated leg angles (far-back, far-front, near-back, near-front)
  const legs = computeLegKinematics(gaitPhase, isMoving, airborne, verticalVel);

  // 1. Far legs (slightly shaded for natural depth)
  drawHorseLeg(ctx, -30, -45, legs.backFar, horse.coatShade, horse.hoof, horse.pattern === 'sock' ? horse.patternColor : null);
  drawHorseLeg(ctx, 26, -46, legs.frontFar, horse.coatShade, horse.hoof, horse.pattern === 'sock' ? horse.patternColor : null);

  // 2. Flowing animated tail
  drawTail(ctx, -45, -69, mane, time, isMoving, rainbowBoost, horseStyle.accessoryId === 'satinBows', tack.blanket);

  // 3. Optional far fairy butterfly wing (behind body)
  if (horseStyle.accessoryId === 'butterflyWings') {
    drawFairyWing(ctx, -8, -78, time, true, rainbowBoost);
  }

  // 4. Rounded storybook torso
  ctx.save();
  ctx.fillStyle = horse.coat;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, -60, 48, 25, -0.04, 0, Math.PI * 2);
  ctx.fill();

  // Warm belly shadow + glossy top highlight inside torso
  ctx.save();
  ctx.clip();
  ctx.fillStyle = horse.coatShade;
  ctx.beginPath();
  ctx.ellipse(0, -40, 48, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = horse.coatHighlight;
  ctx.beginPath();
  ctx.ellipse(6, -77, 36, 10, -0.05, 0, Math.PI * 2);
  ctx.fill();

  // Coat markings (dapples, heart, pinto patches, stars)
  drawCoatMarkings(ctx, horse.pattern, horse.patternColor);
  ctx.restore();

  // Re-stroke torso outline cleanly
  ctx.stroke();
  ctx.restore();

  // 5. Saddle blanket & royal saddle (shown whenever rider rides or in boutique/home; kept light & cozy in stable too)
  drawSaddleAndBlanket(ctx, tack, showRider);

  // 6. Rider seated in saddle (drawn before near wing / neck overlap)
  if (showRider) {
    drawRider(ctx, {
      outfit,
      skinColor,
      hairColor,
      gaitPhase,
      airborne,
      verticalVel,
      isMoving,
      time,
    });
  }

  // 7. Near legs
  drawHorseLeg(ctx, -23, -44, legs.backNear, horse.coat, horse.hoof, horse.pattern === 'sock' ? horse.patternColor : null);
  drawHorseLeg(ctx, 32, -45, legs.frontNear, horse.coat, horse.hoof, horse.pattern === 'sock' ? horse.patternColor : null);

  // 8. Near fairy wing (in front of saddle)
  if (horseStyle.accessoryId === 'butterflyWings') {
    drawFairyWing(ctx, -4, -74, time, false, rainbowBoost);
  }

  // 9. Graceful arched neck & cute expressive head
  const headNod =
    mood === 'munching'
      ? Math.sin(time * 16) * 0.1
      : isMoving && !airborne
        ? Math.sin(gaitPhase - 0.6) * 0.06
        : Math.sin(time * 2.1) * 0.03 + lookAngle;

  ctx.save();
  ctx.translate(34, -71);
  ctx.rotate(headNod);

  // Flowing neck mane (behind neck)
  drawNeckMane(ctx, mane, time, isMoving, rainbowBoost);

  // Neck polygon with smooth curves + seamless shoulder blend
  ctx.fillStyle = horse.coat;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-14, 15);
  ctx.quadraticCurveTo(-5, -18, 7, -32);
  ctx.lineTo(24, -26);
  ctx.quadraticCurveTo(18, 4, 8, 20);
  ctx.closePath();
  ctx.fill();

  // Stroke only front & back edges of neck so shoulder blends naturally into chest
  ctx.beginPath();
  ctx.moveTo(-12, 10);
  ctx.quadraticCurveTo(-5, -18, 7, -32);
  ctx.moveTo(24, -26);
  ctx.quadraticCurveTo(18, 4, 9, 18);
  ctx.stroke();

  // Cute ears (behind head)
  const earWiggle = mood === 'bliss' || mood === 'excited' ? Math.sin(time * 14) * 0.12 : 0;
  drawEar(ctx, 11, -36, -0.3 + earWiggle, horse.coatShade, PALETTE.blushPink);

  // Head + velvet muzzle
  ctx.save();
  ctx.translate(18, -28);
  ctx.rotate(0.14);

  // Main rounded head
  ctx.fillStyle = horse.coat;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(2, 0, 18, 14, 0.15, 0, Math.PI * 2);
  ctx.fill();

  // Soft muzzle
  ctx.fillStyle = horse.muzzle;
  ctx.beginPath();
  ctx.ellipse(20, 6, 12.5, 10.5, 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Blend bridge between skull and muzzle cleanly
  ctx.fillStyle = horse.coat;
  ctx.beginPath();
  ctx.ellipse(6, 0, 14, 12.5, 0.12, 0, Math.PI * 2);
  ctx.fill();

  // Re-stroke head curve
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(2, 0, 15.5, Math.PI * 0.72, Math.PI * 1.98);
  ctx.stroke();

  // Optional forehead blaze
  if (horse.pattern === 'blaze' || horse.pattern === 'heart') {
    ctx.fillStyle = horse.patternColor;
    ctx.beginPath();
    ctx.ellipse(13, -3, 6, 3.2, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cute nostril & happy smile (animated when munching!)
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.ellipse(25, 4, 2.2, 1.5, -0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  if (mood === 'munching') {
    const chew = Math.abs(Math.sin(time * 16)) * 3;
    ctx.arc(21, 10, 4.2, 0.15, Math.PI * 0.85);
    ctx.moveTo(19, 12 + chew * 0.5);
    ctx.lineTo(24, 12 + chew * 0.5);
  } else {
    ctx.arc(21, 8.5, 5.2, 0.2, Math.PI * 0.78);
  }
  ctx.stroke();

  // Soft pink blushing cheek!
  ctx.fillStyle = mood === 'bliss' ? 'rgba(255, 148, 194, 0.72)' : 'rgba(255, 148, 194, 0.48)';
  ctx.beginPath();
  ctx.ellipse(9, 7, 5.8, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Big sparkling storybook eye with upper-left white catchlight!
  drawCuteEye(ctx, 8, -2, horse.eyeIris, mood, time);

  // Golden bridle strap & sparkling cheek gem
  if (showRider) {
    ctx.strokeStyle = tack.bridle;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(2, -11);
    ctx.lineTo(14, 10);
    ctx.moveTo(11, 8);
    ctx.lineTo(23, 10);
    ctx.stroke();

    // Reins trailing gently back to rider
    ctx.strokeStyle = tack.bridle;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, 10);
    ctx.quadraticCurveTo(-8, 22, -32, 18);
    ctx.stroke();

    ctx.fillStyle = tack.gem;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(13, 8.5, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Front ear
  drawEar(ctx, -4, -12, 0.08 + earWiggle, horse.coat, PALETTE.blushPink);

  // Cute forelock curl
  drawForelock(ctx, 4, -12, mane);

  // Head Accessory (Unicorn Horn, Flower Crown, Royal Tiara, Satin Bows!)
  drawHeadAccessory(ctx, horseStyle.accessoryId, time, tack.blanket);

  ctx.restore(); // end head
  ctx.restore(); // end neck

  // Coat sparkle glints when well-brushed
  if (shineLevel >= 70) {
    const sparkleAlpha = Math.min(1, (shineLevel - 65) / 35) * (0.55 + 0.45 * Math.sin(time * 5));
    drawTinyStar(ctx, -18, -68, 5, `rgba(255, 255, 255, ${sparkleAlpha.toFixed(2)})`);
    drawTinyStar(ctx, 12, -56, 4, `rgba(255, 229, 127, ${(sparkleAlpha * 0.9).toFixed(2)})`);
  }

  ctx.restore();
}

interface LegPose {
  upper: number;
  lower: number;
}

function computeLegKinematics(
  phase: number,
  isMoving: boolean,
  airborne: boolean,
  verticalVel: number,
): { backFar: LegPose; backNear: LegPose; frontFar: LegPose; frontNear: LegPose } {
  if (airborne) {
    const climbing = verticalVel > -40;
    return {
      frontNear: { upper: climbing ? -0.95 : -0.45, lower: climbing ? 1.25 : 0.65 },
      frontFar: { upper: climbing ? -0.78 : -0.3, lower: climbing ? 1.12 : 0.5 },
      backNear: { upper: climbing ? 0.68 : 0.35, lower: climbing ? 0.35 : 0.2 },
      backFar: { upper: climbing ? 0.52 : 0.2, lower: climbing ? 0.25 : 0.15 },
    };
  }
  if (!isMoving) {
    return {
      frontNear: { upper: 0.04, lower: -0.02 },
      frontFar: { upper: -0.06, lower: 0.04 },
      backNear: { upper: -0.05, lower: 0.04 },
      backFar: { upper: 0.06, lower: -0.03 },
    };
  }

  const legAt = (offset: number, isFront: boolean): LegPose => {
    const s = Math.sin(phase + offset);
    const c = Math.cos(phase + offset);
    const upper = s * (isFront ? 0.56 : 0.48);
    const kneeBend = Math.max(0, c) * (isFront ? 0.65 : 0.42);
    return { upper, lower: isFront ? kneeBend : -kneeBend * 0.55 };
  };

  return {
    frontNear: legAt(0, true),
    frontFar: legAt(Math.PI * 0.85, true),
    backNear: legAt(Math.PI * 1.15, false),
    backFar: legAt(Math.PI * 0.25, false),
  };
}

function drawHorseLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  pose: LegPose,
  coatColor: string,
  hoofColor: string,
  sockColor: string | null,
) {
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(pose.upper);

  // Upper leg
  ctx.fillStyle = coatColor;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.8;
  roundPill(ctx, -6, -2, 12, 24, 6);
  ctx.fill();
  ctx.stroke();

  // Lower leg & hoof
  ctx.translate(0, 19);
  ctx.rotate(pose.lower);

  ctx.fillStyle = sockColor ?? coatColor;
  roundPill(ctx, -5, -2, 10, 22, 5);
  ctx.fill();
  ctx.stroke();

  // Cute pastel hoof
  ctx.fillStyle = hoofColor;
  ctx.beginPath();
  ctx.roundRect(-6, 17, 13, 8, [3, 4, 4, 4]);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawCoatMarkings(ctx: CanvasRenderingContext2D, pattern: string, color: string) {
  ctx.fillStyle = color;
  if (pattern === 'dapple') {
    const spots = [
      [-26, -64, 6.5],
      [-14, -55, 5],
      [-32, -52, 4.5],
      [14, -66, 5.5],
      [25, -56, 4.8],
    ];
    for (const [sx, sy, r] of spots) {
      ctx.globalAlpha = 0.62;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (pattern === 'heart') {
    ctx.globalAlpha = 0.8;
    drawHeart(ctx, -24, -61, 8.5, color);
    ctx.globalAlpha = 1;
  } else if (pattern === 'pinto') {
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.ellipse(-26, -64, 16, 12, -0.3, 0, Math.PI * 2);
    ctx.ellipse(22, -55, 14, 11, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (pattern === 'starry') {
    drawTinyStar(ctx, -26, -62, 6, color);
    drawTinyStar(ctx, -16, -54, 4, PALETTE.lavender);
    drawTinyStar(ctx, 22, -62, 5, color);
  }
}

function drawSaddleAndBlanket(
  ctx: CanvasRenderingContext2D,
  tack: ReturnType<typeof getTackById>,
  showFullSaddle: boolean,
) {
  ctx.save();
  // Embroidered royal saddle blanket
  ctx.fillStyle = tack.blanket;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(-24, -84, 46, 31, [12, 12, 10, 10]);
  ctx.fill();
  ctx.stroke();

  // Golden border trim inside blanket
  ctx.strokeStyle = tack.blanketTrim;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-20, -80, 38, 23, [8, 8, 7, 7]);
  ctx.stroke();

  // Cute embroidered star on blanket corner
  drawTinyStar(ctx, -12, -64, 4.8, tack.blanketTrim);

  if (showFullSaddle) {
    // Cozy sculpted saddle
    ctx.fillStyle = tack.saddle;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-17, -85);
    ctx.quadraticCurveTo(-2, -74, 15, -85);
    ctx.quadraticCurveTo(18, -72, 10, -64);
    ctx.quadraticCurveTo(-2, -60, -14, -65);
    ctx.quadraticCurveTo(-21, -74, -17, -85);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawTail(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  mane: ReturnType<typeof getManeById>,
  time: number,
  isMoving: boolean,
  rainbowBoost: boolean,
  hasBow: boolean,
  bowColor: string,
) {
  const swish = Math.sin(time * (isMoving ? 9 : 2.6)) * (isMoving ? 0.24 : 0.14);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(swish);

  if (mane.isRainbow || rainbowBoost) {
    RAINBOW_RIBBON_COLORS.slice(0, 4).forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, i * 2);
      ctx.bezierCurveTo(-24, -4 + i * 5, -38, 12 + i * 6, -34 - i * 2, 34 + i * 3);
      ctx.bezierCurveTo(-20, 30 + i * 4, -12, 16 + i * 2, 2, 8 + i * 2);
      ctx.closePath();
      ctx.fill();
      if (i === 0 || i === 3) ctx.stroke();
    });
  } else {
    ctx.fillStyle = mane.primary;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(2, -2);
    ctx.bezierCurveTo(-24, -10, -40, 14, -34, 40);
    ctx.bezierCurveTo(-18, 34, -10, 20, 2, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = mane.secondary;
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.bezierCurveTo(-16, 0, -28, 14, -25, 32);
    ctx.bezierCurveTo(-16, 26, -10, 16, 0, 8);
    ctx.closePath();
    ctx.fill();
  }

  if (hasBow) {
    drawRibbonBow(ctx, -4, 2, bowColor);
  }
  ctx.restore();
}

function drawNeckMane(
  ctx: CanvasRenderingContext2D,
  mane: ReturnType<typeof getManeById>,
  time: number,
  isMoving: boolean,
  rainbowBoost: boolean,
) {
  const flutter = Math.sin(time * (isMoving ? 11 : 3)) * 3.5;
  ctx.save();
  const colors =
    mane.isRainbow || rainbowBoost
      ? [PALETTE.rosePink, PALETTE.goldBright, PALETTE.aquaPastel, PALETTE.lavender]
      : [mane.primary, mane.secondary, mane.primary, mane.secondary];

  colors.forEach((color, idx) => {
    const py = -26 + idx * 10;
    ctx.fillStyle = color;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(6 - idx * 3, py);
    ctx.quadraticCurveTo(-14 - flutter, py - 2, -20 - flutter * 0.8, py + 11);
    ctx.quadraticCurveTo(-6, py + 14, 3 - idx * 3, py + 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });
  ctx.restore();
}

function drawForelock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  mane: ReturnType<typeof getManeById>,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = mane.isRainbow ? PALETTE.rosePink : mane.primary;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(14, -5, 16, 7);
  ctx.quadraticCurveTo(6, 6, 0, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawEar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  outerColor: string,
  innerColor: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = outerColor;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-4, 4);
  ctx.quadraticCurveTo(-2, -11, 3, -12);
  ctx.quadraticCurveTo(8, -8, 6, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = innerColor;
  ctx.beginPath();
  ctx.moveTo(-1, 2);
  ctx.quadraticCurveTo(0, -6, 2.5, -7);
  ctx.quadraticCurveTo(4.5, -4, 3.5, 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCuteEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  irisColor: string,
  mood: HorseMood,
  time: number,
) {
  ctx.save();
  ctx.translate(x, y);

  // Periodic natural blink
  const blinkCycle = time % 4.3;
  const isBlinking = blinkCycle > 4.15;

  if (mood === 'bliss' || isBlinking) {
    ctx.strokeStyle = PALETTE.eyeDark;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 1, 5.2, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Big glossy storybook eye
  ctx.fillStyle = PALETTE.eyeDark;
  ctx.beginPath();
  ctx.ellipse(0, 0, 5.2, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Colored iris glow at bottom half
  ctx.fillStyle = irisColor;
  ctx.beginPath();
  ctx.ellipse(0.4, 1.8, 3.8, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Signature Unicorn Kingdom upper-left white catchlight!
  ctx.fillStyle = PALETTE.sparkleWhite;
  ctx.beginPath();
  ctx.arc(-1.6, -2.1, 2.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(1.7, 1.5, 0.9, 0, Math.PI * 2);
  ctx.fill();

  // Cute little curved eyelashes
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-4, -4);
  ctx.lineTo(-6.5, -5.5);
  ctx.moveTo(-2, -5.5);
  ctx.lineTo(-3.5, -7.5);
  ctx.stroke();

  ctx.restore();
}

function drawHeadAccessory(
  ctx: CanvasRenderingContext2D,
  accessoryId: HorseStyleConfig['accessoryId'],
  time: number,
  accentColor: string,
) {
  if (accessoryId === 'unicornHorn') {
    ctx.save();
    ctx.translate(10, -11);
    ctx.rotate(0.42);
    const grad = ctx.createLinearGradient(0, 0, 0, -24);
    grad.addColorStop(0, PALETTE.goldBright);
    grad.addColorStop(0.55, PALETTE.blushPink);
    grad.addColorStop(1, PALETTE.sparkleWhite);
    ctx.fillStyle = grad;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-4.8, 2);
    ctx.lineTo(0, -24);
    ctx.lineTo(4.8, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Spiral shimmer stripes
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-3.2, -4);
    ctx.lineTo(3.2, -6);
    ctx.moveTo(-2.2, -11);
    ctx.lineTo(2.2, -13);
    ctx.stroke();

    // Tip twinkle
    const pulse = 0.6 + 0.4 * Math.sin(time * 6);
    drawTinyStar(ctx, 0, -25, 4.5 * pulse + 2, PALETTE.goldBright);
    ctx.restore();
  } else if (accessoryId === 'flowerCrown') {
    const petals = [
      { x: 0, y: -13, c: PALETTE.rosePink },
      { x: 7, y: -12, c: PALETTE.goldBright },
      { x: 13, y: -9, c: PALETTE.lavender },
    ];
    for (const f of petals) {
      drawFlower(ctx, f.x, f.y, 4.5, f.c);
    }
  } else if (accessoryId === 'royalTiara') {
    ctx.save();
    ctx.translate(7, -13);
    ctx.rotate(0.18);
    ctx.fillStyle = PALETTE.goldBright;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-9, 3);
    ctx.lineTo(-7, -7);
    ctx.lineTo(-2, -1);
    ctx.lineTo(0, -11);
    ctx.lineTo(2, -1);
    ctx.lineTo(7, -7);
    ctx.lineTo(9, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.rosePink;
    ctx.beginPath();
    ctx.arc(0, -3, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (accessoryId === 'satinBows') {
    drawRibbonBow(ctx, -1, -13, accentColor);
  }
}

function drawFairyWing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  isFar: boolean,
  rainbowBoost: boolean,
) {
  const flap = Math.sin(time * (rainbowBoost ? 14 : 7.5)) * (isFar ? 0.2 : 0.28);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((isFar ? -0.35 : -0.15) + flap);
  ctx.globalAlpha = isFar ? 0.68 : 0.86;

  const grad = ctx.createLinearGradient(-34, -36, 6, 8);
  grad.addColorStop(0, PALETTE.aquaPastel);
  grad.addColorStop(0.5, PALETTE.lavender);
  grad.addColorStop(1, PALETTE.blushPink);

  ctx.fillStyle = grad;
  ctx.strokeStyle = PALETTE.purpleRoyal;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-18, -42, -52, -32, -40, -6);
  ctx.bezierCurveTo(-30, 8, -12, 8, 0, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Lower wing petal
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.bezierCurveTo(-24, 6, -34, 24, -18, 24);
  ctx.bezierCurveTo(-6, 24, 0, 12, 0, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawRider(
  ctx: CanvasRenderingContext2D,
  opts: {
    outfit: ReturnType<typeof getOutfitById>;
    skinColor: string;
    hairColor: string;
    gaitPhase: number;
    airborne: boolean;
    verticalVel: number;
    isMoving: boolean;
    time: number;
  },
) {
  const { outfit, skinColor, hairColor, gaitPhase, airborne, isMoving, time } = opts;
  const bounce = isMoving && !airborne ? Math.sin(gaitPhase * 2) * 1.8 : 0;
  // Two-point forward lean when jumping!
  const lean = airborne ? 0.26 : isMoving ? 0.08 : 0.02;

  ctx.save();
  ctx.translate(-3, -84 + bounce);
  ctx.rotate(lean);

  // Flowing royal cape or fairy wings behind rider
  if (outfit.hasCape) {
    const wave = Math.sin(time * (isMoving ? 10 : 3)) * 5;
    ctx.fillStyle = outfit.top;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-4, -22);
    ctx.quadraticCurveTo(-26, -12 + wave * 0.4, -36, 4 + wave);
    ctx.quadraticCurveTo(-18, 6, -6, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  if (outfit.hasWings) {
    drawFairyWing(ctx, -6, -18, time + 0.6, false, false);
  }

  // Rider leg & boot in stirrup
  ctx.fillStyle = outfit.bottom;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(-5, -3, 14, 15, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = outfit.boots;
  ctx.beginPath();
  ctx.roundRect(-2, 10, 11, 13, [4, 4, 5, 3]);
  ctx.fill();
  ctx.stroke();

  // Flowing princess skirt detail when wearing princess/fairy gown
  if (outfit.id === 'princess' || outfit.id === 'fairy') {
    ctx.fillStyle = outfit.bottom;
    ctx.beginPath();
    ctx.moveTo(-11, -6);
    ctx.quadraticCurveTo(-18, 12, -4, 13);
    ctx.lineTo(10, 9);
    ctx.quadraticCurveTo(8, -2, 4, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Torso tunic / princess bodice
  ctx.fillStyle = outfit.top;
  ctx.beginPath();
  ctx.roundRect(-10, -27, 20, 24, [9, 9, 6, 6]);
  ctx.fill();
  ctx.stroke();

  // Golden sash / royal trim
  ctx.strokeStyle = outfit.trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-6, -24);
  ctx.lineTo(7, -8);
  ctx.stroke();

  // Arm holding reins cheerfully
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.2;
  ctx.fillStyle = outfit.top;
  ctx.beginPath();
  ctx.roundRect(3, -23, 16, 8, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = skinColor;
  ctx.beginPath();
  ctx.arc(19, -19, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Flowing hair back ponytail/curls
  const hairWave = Math.sin(time * (isMoving ? 11 : 3)) * 3;
  ctx.fillStyle = hairColor;
  ctx.beginPath();
  ctx.moveTo(-8, -36);
  ctx.quadraticCurveTo(-22, -30 + hairWave, -22, -16 + hairWave);
  ctx.quadraticCurveTo(-12, -16, -6, -26);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cute round head
  ctx.fillStyle = skinColor;
  ctx.beginPath();
  ctx.arc(1, -38, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hair bangs
  ctx.fillStyle = hairColor;
  ctx.beginPath();
  ctx.arc(0, -40, 11.6, Math.PI * 0.9, Math.PI * 2.02);
  ctx.quadraticCurveTo(3, -39, -6, -34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Rider cute smiling face
  ctx.fillStyle = PALETTE.eyeDark;
  ctx.beginPath();
  ctx.arc(5.5, -37.5, 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.sparkleWhite;
  ctx.beginPath();
  ctx.arc(5, -38.1, 0.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 148, 194, 0.55)';
  ctx.beginPath();
  ctx.ellipse(6.5, -34, 2.8, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(7, -34.5, 2.8, 0.15, Math.PI * 0.8);
  ctx.stroke();

  // Headgear (Tiara, Crown, Riding Helmet, Flower Halo)
  if (outfit.headgear === 'tiara' || outfit.headgear === 'crown') {
    ctx.fillStyle = PALETTE.goldBright;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-7, -47);
    ctx.lineTo(-5, -55);
    ctx.lineTo(-1, -50);
    ctx.lineTo(1, -58);
    ctx.lineTo(3, -50);
    ctx.lineTo(7, -55);
    ctx.lineTo(9, -47);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = outfit.headgear === 'tiara' ? PALETTE.rosePink : PALETTE.purpleBright;
    ctx.beginPath();
    ctx.arc(1, -51, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (outfit.headgear === 'helmet') {
    ctx.fillStyle = outfit.boots;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -40, 12.6, Math.PI * 0.95, Math.PI * 2.08);
    ctx.lineTo(16, -42);
    ctx.lineTo(10, -40);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = outfit.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -40, 10, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (outfit.headgear === 'flowerHalo') {
    drawFlower(ctx, -4, -48, 3.6, PALETTE.rosePink);
    drawFlower(ctx, 2, -50, 3.8, PALETTE.goldBright);
    drawFlower(ctx, 8, -48, 3.6, PALETTE.lavender);
  }

  ctx.restore();
}

export function drawTinyStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.4;
    const angle = (i * Math.PI) / 4;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(-size, -size * 0.3, -size * 0.55, -size, 0, -size * 0.35);
  ctx.bezierCurveTo(size * 0.55, -size, size, -size * 0.3, 0, size * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFlower(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  petalColor: string,
) {
  ctx.save();
  ctx.fillStyle = petalColor;
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r * 0.7, cy + Math.sin(a) * r * 0.7, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.goldBright;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRibbonBow(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(-5, 0, 5, 3.2, -0.25, 0, Math.PI * 2);
  ctx.ellipse(5, 0, 5, 3.2, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PALETTE.goldBright;
  ctx.beginPath();
  ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function roundPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
