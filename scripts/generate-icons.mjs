// Zero-dependency procedural PNG generator for Starlight Stables iPad & PWA icons.
// Inspired by Unicorn Kingdom's crisp procedural Canvas/PNG tooling.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = resolve(__dirname, '../public/icons');

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const compressed = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function hex(code) {
  const s = code.replace('#', '');
  return [
    parseInt(s.slice(0, 2), 16),
    parseInt(s.slice(2, 4), 16),
    parseInt(s.slice(4, 6), 16),
    255,
  ];
}

function lerpColor(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
    255,
  ];
}

function paintIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const bgTop = hex('#8E55D9');
  const bgMid = hex('#F279B8');
  const bgBot = hex('#FFE8D6');
  const pearl = hex('#FCF8FF');
  const coat = hex('#DEC6FC');
  const coatShade = hex('#B992ED');
  const muzzle = hex('#FFF0F8');
  const mane = hex('#F9B4D8');
  const gold = hex('#FFE57F');
  const ink = hex('#3B264F');
  const eyeDark = hex('#2D1B40');
  const blush = hex('#FF94C2');

  const blend = (x, y, c, a = 1) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= size || iy >= size) return;
    const idx = (iy * size + ix) * 4;
    const alpha = (c[3] / 255) * a;
    buf[idx] = Math.round(buf[idx] * (1 - alpha) + c[0] * alpha);
    buf[idx + 1] = Math.round(buf[idx + 1] * (1 - alpha) + c[1] * alpha);
    buf[idx + 2] = Math.round(buf[idx + 2] * (1 - alpha) + c[2] * alpha);
    buf[idx + 3] = 255;
  };

  // Dreamy lavender-to-rose-to-peach radial sky background
  for (let y = 0; y < size; y++) {
    const ty = y / (size - 1);
    const base = ty < 0.6 ? lerpColor(bgTop, bgMid, ty / 0.6) : lerpColor(bgMid, bgBot, (ty - 0.6) / 0.4);
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      buf[idx] = base[0];
      buf[idx + 1] = base[1];
      buf[idx + 2] = base[2];
      buf[idx + 3] = 255;
    }
  }

  const fillEllipse = (cx, cy, rx, ry, col, strokeCol = null, strokeW = 0) => {
    const minX = Math.max(0, Math.floor(cx - rx - strokeW - 2));
    const maxX = Math.min(size - 1, Math.ceil(cx + rx + strokeW + 2));
    const minY = Math.max(0, Math.floor(cy - ry - strokeW - 2));
    const maxY = Math.min(size - 1, Math.ceil(cy + ry + strokeW + 2));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        const d = Math.hypot(nx, ny);
        if (d <= 1) {
          blend(x, y, col, 1);
        } else if (strokeCol && strokeW > 0) {
          const sx = (x - cx) / (rx + strokeW);
          const sy = (y - cy) / (ry + strokeW);
          if (Math.hypot(sx, sy) <= 1) blend(x, y, strokeCol, 1);
        }
      }
    }
  };

  const fillTriangle = (p1, p2, p3, col) => {
    const minX = Math.max(0, Math.floor(Math.min(p1[0], p2[0], p3[0])));
    const maxX = Math.min(size - 1, Math.ceil(Math.max(p1[0], p2[0], p3[0])));
    const minY = Math.max(0, Math.floor(Math.min(p1[1], p2[1], p3[1])));
    const maxY = Math.min(size - 1, Math.ceil(Math.max(p1[1], p2[1], p3[1])));
    const sign = (ax, ay, bx, by, cx, cy) => (ax - cx) * (by - cy) - (bx - cx) * (ay - cy);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const d1 = sign(x, y, p1[0], p1[1], p2[0], p2[1]);
        const d2 = sign(x, y, p2[0], p2[1], p3[0], p3[1]);
        const d3 = sign(x, y, p3[0], p3[1], p1[0], p1[1]);
        const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
        const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
        if (!(hasNeg && hasPos)) blend(x, y, col, 1);
      }
    }
  };

  const drawSparkle = (cx, cy, r, col) => {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const dx = Math.abs(x - cx) / r;
        const dy = Math.abs(y - cy) / r;
        if (Math.pow(dx, 0.55) + Math.pow(dy, 0.55) <= 1) {
          blend(x, y, col, 0.95);
        }
      }
    }
  };

  const s = size / 180;
  const sw = Math.max(2, 3.2 * s);

  // Soft pearl medallion circle behind our cute horse
  fillEllipse(90 * s, 96 * s, 68 * s, 68 * s, pearl, gold, 4 * s);

  // Flowing pink mane puff behind neck
  fillEllipse(62 * s, 94 * s, 28 * s, 32 * s, mane, ink, sw * 0.8);
  fillEllipse(52 * s, 114 * s, 24 * s, 22 * s, gold, ink, sw * 0.7);

  // Graceful neck
  fillEllipse(76 * s, 126 * s, 28 * s, 34 * s, coatShade, ink, sw);

  // Cute pastel ears
  fillTriangle([66 * s, 64 * s], [78 * s, 32 * s], [92 * s, 58 * s], coat);
  fillTriangle([72 * s, 58 * s], [79 * s, 40 * s], [87 * s, 56 * s], mane);

  // Magic golden unicorn horn!
  fillTriangle([96 * s, 56 * s], [132 * s, 24 * s], [112 * s, 66 * s], gold);

  // Cute round horse head & velvety muzzle
  fillEllipse(94 * s, 84 * s, 33 * s, 28 * s, coat, ink, sw);
  fillEllipse(124 * s, 96 * s, 22 * s, 18 * s, muzzle, ink, sw);
  fillEllipse(98 * s, 86 * s, 26 * s, 23 * s, coat);

  // Forelock curl
  fillEllipse(92 * s, 58 * s, 16 * s, 10 * s, mane, ink, sw * 0.7);

  // Big sparkling eye with upper-left white catchlight
  fillEllipse(103 * s, 81 * s, 8.5 * s, 10 * s, eyeDark);
  fillEllipse(100 * s, 77 * s, 3.3 * s, 3.3 * s, pearl);
  fillEllipse(106 * s, 85 * s, 1.5 * s, 1.5 * s, pearl);

  // Rosy blushing cheek & cute nostril
  fillEllipse(106 * s, 97 * s, 9 * s, 5.5 * s, blush);
  fillEllipse(133 * s, 94 * s, 3.2 * s, 2.4 * s, ink);

  // Twinkling corner stars
  drawSparkle(36 * s, 38 * s, 13 * s, gold);
  drawSparkle(146 * s, 46 * s, 10 * s, pearl);
  drawSparkle(144 * s, 140 * s, 11 * s, gold);

  return encodePng(size, size, buf);
}

mkdirSync(OUT_DIR, { recursive: true });
const targets = [
  { file: 'apple-touch-icon-180.png', size: 180 },
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
];

for (const t of targets) {
  const png = paintIcon(t.size);
  writeFileSync(resolve(OUT_DIR, t.file), png);
}

console.log(`Generated ${targets.length} Starlight Stables icons in ${OUT_DIR}`);
