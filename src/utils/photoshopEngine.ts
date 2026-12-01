import type {
  BlendMode,
  CropRect,
  EditorLayer,
  LayerAdjustments,
  LayerFilters,
  LoadedImageInfo,
  SelectionMask,
  ShapeLayerProps,
  TextLayerProps,
} from '../types/editor';

export function createDefaultAdjustments(): LayerAdjustments {
  return {
    brightness: 0,
    contrast: 0,
    exposure: 0,
    highlights: 0,
    shadows: 0,
    saturation: 0,
    vibrance: 0,
    hue: 0,
    temperature: 0,
    tint: 0,
    redBalance: 0,
    greenBalance: 0,
    blueBalance: 0,
  };
}

export function createDefaultFilters(): LayerFilters {
  return {
    blur: 0,
    sharpen: 0,
    vignette: 0,
    grayscale: false,
    sepia: false,
    invert: false,
  };
}

export function hasAdjustmentsOrFilters(
  adj: LayerAdjustments,
  flt: LayerFilters
): boolean {
  return (
    adj.brightness !== 0 ||
    adj.contrast !== 0 ||
    adj.exposure !== 0 ||
    adj.highlights !== 0 ||
    adj.shadows !== 0 ||
    adj.saturation !== 0 ||
    adj.vibrance !== 0 ||
    adj.hue !== 0 ||
    adj.temperature !== 0 ||
    adj.tint !== 0 ||
    adj.redBalance !== 0 ||
    adj.greenBalance !== 0 ||
    adj.blueBalance !== 0 ||
    flt.blur > 0 ||
    flt.sharpen > 0 ||
    flt.vignette > 0 ||
    flt.grayscale ||
    flt.sepia ||
    flt.invert
  );
}

export interface AdjustmentPreset {
  id: string;
  labelBn: string;
  labelEn: string;
  adjustments: Partial<LayerAdjustments>;
  filters: Partial<LayerFilters>;
}

export const ADJUSTMENT_PRESETS: AdjustmentPreset[] = [
  {
    id: 'natural',
    labelBn: 'আসল (Reset)',
    labelEn: 'Natural',
    adjustments: createDefaultAdjustments(),
    filters: createDefaultFilters(),
  },
  {
    id: 'vivid',
    labelBn: 'ভাইব্র্যান্ট',
    labelEn: 'Vivid',
    adjustments: { contrast: 18, vibrance: 32, saturation: 12, highlights: -10, shadows: 14 },
    filters: { sharpen: 18 },
  },
  {
    id: 'crisp-doc',
    labelBn: 'পরিষ্কার ডকুমেন্ট',
    labelEn: 'Crisp Doc',
    adjustments: { contrast: 32, brightness: 10, exposure: 12, highlights: 18 },
    filters: { sharpen: 25 },
  },
  {
    id: 'bw-classic',
    labelBn: 'সাদাকালো (B&W)',
    labelEn: 'B&W Classic',
    adjustments: { contrast: 24, shadows: -8, highlights: 10 },
    filters: { grayscale: true, sharpen: 15 },
  },
  {
    id: 'warm-film',
    labelBn: 'উষ্ণ ভিন্টেজ',
    labelEn: 'Warm Film',
    adjustments: { temperature: 24, contrast: 12, saturation: -10, shadows: 12 },
    filters: { vignette: 24 },
  },
  {
    id: 'cool-studio',
    labelBn: 'কুল স্টুডিও',
    labelEn: 'Cool Studio',
    adjustments: { temperature: -20, contrast: 16, vibrance: 18, highlights: 8 },
    filters: { sharpen: 12 },
  },
];

export const BLEND_MODES: Array<{ value: BlendMode; labelBn: string; labelEn: string }> = [
  { value: 'source-over', labelBn: 'নরমাল (Normal)', labelEn: 'Normal' },
  { value: 'multiply', labelBn: 'মাল্টিপ্লাই (Multiply)', labelEn: 'Multiply' },
  { value: 'screen', labelBn: 'স্ক্রিন (Screen)', labelEn: 'Screen' },
  { value: 'overlay', labelBn: 'ওভারলে (Overlay)', labelEn: 'Overlay' },
  { value: 'darken', labelBn: 'ডার্কেন (Darken)', labelEn: 'Darken' },
  { value: 'lighten', labelBn: 'লাইটেন (Lighten)', labelEn: 'Lighten' },
  { value: 'soft-light', labelBn: 'সফট লাইট', labelEn: 'Soft Light' },
  { value: 'hard-light', labelBn: 'হার্ড লাইট', labelEn: 'Hard Light' },
  { value: 'color-dodge', labelBn: 'কালার ডজ', labelEn: 'Color Dodge' },
  { value: 'color-burn', labelBn: 'কালার বার্ন', labelEn: 'Color Burn' },
  { value: 'difference', labelBn: 'ডিফারেন্স', labelEn: 'Difference' },
  { value: 'hue', labelBn: 'হিউ (Hue)', labelEn: 'Hue' },
  { value: 'saturation', labelBn: 'স্যাচুরেশন', labelEn: 'Saturation' },
  { value: 'color', labelBn: 'কালার (Color)', labelEn: 'Color' },
  { value: 'luminosity', labelBn: 'লুমিনোসিটি', labelEn: 'Luminosity' },
];

export function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (isNaN(num)) return [0, 0, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

export function cloneImageData(src: ImageData): ImageData {
  const copy = new ImageData(src.width, src.height);
  copy.data.set(src.data);
  return copy;
}

/**
 * Computes 64-bin normalized RGB + Luminance histogram for the Adjustments panel.
 */
export function computeRgbHistogram(imgData: ImageData): {
  r: number[];
  g: number[];
  b: number[];
  lum: number[];
} {
  const bins = 48;
  const rArr = new Uint32Array(bins);
  const gArr = new Uint32Array(bins);
  const bArr = new Uint32Array(bins);
  const lArr = new Uint32Array(bins);
  const data = imgData.data;
  const step = Math.max(4, Math.floor(data.length / 40000) * 4);

  for (let i = 0; i < data.length; i += step) {
    if (data[i + 3] < 10) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    rArr[Math.min(bins - 1, Math.floor((r / 256) * bins))]++;
    gArr[Math.min(bins - 1, Math.floor((g / 256) * bins))]++;
    bArr[Math.min(bins - 1, Math.floor((b / 256) * bins))]++;
    lArr[Math.min(bins - 1, Math.floor((lum / 256) * bins))]++;
  }

  let maxVal = 1;
  for (let i = 0; i < bins; i++) {
    if (lArr[i] > maxVal) maxVal = lArr[i];
    if (rArr[i] > maxVal) maxVal = rArr[i];
    if (gArr[i] > maxVal) maxVal = gArr[i];
    if (bArr[i] > maxVal) maxVal = bArr[i];
  }

  return {
    r: Array.from(rArr, (v) => Math.min(1, v / maxVal)),
    g: Array.from(gArr, (v) => Math.min(1, v / maxVal)),
    b: Array.from(bArr, (v) => Math.min(1, v / maxVal)),
    lum: Array.from(lArr, (v) => Math.min(1, v / maxVal)),
  };
}

/**
 * Separable 1D box blur (2 passes approximates Gaussian cleanly & runs very fast).
 */
function applyBoxBlur(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number
): Uint8ClampedArray {
  const r = Math.max(1, Math.min(20, Math.round(radius)));
  const temp = new Uint8ClampedArray(src.length);
  const dst = new Uint8ClampedArray(src.length);
  const win = r * 2 + 1;

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    let sr = 0, sg = 0, sb = 0, sa = 0;
    const row = y * width;
    for (let dx = -r; dx <= r; dx++) {
      const cx = Math.min(width - 1, Math.max(0, dx));
      const idx = (row + cx) * 4;
      sr += src[idx];
      sg += src[idx + 1];
      sb += src[idx + 2];
      sa += src[idx + 3];
    }
    for (let x = 0; x < width; x++) {
      const outIdx = (row + x) * 4;
      temp[outIdx] = Math.round(sr / win);
      temp[outIdx + 1] = Math.round(sg / win);
      temp[outIdx + 2] = Math.round(sb / win);
      temp[outIdx + 3] = Math.round(sa / win);

      const remX = Math.max(0, x - r);
      const addX = Math.min(width - 1, x + r + 1);
      const rIdx = (row + remX) * 4;
      const aIdx = (row + addX) * 4;
      sr += src[aIdx] - src[rIdx];
      sg += src[aIdx + 1] - src[rIdx + 1];
      sb += src[aIdx + 2] - src[rIdx + 2];
      sa += src[aIdx + 3] - src[rIdx + 3];
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let sr = 0, sg = 0, sb = 0, sa = 0;
    for (let dy = -r; dy <= r; dy++) {
      const cy = Math.min(height - 1, Math.max(0, dy));
      const idx = (cy * width + x) * 4;
      sr += temp[idx];
      sg += temp[idx + 1];
      sb += temp[idx + 2];
      sa += temp[idx + 3];
    }
    for (let y = 0; y < height; y++) {
      const outIdx = (y * width + x) * 4;
      dst[outIdx] = Math.round(sr / win);
      dst[outIdx + 1] = Math.round(sg / win);
      dst[outIdx + 2] = Math.round(sb / win);
      dst[outIdx + 3] = Math.round(sa / win);

      const remY = Math.max(0, y - r);
      const addY = Math.min(height - 1, y + r + 1);
      const rIdx = (remY * width + x) * 4;
      const aIdx = (addY * width + x) * 4;
      sr += temp[aIdx] - temp[rIdx];
      sg += temp[aIdx + 1] - temp[rIdx + 1];
      sb += temp[aIdx + 2] - temp[rIdx + 2];
      sa += temp[aIdx + 3] - temp[rIdx + 3];
    }
  }

  return dst;
}

/**
 * Applies Photoshop-style non-destructive Adjustments & Filters onto a raster ImageData.
 */
export function applyAdjustmentsAndFilters(
  src: ImageData,
  adj: LayerAdjustments,
  flt: LayerFilters
): ImageData {
  if (!hasAdjustmentsOrFilters(adj, flt)) {
    return src;
  }

  const { width, height, data } = src;
  const out = new ImageData(width, height);
  const outData = out.data;

  const exposureMul = Math.pow(2, adj.exposure / 65);
  const brightnessShift = (adj.brightness / 100) * 85;
  const contrastFactor =
    adj.contrast >= 0
      ? 1 + (adj.contrast / 100) * 1.5
      : 1 / (1 + (-adj.contrast / 100) * 1.5);
  const satMul = 1 + adj.saturation / 100;
  const vibAmt = adj.vibrance / 100;
  const tempShift = (adj.temperature / 100) * 42;
  const tintShift = (adj.tint / 100) * 35;
  const hueRad = (adj.hue * Math.PI) / 180;
  const cosH = Math.cos(hueRad);
  const sinH = Math.sin(hueRad);
  const needHue = adj.hue !== 0;

  const cx = width / 2;
  const cy = height / 2;
  const maxDistSq = cx * cx + cy * cy || 1;
  const vigStrength = flt.vignette / 100;

  for (let y = 0; y < height; y++) {
    const dy = y - cy;
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const a = data[idx + 3];
      if (a === 0) {
        outData[idx + 3] = 0;
        continue;
      }

      let r = data[idx] * exposureMul;
      let g = data[idx + 1] * exposureMul;
      let b = data[idx + 2] * exposureMul;

      // Highlights & Shadows
      if (adj.highlights !== 0 || adj.shadows !== 0) {
        const lumN = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        if (adj.shadows !== 0) {
          const shadowW = Math.max(0, 1 - lumN * 1.8);
          const sShift = (adj.shadows / 100) * 65 * shadowW;
          r += sShift;
          g += sShift;
          b += sShift;
        }
        if (adj.highlights !== 0) {
          const highW = Math.max(0, (lumN - 0.45) * 1.8);
          const hShift = (adj.highlights / 100) * 65 * highW;
          r += hShift;
          g += hShift;
          b += hShift;
        }
      }

      // Brightness & Contrast
      r = (r + brightnessShift - 128) * contrastFactor + 128;
      g = (g + brightnessShift - 128) * contrastFactor + 128;
      b = (b + brightnessShift - 128) * contrastFactor + 128;

      // Temperature, Tint & RGB channel balance
      r += tempShift + adj.redBalance * 1.2;
      g += tintShift + adj.greenBalance * 1.2;
      b += -tempShift + adj.blueBalance * 1.2;

      // Hue rotation (Rodrigues matrix around luminance vector)
      if (needHue) {
        const lum = 0.213 * r + 0.715 * g + 0.072 * b;
        const dr = r - lum;
        const dg = g - lum;
        const db = b - lum;
        r =
          lum +
          dr * (cosH + (1 - cosH) * 0.213) +
          dg * ((1 - cosH) * -0.715 - sinH * 0.715) +
          db * ((1 - cosH) * -0.072 + sinH * 0.928);
        g =
          lum +
          dr * ((1 - cosH) * -0.213 + sinH * 0.143) +
          dg * (cosH + (1 - cosH) * 0.715) +
          db * ((1 - cosH) * -0.072 - sinH * 0.283);
        b =
          lum +
          dr * ((1 - cosH) * -0.213 - sinH * 0.787) +
          dg * ((1 - cosH) * -0.715 + sinH * 0.715) +
          db * (cosH + (1 - cosH) * 0.072);
      }

      // Saturation & Vibrance
      if (adj.saturation !== 0 || adj.vibrance !== 0) {
        const gray = 0.299 * r + 0.587 * g + 0.114 * b;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const curSat = maxC > 0 ? (maxC - minC) / 255 : 0;
        const effSat = Math.max(0, satMul + vibAmt * (1 - curSat));
        r = gray + (r - gray) * effSat;
        g = gray + (g - gray) * effSat;
        b = gray + (b - gray) * effSat;
      }

      // Color filters
      if (flt.grayscale) {
        const gray = 0.299 * r + 0.587 * g + 0.114 * b;
        r = g = b = gray;
      } else if (flt.sepia) {
        const sr = 0.393 * r + 0.769 * g + 0.189 * b;
        const sg = 0.349 * r + 0.686 * g + 0.168 * b;
        const sb = 0.272 * r + 0.534 * g + 0.131 * b;
        r = sr;
        g = sg;
        b = sb;
      }

      if (flt.invert) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }

      // Vignette
      if (vigStrength > 0) {
        const dx = x - cx;
        const distNorm = (dx * dx + dy * dy) / maxDistSq;
        const falloff = Math.max(0, distNorm - 0.22) * 1.35;
        const vigMul = Math.max(0.15, 1 - vigStrength * falloff);
        r *= vigMul;
        g *= vigMul;
        b *= vigMul;
      }

      outData[idx] = clamp255(r);
      outData[idx + 1] = clamp255(g);
      outData[idx + 2] = clamp255(b);
      outData[idx + 3] = a;
    }
  }

  // Blur filter
  if (flt.blur > 0) {
    const blurred = applyBoxBlur(outData, width, height, flt.blur);
    outData.set(blurred);
  }

  // Sharpen / Unsharp Mask
  if (flt.sharpen > 0) {
    const amount = (flt.sharpen / 100) * 1.4;
    const snap = new Uint8ClampedArray(outData);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        if (snap[idx + 3] === 0) continue;
        for (let c = 0; c < 3; c++) {
          const center = snap[idx + c];
          const avg =
            (snap[idx - 4 + c] +
              snap[idx + 4 + c] +
              snap[idx - width * 4 + c] +
              snap[idx + width * 4 + c]) *
            0.25;
          outData[idx + c] = clamp255(center + (center - avg) * amount);
        }
      }
    }
  }

  return out;
}

export function createRectSelectionMask(
  docW: number,
  docH: number,
  rect: CropRect
): SelectionMask {
  const mask = new Uint8Array(docW * docH);
  const x0 = Math.max(0, Math.floor(rect.x));
  const y0 = Math.max(0, Math.floor(rect.y));
  const x1 = Math.min(docW, Math.ceil(rect.x + rect.width));
  const y1 = Math.min(docH, Math.ceil(rect.y + rect.height));
  for (let y = y0; y < y1; y++) {
    const row = y * docW;
    for (let x = x0; x < x1; x++) {
      mask[row + x] = 255;
    }
  }
  return {
    width: docW,
    height: docH,
    mask,
    bounds: {
      x: x0,
      y: y0,
      width: Math.max(1, x1 - x0),
      height: Math.max(1, y1 - y0),
    },
  };
}

export function createPolygonSelectionMask(
  docW: number,
  docH: number,
  pts: Array<{ x: number; y: number }>
): SelectionMask | null {
  if (pts.length < 3) return null;
  const canvas = document.createElement('canvas');
  canvas.width = docW;
  canvas.height = docH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, docW, docH);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  pts.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.fill();

  const img = ctx.getImageData(0, 0, docW, docH).data;
  const mask = new Uint8Array(docW * docH);
  let minX = docW, minY = docH, maxX = 0, maxY = 0;
  let any = false;
  for (let y = 0; y < docH; y++) {
    for (let x = 0; x < docW; x++) {
      const pi = y * docW + x;
      const a = img[pi * 4 + 3];
      if (a > 20) {
        mask[pi] = 255;
        any = true;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (!any) return null;
  return {
    width: docW,
    height: docH,
    mask,
    bounds: {
      x: minX,
      y: minY,
      width: Math.max(1, maxX - minX + 1),
      height: Math.max(1, maxY - minY + 1),
    },
  };
}

export function magicWandSelection(
  imgData: ImageData,
  startX: number,
  startY: number,
  tolerance: number,
  contiguous: boolean
): SelectionMask | null {
  const { width, height, data } = imgData;
  const sx = Math.min(width - 1, Math.max(0, Math.floor(startX)));
  const sy = Math.min(height - 1, Math.max(0, Math.floor(startY)));
  const sIdx = (sy * width + sx) * 4;
  const tr = data[sIdx];
  const tg = data[sIdx + 1];
  const tb = data[sIdx + 2];
  const ta = data[sIdx + 3];
  const maxDist = Math.max(6, tolerance * 1.9);

  const mask = new Uint8Array(width * height);
  let minX = width, minY = height, maxX = 0, maxY = 0;

  const matches = (pi: number) => {
    const idx = pi * 4;
    if (ta < 15) return data[idx + 3] < 25;
    if (data[idx + 3] < 15) return false;
    const d = Math.sqrt(
      (data[idx] - tr) ** 2 +
        (data[idx + 1] - tg) ** 2 +
        (data[idx + 2] - tb) ** 2
    );
    return d <= maxDist;
  };

  if (contiguous) {
    const visited = new Uint8Array(width * height);
    const queue = new Int32Array(width * height);
    let head = 0, tail = 0;
    const startPi = sy * width + sx;
    queue[tail++] = startPi;
    visited[startPi] = 1;

    while (head < tail) {
      const pi = queue[head++];
      mask[pi] = 255;
      const x = pi % width;
      const y = (pi - x) / width;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;

      const neighbors = [
        x > 0 ? pi - 1 : -1,
        x < width - 1 ? pi + 1 : -1,
        y > 0 ? pi - width : -1,
        y < height - 1 ? pi + width : -1,
      ];
      for (const np of neighbors) {
        if (np >= 0 && !visited[np] && matches(np)) {
          visited[np] = 1;
          queue[tail++] = np;
        }
      }
    }
  } else {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const pi = y * width + x;
        if (matches(pi)) {
          mask[pi] = 255;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
  }

  if (maxX < minX) return null;
  return {
    width,
    height,
    mask,
    bounds: {
      x: minX,
      y: minY,
      width: Math.max(1, maxX - minX + 1),
      height: Math.max(1, maxY - minY + 1),
    },
  };
}

export function invertSelectionMask(sel: SelectionMask): SelectionMask {
  const { width, height, mask } = sel;
  const inv = new Uint8Array(width * height);
  let minX = width, minY = height, maxX = 0, maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pi = y * width + x;
      const v = mask[pi] > 127 ? 0 : 255;
      inv[pi] = v;
      if (v > 0) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  return {
    width,
    height,
    mask: inv,
    bounds:
      maxX >= minX
        ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
        : { x: 0, y: 0, width, height },
  };
}

export function deleteSelectionFromImageData(
  imgData: ImageData,
  sel: SelectionMask,
  layerOffsetX = 0,
  layerOffsetY = 0
): ImageData {
  const out = cloneImageData(imgData);
  const { width, height, data } = out;
  for (let y = 0; y < height; y++) {
    const docY = Math.round(y + layerOffsetY);
    if (docY < 0 || docY >= sel.height) continue;
    for (let x = 0; x < width; x++) {
      const docX = Math.round(x + layerOffsetX);
      if (docX < 0 || docX >= sel.width) continue;
      if (sel.mask[docY * sel.width + docX] > 127) {
        const idx = (y * width + x) * 4;
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
      }
    }
  }
  return out;
}

export function extractSelectionAsImageData(
  imgData: ImageData,
  sel: SelectionMask,
  layerOffsetX = 0,
  layerOffsetY = 0
): ImageData {
  const out = new ImageData(imgData.width, imgData.height);
  const { width, height, data } = imgData;
  for (let y = 0; y < height; y++) {
    const docY = Math.round(y + layerOffsetY);
    if (docY < 0 || docY >= sel.height) continue;
    for (let x = 0; x < width; x++) {
      const docX = Math.round(x + layerOffsetX);
      if (docX < 0 || docX >= sel.width) continue;
      if (sel.mask[docY * sel.width + docX] > 127) {
        const idx = (y * width + x) * 4;
        out.data[idx] = data[idx];
        out.data[idx + 1] = data[idx + 1];
        out.data[idx + 2] = data[idx + 2];
        out.data[idx + 3] = data[idx + 3];
      }
    }
  }
  return out;
}

export function floodFillOnImageData(
  imgData: ImageData,
  startX: number,
  startY: number,
  fillHex: string,
  tolerance: number,
  contiguous: boolean,
  opacityPct: number,
  sel: SelectionMask | null
): ImageData {
  const out = cloneImageData(imgData);
  const { width, height, data } = out;
  const sx = Math.min(width - 1, Math.max(0, Math.floor(startX)));
  const sy = Math.min(height - 1, Math.max(0, Math.floor(startY)));
  const [fr, fg, fb] = hexToRgbTuple(fillHex);
  const alphaWeight = Math.min(1, Math.max(0.05, opacityPct / 100));

  const sIdx = (sy * width + sx) * 4;
  const tr = data[sIdx];
  const tg = data[sIdx + 1];
  const tb = data[sIdx + 2];
  const ta = data[sIdx + 3];
  const maxDist = Math.max(8, tolerance * 1.9);

  const canFill = (pi: number) => {
    if (sel && sel.mask[pi] < 128) return false;
    const idx = pi * 4;
    if (ta < 15) return data[idx + 3] < 25;
    if (data[idx + 3] < 15) return false;
    const d = Math.sqrt(
      (data[idx] - tr) ** 2 +
        (data[idx + 1] - tg) ** 2 +
        (data[idx + 2] - tb) ** 2
    );
    return d <= maxDist;
  };

  const paintPixel = (pi: number) => {
    const idx = pi * 4;
    if (alphaWeight >= 0.99 || data[idx + 3] === 0) {
      data[idx] = fr;
      data[idx + 1] = fg;
      data[idx + 2] = fb;
      data[idx + 3] = Math.round(255 * alphaWeight);
    } else {
      data[idx] = Math.round(data[idx] * (1 - alphaWeight) + fr * alphaWeight);
      data[idx + 1] = Math.round(data[idx + 1] * (1 - alphaWeight) + fg * alphaWeight);
      data[idx + 2] = Math.round(data[idx + 2] * (1 - alphaWeight) + fb * alphaWeight);
      data[idx + 3] = Math.max(data[idx + 3], Math.round(255 * alphaWeight));
    }
  };

  if (contiguous) {
    const visited = new Uint8Array(width * height);
    const queue = new Int32Array(width * height);
    let head = 0, tail = 0;
    const startPi = sy * width + sx;
    if (!sel || sel.mask[startPi] >= 128) {
      queue[tail++] = startPi;
      visited[startPi] = 1;
    }
    while (head < tail) {
      const pi = queue[head++];
      paintPixel(pi);
      const x = pi % width;
      const y = (pi - x) / width;
      const neighbors = [
        x > 0 ? pi - 1 : -1,
        x < width - 1 ? pi + 1 : -1,
        y > 0 ? pi - width : -1,
        y < height - 1 ? pi + width : -1,
      ];
      for (const np of neighbors) {
        if (np >= 0 && !visited[np] && canFill(np)) {
          visited[np] = 1;
          queue[tail++] = np;
        }
      }
    }
  } else {
    for (let pi = 0; pi < width * height; pi++) {
      if (canFill(pi)) paintPixel(pi);
    }
  }

  return out;
}

export function paintBrushStrokeInPlace(params: {
  target: ImageData;
  sourceData?: ImageData;
  snapshotForCloneOrHeal?: ImageData;
  points: Array<{ x: number; y: number }>;
  mode: 'paint' | 'erase' | 'restore' | 'clone' | 'heal' | 'dodge' | 'burn';
  radius: number;
  hardness: number;
  opacity: number;
  colorHex: string;
  cloneDelta?: { dx: number; dy: number } | null;
  selection?: SelectionMask | null;
  layerOffsetX?: number;
  layerOffsetY?: number;
}): void {
  const {
    target,
    sourceData,
    snapshotForCloneOrHeal,
    points,
    mode,
    radius,
    hardness,
    opacity,
    colorHex,
    cloneDelta,
    selection,
    layerOffsetX = 0,
    layerOffsetY = 0,
  } = params;

  const { width, height, data } = target;
  const rSq = radius * radius;
  const [cr, cg, cb] = hexToRgbTuple(colorHex);
  const hardNorm = Math.min(0.98, Math.max(0.05, hardness / 100));
  const opNorm = Math.min(1, Math.max(0.03, opacity / 100));
  const refData = snapshotForCloneOrHeal?.data || data;

  for (const pt of points) {
    const minX = Math.max(0, Math.floor(pt.x - radius));
    const maxX = Math.min(width - 1, Math.ceil(pt.x + radius));
    const minY = Math.max(0, Math.floor(pt.y - radius));
    const maxY = Math.min(height - 1, Math.ceil(pt.y + radius));

    for (let y = minY; y <= maxY; y++) {
      const dy = y - pt.y;
      const docY = Math.round(y + layerOffsetY);
      for (let x = minX; x <= maxX; x++) {
        const dx = x - pt.x;
        const dSq = dx * dx + dy * dy;
        if (dSq > rSq) continue;

        if (selection) {
          const docX = Math.round(x + layerOffsetX);
          if (
            docX < 0 ||
            docX >= selection.width ||
            docY < 0 ||
            docY >= selection.height ||
            selection.mask[docY * selection.width + docX] < 128
          ) {
            continue;
          }
        }

        const distNorm = Math.sqrt(dSq) / Math.max(1, radius);
        const edgeFalloff =
          distNorm <= hardNorm
            ? 1
            : Math.max(0, 1 - (distNorm - hardNorm) / Math.max(0.02, 1 - hardNorm));
        const w = edgeFalloff * opNorm;
        if (w <= 0) continue;

        const idx = (y * width + x) * 4;

        if (mode === 'paint') {
          const curA = data[idx + 3] / 255;
          const outA = w + curA * (1 - w);
          if (outA > 0) {
            data[idx] = Math.round((cr * w + data[idx] * curA * (1 - w)) / outA);
            data[idx + 1] = Math.round((cg * w + data[idx + 1] * curA * (1 - w)) / outA);
            data[idx + 2] = Math.round((cb * w + data[idx + 2] * curA * (1 - w)) / outA);
            data[idx + 3] = clamp255(outA * 255);
          }
        } else if (mode === 'erase') {
          data[idx + 3] = Math.max(0, Math.round(data[idx + 3] * (1 - w)));
        } else if (mode === 'restore' && sourceData) {
          const s = sourceData.data;
          data[idx] = Math.round(data[idx] * (1 - w) + s[idx] * w);
          data[idx + 1] = Math.round(data[idx + 1] * (1 - w) + s[idx + 1] * w);
          data[idx + 2] = Math.round(data[idx + 2] * (1 - w) + s[idx + 2] * w);
          data[idx + 3] = Math.round(data[idx + 3] * (1 - w) + s[idx + 3] * w);
        } else if (mode === 'clone' && cloneDelta) {
          const sx = Math.round(x + cloneDelta.dx);
          const sy = Math.round(y + cloneDelta.dy);
          if (sx >= 0 && sx < width && sy >= 0 && sy < height) {
            const sIdx = (sy * width + sx) * 4;
            if (refData[sIdx + 3] > 5) {
              data[idx] = Math.round(data[idx] * (1 - w) + refData[sIdx] * w);
              data[idx + 1] = Math.round(data[idx + 1] * (1 - w) + refData[sIdx + 1] * w);
              data[idx + 2] = Math.round(data[idx + 2] * (1 - w) + refData[sIdx + 2] * w);
              data[idx + 3] = Math.max(data[idx + 3], Math.round(refData[sIdx + 3] * w));
            }
          }
        } else if (mode === 'heal') {
          // Sample 8 surrounding pixels from a slightly wider ring to blend texture seamlessly
          const sampleR = Math.max(3, Math.round(radius * 0.75));
          let sr = 0, sg = 0, sb = 0, count = 0;
          const offsets = [
            [-sampleR, 0], [sampleR, 0], [0, -sampleR], [0, sampleR],
            [-sampleR, -sampleR], [sampleR, -sampleR], [-sampleR, sampleR], [sampleR, sampleR],
          ];
          for (const [ox, oy] of offsets) {
            const hx = Math.min(width - 1, Math.max(0, x + ox));
            const hy = Math.min(height - 1, Math.max(0, y + oy));
            const hIdx = (hy * width + hx) * 4;
            if (refData[hIdx + 3] > 20) {
              sr += refData[hIdx];
              sg += refData[hIdx + 1];
              sb += refData[hIdx + 2];
              count++;
            }
          }
          if (count > 0 && data[idx + 3] > 0) {
            const bw = w * 0.65;
            data[idx] = Math.round(data[idx] * (1 - bw) + (sr / count) * bw);
            data[idx + 1] = Math.round(data[idx + 1] * (1 - bw) + (sg / count) * bw);
            data[idx + 2] = Math.round(data[idx + 2] * (1 - bw) + (sb / count) * bw);
          }
        } else if (mode === 'dodge') {
          const lift = 1 + w * 0.16;
          data[idx] = clamp255(data[idx] * lift + w * 10);
          data[idx + 1] = clamp255(data[idx + 1] * lift + w * 10);
          data[idx + 2] = clamp255(data[idx + 2] * lift + w * 10);
        } else if (mode === 'burn') {
          const dark = Math.max(0.5, 1 - w * 0.16);
          data[idx] = clamp255(data[idx] * dark);
          data[idx + 1] = clamp255(data[idx + 1] * dark);
          data[idx + 2] = clamp255(data[idx + 2] * dark);
        }
      }
    }
  }
}

function drawTextLayer(ctx: CanvasRenderingContext2D, props: TextLayerProps) {
  const fontStyle = `${props.italic ? 'italic ' : ''}${props.bold ? '700 ' : '400 '}${props.fontSize}px ${props.fontFamily}`;
  ctx.font = fontStyle;
  ctx.textBaseline = 'top';
  ctx.textAlign = props.align;

  const lines = (props.text || 'Text').split('\n');
  const lineH = props.fontSize * 1.25;

  if (props.shadowBlur > 0) {
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = props.shadowBlur;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(1, props.shadowBlur * 0.25);
  } else {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
  }

  lines.forEach((line, idx) => {
    const y = idx * lineH;
    if (props.letterSpacing !== 0 && 'letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${props.letterSpacing}px`;
    }
    if (props.strokeWidth > 0) {
      ctx.strokeStyle = props.strokeColor;
      ctx.lineWidth = props.strokeWidth * 2;
      ctx.lineJoin = 'round';
      ctx.strokeText(line, 0, y);
    }
    ctx.fillStyle = props.color;
    ctx.fillText(line, 0, y);
  });

  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
}

function drawShapeLayer(ctx: CanvasRenderingContext2D, props: ShapeLayerProps) {
  const w = props.width;
  const h = props.height;
  const x0 = Math.min(0, w);
  const y0 = Math.min(0, h);
  const absW = Math.abs(w);
  const absH = Math.abs(h);

  ctx.beginPath();
  if (props.shapeKind === 'rect') {
    ctx.rect(x0, y0, absW, absH);
  } else if (props.shapeKind === 'rounded-rect') {
    const r = Math.min(props.cornerRadius, absW / 2, absH / 2);
    ctx.roundRect(x0, y0, absW, absH, r);
  } else if (props.shapeKind === 'ellipse') {
    ctx.ellipse(x0 + absW / 2, y0 + absH / 2, absW / 2, absH / 2, 0, 0, Math.PI * 2);
  } else if (props.shapeKind === 'line') {
    ctx.moveTo(0, 0);
    ctx.lineTo(w, h);
  } else if (props.shapeKind === 'arrow') {
    ctx.moveTo(0, 0);
    ctx.lineTo(w, h);
    const angle = Math.atan2(h, w);
    const headLen = Math.max(14, Math.min(36, Math.hypot(w, h) * 0.2));
    ctx.moveTo(w, h);
    ctx.lineTo(
      w - headLen * Math.cos(angle - Math.PI / 6),
      h - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.moveTo(w, h);
    ctx.lineTo(
      w - headLen * Math.cos(angle + Math.PI / 6),
      h - headLen * Math.sin(angle + Math.PI / 6)
    );
  }

  if (
    props.shapeKind !== 'line' &&
    props.shapeKind !== 'arrow' &&
    props.fillOpacity > 0
  ) {
    ctx.save();
    ctx.globalAlpha *= props.fillOpacity / 100;
    ctx.fillStyle = props.fillColor;
    ctx.fill();
    ctx.restore();
  }

  if (props.strokeWidth > 0) {
    ctx.strokeStyle = props.strokeColor;
    ctx.lineWidth = props.strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

/**
 * Composites all visible Photoshop layers (raster + adjustments/filters, text, vector shapes)
 * with per-layer blend modes, opacity, position, scale, rotation, and flip.
 */
export function compositeAllLayersToImageData(
  layers: EditorLayer[],
  docWidth: number,
  docHeight: number
): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, docWidth);
  canvas.height = Math.max(1, docHeight);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return new ImageData(docWidth, docHeight);

  ctx.clearRect(0, 0, docWidth, docHeight);

  const tmpCanvas = document.createElement('canvas');

  for (const layer of layers) {
    if (!layer.visible || layer.opacity <= 0) continue;

    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0, layer.opacity / 100));
    ctx.globalCompositeOperation = layer.blendMode;

    if (layer.type === 'raster' && layer.imageData) {
      const processed = applyAdjustmentsAndFilters(
        layer.imageData,
        layer.adjustments,
        layer.filters
      );
      tmpCanvas.width = processed.width;
      tmpCanvas.height = processed.height;
      const tCtx = tmpCanvas.getContext('2d');
      if (tCtx) {
        tCtx.putImageData(processed, 0, 0);
        const cx = layer.x + processed.width / 2;
        const cy = layer.y + processed.height / 2;
        ctx.translate(cx, cy);
        if (layer.rotation !== 0) {
          ctx.rotate((layer.rotation * Math.PI) / 180);
        }
        ctx.scale(
          layer.scaleX * (layer.flipX ? -1 : 1),
          layer.scaleY * (layer.flipY ? -1 : 1)
        );
        ctx.drawImage(
          tmpCanvas,
          -processed.width / 2,
          -processed.height / 2
        );
      }
    } else if (layer.type === 'text' && layer.textProps) {
      ctx.translate(layer.x, layer.y);
      if (layer.rotation !== 0) {
        ctx.rotate((layer.rotation * Math.PI) / 180);
      }
      ctx.scale(
        layer.scaleX * (layer.flipX ? -1 : 1),
        layer.scaleY * (layer.flipY ? -1 : 1)
      );
      drawTextLayer(ctx, layer.textProps);
    } else if (layer.type === 'shape' && layer.shapeProps) {
      ctx.translate(layer.x, layer.y);
      if (layer.rotation !== 0) {
        ctx.rotate((layer.rotation * Math.PI) / 180);
      }
      ctx.scale(
        layer.scaleX * (layer.flipX ? -1 : 1),
        layer.scaleY * (layer.flipY ? -1 : 1)
      );
      drawShapeLayer(ctx, layer.shapeProps);
    }

    ctx.restore();
  }

  return ctx.getImageData(0, 0, docWidth, docHeight);
}

export function createBlankCanvasInfo(
  name: string,
  width: number,
  height: number,
  bgColor: string | 'transparent'
): LoadedImageInfo {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx && bgColor !== 'transparent') {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, width, height);
  }
  const dataUrl = canvas.toDataURL('image/png');
  return {
    id: `blank-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    mimeType: 'image/png',
    originalWidth: width,
    originalHeight: height,
    workingWidth: width,
    workingHeight: height,
    originalDataUrl: dataUrl,
    fileSizeBytes: 0,
    isBlankCanvas: true,
  };
}

interface SerializedLayer {
  id: string;
  name: string;
  type: EditorLayer['type'];
  visible: boolean;
  locked: boolean;
  opacity: number;
  blendMode: BlendMode;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  flipX: boolean;
  flipY: boolean;
  imageDataUrl?: string;
  sourceDataUrl?: string;
  adjustments: LayerAdjustments;
  filters: LayerFilters;
  textProps?: TextLayerProps;
  shapeProps?: ShapeLayerProps;
}

function imageDataToPngDataUrl(img: ImageData): string {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

async function pngDataUrlToImageData(url: string): Promise<ImageData> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('LOAD_FAILED'));
    el.src = url;
  });
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || img.width;
  c.height = img.naturalHeight || img.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('CANVAS_ERROR');
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, c.width, c.height);
}

export function serializeProjectToJson(
  layers: EditorLayer[],
  width: number,
  height: number,
  name: string
): string {
  const serializedLayers: SerializedLayer[] = layers.map((l) => ({
    id: l.id,
    name: l.name,
    type: l.type,
    visible: l.visible,
    locked: l.locked,
    opacity: l.opacity,
    blendMode: l.blendMode,
    x: l.x,
    y: l.y,
    scaleX: l.scaleX,
    scaleY: l.scaleY,
    rotation: l.rotation,
    flipX: l.flipX,
    flipY: l.flipY,
    imageDataUrl: l.imageData ? imageDataToPngDataUrl(l.imageData) : undefined,
    sourceDataUrl: l.sourceData ? imageDataToPngDataUrl(l.sourceData) : undefined,
    adjustments: l.adjustments,
    filters: l.filters,
    textProps: l.textProps,
    shapeProps: l.shapeProps,
  }));

  return JSON.stringify({
    app: 'Jamilpix',
    version: 1,
    name,
    width,
    height,
    layers: serializedLayers,
  });
}

export async function deserializeProjectFromJson(
  jsonText: string
): Promise<{ name: string; width: number; height: number; layers: EditorLayer[] }> {
  const parsed = JSON.parse(jsonText) as {
    app?: string;
    name?: string;
    width?: number;
    height?: number;
    layers?: SerializedLayer[];
  };
  if (parsed.app !== 'Jamilpix' || !Array.isArray(parsed.layers) || !parsed.width || !parsed.height) {
    throw new Error('INVALID_PROJECT');
  }

  const layers: EditorLayer[] = await Promise.all(
    parsed.layers.map(async (sl) => ({
      id: sl.id,
      name: sl.name,
      type: sl.type,
      visible: sl.visible,
      locked: sl.locked,
      opacity: sl.opacity,
      blendMode: sl.blendMode,
      x: sl.x,
      y: sl.y,
      scaleX: sl.scaleX,
      scaleY: sl.scaleY,
      rotation: sl.rotation,
      flipX: sl.flipX,
      flipY: sl.flipY,
      imageData: sl.imageDataUrl ? await pngDataUrlToImageData(sl.imageDataUrl) : undefined,
      sourceData: sl.sourceDataUrl ? await pngDataUrlToImageData(sl.sourceDataUrl) : undefined,
      adjustments: sl.adjustments || createDefaultAdjustments(),
      filters: sl.filters || createDefaultFilters(),
      textProps: sl.textProps,
      shapeProps: sl.shapeProps,
    }))
  );

  return {
    name: parsed.name || 'jamilpix-project',
    width: parsed.width,
    height: parsed.height,
    layers,
  };
}
