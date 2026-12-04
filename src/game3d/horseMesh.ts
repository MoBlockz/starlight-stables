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
  } = {},
) {
  const params: THREE.MeshStandardMaterialParameters = {
    color: new THREE.Color(color),
    roughness: opts.roughness ?? 0.56,
    metalness: opts.metalness ?? 0.05,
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

/**
 * Builds a plush, articulated 3D storybook Horse + optional 3D Rider.
 * Oriented facing +Z with hooves resting cleanly on y = 0.
 */
export function createHorseRig3D(
  horseStyle: HorseStyleConfig,
  riderStyle: RiderStyleConfig,
  showRider = true,
): HorseRig3D {
  const horse = getHorseById(horseStyle.horseId);
  const mane = getManeById(horseStyle.maneId);
  const tack = getTackById(horseStyle.tackId);
  const outfit = getOutfitById(riderStyle.outfitId);
  const skinColor = getSkinById(riderStyle.skinId);
  const hairColor = getHairById(riderStyle.hairId);

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 1.38, 0);
  root.add(bodyPivot);

  const coatMat = mat(horse.coat, { roughness: 0.52 });
  const shadeMat = mat(horse.coatShade, { roughness: 0.58 });
  const muzzleMat = mat(horse.muzzle, { roughness: 0.5 });
  const hoofMat = mat(horse.hoof, { roughness: 0.4, metalness: 0.1 });
  const sockMat = horse.pattern === 'sock' ? mat(horse.patternColor, { roughness: 0.5 }) : coatMat;
  const eyeMat = mat(PALETTE.eyeDark, { roughness: 0.12, metalness: 0.15 });
  const whiteMat = mat(PALETTE.sparkleWhite, { roughness: 0.25, emissive: PALETTE.sparkleWhite, emissiveIntensity: 0.15 });
  const blushMat = mat(PALETTE.blush, { roughness: 0.7, transparent: true, opacity: 0.72 });
  const goldMat = mat(PALETTE.goldBright, { roughness: 0.28, metalness: 0.35, emissive: PALETTE.gold, emissiveIntensity: 0.12 });
  const blanketMat = mat(tack.blanket, { roughness: 0.65 });
  const trimMat = mat(tack.blanketTrim, { roughness: 0.35, metalness: 0.25 });
  const saddleMat = mat(tack.saddle, { roughness: 0.48 });
  const bridleMat = mat(tack.bridle, { roughness: 0.3, metalness: 0.3 });

  // Soft magical aura sphere (shown during Rainbow Gallop!)
  const rainbowAura = new THREE.Mesh(
    new THREE.SphereGeometry(1.75, 18, 14),
    mat(PALETTE.goldBright, {
      transparent: true,
      opacity: 0.22,
      emissive: PALETTE.rosePink,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    }),
  );
  rainbowAura.position.set(0, 0.2, 0.1);
  rainbowAura.visible = false;
  bodyPivot.add(rainbowAura);

  // 1. Plush Rounded Torso (capsule rotated along Z + soft chest & rump)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.49, 1.02, 10, 18), coatMat);
  torso.rotation.x = Math.PI * 0.5;
  torso.scale.set(0.95, 1.0, 1.04);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Cute coat markings (dapples, heart, pinto, stars)
  addCoatMarkings3D(bodyPivot, horse.pattern, horse.patternColor);

  // 2. Saddle Blanket & Golden Trim Bands + Sculpted Saddle
  const blanket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.525, 0.53, 0.88, 18, 1, false, -Math.PI * 0.64, Math.PI * 1.28),
    blanketMat,
  );
  blanket.rotation.x = Math.PI * 0.5;
  blanket.rotation.y = Math.PI;
  blanket.position.set(0, 0.03, -0.05);
  blanket.castShadow = true;
  bodyPivot.add(blanket);

  for (const trimZ of [-0.46, 0.36]) {
    const trimBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.535, 0.535, 0.08, 18, 1, false, -Math.PI * 0.64, Math.PI * 1.28),
      trimMat,
    );
    trimBand.rotation.x = Math.PI * 0.5;
    trimBand.rotation.y = Math.PI;
    trimBand.position.set(0, 0.03, trimZ);
    bodyPivot.add(trimBand);
  }

  if (showRider) {
    const saddleSeat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.62), saddleMat);
    saddleSeat.position.set(0, 0.48, -0.04);
    saddleSeat.castShadow = true;
    bodyPivot.add(saddleSeat);

    const cantle = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), saddleMat);
    cantle.scale.set(1.25, 0.72, 0.55);
    cantle.position.set(0, 0.58, -0.32);
    bodyPivot.add(cantle);

    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), saddleMat);
    pommel.scale.set(1.15, 0.72, 0.6);
    pommel.position.set(0, 0.57, 0.24);
    bodyPivot.add(pommel);
  }

  // 3. Four Articulated Legs
  const makeLeg = (lx: number, lz: number, isFront: boolean) => {
    const upper = new THREE.Group();
    upper.position.set(lx, -0.22, lz);
    bodyPivot.add(upper);

    const upperMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.44, 6, 12), isFront ? coatMat : shadeMat);
    upperMesh.position.set(0, -0.28, 0);
    upperMesh.castShadow = true;
    upper.add(upperMesh);

    const lower = new THREE.Group();
    lower.position.set(0, -0.56, 0);
    upper.add(lower);

    const lowerMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 6, 12), sockMat);
    lowerMesh.position.set(0, -0.24, 0);
    lowerMesh.castShadow = true;
    lower.add(lowerMesh);

    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, 0.18, 12), hoofMat);
    hoof.position.set(0, -0.52, 0.02);
    hoof.castShadow = true;
    lower.add(hoof);

    return { upper, lower };
  };

  const legs = {
    fl: makeLeg(0.27, 0.62, true),
    fr: makeLeg(-0.27, 0.62, true),
    bl: makeLeg(0.27, -0.62, false),
    br: makeLeg(-0.27, -0.62, false),
  };

  // 4. Flowing Animated 3D Tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.24, -0.95);
  bodyPivot.add(tailPivot);

  const tailColors = mane.isRainbow
    ? [PALETTE.rosePink, PALETTE.goldBright, PALETTE.aquaPastel, PALETTE.lavender]
    : [mane.primary, mane.secondary, mane.primary, mane.secondary];

  tailColors.forEach((col, i) => {
    const seg = new THREE.Mesh(
      new THREE.SphereGeometry(0.23 - i * 0.032, 10, 10),
      mat(col, { roughness: 0.5 }),
    );
    seg.scale.set(0.85, 1.35, 1.0);
    seg.position.set(0, -0.18 - i * 0.24, -0.18 - i * 0.14);
    seg.castShadow = true;
    tailPivot.add(seg);
  });

  if (horseStyle.accessoryId === 'satinBows') {
    const bow = createRibbonBow3D(tack.blanket);
    bow.position.set(0, 0.05, -0.1);
    tailPivot.add(bow);
  }

  // 5. Optional Articulated 3D Fairy Butterfly Wings!
  let wingL: THREE.Group | null = null;
  let wingR: THREE.Group | null = null;
  if (horseStyle.accessoryId === 'butterflyWings') {
    wingL = createFairyWing3D(1);
    wingL.position.set(0.36, 0.34, 0.06);
    bodyPivot.add(wingL);

    wingR = createFairyWing3D(-1);
    wingR.position.set(-0.36, 0.34, 0.06);
    bodyPivot.add(wingR);
  }

  // 6. Graceful Arched Neck & Expressive Cute 3D Head
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.26, 0.76);
  bodyPivot.add(neckPivot);

  const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.66, 8, 14), coatMat);
  neck.position.set(0, 0.44, 0.2);
  neck.rotation.x = 0.36;
  neck.castShadow = true;
  neckPivot.add(neck);

  // Flowing 3D Neck Mane tufts along crest
  tailColors.forEach((col, i) => {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(0.18 - i * 0.015, 10, 10),
      mat(col, { roughness: 0.48 }),
    );
    puff.scale.set(0.7, 1.15, 1.1);
    puff.position.set(0, 0.78 - i * 0.2, 0.1 - i * 0.09);
    puff.castShadow = true;
    neckPivot.add(puff);
  });

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.92, 0.44);
  neckPivot.add(headGroup);

  // Rounded storybook skull
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), coatMat);
  skull.scale.set(0.92, 0.94, 1.08);
  skull.castShadow = true;
  headGroup.add(skull);

  // Soft velvety muzzle
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), muzzleMat);
  muzzle.scale.set(0.92, 0.84, 1.12);
  muzzle.position.set(0, -0.09, 0.33);
  muzzle.castShadow = true;
  headGroup.add(muzzle);

  // Cute nostrils
  const nostrilGeo = new THREE.SphereGeometry(0.032, 8, 8);
  const nostrilMat = mat(PALETTE.ink);
  for (const side of [-1, 1]) {
    const n = new THREE.Mesh(nostrilGeo, nostrilMat);
    n.position.set(side * 0.1, -0.06, 0.56);
    headGroup.add(n);
  }

  // Big glossy sparkling eyes + upper-left white catchlights + rosy pink cheeks!
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), eyeMat);
    eye.scale.set(0.65, 1.15, 1.0);
    eye.position.set(side * 0.25, 0.05, 0.14);
    headGroup.add(eye);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), mat(horse.eyeIris, { roughness: 0.2 }));
    iris.scale.set(0.55, 0.9, 0.85);
    iris.position.set(side * 0.275, 0.02, 0.155);
    headGroup.add(iris);

    const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), whiteMat);
    catchlight.position.set(side * 0.285, 0.09, 0.185);
    headGroup.add(catchlight);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), blushMat);
    blush.scale.set(0.45, 0.65, 1.05);
    blush.position.set(side * 0.26, -0.08, 0.18);
    headGroup.add(blush);
  }

  // Cute expressive 3D ears
  const makeEar = (side: number) => {
    const g = new THREE.Group();
    g.position.set(side * 0.17, 0.27, -0.02);
    g.rotation.z = -side * 0.22;
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 10), coatMat);
    outer.position.set(0, 0.1, 0);
    outer.castShadow = true;
    g.add(outer);

    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.17, 8), mat(PALETTE.blushPink));
    inner.position.set(0, 0.09, 0.03);
    g.add(inner);
    headGroup.add(g);
    return g;
  };
  const earL = makeEar(1);
  const earR = makeEar(-1);

  // Cute forelock curl
  const forelock = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 10),
    mat(mane.isRainbow ? PALETTE.rosePink : mane.primary, { roughness: 0.45 }),
  );
  forelock.scale.set(1.15, 0.72, 1.25);
  forelock.position.set(0, 0.24, 0.16);
  headGroup.add(forelock);

  // Golden Bridle straps when saddled
  if (showRider) {
    const noseband = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.022, 8, 16), bridleMat);
    noseband.position.set(0, -0.08, 0.28);
    headGroup.add(noseband);

    const browband = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.022, 8, 16), bridleMat);
    browband.rotation.x = Math.PI * 0.35;
    browband.position.set(0, 0.16, 0.08);
    headGroup.add(browband);
  }

  // Head Accessory (3D Unicorn Horn, Flower Crown, Royal Tiara, Satin Bows!)
  addHeadAccessory3D(headGroup, horseStyle.accessoryId, goldMat, tack.blanket);

  // 7. Cute Articulated 3D Rider!
  let riderPivot: THREE.Group | null = null;
  let riderCape: THREE.Mesh | null = null;
  if (showRider) {
    const built = createRider3D(outfit, skinColor, hairColor, goldMat, whiteMat, eyeMat, blushMat);
    riderPivot = built.group;
    riderCape = built.cape;
    riderPivot.position.set(0, 0.56, -0.05);
    bodyPivot.add(riderPivot);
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

/** Smoothly animates the 3D horse & rider every frame */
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

  // Rainbow Gallop aura shimmer
  rig.rainbowAura.visible = rainbowBoost;
  if (rainbowBoost) {
    const pulse = 1 + Math.sin(time * 9) * 0.07;
    rig.rainbowAura.scale.setScalar(pulse);
  }

  // Body bob & joyful jump/rear pitch
  const strideBob = isMoving && !airborne ? Math.abs(Math.sin(gaitPhase)) * 0.14 * speedRatio : Math.sin(time * 2.5) * 0.03;
  const rearLift = sayHiTimer > 0 && !airborne ? Math.sin((sayHiTimer / 0.75) * Math.PI) * 0.25 : 0;
  rig.bodyPivot.position.y = 1.38 + strideBob + rearLift;

  const targetPitch = airborne
    ? Math.max(-0.34, Math.min(0.28, -vy * 0.028))
    : sayHiTimer > 0
      ? -Math.sin((sayHiTimer / 0.75) * Math.PI) * 0.36
      : isMoving
        ? Math.sin(gaitPhase) * 0.06 * speedRatio
        : 0;
  rig.bodyPivot.rotation.x = targetPitch;

  // Articulated 4-leg stride & graceful jump tuck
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
    leg.lower.rotation.x = Math.max(0, c) * (isFront ? 0.75 : 0.48) * amp;
  };

  setLeg(rig.legs.fl, 0, true);
  setLeg(rig.legs.fr, Math.PI * 0.85, true);
  setLeg(rig.legs.bl, Math.PI * 1.15, false);
  setLeg(rig.legs.br, Math.PI * 0.25, false);

  // Expressive head nod, munching, ear wiggles & tail swish
  if (munching) {
    rig.neckPivot.rotation.x = 0.22 + Math.sin(time * 15) * 0.08;
    rig.headGroup.rotation.x = Math.sin(time * 15) * 0.14;
  } else if (bliss) {
    rig.neckPivot.rotation.x = 0.08 + Math.sin(time * 3.5) * 0.05;
    rig.headGroup.rotation.z = Math.sin(time * 3) * 0.08;
  } else {
    rig.neckPivot.rotation.x = isMoving ? Math.sin(gaitPhase - 0.5) * 0.08 : Math.sin(time * 2) * 0.03;
    rig.headGroup.rotation.x = 0;
    rig.headGroup.rotation.z = 0;
  }

  const earWiggle = bliss || sayHiTimer > 0 ? Math.sin(time * 16) * 0.16 : Math.sin(time * 2.2) * 0.04;
  rig.earL.rotation.z = -0.22 + earWiggle;
  rig.earR.rotation.z = 0.22 - earWiggle;

  rig.tailPivot.rotation.y = Math.sin(time * (isMoving ? 9 : 2.8)) * (isMoving ? 0.28 : 0.18);
  rig.tailPivot.rotation.x = isMoving ? 0.25 + speedRatio * 0.3 : 0.05;

  // Animated 3D Fairy Butterfly Wings!
  if (rig.wingL && rig.wingR) {
    const flap = Math.sin(time * (rainbowBoost || airborne ? 14 : 6.5)) * (airborne ? 0.55 : 0.32);
    rig.wingL.rotation.z = 0.35 + flap;
    rig.wingR.rotation.z = -0.35 - flap;
  }

  // Animated 3D Rider bounce, two-point jump lean & cape flutter!
  if (rig.riderPivot) {
    rig.riderPivot.position.y = 0.56 + (isMoving && !airborne ? Math.sin(gaitPhase * 2) * 0.045 : 0);
    rig.riderPivot.rotation.x = airborne ? 0.32 : isMoving ? 0.08 * speedRatio : 0;
  }
  if (rig.riderCape) {
    rig.riderCape.rotation.x = 0.38 + (isMoving ? 0.35 * speedRatio : 0.06) + Math.sin(time * (isMoving ? 12 : 3)) * 0.12;
  }
}

function addCoatMarkings3D(parent: THREE.Group, pattern: string, color: string) {
  const m = mat(color, { roughness: 0.55 });
  if (pattern === 'dapple') {
    const spots: [number, number, number, number][] = [
      [0.44, 0.1, -0.32, 0.13],
      [-0.44, 0.1, -0.32, 0.13],
      [0.45, -0.05, -0.1, 0.1],
      [-0.45, -0.05, -0.1, 0.1],
      [0.42, 0.12, 0.28, 0.11],
      [-0.42, 0.12, 0.28, 0.11],
    ];
    for (const [x, y, z, r] of spots) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), m);
      s.scale.set(0.35, 1, 1);
      s.position.set(x, y, z);
      parent.add(s);
    }
  } else if (pattern === 'pinto') {
    for (const side of [-1, 1]) {
      const patch = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), m);
      patch.scale.set(0.35, 0.9, 1.2);
      patch.position.set(side * 0.43, 0.04, -0.32);
      parent.add(patch);
    }
  } else if (pattern === 'starry' || pattern === 'heart') {
    const gemMat = mat(color, { roughness: 0.3, emissive: color, emissiveIntensity: 0.2 });
    for (const side of [-1, 1]) {
      const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), gemMat);
      badge.scale.set(0.35, 1, 1);
      badge.position.set(side * 0.46, 0.08, -0.45);
      parent.add(badge);
    }
  }
}

function addHeadAccessory3D(
  head: THREE.Group,
  accessoryId: HorseStyleConfig['accessoryId'],
  goldMat: THREE.Material,
  accentColor: string,
) {
  if (accessoryId === 'unicornHorn') {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.56, 12), goldMat);
    horn.position.set(0, 0.43, 0.24);
    horn.rotation.x = 0.48;
    horn.castShadow = true;
    head.add(horn);

    const tipStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.075, 0),
      mat(PALETTE.sparkleWhite, { emissive: PALETTE.goldBright, emissiveIntensity: 0.7 }),
    );
    tipStar.position.set(0, 0.69, 0.38);
    head.add(tipStar);
  } else if (accessoryId === 'flowerCrown') {
    const cols = [PALETTE.rosePink, PALETTE.goldBright, PALETTE.lavender, PALETTE.aquaPastel, PALETTE.cottonPink];
    cols.forEach((col, i) => {
      const angle = (i / (cols.length - 1) - 0.5) * Math.PI * 0.9;
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), mat(col));
      flower.position.set(Math.sin(angle) * 0.26, 0.3, Math.cos(angle) * 0.16 + 0.05);
      head.add(flower);
    });
  } else if (accessoryId === 'royalTiara') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.028, 8, 16, Math.PI), goldMat);
    band.position.set(0, 0.28, 0.1);
    band.rotation.x = -0.3;
    head.add(band);

    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.075, 0),
      mat(PALETTE.rosePink, { emissive: PALETTE.rosePink, emissiveIntensity: 0.35 }),
    );
    gem.position.set(0, 0.44, 0.17);
    head.add(gem);
  } else if (accessoryId === 'satinBows') {
    const bow = createRibbonBow3D(accentColor);
    bow.position.set(0, 0.33, 0.14);
    head.add(bow);
  }
}

function createRibbonBow3D(color: string): THREE.Group {
  const g = new THREE.Group();
  const m = mat(color, { roughness: 0.45 });
  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), m);
    loop.scale.set(1.2, 0.7, 0.5);
    loop.position.set(side * 0.09, 0, 0);
    g.add(loop);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), mat(PALETTE.goldBright));
  g.add(knot);
  return g;
}

function createFairyWing3D(side: number): THREE.Group {
  const g = new THREE.Group();
  const wingMat = mat(PALETTE.aquaPastel, {
    transparent: true,
    opacity: 0.78,
    emissive: PALETTE.lavender,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
  });

  const upper = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), wingMat);
  upper.scale.set(1.45, 0.92, 0.12);
  upper.position.set(side * 0.56, 0.24, -0.05);
  upper.rotation.y = -side * 0.32;
  upper.rotation.z = side * 0.25;
  g.add(upper);

  const lower = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), mat(PALETTE.blushPink, {
    transparent: true,
    opacity: 0.76,
    emissive: PALETTE.rosePink,
    emissiveIntensity: 0.25,
  }));
  lower.scale.set(1.2, 0.85, 0.12);
  lower.position.set(side * 0.44, -0.14, -0.18);
  lower.rotation.y = -side * 0.28;
  g.add(lower);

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
  const topMat = mat(outfit.top, { roughness: 0.5 });
  const trimMat = mat(outfit.trim, { roughness: 0.35, metalness: 0.25 });
  const bottomMat = mat(outfit.bottom, { roughness: 0.55 });
  const bootMat = mat(outfit.boots, { roughness: 0.45 });
  const skinMat = mat(skinColor, { roughness: 0.55 });
  const hairMat = mat(hairColor, { roughness: 0.5 });

  // Seated riding legs & boots hugging the saddle
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 6, 8), bottomMat);
    leg.position.set(side * 0.32, -0.05, 0.08);
    leg.rotation.z = -side * 0.35;
    leg.rotation.x = 0.25;
    group.add(leg);

    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.22, 6, 8), bootMat);
    boot.position.set(side * 0.39, -0.27, 0.1);
    group.add(boot);
  }

  // Flowing skirt for Princess / Fairy outfits
  if (outfit.id === 'princess' || outfit.id === 'fairy') {
    const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.38, 14), bottomMat);
    skirt.position.set(0, 0.06, -0.04);
    skirt.castShadow = true;
    group.add(skirt);
  }

  // Torso tunic/bodice
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.28, 8, 12), topMat);
  torso.position.set(0, 0.36, 0);
  torso.castShadow = true;
  group.add(torso);

  // Royal golden sash / collar trim
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.032, 6, 14), trimMat);
  sash.position.set(0, 0.47, 0);
  sash.rotation.x = Math.PI * 0.5;
  group.add(sash);

  // Arms reaching forward to hold reins
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.26, 6, 8), topMat);
    arm.position.set(side * 0.19, 0.36, 0.16);
    arm.rotation.x = Math.PI * 0.38;
    group.add(arm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
    hand.position.set(side * 0.17, 0.28, 0.32);
    group.add(hand);
  }

  // Flowing Royal Cape or Rider Fairy Wings
  let cape: THREE.Mesh | null = null;
  if (outfit.hasCape) {
    cape = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.05), topMat);
    cape.position.set(0, 0.32, -0.26);
    cape.rotation.x = 0.45;
    cape.castShadow = true;
    group.add(cape);
  }
  if (outfit.hasWings) {
    const rwL = createFairyWing3D(1);
    rwL.scale.setScalar(0.55);
    rwL.position.set(0.12, 0.42, -0.18);
    group.add(rwL);
    const rwR = createFairyWing3D(-1);
    rwR.scale.setScalar(0.55);
    rwR.position.set(-0.12, 0.42, -0.18);
    group.add(rwR);
  }

  // Cute round head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), skinMat);
  head.position.set(0, 0.72, 0.02);
  head.castShadow = true;
  group.add(head);

  // Hair cap & flowing back ponytail
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hairCap.position.set(0, 0.74, 0);
  group.add(hairCap);

  const ponytail = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.24, 6, 10), hairMat);
  ponytail.position.set(0, 0.62, -0.22);
  ponytail.rotation.x = 0.45;
  group.add(ponytail);

  // Cute rider face (eyes + catchlights + blush)
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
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

  // Headgear (Tiara, Royal Crown, Riding Helmet, Flower Halo)
  if (outfit.headgear === 'tiara' || outfit.headgear === 'crown') {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.12, 8), goldMat);
    crown.position.set(0, 0.94, 0.02);
    group.add(crown);

    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.055, 0),
      mat(outfit.headgear === 'tiara' ? PALETTE.rosePink : PALETTE.purpleBright),
    );
    gem.position.set(0, 1.0, 0.15);
    group.add(gem);
  } else if (outfit.headgear === 'helmet') {
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.245, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), bootMat);
    helmet.position.set(0, 0.74, 0.02);
    group.add(helmet);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 12, 1, false, -0.7, 1.4), bootMat);
    visor.position.set(0, 0.78, 0.14);
    group.add(visor);
  } else if (outfit.headgear === 'flowerHalo') {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.035, 8, 16), mat(PALETTE.rosePink));
    halo.position.set(0, 0.9, 0.02);
    halo.rotation.x = Math.PI * 0.46;
    group.add(halo);
  }

  return { group, cape };
}
