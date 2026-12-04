import * as THREE from 'three';
import { getBiomeById, type BiomeDefinition, type BiomeId } from '../game/catalog';
import { PALETTE, RAINBOW_RIBBON_COLORS } from '../game/palette';
import { createRng } from '../game/prng';
import type { HorseStyleConfig, RiderStyleConfig } from '../state/saveStore';
import {
  animateHorseRig3D,
  createBabyFoalRig3D,
  createHorseRig3D,
  type HorseRig3D,
} from './horseMesh';
import {
  getBoutiqueWallpaperTexture,
  getCastleStoneTexture,
  getGroundTexture,
  getMarbleParquetTexture,
  getRoofShingleTexture,
  getSkyDomeTexture,
  getStainedGlassTexture,
  getStrawHayTexture,
  getTapestryRugTexture,
  getTrackTexture,
  getWoodPlankTexture,
} from './textures';

export type ShowcaseKind = 'home' | 'boutique' | 'stable';

export interface ShowcaseParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export interface Showcase3DHandle {
  updateStyle: (horseStyle: HorseStyleConfig, riderStyle: RiderStyleConfig, biomeId?: BiomeId) => void;
  spinBy: (deltaYaw: number) => void;
  triggerSparkleBurst: (worldPos?: THREE.Vector3, colors?: readonly string[]) => void;
  triggerMunch: (treatColor: string) => void;
  setBliss: (durationMs: number) => void;
  interactStableAt: (
    ndcX: number,
    ndcY: number,
    mode: 'brush' | 'wash' | 'pet',
  ) => { hit: boolean; cleanedDust: boolean };
  resetDust: () => void;
  resize: (width: number, height: number) => void;
  renderFrame: (dt: number) => void;
  dispose: () => void;
}

function mat(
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
    roughness: opts.roughness ?? 0.58,
    metalness: opts.metalness ?? 0.05,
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

/**
 * Richly crafted 3D Showcase Stages for:
 * - Home Storybook Valley Vista
 * - 360° Royal Dressing Salon Boutique (with vanity mirror, velvet curtains & marble floor)
 * - Cozy Sunlit Royal Stable Barn (with arched stained glass, hanging lanterns, straw bales, treat bucket & peeking sculpted Baby Foal!)
 */
export function createShowcase3D(
  canvas: HTMLCanvasElement,
  kind: ShowcaseKind,
  initialHorse: HorseStyleConfig,
  initialRider: RiderStyleConfig,
  initialBiome: BiomeId = 'meadow',
): Showcase3DHandle {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.2, 180);

  // Warm storybook 3-point lighting
  const hemi = new THREE.HemisphereLight('#FFF5FF', '#B7E5C8', 1.15);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#FFF5DC', 1.32);
  keyLight.position.set(7, 13, 10);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.bias = -0.0004;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#FFD6EC', 0.55);
  rimLight.position.set(-7, 6, -6);
  scene.add(rimLight);

  if (kind === 'stable' || kind === 'boutique') {
    const warmLamp = new THREE.PointLight('#FFE7A8', 1.2, 18);
    warmLamp.position.set(0, 4.4, 1.5);
    scene.add(warmLamp);
  }

  let currentBiome = initialBiome;
  let envGroup = new THREE.Group();
  scene.add(envGroup);

  // Animated barn peeking baby foal & floating ambient stars
  let barnFoalRig: HorseRig3D | null = null;
  let animatedMotifs: THREE.Object3D[] = [];

  const rebuildEnvironment = (biomeId: BiomeId) => {
    if (barnFoalRig) {
      envGroup.remove(barnFoalRig.root);
      barnFoalRig.dispose();
      barnFoalRig = null;
    }
    scene.remove(envGroup);
    envGroup.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
    envGroup = new THREE.Group();
    animatedMotifs = [];
    scene.add(envGroup);

    const biome = getBiomeById(biomeId);
    if (kind === 'home') {
      scene.background = new THREE.Color(biome.skyMid);
      scene.fog = new THREE.FogExp2(new THREE.Color(biome.skyBottom).getHex(), 0.012);
      animatedMotifs = buildHomeEnvironment(envGroup, biome);
    } else if (kind === 'boutique') {
      scene.background = new THREE.Color('#F3E8FF');
      scene.fog = null;
      animatedMotifs = buildBoutiqueSalon(envGroup);
    } else {
      scene.background = new THREE.Color('#F7E8F9');
      scene.fog = null;
      const built = buildStableBarnStage(envGroup, initialHorse, initialRider);
      barnFoalRig = built.foalRig;
      animatedMotifs = built.lanterns;
    }
  };

  rebuildEnvironment(currentBiome);

  // Hero 3D Horse Rig
  let horseRig: HorseRig3D = createHorseRig3D(initialHorse, initialRider, kind !== 'stable');
  scene.add(horseRig.root);

  // Cozy brushable petal/hay flecks on horse in Stable grooming mode
  const dustMeshes: THREE.Mesh[] = [];
  const createDustMeshes = () => {
    for (const m of dustMeshes) {
      horseRig.bodyPivot.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    dustMeshes.length = 0;
    if (kind !== 'stable') return;

    const spots: [number, number, number][] = [
      [0.48, 0.14, 0.25],
      [0.5, 0.02, -0.18],
      [0.46, 0.22, -0.42],
      [0.44, -0.08, 0.42],
      [0.36, 0.34, 0.05],
    ];
    for (const [dx, dy, dz] of spots) {
      const puff = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.095, 0),
        mat(PALETTE.woodWarm, { roughness: 0.9 }),
      );
      puff.position.set(dx, dy, dz);
      horseRig.bodyPivot.add(puff);
      dustMeshes.push(puff);
    }
  };
  createDustMeshes();

  let flyingTreat: { mesh: THREE.Mesh; progress: number } | null = null;
  const particles: ShowcaseParticle[] = [];

  const spawnParticles = (origin: THREE.Vector3, count: number, colors: readonly string[]) => {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 0),
        mat(colors[i % colors.length], {
          emissive: colors[i % colors.length],
          emissiveIntensity: 0.55,
        }),
      );
      m.position.copy(origin);
      scene.add(m);
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 1.6 + Math.random() * 2.2;
      particles.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 1.4 + Math.random() * 2.2,
        vz: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.35,
      });
    }
  };

  let turntableYaw =
    kind === 'home' ? Math.PI * 0.35 : kind === 'stable' ? Math.PI * 0.44 : -0.45;
  let elapsed = 0;
  let blissUntil = 0;
  let munchUntil = 0;
  let currentAspect = 16 / 9;
  const raycaster = new THREE.Raycaster();

  const applyCameraFraming = (aspect: number) => {
    currentAspect = aspect;
    // Automatically step camera back cleanly on square/portrait iPads & iPhones so NOTHING gets cropped!
    const narrowBoost = Math.max(0, 1.38 - aspect);
    if (kind === 'home') {
      camera.position.set(0.3, 2.45 + narrowBoost * 0.3, 8.2 + narrowBoost * 2.6);
      camera.lookAt(0, 1.35, 0);
    } else if (kind === 'boutique') {
      camera.position.set(0, 2.35 + narrowBoost * 0.2, 5.7 + narrowBoost * 1.9);
      camera.lookAt(0, 1.5, 0);
    } else {
      camera.position.set(0.15, 2.25 + narrowBoost * 0.18, 6.15 + narrowBoost * 2.1);
      camera.lookAt(0.2, 1.24, -0.3);
    }
  };
  applyCameraFraming(16 / 9);

  return {
    updateStyle(horseStyle, riderStyle, biomeId) {
      scene.remove(horseRig.root);
      horseRig.dispose();
      horseRig = createHorseRig3D(horseStyle, riderStyle, kind !== 'stable');
      scene.add(horseRig.root);
      createDustMeshes();
      if (biomeId && biomeId !== currentBiome) {
        currentBiome = biomeId;
        rebuildEnvironment(biomeId);
      }
    },

    spinBy(deltaYaw: number) {
      turntableYaw += deltaYaw;
    },

    triggerSparkleBurst(worldPos, colors = RAINBOW_RIBBON_COLORS) {
      spawnParticles(worldPos ?? new THREE.Vector3(0, 1.8, 0), 14, colors);
    },

    triggerMunch(treatColor: string) {
      if (flyingTreat) {
        scene.remove(flyingTreat.mesh);
        flyingTreat.mesh.geometry.dispose();
        (flyingTreat.mesh.material as THREE.Material).dispose();
      }
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 12, 10),
        mat(treatColor, { emissive: PALETTE.goldBright, emissiveIntensity: 0.28 }),
      );
      scene.add(mesh);
      flyingTreat = { mesh, progress: 0 };
    },

    setBliss(durationMs: number) {
      blissUntil = Math.max(blissUntil, performance.now() + durationMs);
    },

    interactStableAt(ndcX: number, ndcY: number, mode: 'brush' | 'wash' | 'pet') {
      raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
      const hits = raycaster.intersectObject(horseRig.root, true);
      if (hits.length === 0) return { hit: false, cleanedDust: false };

      const pt = hits[0].point;
      blissUntil = performance.now() + 900;
      let cleanedDust = false;

      if (mode === 'brush' || mode === 'wash') {
        const bubbleCols =
          mode === 'wash'
            ? [PALETTE.aquaPastel, PALETTE.sparkleWhite, PALETTE.blushPink, PALETTE.skyPastel]
            : [PALETTE.aquaPastel, PALETTE.lavender, PALETTE.sparkleWhite];
        spawnParticles(pt, mode === 'wash' ? 5 : 3, bubbleCols);
        for (const dust of dustMeshes) {
          if (!dust.visible) continue;
          const worldDust = new THREE.Vector3();
          dust.getWorldPosition(worldDust);
          if (worldDust.distanceTo(pt) < (mode === 'wash' ? 0.92 : 0.72)) {
            dust.visible = false;
            cleanedDust = true;
            spawnParticles(worldDust, 8, [PALETTE.goldBright, PALETTE.cottonPink, PALETTE.sparkleWhite]);
          }
        }
      } else {
        spawnParticles(pt, 4, [PALETTE.rosePink, PALETTE.blushPink, PALETTE.goldBright]);
      }

      return { hit: true, cleanedDust };
    },

    resetDust() {
      for (const dust of dustMeshes) dust.visible = true;
    },

    resize(width: number, height: number) {
      const w = Math.max(240, Math.round(width));
      const h = Math.max(200, Math.round(height));
      renderer.setSize(w, h, false);
      const aspect = w / h;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      applyCameraFraming(aspect);
    },

    renderFrame(rawDt: number) {
      const dt = Math.min(0.05, Math.max(0, rawDt));
      elapsed += dt;
      const now = performance.now();

      if (kind === 'home') {
        horseRig.root.rotation.y = Math.PI * 0.36;
        horseRig.root.position.set(0, 0, 0.35);
        animateHorseRig3D(horseRig, {
          gaitPhase: elapsed * 5.2,
          speed: 8.5,
          airborne: false,
          vy: 0,
          time: elapsed,
          rainbowBoost: false,
        });
        const narrowBoost = Math.max(0, 1.38 - currentAspect);
        camera.position.x = Math.sin(elapsed * 0.35) * 0.85;
        camera.position.y = 2.45 + narrowBoost * 0.3 + Math.sin(elapsed * 0.5) * 0.1;
        camera.lookAt(0, 1.3, 0);

        // Gently flutter background butterflies!
        animatedMotifs.forEach((b, i) => {
          b.position.y += Math.sin(elapsed * 3.5 + i) * 0.008;
          b.rotation.y = elapsed * 0.8 + i;
        });
      } else if (kind === 'boutique') {
        turntableYaw += dt * 0.16;
        horseRig.root.rotation.y = turntableYaw;
        horseRig.root.position.set(0, 0.24, 0);
        animateHorseRig3D(horseRig, {
          gaitPhase: elapsed * 2.4,
          speed: 0,
          airborne: false,
          vy: 0,
          time: elapsed,
          rainbowBoost: false,
        });
        animatedMotifs.forEach((star, i) => {
          star.rotation.y = elapsed * 1.4 + i;
          star.position.y += Math.sin(elapsed * 2.4 + i) * 0.003;
        });
      } else {
        horseRig.root.rotation.y = turntableYaw;
        horseRig.root.position.set(-0.15, 0, 0.15);
        animateHorseRig3D(horseRig, {
          gaitPhase: 0,
          speed: 0,
          airborne: false,
          vy: 0,
          time: elapsed,
          rainbowBoost: false,
          bliss: now < blissUntil,
          munching: now < munchUntil,
        });
        // Gently animate our sculpted peeking Baby Foal & swaying barn lanterns!
        if (barnFoalRig) {
          animateHorseRig3D(barnFoalRig, {
            gaitPhase: 0,
            speed: 0,
            airborne: false,
            vy: 0,
            time: elapsed + 1.2,
            rainbowBoost: false,
            bliss: now < blissUntil,
          });
        }
        animatedMotifs.forEach((lantern, i) => {
          lantern.rotation.z = Math.sin(elapsed * 1.5 + i * 2) * 0.05;
        });
      }

      if (flyingTreat) {
        flyingTreat.progress += dt * 2.2;
        const k = Math.min(1, flyingTreat.progress);
        const noseWorld = new THREE.Vector3(0, 0, 0.5);
        horseRig.headGroup.localToWorld(noseWorld);
        const startPos = new THREE.Vector3(2.0, 0.5, 2.8);
        flyingTreat.mesh.position.lerpVectors(startPos, noseWorld, k);
        flyingTreat.mesh.position.y += Math.sin(k * Math.PI) * 1.0;
        flyingTreat.mesh.rotation.y += dt * 6;
        if (k >= 1) {
          munchUntil = now + 1500;
          spawnParticles(noseWorld, 12, [PALETTE.rosePink, PALETTE.goldBright, PALETTE.cottonPink]);
          scene.remove(flyingTreat.mesh);
          flyingTreat.mesh.geometry.dispose();
          (flyingTreat.mesh.material as THREE.Material).dispose();
          flyingTreat = null;
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.vy -= 3.2 * dt;
        p.mesh.rotation.y += dt * 5;
        const s = Math.max(0.01, 1 - p.life / p.maxLife);
        p.mesh.scale.setScalar(s);
        if (p.life >= p.maxLife) {
          scene.remove(p.mesh);
          p.mesh.geometry.dispose();
          (p.mesh.material as THREE.Material).dispose();
          particles.splice(i, 1);
        }
      }

      renderer.render(scene, camera);
    },

    dispose() {
      horseRig.dispose();
      if (barnFoalRig) barnFoalRig.dispose();
      for (const p of particles) {
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
      }
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
      renderer.dispose();
    },
  };
}

/** Lush Storybook Home Valley Vista with rolling hills, multi-cluster trees, picket fence & wildflowers */
function buildHomeEnvironment(group: THREE.Group, biome: BiomeDefinition): THREE.Object3D[] {
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(110, 28, 18),
    new THREE.MeshBasicMaterial({ map: getSkyDomeTexture(biome), side: THREE.BackSide, fog: false }),
  );
  group.add(skyDome);

  // Painted clover meadow & textured riding path
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(72, 48),
    mat(biome.groundTop, { map: getGroundTexture(biome, 18), roughness: 0.9 }),
  );
  floor.rotation.x = -Math.PI * 0.5;
  floor.receiveShadow = true;
  group.add(floor);

  const track = new THREE.Mesh(
    new THREE.RingGeometry(1.8, 4.8, 48),
    mat(biome.pathColor, { map: getTrackTexture(biome, 8), roughness: 0.86 }),
  );
  track.rotation.x = -Math.PI * 0.5;
  track.position.set(0, 0.03, 0);
  track.receiveShadow = true;
  group.add(track);

  // Rolling pastel hills on the horizon
  const hillMat = mat(biome.hillFar, { roughness: 0.92 });
  for (const [hx, hz, r] of [
    [-26, -34, 15],
    [22, -38, 17],
    [0, -44, 18],
    [-42, -24, 14],
    [40, -24, 14],
  ]) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), hillMat);
    hill.scale.set(1.5, 0.52, 1.0);
    hill.position.set(hx, -2.5, hz);
    group.add(hill);
  }

  // Cute white-and-lavender picket fence behind the riding path
  const postMat = mat(PALETTE.pearl, { roughness: 0.5 });
  const railMat = mat(PALETTE.lavenderSoft, { roughness: 0.55 });
  for (let x = -14; x <= 14; x += 2.2) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 1.15, 8), postMat);
    post.position.set(x, 0.58, -5.6);
    group.add(post);
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      mat(Math.round(x) % 2 === 0 ? PALETTE.rosePink : biome.accentColor),
    );
    cap.position.set(x, 1.2, -5.6);
    group.add(cap);
  }
  for (const ry of [0.45, 0.92]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(28.5, 0.12, 0.12), railMat);
    rail.position.set(0, ry, -5.6);
    group.add(rail);
  }

  // Scattered 3D wildflowers in the foreground meadow
  const rng = createRng(5512);
  const flowerCols = [PALETTE.rosePink, PALETTE.goldBright, PALETTE.lavender, PALETTE.cottonPink];
  for (let i = 0; i < 42; i++) {
    const fx = (rng() - 0.5) * 20;
    const fz = -4.8 - rng() * 8;
    const f = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.16 + rng() * 0.08, 0),
      mat(flowerCols[i % flowerCols.length]),
    );
    f.position.set(fx, 0.16, fz);
    group.add(f);
  }

  // Detailed Stone & Shingle Fairytale Castle with battlements, arched stained glass & waving flags!
  const castle = new THREE.Group();
  castle.position.set(-1.6, 0, -24.5);
  castle.scale.setScalar(0.76);
  const wallMat = mat(biome.castleColor, { map: getCastleStoneTexture(biome.castleColor) });
  const roofMat = mat(biome.castleRoof, { map: getRoofShingleTexture(biome.castleRoof) });
  const goldMat = mat(PALETTE.goldBright, { emissive: PALETTE.gold, emissiveIntensity: 0.3 });
  const glassMat = mat('#FFFFFF', {
    map: getStainedGlassTexture(),
    emissive: PALETTE.cottonPink,
    emissiveIntensity: 0.16,
  });

  const keep = new THREE.Mesh(new THREE.BoxGeometry(8.2, 5.6, 5.2), wallMat);
  keep.position.set(0, 2.8, 0);
  castle.add(keep);

  // Castle roof battlements
  for (let bx = -3.4; bx <= 3.4; bx += 1.35) {
    const merl = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.75, 0.7), wallMat);
    merl.position.set(bx, 5.95, 2.35);
    castle.add(merl);
  }

  // Glowing golden arched gate + leaded stained-glass windows
  const gate = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.45, 16), goldMat);
  gate.rotation.x = Math.PI * 0.5;
  gate.position.set(0, 1.35, 2.55);
  castle.add(gate);

  for (const wx of [-2.3, 2.3]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.55), glassMat);
    win.position.set(wx, 3.6, 2.64);
    castle.add(win);
  }

  for (const [tx, tz, r, h] of [
    [-4.2, 0.4, 1.15, 7.2],
    [4.2, 0.4, 1.15, 7.2],
    [0, -0.6, 1.55, 9.8],
  ]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, h, 16), wallMat);
    t.position.set(tx, h * 0.5, tz);
    castle.add(t);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.32, 3.0, 16), roofMat);
    roof.position.set(tx, h + 1.4, tz);
    castle.add(roof);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), goldMat);
    star.position.set(tx, h + 3.1, tz);
    castle.add(star);
  }
  group.add(castle);

  // Lush multi-cluster storybook trees framing the meadow!
  const treeSpots: [number, number, number][] = [
    [-7.5, -8.5, 0.95],
    [7.2, -9.2, 1.05],
    [-12, -14, 1.15],
    [11.5, -14.5, 1.1],
    [5.4, -18, 0.9],
  ];
  treeSpots.forEach(([tx, tz, s], idx) => {
    const tg = new THREE.Group();
    tg.position.set(tx, 0, tz);
    tg.scale.setScalar(s);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.42, 2.7, 10),
      mat(biome.id === 'snow' ? PALETTE.stoneDark : PALETTE.woodBark),
    );
    trunk.position.y = 1.35;
    tg.add(trunk);

    const colMain =
      biome.id === 'sakura'
        ? PALETTE.cottonPink
        : biome.id === 'snow'
          ? '#D6EEFF'
          : idx % 2 === 0
            ? PALETTE.leafMint
            : PALETTE.lavender;
    const colTop =
      biome.id === 'sakura' ? '#FFF0F7' : biome.id === 'snow' ? '#FFFFFF' : '#B7F4CE';
    for (const [cx, cy, cz, r, top] of [
      [0, 3.4, 0, 1.35, true],
      [-0.85, 2.75, 0.45, 1.0, false],
      [0.85, 2.8, -0.35, 1.05, false],
      [0.15, 2.7, 0.85, 0.92, false],
    ] as const) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat(top ? colTop : colMain));
      puff.position.set(cx, cy, cz);
      tg.add(puff);
    }
    group.add(tg);
  });

  // Pastel rainbow arch
  if (biome.id === 'rainbow' || biome.id === 'meadow') {
    RAINBOW_RIBBON_COLORS.forEach((col, i) => {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(24 - i * 0.65, 0.36, 8, 44, Math.PI),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.48 }),
      );
      arc.position.set(2.5, 0, -28);
      group.add(arc);
    });
  }

  // Cute fluttering 3D pastel butterflies
  const butterflies: THREE.Object3D[] = [];
  for (let i = 0; i < 4; i++) {
    const bf = new THREE.Group();
    const wMat = mat(i % 2 === 0 ? PALETTE.rosePink : PALETTE.goldBright, {
      emissive: PALETTE.blushPink,
      emissiveIntensity: 0.4,
      side: THREE.DoubleSide,
    });
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CircleGeometry(0.16, 10), wMat);
      w.position.x = side * 0.13;
      w.rotation.y = side * 0.45;
      bf.add(w);
    }
    bf.position.set(-3.2 + i * 2.2, 2.5 + (i % 2) * 0.6, -2.5 - i * 0.8);
    group.add(bf);
    butterflies.push(bf);
  }
  return butterflies;
}

/** Magical Royal Dressing Salon for the 360° Dress-Up Boutique */
function buildBoutiqueSalon(group: THREE.Group): THREE.Object3D[] {
  // Pearl & lilac checkerboard marble parquet floor!
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(14, 48),
    mat('#FFFFFF', { map: getMarbleParquetTexture(), roughness: 0.28, metalness: 0.08 }),
  );
  floor.rotation.x = -Math.PI * 0.5;
  floor.receiveShadow = true;
  group.add(floor);

  // Curved pastel striped dressing-salon backdrop wall!
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(7.2, 7.2, 7.5, 36, 1, true, Math.PI * 0.65, Math.PI * 0.7),
    mat('#FFFFFF', {
      map: getBoutiqueWallpaperTexture(),
      side: THREE.BackSide,
      roughness: 0.78,
    }),
  );
  wall.position.set(0, 3.6, 1.2);
  group.add(wall);

  // Ornate Wainscoting Dado Rail & Baseboard along the curved wall
  const trimMat = mat(PALETTE.pearl, { roughness: 0.4 });
  const goldMat = mat(PALETTE.goldBright, {
    roughness: 0.25,
    metalness: 0.45,
    emissive: PALETTE.gold,
    emissiveIntensity: 0.25,
  });

  // Tall Arched Golden Vanity Mirror behind the podium with glowing fairy-bulb lights!
  const mirrorGroup = new THREE.Group();
  mirrorGroup.position.set(0, 2.6, -3.9);

  const mirrorShape = new THREE.Shape();
  mirrorShape.moveTo(-1.35, -1.9);
  mirrorShape.lineTo(1.35, -1.9);
  mirrorShape.lineTo(1.35, 0.8);
  mirrorShape.absarc(0, 0.8, 1.35, 0, Math.PI, false);
  mirrorShape.closePath();

  // Mirror glass placed strictly IN FRONT of the golden arched frame (z = +0.03) with sheen stripes!
  const mirrorGlass = new THREE.Mesh(
    new THREE.ShapeGeometry(mirrorShape, 24),
    mat('#DDF0FF', {
      roughness: 0.08,
      metalness: 0.35,
      emissive: '#E5DCFF',
      emissiveIntensity: 0.28,
    }),
  );
  mirrorGlass.position.z = 0.03;
  mirrorGroup.add(mirrorGlass);

  // Subtle diagonal fairy mirror sparkle reflections on glass
  const glintMat = mat('#FFFFFF', {
    emissive: '#FFFFFF',
    emissiveIntensity: 0.7,
    transparent: true,
    opacity: 0.42,
  });
  for (const [gx, gy, gw] of [
    [-0.45, 0.75, 0.14],
    [-0.18, 0.45, 0.07],
  ]) {
    const sheen = new THREE.Mesh(new THREE.PlaneGeometry(gw, 1.85), glintMat);
    sheen.position.set(gx, gy, 0.045);
    sheen.rotation.z = -0.35;
    mirrorGroup.add(sheen);
  }

  // Outer golden arched frame behind mirror glass
  const frameShape = new THREE.Shape();
  frameShape.moveTo(-1.55, -2.08);
  frameShape.lineTo(1.55, -2.08);
  frameShape.lineTo(1.55, 0.8);
  frameShape.absarc(0, 0.8, 1.55, 0, Math.PI, false);
  frameShape.closePath();
  const frameMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(frameShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04 }),
    goldMat,
  );
  frameMesh.position.z = -0.2;
  mirrorGroup.add(frameMesh);

  // 11 Warm glowing fairy vanity bulbs arching around the mirror!
  const bulbMat = mat('#FFFBE6', { emissive: PALETTE.goldBright, emissiveIntensity: 0.95 });
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), bulbMat);
    bulb.position.set(Math.cos(a) * 1.46, 0.8 + Math.sin(a) * 1.46, 0.09);
    mirrorGroup.add(bulb);
  }
  group.add(mirrorGroup);

  // Draped Velvet Rose-Pink & Lavender Salon Curtains framing left & right of mirror!
  for (const side of [-1, 1]) {
    const curtainMat = mat(side === -1 ? PALETTE.rosePink : PALETTE.purpleBright, { roughness: 0.72 });
    for (let fold = 0; fold < 3; fold++) {
      const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 5.4, 12), curtainMat);
      drape.position.set(side * (2.25 + fold * 0.36), 2.7, -3.55 + fold * 0.12);
      drape.rotation.z = side * 0.06;
      group.add(drape);
    }
    // Golden curtain tie-back band
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.07, 8, 16), goldMat);
    tie.rotation.x = Math.PI * 0.5;
    tie.position.set(side * 2.55, 1.9, -3.4);
    group.add(tie);
  }

  // Two-Tier Sculpted Velvet & Gold Starry Turntable Podium!
  const tier1 = new THREE.Mesh(
    new THREE.CylinderGeometry(2.35, 2.58, 0.16, 40),
    mat(PALETTE.purpleRoyal, { roughness: 0.5 }),
  );
  tier1.position.y = 0.08;
  tier1.receiveShadow = true;
  group.add(tier1);

  const tier2 = new THREE.Mesh(
    new THREE.CylinderGeometry(2.05, 2.2, 0.12, 40),
    mat(PALETTE.lavenderSoft, { roughness: 0.4 }),
  );
  tier2.position.y = 0.2;
  tier2.receiveShadow = true;
  group.add(tier2);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.14, 0.065, 10, 44), goldMat);
  rim.rotation.x = Math.PI * 0.5;
  rim.position.y = 0.24;
  group.add(rim);

  // Cute decorative velvet display stool with sparkling golden crown on the left!
  const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.78, 16), trimMat);
  stool.position.set(-2.95, 0.39, -1.3);
  group.add(stool);
  const cushion = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 14, 10),
    mat(PALETTE.rosePink, { roughness: 0.7 }),
  );
  cushion.scale.set(1, 0.42, 1);
  cushion.position.set(-2.95, 0.82, -1.3);
  group.add(cushion);
  const displayCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.2, 10), goldMat);
  displayCrown.position.set(-2.95, 1.05, -1.3);
  group.add(displayCrown);

  // Floating golden sparkle stars orbiting softly around the salon!
  const stars: THREE.Object3D[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.13, 0),
      mat(i % 2 === 0 ? PALETTE.goldBright : PALETTE.cottonPink, {
        emissive: PALETTE.goldBright,
        emissiveIntensity: 0.55,
      }),
    );
    star.position.set(Math.cos(a) * 3.1, 2.3 + (i % 3) * 0.55, Math.sin(a) * 1.4 - 1.6);
    group.add(star);
    stars.push(star);
  }
  return stars;
}

/** Cozy Sunlit Royal Fairytale Barn Interior for Stable Care (ZERO floating purple hoops or plain blocks!) */
function buildStableBarnStage(
  group: THREE.Group,
  horseStyle: HorseStyleConfig,
  riderStyle: RiderStyleConfig,
): { foalRig: HorseRig3D; lanterns: THREE.Object3D[] } {
  const timberMat = mat(PALETTE.woodPlum, {
    map: getWoodPlankTexture(PALETTE.woodPlum),
    roughness: 0.72,
  });
  const creamWoodMat = mat(PALETTE.woodCream, {
    map: getWoodPlankTexture(PALETTE.woodCream),
    roughness: 0.76,
  });
  const blossomWoodMat = mat(PALETTE.woodBlossom, {
    map: getWoodPlankTexture(PALETTE.woodBlossom),
    roughness: 0.74,
  });
  const goldMat = mat(PALETTE.goldBright, {
    roughness: 0.26,
    metalness: 0.42,
    emissive: PALETTE.gold,
    emissiveIntensity: 0.22,
  });

  // 1. Cobblestone Lilac-Pearl Barn Aisle Floor + Ornate Woven Tapestry Rug!
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 16),
    mat('#EFE6FA', { map: getCastleStoneTexture('#EFE6FA'), roughness: 0.85 }),
  );
  floor.rotation.x = -Math.PI * 0.5;
  floor.receiveShadow = true;
  group.add(floor);

  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 0.04, 6.8),
    mat('#FFFFFF', { map: getTapestryRugTexture(), roughness: 0.78 }),
  );
  rug.position.set(0, 0.02, 0.4);
  rug.receiveShadow = true;
  group.add(rug);

  // 2. Cozy Planked Pastel Barn Back Wall + Side Walls + Timber Framing Beams!
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(16, 7.6, 0.4), creamWoodMat);
  backWall.position.set(0, 3.8, -3.3);
  backWall.receiveShadow = true;
  group.add(backWall);

  // Lavender wood wainscoting along bottom third of back wall
  const wainscot = new THREE.Mesh(new THREE.BoxGeometry(16, 1.9, 0.48), blossomWoodMat);
  wainscot.position.set(0, 0.95, -3.26);
  group.add(wainscot);

  const chairRail = new THREE.Mesh(new THREE.BoxGeometry(16, 0.16, 0.56), mat(PALETTE.pearl));
  chairRail.position.set(0, 1.92, -3.22);
  group.add(chairRail);

  // Vertical structural barn timber posts + horizontal overhead tie-beam
  for (const px of [-4.6, -1.65, 1.65, 4.6]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.32, 7.6, 0.36), timberMat);
    beam.position.set(px, 3.8, -3.05);
    group.add(beam);
  }
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(14, 0.38, 0.42), timberMat);
  topBeam.position.set(0, 4.7, -2.5);
  group.add(topBeam);

  // 3. REAL Arched Leaded Stained-Glass Barn Windows (proper arch silhouette + crisp molding!)
  const glassTex = getStainedGlassTexture();
  const buildArchedWindow = (wx: number, wy: number) => {
    const wg = new THREE.Group();
    wg.position.set(wx, wy, -3.06);

    const archShape = new THREE.Shape();
    archShape.moveTo(-0.78, -0.95);
    archShape.lineTo(0.78, -0.95);
    archShape.lineTo(0.78, 0.25);
    archShape.absarc(0, 0.25, 0.78, 0, Math.PI, false);
    archShape.closePath();

    // Normalize UVs smoothly onto stained-glass texture
    const glassGeo = new THREE.ShapeGeometry(archShape, 20);
    const pos = glassGeo.attributes.position;
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = (pos.getX(i) + 0.78) / 1.56;
      uvs[i * 2 + 1] = (pos.getY(i) + 0.95) / 1.98;
    }
    glassGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

    const glassMesh = new THREE.Mesh(
      glassGeo,
      mat('#FFFFFF', {
        map: glassTex,
        emissive: '#F5E4FF',
        emissiveIntensity: 0.14,
        roughness: 0.22,
      }),
    );
    glassMesh.position.z = 0.08;
    wg.add(glassMesh);

    // Crisp outer pearl timber arch frame behind glass + window sill flower box with lush leaves & blossoms!
    const outerShape = new THREE.Shape();
    outerShape.moveTo(-0.92, -1.06);
    outerShape.lineTo(0.92, -1.06);
    outerShape.lineTo(0.92, 0.25);
    outerShape.absarc(0, 0.25, 0.92, 0, Math.PI, false);
    outerShape.closePath();

    const frame = new THREE.Mesh(
      new THREE.ExtrudeGeometry(outerShape, { depth: 0.14, bevelEnabled: false }),
      mat(PALETTE.pearl, { roughness: 0.45 }),
    );
    frame.position.z = -0.07;
    wg.add(frame);

    const sill = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.2, 0.38), mat(PALETTE.pearl));
    sill.position.set(0, -1.04, 0.12);
    wg.add(sill);

    // Lush mint-green leafy bed + colorful pastel blossoms in the flower box
    const foliageMat = mat(PALETTE.meadowGreen, { roughness: 0.7 });
    for (let lf = -3; lf <= 3; lf++) {
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), foliageMat);
      bush.scale.set(1.25, 0.72, 0.9);
      bush.position.set(lf * 0.24, -0.92, 0.2);
      wg.add(bush);
    }
    for (let f = -2; f <= 2; f++) {
      const bloom = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.11, 0),
        mat(f % 2 === 0 ? PALETTE.rosePink : PALETTE.goldBright),
      );
      bloom.position.set(f * 0.34, -0.82, 0.23);
      wg.add(bloom);
    }

    group.add(wg);
  };
  buildArchedWindow(-3.1, 3.2);
  buildArchedWindow(0, 3.25);
  buildArchedWindow(3.1, 3.2);

  // 4. Festive Pastel Pennant Bunting Garland strung across the overhead beam!
  const flagCols = [PALETTE.rosePink, PALETTE.goldBright, PALETTE.lavender, PALETTE.aquaPastel, PALETTE.cottonPink];
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const fx = -4.0 + t * 8.0;
    const sag = Math.sin(t * Math.PI) * 0.55;
    const flag = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.38, 3),
      mat(flagCols[i % flagCols.length]),
    );
    flag.rotation.z = Math.PI;
    flag.position.set(fx, 4.42 - sag, -2.25);
    group.add(flag);
  }

  // 5. Glowing Hanging Golden Barn Lanterns!
  const lanterns: THREE.Object3D[] = [];
  for (const lx of [-1.85, 1.85]) {
    const lg = new THREE.Group();
    lg.position.set(lx, 4.65, -1.9);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.8, 6), goldMat);
    chain.position.y = -0.4;
    lg.add(chain);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 8), goldMat);
    cap.position.y = -0.82;
    lg.add(cap);

    const globe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.14, 0.32, 10),
      mat('#FFF7C2', { emissive: PALETTE.goldBright, emissiveIntensity: 0.95 }),
    );
    globe.position.y = -1.04;
    lg.add(globe);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.08, 8), goldMat);
    base.position.y = -1.24;
    lg.add(base);

    group.add(lg);
    lanterns.push(lg);
  }

  // 6. Stacked Golden Woven Straw Hay Bales + Wooden Treat Bucket with 3D Carrots & Apples (Left!)
  const hayMat = mat('#FFFFFF', { map: getStrawHayTexture(), roughness: 0.88 });
  const bale1 = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.72, 0.92), hayMat);
  bale1.position.set(-2.35, 0.36, -1.65);
  bale1.rotation.y = 0.18;
  bale1.castShadow = true;
  bale1.receiveShadow = true;
  group.add(bale1);

  const bale2 = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.66, 0.84), hayMat);
  bale2.position.set(-2.45, 1.04, -1.78);
  bale2.rotation.y = -0.14;
  bale2.castShadow = true;
  group.add(bale2);

  // Cute wooden bucket overflowing with glossy red apples & orange carrots!
  const bucket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.28, 0.56, 14),
    timberMat,
  );
  bucket.position.set(-1.55, 0.28, -0.75);
  bucket.castShadow = true;
  group.add(bucket);

  const bucketRim = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.03, 6, 16), goldMat);
  bucketRim.rotation.x = Math.PI * 0.5;
  bucketRim.position.set(-1.55, 0.54, -0.75);
  group.add(bucketRim);

  for (const [ax, ay, az] of [
    [-1.65, 0.62, -0.78],
    [-1.44, 0.61, -0.66],
    [-1.56, 0.67, -0.84],
  ]) {
    const apple = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), mat('#F56E92', { roughness: 0.3 }));
    apple.position.set(ax, ay, az);
    group.add(apple);
  }
  const carrot = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 8), mat('#FF9E64'));
  carrot.position.set(-1.46, 0.68, -0.82);
  carrot.rotation.z = -0.45;
  carrot.rotation.x = Math.PI;
  group.add(carrot);

  // 7. Crafted Wood-Slatted Horse Stall & Sculpted Peeking 3D Baby Unicorn Foal (Right — fully in view!)
  const stallGroup = new THREE.Group();
  stallGroup.position.set(2.15, 0, -1.45);
  stallGroup.rotation.y = -0.35;

  const doorBody = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.15, 0.18), blossomWoodMat);
  doorBody.position.set(0, 0.58, 0);
  doorBody.castShadow = true;
  stallGroup.add(doorBody);

  // Crisp pearl wood trim frame + diagonal cross-brace on stall door + gold plaque!
  const doorTop = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.12, 0.24), mat(PALETTE.pearl));
  doorTop.position.set(0, 1.18, 0);
  stallGroup.add(doorTop);

  for (const sx of [-0.88, 0.88]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 2.35, 10), mat(PALETTE.pearl));
    post.position.set(sx, 1.18, 0);
    stallGroup.add(post);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), goldMat);
    ball.position.set(sx, 2.4, 0);
    stallGroup.add(ball);
  }

  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.06), goldMat);
  plaque.position.set(0, 0.86, 0.11);
  stallGroup.add(plaque);

  // Side wooden box-stall partitions going back to the barn wall so the baby foal stands INSIDE a real stall!
  for (const sx of [-0.88, 0.88]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 1.55), blossomWoodMat);
    sideWall.position.set(sx, 0.58, -0.78);
    stallGroup.add(sideWall);
  }
  group.add(stallGroup);

  // Full Sculpted 3D Baby Unicorn Foal standing cleanly BEHIND the stall door, peeking happily over the rail!
  const foalRig = createBabyFoalRig3D(horseStyle, riderStyle);
  foalRig.root.position.set(2.44, 0.28, -2.06);
  foalRig.root.rotation.y = -0.38;
  group.add(foalRig.root);

  return { foalRig, lanterns };
}
