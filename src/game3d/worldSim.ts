import type { BiomeId, RideMode, RidePace } from '../game/catalog';
import { PALETTE, RAINBOW_RIBBON_COLORS } from '../game/palette';
import type { RideRewardSummary } from '../state/saveStore';
import {
  generateWorldLayout3D,
  WORLD_3D,
  type WorldLayout3D,
} from './worldLayout';

export interface ControlInput3D {
  /** Forward/backward throttle: -1..+1 (push joystick forward or W/Up = +1) */
  throttle: number;
  /** Steering input: -1 (left) .. +1 (right) */
  steer: number;
  /** Optional direct camera-relative joystick vector (used for intuitive iPad 360° thumb stick!) */
  stickX?: number;
  stickY?: number;
  /** Hold to gently speed up into a lively canter */
  sprint?: boolean;
}

export interface Particle3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface WorldSimCallbacks {
  onHoofbeat?: (stepIndex: number, boosted: boolean) => void;
  onJump?: (isDouble: boolean) => void;
  onCollect?: (streak: number) => void;
  onRainbowGallop?: () => void;
  onGentleStumble?: () => void;
  onSplash?: () => void;
  onSayHi?: () => void;
  onFirework?: () => void;
  onLapComplete?: (lap: number) => void;
  onActivityWin?: (summary: RideRewardSummary) => void;
}

/**
 * Pure TypeScript 3D Riding Simulation Engine.
 * Runs headlessly in Vitest and drives the Three.js 3D scene at 60fps in the browser/iPad!
 */
export class WorldSim3D {
  readonly biomeId: BiomeId;
  mode: RideMode;
  pace: RidePace;
  readonly layout: WorldLayout3D;

  // Horse transform & velocity (Y is height above ground)
  x = 0;
  y = 0;
  z: number = WORLD_3D.trackRz; // Starts right at the South Royal Start/Finish Arch!
  heading = Math.PI * 0.5; // Facing East (+X) along the Grand Oval Racetrack!
  speed = 0;
  vy = 0;

  jumpsUsed = 0;
  jumpBuffer = 0;
  gaitPhase = 0;
  lastHoofStep = -1;
  elapsed = 0;

  boostCharge = 0;
  boostTimer = 0;
  stumbleTimer = 0;
  sayHiTimer = 0;
  splashCooldown = 0;
  fireworkPadCooldown = 0;
  nearStablePad = false;
  nearFireworksPad = false;

  // Activity progress (Race Laps / Jump Show / Free Explore)
  nextCheckpointIndex = 1;
  checkpointsPassedInLap = 0;
  lapsCompleted = 0;
  jumpShowNextOrder = 0;
  jumpShowCompleted = 0;
  activityWon = false;

  // Scores & collected treats
  score = 0;
  starsCollected = 0;
  carrotsCollected = 0;
  applesCollected = 0;
  jumpsCleared = 0;
  collectStreak = 0;
  streakTimer = 0;

  toast: { text: string; age: number; maxAge: number } | null = null;
  particles: Particle3D[] = [];
  rainbowTrail: { x: number; y: number; z: number; age: number }[] = [];

  private callbacks: WorldSimCallbacks;

  constructor(
    biomeId: BiomeId,
    mode: RideMode,
    pace: RidePace,
    callbacks: WorldSimCallbacks = {},
  ) {
    this.biomeId = biomeId;
    this.mode = mode;
    this.pace = pace;
    this.callbacks = callbacks;
    this.layout = generateWorldLayout3D(biomeId);
    this.resetSpawnForMode(mode);
  }

  setPace(pace: RidePace) {
    this.pace = pace;
  }

  setMode(mode: RideMode) {
    this.mode = mode;
    this.activityWon = false;
    this.lapsCompleted = 0;
    this.checkpointsPassedInLap = 0;
    this.nextCheckpointIndex = 1;
    this.jumpShowNextOrder = 0;
    this.jumpShowCompleted = 0;
    this.resetSpawnForMode(mode);
    if (mode === 'race') {
      this.showToast('🏁 Track Race! Follow the golden rings!');
    } else if (mode === 'jumping') {
      this.showToast('⭐ Show-Jumping Ring! Leap the sparkling hurdles!');
    } else {
      this.showToast('🌈 Free Explore! Ride anywhere in Starlight Valley!');
    }
  }

  private resetSpawnForMode(mode: RideMode) {
    this.y = 0;
    this.vy = 0;
    this.speed = 0;
    if (mode === 'jumping') {
      // Place horse gracefully at the South entrance of the Center Show-Jumping Ring
      this.x = -22;
      this.z = 16;
      this.heading = Math.PI * 0.42;
    } else {
      // Place horse just ahead of the South Royal Start Arch on the oval track
      this.x = -5;
      this.z = WORLD_3D.trackRz;
      this.heading = Math.PI * 0.5;
    }
  }

  get isBoosted(): boolean {
    return this.boostTimer > 0;
  }

  get canActivateBoost(): boolean {
    return this.boostTimer <= 0 && this.boostCharge >= WORLD_3D.boostChargeRequired;
  }

  /** World target coordinate for optional gentle compass / arrow guidance */
  get activeGuideTarget(): { x: number; z: number } | null {
    if (this.mode === 'race') {
      const cp = this.layout.checkpoints[this.nextCheckpointIndex % this.layout.checkpoints.length];
      return cp ? { x: cp.x, z: cp.z } : null;
    }
    if (this.mode === 'jumping') {
      const target = this.layout.hurdles.find(
        (h) => h.zone === 'arena' && h.orderIndex === this.jumpShowNextOrder % WORLD_3D.jumpShowTarget,
      );
      return target ? { x: target.x, z: target.z } : null;
    }
    return null;
  }

  showToast(text: string) {
    this.toast = { text, age: 0, maxAge: 2.1 };
  }

  requestJump() {
    this.jumpBuffer = 0.2;
    this.tryExecuteJump();
  }

  activateRainbowGallop(): boolean {
    if (!this.canActivateBoost) return false;
    this.boostCharge = 0;
    this.boostTimer = WORLD_3D.boostDuration;
    this.showToast('🌈 Rainbow Gallop!');
    this.callbacks.onRainbowGallop?.();
    this.spawnBurst(this.x, this.y + 1.8, this.z, 22, [...RAINBOW_RIBBON_COLORS], 6.5);
    return true;
  }

  triggerSayHi() {
    this.sayHiTimer = 0.75;
    this.callbacks.onSayHi?.();
    this.spawnBurst(this.x + Math.sin(this.heading) * 1.4, this.y + 2.2, this.z + Math.cos(this.heading) * 1.4, 10, [
      PALETTE.rosePink,
      PALETTE.goldBright,
      PALETTE.lavender,
    ], 4.2);

    let cheeredAny = false;
    for (const c of this.layout.critters) {
      if (Math.hypot(c.x - this.x, c.z - this.z) < 16) {
        c.cheerTimer = 1.6;
        cheeredAny = true;
        this.spawnBurst(c.x, 1.5, c.z, 8, [PALETTE.rosePink, PALETTE.blushPink, PALETTE.goldBright], 4.5);
      }
    }

    if (this.nearFireworksPad) {
      this.launchCastleFireworks();
      return;
    }

    this.showToast(cheeredAny ? '💖 Your friends waved back!' : '🐴 Neigh! Hello Valley!');
  }

  launchCastleFireworks() {
    this.fireworkPadCooldown = 3.0;
    this.showToast('🎆 Royal Castle Fireworks!');
    this.callbacks.onFirework?.();
    const cx = this.layout.castlePos.x;
    const cz = this.layout.castlePos.z + 8;
    this.spawnBurst(cx - 10, 18, cz, 26, [...RAINBOW_RIBBON_COLORS], 11);
    this.spawnBurst(cx + 10, 21, cz, 26, [PALETTE.goldBright, PALETTE.rosePink, PALETTE.aquaPastel], 11);
    this.spawnBurst(cx, 25, cz - 4, 30, [PALETTE.lavender, PALETTE.goldBright, PALETTE.sparkleWhite], 12);
    this.score += 50;
  }

  private tryExecuteJump() {
    if (this.y <= 0.05 && this.jumpsUsed === 0) {
      this.vy = WORLD_3D.jumpVelocity;
      this.y = Math.max(0.06, this.y);
      this.jumpsUsed = 1;
      this.jumpBuffer = 0;
      this.callbacks.onJump?.(false);
      this.spawnBurst(this.x, 0.3, this.z, 8, [PALETTE.goldBright, PALETTE.lavender], 3.2);
      return;
    }

    // Starlight Flutter double-jump mid-air!
    if (this.jumpsUsed === 1 && this.y > 0.3) {
      this.vy = Math.max(this.vy * 0.25, 0) + WORLD_3D.doubleJumpVelocity;
      this.jumpsUsed = 2;
      this.jumpBuffer = 0;
      this.callbacks.onJump?.(true);
      this.spawnBurst(this.x, this.y + 0.8, this.z, 12, [
        PALETTE.goldBright,
        PALETTE.cottonPink,
        PALETTE.aquaPastel,
      ], 4.8);
    }
  }

  step(rawDt: number, input: ControlInput3D, cameraYaw = this.heading) {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    if (dt === 0) return;
    this.elapsed += dt;

    if (this.toast) {
      this.toast.age += dt;
      if (this.toast.age >= this.toast.maxAge) this.toast = null;
    }
    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    if (this.sayHiTimer > 0) this.sayHiTimer = Math.max(0, this.sayHiTimer - dt);
    if (this.splashCooldown > 0) this.splashCooldown = Math.max(0, this.splashCooldown - dt);
    if (this.fireworkPadCooldown > 0) {
      this.fireworkPadCooldown = Math.max(0, this.fireworkPadCooldown - dt);
    }
    if (this.streakTimer > 0) {
      this.streakTimer = Math.max(0, this.streakTimer - dt);
      if (this.streakTimer === 0) this.collectStreak = 0;
    }

    // 1. Kid-friendly steering & velocity
    let maxForward = this.pace === 'canter' ? WORLD_3D.canterSpeed : WORLD_3D.trotSpeed;
    if (input.sprint) maxForward = WORLD_3D.canterSpeed * 1.08;
    if (this.isBoosted) maxForward *= WORLD_3D.boostMultiplier;
    if (this.stumbleTimer > 0) maxForward *= 0.72;

    const stickMag = Math.hypot(input.stickX ?? 0, input.stickY ?? 0);
    if (stickMag > 0.14) {
      // Intuitive 360° camera-relative steering for iPad thumbstick!
      // stickY < 0 = push stick UP (away from camera), stickX > 0 = RIGHT
      const sx = input.stickX ?? 0;
      const sy = input.stickY ?? 0;
      const forwardX = Math.sin(cameraYaw);
      const forwardZ = Math.cos(cameraYaw);
      const rightX = -Math.cos(cameraYaw);
      const rightZ = Math.sin(cameraYaw);

      const moveX = forwardX * -sy + rightX * sx;
      const moveZ = forwardZ * -sy + rightZ * sx;
      const desiredHeading = Math.atan2(moveX, moveZ);
      const deltaAngle = normalizeAngle(desiredHeading - this.heading);
      const maxTurn = WORLD_3D.turnRate * 2.1 * dt;
      this.heading = normalizeAngle(
        this.heading + Math.max(-maxTurn, Math.min(maxTurn, deltaAngle)),
      );

      const targetSpeed = maxForward * Math.min(1, stickMag);
      this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 6.5);
    } else {
      // Classic keyboard / arcade steering (A/D turn, W/S throttle)
      const turnInput = Math.max(-1, Math.min(1, input.steer));
      if (Math.abs(turnInput) > 0.02) {
        this.heading = normalizeAngle(this.heading - turnInput * WORLD_3D.turnRate * dt);
      }
      const throttle = Math.max(-1, Math.min(1, input.throttle));
      const targetSpeed =
        throttle > 0.05
          ? maxForward * throttle
          : throttle < -0.05
            ? -WORLD_3D.reverseSpeed * Math.abs(throttle)
            : 0;
      this.speed += (targetSpeed - this.speed) * Math.min(1, dt * (throttle === 0 ? 5.2 : 6.0));
    }

    // Move smoothly along heading
    this.x += Math.sin(this.heading) * this.speed * dt;
    this.z += Math.cos(this.heading) * this.speed * dt;

    // Gentle valley boundary fence (never gets stuck — softly slides along the perimeter!)
    const distFromOrigin = Math.hypot(this.x, this.z);
    if (distFromOrigin > WORLD_3D.valleyRadius) {
      const k = WORLD_3D.valleyRadius / distFromOrigin;
      this.x *= k;
      this.z *= k;
    }

    // Keep horse smoothly outside the solid castle keep & barn walls
    this.pushOutCircle(this.layout.castlePos.x, this.layout.castlePos.z, 13.5);
    this.pushOutCircle(this.layout.stablePos.x, this.layout.stablePos.z, 10.5);
    this.pushOutCircle(this.layout.gazeboPos.x, this.layout.gazeboPos.z, 6.2);

    // 2. Vertical jump arc
    if (this.y > 0 || this.vy > 0) {
      this.y += this.vy * dt;
      this.vy -= WORLD_3D.gravity * dt;
      if (this.y <= 0) {
        this.y = 0;
        this.vy = 0;
        this.jumpsUsed = 0;
        this.spawnBurst(this.x, 0.2, this.z, 5, [PALETTE.pearl, PALETTE.lavenderSoft], 2.5);
      }
    }

    if (this.jumpBuffer > 0) {
      this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
      if (this.y <= 0.05 && this.jumpsUsed === 0) {
        this.tryExecuteJump();
      }
    }

    // 3. Gait stride & hoofbeats
    const absSpeed = Math.abs(this.speed);
    if (absSpeed > 0.8) {
      this.gaitPhase += (absSpeed * 0.62) * dt;
      if (this.y <= 0.06) {
        const stepIdx = Math.floor(this.gaitPhase / Math.PI);
        if (stepIdx !== this.lastHoofStep) {
          this.lastHoofStep = stepIdx;
          this.callbacks.onHoofbeat?.(stepIdx, this.isBoosted);
        }
      }
    }

    // 4. Rainbow Gallop ribbon trail
    if (this.isBoosted) {
      this.rainbowTrail.push({
        x: this.x - Math.sin(this.heading) * 1.4,
        y: this.y + 1.3,
        z: this.z - Math.cos(this.heading) * 1.4,
        age: 0,
      });
      if (Math.random() < 0.4) {
        this.spawnBurst(this.x, this.y + 1.2, this.z, 1, [...RAINBOW_RIBBON_COLORS], 2.8);
      }
    }
    for (const pt of this.rainbowTrail) pt.age += dt;
    this.rainbowTrail = this.rainbowTrail.filter((pt) => pt.age < 0.75);

    // 5. Hurdles, Checkpoints, Collectibles, Splash Brook, Landmarks & Critters!
    this.updateHurdles(dt);
    this.updateTrackCheckpoints();
    this.updateCollectibles(dt);
    this.updateLandmarksAndWater();
    this.updateCritters(dt);

    // 6. 3D Particles
    for (const p of this.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= p.gravity * dt;
      if (p.y < 0.1) p.y = 0.1;
    }
    this.particles = this.particles.filter((p) => p.life < p.maxLife);
  }

  private pushOutCircle(cx: number, cz: number, minRadius: number) {
    const dx = this.x - cx;
    const dz = this.z - cz;
    const dist = Math.hypot(dx, dz);
    if (dist < minRadius && dist > 0.001) {
      this.x = cx + (dx / dist) * minRadius;
      this.z = cz + (dz / dist) * minRadius;
    }
  }

  private updateHurdles(dt: number) {
    for (const h of this.layout.hurdles) {
      if (h.clearedCooldown > 0) {
        h.clearedCooldown = Math.max(0, h.clearedCooldown - dt);
        continue;
      }

      // Transform horse position into hurdle's local frame (local X along bar, local Z across bar)
      const dx = this.x - h.x;
      const dz = this.z - h.z;
      const cosR = Math.cos(-h.rotationY);
      const sinR = Math.sin(-h.rotationY);
      const localX = dx * cosR - dz * sinR;
      const localZ = dx * sinR + dz * cosR;

      if (Math.abs(localX) < h.width * 0.52 && Math.abs(localZ) < 1.35) {
        const requiredClear = h.height * 0.62;
        if (this.y >= requiredClear || this.isBoosted) {
          // Clean, celebratory jump!
          h.clearedCooldown = 2.4;
          this.jumpsCleared++;
          this.score += 75;
          if (this.boostTimer <= 0) {
            this.boostCharge = Math.min(WORLD_3D.boostChargeRequired, this.boostCharge + 1);
          }
          this.spawnBurst(h.x, h.height + 1.2, h.z, 16, [...RAINBOW_RIBBON_COLORS], 6.0);
          this.callbacks.onCollect?.(this.jumpsCleared);

          if (this.mode === 'jumping' && h.zone === 'arena') {
            this.jumpShowCompleted++;
            if (h.orderIndex === this.jumpShowNextOrder % WORLD_3D.jumpShowTarget) {
              this.jumpShowNextOrder++;
            }
            if (this.jumpShowCompleted >= WORLD_3D.jumpShowTarget && !this.activityWon) {
              this.activityWon = true;
              this.showToast('🏆 Show-Jumping Champion!');
              this.launchCastleFireworks();
              this.callbacks.onActivityWin?.(this.buildRewardSummary(3));
            } else {
              this.showToast(`⭐ Jump ${this.jumpShowCompleted} of ${WORLD_3D.jumpShowTarget}!`);
            }
          } else {
            const praises = ['✨ Lovely Leap!', '⭐ Super Jump!', '💜 Graceful!', '🌟 Woohoo!'];
            this.showToast(praises[this.jumpsCleared % praises.length]);
          }
        } else {
          // Zero-failure playful hop over the pole with flower petals!
          h.clearedCooldown = 1.6;
          this.stumbleTimer = 0.4;
          this.vy = Math.max(this.vy, 5.8);
          this.y = Math.max(this.y, 0.25);
          this.callbacks.onGentleStumble?.();
          this.showToast('🌸 Whoopsie! Hop over!');
          this.spawnBurst(h.x, h.height, h.z, 12, [
            PALETTE.cottonPink,
            PALETTE.lavender,
            PALETTE.goldBright,
          ], 4.8);
        }
      }
    }
  }

  private updateTrackCheckpoints() {
    const cps = this.layout.checkpoints;
    const targetCp = cps[this.nextCheckpointIndex % cps.length];
    if (!targetCp) return;

    const dist = Math.hypot(this.x - targetCp.x, this.z - targetCp.z);
    if (dist < WORLD_3D.trackHalfWidth + 2.8) {
      this.checkpointsPassedInLap++;
      this.score += 30;
      this.spawnBurst(targetCp.x, 2.5, targetCp.z, 10, [
        PALETTE.goldBright,
        PALETTE.lavender,
        PALETTE.rosePink,
      ], 5.2);
      this.callbacks.onCollect?.(this.checkpointsPassedInLap);

      // Crossing index 0 (the Grand Royal Finish Arch) after hitting at least 7 checkpoints finishes a lap!
      if (targetCp.index === 0 && this.checkpointsPassedInLap >= cps.length - 2) {
        this.lapsCompleted++;
        this.checkpointsPassedInLap = 0;
        this.score += 150;
        this.callbacks.onLapComplete?.(this.lapsCompleted);
        this.spawnBurst(targetCp.x, 5.5, targetCp.z, 26, [...RAINBOW_RIBBON_COLORS], 9.5);

        if (this.mode === 'race' && this.lapsCompleted >= WORLD_3D.raceTotalLaps && !this.activityWon) {
          this.activityWon = true;
          this.showToast('🏆 Royal Track Champion!');
          this.callbacks.onActivityWin?.(this.buildRewardSummary(3));
        } else {
          this.showToast(
            this.mode === 'race'
              ? `🏁 Lap ${this.lapsCompleted} of ${WORLD_3D.raceTotalLaps}!`
              : `🎉 Lap ${this.lapsCompleted} Complete!`,
          );
        }
      }

      this.nextCheckpointIndex = (targetCp.index + 1) % cps.length;
    }
  }

  private updateCollectibles(dt: number) {
    const magnetRange = this.isBoosted ? 9.5 : 4.2;
    const pickupRange = this.isBoosted ? 3.2 : 2.5;

    for (const c of this.layout.collectibles) {
      if (c.collected) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) {
          c.collected = false;
        }
        continue;
      }

      const dx = this.x - c.x;
      const dy = this.y + 1.4 - c.y;
      const dz = this.z - c.z;
      const dist = Math.hypot(dx, dy, dz);

      if (dist < magnetRange && dist > pickupRange) {
        const pull = (this.isBoosted ? 20 : 8) * dt;
        c.x += (dx / dist) * pull;
        c.z += (dz / dist) * pull;
      }

      if (dist <= pickupRange) {
        c.collected = true;
        c.respawnTimer = 20; // Gentle respawn so open valley stays full of treats!
        this.collectStreak++;
        this.streakTimer = 2.6;

        if (c.kind === 'carrot') {
          this.carrotsCollected++;
          this.score += 30;
        } else if (c.kind === 'apple') {
          this.applesCollected++;
          this.score += 35;
        } else {
          this.starsCollected++;
          this.score += 20;
        }

        if (this.boostTimer <= 0) {
          this.boostCharge = Math.min(WORLD_3D.boostChargeRequired, this.boostCharge + 1);
        }

        this.callbacks.onCollect?.(this.collectStreak - 1);
        this.spawnBurst(c.x, c.y, c.z, 10, [
          PALETTE.goldBright,
          PALETTE.rosePink,
          PALETTE.lavender,
        ], 4.5);
      }
    }
  }

  private updateLandmarksAndWater() {
    // Check Castle Fireworks Pad & Royal Stable Welcome Pad
    const fwPad = this.layout.pads.find((p) => p.id === 'fireworks');
    const stPad = this.layout.pads.find((p) => p.id === 'stable');

    this.nearFireworksPad = fwPad
      ? Math.hypot(this.x - fwPad.x, this.z - fwPad.z) <= fwPad.radius
      : false;
    this.nearStablePad = stPad
      ? Math.hypot(this.x - stPad.x, this.z - stPad.z) <= stPad.radius
      : false;

    if (this.nearFireworksPad && this.fireworkPadCooldown <= 0) {
      this.launchCastleFireworks();
    }

    // Center sparkling fountain pond or southern brook splashing!
    const inCenterPond =
      Math.hypot(this.x - this.layout.pondPos.x, this.z - this.layout.pondPos.z) <
      this.layout.pondRadius;
    const nearBrook =
      Math.abs(this.z - 61) < 3.6 && Math.abs(this.x) < 52 && Math.abs(this.x) > 5.5; // outside dry bridge!

    if ((inCenterPond || nearBrook) && this.y < 0.4 && Math.abs(this.speed) > 2 && this.splashCooldown <= 0) {
      this.splashCooldown = 0.45;
      this.callbacks.onSplash?.();
      this.spawnBurst(this.x, 0.5, this.z, 8, [
        PALETTE.skyPastel,
        PALETTE.aquaPastel,
        PALETTE.sparkleWhite,
      ], 4.2);
    }
  }

  private updateCritters(dt: number) {
    for (const c of this.layout.critters) {
      if (c.cheerTimer > 0) c.cheerTimer = Math.max(0, c.cheerTimer - dt);

      if (c.kind === 'foal' || c.kind === 'bunny') {
        const orbitR = c.kind === 'foal' ? 4.2 : 2.6;
        const spd = c.kind === 'foal' ? 0.55 : 0.75;
        const a = this.elapsed * spd + c.phase;
        const nx = c.homeX + Math.cos(a) * orbitR;
        const nz = c.homeZ + Math.sin(a) * orbitR;
        c.heading = Math.atan2(nx - c.x, nz - c.z);
        c.x = nx;
        c.z = nz;
      }

      // Friendly automatic wave when riding right past!
      if (c.cheerTimer <= 0 && Math.hypot(c.x - this.x, c.z - this.z) < 7.5) {
        c.cheerTimer = 1.4;
        this.spawnBurst(c.x, 1.5, c.z, 5, [PALETTE.rosePink, PALETTE.goldBright], 3.5);
      }
    }
  }

  buildRewardSummary(forceStars?: 1 | 2 | 3): RideRewardSummary {
    let starsAwarded: 1 | 2 | 3 = forceStars ?? 1;
    if (!forceStars) {
      if (this.score >= 420 || this.lapsCompleted >= 1 || this.jumpsCleared >= 5) starsAwarded = 3;
      else if (this.score >= 160 || this.jumpsCleared >= 2) starsAwarded = 2;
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

  spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    colors: readonly string[],
    speedScale = 5.0,
  ) {
    for (let i = 0; i < count; i++) {
      const yaw = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const elev = 0.25 + Math.random() * 0.85;
      const spd = speedScale * (0.6 + Math.random() * 0.7);
      this.particles.push({
        x,
        y,
        z,
        vx: Math.cos(yaw) * spd,
        vy: elev * spd + 1.5,
        vz: Math.sin(yaw) * spd,
        size: 0.22 + Math.random() * 0.22,
        color: colors[i % colors.length],
        life: 0,
        maxLife: 0.65 + Math.random() * 0.45,
        gravity: 9.5,
      });
    }
  }
}

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}
