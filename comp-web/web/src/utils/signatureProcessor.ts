export type SignatureInkColor = 'black' | 'navy' | 'blue' | 'red' | 'original';

export const SIGNATURE_INK_OPTIONS: {
  id: SignatureInkColor;
  label: string;
  hex: string;
  rgb: readonly [number, number, number] | null;
}[] = [
  { id: 'black', label: '纯黑', hex: '#111827', rgb: [17, 24, 39] },
  { id: 'navy', label: '蓝黑钢笔', hex: '#1a365d', rgb: [26, 54, 93] },
  { id: 'blue', label: '签字蓝', hex: '#1d4ed8', rgb: [29, 78, 216] },
  { id: 'red', label: '印章红', hex: '#b91c1c', rgb: [185, 28, 28] },
  { id: 'original', label: '保留原色', hex: '#64748b', rgb: null },
];

export interface SignatureProcessOptions {
  threshold: number;
  contrast: number;
  bolden: boolean;
  inkColor: SignatureInkColor;
  autoCrop: boolean;
  padding?: number;
}

export interface ProcessedSignaturePixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  hasInk: boolean;
}

function estimatePercentile32(bins: Uint32Array, total: number, percentile: number): number {
  if (total === 0) return 255;
  const target = Math.floor(total * percentile);
  let acc = 0;
  for (let b = 0; b < 32; b++) {
    acc += bins[b]!;
    if (acc >= target) {
      return Math.min(255, b * 8 + 4);
    }
  }
  return 255;
}

/**
 * Pure pixel-buffer background removal for photographed handwritten signatures.
 * Uses local paper-brightness estimation so uneven shadows do not leave gray patches.
 */
export function processSignaturePixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: SignatureProcessOptions,
): ProcessedSignaturePixels {
  const totalPixels = width * height;
  if (totalPixels === 0) {
    return { data: new Uint8ClampedArray(0), width, height, hasInk: false };
  }

  const lum = new Float32Array(totalPixels);
  const globalBins = new Uint32Array(32);

  for (let i = 0; i < totalPixels; i++) {
    const p = i * 4;
    const a = rgba[p + 3]!;
    const l =
      a < 10
        ? 255
        : 0.299 * rgba[p]! + 0.587 * rgba[p + 1]! + 0.114 * rgba[p + 2]!;
    lum[i] = l;
    const bin = Math.min(31, Math.max(0, Math.floor(l / 8)));
    globalBins[bin]! += 1;
  }

  const globalPaperBg = estimatePercentile32(globalBins, totalPixels, 0.85);
  const minCellBg = globalPaperBg * 0.72;

  const cols = Math.min(20, Math.max(4, Math.round(width / 48)));
  const rows = Math.min(20, Math.max(4, Math.round(height / 48)));
  const gridBg = new Float32Array(cols * rows);
  const cellBins = new Uint32Array(32);

  for (let r = 0; r < rows; r++) {
    const y0 = Math.floor((r * height) / rows);
    const y1 = Math.max(y0 + 1, Math.floor(((r + 1) * height) / rows));
    for (let c = 0; c < cols; c++) {
      const x0 = Math.floor((c * width) / cols);
      const x1 = Math.max(x0 + 1, Math.floor(((c + 1) * width) / cols));
      cellBins.fill(0);
      let count = 0;
      for (let y = y0; y < y1; y++) {
        const rowOffset = y * width;
        for (let x = x0; x < x1; x++) {
          const bin = Math.min(31, Math.max(0, Math.floor(lum[rowOffset + x]! / 8)));
          cellBins[bin]! += 1;
          count++;
        }
      }
      const cellPaper = estimatePercentile32(cellBins, count, 0.85);
      gridBg[r * cols + c] = Math.max(minCellBg, cellPaper);
    }
  }

  const alphaBuf = new Uint8ClampedArray(totalPixels);
  const low = options.threshold * 0.65;
  const high = options.threshold * 1.45;
  const span = Math.max(8, high - low);
  const invContrast = 1 / Math.max(0.5, options.contrast);

  for (let y = 0; y < height; y++) {
    const gy = ((y + 0.5) / height) * rows - 0.5;
    const r0 = Math.max(0, Math.min(rows - 1, Math.floor(gy)));
    const r1 = Math.max(0, Math.min(rows - 1, r0 + 1));
    const fy = Math.max(0, Math.min(1, gy - r0));

    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (rgba[idx * 4 + 3]! < 10) continue;

      const gx = ((x + 0.5) / width) * cols - 0.5;
      const c0 = Math.max(0, Math.min(cols - 1, Math.floor(gx)));
      const c1 = Math.max(0, Math.min(cols - 1, c0 + 1));
      const fx = Math.max(0, Math.min(1, gx - c0));

      const top = gridBg[r0 * cols + c0]! * (1 - fx) + gridBg[r0 * cols + c1]! * fx;
      const bot = gridBg[r1 * cols + c0]! * (1 - fx) + gridBg[r1 * cols + c1]! * fx;
      const localBg = top * (1 - fy) + bot * fy;

      const delta = localBg - lum[idx]!;
      if (delta <= low) continue;

      const t = Math.min(1, (delta - low) / span);
      alphaBuf[idx] = Math.min(255, Math.round(Math.pow(t, invContrast) * 255));
    }
  }

  let finalAlpha = alphaBuf;
  const sourceRgbIndex = new Int32Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) sourceRgbIndex[i] = i;

  if (options.bolden) {
    const dilated = new Uint8ClampedArray(totalPixels);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        let maxA = alphaBuf[idx]!;
        let bestIdx = idx;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            const nIdx = ny * width + nx;
            const na = alphaBuf[nIdx]!;
            if (na > maxA) {
              maxA = na;
              bestIdx = nIdx;
            }
          }
        }
        dilated[idx] = maxA;
        sourceRgbIndex[idx] = bestIdx;
      }
    }
    finalAlpha = dilated;
  }

  const presetRgb =
    SIGNATURE_INK_OPTIONS.find((item) => item.id === options.inkColor)?.rgb ?? null;
  const out = new Uint8ClampedArray(totalPixels * 4);

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const a = finalAlpha[idx]!;
      if (a === 0) continue;

      const p = idx * 4;
      if (presetRgb) {
        out[p] = presetRgb[0];
        out[p + 1] = presetRgb[1];
        out[p + 2] = presetRgb[2];
      } else {
        const srcP = sourceRgbIndex[idx]! * 4;
        out[p] = rgba[srcP]!;
        out[p + 1] = rgba[srcP + 1]!;
        out[p + 2] = rgba[srcP + 2]!;
      }
      out[p + 3] = a;

      if (a >= 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const hasInk = maxX >= minX && maxY >= minY;
  if (!options.autoCrop || !hasInk) {
    return { data: out, width, height, hasInk };
  }

  const pad = Math.max(0, options.padding ?? 16);
  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const outW = cropW + pad * 2;
  const outH = cropH + pad * 2;
  const cropped = new Uint8ClampedArray(outW * outH * 4);

  for (let y = 0; y < cropH; y++) {
    const srcStart = ((minY + y) * width + minX) * 4;
    const dstStart = ((y + pad) * outW + pad) * 4;
    cropped.set(out.subarray(srcStart, srcStart + cropW * 4), dstStart);
  }

  return { data: cropped, width: outW, height: outH, hasInk: true };
}

/** Auto-crop a transparent drawing canvas to its non-empty ink bounding box + padding. */
export function cropTransparentCanvas(
  canvas: HTMLCanvasElement,
  padding = 16,
): { dataUrl: string; width: number; height: number; hasInk: boolean } {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height, hasInk: false };
  }

  const { width, height } = canvas;
  const imgData = ctx.getImageData(0, 0, width, height);
  const { data } = imgData;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3]! >= 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { dataUrl: '', width: 0, height: 0, hasInk: false };
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW + padding * 2;
  outCanvas.height = cropH + padding * 2;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    return { dataUrl: canvas.toDataURL('image/png'), width, height, hasInk: true };
  }

  outCtx.drawImage(canvas, minX, minY, cropW, cropH, padding, padding, cropW, cropH);
  return {
    dataUrl: outCanvas.toDataURL('image/png'),
    width: outCanvas.width,
    height: outCanvas.height,
    hasInk: true,
  };
}

/** Render an uploaded image element through rotation + background removal into a transparent PNG. */
export function renderPhotoSignatureDataUrl(
  img: HTMLImageElement,
  options: SignatureProcessOptions & { rotation?: 0 | 90 | 180 | 270; maxDimension?: number },
): { dataUrl: string; width: number; height: number; hasInk: boolean } {
  const rotation = options.rotation ?? 0;
  const maxDim = options.maxDimension ?? 1400;
  const rawW = img.naturalWidth || img.width;
  const rawH = img.naturalHeight || img.height;

  const scale = Math.min(1, maxDim / Math.max(1, rawW, rawH));
  const scaledW = Math.max(1, Math.round(rawW * scale));
  const scaledH = Math.max(1, Math.round(rawH * scale));
  const rotatedSwap = rotation === 90 || rotation === 270;
  const canvasW = rotatedSwap ? scaledH : scaledW;
  const canvasH = rotatedSwap ? scaledW : scaledH;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = canvasW;
  srcCanvas.height = canvasH;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) {
    return { dataUrl: '', width: 0, height: 0, hasInk: false };
  }

  srcCtx.save();
  srcCtx.translate(canvasW / 2, canvasH / 2);
  srcCtx.rotate((rotation * Math.PI) / 180);
  srcCtx.drawImage(img, -scaledW / 2, -scaledH / 2, scaledW, scaledH);
  srcCtx.restore();

  const srcPixels = srcCtx.getImageData(0, 0, canvasW, canvasH);
  const processed = processSignaturePixels(srcPixels.data, canvasW, canvasH, options);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.max(1, processed.width);
  outCanvas.height = Math.max(1, processed.height);
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx || processed.width === 0 || processed.height === 0) {
    return { dataUrl: '', width: 0, height: 0, hasInk: false };
  }

  const outImg = new ImageData(new Uint8ClampedArray(processed.data), processed.width, processed.height);
  outCtx.putImageData(outImg, 0, 0);

  return {
    dataUrl: outCanvas.toDataURL('image/png'),
    width: processed.width,
    height: processed.height,
    hasInk: processed.hasInk,
  };
}
