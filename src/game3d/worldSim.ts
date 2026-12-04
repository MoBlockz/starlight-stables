import type { BiomeId, HorseId, RideMode, RidePace, RiderOutfitId } from '../game/catalog';
import { PALETTE, RAINBOW_RIBBON_COLORS } from '../game/palette';
import type { RideRewardSummary } from '../state/saveStore';
import { projectOntoTrack } from './tracks';
import {
  generateWorldLayout3D,
  WORLD_3D,
  type WorldLayout3D,
} from './worldLayout';

export interface ControlInput3D {
  throttle: number;
  steer: number;
  stickX?: number;
  stickY?: number;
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

export interface AiRacerState {
  id: string;
  name: string;
  horseId: HorseId;
  outfitId: RiderOutfitId;
  trackProgress: number; // 0..1 along spline
  lateralOffset: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  gaitPhase: number;
}

export interface FoalCompanionState {
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  gaitPhase: number;
  jumpY: number;
  vy: number;
}

export interface CozyQuestState {
  id: 'bunnies' | 'treats' | 'fireworks';
  icon: string;
  label: string;
  progress: number;
  goal: number;
  completedCount: number;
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
 * Pure TypeScript 3D Riding Simulation Engine (V2):
 * - Solid boundary & guardrail collision (track corridor, enclosed arena, valley perimeter, buildings & bridges)
 * - Non-circular spline elevation & bridges
 * - Track Race + Barrel Racing + Jump Show + Free Explore with Cozy Quests
 * - Following Baby Unicorn Foal companion + 2 Friendly AI Racing Pals!
 */
export class WorldSim3D {
  readonly biomeId: BiomeId;
  mode: RideMode;
  pace: RidePace;
  readonly layout: WorldLayout3D;

  // Horse transform (groundY follows bridges/hills; y = height above groundY)
  x = 0;
  groundY = 0;
  y = 0; // jump height above groundY (>= 0)
  z = 44;
  heading = Math.PI * 0.5;
  speed = 0;
  vy = 0;

  lastTrackSampleIndex = 0;
  jumpsUsed = 0;
  jumpBuffer = 0;
  gaitPhase = 0;
  lastHoofStep = -1;
  elapsed = 0;

  boostCharge = 0;
  boostTimer = 0;
  padBoostTimer = 0;
  stumbleTimer = 0;
  sayHiTimer = 0;
  splashCooldown = 0;
  fireworkPadCooldown = 0;
  nearStablePad = false;
  nearFireworksPad = false;

  // Activity progress
  nextCheckpointIndex = 1;
  checkpointsPassedInLap = 0;
  lapsCompleted = 0;
  jumpShowNextOrder = 0;
  jumpShowCompleted = 0;
  barrelsRoundedCount = 0;
  barrelDashReady = false;
  activityWon = false;

  // Scores & treats
  score = 0;
  starsCollected = 0;
  carrotsCollected = 0;
  applesCollected = 0;
  jumpsCleared = 0;
  collectStreak = 0;
  streakTimer = 0;

  // Companion Baby Foal & Friendly AI Racers & Cozy Quest
  foalEnabled = true;
  foal: FoalCompanionState;
  aiRacers: AiRacerState[];
  quest: CozyQuestState;

  toast: { text: string; age: number; maxAge: number } | null = null;
  particles: Particle3D[] = [];
  rainbowTrail: { x: number; y: number; z: number; age: number }[] = [];

  private callbacks: WorldSimCallbacks;

  constructor(
    biomeId: BiomeId,
    mode: RideMode,
    pace: RidePace,
    callbacks: WorldSimCallbacks = {},
    happyHorseBonus = false,
  ) {
    this.biomeId = biomeId;
    this.mode = mode;
    this.pace = pace;
    this.callbacks = callbacks;
    this.layout = generateWorldLayout3D(biomeId);

    this.foal = {
      x: 0,
      y: 0,
      z: 44,
      heading: Math.PI * 0.5,
      speed: 0,
      gaitPhase: 0,
      jumpY: 0,
      vy: 0,
    };

    this.aiRacers = [
      {
        id: 'ai-mia',
        name: 'Princess Mia',
        horseId: 'blossom',
        outfitId: 'princess',
        trackProgress: 0.02,
        lateralOffset: -2.4,
        x: 0,
        y: 0,
        z: 44,
        heading: Math.PI * 0.5,
        speed: 13.5,
        gaitPhase: 0,
      },
      {
        id: 'ai-leo',
        name: 'Prince Leo',
        horseId: 'buttercup',
        outfitId: 'prince',
        trackProgress: 0.035,
        lateralOffset: 2.4,
        x: 0,
        y: 0,
        z: 44,
        heading: Math.PI * 0.5,
        speed: 13.0,
        gaitPhase: 1.5,
      },
    ];

    this.quest = {
      id: 'bunnies',
      icon: '🐰',
      label: 'Find 4 Hiding Bunnies!',
      progress: 0,
      goal: 4,
      completedCount: 0,
    };

    this.resetSpawnForMode(mode);
    this.syncAiPositions(0);

    if (happyHorseBonus) {
      this.boostCharge = 2;
      this.showToast('✨ Happy Horse Bonus! +2 Rainbow Stars!');
    }
  }

  get worldY(): number {
    return this.groundY + this.y;
  }

  setPace(pace: RidePace) {
    this.pace = pace;
  }

  toggleFoal() {
    this.foalEnabled = !this.foalEnabled;
    this.showToast(this.foalEnabled ? '🦄 Baby Foal joined your ride!' : '🏠 Baby Foal is resting in the barn!');
  }

  setMode(mode: RideMode) {
    this.mode = mode;
    this.activityWon = false;
    this.lapsCompleted = 0;
    this.checkpointsPassedInLap = 0;
    this.nextCheckpointIndex = 1;
    this.jumpShowNextOrder = 0;
    this.jumpShowCompleted = 0;
    this.barrelsRoundedCount = 0;
    this.barrelDashReady = false;
    for (const b of this.layout.barrels) {
      b.rounded = false;
      b.angleAccum = 0;
      b.lastAngle = null;
    }

    this.resetSpawnForMode(mode);

    if (mode === 'race') {
      this.showToast(`🏁 ${this.layout.track.name}!`);
      // Line AI pals cheerfully right beside the start line!
      this.aiRacers[0].trackProgress = 0.015;
      this.aiRacers[1].trackProgress = 0.025;
    } else if (mode === 'jumping') {
      this.showToast('⭐ Show-Jumping Ring! Leap the 6 sparkling hurdles!');
    } else if (mode === 'barrels') {
      this.showToast('🛢️ Barrel Racing! Loop around all 3 striped barrels!');
    } else {
      this.showToast('🌈 Free Explore! Gates are open across the valley!');
    }
  }

  private resetSpawnForMode(mode: RideMode) {
    this.y = 0;
    this.vy = 0;
    this.speed = 0;
    if (mode === 'jumping') {
      this.x = -18;
      this.z = 12;
      this.groundY = 0;
      this.heading = Math.PI * 0.45;
    } else if (mode === 'barrels') {
      this.x = 0;
      this.z = 18;
      this.groundY = 0;
      this.heading = Math.PI; // Facing North (-Z) toward the 3 cloverleaf barrels!
    } else {
      const startSample = this.layout.track.samples[0];
      this.x = startSample.x;
      this.z = startSample.z;
      this.groundY = startSample.y;
      this.heading = startSample.heading;
      this.lastTrackSampleIndex = 0;
    }

    // Place companion baby foal neatly behind the hero horse
    this.foal.x = this.x - Math.sin(this.heading) * 3.4;
    this.foal.z = this.z - Math.cos(this.heading) * 3.4;
    this.foal.y = this.groundY;
    this.foal.heading = this.heading;
  }

  get isBoosted(): boolean {
    return this.boostTimer > 0 || this.padBoostTimer > 0;
  }

  get canActivateBoost(): boolean {
    return this.boostTimer <= 0 && this.boostCharge >= WORLD_3D.boostChargeRequired;
  }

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
    if (this.mode === 'barrels') {
      if (this.barrelDashReady) return { x: 0, z: 18 };
      const nextBarrel = this.layout.barrels.find((b) => !b.rounded);
      return nextBarrel ? { x: nextBarrel.x, z: nextBarrel.z } : null;
    }
    // In Free Explore, gently guide toward current Cozy Quest target!
    if (this.quest.id === 'bunnies') {
      const hidden = this.layout.critters.find((c) => c.kind === 'bunny' && !c.foundForQuest);
      return hidden ? { x: hidden.x, z: hidden.z } : null;
    }
    if (this.quest.id === 'fireworks') {
      const pad = this.layout.pads.find((p) => p.id === 'fireworks');
      return pad ? { x: pad.x, z: pad.z } : null;
    }
    return null;
  }

  showToast(text: string) {
    this.toast = { text, age: 0, maxAge: 2.3 };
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
    this.spawnBurst(this.x, this.worldY + 1.8, this.z, 22, [...RAINBOW_RIBBON_COLORS], 6.5);
    return true;
  }

  triggerSayHi() {
    this.sayHiTimer = 0.75;
    this.callbacks.onSayHi?.();
    this.spawnBurst(
      this.x + Math.sin(this.heading) * 1.4,
      this.worldY + 2.2,
      this.z + Math.cos(this.heading) * 1.4,
      10,
      [PALETTE.rosePink, PALETTE.goldBright, PALETTE.lavender],
      4.2,
    );

    if (this.foalEnabled && this.foal.jumpY <= 0.05) {
      this.foal.vy = 8.2;
      this.foal.jumpY = 0.1;
    }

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

    if (this.quest.id === 'fireworks') {
      this.advanceQuest(1);
    }
  }

  private advanceQuest(delta: number) {
    this.quest.progress += delta;
    if (this.quest.progress >= this.quest.goal) {
      this.quest.completedCount++;
      this.score += 180;
      this.carrotsCollected += 3;
      this.applesCollected += 2;
      this.callbacks.onLapComplete?.(this.quest.completedCount);
      this.spawnBurst(this.x, this.worldY + 3.2, this.z, 24, [...RAINBOW_RIBBON_COLORS], 8.0);
      this.showToast('🎁 Quest Complete! +5 Bonus Treats!');

      // Rotate smoothly to the next cheerful visual quest!
      if (this.quest.id === 'bunnies') {
        this.quest = {
          id: 'treats',
          icon: '🍎',
          label: 'Gather 5 Sparkle Treats!',
          progress: 0,
          goal: 5,
          completedCount: this.quest.completedCount,
        };
      } else if (this.quest.id === 'treats') {
        this.quest = {
          id: 'fireworks',
          icon: '🎆',
          label: 'Light the Castle Fireworks!',
          progress: 0,
          goal: 1,
          completedCount: this.quest.completedCount,
        };
      } else {
        for (const c of this.layout.critters) {
          if (c.kind === 'bunny') c.foundForQuest = false;
        }
        this.quest = {
          id: 'bunnies',
          icon: '🐰',
          label: 'Find 4 Hiding Bunnies!',
          progress: 0,
          goal: 4,
          completedCount: this.quest.completedCount,
        };
      }
    }
  }

  private tryExecuteJump() {
    if (this.y <= 0.05 && this.jumpsUsed === 0) {
      this.vy = WORLD_3D.jumpVelocity;
      this.y = Math.max(0.06, this.y);
      this.jumpsUsed = 1;
      this.jumpBuffer = 0;
      this.callbacks.onJump?.(false);
      this.spawnBurst(this.x, this.groundY + 0.3, this.z, 8, [PALETTE.goldBright, PALETTE.lavender], 3.2);
      return;
    }

    if (this.jumpsUsed === 1 && this.y > 0.3) {
      this.vy = Math.max(this.vy * 0.25, 0) + WORLD_3D.doubleJumpVelocity;
      this.jumpsUsed = 2;
      this.jumpBuffer = 0;
      this.callbacks.onJump?.(true);
      this.spawnBurst(
        this.x,
        this.worldY + 0.8,
        this.z,
        12,
        [PALETTE.goldBright, PALETTE.cottonPink, PALETTE.aquaPastel],
        4.8,
      );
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
    if (this.padBoostTimer > 0) this.padBoostTimer = Math.max(0, this.padBoostTimer - dt);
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
      const maxTurn = WORLD_3D.turnRate * 2.15 * dt;
      this.heading = normalizeAngle(
        this.heading + Math.max(-maxTurn, Math.min(maxTurn, deltaAngle)),
      );

      const targetSpeed = maxForward * Math.min(1, stickMag);
      this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 6.5);
    } else {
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

    this.x += Math.sin(this.heading) * this.speed * dt;
    this.z += Math.cos(this.heading) * this.speed * dt;

    // 2. SOLID MODE-AWARE BOUNDARIES & ELEVATION (cannot clip through fences or escape bounded zones!)
    this.enforceSolidBoundariesAndGround(dt);

    // 3. Vertical jump arc
    if (this.y > 0 || this.vy > 0) {
      this.y += this.vy * dt;
      this.vy -= WORLD_3D.gravity * dt;
      if (this.y <= 0) {
        this.y = 0;
        this.vy = 0;
        this.jumpsUsed = 0;
        this.spawnBurst(this.x, this.groundY + 0.2, this.z, 5, [PALETTE.pearl, PALETTE.lavenderSoft], 2.5);
      }
    }

    if (this.jumpBuffer > 0) {
      this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
      if (this.y <= 0.05 && this.jumpsUsed === 0) {
        this.tryExecuteJump();
      }
    }

    // 4. Gait stride & hoofbeats
    const absSpeed = Math.abs(this.speed);
    if (absSpeed > 0.8) {
      this.gaitPhase += absSpeed * 0.62 * dt;
      if (this.y <= 0.06) {
        const stepIdx = Math.floor(this.gaitPhase / Math.PI);
        if (stepIdx !== this.lastHoofStep) {
          this.lastHoofStep = stepIdx;
          this.callbacks.onHoofbeat?.(stepIdx, this.isBoosted);
        }
      }
    }

    // 5. Rainbow Gallop trailing ribbon
    if (this.isBoosted) {
      this.rainbowTrail.push({
        x: this.x - Math.sin(this.heading) * 1.4,
        y: this.worldY + 1.3,
        z: this.z - Math.cos(this.heading) * 1.4,
        age: 0,
      });
      if (Math.random() < 0.4) {
        this.spawnBurst(this.x, this.worldY + 1.2, this.z, 1, [...RAINBOW_RIBBON_COLORS], 2.8);
      }
    }
    for (const pt of this.rainbowTrail) pt.age += dt;
    this.rainbowTrail = this.rainbowTrail.filter((pt) => pt.age < 0.75);

    // 6. Activities, Hurdles, Barrels, Boost Pads, Companion Foal, AI Racers & World
    this.updateHurdles(dt);
    this.updateBarrels();
    this.updateTrackCheckpointsAndPads();
    this.updateCollectibles(dt);
    this.updateLandmarksAndWater();
    this.updateCritters(dt);
    this.updateFoalCompanion(dt);
    this.syncAiPositions(dt);

    // 7. 3D Particles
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

  /**
   * Enforces impenetrable, smooth-sliding boundaries:
   * - Track Race: locked cleanly inside the spline track corridor guardrails + gentle rail-glide steering!
   * - Jump Show & Barrels: locked cleanly inside the enclosed pastel Show Arena ring!
   * - Free Explore: open ONLY at wide track gates, solid everywhere along non-gate track rails, buildings & outer valley!
   */
  private enforceSolidBoundariesAndGround(dt: number) {
    const track = this.layout.track;
    const proj = projectOntoTrack(track, this.x, this.z, this.groundY, this.lastTrackSampleIndex);

    if (this.mode === 'race') {
      // Strictly keep horse inside left/right track guardrails + smoothly curve heading along the rail!
      const maxLat = track.halfWidth - 1.25;
      if (Math.abs(proj.signedLateral) > maxLat) {
        const clampedLat = Math.sign(proj.signedLateral) * maxLat;
        this.x = proj.point.x + proj.point.nx * clampedLat;
        this.z = proj.point.z + proj.point.nz * clampedLat;
        // Gently align horse heading toward the track direction so she glides effortlessly around corners!
        const tangentHeading = proj.point.heading;
        const headingDelta = normalizeAngle(tangentHeading - this.heading);
        this.heading = normalizeAngle(this.heading + headingDelta * Math.min(1, dt * 4.5));
        this.speed *= 0.97;
      }
      this.lastTrackSampleIndex = proj.sampleIndex;
      this.groundY += (proj.elevationY - this.groundY) * Math.min(1, dt * 14);
      return;
    }

    if (this.mode === 'jumping' || this.mode === 'barrels') {
      // Strictly keep horse inside the enclosed Show Arena fence ring!
      const maxR = WORLD_3D.arenaRadius - 1.4;
      const dist = Math.hypot(this.x, this.z);
      if (dist > maxR && dist > 0.001) {
        const k = maxR / dist;
        this.x *= k;
        this.z *= k;
        this.speed *= 0.96;
      }
      if (this.mode === 'barrels') {
        for (const b of this.layout.barrels) {
          this.pushOutCircle(b.x, b.z, 1.45);
        }
      }
      this.groundY += (0 - this.groundY) * Math.min(1, dt * 12);
      return;
    }

    // Free Explore mode: solid outer valley fence, solid buildings, solid non-gate track rails!
    const distFromOrigin = Math.hypot(this.x, this.z);
    const maxValley = WORLD_3D.valleyRadius - 1.6;
    if (distFromOrigin > maxValley) {
      const k = maxValley / distFromOrigin;
      this.x *= k;
      this.z *= k;
    }

    // Solid building walls
    this.pushOutCircle(this.layout.castlePos.x, this.layout.castlePos.z, 13.5);
    this.pushOutCircle(this.layout.stablePos.x, this.layout.stablePos.z, 10.5);
    this.pushOutCircle(this.layout.gazeboPos.x, this.layout.gazeboPos.z, 6.2);

    // Solid non-gate track guardrails: horse passes cleanly through the 4 wide open track gates,
    // and never clips through visible solid fence rails!
    const gateBand =
      !proj.point.isBridge &&
      (proj.sampleIndex <= 6 ||
        proj.sampleIndex >= track.samples.length - 4 ||
        Math.abs(proj.sampleIndex - 40) <= 4 ||
        Math.abs(proj.sampleIndex - 80) <= 4 ||
        Math.abs(proj.sampleIndex - 120) <= 4);

    const railPos = track.halfWidth + 0.45;
    const absLat = Math.abs(proj.signedLateral);
    if (!gateBand && Math.abs(absLat - railPos) < 1.25) {
      // Push smoothly to whichever side of the solid rail the horse is already on!
      const side = Math.sign(proj.signedLateral) || 1;
      const targetLat = absLat < railPos ? side * (railPos - 1.28) : side * (railPos + 1.28);
      this.x = proj.point.x + proj.point.nx * targetLat;
      this.z = proj.point.z + proj.point.nz * targetLat;
    }

    // Smooth elevation when riding on the spline track's hills & bridges
    if (proj.distance < track.halfWidth + 0.8) {
      this.lastTrackSampleIndex = proj.sampleIndex;
      this.groundY += (proj.elevationY - this.groundY) * Math.min(1, dt * 12);
    } else {
      this.groundY += (0 - this.groundY) * Math.min(1, dt * 10);
    }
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

  private updateBarrels() {
    if (this.mode !== 'barrels') return;

    const nextBarrel = this.layout.barrels.find((b) => !b.rounded);
    if (nextBarrel) {
      const dist = Math.hypot(this.x - nextBarrel.x, this.z - nextBarrel.z);
      if (dist < 7.8) {
        const angle = Math.atan2(this.z - nextBarrel.z, this.x - nextBarrel.x);
        if (nextBarrel.lastAngle !== null) {
          const delta = normalizeAngle(angle - nextBarrel.lastAngle);
          nextBarrel.angleAccum += Math.abs(delta);
        }
        nextBarrel.lastAngle = angle;

        // Generous 210° sweep around the barrel counts as cleanly rounded!
        if (nextBarrel.angleAccum >= (210 * Math.PI) / 180) {
          nextBarrel.rounded = true;
          this.barrelsRoundedCount++;
          this.score += 120;
          this.callbacks.onCollect?.(this.barrelsRoundedCount + 2);
          this.spawnBurst(nextBarrel.x, 2.2, nextBarrel.z, 18, [...RAINBOW_RIBBON_COLORS], 6.0);

          if (this.barrelsRoundedCount >= WORLD_3D.barrelCount) {
            this.barrelDashReady = true;
            this.showToast('⚡ All 3 Barrels! Dash to the Finish Gate!');
          } else {
            this.showToast(`🛢️ Barrel ${this.barrelsRoundedCount} of 3! Nice turn!`);
          }
        }
      } else {
        nextBarrel.lastAngle = null;
      }
    } else if (this.barrelDashReady && !this.activityWon) {
      // Sprint back across the south finish gate (z >= 15, |x| <= 7)
      if (this.z >= 15 && Math.abs(this.x) <= 7.5) {
        this.activityWon = true;
        this.score += 200;
        this.showToast('🏆 Barrel Racing Champion!');
        this.launchCastleFireworks();
        this.callbacks.onActivityWin?.(this.buildRewardSummary(3));
      }
    }
  }

  private updateHurdles(dt: number) {
    if (this.mode === 'barrels') return; // Keep arena clear for barrels in Barrel mode

    for (const h of this.layout.hurdles) {
      if (this.mode === 'race' && h.zone !== 'track') continue;
      if (this.mode === 'jumping' && h.zone !== 'arena') continue;

      if (h.clearedCooldown > 0) {
        h.clearedCooldown = Math.max(0, h.clearedCooldown - dt);
        continue;
      }

      const dx = this.x - h.x;
      const dz = this.z - h.z;
      const cosR = Math.cos(-h.rotationY);
      const sinR = Math.sin(-h.rotationY);
      const localX = dx * cosR - dz * sinR;
      const localZ = dx * sinR + dz * cosR;

      if (Math.abs(localX) < h.width * 0.52 && Math.abs(localZ) < 1.35) {
        const requiredClear = h.height * 0.6;
        if (this.y >= requiredClear || this.isBoosted) {
          h.clearedCooldown = 2.4;
          this.jumpsCleared++;
          this.score += 75;
          if (this.boostTimer <= 0) {
            this.boostCharge = Math.min(WORLD_3D.boostChargeRequired, this.boostCharge + 1);
          }
          this.spawnBurst(h.x, h.y + h.height + 1.2, h.z, 16, [...RAINBOW_RIBBON_COLORS], 6.0);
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
          h.clearedCooldown = 1.6;
          this.stumbleTimer = 0.4;
          this.vy = Math.max(this.vy, 5.8);
          this.y = Math.max(this.y, 0.25);
          this.callbacks.onGentleStumble?.();
          this.showToast('🌸 Whoopsie! Hop over!');
          this.spawnBurst(
            h.x,
            h.y + h.height,
            h.z,
            12,
            [PALETTE.cottonPink, PALETTE.lavender, PALETTE.goldBright],
            4.8,
          );
        }
      }
    }
  }

  private updateTrackCheckpointsAndPads() {
    const track = this.layout.track;
    // Glowing Speed-Boost Star Pads on the racetrack!
    for (const sIdx of track.boostPadIndices) {
      const pad = track.samples[sIdx];
      if (!pad) continue;
      if (
        Math.hypot(this.x - pad.x, this.z - pad.z) < 3.6 &&
        Math.abs(this.groundY - pad.y) < 1.8 &&
        this.padBoostTimer <= 0.2
      ) {
        this.padBoostTimer = 2.2;
        this.callbacks.onRainbowGallop?.();
        this.showToast('⚡ Star Speed Pad!');
        this.spawnBurst(pad.x, pad.y + 1.2, pad.z, 14, [...RAINBOW_RIBBON_COLORS], 6.5);
      }
    }

    const cps = this.layout.checkpoints;
    const targetCp = cps[this.nextCheckpointIndex % cps.length];
    if (!targetCp) return;

    const dist = Math.hypot(this.x - targetCp.x, this.z - targetCp.z);
    if (dist < track.halfWidth + 2.6 && Math.abs(this.groundY - targetCp.y) < 2.2) {
      this.checkpointsPassedInLap++;
      this.score += 30;
      this.spawnBurst(targetCp.x, targetCp.y + 2.5, targetCp.z, 10, [
        PALETTE.goldBright,
        PALETTE.lavender,
        PALETTE.rosePink,
      ], 5.2);
      this.callbacks.onCollect?.(this.checkpointsPassedInLap);

      if (targetCp.index === 0 && this.checkpointsPassedInLap >= cps.length - 2) {
        this.lapsCompleted++;
        this.checkpointsPassedInLap = 0;
        this.score += 150;
        this.callbacks.onLapComplete?.(this.lapsCompleted);
        this.spawnBurst(targetCp.x, targetCp.y + 5.5, targetCp.z, 26, [...RAINBOW_RIBBON_COLORS], 9.5);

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
        if (c.respawnTimer <= 0) c.collected = false;
        continue;
      }

      const dx = this.x - c.x;
      const dy = this.worldY + 1.4 - c.y;
      const dz = this.z - c.z;
      const dist = Math.hypot(dx, dy, dz);

      if (dist < magnetRange && dist > pickupRange) {
        const pull = (this.isBoosted ? 20 : 8) * dt;
        c.x += (dx / dist) * pull;
        c.z += (dz / dist) * pull;
      }

      if (dist <= pickupRange) {
        c.collected = true;
        c.respawnTimer = 20;
        this.collectStreak++;
        this.streakTimer = 2.6;

        if (c.kind === 'carrot') {
          this.carrotsCollected++;
          this.score += 30;
          if (this.mode === 'explore' && this.quest.id === 'treats') this.advanceQuest(1);
        } else if (c.kind === 'apple') {
          this.applesCollected++;
          this.score += 35;
          if (this.mode === 'explore' && this.quest.id === 'treats') this.advanceQuest(1);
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

    const inCenterPond =
      Math.hypot(this.x - this.layout.pondPos.x, this.z - this.layout.pondPos.z) <
      this.layout.pondRadius;
    const nearBrook =
      Math.abs(this.z - 68) < 3.6 && Math.abs(this.x) < 52 && Math.abs(this.x) > 5.5;

    if (
      (inCenterPond || nearBrook) &&
      this.worldY < 0.4 &&
      Math.abs(this.speed) > 2 &&
      this.splashCooldown <= 0
    ) {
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
        const orbitR = c.kind === 'foal' ? 4.0 : 2.5;
        const spd = c.kind === 'foal' ? 0.55 : 0.75;
        const a = this.elapsed * spd + c.phase;
        const nx = c.homeX + Math.cos(a) * orbitR;
        const nz = c.homeZ + Math.sin(a) * orbitR;
        c.heading = Math.atan2(nx - c.x, nz - c.z);
        c.x = nx;
        c.z = nz;
      }

      const dist = Math.hypot(c.x - this.x, c.z - this.z);
      if (c.cheerTimer <= 0 && dist < 8.5) {
        c.cheerTimer = 1.5;
        this.spawnBurst(c.x, 1.5, c.z, 7, [PALETTE.rosePink, PALETTE.goldBright], 3.8);

        if (this.mode === 'explore' && this.quest.id === 'bunnies' && c.kind === 'bunny' && !c.foundForQuest) {
          c.foundForQuest = true;
          this.callbacks.onCollect?.(this.quest.progress + 2);
          this.showToast(`🐰 Found a hiding bunny! (${this.quest.progress + 1}/${this.quest.goal})`);
          this.advanceQuest(1);
        }
      }
    }
  }

  private updateFoalCompanion(dt: number) {
    if (!this.foalEnabled) return;
    // Target cozy spot slightly behind and to the right of hero horse
    const targetX = this.x - Math.sin(this.heading) * 3.5 + Math.cos(this.heading) * 1.4;
    const targetZ = this.z - Math.cos(this.heading) * 3.5 - Math.sin(this.heading) * 1.4;
    const dx = targetX - this.foal.x;
    const dz = targetZ - this.foal.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.65) {
      const followSpeed = Math.min(24, dist * 4.2);
      this.foal.speed = followSpeed;
      this.foal.x += (dx / dist) * followSpeed * dt;
      this.foal.z += (dz / dist) * followSpeed * dt;
      const targetHeading = Math.atan2(dx, dz);
      this.foal.heading = normalizeAngle(
        this.foal.heading + normalizeAngle(targetHeading - this.foal.heading) * Math.min(1, dt * 7),
      );
      this.foal.gaitPhase += followSpeed * 0.85 * dt;
    } else {
      this.foal.speed *= 0.85;
    }

    // Playful sympathetic hop when hero jumps!
    if (this.y > 1.2 && this.foal.jumpY <= 0.05) {
      this.foal.vy = 9.0;
      this.foal.jumpY = 0.08;
    }
    if (this.foal.jumpY > 0 || this.foal.vy > 0) {
      this.foal.jumpY += this.foal.vy * dt;
      this.foal.vy -= WORLD_3D.gravity * dt;
      if (this.foal.jumpY <= 0) {
        this.foal.jumpY = 0;
        this.foal.vy = 0;
      }
    }

    this.foal.y += (this.groundY - this.foal.y) * Math.min(1, dt * 10);

    // Keep Baby Foal strictly inside the same solid boundary as the hero horse!
    if (this.mode === 'race') {
      const fProj = projectOntoTrack(
        this.layout.track,
        this.foal.x,
        this.foal.z,
        this.foal.y,
        this.lastTrackSampleIndex,
      );
      const maxLat = this.layout.track.halfWidth - 1.1;
      if (Math.abs(fProj.signedLateral) > maxLat) {
        const c = Math.sign(fProj.signedLateral) * maxLat;
        this.foal.x = fProj.point.x + fProj.point.nx * c;
        this.foal.z = fProj.point.z + fProj.point.nz * c;
      }
    } else if (this.mode === 'jumping' || this.mode === 'barrels') {
      const fd = Math.hypot(this.foal.x, this.foal.z);
      const maxR = WORLD_3D.arenaRadius - 1.2;
      if (fd > maxR && fd > 0.001) {
        this.foal.x *= maxR / fd;
        this.foal.z *= maxR / fd;
      }
    }
  }

  private syncAiPositions(dt: number) {
    const track = this.layout.track;
    const samples = track.samples;
    const playerProgress = this.lastTrackSampleIndex / samples.length;

    for (let idx = 0; idx < this.aiRacers.length; idx++) {
      const ai = this.aiRacers[idx];
      // Friendly rubber-banding in Race mode so kids always get a fun, exciting close race!
      const baseSpeed = this.pace === 'canter' ? 16.5 : 12.6;
      let targetSpeed = baseSpeed + idx * 0.65;
      if (this.mode === 'race') {
        const aheadDelta = ((ai.trackProgress - playerProgress + 1.5) % 1) - 0.5;
        if (aheadDelta > 0.14) targetSpeed *= 0.72; // Gently wait up if too far ahead!
        else if (aheadDelta < -0.18) targetSpeed *= 1.25; // Cheerfully catch back up!
      }
      ai.speed += (targetSpeed - ai.speed) * Math.min(1, dt * 3);
      ai.trackProgress = (ai.trackProgress + (ai.speed * dt) / Math.max(1, track.totalLength)) % 1;

      const fIdx = ai.trackProgress * samples.length;
      const i0 = Math.floor(fIdx) % samples.length;
      const i1 = (i0 + 1) % samples.length;
      const frac = fIdx - Math.floor(fIdx);
      const s0 = samples[i0];
      const s1 = samples[i1];

      const cx = s0.x + (s1.x - s0.x) * frac;
      const cy = s0.y + (s1.y - s0.y) * frac;
      const cz = s0.z + (s1.z - s0.z) * frac;
      const nx = s0.nx + (s1.nx - s0.nx) * frac;
      const nz = s0.nz + (s1.nz - s0.nz) * frac;

      ai.x = cx + nx * ai.lateralOffset;
      ai.y = cy;
      ai.z = cz + nz * ai.lateralOffset;
      ai.heading = Math.atan2(s1.x - s0.x, s1.z - s0.z);
      ai.gaitPhase += ai.speed * 0.62 * dt;
    }
  }

  buildRewardSummary(forceStars?: 1 | 2 | 3): RideRewardSummary {
    let starsAwarded: 1 | 2 | 3 = forceStars ?? 1;
    if (!forceStars) {
      if (this.score >= 420 || this.lapsCompleted >= 1 || this.jumpsCleared >= 5 || this.barrelsRoundedCount >= 3) {
        starsAwarded = 3;
      } else if (this.score >= 160 || this.jumpsCleared >= 2 || this.barrelsRoundedCount >= 1) {
        starsAwarded = 2;
      }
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
