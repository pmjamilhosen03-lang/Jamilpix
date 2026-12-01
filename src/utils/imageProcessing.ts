import type {
  AISegmentationPayload,
  AutoGraphicSettings,
  BackgroundSettings,
  CropRect,
  ExportSettings,
  FitMode,
  KeepRect,
  LoadedImageInfo,
  ResizeSettings,
  SignatureSettings,
  SizeUnit,
  SubjectTransform,
} from '../types/editor';

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_WORKING_EDGE = 3000; // High-res limit for crisp fine strokes & seals

const ALLOWED_MIME_SET = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export function isSupportedImageFile(file: File): boolean {
  if (file.type && ALLOWED_MIME_SET.has(file.type.toLowerCase())) {
    return true;
  }
  const lower = file.name.toLowerCase();
  return (
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png') ||
    lower.endsWith('.webp')
  );
}

export async function loadImageFromBlob(
  blob: Blob,
  fileName: string
): Promise<LoadedImageInfo> {
  if (blob.size > MAX_UPLOAD_BYTES) {
    throw new Error('FILE_TOO_LARGE');
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('LOAD_FAILED'));
      el.src = objectUrl;
    });

    const origW = img.naturalWidth || img.width;
    const origH = img.naturalHeight || img.height;
    if (!origW || !origH) {
      throw new Error('LOAD_FAILED');
    }

    let workW = origW;
    let workH = origH;
    const maxDim = Math.max(origW, origH);
    if (maxDim > MAX_WORKING_EDGE) {
      const scale = MAX_WORKING_EDGE / maxDim;
      workW = Math.max(1, Math.round(origW * scale));
      workH = Math.max(1, Math.round(origH * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = workW;
    canvas.height = workH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('LOAD_FAILED');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, workW, workH);

    const mime =
      blob.type && ALLOWED_MIME_SET.has(blob.type.toLowerCase())
        ? blob.type
        : 'image/png';
    const dataUrl = canvas.toDataURL('image/png');

    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: fileName.replace(/\.[^/.]+$/, '') || 'image',
      mimeType: mime,
      originalWidth: origW,
      originalHeight: origH,
      workingWidth: workW,
      workingHeight: workH,
      originalDataUrl: dataUrl,
      fileSizeBytes: blob.size,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function loadImageFromUrl(
  url: string,
  fileName: string
): Promise<LoadedImageInfo> {
  const res = await fetch(url);
  if (!res.ok) throw new Error('LOAD_FAILED');
  const blob = await res.blob();
  return loadImageFromBlob(blob, fileName);
}

export async function dataUrlToImageData(dataUrl: string): Promise<ImageData> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('LOAD_FAILED'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('LOAD_FAILED');
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [isNaN(r) ? 0 : r, isNaN(g) ? 0 : g, isNaN(b) ? 0 : b];
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (isNaN(num)) return [0, 0, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function clampByte(val: number): number {
  return val < 0 ? 0 : val > 255 ? 255 : Math.round(val);
}

/**
 * Heuristic check to automatically route paper documents, handwritten signatures,
 * and text scans into Signature Extraction Mode even when uploaded from general upload buttons.
 */
export async function detectLikelySignatureOrDocument(
  dataUrl: string
): Promise<boolean> {
  try {
    const imgData = await dataUrlToImageData(dataUrl);
    const { width, height, data } = imgData;
    const stepX = Math.max(1, Math.floor(width / 80));
    const stepY = Math.max(1, Math.floor(height / 80));

    const neutralLums: number[] = [];
    const samples: Array<{ lum: number; sat: number; chroma: number }> = [];

    for (let y = 0; y < height; y += stepY) {
      for (let x = 0; x < width; x += stepX) {
        const idx = (y * width + x) * 4;
        if (data[idx + 3] < 20) continue;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
        const chroma = maxC - minC;
        samples.push({ lum, sat, chroma });
        if (sat < 0.22) {
          neutralLums.push(lum);
        }
      }
    }

    const total = samples.length;
    if (total === 0 || neutralLums.length < total * 0.45) return false;

    neutralLums.sort((a, b) => a - b);
    const bgLum = neutralLums[Math.floor(neutralLums.length * 0.72)];
    if (bgLum < 85) return false;

    let paperLike = 0;
    let inkStrokes = 0;
    for (let i = 0; i < total; i++) {
      const s = samples[i];
      if (s.sat < 0.24 && Math.abs(s.lum - bgLum) <= 32) {
        paperLike++;
      } else if (s.lum < bgLum - 22 || s.chroma > 18) {
        inkStrokes++;
      }
    }

    const paperRatio = paperLike / total;
    const strokeRatio = inkStrokes / total;
    // Document/signature/seal: mostly paper (>= 58%, even in dim lighting) with crisp strokes (0.5% to 38%)
    return paperRatio >= 0.58 && strokeRatio >= 0.005 && strokeRatio <= 0.38;
  } catch {
    return false;
  }
}

/**
 * Estimates smooth local background RGB surface using upper-quartile sampling
 * and tight morphological closing (immune to specular glare and shadow bleed).
 */
function estimateLocalPaperSurface(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { bgR: Float32Array; bgG: Float32Array; bgB: Float32Array } {
  const targetGrid = 72;
  const scale = Math.min(1, targetGrid / Math.max(width, height));
  const gw = Math.max(16, Math.round(width * scale));
  const gh = Math.max(16, Math.round(height * scale));

  const gR = new Float32Array(gw * gh);
  const gG = new Float32Array(gw * gh);
  const gB = new Float32Array(gw * gh);

  // Sample 75th-percentile brightest pixels inside each grid cell (avoids glare outliers & ink)
  for (let gy = 0; gy < gh; gy++) {
    const y0 = Math.floor((gy / gh) * height);
    const y1 = Math.min(height, Math.ceil(((gy + 1) / gh) * height));
    for (let gx = 0; gx < gw; gx++) {
      const x0 = Math.floor((gx / gw) * width);
      const x1 = Math.min(width, Math.ceil(((gx + 1) / gw) * width));
      const samples: Array<{ lum: number; r: number; g: number; b: number }> = [];
      const stepY = Math.max(1, Math.floor((y1 - y0) / 4));
      const stepX = Math.max(1, Math.floor((x1 - x0) / 4));
      for (let y = y0; y < y1; y += stepY) {
        for (let x = x0; x < x1; x += stepX) {
          const idx = (y * width + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          samples.push({
            lum: 0.299 * r + 0.587 * g + 0.114 * b,
            r,
            g,
            b,
          });
        }
      }
      samples.sort((a, b) => a.lum - b.lum);
      const pickIdx = Math.min(
        samples.length - 1,
        Math.floor(samples.length * 0.72)
      );
      const picked = samples[pickIdx] || { r: 255, g: 255, b: 255 };
      const gi = gy * gw + gx;
      gR[gi] = picked.r;
      gG[gi] = picked.g;
      gB[gi] = picked.b;
    }
  }

  // Morphological closing (tight dilate r=2, then erode r=1) to bridge ink without dragging distant highlights
  const dilR = new Float32Array(gw * gh);
  const dilG = new Float32Array(gw * gh);
  const dilB = new Float32Array(gw * gh);
  const dilRad = 2;

  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      let maxL = -1;
      let mR = gR[gy * gw + gx];
      let mG = gG[gy * gw + gx];
      let mB = gB[gy * gw + gx];
      const yStart = Math.max(0, gy - dilRad);
      const yEnd = Math.min(gh - 1, gy + dilRad);
      const xStart = Math.max(0, gx - dilRad);
      const xEnd = Math.min(gw - 1, gx + dilRad);
      for (let ny = yStart; ny <= yEnd; ny++) {
        for (let nx = xStart; nx <= xEnd; nx++) {
          const ni = ny * gw + nx;
          const lum = 0.299 * gR[ni] + 0.587 * gG[ni] + 0.114 * gB[ni];
          if (lum > maxL) {
            maxL = lum;
            mR = gR[ni];
            mG = gG[ni];
            mB = gB[ni];
          }
        }
      }
      const gi = gy * gw + gx;
      dilR[gi] = mR;
      dilG[gi] = mG;
      dilB[gi] = mB;
    }
  }

  const eroR = new Float32Array(gw * gh);
  const eroG = new Float32Array(gw * gh);
  const eroB = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      let minL = Infinity;
      let mR = dilR[gy * gw + gx];
      let mG = dilG[gy * gw + gx];
      let mB = dilB[gy * gw + gx];
      const yStart = Math.max(0, gy - 1);
      const yEnd = Math.min(gh - 1, gy + 1);
      const xStart = Math.max(0, gx - 1);
      const xEnd = Math.min(gw - 1, gx + 1);
      for (let ny = yStart; ny <= yEnd; ny++) {
        for (let nx = xStart; nx <= xEnd; nx++) {
          const ni = ny * gw + nx;
          const lum = 0.299 * dilR[ni] + 0.587 * dilG[ni] + 0.114 * dilB[ni];
          if (lum < minL) {
            minL = lum;
            mR = dilR[ni];
            mG = dilG[ni];
            mB = dilB[ni];
          }
        }
      }
      const gi = gy * gw + gx;
      eroR[gi] = mR;
      eroG[gi] = mG;
      eroB[gi] = mB;
    }
  }

  // Light 3x3 average smoothing
  const smoothGrid = (arr: Float32Array) => {
    const out = new Float32Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        let sum = 0;
        let count = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = Math.min(gh - 1, Math.max(0, gy + dy));
          for (let dx = -1; dx <= 1; dx++) {
            const nx = Math.min(gw - 1, Math.max(0, gx + dx));
            sum += arr[ny * gw + nx];
            count++;
          }
        }
        out[gy * gw + gx] = sum / count;
      }
    }
    return out;
  };

  const sR = smoothGrid(eroR);
  const sG = smoothGrid(eroG);
  const sB = smoothGrid(eroB);

  // Bilinear upsample back to full width x height
  const bgR = new Float32Array(width * height);
  const bgG = new Float32Array(width * height);
  const bgB = new Float32Array(width * height);

  for (let y = 0; y < height; y++) {
    const fy = (y / Math.max(1, height - 1)) * (gh - 1);
    const y0 = Math.floor(fy);
    const y1 = Math.min(gh - 1, y0 + 1);
    const ty = fy - y0;

    for (let x = 0; x < width; x++) {
      const fx = (x / Math.max(1, width - 1)) * (gw - 1);
      const x0 = Math.floor(fx);
      const x1 = Math.min(gw - 1, x0 + 1);
      const tx = fx - x0;

      const i00 = y0 * gw + x0;
      const i10 = y0 * gw + x1;
      const i01 = y1 * gw + x0;
      const i11 = y1 * gw + x1;

      const w00 = (1 - tx) * (1 - ty);
      const w10 = tx * (1 - ty);
      const w01 = (1 - tx) * ty;
      const w11 = tx * ty;

      const pi = y * width + x;
      bgR[pi] = sR[i00] * w00 + sR[i10] * w10 + sR[i01] * w01 + sR[i11] * w11;
      bgG[pi] = sG[i00] * w00 + sG[i10] * w10 + sG[i01] * w01 + sG[i11] * w11;
      bgB[pi] = sB[i00] * w00 + sB[i10] * w10 + sB[i01] * w01 + sB[i11] * w11;
    }
  }

  return { bgR, bgG, bgB };
}

/**
 * Suppresses isolated semi-transparent smudge/halo pixels that are more than 2 pixels
 * away from any solid foreground core pixel (keeps 1-2px anti-aliased stroke edges intact).
 */
function suppressDistantHalos(
  alpha: Uint8ClampedArray,
  width: number,
  height: number,
  coreThreshold = 150,
  chromas?: Float32Array,
  chromaProtectThreshold = 11
): void {
  const n = width * height;
  const nearCore = new Uint8Array(n);

  // Mark pixels within Chebyshev radius 2 of any strong core pixel
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pi = y * width + x;
      if (alpha[pi] >= coreThreshold) {
        const y0 = Math.max(0, y - 2);
        const y1 = Math.min(height - 1, y + 2);
        const x0 = Math.max(0, x - 2);
        const x1 = Math.min(width - 1, x + 2);
        for (let ny = y0; ny <= y1; ny++) {
          const row = ny * width;
          for (let nx = x0; nx <= x1; nx++) {
            nearCore[row + nx] = 1;
          }
        }
      }
    }
  }

  for (let pi = 0; pi < n; pi++) {
    if (
      alpha[pi] > 0 &&
      alpha[pi] < 110 &&
      nearCore[pi] === 0 &&
      (!chromas || chromas[pi] < chromaProtectThreshold)
    ) {
      alpha[pi] = 0;
    }
  }
}

/**
 * Smart Signature & Document Extraction:
 * Neutralizes paper shadows/texture, preserves crisp handwriting & original ink colors,
 * suppresses surrounding smudge/halos, and respects optional Keep Box & Ink adjustments.
 */
export function extractSignatureMask(
  src: ImageData,
  settings: SignatureSettings,
  keepRect: KeepRect | null
): ImageData {
  const { width, height, data } = src;
  const out = new ImageData(width, height);
  const outData = out.data;

  const { bgR, bgG, bgB } = estimateLocalPaperSurface(data, width, height);

  const n = width * height;

  // Compute global paper color (median of upper-luminance local background estimates)
  // so solid filled areas inside large rubber stamps/seals are never mistaken for paper.
  const bgSamplesList: Array<{ lum: number; r: number; g: number; b: number }> = [];
  const sampleStep = Math.max(1, Math.floor(n / 1200));
  for (let pi = 0; pi < n; pi += sampleStep) {
    const br = bgR[pi];
    const bg = bgG[pi];
    const bb = bgB[pi];
    bgSamplesList.push({
      lum: 0.299 * br + 0.587 * bg + 0.114 * bb,
      r: br,
      g: bg,
      b: bb,
    });
  }
  bgSamplesList.sort((a, b) => a.lum - b.lum);
  const paperRef =
    bgSamplesList[Math.floor(bgSamplesList.length * 0.78)] || {
      r: 255,
      g: 255,
      b: 255,
      lum: 255,
    };

  const signals = new Float32Array(n);
  const chromas = new Float32Array(n);
  const hist = new Uint32Array(256);
  const chromaHist = new Uint32Array(128);

  for (let pi = 0; pi < n; pi++) {
    const idx = pi * 4;
    if (data[idx + 3] < 8) {
      signals[pi] = 0;
      chromas[pi] = 0;
      continue;
    }
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];

    const br = bgR[pi];
    const bg = bgG[pi];
    const bb = bgB[pi];

    const pxLum = 0.299 * r + 0.587 * g + 0.114 * b;
    const bgLum = 0.299 * br + 0.587 * bg + 0.114 * bb;

    const lumDrop = bgLum - pxLum;
    const dLum = pxLum - bgLum;
    const cr = r - br - dLum;
    const cg = g - bg - dLum;
    const cb = b - bb - dLum;
    const pureChroma = Math.sqrt(cr * cr + cg * cg + cb * cb);

    const colorDist = Math.sqrt((r - br) ** 2 + (g - bg) ** 2 + (b - bb) ** 2);
    const localSig = Math.max(lumDrop, pureChroma * 1.45, colorDist * 0.88);

    const gLumDrop = paperRef.lum - pxLum;
    const gdLum = pxLum - paperRef.lum;
    const gcr = r - paperRef.r - gdLum;
    const gcg = g - paperRef.g - gdLum;
    const gcb = b - paperRef.b - gdLum;
    const gPureChroma = Math.sqrt(gcr * gcr + gcg * gcg + gcb * gcb);
    const gColorDist = Math.sqrt(
      (r - paperRef.r) ** 2 + (g - paperRef.g) ** 2 + (b - paperRef.b) ** 2
    );
    const globalSig = Math.max(gLumDrop, gPureChroma * 1.35, gColorDist * 0.85);

    const sig = Math.max(
      0,
      Math.max(localSig, gPureChroma > 24 ? globalSig * 0.85 : 0)
    );
    const chroma =
      gPureChroma > 30
        ? Math.max(pureChroma, gPureChroma * 0.85)
        : pureChroma;
    signals[pi] = sig;
    chromas[pi] = chroma;
    if (pi % 4 === 0) {
      hist[Math.min(255, Math.floor(sig))]++;
      chromaHist[Math.min(127, Math.floor(chroma))]++;
    }
  }

  // Estimate adaptive paper noise floor (96th percentile of background pixels below 60)
  // AND peak ink contrast so textured paper grain never leaks into the signature mask.
  let bgSamples = 0;
  for (let i = 0; i < 60; i++) bgSamples += hist[i];
  let cum = 0;
  let noiseFloor = 20;
  const targetBgCount = bgSamples * 0.96;
  for (let i = 0; i < 60; i++) {
    cum += hist[i];
    if (cum >= targetBgCount) {
      noiseFloor = Math.max(14, i + 4);
      break;
    }
  }

  // Separate chromatic noise floor from neutral paper pixels only (0..11) so faint stamp ink never inflates it
  let chromaBgSamples = 0;
  for (let i = 0; i < 12; i++) chromaBgSamples += chromaHist[i];
  let cCum = 0;
  let chromaNoiseFloor = 5;
  const targetChromaBgCount = chromaBgSamples * 0.90;
  for (let i = 0; i < 12; i++) {
    cCum += chromaHist[i];
    if (cCum >= targetChromaBgCount && chromaBgSamples > 20) {
      chromaNoiseFloor = Math.min(8, Math.max(4, i + 2));
      break;
    }
  }

  let inkSamples = 0;
  for (let i = 45; i < 256; i++) inkSamples += hist[i];
  let inkCum = 0;
  let inkPeak = 130;
  const targetInkCount = inkSamples * 0.88;
  for (let i = 45; i < 256; i++) {
    inkCum += hist[i];
    if (inkCum >= targetInkCount && inkSamples > 20) {
      inkPeak = i;
      break;
    }
  }

  // Sensitivity 50 -> adaptive floor above paper shadow/grain, scaling cleanly for faint pencil or dark pen
  const sliderShift = ((50 - settings.sensitivity) / 50) * 18;
  const adaptiveBase = Math.max(noiseFloor + 16, inkPeak * 0.27);
  const minSafeFloor = settings.sensitivity > 88 ? noiseFloor + 2 : noiseFloor + 7;
  const baseLow = Math.max(minSafeFloor, adaptiveBase + sliderShift);
  const chromaLow = Math.max(
    chromaNoiseFloor + 2,
    chromaNoiseFloor + 4 + ((50 - settings.sensitivity) / 50) * 4
  );
  // Smooth anti-aliasing & gradation ramp so strokes never break or pixelate (distant smudges stripped by suppressDistantHalos)
  const rampWidth = 10 + (settings.edgeSmoothness / 100) * 18;
  const chromaRampWidth = 8 + (settings.edgeSmoothness / 100) * 12;

  const rawAlpha = new Uint8ClampedArray(n);

  const hasKeep =
    keepRect !== null && keepRect.width > 4 && keepRect.height > 4;
  const kx0 = hasKeep ? keepRect!.x : 0;
  const ky0 = hasKeep ? keepRect!.y : 0;
  const kx1 = hasKeep ? keepRect!.x + keepRect!.width : width;
  const ky1 = hasKeep ? keepRect!.y + keepRect!.height : height;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pi = y * width + x;
      const idx = pi * 4;
      const srcAlpha = data[idx + 3];
      if (srcAlpha < 8) {
        rawAlpha[pi] = 0;
        continue;
      }

      const insideKeep =
        !hasKeep || (x >= kx0 && x <= kx1 && y >= ky0 && y <= ky1);

      if (hasKeep && settings.isolateKeepBox && !insideKeep) {
        rawAlpha[pi] = 0;
        continue;
      }

      const localLow =
        hasKeep && insideKeep && !settings.isolateKeepBox
          ? Math.max(8, baseLow * 0.85)
          : baseLow;
      const localChromaLow =
        hasKeep && insideKeep && !settings.isolateKeepBox
          ? Math.max(5, chromaLow * 0.85)
          : chromaLow;

      const sigNorm = (signals[pi] - localLow) / rampWidth;
      const chromaNorm = (chromas[pi] - localChromaLow) / chromaRampWidth;
      const norm = Math.max(sigNorm, chromaNorm);
      const a = norm <= 0 ? 0 : norm >= 1 ? 255 : Math.round(norm * 255);
      rawAlpha[pi] = Math.min(srcAlpha, a);
    }
  }

  // Eliminate any soft paper shadow smudge floating outside real ink strokes
  suppressDistantHalos(rawAlpha, width, height, 115, chromas, chromaLow + 2);

  // Connected-component dust & paper-grain speckle removal (preserves colored stamp letters)
  if (settings.noiseCleanup > 2) {
    const minDustArea = Math.round(5 + (settings.noiseCleanup / 100) * 52);
    const tinyDotArea = Math.max(3, Math.round(minDustArea * 0.35));
    const visited = new Uint8Array(n);
    const queue = new Int32Array(n);
    const compIndices: number[] = [];

    for (let start = 0; start < n; start++) {
      if (visited[start] || rawAlpha[start] === 0) continue;
      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;
      compIndices.length = 0;

      let maxSig = 0;
      let maxChroma = 0;
      let maxA = 0;

      while (head < tail) {
        const pi = queue[head++];
        compIndices.push(pi);
        if (signals[pi] > maxSig) maxSig = signals[pi];
        if (chromas[pi] > maxChroma) maxChroma = chromas[pi];
        if (rawAlpha[pi] > maxA) maxA = rawAlpha[pi];

        const x = pi % width;
        const y = (pi - x) / width;
        const y0 = Math.max(0, y - 1);
        const y1 = Math.min(height - 1, y + 1);
        const x0 = Math.max(0, x - 1);
        const x1 = Math.min(width - 1, x + 1);
        for (let ny = y0; ny <= y1; ny++) {
          const row = ny * width;
          for (let nx = x0; nx <= x1; nx++) {
            const np = row + nx;
            if (!visited[np] && rawAlpha[np] > 0) {
              visited[np] = 1;
              queue[tail++] = np;
            }
          }
        }
      }

      const area = compIndices.length;
      const isColoredInk = maxChroma >= 12;
      const isTinyDust = area < (isColoredInk ? 2 : tinyDotArea);
      const isMediumSpeck =
        !isColoredInk && area < minDustArea && maxSig < baseLow + 44;
      const isWeakPaperPatch =
        !isColoredInk && area < 150 && maxSig < baseLow + 20 && maxA < 225;

      if (isTinyDust || isMediumSpeck || isWeakPaperPatch) {
        for (let i = 0; i < area; i++) {
          rawAlpha[compIndices[i]] = 0;
        }
      }
    }
  }

  // Determine optional ink tint color if user requested it
  let targetTint: [number, number, number] | null = null;
  if (settings.inkColorMode === 'black') targetTint = [15, 23, 42];
  else if (settings.inkColorMode === 'royal-blue') targetTint = [20, 62, 168];
  else if (settings.inkColorMode === 'crimson') targetTint = [185, 28, 28];
  else if (settings.inkColorMode === 'custom')
    targetTint = hexToRgb(settings.customInkColor);

  const contrastGamma = settings.enhanceContrast
    ? 1 + (settings.contrastAmount / 100) * 0.55
    : 1;

  for (let pi = 0; pi < n; pi++) {
    const idx = pi * 4;
    const alpha = rawAlpha[pi];
    if (alpha === 0) {
      outData[idx] = 0;
      outData[idx + 1] = 0;
      outData[idx + 2] = 0;
      outData[idx + 3] = 0;
      continue;
    }

    let r = data[idx];
    let g = data[idx + 1];
    let b = data[idx + 2];

    // Optional hue-preserving luminance contrast boost (disabled by default so original colors stay 100% identical)
    if (settings.enhanceContrast) {
      const pxLum = 0.299 * r + 0.587 * g + 0.114 * b;
      const bgLum = Math.max(40, 0.299 * bgR[pi] + 0.587 * bgG[pi] + 0.114 * bgB[pi]);
      if (pxLum > 1 && pxLum < bgLum) {
        const rel = Math.max(0.05, Math.min(1, pxLum / bgLum));
        const scale = Math.max(0.55, Math.pow(rel, contrastGamma - 1));
        r = clampByte(r * scale);
        g = clampByte(g * scale);
        b = clampByte(b * scale);
      }
    }

    // Optional ink color replacement (disabled by default)
    if (targetTint) {
      const inkLum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const shade = Math.max(0.75, Math.min(1.15, 0.85 + inkLum * 0.3));
      r = clampByte(targetTint[0] * shade);
      g = clampByte(targetTint[1] * shade);
      b = clampByte(targetTint[2] * shade);
    }

    outData[idx] = r;
    outData[idx + 1] = g;
    outData[idx + 2] = b;
    outData[idx + 3] = alpha;
  }

  return out;
}

/**
 * Local Auto Graphic / Logo / Stamp / Solid-BG Background Removal:
 * Samples border clusters or user-picked color, runs contiguous flood-fill or global keying,
 * and strips surrounding background halos cleanly.
 */
export function extractAutoGraphicMask(
  src: ImageData,
  settings: AutoGraphicSettings,
  keepRect: KeepRect | null
): ImageData {
  const { width, height, data } = src;
  const out = new ImageData(width, height);
  const outData = out.data;

  // Build background reference colors
  const refColors: Array<[number, number, number]> = [];
  if (settings.targetBgColor) {
    refColors.push(hexToRgb(settings.targetBgColor));
  } else {
    // Sample perimeter pixels and quantize to find top 3 background colors
    const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();
    const samplePixel = (x: number, y: number) => {
      const idx = (y * width + x) * 4;
      if (data[idx + 3] < 20) return;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const key = `${r >> 4},${g >> 4},${b >> 4}`;
      const cur = buckets.get(key);
      if (cur) {
        cur.count++;
        cur.r += r;
        cur.g += g;
        cur.b += b;
      } else {
        buckets.set(key, { count: 1, r, g, b });
      }
    };

    const stepX = Math.max(1, Math.floor(width / 80));
    const stepY = Math.max(1, Math.floor(height / 80));
    for (let x = 0; x < width; x += stepX) {
      samplePixel(x, 0);
      samplePixel(x, height - 1);
    }
    for (let y = 0; y < height; y += stepY) {
      samplePixel(0, y);
      samplePixel(width - 1, y);
    }

    const sorted = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
    for (let i = 0; i < Math.min(3, sorted.length); i++) {
      const b = sorted[i];
      refColors.push([b.r / b.count, b.g / b.count, b.b / b.count]);
    }
    if (refColors.length === 0) {
      refColors.push([255, 255, 255]);
    }
  }

  const maxDist = 18 + (settings.tolerance / 100) * 125;
  const featherBand = 3 + (settings.edgeFeather / 100) * 16;

  const hasKeep = keepRect !== null && keepRect.width > 4 && keepRect.height > 4;
  const isProtected = (x: number, y: number) =>
    hasKeep &&
    x >= keepRect!.x &&
    x <= keepRect!.x + keepRect!.width &&
    y >= keepRect!.y &&
    y <= keepRect!.y + keepRect!.height;

  const colorDistance = (idx: number): number => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    let minD = Infinity;
    for (let i = 0; i < refColors.length; i++) {
      const [rr, gg, bb] = refColors[i];
      const d = Math.sqrt((r - rr) ** 2 + (g - gg) ** 2 + (b - bb) ** 2);
      if (d < minD) minD = d;
    }
    return minD;
  };

  const alphaMap = new Uint8ClampedArray(width * height);
  alphaMap.fill(255);

  if (settings.contiguous) {
    // Queue-based edge flood fill
    const visited = new Uint8Array(width * height);
    const queue = new Int32Array(width * height);
    let head = 0;
    let tail = 0;

    const tryEnqueue = (x: number, y: number) => {
      if (x < 0 || x >= width || y < 0 || y >= height) return;
      const pi = y * width + x;
      if (visited[pi] || isProtected(x, y)) return;
      const idx = pi * 4;
      if (data[idx + 3] < 10) {
        visited[pi] = 1;
        alphaMap[pi] = 0;
        queue[tail++] = pi;
        return;
      }
      const dist = colorDistance(idx);
      if (dist <= maxDist) {
        visited[pi] = 1;
        alphaMap[pi] = 0;
        queue[tail++] = pi;
      } else if (dist < maxDist + featherBand) {
        const soft = Math.round(((dist - maxDist) / featherBand) * 255);
        alphaMap[pi] = Math.min(alphaMap[pi], soft);
      }
    };

    for (let x = 0; x < width; x++) {
      tryEnqueue(x, 0);
      tryEnqueue(x, height - 1);
    }
    for (let y = 1; y < height - 1; y++) {
      tryEnqueue(0, y);
      tryEnqueue(width - 1, y);
    }

    while (head < tail) {
      const pi = queue[head++];
      const x = pi % width;
      const y = (pi - x) / width;
      tryEnqueue(x + 1, y);
      tryEnqueue(x - 1, y);
      tryEnqueue(x, y + 1);
      tryEnqueue(x, y - 1);
    }
  } else {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const pi = y * width + x;
        const idx = pi * 4;
        if (data[idx + 3] < 10) {
          alphaMap[pi] = 0;
          continue;
        }
        if (isProtected(x, y)) {
          alphaMap[pi] = data[idx + 3];
          continue;
        }
        const dist = colorDistance(idx);
        if (dist <= maxDist) {
          alphaMap[pi] = 0;
        } else if (dist < maxDist + featherBand) {
          alphaMap[pi] = Math.round(((dist - maxDist) / featherBand) * 255);
        } else {
          alphaMap[pi] = data[idx + 3];
        }
      }
    }
  }

  // Strip distant semi-transparent background shadow clouds away from solid subject
  suppressDistantHalos(alphaMap, width, height, 180);

  for (let pi = 0; pi < width * height; pi++) {
    const idx = pi * 4;
    const a = Math.min(data[idx + 3], alphaMap[pi]);
    if (a === 0) {
      outData[idx] = 0;
      outData[idx + 1] = 0;
      outData[idx + 2] = 0;
      outData[idx + 3] = 0;
    } else {
      outData[idx] = data[idx];
      outData[idx + 1] = data[idx + 1];
      outData[idx + 2] = data[idx + 2];
      outData[idx + 3] = a;
    }
  }

  return out;
}

/**
 * Combines Cloud AI polygon segmentation with pixel-level color likelihood
 * and edge smoothing to preserve fine boundaries without distortion.
 */
export function applyGuidedAISegmentation(
  src: ImageData,
  aiPayload: AISegmentationPayload,
  keepRect: KeepRect | null
): ImageData {
  const { width, height, data } = src;
  const out = new ImageData(width, height);
  const outData = out.data;

  // Rasterize AI subjectPolygons & holePolygons onto soft canvas mask
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const mCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
  if (!mCtx) return src;

  mCtx.clearRect(0, 0, width, height);
  mCtx.fillStyle = '#ffffff';

  const polygons = aiPayload.subjectPolygons || [];
  if (polygons.length > 0) {
    for (const poly of polygons) {
      if (!poly || poly.length < 3) continue;
      mCtx.beginPath();
      poly.forEach((pt, idx) => {
        const px = (pt.x / 1000) * width;
        const py = (pt.y / 1000) * height;
        if (idx === 0) mCtx.moveTo(px, py);
        else mCtx.lineTo(px, py);
      });
      mCtx.closePath();
      mCtx.fill();
    }
  } else if (aiPayload.boundingBox) {
    const { xmin, ymin, xmax, ymax } = aiPayload.boundingBox;
    mCtx.fillRect(
      (xmin / 1000) * width,
      (ymin / 1000) * height,
      ((xmax - xmin) / 1000) * width,
      ((ymax - ymin) / 1000) * height
    );
  }

  // Punch out enclosed background holes
  if (aiPayload.holePolygons && aiPayload.holePolygons.length > 0) {
    mCtx.globalCompositeOperation = 'destination-out';
    for (const hole of aiPayload.holePolygons) {
      if (!hole || hole.length < 3) continue;
      mCtx.beginPath();
      hole.forEach((pt, idx) => {
        const px = (pt.x / 1000) * width;
        const py = (pt.y / 1000) * height;
        if (idx === 0) mCtx.moveTo(px, py);
        else mCtx.lineTo(px, py);
      });
      mCtx.closePath();
      mCtx.fill();
    }
    mCtx.globalCompositeOperation = 'source-over';
  }

  // Create blurred soft edge zone canvas
  const blurCanvas = document.createElement('canvas');
  blurCanvas.width = width;
  blurCanvas.height = height;
  const bCtx = blurCanvas.getContext('2d', { willReadFrequently: true });
  if (!bCtx) return src;

  const blurPx = Math.max(4, Math.round(Math.min(width, height) * 0.015));
  bCtx.filter = `blur(${blurPx}px)`;
  bCtx.drawImage(maskCanvas, 0, 0);
  bCtx.filter = 'none';

  const maskData = bCtx.getImageData(0, 0, width, height).data;

  const fgPalette = (aiPayload.foregroundColors || []).map(hexToRgb);
  const bgPalette = (aiPayload.backgroundColors || []).map(hexToRgb);

  const hasKeep = keepRect !== null && keepRect.width > 4 && keepRect.height > 4;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pi = y * width + x;
      const idx = pi * 4;
      const srcA = data[idx + 3];
      if (srcA < 8) {
        outData[idx + 3] = 0;
        continue;
      }

      if (
        hasKeep &&
        x >= keepRect!.x &&
        x <= keepRect!.x + keepRect!.width &&
        y >= keepRect!.y &&
        y <= keepRect!.y + keepRect!.height
      ) {
        outData[idx] = data[idx];
        outData[idx + 1] = data[idx + 1];
        outData[idx + 2] = data[idx + 2];
        outData[idx + 3] = srcA;
        continue;
      }

      const polyAlpha = maskData[idx + 3];
      let finalAlpha = polyAlpha;

      // Refine boundary transition pixels using AI foreground vs background colors
      if (polyAlpha > 15 && polyAlpha < 245 && fgPalette.length > 0 && bgPalette.length > 0) {
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        let minFg = Infinity;
        for (const [fr, fg, fb] of fgPalette) {
          const d = Math.sqrt((r - fr) ** 2 + (g - fg) ** 2 + (b - fb) ** 2);
          if (d < minFg) minFg = d;
        }
        let minBg = Infinity;
        for (const [br, bg, bb] of bgPalette) {
          const d = Math.sqrt((r - br) ** 2 + (g - bg) ** 2 + (b - bb) ** 2);
          if (d < minBg) minBg = d;
        }

        const colorBias = minBg / Math.max(1, minFg + minBg);
        finalAlpha = clampByte(polyAlpha * 0.55 + colorBias * 255 * 0.45);
      }

      if (finalAlpha < 10) {
        outData[idx] = 0;
        outData[idx + 1] = 0;
        outData[idx + 2] = 0;
        outData[idx + 3] = 0;
      } else {
        outData[idx] = data[idx];
        outData[idx + 1] = data[idx + 1];
        outData[idx + 2] = data[idx + 2];
        outData[idx + 3] = Math.min(srcA, finalAlpha);
      }
    }
  }

  return out;
}

/**
 * Applies user's Brush (Restore) & Eraser (Remove) manual deltas non-destructively
 * on top of the automatic mask while restoring original source RGB pixels.
 */
export function applyManualMaskDelta(
  originalSrc: ImageData,
  autoExtracted: ImageData,
  delta: Int8Array
): ImageData {
  const { width, height } = originalSrc;
  const out = new ImageData(width, height);
  const srcD = originalSrc.data;
  const autoD = autoExtracted.data;
  const outD = out.data;

  for (let pi = 0; pi < width * height; pi++) {
    const idx = pi * 4;
    const d = delta[pi];
    if (d === 0) {
      outD[idx] = autoD[idx];
      outD[idx + 1] = autoD[idx + 1];
      outD[idx + 2] = autoD[idx + 2];
      outD[idx + 3] = autoD[idx + 3];
    } else if (d > 0) {
      // Restore brush: blend toward original pixel & full alpha
      const strength = Math.min(1, d / 100);
      const baseA = autoD[idx + 3];
      const newA = Math.round(baseA + (srcD[idx + 3] - baseA) * strength);
      outD[idx] = srcD[idx];
      outD[idx + 1] = srcD[idx + 1];
      outD[idx + 2] = srcD[idx + 2];
      outD[idx + 3] = newA;
    } else {
      // Eraser brush: reduce alpha toward 0
      const strength = Math.min(1, -d / 100);
      const newA = Math.round(autoD[idx + 3] * (1 - strength));
      outD[idx] = autoD[idx];
      outD[idx + 1] = autoD[idx + 1];
      outD[idx + 2] = autoD[idx + 2];
      outD[idx + 3] = newA;
    }
  }

  return out;
}

export function findTransparentTrimBounds(
  imgData: ImageData,
  paddingPx = 4
): CropRect {
  const { width, height, data } = imgData;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = data[(y * width + x) * 4 + 3];
      if (a > 12) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { x: 0, y: 0, width, height };
  }

  const x0 = Math.max(0, minX - paddingPx);
  const y0 = Math.max(0, minY - paddingPx);
  const x1 = Math.min(width, maxX + 1 + paddingPx);
  const y1 = Math.min(height, maxY + 1 + paddingPx);

  return {
    x: x0,
    y: y0,
    width: Math.max(1, x1 - x0),
    height: Math.max(1, y1 - y0),
  };
}

export function hasTransparency(imgData: ImageData): boolean {
  const data = imgData.data;
  for (let i = 3; i < data.length; i += 16) {
    if (data[i] < 250) return true;
  }
  return false;
}

export function unitToPx(value: number, unit: SizeUnit, dpi: number): number {
  const safeVal = Math.max(0.01, Number(value) || 1);
  const safeDpi = Math.max(10, Number(dpi) || 96);
  if (unit === 'px') return Math.max(1, Math.round(safeVal));
  if (unit === 'cm') return Math.max(1, Math.round((safeVal / 2.54) * safeDpi));
  return Math.max(1, Math.round((safeVal / 25.4) * safeDpi));
}

export function pxToUnit(px: number, unit: SizeUnit, dpi: number): number {
  const safePx = Math.max(1, Number(px) || 1);
  const safeDpi = Math.max(10, Number(dpi) || 96);
  if (unit === 'px') return Math.round(safePx);
  if (unit === 'cm') return Number(((safePx / safeDpi) * 2.54).toFixed(2));
  return Number(((safePx / safeDpi) * 25.4).toFixed(1));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Progressive multi-step canvas resize so thin signature strokes stay crisp when downscaling.
 */
function drawSteppedImage(
  sourceCanvas: HTMLCanvasElement,
  targetCtx: CanvasRenderingContext2D,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  let curCanvas = sourceCanvas;
  let curW = sourceCanvas.width;
  let curH = sourceCanvas.height;

  while (curW * 0.5 > dw * 1.2 && curH * 0.5 > dh * 1.2) {
    const nextW = Math.max(1, Math.round(curW * 0.5));
    const nextH = Math.max(1, Math.round(curH * 0.5));
    const stepCanvas = document.createElement('canvas');
    stepCanvas.width = nextW;
    stepCanvas.height = nextH;
    const sCtx = stepCanvas.getContext('2d');
    if (!sCtx) break;
    sCtx.imageSmoothingEnabled = true;
    sCtx.imageSmoothingQuality = 'high';
    sCtx.drawImage(curCanvas, 0, 0, nextW, nextH);
    curCanvas = stepCanvas;
    curW = nextW;
    curH = nextH;
  }

  targetCtx.imageSmoothingEnabled = true;
  targetCtx.imageSmoothingQuality = 'high';
  targetCtx.drawImage(curCanvas, dx, dy, dw, dh);
}

export async function renderExportCanvas(params: {
  processedImageData: ImageData;
  cropRect: CropRect | null;
  subjectTransform: SubjectTransform;
  background: BackgroundSettings;
  resize: ResizeSettings;
  exportSettings: ExportSettings;
}): Promise<{ canvas: HTMLCanvasElement; widthPx: number; heightPx: number }> {
  const {
    processedImageData,
    cropRect,
    subjectTransform,
    background,
    resize,
    exportSettings,
  } = params;

  // 1. Put processed ImageData onto an intermediate canvas, applying crop
  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = processedImageData.width;
  fullCanvas.height = processedImageData.height;
  const fullCtx = fullCanvas.getContext('2d');
  if (!fullCtx) throw new Error('CANVAS_ERROR');
  fullCtx.putImageData(processedImageData, 0, 0);

  const effectiveCrop =
    cropRect ||
    (exportSettings.autoTrim
      ? findTransparentTrimBounds(processedImageData, 10)
      : null);

  const crop: CropRect = effectiveCrop
    ? {
        x: Math.max(0, Math.round(effectiveCrop.x)),
        y: Math.max(0, Math.round(effectiveCrop.y)),
        width: Math.max(1, Math.round(effectiveCrop.width)),
        height: Math.max(1, Math.round(effectiveCrop.height)),
      }
    : { x: 0, y: 0, width: fullCanvas.width, height: fullCanvas.height };

  const croppedCanvas = document.createElement('canvas');
  croppedCanvas.width = crop.width;
  croppedCanvas.height = crop.height;
  const cCtx = croppedCanvas.getContext('2d');
  if (!cCtx) throw new Error('CANVAS_ERROR');
  cCtx.drawImage(
    fullCanvas,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    crop.width,
    crop.height
  );

  // 2. Compute target output dimensions
  let outW = crop.width;
  let outH = crop.height;
  if (resize.enabled) {
    outW = Math.min(8000, Math.max(1, unitToPx(resize.widthValue, resize.unit, resize.dpi)));
    outH = Math.min(8000, Math.max(1, unitToPx(resize.heightValue, resize.unit, resize.dpi)));
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) throw new Error('CANVAS_ERROR');

  // 3. Draw background layer
  const isJpg = exportSettings.format === 'jpg';
  if (background.option === 'white') {
    outCtx.fillStyle = '#ffffff';
    outCtx.fillRect(0, 0, outW, outH);
  } else if (background.option === 'black') {
    outCtx.fillStyle = '#000000';
    outCtx.fillRect(0, 0, outW, outH);
  } else if (background.option === 'custom-color') {
    outCtx.fillStyle = background.customColor || '#ffffff';
    outCtx.fillRect(0, 0, outW, outH);
  } else if (background.option === 'custom-image' && background.customImageUrl) {
    try {
      const bgImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('BG_LOAD_ERROR'));
        el.src = background.customImageUrl!;
      });
      const scaleCover = Math.max(outW / bgImg.width, outH / bgImg.height);
      const bw = bgImg.width * scaleCover;
      const bh = bgImg.height * scaleCover;
      outCtx.drawImage(bgImg, (outW - bw) / 2, (outH - bh) / 2, bw, bh);
    } catch {
      if (isJpg) {
        outCtx.fillStyle = exportSettings.jpgBackgroundColor || '#ffffff';
        outCtx.fillRect(0, 0, outW, outH);
      }
    }
  } else if (isJpg) {
    // Transparent background exported as JPG -> composite onto selected JPG background color
    outCtx.fillStyle = exportSettings.jpgBackgroundColor || '#ffffff';
    outCtx.fillRect(0, 0, outW, outH);
  }

  // 4. Composite foreground subject with chosen FitMode (zero accidental stretching)
  const srcRatio = crop.width / crop.height;
  const dstRatio = outW / outH;
  const fitMode: FitMode = resize.enabled ? resize.fitMode : 'contain';

  let drawW = outW;
  let drawH = outH;

  if (fitMode === 'contain' || fitMode === 'resize-no-stretch') {
    if (srcRatio > dstRatio) {
      drawW = outW;
      drawH = outW / srcRatio;
    } else {
      drawH = outH;
      drawW = outH * srcRatio;
    }
  } else if (fitMode === 'pad') {
    const padScale = 0.86;
    const availW = outW * padScale;
    const availH = outH * padScale;
    if (srcRatio > availW / availH) {
      drawW = availW;
      drawH = availW / srcRatio;
    } else {
      drawH = availH;
      drawW = availH * srcRatio;
    }
  } else if (fitMode === 'cover' || fitMode === 'crop') {
    if (srcRatio > dstRatio) {
      drawH = outH;
      drawW = outH * srcRatio;
    } else {
      drawW = outW;
      drawH = outW / srcRatio;
    }
  }

  const offsetRatioX = subjectTransform.offsetX * (outW / Math.max(1, crop.width));
  const offsetRatioY = subjectTransform.offsetY * (outH / Math.max(1, crop.height));
  const dx = (outW - drawW) / 2 + offsetRatioX;
  const dy = (outH - drawH) / 2 + offsetRatioY;

  drawSteppedImage(croppedCanvas, outCtx, dx, dy, drawW, drawH);

  return { canvas: outCanvas, widthPx: outW, heightPx: outH };
}

export async function exportCanvasToBlob(
  canvas: HTMLCanvasElement,
  format: 'png' | 'jpg' | 'webp',
  jpgQuality: number
): Promise<Blob> {
  const mime =
    format === 'png'
      ? 'image/png'
      : format === 'webp'
      ? 'image/webp'
      : 'image/jpeg';
  const quality =
    format === 'png' ? undefined : Math.min(1, Math.max(0.1, jpgQuality / 100));

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('EXPORT_FAILED'));
        else resolve(blob);
      },
      mime,
      quality
    );
  });
}
