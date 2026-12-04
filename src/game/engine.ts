import type { BiomeId, RideMode, RidePace } from './catalog';
import {
  appendEndlessSegment,
  generateCourse,
  getPaceSpeed,
  PHYSICS,
  type CheerFriend,
  type CourseCollectible,
  type CourseObstacle,
} from './course';
import { PALETTE, RAINBOW_RIBBON_COLORS } from './palette';
import type { HorseMood } from './drawHorse';
import type { RideRewardSummary } from '../state/saveStore';

export type ParticleShape = 'star' | 'heart' | 'dot' | 'petal' | 'splash' | 'ring';

export interface WorldParticle {
  x: number; // world X
  y: number; // offset above ground (positive = up)
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  shape: ParticleShape;
  gravity: number;
}

export interface RainbowTrailPoint {
  x: number;
  y: number;
  age: number;
}

export interface CheerToast {
  text: string;
  age: number;
  maxAge: number;
}

export interface EngineCallbacks {
  onHoofbeat?: (stepIndex: number, isBoosted: boolean) => void;
  onJump?: (isDouble: boolean) => void;
  onCollect?: (streak: number, kind: CourseCollectible['kind']) => void;
  onRainbowGallop?: () => void;
  onGentleStumble?: () => void;
  onSplash?: () => void;
  onFirework?: () => void;
  onFinish?: (summary: RideRewardSummary) => void;
}

export class RideEngine {
  readonly biomeId: BiomeId;
  readonly mode: RideMode;
  pace: RidePace;

  worldX = 0;
  jumpY = 0; // height above ground (>= 0)
  verticalVel = 0;
  jumpsUsed = 0;
  jumpBufferTimer = 0;
  coyoteTimer = 0;

  gaitPhase = 0;
  lastHoofStep = -1;
  elapsed = 0;

  boostCharge = 0;
  boostTimer = 0;
  stumbleTimer = 0;
  celebrateTimer = 0;
  fireworkCooldown = 0;
  finished = false;
  finishReported = false;

  score = 0;
  starsCollected = 0;
  carrotsCollected = 0;
  applesCollected = 0;
  jumpsCleared = 0;
  collectStreak = 0;
  streakDecayTimer = 0;

  finishX: number;
  endlessCursorX: number;
  endlessChunkCount = 1;
  nextIds = { obstacle: 5000, collectible: 10000, friend: 2000 };

  obstacles: CourseObstacle[];
  collectibles: CourseCollectible[];
  friends: CheerFriend[];
  particles: WorldParticle[] = [];
  rainbowTrail: RainbowTrailPoint[] = [];
  toast: CheerToast | null = null;

  private callbacks: EngineCallbacks;

  constructor(
    biomeId: BiomeId,
    mode: RideMode,
    pace: RidePace,
    callbacks: EngineCallbacks = {},
    seedOffset = 0,
  ) {
    this.biomeId = biomeId;
    this.mode = mode;
    this.pace = pace;
    this.callbacks = callbacks;

    const course = generateCourse(biomeId, seedOffset);
    this.finishX = course.finishX;
    this.endlessCursorX = course.finishX - 400;
    this.obstacles = course.obstacles;
    this.collectibles = course.collectibles;
    this.friends = course.friends;
  }

  setPace(pace: RidePace) {
    this.pace = pace;
  }

  get isBoosted(): boolean {
    return this.boostTimer > 0;
  }

  get canActivateBoost(): boolean {
    return !this.finished && this.boostTimer <= 0 && this.boostCharge >= PHYSICS.boostChargeRequired;
  }

  get progress(): number {
    if (this.mode === 'endless') return 0;
    return Math.max(0, Math.min(1, this.worldX / this.finishX));
  }

  get mood(): HorseMood {
    if (this.finished) return 'excited';
    if (this.stumbleTimer > 0) return 'oops';
    if (this.boostTimer > 0) return 'excited';
    return 'happy';
  }

  requestJump() {
    if (this.finished) return;
    this.jumpBufferTimer = PHYSICS.jumpBufferSeconds;
    this.tryExecuteJump();
  }

  activateRainbowGallop(): boolean {
    if (!this.canActivateBoost) return false;
    this.boostCharge = 0;
    this.boostTimer = PHYSICS.boostDurationSeconds;
    this.showToast('🌈 Rainbow Gallop!');
    this.callbacks.onRainbowGallop?.();
    this.spawnBurst(this.worldX, this.jumpY + 64, 18, 'star', [...RAINBOW_RIBBON_COLORS]);
    return true;
  }

  private tryExecuteJump() {
    const canGroundJump = this.jumpY <= 0.5 || this.coyoteTimer > 0;
    if (canGroundJump && this.jumpsUsed === 0) {
      this.verticalVel = PHYSICS.jumpVelocity;
      this.jumpY = Math.max(1, this.jumpY);
      this.jumpsUsed = 1;
      this.jumpBufferTimer = 0;
      this.coyoteTimer = 0;
      this.callbacks.onJump?.(false);
      this.spawnBurst(this.worldX - 18, 6, 7, 'dot', [PALETTE.goldBright, PALETTE.lavender, PALETTE.sparkleWhite]);
      return;
    }

    // Starlight Flutter (double-jump mid-air!)
    if (this.jumpsUsed === 1 && this.jumpY > 8) {
      this.verticalVel = Math.max(this.verticalVel * 0.25, 0) + PHYSICS.doubleJumpVelocity;
      this.jumpsUsed = 2;
      this.jumpBufferTimer = 0;
      this.callbacks.onJump?.(true);
      this.spawnBurst(this.worldX, this.jumpY + 26, 12, 'star', [
        PALETTE.goldBright,
        PALETTE.blushPink,
        PALETTE.aquaPastel,
      ]);
    }
  }

  showToast(text: string) {
    this.toast = { text, age: 0, maxAge: 1.5 };
  }

  step(rawDt: number) {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    if (dt === 0) return;

    this.elapsed += dt;

    if (this.toast) {
      this.toast.age += dt;
      if (this.toast.age >= this.toast.maxAge) {
        this.toast = null;
      }
    }

    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
    if (this.streakDecayTimer > 0) {
      this.streakDecayTimer = Math.max(0, this.streakDecayTimer - dt);
      if (this.streakDecayTimer === 0) this.collectStreak = 0;
    }

    // Horizontal riding speed (smooth slowdown after crossing finish arch)
    const baseSpeed = getPaceSpeed(this.pace);
    let speed = baseSpeed;
    if (this.boostTimer > 0) speed *= PHYSICS.boostMultiplier;
    if (this.stumbleTimer > 0) speed *= 0.78;
    if (this.finished) {
      this.celebrateTimer += dt;
      speed = Math.max(0, baseSpeed * Math.max(0, 1 - this.celebrateTimer * 0.75));
      this.fireworkCooldown -= dt;
      if (this.fireworkCooldown <= 0 && this.celebrateTimer < 6) {
        this.fireworkCooldown = 0.55;
        this.spawnFirework(this.worldX + 60 + (Math.random() - 0.4) * 340, 170 + Math.random() * 140);
        this.callbacks.onFirework?.();
      }
    }

    this.worldX += speed * dt;

    // Extend Endless Free Ride smoothly ahead of the player
    if (this.mode === 'endless' && this.worldX + 1900 > this.endlessCursorX) {
      const seg = appendEndlessSegment(
        this.biomeId,
        this.endlessCursorX,
        2400,
        this.endlessChunkCount++,
        this.nextIds,
      );
      this.obstacles.push(...seg.obstacles);
      this.collectibles.push(...seg.collectibles);
      this.friends.push(...seg.friends);
      this.endlessCursorX += 2400;

      // Trim far-behind items to keep Endless rides feather-light for hours
      const cutoff = this.worldX - 900;
      this.obstacles = this.obstacles.filter((o) => o.x + o.width > cutoff);
      this.collectibles = this.collectibles.filter((c) => !c.collected && c.x > cutoff);
      this.friends = this.friends.filter((f) => f.x > cutoff);
    }

    // Gait animation & gentle synced hoofbeats
    if (speed > 20) {
      this.gaitPhase += (speed / 34) * dt;
      if (this.jumpY <= 1) {
        const stepIdx = Math.floor(this.gaitPhase / Math.PI);
        if (stepIdx !== this.lastHoofStep) {
          this.lastHoofStep = stepIdx;
          this.callbacks.onHoofbeat?.(stepIdx, this.isBoosted);
          this.spawnHoofDust();
        }
      }
    }

    // Vertical jump arc & coyote / jump buffer handling
    if (this.jumpY > 0 || this.verticalVel > 0) {
      this.jumpY += this.verticalVel * dt;
      this.verticalVel -= PHYSICS.gravity * dt;

      if (this.jumpY <= 0) {
        this.jumpY = 0;
        this.verticalVel = 0;
        this.jumpsUsed = 0;
        this.coyoteTimer = PHYSICS.coyoteSeconds;
        this.spawnHoofDust();
      }
    } else {
      this.coyoteTimer = PHYSICS.coyoteSeconds;
    }

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      if (this.jumpY <= 0.5 && this.jumpsUsed === 0) {
        this.tryExecuteJump();
      }
    }

    // Rainbow Gallop trailing ribbon behind hooves
    if (this.boostTimer > 0) {
      this.rainbowTrail.push({ x: this.worldX - 38, y: this.jumpY + 46, age: 0 });
      if (Math.random() < 0.45) {
        this.spawnBurst(this.worldX - 34, this.jumpY + 42, 1, 'star', [...RAINBOW_RIBBON_COLORS]);
      }
    }
    for (const pt of this.rainbowTrail) pt.age += dt;
    this.rainbowTrail = this.rainbowTrail.filter((pt) => pt.age < 0.55);

    // Check obstacles (joyful clear or zero-punishment playful petal hop!)
    this.updateObstacles(dt);

    // Check collectibles (with extra magnet radius during Rainbow Gallop!)
    this.updateCollectibles(dt);

    // Check Finish Arch in Trail Ride mode
    if (this.mode === 'trail' && !this.finished && this.worldX >= this.finishX) {
      this.finished = true;
      this.celebrateTimer = 0;
      this.showToast('🎉 Royal Finish!');
      this.spawnFirework(this.worldX + 40, 210);
      this.spawnFirework(this.worldX + 160, 250);
      if (!this.finishReported) {
        this.finishReported = true;
        this.callbacks.onFinish?.(this.buildRewardSummary());
      }
    }

    // Update particles
    for (const p of this.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= p.gravity * dt;
      p.alpha = Math.max(0, 1 - p.life / p.maxLife);
    }
    this.particles = this.particles.filter((p) => p.life < p.maxLife);
  }

  private updateObstacles(dt: number) {
    // Generous kid-friendly hitbox (slightly inset from visual horse so close clears ALWAYS feel triumphant!)
    const horseLeft = this.worldX - 24;
    const horseRight = this.worldX + 26;

    for (const obs of this.obstacles) {
      if (obs.petalBurst > 0) obs.petalBurst = Math.max(0, obs.petalBurst - dt);

      const obsLeft = obs.x + 8;
      const obsRight = obs.x + obs.width - 8;

      if (!obs.cleared && !obs.brushed && horseRight > obsLeft && horseLeft < obsRight) {
        // Forgiving clearance height (brook is splashable!)
        const neededHeight = obs.kind === 'brook' ? 14 : obs.height - 14;
        if (this.jumpY < neededHeight) {
          if (this.isBoosted) {
            // During Rainbow Gallop, magic sparkles lift you clean over!
            obs.cleared = true;
            obs.petalBurst = 1;
            this.jumpsCleared++;
            this.score += 60;
            this.spawnBurst(obs.x + obs.width * 0.5, obs.height + 16, 12, 'star', [
              ...RAINBOW_RIBBON_COLORS,
            ]);
          } else if (obs.kind === 'brook') {
            // Splashing through a brook is pure fun!
            obs.cleared = true;
            this.jumpsCleared++;
            this.score += 35;
            this.showToast('💦 Splashy Fun!');
            this.callbacks.onSplash?.();
            this.spawnBurst(obs.x + obs.width * 0.5, 16, 14, 'splash', [
              PALETTE.skyPastel,
              PALETTE.aquaPastel,
              PALETTE.sparkleWhite,
            ]);
          } else {
            // Zero-failure gentle playful hop: hurdle blooms flower petals!
            obs.brushed = true;
            obs.petalBurst = 1;
            this.stumbleTimer = 0.45;
            this.verticalVel = Math.max(this.verticalVel, 320);
            this.jumpY = Math.max(this.jumpY, 6);
            this.showToast('🌸 Whoopsie! Keep Going!');
            this.callbacks.onGentleStumble?.();
            this.spawnBurst(obs.x + obs.width * 0.5, obs.height, 14, 'petal', [
              PALETTE.cottonPink,
              PALETTE.lavender,
              PALETTE.goldBright,
            ]);
          }
        }
      }

      // Award clean jump celebration as horse passes the hurdle
      if (!obs.cleared && !obs.brushed && horseLeft > obsRight) {
        obs.cleared = true;
        this.jumpsCleared++;
        this.score += 50;
        const praises = ['✨ Lovely Leap!', '⭐ Super Jump!', '💜 Graceful!', '🌟 Woohoo!'];
        this.showToast(praises[this.jumpsCleared % praises.length]);
        this.spawnBurst(this.worldX, this.jumpY + 34, 8, 'star', [
          PALETTE.goldBright,
          PALETTE.blushPink,
          PALETTE.lavender,
        ]);
      }
    }
  }

  private updateCollectibles(dt: number) {
    const magnetRadius = this.isBoosted ? 190 : 84;
    const pickupRadius = this.isBoosted ? 82 : 66;
    const horseCenterX = this.worldX + 8;
    const horseCenterY = this.jumpY + 62;

    for (const c of this.collectibles) {
      if (c.collected) continue;
      const bobY = c.yOffset + Math.sin(this.elapsed * 3.8 + c.bobPhase) * 8;
      const dx = horseCenterX - c.x;
      const dy = horseCenterY - bobY;
      const dist = Math.hypot(dx, dy);

      if (dist < magnetRadius && dist > pickupRadius) {
        const pull = (this.isBoosted ? 520 : 210) * dt;
        c.x += (dx / dist) * pull;
        c.yOffset += (dy / dist) * pull;
      }

      if (dist <= pickupRadius) {
        c.collected = true;
        this.collectStreak++;
        this.streakDecayTimer = 2.4;

        if (c.kind === 'star') {
          this.starsCollected++;
          this.score += 20;
        } else if (c.kind === 'carrot') {
          this.carrotsCollected++;
          this.score += 30;
        } else if (c.kind === 'apple') {
          this.applesCollected++;
          this.score += 35;
        } else {
          this.starsCollected++;
          this.score += 40;
        }

        if (this.boostTimer <= 0) {
          this.boostCharge = Math.min(PHYSICS.boostChargeRequired, this.boostCharge + 1);
        }

        this.callbacks.onCollect?.(this.collectStreak - 1, c.kind);
        const shape: ParticleShape = c.kind === 'heart' ? 'heart' : 'star';
        this.spawnBurst(c.x, bobY, 8, shape, [
          PALETTE.goldBright,
          PALETTE.rosePink,
          PALETTE.lavender,
          PALETTE.sparkleWhite,
        ]);
      }
    }
  }

  buildRewardSummary(): RideRewardSummary {
    const totalObstacles = Math.max(1, this.obstacles.length);
    const clearRatio = this.jumpsCleared / totalObstacles;
    // Always celebratory! Every finish gives at least 1 shiny star; great rides earn 2 or 3!
    let starsAwarded: 1 | 2 | 3 = 1;
    if (this.mode === 'endless') {
      if (this.score >= 700 || this.jumpsCleared >= 8) starsAwarded = 3;
      else if (this.score >= 300 || this.jumpsCleared >= 4) starsAwarded = 2;
    } else {
      if (clearRatio >= 0.72 || this.score >= 720) starsAwarded = 3;
      else if (clearRatio >= 0.4 || this.score >= 380) starsAwarded = 2;
    }

    return {
      biomeId: this.biomeId,
      mode: this.mode,
      starsAwarded,
      score: this.score,
      jumpsCleared: this.jumpsCleared,
      starsCollected: this.starsCollected,
      carrotsCollected: this.carrotsCollected,
      applesCollected: this.applesCollected,
    };
  }

  private spawnHoofDust() {
    this.particles.push({
      x: this.worldX - 18,
      y: 6,
      vx: -45 - Math.random() * 35,
      vy: 30 + Math.random() * 35,
      size: 6 + Math.random() * 4,
      color: this.isBoosted ? PALETTE.blushPink : PALETTE.pearl,
      alpha: 0.75,
      life: 0,
      maxLife: 0.45,
      shape: 'dot',
      gravity: 40,
    });
  }

  spawnBurst(
    worldX: number,
    y: number,
    count: number,
    shape: ParticleShape,
    colors: readonly string[],
  ) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = 70 + Math.random() * 140;
      this.particles.push({
        x: worldX,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed + 70,
        size: 5 + Math.random() * 5,
        color: colors[i % colors.length],
        alpha: 1,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.35,
        shape,
        gravity: shape === 'splash' ? 420 : 180,
      });
    }
  }

  spawnFirework(worldX: number, y: number) {
    const colors = [
      PALETTE.rosePink,
      PALETTE.goldBright,
      PALETTE.lavender,
      PALETTE.aquaPastel,
      PALETTE.sparkleWhite,
    ];
    for (let i = 0; i < 20; i++) {
      const angle = (Math.PI * 2 * i) / 20;
      const speed = 90 + Math.random() * 130;
      this.particles.push({
        x: worldX,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 6 + Math.random() * 4,
        color: colors[i % colors.length],
        alpha: 1,
        life: 0,
        maxLife: 0.9 + Math.random() * 0.4,
        shape: i % 3 === 0 ? 'heart' : 'star',
        gravity: 110,
      });
    }
  }
}
