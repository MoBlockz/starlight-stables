import * as THREE from 'three';
import { getBiomeById, type BiomeId } from '../game/catalog';
import { PALETTE, RAINBOW_RIBBON_COLORS } from '../game/palette';
import type { HorseStyleConfig, RiderStyleConfig } from '../state/saveStore';
import { animateHorseRig3D, createHorseRig3D, type HorseRig3D } from './horseMesh';
import {
  getCastleStoneTexture,
  getGroundTexture,
  getRoofShingleTexture,
  getSkyDomeTexture,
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
    map?: THREE.Texture;
  } = {},
) {
  const params: THREE.MeshStandardMaterialParameters = {
    color: opts.map ? new THREE.Color('#FFFFFF') : new THREE.Color(color),
    roughness: opts.roughness ?? 0.62,
    metalness: opts.metalness ?? 0.05,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  };
  if (opts.map) params.map = opts.map;
  if (opts.emissive) {
    params.emissive = new THREE.Color(opts.emissive);
    params.emissiveIntensity = opts.emissiveIntensity ?? 0.25;
  }
  return new THREE.MeshStandardMaterial(params);
}

/**
 * Reusable live 3D showcase stage powering the 3D Home panorama,
 * 360° spinnable 3D Dress-Up Boutique, and interactive 3D Royal Stable Grooming Bay.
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
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.2, 140);

  const hemi = new THREE.HemisphereLight('#E6D6FC', '#8CE0A8', 1.12);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#FFF6E0', 1.28);
  keyLight.position.set(8, 14, 10);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#FFD6EC', 0.45);
  fillLight.position.set(-8, 6, -6);
  scene.add(fillLight);

  let currentBiome = initialBiome;
  let envGroup = new THREE.Group();
  scene.add(envGroup);

  const rebuildEnvironment = (biomeId: BiomeId) => {
    scene.remove(envGroup);
    envGroup.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
    envGroup = new THREE.Group();
    scene.add(envGroup);

    const biome = getBiomeById(biomeId);
    if (kind === 'home') {
      scene.background = new THREE.Color(biome.skyMid);
      scene.fog = new THREE.FogExp2(new THREE.Color(biome.skyBottom).getHex(), 0.014);
      buildHomeEnvironment(envGroup, biome);
    } else if (kind === 'boutique') {
      scene.background = new THREE.Color('#F2E6FF');
      scene.fog = null;
      buildBoutiquePedestal(envGroup);
    } else {
      scene.background = new THREE.Color('#F8EBFF');
      scene.fog = null;
      buildStableBarnStage(envGroup);
    }
  };

  rebuildEnvironment(currentBiome);

  // Hero 3D Horse Rig
  let horseRig: HorseRig3D = createHorseRig3D(initialHorse, initialRider, kind !== 'stable');
  scene.add(horseRig.root);

  // 3D Dust puffs on horse body in Stable grooming mode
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
        new THREE.DodecahedronGeometry(0.11, 0),
        mat(PALETTE.woodWarm, { roughness: 0.9 }),
      );
      puff.position.set(dx, dy, dz);
      horseRig.bodyPivot.add(puff);
      dustMeshes.push(puff);
    }
  };
  createDustMeshes();

  // Animated flying 3D treat in Stable mode
  let flyingTreat: { mesh: THREE.Mesh; progress: number } | null = null;

  // Sparkle particles
  const particles: ShowcaseParticle[] = [];
  const spawnParticles = (origin: THREE.Vector3, count: number, colors: readonly string[]) => {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.12, 0),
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

  // Camera framing per mode
  let turntableYaw = kind === 'home' ? Math.PI * 0.35 : kind === 'stable' ? Math.PI * 0.42 : Math.PI * 0.28;
  let elapsed = 0;
  let blissUntil = 0;
  let munchUntil = 0;
  const raycaster = new THREE.Raycaster();

  if (kind === 'home') {
    camera.position.set(0.4, 2.5, 8.2);
    camera.lookAt(0, 1.35, 0);
  } else if (kind === 'boutique') {
    camera.position.set(0, 2.35, 5.6);
    camera.lookAt(0, 1.55, 0);
  } else {
    camera.position.set(0, 2.25, 5.4);
    camera.lookAt(0.1, 1.45, 0);
  }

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
        new THREE.SphereGeometry(0.22, 10, 10),
        mat(treatColor, { emissive: PALETTE.goldBright, emissiveIntensity: 0.25 }),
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
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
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
        // Gently shift camera slightly so home view breathes cinematically
        camera.position.x = Math.sin(elapsed * 0.35) * 0.9;
        camera.position.y = 2.45 + Math.sin(elapsed * 0.5) * 0.12;
        camera.lookAt(0, 1.3, 0);
      } else if (kind === 'boutique') {
        turntableYaw += dt * 0.32;
        horseRig.root.rotation.y = turntableYaw;
        horseRig.root.position.set(0, 0.16, 0);
        animateHorseRig3D(horseRig, {
          gaitPhase: elapsed * 2.4,
          speed: 0,
          airborne: false,
          vy: 0,
          time: elapsed,
          rainbowBoost: false,
        });
      } else {
        horseRig.root.rotation.y = turntableYaw;
        horseRig.root.position.set(0, 0, 0);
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
      }

      // Flying treat arc into horse's nose!
      if (flyingTreat) {
        flyingTreat.progress += dt * 2.2;
        const k = Math.min(1, flyingTreat.progress);
        const noseWorld = new THREE.Vector3(0, 0.0, 0.5);
        horseRig.headGroup.localToWorld(noseWorld);
        const startPos = new THREE.Vector3(2.2, 0.6, 2.8);
        flyingTreat.mesh.position.lerpVectors(startPos, noseWorld, k);
        flyingTreat.mesh.position.y += Math.sin(k * Math.PI) * 1.1;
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

      // Update sparkles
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

function buildHomeEnvironment(group: THREE.Group, biome: ReturnType<typeof getBiomeById>) {
  // Painted 360° gradient fairytale sky dome
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(95, 24, 16),
    new THREE.MeshBasicMaterial({ map: getSkyDomeTexture(biome), side: THREE.BackSide, fog: false }),
  );
  group.add(skyDome);

  // Painted meadow disk + sunlit path ring under horse
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(65, 48),
    mat(biome.groundTop, { map: getGroundTexture(biome, 16), roughness: 0.9 }),
  );
  floor.rotation.x = -Math.PI * 0.5;
  floor.receiveShadow = true;
  group.add(floor);

  const track = new THREE.Mesh(
    new THREE.RingGeometry(1.5, 4.6, 48),
    mat(biome.pathColor, { roughness: 0.88 }),
  );
  track.rotation.x = -Math.PI * 0.5;
  track.position.set(0, 0.03, 0);
  track.receiveShadow = true;
  group.add(track);

  // Detailed stone & shingle 3D castle backdrop framed nicely behind the horse
  const castle = new THREE.Group();
  castle.position.set(-2.5, 0, -24);
  const wallMat = mat(biome.castleColor, { map: getCastleStoneTexture(biome.castleColor) });
  const roofMat = mat(biome.castleRoof, { map: getRoofShingleTexture(biome.castleRoof) });
  const goldMat = mat(PALETTE.goldBright, { emissive: PALETTE.gold, emissiveIntensity: 0.25 });
  const winMat = mat(PALETTE.cottonPink, { emissive: PALETTE.rosePink, emissiveIntensity: 0.35 });

  const keep = new THREE.Mesh(new THREE.BoxGeometry(7, 5, 5), wallMat);
  keep.position.set(0, 2.5, 0);
  castle.add(keep);

  const gate = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.4, 14), goldMat);
  gate.rotation.x = Math.PI * 0.5;
  gate.position.set(0, 1.3, 2.5);
  castle.add(gate);

  for (const wx of [-2.0, 2.0]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.2, 0.2), winMat);
    win.position.set(wx, 3.2, 2.55);
    castle.add(win);
  }

  for (const [tx, tz, r, h] of [
    [-3.6, 0, 1.1, 7],
    [3.6, 0, 1.1, 7],
    [0, -0.5, 1.5, 9.5],
  ]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, h, 12), wallMat);
    t.position.set(tx, h * 0.5, tz);
    castle.add(t);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.3, 2.8, 12), roofMat);
    roof.position.set(tx, h + 1.3, tz);
    castle.add(roof);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), goldMat);
    star.position.set(tx, h + 2.9, tz);
    castle.add(star);
  }
  group.add(castle);

  // Cute 3D pastel puff trees framing the horizon
  const treeSpots = [
    [-8, -7],
    [7.5, -8],
    [-12, -13],
    [11, -14],
    [5, -18],
  ];
  treeSpots.forEach(([tx, tz], i) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 2.2, 8), mat(PALETTE.woodBark));
    trunk.position.set(tx, 1.1, tz);
    group.add(trunk);
    const col =
      biome.id === 'sakura'
        ? PALETTE.cottonPink
        : biome.id === 'snow'
          ? '#E4F4FF'
          : i % 2 === 0
            ? PALETTE.leafMint
            : PALETTE.lavender;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(1.45, 10, 8), mat(col));
    puff.position.set(tx, 3.0, tz);
    group.add(puff);
  });

  // Pastel rainbow arch in background
  if (biome.id === 'rainbow' || biome.id === 'meadow') {
    RAINBOW_RIBBON_COLORS.forEach((col, i) => {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(22 - i * 0.65, 0.34, 8, 40, Math.PI),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45 }),
      );
      arc.position.set(2, 0, -24);
      group.add(arc);
    });
  }
}

function buildBoutiquePedestal(group: THREE.Group) {
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(2.15, 2.4, 0.24, 32),
    mat(PALETTE.lavenderSoft, { roughness: 0.45 }),
  );
  base.position.set(0, 0.04, 0);
  base.receiveShadow = true;
  group.add(base);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(2.2, 0.08, 10, 36),
    mat(PALETTE.goldBright, { emissive: PALETTE.gold, emissiveIntensity: 0.35 }),
  );
  rim.rotation.x = Math.PI * 0.5;
  rim.position.set(0, 0.16, 0);
  group.add(rim);

  // Floating decorative background stars
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      mat(i % 2 === 0 ? PALETTE.goldBright : PALETTE.cottonPink, {
        emissive: PALETTE.goldBright,
        emissiveIntensity: 0.45,
      }),
    );
    star.position.set(Math.cos(a) * 3.6, 2.2 + (i % 3) * 0.55, Math.sin(a) * 2.5 - 2.0);
    group.add(star);
  }
}

function buildStableBarnStage(group: THREE.Group) {
  // Warm lilac-stone barn aisle + royal purple & pink carpet runner
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 14), mat('#E9DFF7', { roughness: 0.85 }));
  floor.rotation.x = -Math.PI * 0.5;
  floor.receiveShadow = true;
  group.add(floor);

  const rug = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.04, 8), mat(PALETTE.lavender));
  rug.position.set(0, 0.02, 0);
  rug.receiveShadow = true;
  group.add(rug);

  // Cozy pastel cherry-wood planked back barn wall
  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(16, 7.5, 0.4),
    mat('#FCE5F1', { map: getWoodPlankTexture('#FCE5F1'), roughness: 0.78 }),
  );
  backWall.position.set(0, 3.7, -3.4);
  group.add(backWall);

  // Two pastel stained-glass arched barn windows
  for (const wx of [-3.1, 3.1]) {
    const pane = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 2.2, 0.15),
      mat(PALETTE.skyPastel, { emissive: PALETTE.blushPink, emissiveIntensity: 0.35 }),
    );
    pane.position.set(wx, 3.3, -3.15);
    group.add(pane);

    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.1, 8, 16), mat(PALETTE.purpleRoyal));
    frame.position.set(wx, 3.3, -3.1);
    group.add(frame);
  }

  // Golden hay bale on the left
  const hay = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 1.1), mat('#F7DA8C', { roughness: 0.9 }));
  hay.position.set(-2.9, 0.5, -1.5);
  hay.castShadow = true;
  group.add(hay);

  // Cute peeking 3D Baby Unicorn Foal behind a pastel stall door on the right!
  const stallDoor = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.35, 0.25), mat(PALETTE.woodBlossom));
  stallDoor.position.set(2.9, 0.68, -1.6);
  group.add(stallDoor);

  const foalHead = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), mat(PALETTE.lavenderSoft));
  foalHead.position.set(2.85, 1.65, -1.8);
  group.add(foalHead);

  const foalHorn = new THREE.Mesh(
    new THREE.ConeGeometry(0.06, 0.34, 8),
    mat(PALETTE.goldBright, { emissive: PALETTE.gold, emissiveIntensity: 0.35 }),
  );
  foalHorn.position.set(2.85, 2.08, -1.65);
  foalHorn.rotation.x = 0.3;
  group.add(foalHorn);
}
