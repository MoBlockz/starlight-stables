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

/** Quilted royal saddle blanket texture with embroidered gold border & hearts */
export function getSaddleBlanketTexture(blanketColor: string, trimColor: string): THREE.CanvasTexture {
  const key = `blanket-${blanketColor}-${trimColor}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.fillStyle = blanketColor;
  ctx.fillRect(0, 0, size, size);

  // Diagonal quilted diamond stitching
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  const step = 28;
  for (let i = -size; i < size * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.moveTo(i + size, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
  }

  // Rich golden double trim along borders
  ctx.fillStyle = trimColor;
  ctx.fillRect(0, 10, size, 12);
  ctx.fillRect(0, size - 22, size, 12);
  ctx.fillRect(10, 0, 10, size);
  ctx.fillRect(size - 20, 0, 10, size);

  // Cute embroidered star emblem
  ctx.fillStyle = trimColor;
  for (const cx of [size * 0.25, size * 0.75]) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 18 : 8;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = size * 0.5 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  return finalizeTexture(key, canvas, 1, 1);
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
