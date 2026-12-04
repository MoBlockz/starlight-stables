import * as THREE from 'three';
import { getBiomeById, type BiomeDefinition } from '../game/catalog';
import { PALETTE, RAINBOW_RIBBON_COLORS } from '../game/palette';
import type { HorseStyleConfig, RiderStyleConfig } from '../state/saveStore';
import { animateHorseRig3D, createHorseRig3D, type HorseRig3D } from './horseMesh';
import {
  trackHeadingAt,
  trackPointAt,
  WORLD_3D,
  type ArenaHurdle,
  type CritterFriend3D,
  type WorldCollectible3D,
} from './worldLayout';
import type { WorldSim3D } from './worldSim';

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
  } = {},
) {
  const params: THREE.MeshStandardMaterialParameters = {
    color: new THREE.Color(color),
    roughness: opts.roughness ?? 0.65,
    metalness: opts.metalness ?? 0.04,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
  };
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
  syncAndRender: (sim: WorldSim3D, dt: number) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

const MAX_PARTICLES = 240;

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
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(biome.skyMid);
  scene.fog = new THREE.FogExp2(new THREE.Color(biome.skyBottom).getHex(), 0.0052);

  const camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.3, 340);

  // Soft storybook lighting (no harsh black shadows!)
  const hemi = new THREE.HemisphereLight(biome.skyTop, biome.groundTop, 1.05);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#FFF7E0', 1.25);
  sun.position.set(42, 68, 36);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 210;
  sun.shadow.camera.left = -80;
  sun.shadow.camera.right = 80;
  sun.shadow.camera.top = 80;
  sun.shadow.camera.bottom = -80;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  // 1. Sky Dome Props (Sun/Moon, Fluffy 3D Clouds, Biome Rainbow Arc)
  const cloudsGroup = buildSkyProps(scene, biome);

  // 2. Meadow Ground, Grand Oval Racetrack, Center Arena & Perimeter Flower Fence
  buildTerrainAndTrack(scene, biome);

  // 3. Interactive Landmarks: Fairytale Castle, Royal Stable Barn, Gazebo, Pond & Splash Brook + Bridge
  buildFairytaleCastle3D(scene, sim.layout.castlePos.x, sim.layout.castlePos.z, biome);
  buildRoyalStableBarn3D(scene, sim.layout.stablePos.x, sim.layout.stablePos.z);
  buildTeaGazebo3D(scene, sim.layout.gazeboPos.x, sim.layout.gazeboPos.z);
  buildPondAndBrook3D(scene, sim.layout.pondPos.x, sim.layout.pondPos.z, sim.layout.pondRadius, sim.layout.brookPoints);

  // 4. Interactive Glowing Pads (Castle Fireworks Pad & Stable Welcome Pad)
  const padRings = buildInteractivePads(scene, sim);

  // 5. Outer Storybook Trees
  for (const t of sim.layout.trees) {
    const tree = createBiomeTree3D(biome, t.variant);
    tree.position.set(t.x, 0, t.z);
    tree.scale.setScalar(t.scale);
    scene.add(tree);
  }

  // 6. Grand Start/Finish Arch & Track Checkpoint Rings
  const checkpointMeshes = buildCheckpointsAndFinishArch(scene, sim, biome);

  // 7. Show-Jumping Arena & Track Hurdles
  const hurdleBeacons = buildHurdles3D(scene, sim.layout.hurdles, biome);

  // 8. 3D Collectibles (Stars, Carrots, Apples, Hearts)
  const collectibleMap = buildCollectibles3D(scene, sim.layout.collectibles);

  // 9. Animated 3D Hopping Bunnies, Baby Foals & Cheering Royal Friends
  const critterMap = buildCritters3D(scene, sim.layout.critters);

  // 10. Hero 3D Horse & Rider Rig
  let horseRig: HorseRig3D = createHorseRig3D(horseStyle, riderStyle, true);
  scene.add(horseRig.root);

  // 11. Floating Gentle Guide Arrow above Horse (points toward next track ring or jump!)
  const guideArrow = createGuideArrow3D();
  scene.add(guideArrow);

  // 12. Rainbow Gallop 3D Trailing Sparkle Spheres + General 3D Particle Pool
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

  // Ambient drifting petals / snow / sparkles
  const ambientCount = 90;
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

  // Smooth third-person spring camera state
  let cameraYaw = sim.heading;
  let wideCamera = false;
  const camPos = new THREE.Vector3(
    sim.x - Math.sin(sim.heading) * 11,
    6.2,
    sim.z - Math.cos(sim.heading) * 11,
  );
  const camLookAt = new THREE.Vector3(sim.x, 2.2, sim.z);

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
    },

    resize(width: number, height: number) {
      const w = Math.max(320, Math.round(width));
      const h = Math.max(220, Math.round(height));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },

    syncAndRender(currentSim: WorldSim3D, dt: number) {
      const t = currentSim.elapsed;

      // Sync hero horse transform & gait animation
      horseRig.root.position.set(currentSim.x, currentSim.y, currentSim.z);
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

      // Gentle drifting clouds
      cloudsGroup.rotation.y = t * 0.012;

      // Pulse interactive landmark pads
      padRings.forEach((ring, i) => {
        const s = 1 + Math.sin(t * 3.5 + i) * 0.06;
        ring.scale.set(s, s, 1);
      });

      // Highlight active next checkpoint ring in Track Race mode (keep Start/Finish Arch clean!)
      const activeCpIdx = currentSim.nextCheckpointIndex % currentSim.layout.checkpoints.length;
      checkpointMeshes.forEach((mesh, idx) => {
        if (!mesh) return;
        const isNext = idx === activeCpIdx && currentSim.mode === 'race';
        mesh.visible = currentSim.mode === 'race' && idx !== 0;
        const matRef = mesh.material as THREE.MeshStandardMaterial;
        if (isNext) {
          const pulse = 1.06 + Math.sin(t * 6) * 0.08;
          mesh.scale.setScalar(pulse);
          matRef.emissiveIntensity = 0.85;
        } else {
          mesh.scale.setScalar(0.86);
          matRef.emissiveIntensity = 0.2;
        }
      });

      // Highlight next hurdle beacon in Jump Show mode
      const targetOrder = currentSim.jumpShowNextOrder % WORLD_3D.jumpShowTarget;
      hurdleBeacons.forEach((entry) => {
        const active = currentSim.mode === 'jumping' && entry.orderIndex === targetOrder;
        entry.beacon.visible = active;
        if (active) {
          entry.beacon.position.y = entry.baseY + Math.sin(t * 5) * 0.45;
          entry.beacon.rotation.y = t * 2.5;
        }
      });

      // Gentle floating Guide Arrow high above rider pointing toward next ring/hurdle
      const target = currentSim.activeGuideTarget;
      if (target) {
        guideArrow.visible = true;
        guideArrow.position.set(currentSim.x, currentSim.y + 4.35 + Math.sin(t * 5) * 0.14, currentSim.z);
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

      // Animate hopping bunnies, trotting baby foals & waving royal villagers
      for (const critter of currentSim.layout.critters) {
        const obj = critterMap.get(critter.id);
        if (!obj) continue;
        const cheerHop = critter.cheerTimer > 0 ? Math.abs(Math.sin(t * 14)) * 1.1 : 0;
        const walkHop =
          critter.kind === 'bunny'
            ? Math.abs(Math.sin(t * 5.2 + critter.phase)) * 0.55
            : critter.kind === 'foal'
              ? Math.abs(Math.sin(t * 6.5 + critter.phase)) * 0.22
              : 0;
        obj.position.set(critter.x, walkHop + cheerHop, critter.z);
        obj.rotation.y = critter.heading;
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

      // Update ambient drifting petals / snow / bubbles around horse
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

      // Smooth spring-damped third-person chase camera!
      const yawDiff = normalizeAngle(currentSim.heading - cameraYaw);
      const followTightness = Math.abs(currentSim.speed) > 1.5 ? 3.2 : 1.2;
      cameraYaw = normalizeAngle(cameraYaw + yawDiff * Math.min(1, dt * followTightness));
      handle.cameraYaw = cameraYaw;

      const dist = (wideCamera ? 15.5 : 10.6) + (currentSim.isBoosted ? 2.2 : 0);
      const height = wideCamera ? 8.6 : 5.4;
      const desiredCamX = currentSim.x - Math.sin(cameraYaw) * dist;
      const desiredCamY = currentSim.y + height;
      const desiredCamZ = currentSim.z - Math.cos(cameraYaw) * dist;

      camPos.x += (desiredCamX - camPos.x) * Math.min(1, dt * 6.5);
      camPos.y += (desiredCamY - camPos.y) * Math.min(1, dt * 5.5);
      camPos.z += (desiredCamZ - camPos.z) * Math.min(1, dt * 6.5);

      const desiredLookX = currentSim.x + Math.sin(currentSim.heading) * 4.2;
      const desiredLookY = currentSim.y + 2.1;
      const desiredLookZ = currentSim.z + Math.cos(currentSim.heading) * 4.2;

      camLookAt.x += (desiredLookX - camLookAt.x) * Math.min(1, dt * 8.5);
      camLookAt.y += (desiredLookY - camLookAt.y) * Math.min(1, dt * 8.5);
      camLookAt.z += (desiredLookZ - camLookAt.z) * Math.min(1, dt * 8.5);

      camera.position.copy(camPos);
      camera.lookAt(camLookAt);

      renderer.render(scene, camera);
    },

    dispose() {
      horseRig.dispose();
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

function buildSkyProps(scene: THREE.Scene, biome: BiomeDefinition): THREE.Group {
  const clouds = new THREE.Group();
  scene.add(clouds);

  // Smiling glowing sun / moon orb
  const sunOrb = new THREE.Mesh(
    new THREE.SphereGeometry(9, 16, 14),
    new THREE.MeshBasicMaterial({
      color: biome.id === 'snow' ? PALETTE.pearl : PALETTE.butterYellow,
    }),
  );
  sunOrb.position.set(70, 72, -105);
  scene.add(sunOrb);

  // Giant pastel Rainbow Arc over Rainbow Garden (and soft faint rainbow in Meadow!)
  if (biome.id === 'rainbow' || biome.id === 'meadow') {
    const opacity = biome.id === 'rainbow' ? 0.58 : 0.24;
    RAINBOW_RIBBON_COLORS.forEach((col, i) => {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(92 - i * 2.8, 1.35, 8, 48, Math.PI),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity }),
      );
      arc.position.set(0, 2, -62);
      scene.add(arc);
    });
  }

  // Soft drifting 3D cloud clusters around the horizon
  const cloudMat = new THREE.MeshBasicMaterial({
    color: '#FFFDFD',
    transparent: true,
    opacity: 0.85,
  });
  for (let i = 0; i < 14; i++) {
    const cg = new THREE.Group();
    const angle = (i / 14) * Math.PI * 2;
    const radius = 105 + (i % 3) * 18;
    cg.position.set(Math.cos(angle) * radius, 34 + (i % 4) * 7, Math.sin(angle) * radius);
    const puffs = [
      [0, 0, 0, 5.5],
      [4.5, -0.6, 0.5, 4.4],
      [-4.6, -0.8, -0.4, 4.2],
      [1.2, 2.2, 0.2, 4.0],
    ];
    for (const [px, py, pz, r] of puffs) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), cloudMat);
      m.position.set(px, py, pz);
      cg.add(m);
    }
    clouds.add(cg);
  }

  // Soft distant pastel mountain hills encircling the valley beyond the fence!
  const hillMat = stdMat(biome.hillFar, { roughness: 0.92 });
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const hill = new THREE.Mesh(new THREE.SphereGeometry(28 + (i % 3) * 9, 14, 10), hillMat);
    hill.scale.set(1.4, 0.65, 1.1);
    hill.position.set(Math.cos(angle) * 124, -4, Math.sin(angle) * 124);
    scene.add(hill);
  }

  return clouds;
}

function buildTerrainAndTrack(scene: THREE.Scene, biome: BiomeDefinition) {
  // 1. Lush circular valley meadow floor
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(155, 64),
    stdMat(biome.groundTop, { roughness: 0.9 }),
  );
  ground.rotation.x = -Math.PI * 0.5;
  ground.receiveShadow = true;
  scene.add(ground);

  // 2. Unmistakable Grand Oval Riding Track Ribbon (with soft border edge!)
  const buildOvalRibbon = (innerOffset: number, outerOffset: number, y: number, color: string) => {
    const segs = 96;
    const positions: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = (i / segs) * Math.PI * 2;
      const cos = Math.cos(t);
      const sin = Math.sin(t);
      const rxIn = WORLD_3D.trackRx + innerOffset;
      const rzIn = WORLD_3D.trackRz + innerOffset;
      const rxOut = WORLD_3D.trackRx + outerOffset;
      const rzOut = WORLD_3D.trackRz + outerOffset;
      positions.push(cos * rxIn, y, sin * rzIn);
      positions.push(cos * rxOut, y, sin * rzOut);
      if (i < segs) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, stdMat(color, { roughness: 0.88, side: THREE.DoubleSide }));
    mesh.receiveShadow = true;
    scene.add(mesh);
  };

  buildOvalRibbon(-WORLD_3D.trackHalfWidth - 0.9, WORLD_3D.trackHalfWidth + 0.9, 0.03, biome.pathEdge);
  buildOvalRibbon(-WORLD_3D.trackHalfWidth, WORLD_3D.trackHalfWidth, 0.06, biome.pathColor);

  // Cute white-and-lavender track rail posts around outer & inner rim (leaving 4 wide open entry gates!)
  const postMat = stdMat(PALETTE.pearl, { roughness: 0.55 });
  const railMat = stdMat(PALETTE.lavenderSoft, { roughness: 0.6 });
  const railCount = 48;

  for (const offset of [WORLD_3D.trackHalfWidth + 1.3, -(WORLD_3D.trackHalfWidth + 1.3)]) {
    for (let i = 0; i < railCount; i++) {
      const t = (i / railCount) * Math.PI * 2;
      const pt = trackPointAt(t);
      // Leave generous open gates at North, South, East, West so horse rides seamlessly on & off track!
      const nearNorthSouth = Math.abs(pt.x) < 10;
      const nearEastWest = Math.abs(pt.z) < 9;
      if (nearNorthSouth || nearEastWest) continue;

      const nx = pt.x / WORLD_3D.trackRx;
      const nz = pt.z / WORLD_3D.trackRz;
      const normLen = Math.hypot(nx, nz) || 1;
      const px = pt.x + (nx / normLen) * offset;
      const pz = pt.z + (nz / normLen) * offset;

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.5, 8), postMat);
      post.position.set(px, 0.75, pz);
      post.castShadow = true;
      scene.add(post);

      // Cute lavender flower finial cap on every other post
      if (i % 2 === 0) {
        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 8, 8),
          stdMat(i % 4 === 0 ? PALETTE.rosePink : biome.accentColor),
        );
        cap.position.set(px, 1.58, pz);
        scene.add(cap);
      }

      // Connect rail bar to next post unless next is a gate
      const nt = ((i + 1) / railCount) * Math.PI * 2;
      const npt = trackPointAt(nt);
      if (Math.abs(npt.x) < 10 || Math.abs(npt.z) < 9) continue;
      const nnx = npt.x / WORLD_3D.trackRx;
      const nnz = npt.z / WORLD_3D.trackRz;
      const nLen = Math.hypot(nnx, nnz) || 1;
      const npx = npt.x + (nnx / nLen) * offset;
      const npz = npt.z + (nnz / nLen) * offset;

      const segLen = Math.hypot(npx - px, npz - pz);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, segLen), railMat);
      rail.position.set((px + npx) * 0.5, 1.15, (pz + npz) * 0.5);
      rail.rotation.y = Math.atan2(npx - px, npz - pz);
      scene.add(rail);
    }
  }

  // Center Show-Jumping Arena subtle sunlit grass pad
  const arenaPad = new THREE.Mesh(
    new THREE.CircleGeometry(26, 40),
    stdMat(biome.hillNear, { roughness: 0.92 }),
  );
  arenaPad.rotation.x = -Math.PI * 0.5;
  arenaPad.position.set(0, 0.04, 0);
  arenaPad.receiveShadow = true;
  scene.add(arenaPad);

  // Outer Valley Blossom Perimeter Fence at r = 97
  const perimCount = 64;
  for (let i = 0; i < perimCount; i++) {
    const a = (i / perimCount) * Math.PI * 2;
    const r = WORLD_3D.valleyRadius + 3;
    const px = Math.cos(a) * r;
    const pz = Math.sin(a) * r;
    const bush = new THREE.Mesh(
      new THREE.SphereGeometry(2.6 + (i % 2) * 0.5, 8, 8),
      stdMat(i % 3 === 0 ? PALETTE.lavender : biome.hillMid),
    );
    bush.scale.set(1.2, 0.8, 1.2);
    bush.position.set(px, 1.3, pz);
    scene.add(bush);
  }
}

function buildFairytaleCastle3D(
  scene: THREE.Scene,
  x: number,
  z: number,
  biome: BiomeDefinition,
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const wallMat = stdMat(biome.castleColor, { roughness: 0.62 });
  const roofMat = stdMat(biome.castleRoof, { roughness: 0.48 });
  const goldMat = stdMat(PALETTE.goldBright, { roughness: 0.3, metalness: 0.3, emissive: PALETTE.gold, emissiveIntensity: 0.2 });

  // Main Keep
  const keep = new THREE.Mesh(new THREE.BoxGeometry(18, 13, 14), wallMat);
  keep.position.set(0, 6.5, 0);
  keep.castShadow = true;
  keep.receiveShadow = true;
  g.add(keep);

  // Glowing Royal Arched Castle Gate
  const gate = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 1, 14), goldMat);
  gate.rotation.x = Math.PI * 0.5;
  gate.position.set(0, 3.4, 6.8);
  g.add(gate);

  // 4 Corner Spires + 1 Tall Central Fairy Spire
  const spires: [number, number, number, number][] = [
    [-9.5, -7, 2.7, 17],
    [9.5, -7, 2.7, 17],
    [-9.5, 7, 2.7, 16],
    [9.5, 7, 2.7, 16],
    [0, -1, 3.6, 23],
  ];
  for (const [sx, sz, rad, h] of spires) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.92, rad, h, 14), wallMat);
    tower.position.set(sx, h * 0.5, sz);
    tower.castShadow = true;
    g.add(tower);

    const roof =
      biome.id === 'sunset'
        ? new THREE.Mesh(new THREE.SphereGeometry(rad * 1.15, 14, 12), roofMat)
        : new THREE.Mesh(new THREE.ConeGeometry(rad * 1.25, 6.8, 14), roofMat);
    roof.position.set(sx, h + (biome.id === 'sunset' ? 1.5 : 3.2), sz);
    roof.castShadow = true;
    g.add(roof);

    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), goldMat);
    finial.position.set(sx, h + (biome.id === 'sunset' ? 5.6 : 7.0), sz);
    g.add(finial);
  }

  scene.add(g);
}

function buildRoyalStableBarn3D(scene: THREE.Scene, x: number, z: number) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = Math.PI * 0.5; // Facing East toward the track!

  const wallMat = stdMat(PALETTE.woodBlossom, { roughness: 0.72 });
  const trimMat = stdMat(PALETTE.pearl, { roughness: 0.55 });
  const roofMat = stdMat(PALETTE.purpleRoyal, { roughness: 0.58 });
  const stripeMat = stdMat(PALETTE.rosePink, { roughness: 0.58 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(14, 7.5, 11), wallMat);
  body.position.set(0, 3.75, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Pitched striped storybook barn roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(10.8, 6.2, 4), roofMat);
  roof.rotation.y = Math.PI * 0.25;
  roof.scale.set(1.25, 1, 1.0);
  roof.position.set(0, 10.4, 0);
  roof.castShadow = true;
  g.add(roof);

  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.7, 1.2), stripeMat);
  roofCap.position.set(0, 7.7, 5.4);
  g.add(roofCap);

  // Welcoming open barn archway + warm glowing lantern!
  const doorArch = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 5.2, 0.6),
    stdMat(PALETTE.purpleDeep, { emissive: PALETTE.goldBright, emissiveIntensity: 0.18 }),
  );
  doorArch.position.set(0, 2.6, 5.4);
  g.add(doorArch);

  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.6, 0.9), trimMat);
  doorFrame.position.set(0, 5.3, 5.4);
  g.add(doorFrame);

  // Golden hay bales beside barn entrance
  const hayMat = stdMat('#F7DA8C', { roughness: 0.85 });
  for (const hx of [-4.6, 4.6]) {
    const hay = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.4, 1.5), hayMat);
    hay.position.set(hx, 0.7, 6.4);
    hay.castShadow = true;
    g.add(hay);
  }

  scene.add(g);
}

function buildTeaGazebo3D(scene: THREE.Scene, x: number, z: number) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const floor = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.8, 0.6, 12), stdMat(PALETTE.pearl));
  floor.position.set(0, 0.3, 0);
  g.add(floor);

  const pillarMat = stdMat(PALETTE.lavenderSoft);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 5.2, 8), pillarMat);
    p.position.set(Math.cos(a) * 4.5, 2.9, Math.sin(a) * 4.5);
    g.add(p);
  }

  const dome = new THREE.Mesh(new THREE.ConeGeometry(6.2, 3.6, 12), stdMat(PALETTE.rosePink));
  dome.position.set(0, 7.2, 0);
  dome.castShadow = true;
  g.add(dome);

  // Frosted pastel birthday cake in center of Tea Gazebo!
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
) {
  const waterMat = stdMat(PALETTE.aquaPastel, {
    roughness: 0.15,
    metalness: 0.1,
    emissive: PALETTE.skyPastel,
    emissiveIntensity: 0.2,
    transparent: true,
    opacity: 0.84,
  });

  // Center Arena Fountain Pond
  const pond = new THREE.Mesh(new THREE.CircleGeometry(pondRadius, 28), waterMat);
  pond.rotation.x = -Math.PI * 0.5;
  pond.position.set(pondX, 0.08, pondZ);
  scene.add(pond);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(pondRadius, 0.38, 8, 28),
    stdMat(PALETTE.pearl),
  );
  rim.rotation.x = Math.PI * 0.5;
  rim.position.set(pondX, 0.18, pondZ);
  scene.add(rim);

  // Cute center crystal fountain spire
  const spire = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 3.2, 10),
    stdMat(PALETTE.lavenderSoft, { emissive: PALETTE.aquaPastel, emissiveIntensity: 0.22 }),
  );
  spire.position.set(pondX, 1.6, pondZ);
  scene.add(spire);

  // Southern Sparkling Splash Brook
  for (let i = 0; i < brookPoints.length - 1; i++) {
    const a = brookPoints[i];
    const b = brookPoints[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z) + 2.2;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 6.2), waterMat);
    seg.position.set((a.x + b.x) * 0.5, 0.05, (a.z + b.z) * 0.5);
    seg.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    scene.add(seg);
  }

  // Arched Pastel Wooden Bridge spanning the brook at (0, 61)
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(0, 0, 61);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.45, 9.6), stdMat(PALETTE.woodCream));
  deck.position.set(0, 0.32, 0);
  deck.receiveShadow = true;
  bridgeGroup.add(deck);

  for (const side of [-3.3, 3.3]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.2, 9.6), stdMat(PALETTE.woodBlossom));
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

function buildCheckpointsAndFinishArch(
  scene: THREE.Scene,
  sim: WorldSim3D,
  biome: BiomeDefinition,
): THREE.Mesh[] {
  const rings: THREE.Mesh[] = [];

  for (const cp of sim.layout.checkpoints) {
    if (cp.index === 0) {
      // Grand Royal Start/Finish Arch at South straightaway!
      const arch = new THREE.Group();
      arch.position.set(cp.x, 0, cp.z);
      arch.rotation.y = cp.heading;

      const pillarMat = stdMat(PALETTE.pearl);
      const bannerMat = stdMat(biome.accentColor, { emissive: PALETTE.rosePink, emissiveIntensity: 0.22 });
      const goldMat = stdMat(PALETTE.goldBright, { emissive: PALETTE.gold, emissiveIntensity: 0.35 });

      for (const side of [-WORLD_3D.trackHalfWidth - 0.6, WORLD_3D.trackHalfWidth + 0.6]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.75, 9.5, 12), pillarMat);
        col.position.set(side, 4.75, 0);
        col.castShadow = true;
        arch.add(col);

        const cap = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.2, 10), bannerMat);
        cap.position.set(side, 10.6, 0);
        arch.add(cap);
      }

      const topArch = new THREE.Mesh(
        new THREE.TorusGeometry(WORLD_3D.trackHalfWidth + 0.6, 0.52, 10, 28, Math.PI),
        bannerMat,
      );
      topArch.position.set(0, 8.8, 0);
      arch.add(topArch);

      const crownStar = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), goldMat);
      crownStar.position.set(0, 16.4, 0);
      arch.add(crownStar);

      scene.add(arch);
    }

    // Floating Checkpoint Ribbon Ring (pulses golden-pink when active next target in Track Race!)
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.6, 0.26, 10, 28),
      stdMat(PALETTE.goldBright, {
        emissive: PALETTE.rosePink,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.88,
      }),
    );
    ring.position.set(cp.x, 3.8, cp.z);
    ring.rotation.y = cp.heading;
    scene.add(ring);
    rings.push(ring);
  }

  // Painted sunlit directional chevron markers gently spaced on the oval track
  const chevMat = stdMat(PALETTE.goldBright, { emissive: PALETTE.gold, emissiveIntensity: 0.3 });
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const pt = trackPointAt(a);
    const heading = trackHeadingAt(a);
    const chev = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.8, 3), chevMat);
    chev.rotation.x = Math.PI * 0.5;
    chev.rotation.z = -heading;
    chev.scale.set(1.1, 1, 0.15);
    chev.position.set(pt.x, 0.14, pt.z);
    scene.add(chev);
  }

  return rings;
}

function buildHurdles3D(
  scene: THREE.Scene,
  hurdles: readonly ArenaHurdle[],
  biome: BiomeDefinition,
): { beacon: THREE.Mesh; baseY: number; orderIndex: number }[] {
  const beacons: { beacon: THREE.Mesh; baseY: number; orderIndex: number }[] = [];
  const postMat = stdMat(PALETTE.pearl);
  const stripeMat = stdMat(PALETTE.rosePink);
  const purpleMat = stdMat(PALETTE.purpleBright);
  const woodMat = stdMat(PALETTE.woodWarm);
  const greenMat = stdMat(PALETTE.meadowGreen);

  for (const h of hurdles) {
    const g = new THREE.Group();
    g.position.set(h.x, 0, h.z);
    g.rotation.y = h.rotationY;

    if (h.kind === 'rainbowHoop') {
      // Wide pastel Rainbow Jump Arch + low striped bar!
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
      // Little pink toadstools on top!
      for (const mx of [-1.4, 1.4]) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), stripeMat);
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
      // Classic Candy-Striped Show-Jumping Hurdle with flower box!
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

    // Floating Golden Beacon Star for Show-Jumping Ring order
    if (h.orderIndex !== undefined) {
      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.75, 0),
        stdMat(PALETTE.goldBright, { emissive: PALETTE.gold, emissiveIntensity: 0.75 }),
      );
      const baseY = h.height + 3.2;
      beacon.position.set(h.x, baseY, h.z);
      beacon.visible = false;
      scene.add(beacon);
      beacons.push({ beacon, baseY, orderIndex: h.orderIndex });
    }
  }

  return beacons;
}

function buildCollectibles3D(
  scene: THREE.Scene,
  collectibles: readonly WorldCollectible3D[],
): Map<number, THREE.Object3D> {
  const map = new Map<number, THREE.Object3D>();
  const starMat = stdMat(PALETTE.goldBright, { emissive: PALETTE.gold, emissiveIntensity: 0.55 });
  const carrotMat = stdMat('#FF9E64', { emissive: '#FF9E64', emissiveIntensity: 0.22 });
  const leafMat = stdMat(PALETTE.mintGrass);
  const appleMat = stdMat('#F56E92', { emissive: '#F279B8', emissiveIntensity: 0.22 });
  const heartMat = stdMat(PALETTE.rosePink, { emissive: PALETTE.rosePink, emissiveIntensity: 0.45 });

  for (const c of collectibles) {
    let obj: THREE.Object3D;
    if (c.kind === 'carrot') {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.95, 8), carrotMat);
      body.rotation.x = Math.PI;
      body.rotation.z = 0.35;
      g.add(body);
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 7), leafMat);
      tuft.position.set(0.18, 0.48, 0);
      g.add(tuft);
      obj = g;
    } else if (c.kind === 'apple') {
      const g = new THREE.Group();
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), appleMat);
      g.add(fruit);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), leafMat);
      leaf.scale.set(1.5, 0.5, 0.8);
      leaf.position.set(0.18, 0.44, 0);
      g.add(leaf);
      obj = g;
    } else if (c.kind === 'heart') {
      obj = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 1), heartMat);
      obj.scale.set(1.1, 1.0, 0.55);
    } else {
      obj = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), starMat);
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
): Map<number, THREE.Object3D> {
  const map = new Map<number, THREE.Object3D>();
  const eyeMat = stdMat(PALETTE.eyeDark);
  const goldMat = stdMat(PALETTE.goldBright, { emissive: PALETTE.gold, emissiveIntensity: 0.3 });

  for (const c of critters) {
    const g = new THREE.Group();
    if (c.kind === 'bunny') {
      const coat = [PALETTE.pearl, PALETTE.blushPink, PALETTE.lavenderSoft, PALETTE.peachCream][c.tint % 4];
      const m = stdMat(coat);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 10), m);
      body.position.set(0, 0.55, 0);
      body.castShadow = true;
      g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), m);
      head.position.set(0, 1.05, 0.34);
      g.add(head);
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.45, 5, 8), m);
        ear.position.set(side * 0.18, 1.55, 0.25);
        g.add(ear);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), eyeMat);
        eye.position.set(side * 0.16, 1.12, 0.72);
        g.add(eye);
      }
    } else if (c.kind === 'foal') {
      // Adorable Baby Unicorn Foal!
      const coat = [PALETTE.lavender, PALETTE.cottonPink][c.tint % 2];
      const m = stdMat(coat);
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.65, 8, 10), m);
      body.rotation.x = Math.PI * 0.5;
      body.position.set(0, 0.92, 0);
      body.castShadow = true;
      g.add(body);
      for (const [lx, lz] of [[0.2, 0.35], [-0.2, 0.35], [0.2, -0.35], [-0.2, -0.35]]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.55, 5, 8), m);
        leg.position.set(lx, 0.42, lz);
        g.add(leg);
      }
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), m);
      head.position.set(0, 1.48, 0.52);
      g.add(head);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 8), goldMat);
      horn.position.set(0, 1.82, 0.66);
      horn.rotation.x = 0.45;
      g.add(horn);
    } else {
      // Friendly Waving Princess or Prince Villager!
      const isPrincess = c.kind === 'princess';
      const robe = new THREE.Mesh(
        new THREE.ConeGeometry(0.55, 1.5, 10),
        stdMat(isPrincess ? PALETTE.rosePink : PALETTE.purpleRoyal),
      );
      robe.position.set(0, 0.75, 0);
      robe.castShadow = true;
      g.add(robe);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 10), stdMat(PALETTE.skinLight));
      head.position.set(0, 1.75, 0);
      g.add(head);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.18, 8), goldMat);
      crown.position.set(0, 2.12, 0);
      g.add(crown);
    }

    g.position.set(c.x, 0, c.z);
    scene.add(g);
    map.set(c.id, g);
  }

  return map;
}

function createBiomeTree3D(biome: BiomeDefinition, variant: number): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.55, 3.8, 8),
    stdMat(biome.id === 'snow' ? PALETTE.stoneDark : PALETTE.woodBark),
  );
  trunk.position.set(0, 1.9, 0);
  trunk.castShadow = true;
  g.add(trunk);

  if (biome.id === 'snow') {
    const tiers: [number, number, number, string][] = [
      [3.4, 2.5, 2.8, '#C6E7FF'],
      [5.2, 2.0, 2.6, '#E2F3FF'],
      [6.8, 1.4, 2.3, '#FFFFFF'],
    ];
    for (const [y, r, h, c] of tiers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), stdMat(c));
      cone.position.set(0, y, 0);
      cone.castShadow = true;
      g.add(cone);
    }
  } else if (biome.id === 'sunset') {
    const leafMat = stdMat(variant % 2 === 0 ? PALETTE.leafMint : PALETTE.goldBright);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.SphereGeometry(1.4, 8, 6), leafMat);
      frond.scale.set(1.5, 0.35, 0.65);
      frond.position.set(Math.cos(a) * 1.4, 4.1, Math.sin(a) * 1.4);
      frond.rotation.y = -a;
      g.add(frond);
    }
  } else {
    const canopyCol =
      biome.id === 'sakura'
        ? variant % 2 === 0
          ? PALETTE.cottonPink
          : PALETTE.blushPink
        : biome.id === 'rainbow'
          ? RAINBOW_RIBBON_COLORS[variant % RAINBOW_RIBBON_COLORS.length]
          : variant % 3 === 0
            ? PALETTE.lavender
            : PALETTE.leafMint;
    const matCanopy = stdMat(canopyCol, { roughness: 0.72 });
    for (const [cx, cy, cz, r] of [
      [0, 5.2, 0, 2.3],
      [-1.3, 4.2, 0.8, 1.6],
      [1.3, 4.3, -0.7, 1.7],
    ]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), matCanopy);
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
    emissiveIntensity: 0.75,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.05, 8), arrowMat);
  cone.rotation.x = Math.PI * 0.5;
  cone.position.set(0, 0, 0.45);
  g.add(cone);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.75, 8), arrowMat);
  shaft.rotation.x = Math.PI * 0.5;
  shaft.position.set(0, 0, -0.3);
  g.add(shaft);
  return g;
}

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}
