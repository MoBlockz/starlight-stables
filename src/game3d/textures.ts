import * as THREE from 'three';
import type { BiomeDefinition } from '../game/catalog';
import { PALETTE } from '../game/palette';
import { createRng, hashString } from '../game/prng';

/**
 * Procedural Stylized Storybook PBR Texture Generator.
 * Paints rich, crisp, tileable CanvasTextures (albedo + bump maps) in memory so
 * every 3D surface looks like a painted storybook game — with zero external
 * image dependencies that could fail offline on iPad!
 */

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  key: string,
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Lush painted meadow / snow / sand ground texture with soft clover & pastel flower flecks */
export function getGroundTexture(biome: BiomeDefinition, repeat = 26): THREE.CanvasTexture {
  const key = `ground-${biome.id}-${repeat}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const rng = createRng(hashString(key));

  ctx.fillStyle = biome.groundTop;
  ctx.fillRect(0, 0, size, size);

  // Soft painterly patches
  for (let i = 0; i < 65; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 14 + rng() * 34;
    ctx.fillStyle = i % 2 === 0 ? biome.groundMain : biome.hillNear;
    ctx.globalAlpha = 0.22 + rng() * 0.16;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Painted grass tufts / snow sparkles / desert ripples
  ctx.globalAlpha = 0.45;
  for (let i = 0; i < 160; i++) {
    const x = rng() * size;
    const y = rng() * size;
    if (biome.id === 'snow') {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(x, y, 1.5 + rng() * 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (biome.id === 'sunset') {
      ctx.strokeStyle = biome.pathColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 12, y - 3, x + 24, y);
      ctx.stroke();
    } else {
      ctx.strokeStyle = i % 3 === 0 ? biome.hillMid : '#58B67F';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y + 7);
      ctx.quadraticCurveTo(x - 2, y, x - 4 + rng() * 8, y - 3);
      ctx.stroke();
    }
  }

  // Tiny scattered pastel blossoms on grass biomes
  if (biome.id !== 'sunset') {
    ctx.globalAlpha = 0.85;
    const petals =
      biome.id === 'snow'
        ? ['#FFFFFF', PALETTE.aquaPastel, PALETTE.lavenderSoft]
        : [PALETTE.blushPink, PALETTE.butterYellow, PALETTE.lavenderSoft, PALETTE.pearl];
    for (let i = 0; i < 28; i++) {
      const x = rng() * size;
      const y = rng() * size;
      ctx.fillStyle = petals[i % petals.length];
      ctx.beginPath();
      ctx.arc(x, y, 2.2 + rng() * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  return finalizeTexture(key, canvas, repeat, repeat);
}

/** Sunlit groomed equestrian dirt/petal track texture with subtle lane borders & hoof texture */
export function getTrackTexture(biome: BiomeDefinition, lengthRepeat = 36): THREE.CanvasTexture {
  const key = `track-${biome.id}-${lengthRepeat}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 256;
  const h = 256;
  const [canvas, ctx] = makeCanvas(w, h);
  const rng = createRng(hashString(key));

  // Cross-track gradient (warm shaded curb edges, bright sunlit center lane)
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, biome.pathEdge);
  grad.addColorStop(0.11, biome.pathColor);
  grad.addColorStop(0.5, '#FFF8EE');
  grad.addColorStop(0.89, biome.pathColor);
  grad.addColorStop(1, biome.pathEdge);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle pastel border pinstripe on left & right edge of track
  ctx.fillStyle = biome.accentColor;
  ctx.globalAlpha = 0.28;
  ctx.fillRect(10, 0, 5, h);
  ctx.fillRect(w - 15, 0, 5, h);

  // Soft groomed sand streaks along track direction
  for (let i = 0; i < 90; i++) {
    const x = 18 + rng() * (w - 36);
    const y = rng() * h;
    ctx.strokeStyle = i % 2 === 0 ? biome.pathEdge : '#FFFFFF';
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 1.5 + rng() * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + 18 + rng() * 22);
    ctx.stroke();
  }

  // Cute faint crescent hoofprint impressions along the riding lanes!
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = biome.pathEdge;
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 16; i++) {
    const laneX = i % 2 === 0 ? w * 0.36 + (rng() - 0.5) * 20 : w * 0.64 + (rng() - 0.5) * 20;
    const py = (i / 16) * h;
    ctx.beginPath();
    ctx.arc(laneX, py, 4.5, Math.PI * 0.9, Math.PI * 2.1);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  return finalizeTexture(key, canvas, 1, lengthRepeat);
}

/** Carved lilac-pearl fairytale castle stone block texture */
export function getCastleStoneTexture(baseColor: string): THREE.CanvasTexture {
  const key = `castle-stone-${baseColor}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const rng = createRng(hashString(key));

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const bh = size / rows;
  const bw = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : bw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const bx = c * bw + offset;
      const by = r * bh;
      // Gentle block variation
      ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(143,125,178,0.14)';
      ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
      // Soft top highlight bevel
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(bx + 2, by + 2, bw - 4, 3);
      // Soft lilac mortar outline
      ctx.strokeStyle = 'rgba(143, 125, 178, 0.36)';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
    }
  }

  // Subtle gold sparkle specks (Unicorn Kingdom signature!)
  ctx.fillStyle = 'rgba(255, 229, 127, 0.55)';
  for (let i = 0; i < 18; i++) {
    ctx.fillRect(rng() * size, rng() * size, 3, 3);
  }

  return finalizeTexture(key, canvas, 2, 2);
}

/** Scalloped fairytale castle roof shingle texture */
export function getRoofShingleTexture(roofColor: string): THREE.CanvasTexture {
  const key = `roof-${roofColor}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 128;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.fillStyle = roofColor;
  ctx.fillRect(0, 0, size, size);

  const rows = 6;
  const cols = 4;
  const rh = size / rows;
  const rw = size / cols;

  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 0 ? 0 : rw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const cx = c * rw + off + rw * 0.5;
      const cy = r * rh;
      ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(59,38,79,0.12)';
      ctx.beginPath();
      ctx.arc(cx, cy, rw * 0.52, 0, Math.PI);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, rw * 0.5, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }
  }

  return finalizeTexture(key, canvas, 3, 2);
}

/** Cozy pastel cherry-wood plank texture for the Royal Stable & Wooden Bridges */
export function getWoodPlankTexture(baseColor: string): THREE.CanvasTexture {
  const key = `wood-${baseColor}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const rng = createRng(hashString(key));
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  const planks = 6;
  const ph = size / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * ph;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(123,93,134,0.1)';
    ctx.fillRect(0, y, size, ph - 2);
    // Soft wood grain streaks
    ctx.strokeStyle = 'rgba(123,93,134,0.14)';
    ctx.lineWidth = 1.5;
    for (let g = 0; g < 5; g++) {
      const gy = y + 6 + rng() * (ph - 12);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(size * 0.33, gy + (rng() - 0.5) * 6, size * 0.66, gy + (rng() - 0.5) * 6, size, gy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(91,44,142,0.25)';
    ctx.fillRect(0, y + ph - 2, size, 2);
  }

  return finalizeTexture(key, canvas, 2, 2);
}

/** Shimmering storybook water texture with soft sunlit caustic ripples */
export function getWaterTexture(): THREE.CanvasTexture {
  const key = 'water-caustics';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const rng = createRng(4242);

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#85D8FF');
  grad.addColorStop(0.5, PALETTE.aquaPastel);
  grad.addColorStop(1, '#B3D9FF');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255,255,255,0.52)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 24; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 18 + rng() * 24;
    const ry = 8 + rng() * 12;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    ctx.stroke();
  }

  return finalizeTexture(key, canvas, 3, 3);
}

/** Quilted royal saddle blanket texture with embroidered gold border & un-stretched stars */
export function getSaddleBlanketTexture(blanketColor: string, trimColor: string): THREE.CanvasTexture {
  const key = `blanket-v2-${blanketColor}-${trimColor}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 256;
  const [canvas, ctx] = makeCanvas(w, h);
  ctx.fillStyle = blanketColor;
  ctx.fillRect(0, 0, w, h);

  // Subtle velvet sheen gradient
  const sheen = ctx.createLinearGradient(0, 0, 0, h);
  sheen.addColorStop(0, 'rgba(255,255,255,0.14)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(45,27,64,0.16)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Fine diagonal quilted diamond stitching
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 2;
  const step = 28;
  for (let i = -h; i < w + h; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h, h);
    ctx.moveTo(i + h, 0);
    ctx.lineTo(i, h);
    ctx.stroke();
  }

  // Ornate double golden border trim (clean, well-proportioned!)
  ctx.fillStyle = trimColor;
  ctx.fillRect(0, 12, w, 10);
  ctx.fillRect(0, h - 22, w, 10);
  ctx.fillRect(14, 0, 10, h);
  ctx.fillRect(w - 24, 0, 10, h);

  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillRect(0, 25, w, 3);
  ctx.fillRect(0, h - 28, w, 3);

  // Crisp symmetric embroidered stars on both sides of the saddle pad
  const drawEmbroideredStar = (cx: number, cy: number, outerR: number) => {
    ctx.fillStyle = trimColor;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : outerR * 0.44;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  };

  drawEmbroideredStar(w * 0.22, h * 0.52, 22);
  drawEmbroideredStar(w * 0.78, h * 0.52, 22);
  drawEmbroideredStar(w * 0.22, h * 0.26, 9);
  drawEmbroideredStar(w * 0.78, h * 0.26, 9);

  return finalizeTexture(key, canvas, 1, 1);
}

/** Golden woven straw texture for cozy barn hay bales (with rose-pink twine bands!) */
export function getStrawHayTexture(): THREE.CanvasTexture {
  const key = 'straw-hay-v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const rng = createRng(9911);

  ctx.fillStyle = '#F5D57A';
  ctx.fillRect(0, 0, size, size);

  // Layered criss-crossing golden straw stalks
  const cols = ['#FFE89E', '#E8BD5A', '#F9DF8B', '#D9A744', '#FFF2BF'];
  for (let i = 0; i < 260; i++) {
    ctx.strokeStyle = cols[i % cols.length];
    ctx.lineWidth = 2 + rng() * 3.5;
    const x = rng() * size;
    const y = rng() * size;
    const len = 24 + rng() * 48;
    const angle = (rng() - 0.5) * 0.35;
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(angle) * len * 0.5, y - Math.sin(angle) * len * 0.5);
    ctx.lineTo(x + Math.cos(angle) * len * 0.5, y + Math.sin(angle) * len * 0.5);
    ctx.stroke();
  }

  // Twin cute pastel rose-pink bale twine ribbons!
  for (const rx of [size * 0.26, size * 0.74]) {
    ctx.fillStyle = PALETTE.rosePink;
    ctx.fillRect(rx - 5, 0, 10, size);
    ctx.fillStyle = PALETTE.blushPink;
    ctx.fillRect(rx - 2, 0, 3, size);
  }

  return finalizeTexture(key, canvas, 1, 1);
}

/** Ornate woven royal barn aisle tapestry rug texture */
export function getTapestryRugTexture(): THREE.CanvasTexture {
  const key = 'tapestry-rug-v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 256;
  const h = 512;
  const [canvas, ctx] = makeCanvas(w, h);

  ctx.fillStyle = '#B88CF2';
  ctx.fillRect(0, 0, w, h);

  // Soft woven linen crosshatch
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y < h; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Rose-pink inner frame + royal gold filigree border
  ctx.strokeStyle = PALETTE.goldBright;
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  ctx.strokeStyle = PALETTE.rosePink;
  ctx.lineWidth = 6;
  ctx.strokeRect(26, 26, w - 52, h - 52);

  ctx.fillStyle = 'rgba(252, 248, 255, 0.22)';
  ctx.fillRect(34, 34, w - 68, h - 68);

  // Repeating ornamental diamond medallions down center of runner
  for (let cy = 88; cy <= h - 88; cy += 112) {
    ctx.fillStyle = 'rgba(242, 121, 184, 0.45)';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, cy - 36);
    ctx.lineTo(w * 0.5 + 42, cy);
    ctx.lineTo(w * 0.5, cy + 36);
    ctx.lineTo(w * 0.5 - 42, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PALETTE.goldBright;
    ctx.beginPath();
    ctx.arc(w * 0.5, cy, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(key, canvas, 1, 1);
}

/** Soft pearl & lilac marble checkerboard floor for the Dress-Up Salon */
export function getMarbleParquetTexture(): THREE.CanvasTexture {
  const key = 'marble-parquet-v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const rng = createRng(7731);
  const half = size / 2;

  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#FCF8FF' : '#EAE0FA';
      ctx.fillRect(c * half, r * half, half, half);
      // Soft marble veining
      ctx.strokeStyle = 'rgba(161, 106, 232, 0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c * half, r * half + rng() * half);
      ctx.quadraticCurveTo(
        c * half + half * 0.5,
        r * half + rng() * half,
        (c + 1) * half,
        r * half + rng() * half,
      );
      ctx.stroke();
    }
  }

  // Delicate gold corner diamond inlays
  ctx.fillStyle = PALETTE.goldBright;
  for (const [x, y] of [
    [half, half],
    [0, 0],
    [size, 0],
    [0, size],
    [size, size],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x, y - 9);
    ctx.lineTo(x + 9, y);
    ctx.lineTo(x, y + 9);
    ctx.lineTo(x - 9, y);
    ctx.closePath();
    ctx.fill();
  }

  return finalizeTexture(key, canvas, 4, 4);
}

/** Luminous fairytale leaded stained-glass window texture (meadow sky + pastel rose/gold panes) */
export function getStainedGlassTexture(): THREE.CanvasTexture {
  const key = 'stained-glass-v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 256;
  const h = 320;
  const [canvas, ctx] = makeCanvas(w, h);

  // Rich storybook sunlit stained-glass sky & pastel rose/lavender panes
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#72BFFF');
  sky.addColorStop(0.45, '#CCA4FF');
  sky.addColorStop(0.78, '#FFA3D2');
  sky.addColorStop(1, '#7ED6A1');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Soft glowing sun disc in upper arch
  const sun = ctx.createRadialGradient(w * 0.5, h * 0.26, 8, w * 0.5, h * 0.26, 70);
  sun.addColorStop(0, 'rgba(255, 245, 168, 0.92)');
  sun.addColorStop(1, 'rgba(255, 229, 127, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  // Vivid stained-glass rose & violet border panes around outer edge
  ctx.strokeStyle = 'rgba(222, 102, 178, 0.72)';
  ctx.lineWidth = 24;
  ctx.strokeRect(12, 12, w - 24, h - 24);

  // Crisp leaded timber window mullions with soft plum outline
  ctx.strokeStyle = '#FCF8FF';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 0);
  ctx.lineTo(w * 0.5, h);
  ctx.moveTo(0, h * 0.36);
  ctx.lineTo(w, h * 0.36);
  ctx.moveTo(0, h * 0.68);
  ctx.lineTo(w, h * 0.68);
  ctx.stroke();

  // Gleaming golden star medallion at upper arch center
  ctx.fillStyle = PALETTE.goldBright;
  ctx.strokeStyle = '#B876D9';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 24 : 11;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const px = w * 0.5 + Math.cos(a) * r;
    const py = h * 0.2 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  return finalizeTexture(key, canvas, 1, 1);
}

/** Elegant pastel striped fairytale salon wallpaper for the Dress-Up Boutique */
export function getBoutiqueWallpaperTexture(): THREE.CanvasTexture {
  const key = 'boutique-wallpaper-v1';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const stripeW = 32;
  for (let x = 0; x < size; x += stripeW) {
    ctx.fillStyle = (x / stripeW) % 2 === 0 ? '#F6ECFF' : '#FCE7F3';
    ctx.fillRect(x, 0, stripeW, size);
    // Tiny sparkle star dots down alternate stripes
    if ((x / stripeW) % 2 === 1) {
      ctx.fillStyle = 'rgba(245, 197, 66, 0.45)';
      for (let y = 20; y < size; y += 64) {
        ctx.beginPath();
        ctx.arc(x + stripeW * 0.5, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  return finalizeTexture(key, canvas, 4, 2);
}

/** Iridescent veined butterfly fairy wing texture */
export function getFairyWingTexture(): THREE.CanvasTexture {
  const key = 'fairy-wing';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);

  const grad = ctx.createRadialGradient(32, 128, 12, 130, 128, 180);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.35, 'rgba(142, 232, 232, 0.85)');
  grad.addColorStop(0.7, 'rgba(201, 164, 247, 0.85)');
  grad.addColorStop(1, 'rgba(242, 121, 184, 0.92)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Delicate luminous wing veins & sparkle dots
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(16, 128);
    ctx.quadraticCurveTo(110, 40 + i * 44, 240, 26 + i * 52);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 229, 127, 0.85)';
  for (const [x, y, r] of [
    [185, 68, 12],
    [205, 128, 10],
    [175, 188, 11],
    [135, 92, 7],
  ]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(key, canvas, 1, 1);
}

/** Smooth velvety horse coat texture with subtle brushed sheen and markings */
export function getHorseCoatTexture(
  coat: string,
  shade: string,
  pattern: string,
  patternColor: string,
): THREE.CanvasTexture {
  const key = `coat-${coat}-${pattern}-${patternColor}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const rng = createRng(hashString(key));

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, coat);
  grad.addColorStop(0.75, coat);
  grad.addColorStop(1, shade);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle soft velvety fur brushstrokes
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 120; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 12, y + 3);
    ctx.stroke();
  }

  if (pattern === 'dapple') {
    ctx.fillStyle = patternColor;
    for (let i = 0; i < 24; i++) {
      ctx.globalAlpha = 0.25 + rng() * 0.22;
      ctx.beginPath();
      ctx.arc(rng() * size, rng() * size, 8 + rng() * 11, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pattern === 'pinto') {
    ctx.fillStyle = patternColor;
    ctx.globalAlpha = 0.88;
    for (const [x, y, rx, ry] of [
      [62, 95, 42, 32],
      [195, 145, 46, 36],
      [128, 210, 38, 26],
    ]) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pattern === 'starry') {
    ctx.fillStyle = patternColor;
    ctx.globalAlpha = 0.72;
    for (let i = 0; i < 20; i++) {
      const cx = rng() * size;
      const cy = rng() * size;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const r = k % 2 === 0 ? 7 : 3;
        const a = (k * Math.PI) / 4;
        if (k === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  return finalizeTexture(key, canvas, 1, 1);
}

/** 360° Painted Fairytale Gradient Sky Dome Texture with stars & soft aurora */
export function getSkyDomeTexture(biome: BiomeDefinition): THREE.CanvasTexture {
  const key = `sky-${biome.id}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 256;
  const [canvas, ctx] = makeCanvas(w, h);
  const rng = createRng(hashString(key));

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, biome.skyTop);
  grad.addColorStop(0.42, biome.skyMid);
  grad.addColorStop(0.68, biome.skyBottom);
  grad.addColorStop(1, biome.groundTop);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft pastel aurora ribbons in Crystal Snow & Rainbow Garden!
  if (biome.id === 'snow' || biome.id === 'rainbow') {
    ctx.globalAlpha = 0.35;
    for (let band = 0; band < 3; band++) {
      const ag = ctx.createLinearGradient(0, 20, w, 120);
      ag.addColorStop(0, PALETTE.aquaPastel);
      ag.addColorStop(0.5, PALETTE.cottonPink);
      ag.addColorStop(1, PALETTE.lavender);
      ctx.strokeStyle = ag;
      ctx.lineWidth = 18;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 24) {
        const y = 42 + band * 18 + Math.sin((x / w) * Math.PI * 4 + band * 1.5) * 14;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Gentle twinkling sky stars
  if (biome.id === 'snow' || biome.id === 'sunset' || biome.id === 'rainbow') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (let i = 0; i < 65; i++) {
      const sx = rng() * w;
      const sy = 8 + rng() * (h * 0.42);
      const r = 0.8 + rng() * 1.8;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Painted wispy horizon clouds
  ctx.fillStyle = 'rgba(255, 252, 255, 0.42)';
  for (let i = 0; i < 18; i++) {
    const cx = rng() * w;
    const cy = h * 0.44 + rng() * (h * 0.16);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 32 + rng() * 38, 8 + rng() * 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = finalizeTexture(key, canvas, 1, 1);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
