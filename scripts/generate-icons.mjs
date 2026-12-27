import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) {
    c = (c >>> 8) ^ crcTable[(c ^ buf[i]) & 0xff];
  }
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function makePng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;
  const rRing = size * 0.34;
  const rInner = size * 0.27;

  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const idx = row + 1 + x * 4;
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const dist = Math.hypot(dx, dy);

      const corner = size * 0.22;
      const ax = Math.max(Math.abs(dx) - (size / 2 - corner), 0);
      const ay = Math.max(Math.abs(dy) - (size / 2 - corner), 0);
      const inTile = Math.hypot(ax, ay) <= corner;

      if (!inTile) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }

      // Obsidian base (#0B0C0E)
      let r = 11;
      let g = 12;
      let b = 14;
      const a = 255;

      // Crisp 1px-equivalent outer bezel
      if (Math.hypot(ax, ay) > corner - Math.max(1, size * 0.03)) {
        r = 38;
        g = 42;
        b = 50;
      }

      // Chronograph dial ring
      if (dist <= rRing && dist >= rInner) {
        const angle = Math.atan2(dy, dx);
        if (angle >= -Math.PI * 0.5 && angle <= Math.PI * 0.35) {
          // Signal Amber (#F59E0B)
          r = 245;
          g = 158;
          b = 11;
        } else {
          r = 62;
          g = 68;
          b = 80;
        }
      }

      // Center pivot dot
      if (dist <= size * 0.07) {
        r = 245;
        g = 158;
        b = 11;
      }

      // Instrument hand pointing ~2 o'clock
      if (dist <= rInner * 0.92 && dx >= -size * 0.02 && dy <= size * 0.02) {
        const lineDist = Math.abs(dx * 0.5 + dy * 0.866);
        if (lineDist < Math.max(1, size * 0.035) && dx > 0) {
          r = 242;
          g = 244;
          b = 247;
        }
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw);

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function makeIco(png32, png128) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(2, 4);

  const e1 = Buffer.alloc(16);
  e1[0] = 32;
  e1[1] = 32;
  e1.writeUInt16LE(1, 4);
  e1.writeUInt16LE(32, 6);
  e1.writeUInt32LE(png32.length, 8);
  e1.writeUInt32LE(6 + 32, 12);

  const e2 = Buffer.alloc(16);
  e2[0] = 128;
  e2[1] = 128;
  e2.writeUInt16LE(1, 4);
  e2.writeUInt16LE(32, 6);
  e2.writeUInt32LE(png128.length, 8);
  e2.writeUInt32LE(6 + 32 + png32.length, 12);

  return Buffer.concat([header, e1, e2, png32, png128]);
}

const outDir = path.join("src-tauri", "icons");
const assetsDir = path.join("assets");
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(assetsDir, { recursive: true });

const p32 = makePng(32);
const p128 = makePng(128);
const p512 = makePng(512);
fs.writeFileSync(path.join(outDir, "32x32.png"), p32);
fs.writeFileSync(path.join(outDir, "128x128.png"), p128);
fs.writeFileSync(path.join(outDir, "icon.ico"), makeIco(p32, p128));
fs.writeFileSync(path.join(assetsDir, "krono-logo.png"), p512);

const svgLogo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect x="8" y="8" width="496" height="496" rx="112" fill="#0B0C0E" stroke="#262A32" stroke-width="14"/>
  <circle cx="256" cy="256" r="156" fill="none" stroke="#3E4450" stroke-width="34"/>
  <path d="M 256 100 A 156 156 0 0 1 326.8 395.1" fill="none" stroke="#F59E0B" stroke-width="34" stroke-linecap="butt"/>
  <line x1="256" y1="256" x2="352" y2="200" stroke="#F2F4F7" stroke-width="24" stroke-linecap="round"/>
  <circle cx="256" cy="256" r="32" fill="#F59E0B"/>
</svg>
`;
fs.writeFileSync(path.join(assetsDir, "krono-logo.svg"), svgLogo, "utf8");
console.log("Generated Krono icons in src-tauri/icons/ and logos in assets/");
