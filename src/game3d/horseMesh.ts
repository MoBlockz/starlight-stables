import * as THREE from 'three';
import {
  getHairById,
  getHorseById,
  getManeById,
  getOutfitById,
  getSkinById,
  getTackById,
} from '../game/catalog';
import { PALETTE } from '../game/palette';
import type { HorseStyleConfig, RiderStyleConfig } from '../state/saveStore';
import {
  getFairyWingTexture,
  getHorseCoatTexture,
  getSaddleBlanketTexture,
} from './textures';

export interface HorseRig3D {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  neckPivot: THREE.Group;
  headGroup: THREE.Group;
  tailPivot: THREE.Group;
  earL: THREE.Group;
  earR: THREE.Group;
  wingL: THREE.Group | null;
  wingR: THREE.Group | null;
  riderPivot: THREE.Group | null;
  riderCape: THREE.Mesh | null;
  legs: {
    fl: { upper: THREE.Group; lower: THREE.Group };
    fr: { upper: THREE.Group; lower: THREE.Group };
    bl: { upper: THREE.Group; lower: THREE.Group };
    br: { upper: THREE.Group; lower: THREE.Group };
  };
  rainbowAura: THREE.Mesh;
  dispose: () => void;
}

export interface HorseAnimState3D {
  gaitPhase: number;
  speed: number;
  airborne: boolean;
  vy: number;
  time: number;
  rainbowBoost: boolean;
  sayHiTimer?: number;
  bliss?: boolean;
  munching?: boolean;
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
    roughness: opts.roughness ?? 0.48,
    metalness: opts.metalness ?? 0.06,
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
 * Builds a gracefully sculpted, velvety storybook 3D Horse + optional detailed 3D Rider.
 * Oriented facing +Z with hooves cleanly grounded on y = 0.
 */
export function createHorseRig3D(
  horseStyle: HorseStyleConfig,
  riderStyle: RiderStyleConfig,
  showRider = true,
  isFoal = false,
): HorseRig3D {
  const horse = getHorseById(horseStyle.horseId);
  const mane = getManeById(horseStyle.maneId);
  const tack = getTackById(horseStyle.tackId);
  const outfit = getOutfitById(riderStyle.outfitId);
  const skinColor = getSkinById(riderStyle.skinId);
  const hairColor = getHairById(riderStyle.hairId);

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 1.42, 0);
  root.add(bodyPivot);

  const coatTex = getHorseCoatTexture(horse.coat, horse.coatShade, horse.pattern, horse.patternColor);
  const coatMat = mat(horse.coat, { map: coatTex, roughness: 0.46, metalness: 0.04 });
  const coatPlainMat = mat(horse.coat, { roughness: 0.46, metalness: 0.04 });
  const muzzleMat = mat(horse.muzzle, { roughness: 0.42 });
  const hoofMat = mat(horse.hoof, { roughness: 0.28, metalness: 0.18 });
  const sockMat = horse.pattern === 'sock' ? mat(horse.patternColor, { roughness: 0.45 }) : coatPlainMat;
  const eyeMat = mat(PALETTE.eyeDark, { roughness: 0.08, metalness: 0.22 });
  const whiteMat = mat(PALETTE.sparkleWhite, {
    roughness: 0.2,
    emissive: PALETTE.sparkleWhite,
    emissiveIntensity: 0.24,
  });
  const blushMat = mat(PALETTE.blush, { roughness: 0.65, transparent: true, opacity: 0.72 });
  const goldMat = mat(PALETTE.goldBright, {
    roughness: 0.22,
    metalness: 0.48,
    emissive: PALETTE.gold,
    emissiveIntensity: 0.16,
  });
  const blanketTex = getSaddleBlanketTexture(tack.blanket, tack.blanketTrim);
  const blanketMat = mat(tack.blanket, { map: blanketTex, roughness: 0.56 });
  const saddleMat = mat(tack.saddle, { roughness: 0.38, metalness: 0.12 });
  const bridleMat = mat(tack.bridle, { roughness: 0.25, metalness: 0.42 });

  // Luminous magical aura (visible during Rainbow Gallop)
  const rainbowAura = new THREE.Mesh(
    new THREE.SphereGeometry(1.82, 20, 14),
    mat(PALETTE.goldBright, {
      transparent: true,
      opacity: 0.2,
      emissive: PALETTE.rosePink,
      emissiveIntensity: 0.5,
      roughness: 0.18,
    }),
  );
  rainbowAura.position.set(0, 0.15, 0.1);
  rainbowAura.visible = false;
  bodyPivot.add(rainbowAura);

  // 1. High-Resolution Smooth Organic Equine Torso via spline-sampled LatheGeometry (ZERO faceted corners!)
  const rawTorsoCurve = new THREE.SplineCurve([
    new THREE.Vector2(0.01, -1.06),
    new THREE.Vector2(0.29, -0.97),
    new THREE.Vector2(0.47, -0.76),
    new THREE.Vector2(0.51, -0.46),
    new THREE.Vector2(0.47, -0.06),
    new THREE.Vector2(0.5, 0.36),
    new THREE.Vector2(0.52, 0.68),
    new THREE.Vector2(0.39, 0.94),
    new THREE.Vector2(0.01, 1.05),
  ]);
  const torsoGeo = new THREE.LatheGeometry(rawTorsoCurve.getPoints(28), 32);
  torsoGeo.rotateX(Math.PI * 0.5);
  const torso = new THREE.Mesh(torsoGeo, coatMat);
  torso.scale.set(0.92, 1.04, 1.0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Soft seamless muscular chest, shoulder & hindquarters contours
  const chestBlend = new THREE.Mesh(new THREE.SphereGeometry(0.45, 22, 18), coatPlainMat);
  chestBlend.scale.set(0.92, 1.04, 0.94);
  chestBlend.position.set(0, 0.08, 0.64);
  chestBlend.castShadow = true;
  bodyPivot.add(chestBlend);

  const croupBlend = new THREE.Mesh(new THREE.SphereGeometry(0.47, 22, 18), coatPlainMat);
  croupBlend.scale.set(0.96, 1.02, 0.98);
  croupBlend.position.set(0, 0.06, -0.62);
  croupBlend.castShadow = true;
  bodyPivot.add(croupBlend);

  // 2. Quilted Embroidered Royal Saddle Blanket & Sculpted Saddle
  if (!isFoal) {
    const blanket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.512, 0.522, 0.96, 28, 1, false, -Math.PI * 0.62, Math.PI * 1.24),
      blanketMat,
    );
    blanket.rotation.x = Math.PI * 0.5;
    blanket.rotation.y = Math.PI;
    blanket.position.set(0, 0.04, -0.04);
    blanket.castShadow = true;
    bodyPivot.add(blanket);

    if (showRider) {
      const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.36, 10, 16), saddleMat);
      seat.rotation.x = Math.PI * 0.5;
      seat.scale.set(1.38, 0.58, 1.0);
      seat.position.set(0, 0.45, -0.04);
      seat.castShadow = true;
      bodyPivot.add(seat);

      const cantle = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), saddleMat);
      cantle.scale.set(1.2, 0.68, 0.52);
      cantle.position.set(0, 0.56, -0.34);
      bodyPivot.add(cantle);

      const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), saddleMat);
      pommel.scale.set(1.12, 0.65, 0.55);
      pommel.position.set(0, 0.55, 0.25);
      bodyPivot.add(pommel);

      for (const side of [-1, 1]) {
        const flap = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), saddleMat);
        flap.scale.set(0.2, 1.15, 0.92);
        flap.position.set(side * 0.48, 0.16, -0.02);
        bodyPivot.add(flap);

        const stirrup = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.018, 8, 14), goldMat);
        stirrup.position.set(side * 0.52, -0.22, 0.04);
        stirrup.rotation.y = Math.PI * 0.5;
        bodyPivot.add(stirrup);
      }
    }
  }

  // 3. Four Seamless Sculpted Organic Legs (rounded capsule/lathe segments — ZERO flat hip caps!)
  const makeLeg = (lx: number, lz: number, isFront: boolean) => {
    const upper = new THREE.Group();
    upper.position.set(lx, -0.14, lz);
    bodyPivot.add(upper);

    // Smooth rounded hip/shoulder haunch muscle blending seamlessly into torso!
    const jointCap = new THREE.Mesh(
      new THREE.SphereGeometry(isFront ? 0.195 : 0.23, 18, 14),
      coatPlainMat,
    );
    jointCap.scale.set(0.95, 1.18, 1.05);
    jointCap.position.set(-Math.sign(lx) * 0.03, 0.02, 0);
    jointCap.castShadow = true;
    upper.add(jointCap);

    // Smooth tapered upper limb (rounded at BOTH ends via spline LatheGeometry!)
    const topR = isFront ? 0.165 : 0.185;
    const botR = 0.105;
    const upperCurve = new THREE.SplineCurve([
      new THREE.Vector2(0.01, 0.12),
      new THREE.Vector2(topR, 0.04),
      new THREE.Vector2((topR + botR) * 0.52, -0.28),
      new THREE.Vector2(botR, -0.58),
      new THREE.Vector2(0.01, -0.66),
    ]);
    const upperMesh = new THREE.Mesh(
      new THREE.LatheGeometry(upperCurve.getPoints(16), 18),
      coatPlainMat,
    );
    upperMesh.position.set(0, -0.02, isFront ? 0 : -0.02);
    upperMesh.rotation.x = isFront ? 0.03 : -0.1;
    upperMesh.castShadow = true;
    upper.add(upperMesh);

    // Seamless rounded knee / hock (flush with upper & lower spline tapers — no bead bump!)
    const lower = new THREE.Group();
    lower.position.set(0, -0.62, isFront ? 0.01 : -0.06);
    upper.add(lower);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.094, 14, 12), sockMat);
    lower.add(knee);

    // Tapered slender cannon bone with rounded ends
    const cannonCurve = new THREE.SplineCurve([
      new THREE.Vector2(0.01, 0.06),
      new THREE.Vector2(0.093, 0.0),
      new THREE.Vector2(0.082, -0.26),
      new THREE.Vector2(0.08, -0.48),
      new THREE.Vector2(0.01, -0.54),
    ]);
    const cannon = new THREE.Mesh(
      new THREE.LatheGeometry(cannonCurve.getPoints(12), 16),
      sockMat,
    );
    cannon.position.set(0, 0, 0.01);
    cannon.castShadow = true;
    lower.add(cannon);

    // Dainty sculpted fetlock cuff sitting cleanly ABOVE the glossy hoof
    const feather = new THREE.Mesh(
      new THREE.ConeGeometry(0.098, 0.13, 14),
      horse.pattern === 'sock' ? sockMat : mat(mane.primary, { roughness: 0.48 }),
    );
    feather.position.set(0, -0.43, -0.015);
    feather.rotation.x = -0.14;
    lower.add(feather);

    // Crisp glossy storybook hoof clearly visible beneath the fetlock
    const hoofCurve = new THREE.SplineCurve([
      new THREE.Vector2(0.01, 0.095),
      new THREE.Vector2(0.092, 0.085),
      new THREE.Vector2(0.122, -0.055),
      new THREE.Vector2(0.126, -0.09),
      new THREE.Vector2(0.01, -0.09),
    ]);
    const hoof = new THREE.Mesh(new THREE.LatheGeometry(hoofCurve.getPoints(10), 18), hoofMat);
    hoof.position.set(0, -0.56, 0.018);
    hoof.castShadow = true;
    lower.add(hoof);

    return { upper, lower };
  };

  const legs = {
    fl: makeLeg(0.25, 0.62, true),
    fr: makeLeg(-0.25, 0.62, true),
    bl: makeLeg(0.26, -0.6, false),
    br: makeLeg(-0.26, -0.6, false),
  };

  // 4. Lush Silky Cascading 7-Ribbon Tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.28, -0.96);
  bodyPivot.add(tailPivot);

  const strandColors = mane.isRainbow
    ? [PALETTE.rosePink, PALETTE.goldBright, PALETTE.aquaPastel, PALETTE.lavender, PALETTE.cottonPink, PALETTE.mintGrass, PALETTE.skyPastel]
    : [mane.primary, mane.secondary, mane.primary, mane.secondary, mane.primary, mane.secondary, mane.primary];

  strandColors.forEach((col, i) => {
    const spreadX = (i - 3) * 0.048;
    const spreadZ = Math.abs(i - 3) * -0.035;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(spreadX * 0.7, 0.1, -0.22),
      new THREE.Vector3(spreadX * 1.4, -0.2 - (i % 3) * 0.03, -0.46 + spreadZ),
      new THREE.Vector3(spreadX * 1.3, -0.68 - (i % 2) * 0.08, -0.56 + spreadZ),
      new THREE.Vector3(spreadX * 0.5, -1.04 - (i % 3) * 0.07, -0.4 + spreadZ),
    ]);
    const tubeGeo = createTaperedTube(curve, 18, 0.11, 0.022, 10);
    const strand = new THREE.Mesh(tubeGeo, mat(col, { roughness: 0.38 }));
    strand.castShadow = true;
    tailPivot.add(strand);
  });

  if (!isFoal && horseStyle.accessoryId === 'satinBows') {
    const bow = createRibbonBow3D(tack.blanket);
    bow.position.set(0, 0.1, -0.14);
    tailPivot.add(bow);
  }

  // 5. Veined Iridescent 3D Fairy Butterfly Wings!
  let wingL: THREE.Group | null = null;
  let wingR: THREE.Group | null = null;
  if (!isFoal && horseStyle.accessoryId === 'butterflyWings') {
    wingL = createSculptedFairyWing3D(1);
    wingL.position.set(0.36, 0.34, 0.1);
    bodyPivot.add(wingL);

    wingR = createSculptedFairyWing3D(-1);
    wingR.position.set(-0.36, 0.34, 0.1);
    bodyPivot.add(wingR);
  }

  // 6. Smooth Arched Tapered Neck & Seamless Sculpted Equine Head
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.22, 0.68);
  bodyPivot.add(neckPivot);

  // Rounded-end organic neck profile blending smoothly into chest & skull (no sharp base ridge!)
  const neckCurve = new THREE.SplineCurve([
    new THREE.Vector2(0.01, -0.62),
    new THREE.Vector2(0.39, -0.44),
    new THREE.Vector2(0.3, -0.02),
    new THREE.Vector2(0.215, 0.42),
    new THREE.Vector2(0.01, 0.54),
  ]);
  const neck = new THREE.Mesh(new THREE.LatheGeometry(neckCurve.getPoints(18), 24), coatPlainMat);
  neck.position.set(0, 0.38, 0.16);
  neck.rotation.x = 0.38;
  neck.scale.set(0.88, 1.04, 1.1);
  neck.castShadow = true;
  neckPivot.add(neck);

  // Lush Cascading 10-Lock Flowing Mane!
  for (let i = 0; i < 10; i++) {
    const col = strandColors[i % strandColors.length];
    const t = i / 9;
    const baseY = 0.9 - t * 0.76;
    const baseZ = 0.21 - t * 0.3;
    const side = i % 2 === 0 ? 1 : -1;
    const lockCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, baseY, baseZ),
      new THREE.Vector3(side * 0.15, baseY - 0.03, baseZ - 0.16),
      new THREE.Vector3(side * 0.23, baseY - 0.22, baseZ - 0.3),
      new THREE.Vector3(side * 0.14, baseY - 0.42, baseZ - 0.34),
    ]);
    const lockMesh = new THREE.Mesh(
      createTaperedTube(lockCurve, 12, 0.095, 0.02, 8),
      mat(col, { roughness: 0.38 }),
    );
    lockMesh.castShadow = true;
    neckPivot.add(lockMesh);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.92, 0.42);
  neckPivot.add(headGroup);

  // Seamless sculpted equine skull + gentle forehead-to-muzzle bridge (zero sharp cylinder edge!)
  const headCurve = new THREE.SplineCurve([
    new THREE.Vector2(0.01, -0.26),
    new THREE.Vector2(0.28, -0.14),
    new THREE.Vector2(0.3, 0.05),
    new THREE.Vector2(0.23, 0.26),
    new THREE.Vector2(0.18, 0.42),
    new THREE.Vector2(0.01, 0.52),
  ]);
  const headGeo = new THREE.LatheGeometry(headCurve.getPoints(20), 24);
  headGeo.rotateX(Math.PI * 0.5 + 0.24);
  const skull = new THREE.Mesh(headGeo, coatPlainMat);
  skull.scale.set(0.88, 0.94, 1.0);
  skull.castShadow = true;
  headGroup.add(skull);

  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.195, 20, 16), muzzleMat);
  muzzle.scale.set(0.88, 0.84, 1.08);
  muzzle.position.set(0, -0.12, 0.44);
  muzzle.castShadow = true;
  headGroup.add(muzzle);

  // Cute subtle warm smiling lip arc under the velvety muzzle!
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.095, 0.012, 6, 14, Math.PI * 0.72),
    mat(PALETTE.ink, { roughness: 0.5 }),
  );
  smile.position.set(0, -0.19, 0.51);
  smile.rotation.x = Math.PI * 0.65;
  smile.rotation.z = Math.PI * 1.14;
  headGroup.add(smile);

  // Forehead white blaze / star marking
  if (horse.pattern === 'blaze' || horse.pattern === 'heart') {
    const blaze = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.048, 0.24, 6, 8),
      mat(horse.patternColor, { roughness: 0.4 }),
    );
    blaze.rotation.x = Math.PI * 0.5 + 0.35;
    blaze.position.set(0, 0.06, 0.28);
    headGroup.add(blaze);
  }

  // Cute velvety pink-plum nostrils
  const nostrilGeo = new THREE.SphereGeometry(0.03, 8, 8);
  const nostrilMat = mat(PALETTE.ink);
  for (const side of [-1, 1]) {
    const n = new THREE.Mesh(nostrilGeo, nostrilMat);
    n.position.set(side * 0.088, -0.1, 0.61);
    headGroup.add(n);
  }

  // Big glossy storybook eyes with iris, curved lash line, dual catchlights & rosy blush!
  const irisMat = mat(horse.eyeIris, { roughness: 0.16, metalness: 0.1 });
  const lashMat = mat(PALETTE.ink, { roughness: 0.4 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.084, 14, 12), eyeMat);
    eye.scale.set(0.58, 1.18, 1.02);
    eye.position.set(side * 0.225, 0.055, 0.14);
    headGroup.add(eye);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), irisMat);
    iris.scale.set(0.48, 0.94, 0.88);
    iris.position.set(side * 0.246, 0.025, 0.156);
    headGroup.add(iris);

    // Upper-left bright catchlight + secondary tiny glint
    const catch1 = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), whiteMat);
    catch1.position.set(side * 0.258, 0.095, 0.188);
    headGroup.add(catch1);

    const catch2 = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), whiteMat);
    catch2.position.set(side * 0.254, 0.015, 0.12);
    headGroup.add(catch2);

    // Subtle upper lash arch
    const lash = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.013, 6, 12, Math.PI * 0.7), lashMat);
    lash.position.set(side * 0.23, 0.09, 0.145);
    lash.rotation.y = side * Math.PI * 0.5;
    lash.rotation.z = 0.25;
    headGroup.add(lash);

    // Soft blushing cheek!
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), blushMat);
    blush.scale.set(0.4, 0.62, 1.08);
    blush.position.set(side * 0.235, -0.07, 0.2);
    headGroup.add(blush);
  }

  // Graceful curved ears with velvety pink inner ear
  const makeEar = (side: number) => {
    const g = new THREE.Group();
    g.position.set(side * 0.15, 0.25, -0.02);
    g.rotation.z = -side * 0.2;
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.28, 12), coatPlainMat);
    outer.scale.set(0.9, 1, 0.65);
    outer.position.set(0, 0.11, 0);
    outer.castShadow = true;
    g.add(outer);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.19, 10), mat(PALETTE.blushPink));
    inner.scale.set(0.85, 1, 0.5);
    inner.position.set(0, 0.1, 0.032);
    g.add(inner);
    headGroup.add(g);
    return g;
  };
  const earL = makeEar(1);
  const earR = makeEar(-1);

  // Silky swooping forelock bang curl
  const forelockCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.26, 0.08),
    new THREE.Vector3(0.06, 0.23, 0.24),
    new THREE.Vector3(0.11, 0.12, 0.31),
  ]);
  const forelock = new THREE.Mesh(
    createTaperedTube(forelockCurve, 10, 0.085, 0.022, 8),
    mat(mane.isRainbow ? PALETTE.rosePink : mane.primary, { roughness: 0.4 }),
  );
  headGroup.add(forelock);

  // Golden Bridle + curved reins leading cleanly back to the rider!
  if (showRider && !isFoal) {
    const noseband = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.02, 8, 18), bridleMat);
    noseband.position.set(0, -0.1, 0.36);
    noseband.rotation.x = 0.28;
    headGroup.add(noseband);

    const browband = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.02, 8, 18), bridleMat);
    browband.rotation.x = Math.PI * 0.36;
    browband.position.set(0, 0.15, 0.09);
    headGroup.add(browband);

    for (const side of [-1, 1]) {
      const bitRing = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.012, 6, 12), goldMat);
      bitRing.position.set(side * 0.18, -0.13, 0.42);
      bitRing.rotation.y = Math.PI * 0.5;
      headGroup.add(bitRing);

      const reinCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.18, -0.13, 0.42),
        new THREE.Vector3(side * 0.24, -0.34, -0.05),
        new THREE.Vector3(side * 0.2, -0.28, -0.78),
      ]);
      const rein = new THREE.Mesh(new THREE.TubeGeometry(reinCurve, 12, 0.014, 6, false), bridleMat);
      headGroup.add(rein);
    }
  }

  // Head Accessory (Spiraled Pearlescent 3D Unicorn Horn, Layered Flower Crown, Tiara, Bows)
  addHeadAccessory3D(
    headGroup,
    isFoal ? 'unicornHorn' : horseStyle.accessoryId,
    goldMat,
    tack.blanket,
    isFoal ? 0.65 : 1.0,
  );

  // 7. Detailed 3D Rider
  let riderPivot: THREE.Group | null = null;
  let riderCape: THREE.Mesh | null = null;
  if (showRider && !isFoal) {
    const built = createRider3D(outfit, skinColor, hairColor, goldMat, whiteMat, eyeMat, blushMat);
    riderPivot = built.group;
    riderCape = built.cape;
    riderPivot.position.set(0, 0.56, -0.04);
    bodyPivot.add(riderPivot);
  }

  if (isFoal) {
    root.scale.setScalar(0.54);
  }

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return {
    root,
    bodyPivot,
    neckPivot,
    headGroup,
    tailPivot,
    earL,
    earR,
    wingL,
    wingR,
    riderPivot,
    riderCape,
    legs,
    rainbowAura,
    dispose,
  };
}

/** Creates a pint-sized, adorable matching 3D Baby Unicorn Foal companion! */
export function createBabyFoalRig3D(
  horseStyle: HorseStyleConfig,
  riderStyle: RiderStyleConfig,
): HorseRig3D {
  return createHorseRig3D(horseStyle, riderStyle, false, true);
}

/** Smoothly animates the 3D horse (or baby foal!) & rider every frame */
export function animateHorseRig3D(rig: HorseRig3D, state: HorseAnimState3D) {
  const {
    gaitPhase,
    speed,
    airborne,
    vy,
    time,
    rainbowBoost,
    sayHiTimer = 0,
    bliss = false,
    munching = false,
  } = state;

  const isMoving = Math.abs(speed) > 0.6;
  const speedRatio = Math.min(1.4, Math.abs(speed) / 14);

  rig.rainbowAura.visible = rainbowBoost;
  if (rainbowBoost) {
    rig.rainbowAura.scale.setScalar(1 + Math.sin(time * 9) * 0.07);
  }

  const strideBob =
    isMoving && !airborne
      ? Math.abs(Math.sin(gaitPhase)) * 0.14 * speedRatio
      : Math.sin(time * 2.5) * 0.03;
  const rearLift =
    sayHiTimer > 0 && !airborne ? Math.sin((sayHiTimer / 0.75) * Math.PI) * 0.25 : 0;
  rig.bodyPivot.position.y = 1.42 + strideBob + rearLift;

  const targetPitch = airborne
    ? Math.max(-0.34, Math.min(0.28, -vy * 0.028))
    : sayHiTimer > 0
      ? -Math.sin((sayHiTimer / 0.75) * Math.PI) * 0.36
      : isMoving
        ? Math.sin(gaitPhase) * 0.06 * speedRatio
        : 0;
  rig.bodyPivot.rotation.x = targetPitch;

  const setLeg = (
    leg: { upper: THREE.Group; lower: THREE.Group },
    phaseOffset: number,
    isFront: boolean,
  ) => {
    if (airborne) {
      const rising = vy > -1;
      if (isFront) {
        leg.upper.rotation.x = rising ? -0.95 : -0.45;
        leg.lower.rotation.x = rising ? 1.25 : 0.65;
      } else {
        leg.upper.rotation.x = rising ? 0.78 : 0.35;
        leg.lower.rotation.x = rising ? 0.45 : 0.22;
      }
      return;
    }

    if (sayHiTimer > 0 && isFront) {
      const k = Math.sin((sayHiTimer / 0.75) * Math.PI);
      leg.upper.rotation.x = -0.75 * k;
      leg.lower.rotation.x = 1.05 * k;
      return;
    }

    if (!isMoving) {
      leg.upper.rotation.x = 0;
      leg.lower.rotation.x = 0;
      return;
    }

    const s = Math.sin(gaitPhase + phaseOffset);
    const c = Math.cos(gaitPhase + phaseOffset);
    const amp = Math.min(1, 0.35 + speedRatio * 0.65);
    leg.upper.rotation.x = s * (isFront ? 0.62 : 0.54) * amp;
    leg.lower.rotation.x = Math.max(0, c) * (isFront ? 0.78 : 0.48) * amp;
  };

  setLeg(rig.legs.fl, 0, true);
  setLeg(rig.legs.fr, Math.PI * 0.85, true);
  setLeg(rig.legs.bl, Math.PI * 1.15, false);
  setLeg(rig.legs.br, Math.PI * 0.25, false);

  if (munching) {
    rig.neckPivot.rotation.x = 0.22 + Math.sin(time * 15) * 0.08;
    rig.headGroup.rotation.x = Math.sin(time * 15) * 0.14;
  } else if (bliss) {
    rig.neckPivot.rotation.x = 0.08 + Math.sin(time * 3.5) * 0.05;
    rig.headGroup.rotation.z = Math.sin(time * 3) * 0.08;
  } else {
    rig.neckPivot.rotation.x = isMoving
      ? Math.sin(gaitPhase - 0.5) * 0.08
      : Math.sin(time * 2) * 0.03;
    rig.headGroup.rotation.x = 0;
    rig.headGroup.rotation.z = 0;
  }

  const earWiggle =
    bliss || sayHiTimer > 0 ? Math.sin(time * 16) * 0.16 : Math.sin(time * 2.2) * 0.04;
  rig.earL.rotation.z = -0.2 + earWiggle;
  rig.earR.rotation.z = 0.2 - earWiggle;

  rig.tailPivot.rotation.y = Math.sin(time * (isMoving ? 9.5 : 2.8)) * (isMoving ? 0.3 : 0.18);
  rig.tailPivot.rotation.x = isMoving ? 0.28 + speedRatio * 0.34 : 0.04;

  if (rig.wingL && rig.wingR) {
    const flap =
      Math.sin(time * (rainbowBoost || airborne ? 14 : 6.5)) * (airborne ? 0.58 : 0.32);
    rig.wingL.rotation.z = 0.25 + flap;
    rig.wingR.rotation.z = -0.25 - flap;
  }

  if (rig.riderPivot) {
    rig.riderPivot.position.y =
      0.56 + (isMoving && !airborne ? Math.sin(gaitPhase * 2) * 0.045 : 0);
    rig.riderPivot.rotation.x = airborne ? 0.32 : isMoving ? 0.08 * speedRatio : 0;
  }
  if (rig.riderCape) {
    rig.riderCape.rotation.x =
      0.38 + (isMoving ? 0.36 * speedRatio : 0.06) + Math.sin(time * (isMoving ? 12 : 3)) * 0.12;
  }
}

/** Tapered organic tube helper for silky flowing mane & tail locks */
function createTaperedTube(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radiusStart: number,
  radiusEnd: number,
  radialSegments: number,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const pt = curve.getPointAt(t);
    // Smooth organic swell near top, fine tapered tip
    const r = radiusStart * Math.pow(1 - t, 0.72) + radiusEnd * t;
    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      positions.push(
        pt.x + r * (cos * N.x + sin * B.x),
        pt.y + r * (cos * N.y + sin * B.y),
        pt.z + r * (cos * N.z + sin * B.z),
      );
      uvs.push(j / radialSegments, t);
    }
  }

  const ring = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ring + j;
      const b = (i + 1) * ring + j;
      const c = (i + 1) * ring + j + 1;
      const d = i * ring + j + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function addHeadAccessory3D(
  head: THREE.Group,
  accessoryId: HorseStyleConfig['accessoryId'],
  goldMat: THREE.Material,
  accentColor: string,
  scale = 1.0,
) {
  if (accessoryId === 'unicornHorn') {
    const hornGroup = new THREE.Group();
    hornGroup.position.set(0, 0.24, 0.14);
    hornGroup.rotation.x = 0.52;
    hornGroup.scale.setScalar(scale);

    // Pearlescent tapered horn core
    const core = new THREE.Mesh(
      new THREE.ConeGeometry(0.072, 0.58, 14),
      mat(PALETTE.pearl, {
        roughness: 0.2,
        metalness: 0.25,
        emissive: PALETTE.blushPink,
        emissiveIntensity: 0.22,
      }),
    );
    core.position.set(0, 0.29, 0);
    core.castShadow = true;
    hornGroup.add(core);

    // Real golden helical spiral wrap around the unicorn horn!
    const spiralPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 28; i++) {
      const t = i / 28;
      const angle = t * Math.PI * 6;
      const rad = 0.072 * (1 - t * 0.9);
      spiralPts.push(new THREE.Vector3(Math.cos(angle) * rad, t * 0.55, Math.sin(angle) * rad));
    }
    const spiral = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiralPts), 28, 0.014, 6, false),
      goldMat,
    );
    hornGroup.add(spiral);

    // Glowing star crystal at tip
    const tipStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.068, 0),
      mat(PALETTE.sparkleWhite, { emissive: PALETTE.goldBright, emissiveIntensity: 0.8 }),
    );
    tipStar.position.set(0, 0.61, 0);
    hornGroup.add(tipStar);

    head.add(hornGroup);
  } else if (accessoryId === 'flowerCrown') {
    const cols = [
      PALETTE.rosePink,
      PALETTE.goldBright,
      PALETTE.lavender,
      PALETTE.aquaPastel,
      PALETTE.cottonPink,
    ];
    cols.forEach((col, i) => {
      const angle = (i / (cols.length - 1) - 0.5) * Math.PI * 0.9;
      const fg = new THREE.Group();
      fg.position.set(Math.sin(angle) * 0.24, 0.28, Math.cos(angle) * 0.16 + 0.04);
      const petalMat = mat(col, { roughness: 0.45 });
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        const pet = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 7), petalMat);
        pet.position.set(Math.cos(pa) * 0.038, Math.sin(pa) * 0.038, 0);
        fg.add(pet);
      }
      const center = new THREE.Mesh(new THREE.SphereGeometry(0.026, 7, 7), goldMat);
      center.position.z = 0.015;
      fg.add(center);
      fg.lookAt(fg.position.x * 2, fg.position.y + 0.4, fg.position.z * 2 + 0.5);
      head.add(fg);
    });
  } else if (accessoryId === 'royalTiara') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.026, 8, 18, Math.PI), goldMat);
    band.position.set(0, 0.27, 0.1);
    band.rotation.x = -0.32;
    head.add(band);

    for (const [px, py, h] of [
      [-0.1, 0.34, 0.1],
      [0, 0.39, 0.15],
      [0.1, 0.34, 0.1],
    ]) {
      const peak = new THREE.Mesh(new THREE.ConeGeometry(0.032, h, 6), goldMat);
      peak.position.set(px, py, 0.15);
      head.add(peak);
    }

    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.068, 0),
      mat(PALETTE.rosePink, { emissive: PALETTE.rosePink, emissiveIntensity: 0.45 }),
    );
    gem.position.set(0, 0.38, 0.19);
    head.add(gem);
  } else if (accessoryId === 'satinBows') {
    const bow = createRibbonBow3D(accentColor);
    bow.position.set(0, 0.31, 0.14);
    head.add(bow);
  }
}

function createRibbonBow3D(color: string): THREE.Group {
  const g = new THREE.Group();
  const m = mat(color, { roughness: 0.4 });
  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), m);
    loop.scale.set(1.25, 0.72, 0.48);
    loop.position.set(side * 0.09, 0, 0);
    g.add(loop);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), mat(PALETTE.goldBright));
  g.add(knot);
  return g;
}

/** Sculpted translucent butterfly silhouette wings with iridescent veined texture! */
function createSculptedFairyWing3D(side: number): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.25, 0.65, 1.08, 0.92, 1.18, 0.34);
  shape.bezierCurveTo(1.22, -0.02, 0.8, -0.1, 0.56, -0.14);
  shape.bezierCurveTo(0.86, -0.26, 0.9, -0.68, 0.44, -0.68);
  shape.bezierCurveTo(0.16, -0.68, 0.04, -0.28, 0, 0);

  const geo = new THREE.ShapeGeometry(shape, 16);
  // Normalize UVs smoothly across butterfly wing bounds
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uvs[i * 2] = Math.max(0, Math.min(1, pos.getX(i) / 1.2));
    uvs[i * 2 + 1] = Math.max(0, Math.min(1, (pos.getY(i) + 0.7) / 1.6));
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

  const wingMat = mat('#FFFFFF', {
    map: getFairyWingTexture(),
    transparent: true,
    opacity: 0.86,
    emissive: PALETTE.lavender,
    emissiveIntensity: 0.25,
    side: THREE.DoubleSide,
    roughness: 0.22,
  });

  const wingMesh = new THREE.Mesh(geo, wingMat);
  wingMesh.scale.x = side;
  wingMesh.rotation.y = -side * 0.26;
  g.add(wingMesh);
  return g;
}

function createRider3D(
  outfit: ReturnType<typeof getOutfitById>,
  skinColor: string,
  hairColor: string,
  goldMat: THREE.Material,
  whiteMat: THREE.Material,
  eyeMat: THREE.Material,
  blushMat: THREE.Material,
): { group: THREE.Group; cape: THREE.Mesh | null } {
  const group = new THREE.Group();
  const topMat = mat(outfit.top, { roughness: 0.46 });
  const trimMat = mat(outfit.trim, { roughness: 0.3, metalness: 0.3 });
  const bottomMat = mat(outfit.bottom, { roughness: 0.5 });
  const bootMat = mat(outfit.boots, { roughness: 0.36 });
  const skinMat = mat(skinColor, { roughness: 0.5 });
  const hairMat = mat(hairColor, { roughness: 0.44 });

  // Riding legs & glossy tall riding boots resting near stirrups
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.28, 8, 10), bottomMat);
    leg.position.set(side * 0.34, -0.05, 0.08);
    leg.rotation.z = -side * 0.34;
    leg.rotation.x = 0.24;
    group.add(leg);

    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.064, 0.3, 10), bootMat);
    boot.position.set(side * 0.44, -0.32, 0.08);
    group.add(boot);
  }

  // Flowing layered princess/fairy skirt
  if (outfit.id === 'princess' || outfit.id === 'fairy') {
    const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.42, 18), bottomMat);
    skirt.position.set(0, 0.05, -0.04);
    skirt.castShadow = true;
    group.add(skirt);

    const ruffle = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.036, 8, 18), trimMat);
    ruffle.rotation.x = Math.PI * 0.5;
    ruffle.position.set(0, -0.14, -0.04);
    group.add(ruffle);
  }

  // Contoured torso bodice / equestrian jacket
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.175, 0.28, 10, 14), topMat);
  torso.position.set(0, 0.36, 0);
  torso.castShadow = true;
  group.add(torso);

  // Royal golden collar & heart clasp
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.028, 8, 16), trimMat);
  collar.position.set(0, 0.48, 0);
  collar.rotation.x = Math.PI * 0.5;
  group.add(collar);

  // Arms reaching gently forward to hold reins
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.26, 8, 10), topMat);
    arm.position.set(side * 0.19, 0.36, 0.16);
    arm.rotation.x = Math.PI * 0.38;
    group.add(arm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), skinMat);
    hand.position.set(side * 0.18, 0.27, 0.32);
    group.add(hand);
  }

  // Flowing Royal Cape or Rider Fairy Wings
  let cape: THREE.Mesh | null = null;
  if (outfit.hasCape) {
    const capeShape = new THREE.Shape();
    capeShape.moveTo(-0.18, 0);
    capeShape.lineTo(0.18, 0);
    capeShape.quadraticCurveTo(0.28, -0.35, 0.26, -0.62);
    capeShape.quadraticCurveTo(0, -0.7, -0.26, -0.62);
    capeShape.quadraticCurveTo(-0.28, -0.35, -0.18, 0);
    const capeGeo = new THREE.ShapeGeometry(capeShape, 12);
    cape = new THREE.Mesh(capeGeo, mat(outfit.top, { side: THREE.DoubleSide, roughness: 0.48 }));
    cape.position.set(0, 0.5, -0.18);
    cape.rotation.x = 0.45;
    cape.castShadow = true;
    group.add(cape);
  }
  if (outfit.hasWings) {
    const rwL = createSculptedFairyWing3D(1);
    rwL.scale.setScalar(0.5);
    rwL.position.set(0.12, 0.42, -0.18);
    group.add(rwL);
    const rwR = createSculptedFairyWing3D(-1);
    rwR.scale.setScalar(0.5);
    rwR.position.set(-0.12, 0.42, -0.18);
    group.add(rwR);
  }

  // Cute round head & sweeping silky ponytail
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), skinMat);
  head.position.set(0, 0.72, 0.02);
  head.castShadow = true;
  group.add(head);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.232, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hairCap.position.set(0, 0.74, 0);
  group.add(hairCap);

  const ponyCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.74, -0.18),
    new THREE.Vector3(0, 0.64, -0.3),
    new THREE.Vector3(0, 0.42, -0.34),
  ]);
  const ponytail = new THREE.Mesh(createTaperedTube(ponyCurve, 10, 0.09, 0.03, 8), hairMat);
  group.add(ponytail);

  // Cute rider face
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), eyeMat);
    eye.position.set(side * 0.075, 0.73, 0.21);
    group.add(eye);
    const catchDot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), whiteMat);
    catchDot.position.set(side * 0.068, 0.742, 0.236);
    group.add(catchDot);
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), blushMat);
    blush.scale.set(1.2, 0.7, 0.4);
    blush.position.set(side * 0.115, 0.68, 0.195);
    group.add(blush);
  }

  // Headgear
  if (outfit.headgear === 'tiara' || outfit.headgear === 'crown') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.12, 10), goldMat);
    crown.position.set(0, 0.94, 0.02);
    group.add(crown);

    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.055, 0),
      mat(outfit.headgear === 'tiara' ? PALETTE.rosePink : PALETTE.purpleBright),
    );
    gem.position.set(0, 1.0, 0.15);
    group.add(gem);
  } else if (outfit.headgear === 'helmet') {
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.245, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      bootMat,
    );
    helmet.position.set(0, 0.74, 0.02);
    group.add(helmet);
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.03, 12, 1, false, -0.7, 1.4),
      bootMat,
    );
    visor.position.set(0, 0.78, 0.14);
    group.add(visor);
  } else if (outfit.headgear === 'flowerHalo') {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.035, 8, 18), mat(PALETTE.rosePink));
    halo.position.set(0, 0.9, 0.02);
    halo.rotation.x = Math.PI * 0.46;
    group.add(halo);
  }

  return { group, cape };
}
