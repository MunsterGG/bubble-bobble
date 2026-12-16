// Render the sprite art to a PNG without a browser.
// Run: node scripts/art.mjs  (bundle src/sprites.ts to /tmp/sprites.mjs first)
import zlib from "node:zlib";
import fs from "node:fs";

// ---- minimal 2D canvas, enough for the sprite helpers ----------------------
function parseColor(c) {
  if (typeof c !== "string") return [255, 0, 255, 1];
  if (c.startsWith("#")) {
    const h = c.slice(1);
    if (h.length === 3) return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16), 1];
    if (h.length === 6) return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
    if (h.length === 8) return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), parseInt(h.slice(6, 8), 16) / 255];
  }
  const m = /rgba?\(([^)]+)\)/.exec(c);
  if (m) {
    const p = m[1].split(",").map((v) => parseFloat(v));
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }
  return [0, 0, 0, 1];
}

class Ctx {
  constructor(canvas) {
    this.canvas = canvas;
    this.fillStyle = "#000000";
    this.globalAlpha = 1;
    this.globalCompositeOperation = "source-over";
    this.imageSmoothingEnabled = false;
    this._circles = [];
  }
  _px(x, y, r, g, b, a) {
    const c = this.canvas;
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= c.width || y >= c.height) return;
    const i = (y * c.width + x) * 4;
    const d = c.data;
    const sa = a * this.globalAlpha;
    if (this.globalCompositeOperation === "source-atop" && d[i + 3] === 0) return;
    const da = d[i + 3] / 255;
    const oa = sa + da * (1 - sa);
    if (oa <= 0) return;
    d[i] = Math.round((r * sa + d[i] * da * (1 - sa)) / oa);
    d[i + 1] = Math.round((g * sa + d[i + 1] * da * (1 - sa)) / oa);
    d[i + 2] = Math.round((b * sa + d[i + 2] * da * (1 - sa)) / oa);
    d[i + 3] = Math.round(oa * 255);
  }
  fillRect(x, y, w, h) {
    const [r, g, b, a] = parseColor(this.fillStyle);
    for (let yy = 0; yy < Math.max(0, Math.round(h)); yy++) {
      for (let xx = 0; xx < Math.max(0, Math.round(w)); xx++) this._px(x + xx, y + yy, r, g, b, a);
    }
  }
  clearRect(x, y, w, h) {
    const c = this.canvas;
    for (let yy = 0; yy < Math.max(0, Math.round(h)); yy++) {
      for (let xx = 0; xx < Math.max(0, Math.round(w)); xx++) {
        const px = Math.round(x + xx);
        const py = Math.round(y + yy);
        if (px < 0 || py < 0 || px >= c.width || py >= c.height) continue;
        const i = (py * c.width + px) * 4;
        c.data[i] = c.data[i + 1] = c.data[i + 2] = c.data[i + 3] = 0;
      }
    }
  }
  save() {}
  restore() {}
  beginPath() {}
  arc(cx, cy, r) {
    this._circles.push([cx, cy, r]);
  }
  ellipse() {}
  fill() {
    const [r, g, b, a] = parseColor(this.fillStyle);
    for (const [cx, cy, rad] of this._circles) {
      for (let y = Math.floor(cy - rad); y <= Math.ceil(cy + rad); y++) {
        for (let x = Math.floor(cx - rad); x <= Math.ceil(cx + rad); x++) {
          const dx = x + 0.5 - cx;
          const dy = y + 0.5 - cy;
          if (dx * dx + dy * dy <= rad * rad) this._px(x, y, r, g, b, a);
        }
      }
    }
    this._circles.length = 0;
  }
  moveTo() {}
  lineTo() {}
  stroke() {}
}

function makeCanvas(w, h) {
  const canvas = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  canvas.getContext = () => new Ctx(canvas);
  return canvas;
}

globalThis.document = { createElement: () => makeCanvas(0, 0) };
const patch = (c) => {
  // makeCanvas in the bundle sets width/height after creation, so size the buffer lazily
  return c;
};

// The bundle's makeCanvas sets width/height on a 0x0 canvas. Wrap it so the
// pixel buffer is allocated when getContext is first used.
const origCreate = globalThis.document.createElement;
globalThis.document.createElement = () => {
  const c = origCreate();
  let ctx = null;
  c.getContext = () => {
    if (!ctx) {
      c.data = new Uint8ClampedArray(Math.max(1, c.width) * Math.max(1, c.height) * 4);
      ctx = new Ctx(c);
    }
    return ctx;
  };
  return c;
};

const SP = await import("file:///tmp/sprites.mjs");

const W = 560;
const H = 380;
const out = makeCanvas(W, H);
const g = out.getContext("2d");
g.fillStyle = "#101018";
g.fillRect(0, 0, W, H);

function blit(src, dx, dy, k) {
  const sw = src.width;
  const sh = src.height;
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const i = (y * sw + x) * 4;
      const a = src.data[i + 3] / 255;
      if (a === 0) continue;
      for (let yy = 0; yy < k; yy++) {
        for (let xx = 0; xx < k; xx++) {
          g._px(dx + x * k + xx, dy + y * k + yy, src.data[i], src.data[i + 1], src.data[i + 2], a);
        }
      }
    }
  }
}

const ghost0 = SP.ghostSprite(0);
const ghost1 = SP.ghostSprite(1);
const blueZen = SP.enemySpriteBlue("zenchan", 0, false);
const blueMon = SP.enemySpriteBlue("monsta", 1, true);
const candy = SP.itemSprite("candy", 0);
const cake = SP.itemSprite("cake", 0);
const grapes = SP.itemSprite("grapes", 0);
const boss = SP.bossSprite(0, false);

blit(ghost0, 12, 12, 5);
blit(ghost1, 100, 12, 5);
blit(blueZen, 188, 12, 5);
blit(blueMon, 276, 12, 5);
blit(candy, 364, 12, 5);
blit(cake, 452, 12, 5);
blit(grapes, 12, 110, 5);
blit(SP.playerSprite("bub", "walk0"), 100, 110, 5);
blit(boss, 188, 104, 4);
blit(SP.itemSprite("banana", 0), 364, 110, 5);
blit(SP.itemSprite("watermelon", 0), 452, 110, 5);

// ---- foam cluster preview (same slots and drawing as renderBubbles) --------
function blitSized(src, dx, dy, size) {
  for (let yy = 0; yy < size; yy++) {
    for (let xx = 0; xx < size; xx++) {
      const sx = Math.floor((xx / size) * src.width);
      const sy = Math.floor((yy / size) * src.height);
      const i = (sy * src.width + sx) * 4;
      const a = src.data[i + 3] / 255;
      if (a === 0) continue;
      g._px(dx + xx, dy + yy, src.data[i], src.data[i + 1], src.data[i + 2], a);
    }
  }
}
const Z = 4;
const slots = [];
for (let i = 0; i < 8; i++) {
  slots.push([30 + (i % 3) * 15, 44 + Math.floor(i / 3) * 15]);
}
let fx0 = Infinity;
let fy0 = Infinity;
let fx1 = -Infinity;
let fy1 = -Infinity;
for (const [x, y] of slots) {
  fx0 = Math.min(fx0, x);
  fy0 = Math.min(fy0, y);
  fx1 = Math.max(fx1, x + 16);
  fy1 = Math.max(fy1, y + 16);
}
g.beginPath();
for (const [x, y] of slots) {
  g.moveTo((x + 17) * Z, (y + 10) * Z);
  g.arc((x + 8) * Z, (y + 10) * Z, 10.5 * Z, 0, Math.PI * 2);
}
g.globalAlpha = 0.3;
g.fillStyle = "#b9d4f5";
g.fill();
g.beginPath();
for (const [x, y] of slots) {
  g.moveTo((x + 17) * Z, (y + 8) * Z);
  g.arc((x + 8) * Z, (y + 8) * Z, 10.5 * Z, 0, Math.PI * 2);
}
g.globalAlpha = 0.62;
g.fillStyle = "#eef6ff";
g.fill();
g.globalAlpha = 1;
slots.forEach(([x, y], i) => {
  const z = 15 + (i % 3);
  const off = (16 - z) / 2;
  blitSized(SP.bubbleSprite(i % 2 ? "blue" : "green", 0), (x + off) * Z, (y + off) * Z, z * Z);
  g.fillStyle = i % 2 ? "#ffd9f2" : "#d9f0ff";
  g.fillRect((x + 10) * Z, (y + 12) * Z, 3 * Z, Z);
});

// ---- PNG writer -----------------------------------------------------------
function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8;
ihdr[9] = 6;
const raw = Buffer.alloc((W * 4 + 1) * H);
for (let y = 0; y < H; y++) {
  raw[y * (W * 4 + 1)] = 0;
  Buffer.from(out.data.buffer, y * W * 4, W * 4).copy(raw, y * (W * 4 + 1) + 1);
}
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
fs.writeFileSync("shots/sprites.png", png);
console.log("wrote shots/sprites.png", png.length, "bytes");
