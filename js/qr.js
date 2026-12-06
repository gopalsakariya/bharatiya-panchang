// ==========================================================================
// COMPACT ISO/IEC 18004 QR CODE GENERATOR (Versions 1–4, Byte Mode, ECC-L)
// Renders scannable QR codes onto HTML5 Canvas with zero external libraries
// ==========================================================================

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function getGeneratorPoly(eccCount) {
  let poly = [1];
  for (let i = 0; i < eccCount; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function computeReedSolomon(dataBytes, eccCount) {
  const gen = getGeneratorPoly(eccCount);
  const res = new Uint8Array(dataBytes.length + eccCount);
  res.set(dataBytes);

  for (let i = 0; i < dataBytes.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(dataBytes.length);
}

// Capacity & ECC specs for Level L (1 block for Versions 1–4)
const QR_SPECS = [
  { version: 1, size: 21, dataCap: 19, eccCount: 7, align: [] },
  { version: 2, size: 25, dataCap: 34, eccCount: 10, align: [6, 18] },
  { version: 3, size: 29, dataCap: 55, eccCount: 15, align: [6, 22] },
  { version: 4, size: 33, dataCap: 80, eccCount: 20, align: [6, 26] }
];

export function createQrMatrix(text) {
  const encoder = new TextEncoder();
  const rawBytes = encoder.encode(String(text || 'https://tithi.thegopal.com'));

  // Byte mode needs 2 bytes overhead (4-bit mode + 8-bit length + 4-bit terminator)
  const spec = QR_SPECS.find((s) => rawBytes.length + 2 <= s.dataCap) || QR_SPECS[QR_SPECS.length - 1];
  const bytes = rawBytes.slice(0, spec.dataCap - 2);

  // Build bit stream
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode indicator
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  pushBits(0, Math.min(4, spec.dataCap * 8 - bits.length)); // Terminator
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCodewords = new Uint8Array(spec.dataCap);
  for (let i = 0; i < bits.length / 8; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i * 8 + b];
    dataCodewords[i] = byte;
  }

  const pads = [0xec, 0x11];
  let padIdx = 0;
  for (let i = bits.length / 8; i < spec.dataCap; i++) {
    dataCodewords[i] = pads[padIdx % 2];
    padIdx += 1;
  }

  const eccCodewords = computeReedSolomon(dataCodewords, spec.eccCount);
  const allCodewords = new Uint8Array(dataCodewords.length + eccCodewords.length);
  allCodewords.set(dataCodewords);
  allCodewords.set(eccCodewords, dataCodewords.length);

  const N = spec.size;
  const grid = Array.from({ length: N }, () => new Int8Array(N)); // 0=empty, 1=dark, -1=light
  const reserved = Array.from({ length: N }, () => new Uint8Array(N));

  const setFunction = (r, c, dark) => {
    if (r < 0 || r >= N || c < 0 || c >= N) return;
    grid[r][c] = dark ? 1 : -1;
    reserved[r][c] = 1;
  };

  // Finder patterns + separators
  const placeFinder = (row, col) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunction(row + dr, col + dc, inOuter && (onBorder || inCore));
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, N - 7);
  placeFinder(N - 7, 0);

  // Alignment pattern for Versions 2–4
  if (spec.align.length === 2) {
    const center = spec.align[1];
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
        setFunction(center + dr, center + dc, dark);
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < N - 8; i++) {
    if (!reserved[6][i]) setFunction(6, i, i % 2 === 0);
    if (!reserved[i][6]) setFunction(i, 6, i % 2 === 0);
  }

  // Reserve Format Info areas & dark module
  setFunction(N - 8, 8, true);
  for (let i = 0; i < 9; i++) {
    if (!reserved[8][i]) reserved[8][i] = 1;
    if (!reserved[i][8]) reserved[i][8] = 1;
  }
  for (let i = 0; i < 8; i++) {
    if (!reserved[8][N - 1 - i]) reserved[8][N - 1 - i] = 1;
    if (!reserved[N - 1 - i][8]) reserved[N - 1 - i][8] = 1;
  }

  // Zigzag placement with Mask 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  const totalBits = allCodewords.length * 8;
  let upward = true;

  for (let col = N - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1; // Skip vertical timing column
    for (let step = 0; step < N; step++) {
      const row = upward ? N - 1 - step : step;
      for (let cOff = 0; cOff < 2; cOff++) {
        const c = col - cOff;
        if (reserved[row][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (allCodewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
          bitIdx += 1;
        }
        const masked = bit ^ ((row + c) % 2 === 0 ? 1 : 0);
        grid[row][c] = masked ? 1 : -1;
      }
    }
    upward = !upward;
  }

  // Write Format Information for ECL L + Mask 0 (0x77C4, 15 bits)
  const fmt = 0x77c4;
  const fmtCoords1 = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
  ];
  const fmtCoords2 = [
    [N - 1, 8], [N - 2, 8], [N - 3, 8], [N - 4, 8], [N - 5, 8], [N - 6, 8], [N - 7, 8],
    [8, N - 8], [8, N - 7], [8, N - 6], [8, N - 5], [8, N - 4], [8, N - 3], [8, N - 2], [8, N - 1]
  ];

  for (let i = 0; i < 15; i++) {
    const bit = (fmt >> (14 - i)) & 1;
    const [r1, c1] = fmtCoords1[i];
    const [r2, c2] = fmtCoords2[i];
    grid[r1][c1] = bit ? 1 : -1;
    grid[r2][c2] = bit ? 1 : -1;
  }

  return grid;
}

/**
 * Draw crisp QR Code with quiet zone onto a 2D Canvas context
 */
export function drawQrOnCanvas(ctx, text, x, y, sizePx, { fg = '#111827', bg = '#ffffff' } = {}) {
  const matrix = createQrMatrix(text);
  const N = matrix.length;
  const quiet = 2;
  const totalModules = N + quiet * 2;
  const moduleSize = sizePx / totalModules;

  ctx.save();
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, sizePx, sizePx, 12);
  ctx.fill();

  ctx.fillStyle = fg;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (matrix[r][c] === 1) {
        const px = x + (c + quiet) * moduleSize;
        const py = y + (r + quiet) * moduleSize;
        ctx.fillRect(Math.floor(px), Math.floor(py), Math.ceil(moduleSize), Math.ceil(moduleSize));
      }
    }
  }
  ctx.restore();
}