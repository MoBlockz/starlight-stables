import * as THREE from 'three';
import { getBiomeById, type BiomeDefinition } from '../game/catalog';
import { PALETTE, RAINBOW_RIBBON_COLORS } from '../game/palette';
import { createRng, hashString } from '../game/prng';
import type { HorseStyleConfig, RiderStyleConfig } from '../state/saveStore';
import {
  animateHorseRig3D,
  createBabyFoalRig3D,
  createHorseRig3D,
  type HorseRig3D,
} from './horseMesh';
import {
  getCastleStoneTexture,
  getGroundTexture,
  getRoofShingleTexture,
  getSkyDomeTexture,
  getStainedGlassTexture,
  getStrawHayTexture,
  getTrackTexture,
  getWaterTexture,
  getWoodPlankTexture,
} from './textures';
import { minDistanceToTrack, type SplineTrack3D } from './tracks';
import {
  WORLD_3D,
  type ArenaHurdle,
  type BarrelTarget,
  type CritterFriend3D,
  type WorldCollectible3D,
} from './worldLayout';
import type { WorldSim3D } from './worldSim';

export interface RemoteRiderSnapshot {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  gaitPhase: number;
  airborne: boolean;
  rainbowBoost: boolean;
  sayHiTimer: number;
  horseStyle: HorseStyleConfig;
  riderStyle: RiderStyleConfig;
}

function stdMat(
  color: string,
  opts: {
    roughness?: number;
    metalness?: number;
    emissive?: string;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    map?: THREE.Texture;
  } = {},
) {
  const params: THREE.MeshStandardMaterialParameters = {
    color: opts.map ? new THREE.Color('#FFFFFF') : new THREE.Color(color),
    roughness: opts.roughness ?? 0.64,
    metalness: opts.metalness ?? 0.04,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
  };
  if (opts.map) params.map = opts.map;
  if (opts.emissive) {
    params.emissive = new THREE.Color(opts.emissive);
    params.emissiveIntensity = opts.emissiveIntensity ?? 0.25;
  }
  return new THREE.MeshStandardMaterial(params);
}

export interface WorldScene3DHandle {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  cameraYaw: number;
  setCameraMode: (wide: boolean) => void;
  updateHorseAppearance: (horseStyle: HorseStyleConfig, riderStyle: RiderStyleConfig) => void;
  syncRemotePlayers: (players: readonly RemoteRiderSnapshot[]) => void;
  syncAndRender: (sim: WorldSim3D, dt: number) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

const MAX_PARTICLES = 260;

export function createWorldScene3D(
  canvas: HTMLCanvasElement,
  sim: WorldSim3D,
  horseStyle: HorseStyleConfig,
  riderStyle: RiderStyleConfig,
): WorldScene3DHandle {
  const biome = getBiomeById(sim.biomeId);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(biome.skyMid);
  scene.fog = new THREE.FogExp2(new THREE.Color(biome.skyBottom).getHex(), 0.0046);

  const camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.3, 380);

  // Warm fairytale sunlit illumination + soft pastel fill
  const hemi = new THREE.HemisphereLight('#FFF5FF', biome.groundTop, 1.15);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#FFF6DD', 1.35);
  sun.position.set(46, 74, 38);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 230;
  sun.shadow.camera.left = -95;
  sun.shadow.camera.right = 95;
  sun.shadow.camera.top = 95;
  sun.shadow.camera.bottom = -95;
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  // 1. Painted 360° Gradient Sky Dome + Volumetric-style Fluffy Clouds + Rainbow Arc
  const cloudsGroup = buildSkyAndDome(scene, biome);

  // 2. Painted Meadow Ground + 500 Swaying Instanced Wildflowers + Non-Circular 3D Spline Track + Bridges & Ice Tunnel!
  buildTerrainAndWildflowers(scene, biome, sim.layout.track);
  const { boostPadMeshes, trackGateMeshes } = buildSplineTrack3D(scene, sim.layout.track, biome);
  const arenaFenceGroup = buildArenaFenceAndGates(scene, biome);

  // 3. Textured Landmarks: Castle, Barn, Gazebo, Animated Rippling Pond & Splash Brook
  const waterTex = getWaterTexture();
  buildDetailedCastle3D(scene, sim.layout.castlePos.x, sim.layout.castlePos.z, biome);
  buildDetailedBarn3D(scene, sim.layout.stablePos.x, sim.layout.stablePos.z);
  buildTeaGazebo3D(scene, sim.layout.gazeboPos.x, sim.layout.gazeboPos.z);
  buildPondAndBrook3D(
    scene,
    sim.layout.pondPos.x,
    sim.layout.pondPos.z,
    sim.layout.pondRadius,
    sim.layout.brookPoints,
    waterTex,
  );
  const padRings = buildInteractivePads(scene, sim);

  // 4. Layered Storybook Trees
  for (const t of sim.layout.trees) {
    const tree = createLushTree3D(biome, t.variant);
    tree.position.set(t.x, 0, t.z);
    tree.scale.setScalar(t.scale);
    scene.add(tree);
  }

  // 5. Start/Finish Arch, Checkpoint Rings, Arena Hurdles & Racing Barrels!
  const checkpointMeshes = buildCheckpointsAndArch(scene, sim, biome);
  const { hurdleGroups, hurdleBeacons } = buildHurdles3D(scene, sim.layout.hurdles, biome);
  const { barrelGroup, barrelHalos } = buildBarrels3D(scene, sim.layout.barrels);

  // 6. 3D Collectibles & Critters (with sculpted animated baby unicorn foals!)
  const collectibleMap = buildCollectibles3D(scene, sim.layout.collectibles);
  const { critterMap, critterFoalRigs, critterWaveArms } = buildCritters3D(
    scene,
    sim.layout.critters,
  );

  // 7. Hero 3D Horse + Companion 3D Baby Unicorn Foal + 2 Friendly AI 3D Racers!
  let horseRig: HorseRig3D = createHorseRig3D(horseStyle, riderStyle, true);
  scene.add(horseRig.root);

  let foalRig: HorseRig3D = createBabyFoalRig3D(horseStyle, riderStyle);
  scene.add(foalRig.root);

  const aiRigs = sim.aiRacers.map((ai) => {
    const rig = createHorseRig3D(
      {
        horseId: ai.horseId,
        maneId: ai.horseId === 'blossom' ? 'cottonPink' : 'golden',
        tackId: ai.outfitId === 'princess' ? 'princessPink' : 'royalPurple',
        accessoryId: ai.outfitId === 'princess' ? 'flowerCrown' : 'royalTiara',
      },
      { outfitId: ai.outfitId, skinId: 'light', hairId: ai.outfitId === 'princess' ? 'rose' : 'chestnut' },
      true,
    );
    scene.add(rig.root);
    return { id: ai.id, rig };
  });

  // 8. Remote Multiplayer 3D Riders Map (smoothly interpolated!)
  const remoteRigs = new Map<
    string,
    { rig: HorseRig3D; styleKey: string; badge: THREE.Sprite; target: RemoteRiderSnapshot; curX: number; curY: number; curZ: number; curHeading: number }
  >();

  // 9. Floating Golden Guide Arrow
  const guideArrow = createGuideArrow3D();
  scene.add(guideArrow);

  // 10. Pooled 3D Sparkles / Fireworks / Splashes / Rainbow Trail & Ambient Biome Magic
  const particleDummy = new THREE.Object3D();
  const particleColor = new THREE.Color();
  const particleMesh = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({ color: '#FFFFFF' }),
    MAX_PARTICLES,
  );
  particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  particleMesh.frustumCulled = false;
  scene.add(particleMesh);

  const ambientCount = 95;
  const ambientMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.18, 6, 6),
    new THREE.MeshBasicMaterial({
      color:
        biome.ambientParticle === 'petal'
          ? PALETTE.cottonPink
          : biome.ambientParticle === 'snow'
            ? PALETTE.sparkleWhite
            : biome.ambientParticle === 'bubble'
              ? PALETTE.aquaPastel
              : PALETTE.goldBright,
      transparent: true,
      opacity: 0.78,
    }),
    ambientCount,
  );
  ambientMesh.frustumCulled = false;
  scene.add(ambientMesh);

  let cameraYaw = sim.heading;
  let wideCamera = false;
  const camPos = new THREE.Vector3(
    sim.x - Math.sin(sim.heading) * 11,
    sim.worldY + 6.0,
    sim.z - Math.cos(sim.heading) * 11,
  );
  const camLookAt = new THREE.Vector3(sim.x, sim.worldY + 2.2, sim.z);

  const handle: WorldScene3DHandle = {
    renderer,
    scene,
    camera,
    cameraYaw,

    setCameraMode(wide: boolean) {
      wideCamera = wide;
    },

    updateHorseAppearance(nextHorse, nextRider) {
      scene.remove(horseRig.root);
      horseRig.dispose();
      horseRig = createHorseRig3D(nextHorse, nextRider, true);
      scene.add(horseRig.root);

      scene.remove(foalRig.root);
      foalRig.dispose();
      foalRig = createBabyFoalRig3D(nextHorse, nextRider);
      scene.add(foalRig.root);
    },

    syncRemotePlayers(players) {
      const activeIds = new Set(players.map((p) => p.id));
      for (const [id, entry] of remoteRigs) {
        if (!activeIds.has(id)) {
          scene.remove(entry.rig.root);
          entry.rig.dispose();
          entry.badge.material.map?.dispose();
          entry.badge.material.dispose();
          remoteRigs.delete(id);
        }
      }

      for (const p of players) {
        const styleKey = JSON.stringify([p.horseStyle, p.riderStyle, p.name]);
        const existing = remoteRigs.get(p.id);
        if (!existing || existing.styleKey !== styleKey) {
          if (existing) {
            scene.remove(existing.rig.root);
            existing.rig.dispose();
            existing.badge.material.map?.dispose();
            existing.badge.material.dispose();
          }
          const rig = createHorseRig3D(p.horseStyle, p.riderStyle, true);
          const badge = createNameBadgeSprite(p.name);
          badge.position.set(0, 3.6, 0);
          rig.root.add(badge);
          rig.root.position.set(p.x, p.y, p.z);
          rig.root.rotation.y = p.heading;
          scene.add(rig.root);
          remoteRigs.set(p.id, {
            rig,
            styleKey,
            badge,
            target: p,
            curX: p.x,
            curY: p.y,
            curZ: p.z,
            curHeading: p.heading,
          });
        } else {
          existing.target = p;
        }
      }
    },

    resize(width, height) {
      const w = Math.max(320, Math.round(width));
      const h = Math.max(220, Math.round(height));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },

    syncAndRender(currentSim, dt) {
      const t = currentSim.elapsed;

      // Scroll sparkling water caustics gently
      waterTex.offset.x = (t * 0.06) % 1;
      waterTex.offset.y = (t * 0.04) % 1;

      // Sync Hero Horse
      horseRig.root.position.set(currentSim.x, currentSim.worldY, currentSim.z);
      horseRig.root.rotation.y = currentSim.heading;
      animateHorseRig3D(horseRig, {
        gaitPhase: currentSim.gaitPhase,
        speed: currentSim.speed,
        airborne: currentSim.y > 0.08,
        vy: currentSim.vy,
        time: t,
        rainbowBoost: currentSim.isBoosted,
        sayHiTimer: currentSim.sayHiTimer,
      });

      // Sync Following 3D Baby Unicorn Foal!
      foalRig.root.visible = currentSim.foalEnabled;
      if (currentSim.foalEnabled) {
        foalRig.root.position.set(
          currentSim.foal.x,
          currentSim.foal.y + currentSim.foal.jumpY,
          currentSim.foal.z,
        );
        foalRig.root.rotation.y = currentSim.foal.heading;
        animateHorseRig3D(foalRig, {
          gaitPhase: currentSim.foal.gaitPhase,
          speed: currentSim.foal.speed,
          airborne: currentSim.foal.jumpY > 0.06,
          vy: currentSim.foal.vy,
          time: t,
          rainbowBoost: false,
        });
      }

      // Sync 2 Friendly AI Racing Pals along the spline track!
      aiRigs.forEach(({ rig }, idx) => {
        const ai = currentSim.aiRacers[idx];
        if (!ai) return;
        rig.root.visible = currentSim.mode === 'race' || currentSim.mode === 'explore';
        if (rig.root.visible) {
          rig.root.position.set(ai.x, ai.y, ai.z);
          rig.root.rotation.y = ai.heading;
          animateHorseRig3D(rig, {
            gaitPhase: ai.gaitPhase,
            speed: ai.speed,
            airborne: false,
            vy: 0,
            time: t + idx * 1.1,
            rainbowBoost: false,
          });
        }
      });

      // Smoothly interpolate Live Remote Multiplayer Riders!
      for (const entry of remoteRigs.values()) {
        const k = Math.min(1, dt * 11);
        entry.curX += (entry.target.x - entry.curX) * k;
        entry.curY += (entry.target.y - entry.curY) * k;
        entry.curZ += (entry.target.z - entry.curZ) * k;
        entry.curHeading = normalizeAngle(
          entry.curHeading + normalizeAngle(entry.target.heading - entry.curHeading) * k,
        );
        entry.rig.root.position.set(entry.curX, entry.curY, entry.curZ);
        entry.rig.root.rotation.y = entry.curHeading;
        animateHorseRig3D(entry.rig, {
          gaitPhase: entry.target.gaitPhase,
          speed: entry.target.speed,
          airborne: entry.target.airborne,
          vy: 0,
          time: t,
          rainbowBoost: entry.target.rainbowBoost,
          sayHiTimer: entry.target.sayHiTimer,
        });
      }

      // Show closed arena fence in Jump Show & Barrels, open wide track gates in Explore!
      arenaFenceGroup.visible = currentSim.mode === 'jumping' || currentSim.mode === 'barrels';
      const gatesClosed = currentSim.mode === 'race';
      for (const gm of trackGateMeshes) gm.visible = gatesClosed;
      barrelGroup.visible = currentSim.mode === 'barrels';
      for (const hg of hurdleGroups) {
        hg.group.visible = currentSim.mode !== 'barrels' || hg.zone === 'track';
      }

      // Highlight next barrel halo in Barrel Racing mode
      if (currentSim.mode === 'barrels') {
        const nextIdx = currentSim.layout.barrels.findIndex((b) => !b.rounded);
        barrelHalos.forEach((halo, idx) => {
          halo.visible = idx === nextIdx;
          if (halo.visible) {
            const s = 1 + Math.sin(t * 6) * 0.1;
            halo.scale.set(s, s, 1);
          }
        });
      }

      cloudsGroup.rotation.y = t * 0.01;
      padRings.forEach((ring, i) => {
        const s = 1 + Math.sin(t * 3.5 + i) * 0.06;
        ring.scale.set(s, s, 1);
      });
      boostPadMeshes.forEach((pad, i) => {
        pad.rotation.z = t * 2 + i;
      });

      // Checkpoint rings in Race mode (keep Start/Finish Arch clean!)
      const activeCpIdx = currentSim.nextCheckpointIndex % currentSim.layout.checkpoints.length;
      checkpointMeshes.forEach((mesh, idx) => {
        if (!mesh) return;
        const isNext = idx === activeCpIdx && currentSim.mode === 'race';
        mesh.visible = currentSim.mode === 'race' && idx !== 0;
        const matRef = mesh.material as THREE.MeshStandardMaterial;
        if (isNext) {
          mesh.scale.setScalar(1.06 + Math.sin(t * 6) * 0.08);
          matRef.emissiveIntensity = 0.85;
        } else {
          mesh.scale.setScalar(0.84);
          matRef.emissiveIntensity = 0.2;
        }
      });

      // Jump Show next hurdle star beacon
      const targetOrder = currentSim.jumpShowNextOrder % WORLD_3D.jumpShowTarget;
      hurdleBeacons.forEach((entry) => {
        const active = currentSim.mode === 'jumping' && entry.orderIndex === targetOrder;
        entry.beacon.visible = active;
        if (active) {
          entry.beacon.position.y = entry.baseY + Math.sin(t * 5) * 0.45;
          entry.beacon.rotation.y = t * 2.5;
        }
      });

      // Floating Golden Guide Arrow high above rider
      const target = currentSim.activeGuideTarget;
      if (target) {
        guideArrow.visible = true;
        guideArrow.position.set(
          currentSim.x,
          currentSim.worldY + 4.35 + Math.sin(t * 5) * 0.14,
          currentSim.z,
        );
        guideArrow.rotation.y = Math.atan2(target.x - currentSim.x, target.z - currentSim.z);
      } else {
        guideArrow.visible = false;
      }

      // Spin & bob collectibles
      for (const c of currentSim.layout.collectibles) {
        const obj = collectibleMap.get(c.id);
        if (!obj) continue;
        obj.visible = !c.collected;
        if (!c.collected) {
          obj.position.set(c.x, c.y + Math.sin(t * 3.4 + c.phase) * 0.25, c.z);
          obj.rotation.y = t * 2.1 + c.phase;
        }
      }

      // Animate critters (including sculpted baby foal legs & waving royal arms!)
      for (const critter of currentSim.layout.critters) {
        const obj = critterMap.get(critter.id);
        if (!obj) continue;
        const cheerHop = critter.cheerTimer > 0 ? Math.abs(Math.sin(t * 14)) * 1.1 : 0;
        const walkHop =
          critter.kind === 'bunny'
            ? Math.abs(Math.sin(t * 5.2 + critter.phase)) * 0.55
            : 0;
        obj.position.set(critter.x, walkHop + cheerHop, critter.z);
        obj.rotation.y = critter.heading;

        const foalCritterRig = critterFoalRigs.get(critter.id);
        if (foalCritterRig) {
          animateHorseRig3D(foalCritterRig, {
            gaitPhase: t * 5.5 + critter.phase,
            speed: critter.cheerTimer > 0 ? 12 : 4.2,
            airborne: cheerHop > 0.15,
            vy: 0,
            time: t + critter.phase,
            rainbowBoost: false,
          });
        }

        const waveArm = critterWaveArms.get(critter.id);
        if (waveArm) {
          const waveSpeed = critter.cheerTimer > 0 ? 14 : 4.2;
          const waveAmp = critter.cheerTimer > 0 ? 0.45 : 0.22;
          waveArm.rotation.z = -2.3 + Math.sin(t * waveSpeed + critter.phase) * waveAmp;
        }
      }

      // Update pooled 3D sparkle/firework/rainbow particles
      let pIdx = 0;
      for (const pt of currentSim.rainbowTrail) {
        if (pIdx >= MAX_PARTICLES) break;
        const frac = 1 - pt.age / 0.75;
        const col = RAINBOW_RIBBON_COLORS[pIdx % RAINBOW_RIBBON_COLORS.length];
        particleDummy.position.set(pt.x, pt.y, pt.z);
        particleDummy.scale.setScalar(0.36 * frac);
        particleDummy.rotation.set(t * 3, t * 2, 0);
        particleDummy.updateMatrix();
        particleMesh.setMatrixAt(pIdx, particleDummy.matrix);
        particleMesh.setColorAt(pIdx, particleColor.set(col));
        pIdx++;
      }

      for (const p of currentSim.particles) {
        if (pIdx >= MAX_PARTICLES) break;
        const scale = p.size * Math.max(0.05, 1 - p.life / p.maxLife);
        particleDummy.position.set(p.x, p.y, p.z);
        particleDummy.scale.setScalar(scale);
        particleDummy.rotation.set(t * 4 + pIdx, t * 3, 0);
        particleDummy.updateMatrix();
        particleMesh.setMatrixAt(pIdx, particleDummy.matrix);
        particleMesh.setColorAt(pIdx, particleColor.set(p.color));
        pIdx++;
      }

      for (let i = pIdx; i < MAX_PARTICLES; i++) {
        particleDummy.position.set(0, -100, 0);
        particleDummy.scale.setScalar(0.001);
        particleDummy.updateMatrix();
        particleMesh.setMatrixAt(i, particleDummy.matrix);
      }
      particleMesh.instanceMatrix.needsUpdate = true;
      if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;

      // Ambient drifting biome particles
      for (let i = 0; i < ambientCount; i++) {
        const ax = currentSim.x + Math.sin(i * 1.9 + t * 0.25) * 44;
        const az = currentSim.z + Math.cos(i * 2.3 + t * 0.22) * 44;
        const ay =
          biome.ambientParticle === 'bubble'
            ? ((i * 2.7 + t * 1.5) % 16) + 0.8
            : 16 - ((i * 2.3 + t * (biome.ambientParticle === 'snow' ? 2.1 : 1.4)) % 15);
        particleDummy.position.set(ax, ay, az);
        particleDummy.scale.setScalar(0.8 + (i % 3) * 0.35);
        particleDummy.rotation.set(t + i, t * 0.8, 0);
        particleDummy.updateMatrix();
        ambientMesh.setMatrixAt(i, particleDummy.matrix);
      }
      ambientMesh.instanceMatrix.needsUpdate = true;

      // Smooth spring-damped third-person chase camera
      const yawDiff = normalizeAngle(currentSim.heading - cameraYaw);
      const followTightness = Math.abs(currentSim.speed) > 1.5 ? 3.4 : 1.2;
      cameraYaw = normalizeAngle(cameraYaw + yawDiff * Math.min(1, dt * followTightness));
      handle.cameraYaw = cameraYaw;

      const dist = (wideCamera ? 16.0 : 10.8) + (currentSim.isBoosted ? 2.2 : 0);
      const height = wideCamera ? 8.8 : 5.4;
      const desiredCamX = currentSim.x - Math.sin(cameraYaw) * dist;
      const desiredCamY = currentSim.worldY + height;
      const desiredCamZ = currentSim.z - Math.cos(cameraYaw) * dist;

      camPos.x += (desiredCamX - camPos.x) * Math.min(1, dt * 6.5);
      camPos.y += (desiredCamY - camPos.y) * Math.min(1, dt * 5.8);
      camPos.z += (desiredCamZ - camPos.z) * Math.min(1, dt * 6.5);

      // Keep chase camera safely inside the valley & above the ground!
      const camDist = Math.hypot(camPos.x, camPos.z);
      if (camDist > 112) {
        const k = 112 / camDist;
        camPos.x *= k;
        camPos.z *= k;
      }
      if (camPos.y < currentSim.groundY + 2.4) {
        camPos.y = currentSim.groundY + 2.4;
      }

      const desiredLookX = currentSim.x + Math.sin(currentSim.heading) * 4.5;
      const desiredLookY = currentSim.worldY + 2.1;
      const desiredLookZ = currentSim.z + Math.cos(currentSim.heading) * 4.5;

      camLookAt.x += (desiredLookX - camLookAt.x) * Math.min(1, dt * 8.5);
      camLookAt.y += (desiredLookY - camLookAt.y) * Math.min(1, dt * 8.5);
      camLookAt.z += (desiredLookZ - camLookAt.z) * Math.min(1, dt * 8.5);

      camera.position.copy(camPos);
      camera.lookAt(camLookAt);

      renderer.render(scene, camera);
    },

    dispose() {
      horseRig.dispose();
      foalRig.dispose();
      aiRigs.forEach(({ rig }) => rig.dispose());
      for (const rig of critterFoalRigs.values()) rig.dispose();
      critterFoalRigs.clear();
      for (const entry of remoteRigs.values()) {
        entry.rig.dispose();
        entry.badge.material.map?.dispose();
        entry.badge.material.dispose();
      }
      remoteRigs.clear();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      renderer.dispose();
    },
  };

  return handle;
}

function createNameBadgeSprite(label: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(252, 248, 255, 0.92)';
  ctx.strokeStyle = PALETTE.purpleRoyal;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(8, 8, 240, 48, 24);
  ctx.fill();
  ctx.stroke();

  ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.purpleDeep;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 14), 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sprite.scale.set(3.2, 0.8, 1);
  return sprite;
}

function buildSkyAndDome(scene: THREE.Scene, biome: BiomeDefinition): THREE.Group {
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(235, 32, 20),
    new THREE.MeshBasicMaterial({
      map: getSkyDomeTexture(biome),
      side: THREE.BackSide,
      fog: false,
    }),
  );
  scene.add(skyDome);

  // Sun / Moon orb with soft luminous halo
  const sunOrb = new THREE.Mesh(
    new THREE.SphereGeometry(11, 18, 14),
    new THREE.MeshBasicMaterial({
      color: biome.id === 'snow' ? PALETTE.pearl : PALETTE.butterYellow,
      fog: false,
    }),
  );
  sunOrb.position.set(78, 76, -120);
  scene.add(sunOrb);

  // Giant pastel Rainbow Arch
  if (biome.id === 'rainbow' || biome.id === 'meadow') {
    const opacity = biome.id === 'rainbow' ? 0.6 : 0.28;
    RAINBOW_RIBBON_COLORS.forEach((col, i) => {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(98 - i * 2.8, 1.4, 8, 48, Math.PI),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity, fog: false }),
      );
      arc.position.set(0, 4, -74);
      scene.add(arc);
    });
  }

  const clouds = new THREE.Group();
  scene.add(clouds);
  const cloudMat = new THREE.MeshBasicMaterial({
    color: '#FFFDFD',
    transparent: true,
    opacity: 0.86,
  });
  for (let i = 0; i < 16; i++) {
    const cg = new THREE.Group();
    const angle = (i / 16) * Math.PI * 2;
    const radius = 112 + (i % 3) * 20;
    cg.position.set(Math.cos(angle) * radius, 36 + (i % 4) * 7, Math.sin(angle) * radius);
    for (const [px, py, pz, r] of [
      [0, 0, 0, 6.0],
      [5.0, -0.6, 0.5, 4.6],
      [-5.0, -0.8, -0.4, 4.4],
      [1.4, 2.4, 0.2, 4.2],
    ]) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), cloudMat);
      m.position.set(px, py, pz);
      cg.add(m);
    }
    clouds.add(cg);
  }

  // Distant pastel mountains placed strictly OUTSIDE the valley (inner edge >= 128 >> valleyRadius 96!)
  const hillMat = stdMat(biome.hillFar, { roughness: 0.92 });
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * Math.PI * 2;
    const baseR = 24 + (i % 3) * 6; // max 36 -> scaled X max 45; 178 - 45 = 133 >> 96!
    const hill = new THREE.Mesh(new THREE.SphereGeometry(baseR, 14, 10), hillMat);
    hill.scale.set(1.25, 0.72, 1.1);
    hill.position.set(Math.cos(angle) * 178, -6, Math.sin(angle) * 178);
    scene.add(hill);
  }

  return clouds;
}

function buildTerrainAndWildflowers(
  scene: THREE.Scene,
  biome: BiomeDefinition,
  track: SplineTrack3D,
) {
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(215, 64),
    stdMat(biome.groundTop, { map: getGroundTexture(biome, 34), roughness: 0.92 }),
  );
  ground.rotation.x = -Math.PI * 0.5;
  ground.receiveShadow = true;
  scene.add(ground);

  // Soft sunlit grass center arena disk
  const arenaDisk = new THREE.Mesh(
    new THREE.CircleGeometry(WORLD_3D.arenaRadius, 48),
    stdMat(biome.hillNear, { map: getGroundTexture(biome, 8), roughness: 0.9 }),
  );
  arenaDisk.rotation.x = -Math.PI * 0.5;
  arenaDisk.position.set(0, 0.03, 0);
  arenaDisk.receiveShadow = true;
  scene.add(arenaDisk);

  // 420 Instanced Storybook Wildflowers scattered across the meadow (off the track!)
  const rng = createRng(hashString(`flowers-${biome.id}`));
  const flowerCount = 420;
  const flowerMesh = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.28, 0),
    new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.6 }),
    flowerCount,
  );
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const palette =
    biome.id === 'snow'
      ? ['#FFFFFF', PALETTE.aquaPastel, PALETTE.lavenderSoft]
      : [PALETTE.rosePink, PALETTE.goldBright, PALETTE.lavender, PALETTE.cottonPink, PALETTE.pearl];

  let placed = 0;
  for (let tries = 0; tries < 950 && placed < flowerCount; tries++) {
    const a = rng() * Math.PI * 2;
    const r = 10 + rng() * 82;
    const fx = Math.cos(a) * r;
    const fz = Math.sin(a) * r;
    if (minDistanceToTrack(track, fx, fz) < track.halfWidth + 2.2) continue;
    dummy.position.set(fx, 0.24, fz);
    dummy.scale.set(0.8 + rng() * 0.8, 0.6 + rng() * 0.5, 0.8 + rng() * 0.8);
    dummy.rotation.y = rng() * Math.PI;
    dummy.updateMatrix();
    flowerMesh.setMatrixAt(placed, dummy.matrix);
    flowerMesh.setColorAt(placed, color.set(palette[placed % palette.length]));
    placed++;
  }
  flowerMesh.count = placed;
  flowerMesh.instanceMatrix.needsUpdate = true;
  if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true;
  scene.add(flowerMesh);

  // Lush blossom hedge ring around valley perimeter (r = 97)
  const perimCount = 72;
  for (let i = 0; i < perimCount; i++) {
    const a = (i / perimCount) * Math.PI * 2;
    const r = WORLD_3D.valleyRadius + 2.5;
    const bush = new THREE.Mesh(
      new THREE.SphereGeometry(2.8 + (i % 2) * 0.6, 8, 8),
      stdMat(i % 3 === 0 ? PALETTE.lavender : biome.hillMid),
    );
    bush.scale.set(1.25, 0.88, 1.25);
    bush.position.set(Math.cos(a) * r, 1.4, Math.sin(a) * r);
    scene.add(bush);
  }
}

/**
 * Builds the non-circular 3D Spline Track ribbon with textured riding surface,
 * continuous pastel guardrails, elevated bridge pillars, sparkling Crystal Ice Tunnel,
 * and glowing Rainbow Speed-Boost Pads!
 */
function buildSplineTrack3D(
  scene: THREE.Scene,
  track: SplineTrack3D,
  biome: BiomeDefinition,
): { boostPadMeshes: THREE.Mesh[]; trackGateMeshes: THREE.Object3D[] } {
  const samples = track.samples;
  const n = samples.length;
  const hw = track.halfWidth;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const y = s.y + 0.08;
    positions.push(s.x - s.nx * hw, y, s.z - s.nz * hw);
    positions.push(s.x + s.nx * hw, y, s.z + s.nz * hw);
    const v = i / n;
    uvs.push(0, v);
    uvs.push(1, v);

    if (i < n) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const ribbonGeo = new THREE.BufferGeometry();
  ribbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  ribbonGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  ribbonGeo.setIndex(indices);
  ribbonGeo.computeVertexNormals();

  const ribbonMesh = new THREE.Mesh(
    ribbonGeo,
    stdMat(biome.pathColor, {
      map: getTrackTexture(biome, 38),
      roughness: 0.86,
      side: THREE.DoubleSide,
    }),
  );
  ribbonMesh.receiveShadow = true;
  scene.add(ribbonMesh);

  // Solid underside & wooden bridge support pillars wherever the spline climbs into a hill/overpass!
  const pillarMat = stdMat(PALETTE.woodBlossom, {
    map: getWoodPlankTexture(PALETTE.woodBlossom),
    roughness: 0.72,
  });
  const postMat = stdMat(PALETTE.pearl, { roughness: 0.5 });
  const railMat = stdMat(PALETTE.lavenderSoft, { roughness: 0.55 });
  const chevMat = stdMat(PALETTE.goldBright, { emissive: PALETTE.gold, emissiveIntensity: 0.35 });

  // Build Track Guardrails: always-solid outer/bridge rails + mode-toggled gate rails (open wide archways in Explore!)
  const exploreGateIndices = new Set([0, 2, 4, 38, 40, 42, 78, 80, 82, 118, 120, 122]);
  const trackGateMeshes: THREE.Object3D[] = [];

  for (let i = 0; i < n; i += 2) {
    const s = samples[i];
    const next = samples[(i + 2) % n];

    // Bridge deck support pillars when elevated
    if (s.y > 0.75 && i % 4 === 0) {
      for (const side of [-1, 1]) {
        const px = s.x + s.nx * (hw - 0.6) * side;
        const pz = s.z + s.nz * (hw - 0.6) * side;
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.52, s.y + 0.1, 8),
          pillarMat,
        );
        pillar.position.set(px, s.y * 0.5, pz);
        pillar.castShadow = true;
        scene.add(pillar);
      }
    }

    // Continuous double-bar trackside guardrails on both left & right!
    const isGateSlot = !s.isBridge && exploreGateIndices.has(i);
    for (const side of [-1, 1]) {
      const rOff = (hw + 0.45) * side;
      const px = s.x + s.nx * rOff;
      const py = s.y;
      const pz = s.z + s.nz * rOff;

      const segGroup = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.55, 8), postMat);
      post.position.set(px, py + 0.78, pz);
      post.castShadow = true;
      segGroup.add(post);

      if (i % 4 === 0) {
        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 8, 8),
          stdMat(i % 8 === 0 ? PALETTE.rosePink : biome.accentColor),
        );
        cap.position.set(px, py + 1.62, pz);
        segGroup.add(cap);
      }

      const npx = next.x + next.nx * rOff;
      const npy = next.y;
      const npz = next.z + next.nz * rOff;
      const segLen = Math.hypot(npx - px, npz - pz);
      if (segLen < 12) {
        for (const barY of [0.68, 1.22]) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.16, segLen), railMat);
          bar.position.set((px + npx) * 0.5, (py + npy) * 0.5 + barY, (pz + npz) * 0.5);
          bar.lookAt(npx, npy + barY, npz);
          segGroup.add(bar);
        }
      }

      scene.add(segGroup);
      if (isGateSlot) trackGateMeshes.push(segGroup);
    }

    // Painted golden directional chevrons along the track centerline
    if (i % 8 === 0) {
      const chev = new THREE.Mesh(new THREE.ConeGeometry(0.82, 1.75, 3), chevMat);
      chev.rotation.x = Math.PI * 0.5;
      chev.rotation.z = -s.heading;
      chev.scale.set(1.1, 1, 0.14);
      chev.position.set(s.x, s.y + 0.16, s.z);
      scene.add(chev);
    }
  }

  // Sparkling Translucent Crystal / Rainbow Arch Tunnel on Snow & Rainbow tracks!
  if (track.tunnelSampleRange) {
    const [startI, endI] = track.tunnelSampleRange;
    const archMat = stdMat(
      biome.id === 'snow' ? PALETTE.aquaPastel : PALETTE.lavender,
      {
        transparent: true,
        opacity: 0.52,
        emissive: biome.id === 'snow' ? PALETTE.skyPastel : PALETTE.rosePink,
        emissiveIntensity: 0.42,
        roughness: 0.15,
      },
    );
    for (let i = startI; i <= endI; i += 2) {
      const s = samples[i % n];
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(hw + 0.7, 0.55, 8, 24, Math.PI),
        archMat,
      );
      rib.position.set(s.x, s.y + 0.2, s.z);
      rib.rotation.y = s.heading;
      scene.add(rib);
    }
  }

  // Glowing Rainbow Speed-Boost Star Pads on the circuit!
  const boostPadMeshes: THREE.Mesh[] = [];
  for (const sIdx of track.boostPadIndices) {
    const s = samples[sIdx];
    const pad = new THREE.Mesh(
      new THREE.TorusGeometry(2.3, 0.28, 8, 24),
      stdMat(PALETTE.goldBright, {
        emissive: PALETTE.rosePink,
        emissiveIntensity: 0.8,
      }),
    );
    pad.rotation.x = Math.PI * 0.5;
    pad.position.set(s.x, s.y + 0.22, s.z);
    scene.add(pad);
    boostPadMeshes.push(pad);
  }

  return { boostPadMeshes, trackGateMeshes };
}

function buildArenaFenceAndGates(scene: THREE.Scene, biome: BiomeDefinition): THREE.Group {
  const g = new THREE.Group();
  const postMat = stdMat(PALETTE.pearl);
  const railMat = stdMat(PALETTE.cottonPink);
  const count = 40;
  const r = WORLD_3D.arenaRadius;

  for (let i = 0; i < count; i++) {
    const a1 = (i / count) * Math.PI * 2;
    const a2 = ((i + 1) / count) * Math.PI * 2;
    const x1 = Math.cos(a1) * r;
    const z1 = Math.sin(a1) * r;
    const x2 = Math.cos(a2) * r;
    const z2 = Math.sin(a2) * r;

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.5, 8), postMat);
    post.position.set(x1, 0.75, z1);
    g.add(post);

    if (i % 2 === 0) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), stdMat(biome.accentColor));
      cap.position.set(x1, 1.58, z1);
      g.add(cap);
    }

    const segLen = Math.hypot(x2 - x1, z2 - z1);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.16, segLen), railMat);
    bar.position.set((x1 + x2) * 0.5, 1.15, (z1 + z2) * 0.5);
    bar.lookAt(x2, 1.15, z2);
    g.add(bar);
  }

  scene.add(g);
  return g;
}

/** Crisp beveled 5-pointed 3D star geometry (replaces primitive octahedron diamonds!) */
function createExtrudedStarGeometry(outerR = 0.5, innerR = 0.23, depth = 0.16): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 5 + Math.PI / 2;
    const sx = Math.cos(a) * r;
    const sy = Math.sin(a) * r;
    if (i === 0) shape.moveTo(sx, sy);
    else shape.lineTo(sx, sy);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.28,
    bevelSize: outerR * 0.08,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/** Plump beveled storybook 3D heart geometry */
function createExtrudedHeartGeometry(scale = 0.42, depth = 0.16): THREE.ExtrudeGeometry {
  const s = scale;
  const shape = new THREE.Shape();
  shape.moveTo(0, -s * 0.92);
  shape.bezierCurveTo(s * 0.15, -s * 0.72, s * 1.15, -s * 0.05, s * 1.02, s * 0.52);
  shape.bezierCurveTo(s * 0.92, s * 1.05, s * 0.22, s * 1.05, 0, s * 0.54);
  shape.bezierCurveTo(-s * 0.22, s * 1.05, -s * 0.92, s * 1.05, -s * 1.02, s * 0.52);
  shape.bezierCurveTo(-s * 1.15, -s * 0.05, -s * 0.15, -s * 0.72, 0, -s * 0.92);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.34,
    bevelSize: s * 0.1,
    bevelSegments: 3,
  });
  geo.center();
  return geo;
}

/** Arched stained-glass window module for castles and barns */
function createArchedWindow3D(
  width: number,
  height: number,
  frameMat: THREE.Material,
  glassMat: THREE.Material,
): THREE.Group {
  const wg = new THREE.Group();
  const archR = width * 0.5;
  const rectH = Math.max(0.2, height - archR);

  // Outer pearl stone frame
  const outerShape = new THREE.Shape();
  const fw = width * 0.5 + 0.18;
  outerShape.moveTo(-fw, -rectH * 0.5);
  outerShape.lineTo(fw, -rectH * 0.5);
  outerShape.lineTo(fw, rectH * 0.5);
  outerShape.absarc(0, rectH * 0.5, fw, 0, Math.PI, false);
  outerShape.closePath();

  const frame = new THREE.Mesh(
    new THREE.ExtrudeGeometry(outerShape, { depth: 0.28, bevelEnabled: false }),
    frameMat,
  );
  frame.position.set(0, 0, -0.08);
  wg.add(frame);

  // Glowing stained-glass pane
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), glassMat);
  pane.position.set(0, archR * 0.28, 0.22);
  wg.add(pane);

  // Pearl window sill
  const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, 0.22, 0.45), frameMat);
  sill.position.set(0, -rectH * 0.5 - 0.08, 0.14);
  wg.add(sill);

  return wg;
}

function buildBarrels3D(
  scene: THREE.Scene,
  barrels: readonly BarrelTarget[],
): { barrelGroup: THREE.Group; barrelHalos: THREE.Mesh[] } {
  const group = new THREE.Group();
  const halos: THREE.Mesh[] = [];
  const stripeMat = stdMat(PALETTE.pearl);
  const starGeo = createExtrudedStarGeometry(0.42, 0.2, 0.14);

  for (const b of barrels) {
    const bg = new THREE.Group();
    bg.position.set(b.x, 0, b.z);

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.85, 1.9, 16),
      stdMat(b.color, { roughness: 0.45 }),
    );
    body.position.set(0, 0.95, 0);
    body.castShadow = true;
    bg.add(body);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.42, 16), stripeMat);
    band.position.set(0, 0.95, 0);
    bg.add(band);

    const starTop = new THREE.Mesh(
      starGeo,
      stdMat(PALETTE.goldBright, { emissive: PALETTE.gold, emissiveIntensity: 0.55 }),
    );
    starTop.position.set(0, 2.4, 0);
    bg.add(starTop);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(3.4, 0.22, 8, 28),
      stdMat(PALETTE.goldBright, { emissive: PALETTE.rosePink, emissiveIntensity: 0.75 }),
    );
    halo.rotation.x = Math.PI * 0.5;
    halo.position.set(0, 0.22, 0);
    bg.add(halo);
    halos.push(halo);

    group.add(bg);
  }

  scene.add(group);
  return { barrelGroup: group, barrelHalos: halos };
}

function buildDetailedCastle3D(
  scene: THREE.Scene,
  x: number,
  z: number,
  biome: BiomeDefinition,
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const stoneTex = getCastleStoneTexture(biome.castleColor);
  const roofTex = getRoofShingleTexture(biome.castleRoof);
  const wallMat = stdMat(biome.castleColor, { map: stoneTex, roughness: 0.65 });
  const roofMat = stdMat(biome.castleRoof, { map: roofTex, roughness: 0.46 });
  const pearlMat = stdMat(PALETTE.pearl, { roughness: 0.45 });
  const goldMat = stdMat(PALETTE.goldBright, {
    roughness: 0.26,
    metalness: 0.45,
    emissive: PALETTE.gold,
    emissiveIntensity: 0.3,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    map: getStainedGlassTexture(),
    emissive: new THREE.Color(PALETTE.cottonPink),
    emissiveIntensity: 0.32,
    roughness: 0.22,
  });
  const flagMat = stdMat(PALETTE.rosePink, {
    emissive: PALETTE.rosePink,
    emissiveIntensity: 0.2,
    side: THREE.DoubleSide,
  });
  const starFinialGeo = createExtrudedStarGeometry(1.05, 0.48, 0.26);

  const keep = new THREE.Mesh(new THREE.BoxGeometry(19, 13.5, 14), wallMat);
  keep.position.set(0, 6.75, 0);
  keep.castShadow = true;
  keep.receiveShadow = true;
  g.add(keep);

  // Castle battlements across front & back roof parapet
  for (let bx = -8; bx <= 8; bx += 3.2) {
    for (const bz of [6.6, -6.6]) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.5, 1.4), wallMat);
      merlon.position.set(bx, 14.2, bz);
      g.add(merlon);
    }
  }

  // Royal Arched Entrance Portal (gold surround + recessed deep purple oak doors + twin glowing lanterns)
  const gateFrame = createArchedWindow3D(
    5.4,
    6.4,
    goldMat,
    stdMat(PALETTE.purpleRoyal, {
      map: getWoodPlankTexture(PALETTE.purpleRoyal),
      roughness: 0.6,
    }),
  );
  gateFrame.position.set(0, 2.4, 7.02);
  g.add(gateFrame);

  for (const lx of [-3.6, 3.6]) {
    const lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 2.6, 8), goldMat);
    lanternPost.position.set(lx, 1.3, 7.6);
    g.add(lanternPost);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 12, 10),
      stdMat(PALETTE.goldBright, { emissive: PALETTE.goldBright, emissiveIntensity: 0.85 }),
    );
    orb.position.set(lx, 2.9, 7.6);
    g.add(orb);
  }

  // Arched leaded stained-glass windows across the castle facade
  for (const wx of [-6.0, 0, 6.0]) {
    const win = createArchedWindow3D(2.2, 3.4, pearlMat, glassMat);
    win.position.set(wx, wx === 0 ? 9.6 : 8.6, 7.05);
    g.add(win);
  }

  // Pennant flag shape for spire tops
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0.55);
  flagShape.lineTo(2.4, 0.12);
  flagShape.lineTo(0, -0.55);
  flagShape.closePath();
  const flagGeo = new THREE.ShapeGeometry(flagShape);

  const spires: [number, number, number, number][] = [
    [-10, -7, 2.8, 18],
    [10, -7, 2.8, 18],
    [-10, 7, 2.8, 16.5],
    [10, 7, 2.8, 16.5],
    [0, -1, 3.8, 24.5],
  ];
  for (const [sx, sz, rad, h] of spires) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.92, rad, h, 16), wallMat);
    tower.position.set(sx, h * 0.5, sz);
    tower.castShadow = true;
    g.add(tower);

    // Decorative gold turret band
    const band = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.95, 0.22, 8, 20), goldMat);
    band.rotation.x = Math.PI * 0.5;
    band.position.set(sx, h - 0.3, sz);
    g.add(band);

    const roof =
      biome.id === 'sunset'
        ? new THREE.Mesh(new THREE.SphereGeometry(rad * 1.18, 16, 12), roofMat)
        : new THREE.Mesh(new THREE.ConeGeometry(rad * 1.28, 7.2, 16), roofMat);
    roof.position.set(sx, h + (biome.id === 'sunset' ? 1.5 : 3.4), sz);
    roof.castShadow = true;
    g.add(roof);

    const tipY = h + (biome.id === 'sunset' ? 5.8 : 7.5);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.4, 6), goldMat);
    pole.position.set(sx, tipY + 0.6, sz);
    g.add(pole);

    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.set(sx + 0.08, tipY + 1.1, sz);
    g.add(flag);

    const finial = new THREE.Mesh(starFinialGeo, goldMat);
    finial.position.set(sx, tipY + 2.0, sz);
    g.add(finial);
  }

  scene.add(g);
}

function buildDetailedBarn3D(scene: THREE.Scene, x: number, z: number) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = Math.PI * 0.5;

  const wallMat = stdMat(PALETTE.woodBlossom, {
    map: getWoodPlankTexture(PALETTE.woodBlossom),
    roughness: 0.72,
  });
  const trimMat = stdMat(PALETTE.pearl, { roughness: 0.5 });
  const roofMat = stdMat(PALETTE.purpleRoyal, {
    map: getRoofShingleTexture(PALETTE.purpleRoyal),
    roughness: 0.48,
  });
  const goldMat = stdMat(PALETTE.goldBright, {
    emissive: PALETTE.gold,
    emissiveIntensity: 0.3,
    metalness: 0.4,
    roughness: 0.28,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    map: getStainedGlassTexture(),
    emissive: new THREE.Color('#FFF3D4'),
    emissiveIntensity: 0.28,
    roughness: 0.25,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(14, 7.6, 11), wallMat);
  body.position.set(0, 3.8, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // White corner trim posts
  for (const [cx, cz] of [
    [-7.02, 5.52],
    [7.02, 5.52],
    [-7.02, -5.52],
    [7.02, -5.52],
  ]) {
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.48, 7.7, 0.48), trimMat);
    corner.position.set(cx, 3.85, cz);
    g.add(corner);
  }

  const roof = new THREE.Mesh(new THREE.ConeGeometry(11.0, 6.4, 4), roofMat);
  roof.rotation.y = Math.PI * 0.25;
  roof.scale.set(1.25, 1, 1.0);
  roof.position.set(0, 10.6, 0);
  roof.castShadow = true;
  g.add(roof);

  // Cozy sunlit barn double doorway with pearl X-bracing & gold pediment star
  const doorArch = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 5.2, 0.5),
    stdMat(PALETTE.purpleDeep, { emissive: PALETTE.goldBright, emissiveIntensity: 0.24 }),
  );
  doorArch.position.set(0, 2.6, 5.42);
  g.add(doorArch);

  const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.55, 0.8), trimMat);
  doorFrameTop.position.set(0, 5.4, 5.45);
  g.add(doorFrameTop);

  for (const dx of [-2.45, 2.45]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.4, 0.75), trimMat);
    jamb.position.set(dx, 2.7, 5.45);
    g.add(jamb);
  }

  const emblemStar = new THREE.Mesh(createExtrudedStarGeometry(0.75, 0.34, 0.2), goldMat);
  emblemStar.position.set(0, 6.45, 5.65);
  g.add(emblemStar);

  // Twin arched stained-glass barn windows beside the entrance
  for (const wx of [-4.6, 4.6]) {
    const bWin = createArchedWindow3D(1.85, 2.4, trimMat, glassMat);
    bWin.position.set(wx, 4.3, 5.52);
    g.add(bWin);
  }

  // Woven golden straw hay bales stacked outside the barn
  const hayMat = stdMat('#F5D57A', { map: getStrawHayTexture(), roughness: 0.88 });
  for (const [hx, hy, hz, ry] of [
    [-4.8, 0.72, 6.65, 0.14],
    [-4.6, 2.02, 6.55, -0.1],
    [4.8, 0.72, 6.65, -0.18],
  ]) {
    const hay = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.35, 1.5), hayMat);
    hay.position.set(hx, hy, hz);
    hay.rotation.y = ry;
    hay.castShadow = true;
    g.add(hay);
  }

  scene.add(g);
}

function buildTeaGazebo3D(scene: THREE.Scene, x: number, z: number) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const floor = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.8, 0.6, 14), stdMat(PALETTE.pearl));
  floor.position.set(0, 0.3, 0);
  g.add(floor);

  const pillarMat = stdMat(PALETTE.lavenderSoft);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 5.2, 8), pillarMat);
    p.position.set(Math.cos(a) * 4.5, 2.9, Math.sin(a) * 4.5);
    g.add(p);
  }

  const dome = new THREE.Mesh(
    new THREE.ConeGeometry(6.3, 3.8, 14),
    stdMat(PALETTE.rosePink, { map: getRoofShingleTexture(PALETTE.rosePink) }),
  );
  dome.position.set(0, 7.3, 0);
  dome.castShadow = true;
  g.add(dome);

  const cake = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 1.1, 12), stdMat(PALETTE.blushPink));
  cake.position.set(0, 1.2, 0);
  g.add(cake);

  scene.add(g);
}

function buildPondAndBrook3D(
  scene: THREE.Scene,
  pondX: number,
  pondZ: number,
  pondRadius: number,
  brookPoints: readonly { x: number; z: number }[],
  waterTex: THREE.CanvasTexture,
) {
  const waterMat = stdMat('#FFFFFF', {
    map: waterTex,
    roughness: 0.14,
    metalness: 0.12,
    emissive: PALETTE.skyPastel,
    emissiveIntensity: 0.2,
    transparent: true,
    opacity: 0.88,
  });

  const pond = new THREE.Mesh(new THREE.CircleGeometry(pondRadius, 32), waterMat);
  pond.rotation.x = -Math.PI * 0.5;
  pond.position.set(pondX, 0.08, pondZ);
  scene.add(pond);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(pondRadius, 0.36, 8, 32),
    stdMat(PALETTE.pearl),
  );
  rim.rotation.x = Math.PI * 0.5;
  rim.position.set(pondX, 0.18, pondZ);
  scene.add(rim);

  const spire = new THREE.Mesh(
    new THREE.ConeGeometry(1.0, 3.0, 10),
    stdMat(PALETTE.lavenderSoft, { emissive: PALETTE.aquaPastel, emissiveIntensity: 0.28 }),
  );
  spire.position.set(pondX, 1.5, pondZ);
  scene.add(spire);

  for (let i = 0; i < brookPoints.length - 1; i++) {
    const a = brookPoints[i];
    const b = brookPoints[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z) + 2.2;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 6.4), waterMat);
    seg.position.set((a.x + b.x) * 0.5, 0.06, (a.z + b.z) * 0.5);
    seg.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    scene.add(seg);
  }

  // Arched Wood-Planked Bridge spanning the southern brook!
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(0, 0, 68);
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.45, 9.8),
    stdMat(PALETTE.woodCream, { map: getWoodPlankTexture(PALETTE.woodCream) }),
  );
  deck.position.set(0, 0.34, 0);
  deck.receiveShadow = true;
  bridgeGroup.add(deck);

  for (const side of [-3.3, 3.3]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.2, 9.8), stdMat(PALETTE.woodBlossom));
    rail.position.set(side, 1.0, 0);
    bridgeGroup.add(rail);
  }
  scene.add(bridgeGroup);
}

function buildInteractivePads(scene: THREE.Scene, sim: WorldSim3D): THREE.Mesh[] {
  const rings: THREE.Mesh[] = [];
  for (const pad of sim.layout.pads) {
    if (pad.id === 'bridge') continue;
    const col = pad.id === 'fireworks' ? PALETTE.goldBright : PALETTE.mintGrass;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(pad.radius * 0.72, 0.32, 10, 28),
      stdMat(col, { emissive: col, emissiveIntensity: 0.65 }),
    );
    ring.rotation.x = Math.PI * 0.5;
    ring.position.set(pad.x, 0.22, pad.z);
    scene.add(ring);
    rings.push(ring);
  }
  return rings;
}

function buildCheckpointsAndArch(
  scene: THREE.Scene,
  sim: WorldSim3D,
  biome: BiomeDefinition,
): THREE.Mesh[] {
  const rings: THREE.Mesh[] = [];
  const hw = sim.layout.track.halfWidth;

  for (const cp of sim.layout.checkpoints) {
    if (cp.index === 0) {
      const arch = new THREE.Group();
      arch.position.set(cp.x, cp.y, cp.z);
      arch.rotation.y = cp.heading;

      const pillarMat = stdMat(PALETTE.pearl, { map: getCastleStoneTexture(PALETTE.pearl) });
      const bannerMat = stdMat(biome.accentColor, { emissive: PALETTE.rosePink, emissiveIntensity: 0.24 });
      const goldMat = stdMat(PALETTE.goldBright, { emissive: PALETTE.gold, emissiveIntensity: 0.38 });

      for (const side of [-hw - 0.6, hw + 0.6]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 9.5, 14), pillarMat);
        col.position.set(side, 4.75, 0);
        col.castShadow = true;
        arch.add(col);

        const cap = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.2, 12), bannerMat);
        cap.position.set(side, 10.6, 0);
        arch.add(cap);
      }

      const topArch = new THREE.Mesh(
        new THREE.TorusGeometry(hw + 0.6, 0.52, 10, 28, Math.PI),
        bannerMat,
      );
      topArch.position.set(0, 8.8, 0);
      arch.add(topArch);

      const crownStar = new THREE.Mesh(
        createExtrudedStarGeometry(1.3, 0.58, 0.28),
        goldMat,
      );
      crownStar.position.set(0, 16.4, 0);
      arch.add(crownStar);

      scene.add(arch);
    }

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.6, 0.26, 10, 28),
      stdMat(PALETTE.goldBright, {
        emissive: PALETTE.rosePink,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.88,
      }),
    );
    ring.position.set(cp.x, cp.y + 3.8, cp.z);
    ring.rotation.y = cp.heading;
    scene.add(ring);
    rings.push(ring);
  }

  return rings;
}

function buildHurdles3D(
  scene: THREE.Scene,
  hurdles: readonly ArenaHurdle[],
  biome: BiomeDefinition,
): {
  hurdleGroups: { group: THREE.Group; zone: 'arena' | 'track' }[];
  hurdleBeacons: { beacon: THREE.Mesh; baseY: number; orderIndex: number }[];
} {
  const hurdleGroups: { group: THREE.Group; zone: 'arena' | 'track' }[] = [];
  const hurdleBeacons: { beacon: THREE.Mesh; baseY: number; orderIndex: number }[] = [];
  const postMat = stdMat(PALETTE.pearl);
  const stripeMat = stdMat(PALETTE.rosePink);
  const purpleMat = stdMat(PALETTE.purpleBright);
  const woodMat = stdMat(PALETTE.woodWarm, { map: getWoodPlankTexture(PALETTE.woodWarm) });
  const greenMat = stdMat(PALETTE.meadowGreen);

  for (const h of hurdles) {
    const g = new THREE.Group();
    g.position.set(h.x, h.y, h.z);
    g.rotation.y = h.rotationY;

    if (h.kind === 'rainbowHoop') {
      RAINBOW_RIBBON_COLORS.slice(0, 4).forEach((col, i) => {
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(h.width * 0.48 - i * 0.22, 0.14, 8, 24, Math.PI),
          stdMat(col, { emissive: col, emissiveIntensity: 0.25 }),
        );
        arc.position.set(0, 0.2, 0);
        g.add(arc);
      });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, h.width * 0.9, 10), postMat);
      pole.rotation.z = Math.PI * 0.5;
      pole.position.set(0, h.height, 0);
      g.add(pole);
    } else if (h.kind === 'log') {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, h.width, 12), woodMat);
      log.rotation.z = Math.PI * 0.5;
      log.position.set(0, 0.55, 0);
      log.castShadow = true;
      g.add(log);
      for (const mx of [-1.4, 1.4]) {
        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 8, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
          stripeMat,
        );
        cap.position.set(mx, 1.15, 0);
        g.add(cap);
      }
    } else if (h.kind === 'flowerWall') {
      const hedge = new THREE.Mesh(
        new THREE.BoxGeometry(h.width, h.height, 0.9),
        stdMat(biome.id === 'snow' ? '#D6EEFF' : PALETTE.meadowGreen),
      );
      hedge.position.set(0, h.height * 0.5, 0);
      hedge.castShadow = true;
      g.add(hedge);
      for (let f = -2; f <= 2; f++) {
        const bloom = new THREE.Mesh(
          new THREE.SphereGeometry(0.26, 8, 8),
          stdMat(f % 2 === 0 ? PALETTE.cottonPink : PALETTE.goldBright),
        );
        bloom.position.set(f * 1.1, h.height + 0.15, 0);
        g.add(bloom);
      }
    } else {
      for (const side of [-h.width * 0.5, h.width * 0.5]) {
        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.35, h.height + 0.85, 0.35), postMat);
        stand.position.set(side, (h.height + 0.85) * 0.5, 0);
        stand.castShadow = true;
        g.add(stand);

        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), stripeMat);
        finial.position.set(side, h.height + 1.0, 0);
        g.add(finial);
      }
      for (const py of [h.height, h.height * 0.55]) {
        const bar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.13, 0.13, h.width, 10),
          py === h.height ? purpleMat : stripeMat,
        );
        bar.rotation.z = Math.PI * 0.5;
        bar.position.set(0, py, 0);
        bar.castShadow = true;
        g.add(bar);
      }
      const box = new THREE.Mesh(new THREE.BoxGeometry(h.width - 0.8, 0.45, 0.7), greenMat);
      box.position.set(0, 0.22, 0);
      g.add(box);
    }

    scene.add(g);
    hurdleGroups.push({ group: g, zone: h.zone });

    if (h.orderIndex !== undefined) {
      const beacon = new THREE.Mesh(
        createExtrudedStarGeometry(0.85, 0.38, 0.22),
        stdMat(PALETTE.goldBright, { emissive: PALETTE.gold, emissiveIntensity: 0.75 }),
      );
      const baseY = h.y + h.height + 3.2;
      beacon.position.set(h.x, baseY, h.z);
      beacon.visible = false;
      scene.add(beacon);
      hurdleBeacons.push({ beacon, baseY, orderIndex: h.orderIndex });
    }
  }

  return { hurdleGroups, hurdleBeacons };
}

function buildCollectibles3D(
  scene: THREE.Scene,
  collectibles: readonly WorldCollectible3D[],
): Map<number, THREE.Object3D> {
  const map = new Map<number, THREE.Object3D>();
  const starGeo = createExtrudedStarGeometry(0.54, 0.25, 0.18);
  const heartGeo = createExtrudedHeartGeometry(0.42, 0.16);
  const starMat = stdMat(PALETTE.goldBright, {
    emissive: PALETTE.gold,
    emissiveIntensity: 0.55,
    metalness: 0.35,
    roughness: 0.25,
  });
  const carrotMat = stdMat('#FF9E64', { emissive: '#FF9E64', emissiveIntensity: 0.18, roughness: 0.45 });
  const ridgeMat = stdMat('#E87D3E', { roughness: 0.55 });
  const leafMat = stdMat(PALETTE.mintGrass, { roughness: 0.48 });
  const stemMat = stdMat(PALETTE.woodBark, { roughness: 0.72 });
  const appleMat = stdMat('#F56E92', {
    emissive: '#F279B8',
    emissiveIntensity: 0.18,
    roughness: 0.24,
  });
  const highlightMat = stdMat('#FFF5FA', { roughness: 0.15 });
  const heartMat = stdMat(PALETTE.rosePink, {
    emissive: PALETTE.rosePink,
    emissiveIntensity: 0.45,
    roughness: 0.28,
  });

  // Sculpted carrot lathe profile (smooth tapered root with rounded shoulder)
  const carrotPts = [
    new THREE.Vector2(0.01, -0.52),
    new THREE.Vector2(0.08, -0.35),
    new THREE.Vector2(0.16, -0.05),
    new THREE.Vector2(0.24, 0.25),
    new THREE.Vector2(0.25, 0.42),
    new THREE.Vector2(0.14, 0.5),
    new THREE.Vector2(0.0, 0.51),
  ];
  const carrotGeo = new THREE.LatheGeometry(carrotPts, 12);

  for (const c of collectibles) {
    let obj: THREE.Object3D;
    if (c.kind === 'carrot') {
      const g = new THREE.Group();
      const root = new THREE.Group();
      root.rotation.z = -0.35;
      const body = new THREE.Mesh(carrotGeo, carrotMat);
      root.add(body);
      // Subtle horizontal carrot ridges
      for (const ry of [-0.12, 0.08, 0.26]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16 + ry * 0.28, 0.02, 6, 12), ridgeMat);
        ring.rotation.x = Math.PI * 0.5;
        ring.position.y = ry;
        root.add(ring);
      }
      // 3-leaf leafy green crown
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.24, 5, 8), leafMat);
        leaf.position.set(Math.cos(a) * 0.1, 0.62, Math.sin(a) * 0.1);
        leaf.rotation.z = -Math.cos(a) * 0.45;
        leaf.rotation.x = Math.sin(a) * 0.45;
        root.add(leaf);
      }
      g.add(root);
      obj = g;
    } else if (c.kind === 'apple') {
      const g = new THREE.Group();
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), appleMat);
      fruit.scale.set(1.06, 0.94, 1.04);
      g.add(fruit);
      // Cute glossy highlight cheek
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), highlightMat);
      shine.scale.set(0.7, 1.3, 0.5);
      shine.position.set(-0.18, 0.16, 0.34);
      g.add(shine);
      // Curved wooden stem
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.26, 6), stemMat);
      stem.position.set(0.02, 0.46, 0);
      stem.rotation.z = -0.18;
      g.add(stem);
      // Twin crisp mint leaves
      for (const [lx, rz] of [
        [0.18, -0.55],
        [-0.14, 0.65],
      ]) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), leafMat);
        leaf.scale.set(1.55, 0.42, 0.78);
        leaf.position.set(lx, 0.47, 0.04);
        leaf.rotation.z = rz;
        g.add(leaf);
      }
      obj = g;
    } else if (c.kind === 'heart') {
      obj = new THREE.Mesh(heartGeo, heartMat);
    } else {
      obj = new THREE.Mesh(starGeo, starMat);
    }

    obj.position.set(c.x, c.y, c.z);
    scene.add(obj);
    map.set(c.id, obj);
  }
  return map;
}

function buildCritters3D(
  scene: THREE.Scene,
  critters: readonly CritterFriend3D[],
): {
  critterMap: Map<number, THREE.Object3D>;
  critterFoalRigs: Map<number, HorseRig3D>;
  critterWaveArms: Map<number, THREE.Object3D>;
} {
  const critterMap = new Map<number, THREE.Object3D>();
  const critterFoalRigs = new Map<number, HorseRig3D>();
  const critterWaveArms = new Map<number, THREE.Object3D>();

  const eyeMat = stdMat(PALETTE.eyeDark, { roughness: 0.12 });
  const glintMat = stdMat('#FFFFFF', { emissive: '#FFFFFF', emissiveIntensity: 0.6 });
  const blushMat = stdMat(PALETTE.blushPink, { roughness: 0.6 });
  const innerEarMat = stdMat(PALETTE.cottonPink, { roughness: 0.65 });
  const whiteFluffMat = stdMat('#FFFDFE', { roughness: 0.78 });
  const goldMat = stdMat(PALETTE.goldBright, {
    emissive: PALETTE.gold,
    emissiveIntensity: 0.32,
    metalness: 0.4,
    roughness: 0.28,
  });

  const foalHorseIds = ['starlight', 'blossom', 'clover', 'moonbeam'] as const;
  const foalManeIds = ['rainbow', 'cottonPink', 'pearl', 'golden'] as const;

  for (const c of critters) {
    const g = new THREE.Group();
    if (c.kind === 'bunny') {
      const coat = [PALETTE.pearl, PALETTE.blushPink, PALETTE.lavenderSoft, PALETTE.peachCream][
        c.tint % 4
      ];
      const m = stdMat(coat, { roughness: 0.65 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.54, 14, 12), m);
      body.scale.set(0.95, 1.05, 1.15);
      body.position.set(0, 0.52, 0);
      body.castShadow = true;
      g.add(body);

      // Cute white belly & fluffy cottontail pom-pom
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), whiteFluffMat);
      belly.position.set(0, 0.48, 0.24);
      g.add(belly);

      const cottonTail = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), whiteFluffMat);
      cottonTail.position.set(0, 0.44, -0.58);
      g.add(cottonTail);

      // Little tucked bunny paws
      for (const side of [-1, 1]) {
        const paw = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), whiteFluffMat);
        paw.scale.set(0.85, 0.6, 1.3);
        paw.position.set(side * 0.28, 0.14, 0.25);
        g.add(paw);
      }

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), m);
      head.scale.set(1.04, 0.96, 1.02);
      head.position.set(0, 1.06, 0.32);
      g.add(head);

      // Pink button nose
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), innerEarMat);
      nose.scale.set(1.2, 0.85, 0.85);
      nose.position.set(0, 1.01, 0.74);
      g.add(nose);

      for (const side of [-1, 1]) {
        // Outer ear + pastel pink inner ear
        const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.48, 6, 10), m);
        ear.position.set(side * 0.18, 1.62, 0.24);
        ear.rotation.z = -side * 0.12;
        g.add(ear);

        const innerEar = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.36, 5, 8), innerEarMat);
        innerEar.position.set(side * 0.18, 1.61, 0.31);
        innerEar.rotation.z = -side * 0.12;
        g.add(innerEar);

        // Sparkling anime eye + white catchlight + rosy blush
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), eyeMat);
        eye.position.set(side * 0.17, 1.12, 0.69);
        g.add(eye);

        const glint = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), glintMat);
        glint.position.set(side * 0.17 + 0.02, 1.15, 0.75);
        g.add(glint);

        const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), blushMat);
        cheek.scale.set(1.25, 0.75, 0.5);
        cheek.position.set(side * 0.27, 0.98, 0.64);
        g.add(cheek);
      }
    } else if (c.kind === 'foal') {
      // Real sculpted & animated 3D Baby Unicorn Foal (no primitive capsule limbs!)
      const foalRig = createBabyFoalRig3D(
        {
          horseId: foalHorseIds[c.tint % foalHorseIds.length],
          maneId: foalManeIds[c.tint % foalManeIds.length],
          tackId: 'princessPink',
          accessoryId: 'unicornHorn',
        },
        { outfitId: 'princess', skinId: 'light', hairId: 'golden' },
      );
      foalRig.root.scale.setScalar(1.05);
      g.add(foalRig.root);
      critterFoalRigs.set(c.id, foalRig);
    } else {
      // Sculpted cheering Princess & Prince Royal Villagers with hair, arms & crowns!
      const isPrincess = c.kind === 'princess';
      const primaryColor = isPrincess
        ? c.tint % 2 === 0
          ? PALETTE.rosePink
          : PALETTE.cottonPink
        : c.tint % 2 === 0
          ? PALETTE.purpleRoyal
          : PALETTE.skyPastel;
      const trimColor = isPrincess ? PALETTE.blushPink : PALETTE.lavenderSoft;
      const hairColor = [PALETTE.goldBright, '#8C584C', PALETTE.rosePink, PALETTE.purpleBright][
        c.tint % 4
      ];
      const gownMat = stdMat(primaryColor, { roughness: 0.48 });
      const trimMat = stdMat(trimColor, { roughness: 0.52 });
      const skinMat = stdMat(PALETTE.skinLight, { roughness: 0.6 });
      const hairMat = stdMat(hairColor, { roughness: 0.45 });

      // Layered pleated skirt / tunic + bodice + golden sash
      const skirt = new THREE.Mesh(
        new THREE.ConeGeometry(isPrincess ? 0.64 : 0.48, 1.15, 16),
        gownMat,
      );
      skirt.position.set(0, 0.58, 0);
      skirt.castShadow = true;
      g.add(skirt);

      const ruffle = new THREE.Mesh(
        new THREE.TorusGeometry(isPrincess ? 0.6 : 0.45, 0.08, 8, 18),
        trimMat,
      );
      ruffle.rotation.x = Math.PI * 0.5;
      ruffle.position.set(0, 0.14, 0);
      g.add(ruffle);

      const bodice = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.58, 14), gownMat);
      bodice.position.set(0, 1.32, 0);
      bodice.castShadow = true;
      g.add(bodice);

      const belt = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.055, 8, 16), goldMat);
      belt.rotation.x = Math.PI * 0.5;
      belt.position.set(0, 1.08, 0);
      g.add(belt);

      // Head + smiling eyes + blush + sculpted hair + crown!
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.33, 14, 12), skinMat);
      head.position.set(0, 1.88, 0);
      g.add(head);

      const hairCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.355, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
        hairMat,
      );
      hairCap.position.set(0, 1.92, -0.02);
      g.add(hairCap);

      if (isPrincess) {
        // Flowing princess hair back curls
        const backHair = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.42, 6, 10), hairMat);
        backHair.position.set(0, 1.56, -0.22);
        backHair.rotation.x = 0.2;
        g.add(backHair);
      }

      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), eyeMat);
        eye.position.set(side * 0.12, 1.9, 0.29);
        g.add(eye);

        const glint = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), glintMat);
        glint.position.set(side * 0.12 + 0.015, 1.92, 0.335);
        g.add(glint);

        const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), blushMat);
        cheek.scale.set(1.2, 0.75, 0.5);
        cheek.position.set(side * 0.19, 1.8, 0.27);
        g.add(cheek);
      }

      // Resting left arm + animated cheering/waving right arm!
      const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.42, 6, 8), gownMat);
      leftArm.position.set(-0.36, 1.32, 0.06);
      leftArm.rotation.z = 0.35;
      g.add(leftArm);

      const wavePivot = new THREE.Group();
      wavePivot.position.set(0.32, 1.5, 0.04);
      const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.44, 6, 8), gownMat);
      rightArm.position.set(0, -0.22, 0);
      wavePivot.add(rightArm);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), skinMat);
      hand.position.set(0, -0.46, 0);
      wavePivot.add(hand);
      wavePivot.rotation.z = -2.3;
      g.add(wavePivot);
      critterWaveArms.set(c.id, wavePivot);

      // Royal Golden Crown with gem points
      const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.16, 10), goldMat);
      crownBase.position.set(0, 2.24, 0);
      g.add(crownBase);
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        const point = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 5), goldMat);
        point.position.set(Math.cos(pa) * 0.18, 2.38, Math.sin(pa) * 0.18);
        g.add(point);
      }
    }

    g.position.set(c.x, 0, c.z);
    scene.add(g);
    critterMap.set(c.id, g);
  }

  return { critterMap, critterFoalRigs, critterWaveArms };
}

/** Lush multi-cluster shaded storybook trees (no plain single spheres!) */
function createLushTree3D(biome: BiomeDefinition, variant: number): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = stdMat(biome.id === 'snow' ? PALETTE.stoneDark : PALETTE.woodBark, {
    roughness: 0.85,
  });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.62, 4.1, 10), trunkMat);
  trunk.position.set(0, 2.05, 0);
  trunk.castShadow = true;
  g.add(trunk);

  if (biome.id === 'snow') {
    const tiers: [number, number, number, string][] = [
      [3.4, 2.7, 2.9, '#B9E1FF'],
      [5.3, 2.1, 2.7, '#DDF2FF'],
      [7.0, 1.4, 2.4, '#FFFFFF'],
    ];
    for (const [y, r, h, c] of tiers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), stdMat(c));
      cone.position.set(0, y, 0);
      cone.castShadow = true;
      g.add(cone);
    }
  } else if (biome.id === 'sunset') {
    const leafMat = stdMat(variant % 2 === 0 ? PALETTE.leafMint : PALETTE.goldBright);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 6), leafMat);
      frond.scale.set(1.55, 0.32, 0.65);
      frond.position.set(Math.cos(a) * 1.5, 4.2, Math.sin(a) * 1.5);
      frond.rotation.y = -a;
      g.add(frond);
    }
  } else {
    const primaryCol =
      biome.id === 'sakura'
        ? variant % 2 === 0
          ? PALETTE.cottonPink
          : PALETTE.blushPink
        : biome.id === 'rainbow'
          ? RAINBOW_RIBBON_COLORS[variant % RAINBOW_RIBBON_COLORS.length]
          : variant % 3 === 0
            ? PALETTE.lavender
            : PALETTE.leafMint;
    const highlightCol =
      biome.id === 'sakura' ? '#FFF0F7' : biome.id === 'rainbow' ? PALETTE.goldBright : '#B2F0C9';

    const baseMat = stdMat(primaryCol, { roughness: 0.72 });
    const topMat = stdMat(highlightCol, { roughness: 0.65 });
    for (const [cx, cy, cz, r, isTop] of [
      [0, 5.4, 0, 2.15, true],
      [-1.4, 4.4, 0.8, 1.65, false],
      [1.4, 4.5, -0.7, 1.7, false],
      [0.4, 4.3, 1.35, 1.5, false],
      [-0.7, 4.7, -1.2, 1.5, true],
    ] as const) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), isTop ? topMat : baseMat);
      puff.position.set(cx, cy, cz);
      puff.castShadow = true;
      g.add(puff);
    }
  }

  return g;
}

function createGuideArrow3D(): THREE.Group {
  const g = new THREE.Group();
  const arrowMat = stdMat(PALETTE.goldBright, {
    emissive: PALETTE.gold,
    emissiveIntensity: 0.78,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.0, 8), arrowMat);
  cone.rotation.x = Math.PI * 0.5;
  cone.position.set(0, 0, 0.45);
  g.add(cone);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.7, 8), arrowMat);
  shaft.rotation.x = Math.PI * 0.5;
  shaft.position.set(0, 0, -0.28);
  g.add(shaft);
  return g;
}

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}
