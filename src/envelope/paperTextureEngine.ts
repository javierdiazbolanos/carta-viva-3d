import * as THREE from 'three';
import {
  BackdropPresetId,
  EnvelopeConfig,
  getBackdropPreset,
  getPaperTonePreset,
  LinerStyle,
  PaperBitmapPresetId,
  PrintStyle,
} from '../types/envelope';
import {
  computeScharrNormalMap,
  derivePaperPbrMaps,
  extractNormalizedHeightfield,
  hexToRgb,
  makeSeamlessTileRgba,
} from './paperMath';
import { PAPER_BITMAP_ASSET_URLS } from './paperBitmapAssets';

/** Per-texture optical & tactile profile so each of the 4 curated stocks reads unmistakably distinct */
const PRESET_TACTILE_PROFILE: Record<
  PaperBitmapPresetId,
  {
    contrastBoost: number;
    normalStrength: number;
    repeatMult: number;
    blendFraction: number;
  }
> = {
  'cotton-350': {
    contrastBoost: 0.9,
    normalStrength: 2.35,
    repeatMult: 2.3,
    blendFraction: 0.14,
  },
  'linen-laid': {
    contrastBoost: 1.45,
    normalStrength: 3.4,
    repeatMult: 2.15,
    blendFraction: 0.11,
  },
  'handmade-fibers': {
    contrastBoost: 1.65,
    normalStrength: 3.85,
    repeatMult: 1.65,
    blendFraction: 0.15,
  },
  'vintage-parchment': {
    contrastBoost: 1.85,
    normalStrength: 2.55,
    repeatMult: 1.35,
    blendFraction: 0.18,
  },
  custom: {
    contrastBoost: 1.3,
    normalStrength: 3.0,
    repeatMult: 2.0,
    blendFraction: 0.15,
  },
};

// Deterministic PRNG for reproducible organic paper fibers
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tileable 2D value noise for seamless RepeatWrapping paper grain
function createTileableNoise(gridSize: number, seed: number) {
  const rand = mulberry32(seed);
  const grid = new Float32Array(gridSize * gridSize);
  for (let i = 0; i < grid.length; i++) {
    grid[i] = rand();
  }

  return (u: number, v: number): number => {
    const gx = (((u * gridSize) % gridSize) + gridSize) % gridSize;
    const gy = (((v * gridSize) % gridSize) + gridSize) % gridSize;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const x1 = (x0 + 1) % gridSize;
    const y1 = (y0 + 1) % gridSize;
    const fx = gx - x0;
    const fy = gy - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);

    const n00 = grid[y0 * gridSize + x0];
    const n10 = grid[y0 * gridSize + x1];
    const n01 = grid[y1 * gridSize + x0];
    const n11 = grid[y1 * gridSize + x1];

    const nx0 = n00 + (n10 - n00) * sx;
    const nx1 = n01 + (n11 - n01) * sx;
    return nx0 + (nx1 - nx0) * sy;
  };
}

/**
 * Generates a tileable grayscale bitmap ImageData for one of the 4 editorial paper presets.
 */
function synthesizePresetBitmap(
  preset: Exclude<PaperBitmapPresetId, 'custom'>,
  size: number
): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const nLow = createTileableNoise(12, preset.length * 131 + 17);
  const nMid = createTileableNoise(36, preset.length * 257 + 41);
  const nHigh = createTileableNoise(96, preset.length * 509 + 73);
  const nMicro = createTileableNoise(220, preset.length * 911 + 19);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let h = 0.5;

      if (preset === 'cotton-350') {
        // Soft cold-pressed 350gsm cotton: pillowy multi-octave cellulose pulp
        h =
          nLow(u, v) * 0.28 +
          nMid(u, v) * 0.36 +
          nHigh(u, v) * 0.24 +
          nMicro(u, v) * 0.12;
      } else if (preset === 'linen-laid') {
        // Traditional laid paper: fine horizontal laid lines + spaced vertical chain ridges
        const laidWave = Math.sin(v * Math.PI * 2 * 54) * 0.5 + 0.5;
        const chainLine = Math.pow(Math.abs(Math.sin(u * Math.PI * 6)), 18);
        const fineGrain = nMid(u, v) * 0.45 + nHigh(u, v) * 0.35 + nMicro(u, v) * 0.2;
        h = fineGrain * 0.55 + laidWave * 0.34 + (1 - chainLine) * 0.11;
      } else if (preset === 'vintage-parchment') {
        // Organic marbled parchment fallback: soft cloudy mineral mottling + subtle veins
        const cloud = nLow(u, v) * 0.56 + nMid(u, v) * 0.28 + nHigh(u, v) * 0.16;
        h = cloud * cloud * (3 - 2 * cloud);
      } else {
        // Handmade fibers fallback: organic pulp variation + directional fiber mottling
        const pulp =
          nLow(u, v) * 0.36 +
          nMid(u, v) * 0.32 +
          nHigh(u, v) * 0.2 +
          nMicro(u, v) * 0.12;
        h = pulp;
      }

      const byte = Math.max(0, Math.min(255, Math.round(h * 255)));
      const idx = (y * size + x) * 4;
      data[idx] = byte;
      data[idx + 1] = byte;
      data[idx + 2] = byte;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  // Add subtle wrapped organic cotton / handmade fiber strands directly onto the bitmap
  const rand = mulberry32(preset === 'handmade-fibers' ? 9941 : 4129);
  const fiberCount =
    preset === 'handmade-fibers'
      ? Math.round(size * 0.7)
      : preset === 'cotton-350'
        ? Math.round(size * 0.28)
        : Math.round(size * 0.14);

  ctx.lineCap = 'round';
  for (let i = 0; i < fiberCount; i++) {
    const x0 = rand() * size;
    const y0 = rand() * size;
    const angle = rand() * Math.PI * 2;
    const len = (preset === 'handmade-fibers' ? 14 : 8) + rand() * (preset === 'handmade-fibers' ? 28 : 14);
    const bend = (rand() - 0.5) * 10;
    const x1 = x0 + Math.cos(angle) * len;
    const y1 = y0 + Math.sin(angle) * len;
    const cx = (x0 + x1) * 0.5 - Math.sin(angle) * bend;
    const cy = (y0 + y1) * 0.5 + Math.cos(angle) * bend;
    const bright = rand() > 0.45;
    const alpha = preset === 'handmade-fibers' ? 0.14 + rand() * 0.18 : 0.06 + rand() * 0.08;
    ctx.strokeStyle = bright ? `rgba(255,255,255,${alpha})` : `rgba(40,35,30,${alpha * 0.9})`;
    ctx.lineWidth = preset === 'handmade-fibers' ? 0.8 + rand() * 1.1 : 0.6 + rand() * 0.6;

    // Draw wrapped across tile edges for seamless RepeatWrapping
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.moveTo(x0 + ox, y0 + oy);
        ctx.quadraticCurveTo(cx + ox, cy + oy, x1 + ox, y1 + oy);
        ctx.stroke();
      }
    }
  }

  return ctx.getImageData(0, 0, size, size);
}

export interface PaperPbrBundle {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  aoMap: THREE.DataTexture;
  /** Subtle tiled paper grain data URL for matching the HTML RSVP form surface */
  cssGrainDataUrl: string;
  dispose: () => void;
}

const presetBitmapCache = new Map<string, ImageData>();

async function loadImageBitmapData(
  url: string,
  size: number,
  blendFraction = 0.15
): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, size, size);
      try {
        const raw = ctx.getImageData(0, 0, size, size);
        const seamless = makeSeamlessTileRgba(raw.data, size, size, blendFraction);
        resolve(new ImageData(new Uint8ClampedArray(seamless), size, size));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('No se pudo cargar el bitmap de papel.'));
    img.src = url;
  });
}

function downsampleImageData(src: ImageData, targetSize: number): ImageData {
  if (src.width === targetSize && src.height === targetSize) return src;
  const sCanvas = document.createElement('canvas');
  sCanvas.width = src.width;
  sCanvas.height = src.height;
  sCanvas.getContext('2d')!.putImageData(src, 0, 0);

  const dCanvas = document.createElement('canvas');
  dCanvas.width = targetSize;
  dCanvas.height = targetSize;
  const dCtx = dCanvas.getContext('2d')!;
  dCtx.drawImage(sCanvas, 0, 0, targetSize, targetSize);
  return dCtx.getImageData(0, 0, targetSize, targetSize);
}

function createTiledDataTexture(
  data: Uint8ClampedArray,
  size: number,
  colorSpace: THREE.ColorSpace,
  anisotropy: number,
  repeat: number
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function buildCssGrainPreview(albedo: Uint8ClampedArray, size: number): string {
  const previewSize = Math.min(256, size);
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = size;
  srcCanvas.height = size;
  const sCtx = srcCanvas.getContext('2d')!;
  const imgData = new ImageData(new Uint8ClampedArray(albedo), size, size);
  sCtx.putImageData(imgData, 0, 0);

  const out = document.createElement('canvas');
  out.width = previewSize;
  out.height = previewSize;
  const oCtx = out.getContext('2d')!;
  oCtx.drawImage(srcCanvas, 0, 0, previewSize, previewSize);
  return out.toDataURL('image/png');
}

export async function generatePaperPbrBundle(
  config: EnvelopeConfig,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): Promise<PaperPbrBundle> {
  const size = isSoftwareGl ? 256 : 512;
  const profile =
    PRESET_TACTILE_PROFILE[config.paperBitmapPreset] ?? PRESET_TACTILE_PROFILE['cotton-350'];
  let sourceImageData: ImageData;

  if (config.paperBitmapPreset === 'custom' && config.customPaperBitmapUrl) {
    const customCacheKey = `custom:${config.customPaperBitmapUrl}:${size}`;
    const cachedCustom = presetBitmapCache.get(customCacheKey);
    if (cachedCustom) {
      sourceImageData = cachedCustom;
    } else {
      try {
        sourceImageData = await loadImageBitmapData(
          config.customPaperBitmapUrl,
          size,
          profile.blendFraction
        );
        presetBitmapCache.set(customCacheKey, sourceImageData);
        presetBitmapCache.set(
          `custom:${config.customPaperBitmapUrl}:256`,
          downsampleImageData(sourceImageData, 256)
        );
      } catch {
        sourceImageData = await loadCachedPresetBitmap('cotton-350', size);
      }
    }
  } else {
    const presetKey =
      config.paperBitmapPreset === 'custom' ? 'cotton-350' : config.paperBitmapPreset;
    sourceImageData = await loadCachedPresetBitmap(presetKey, size);
  }

  const heightfield = extractNormalizedHeightfield(sourceImageData.data, size, size);
  const paper = getPaperTonePreset(config.paperTone);
  const pbr = derivePaperPbrMaps(
    heightfield,
    size,
    size,
    paper.hex,
    config.paperGrainOpacity,
    profile.contrastBoost
  );
  const normalRgba = computeScharrNormalMap(heightfield, size, size, profile.normalStrength);

  const repeat = config.paperTextureScale * profile.repeatMult;
  const map = createTiledDataTexture(pbr.albedo, size, THREE.SRGBColorSpace, maxAnisotropy, repeat);
  const normalMap = createTiledDataTexture(normalRgba, size, THREE.NoColorSpace, maxAnisotropy, repeat);
  const roughnessMap = createTiledDataTexture(pbr.roughness, size, THREE.NoColorSpace, maxAnisotropy, repeat);
  const aoMap = createTiledDataTexture(pbr.ao, size, THREE.NoColorSpace, maxAnisotropy, repeat);
  const cssGrainDataUrl = buildCssGrainPreview(pbr.albedo, size);

  return {
    map,
    normalMap,
    roughnessMap,
    aoMap,
    cssGrainDataUrl,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
    },
  };
}

async function loadCachedPresetBitmap(
  preset: Exclude<PaperBitmapPresetId, 'custom'>,
  size: number
): Promise<ImageData> {
  const key = `${preset}-${size}`;
  const existing = presetBitmapCache.get(key);
  if (existing) return existing;

  const assetUrl = PAPER_BITMAP_ASSET_URLS[preset];
  const profile = PRESET_TACTILE_PROFILE[preset];
  if (assetUrl) {
    try {
      const loaded = await loadImageBitmapData(assetUrl, size, profile.blendFraction);
      presetBitmapCache.set(key, loaded);
      if (size !== 256) {
        presetBitmapCache.set(`${preset}-256`, downsampleImageData(loaded, 256));
      }
      return loaded;
    } catch {
      // Fall back gracefully to procedural tileable synthesis if image decode fails
    }
  }

  const synth = synthesizePresetBitmap(preset, size);
  presetBitmapCache.set(key, synth);
  if (size !== 256) {
    presetBitmapCache.set(`${preset}-256`, downsampleImageData(synth, 256));
  }
  return synth;
}

function getCachedPresetBitmap(
  preset: PaperBitmapPresetId,
  size: number,
  customUrl?: string
): ImageData {
  if (preset === 'custom' && customUrl) {
    const customCached = presetBitmapCache.get(`custom:${customUrl}:${size}`);
    if (customCached) return customCached;
  }
  const safePreset: Exclude<PaperBitmapPresetId, 'custom'> =
    preset === 'custom' ? 'cotton-350' : preset;
  const key = `${safePreset}-${size}`;
  let cached = presetBitmapCache.get(key);
  if (!cached) {
    cached = synthesizePresetBitmap(safePreset, size);
    presetBitmapCache.set(key, cached);
  }
  return cached;
}

export interface FrontAddressingTextures {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates high-res typography addressing maps for the envelope front:
 * - Supports Ink Charcoal, Blind/Tinted Letterpress Deboss, and Metallic Gold Foil.
 * - Composites the typography with the real paper heightfield so letterpress literally indents into the fibers!
 */
export function createFrontAddressingTextures(
  config: EnvelopeConfig,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): FrontAddressingTextures {
  const width = isSoftwareGl ? 768 : 1200;
  const height = isSoftwareGl ? 524 : 820;
  const paper = getPaperTonePreset(config.paperTone);

  // 1. Albedo Canvas
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const ctx = albedoCanvas.getContext('2d')!;
  ctx.fillStyle = paper.hex;
  ctx.fillRect(0, 0, width, height);

  // 2. Photographic seamless paper micro-grain blended into front canvas so it matches the back seamlessly
  const grainSize = 256;
  const profile =
    PRESET_TACTILE_PROFILE[config.paperBitmapPreset] ?? PRESET_TACTILE_PROFILE['cotton-350'];
  const presetBitmap = getCachedPresetBitmap(
    config.paperBitmapPreset,
    grainSize,
    config.customPaperBitmapUrl
  );
  const grainH = extractNormalizedHeightfield(presetBitmap.data, grainSize, grainSize);
  const grainPbr = derivePaperPbrMaps(
    grainH,
    grainSize,
    grainSize,
    paper.hex,
    config.paperGrainOpacity,
    profile.contrastBoost
  );

  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = grainSize;
  tileCanvas.height = grainSize;
  tileCanvas.getContext('2d')!.putImageData(
    new ImageData(new Uint8ClampedArray(grainPbr.albedo), grainSize, grainSize),
    0,
    0
  );

  const pattern = ctx.createPattern(tileCanvas, 'repeat');
  if (pattern) {
    ctx.save();
    const scale = 2.0 / Math.max(0.5, config.paperTextureScale * profile.repeatMult);
    ctx.scale(scale, scale);
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, width / scale, height / scale);
    ctx.restore();
  }

  // Soft directional pillowed studio tone + subtle folded-paper edge cushion AO
  const grad = ctx.createRadialGradient(
    width * 0.4,
    height * 0.36,
    width * 0.06,
    width * 0.52,
    height * 0.54,
    width * 0.72
  );
  grad.addColorStop(0, paper.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,254,250,0.12)');
  grad.addColorStop(0.62, 'rgba(0,0,0,0)');
  grad.addColorStop(1, paper.isDark ? 'rgba(0,0,0,0.22)' : 'rgba(56,44,32,0.085)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Delicate folded-edge micro-shading along the outer 2.6% cushion perimeter (top/left catch light, right/bottom softly shade)
  const edgeShade = paper.isDark ? 'rgba(0,0,0,0.24)' : 'rgba(54,42,30,0.095)';
  const edgeLight = paper.isDark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.26)';
  const topB = ctx.createLinearGradient(0, 0, 0, height * 0.032);
  topB.addColorStop(0, edgeLight);
  topB.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topB;
  ctx.fillRect(0, 0, width, height * 0.035);

  const leftB = ctx.createLinearGradient(0, 0, width * 0.024, 0);
  leftB.addColorStop(0, edgeLight);
  leftB.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = leftB;
  ctx.fillRect(0, 0, width * 0.026, height);

  const botB = ctx.createLinearGradient(0, height, 0, height * 0.962);
  botB.addColorStop(0, edgeShade);
  botB.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = botB;
  ctx.fillRect(0, height * 0.96, width, height * 0.04);

  const rightB = ctx.createLinearGradient(width, 0, width * 0.972, 0);
  rightB.addColorStop(0, edgeShade);
  rightB.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rightB;
  ctx.fillRect(width * 0.97, 0, width * 0.03, height);

  // 3. Mask & metallic canvases for typography, ornamental gold frame, sender header & postmark
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const mCtx = maskCanvas.getContext('2d')!;
  mCtx.fillStyle = '#000000';
  mCtx.fillRect(0, 0, width, height);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#E5E5E5'; // matte cotton ~0.90
  rCtx.fillRect(0, 0, width, height);

  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = width;
  metalCanvas.height = height;
  const metCtx = metalCanvas.getContext('2d')!;
  metCtx.fillStyle = '#000000';
  metCtx.fillRect(0, 0, width, height);

  const s = width / 1200;

  // 3a. Couture Double Ornamental Gold Hairline Frame (outer crisp line + inner dotted gold rule)
  const drawOrnamentalFrame = (
    targetCtx: CanvasRenderingContext2D,
    outerColor: string,
    innerColor: string
  ) => {
    const padOuter = 38 * s;
    const padInner = 51 * s;
    targetCtx.save();
    targetCtx.strokeStyle = outerColor;
    targetCtx.lineWidth = Math.max(1.4, 2.2 * s);
    targetCtx.beginPath();
    targetCtx.roundRect(padOuter, padOuter, width - padOuter * 2, height - padOuter * 2, 10 * s);
    targetCtx.stroke();

    targetCtx.strokeStyle = innerColor;
    targetCtx.lineWidth = Math.max(1.1, 1.55 * s);
    targetCtx.setLineDash([4.2 * s, 4.4 * s]);
    targetCtx.beginPath();
    targetCtx.roundRect(padInner, padInner, width - padInner * 2, height - padInner * 2, 7 * s);
    targetCtx.stroke();
    targetCtx.restore();
  };

  const frameOuterCol = paper.isDark ? 'rgba(222, 198, 146, 0.78)' : 'rgba(166, 138, 86, 0.86)';
  const frameInnerCol = paper.isDark ? 'rgba(218, 194, 142, 0.58)' : 'rgba(174, 148, 98, 0.68)';
  drawOrnamentalFrame(ctx, frameOuterCol, frameInnerCol);
  drawOrnamentalFrame(rCtx, '#525252', '#606060');
  drawOrnamentalFrame(metCtx, '#C4C4C4', '#A8A8A8');

  // 3b. Top-Left Sender & Event Name Header (crisp editorial letterpress inside upper-left corner)
  const drawTopLeftSender = (
    targetCtx: CanvasRenderingContext2D,
    eyebrowColor: string,
    titleColor: string,
    offsetY = 0
  ) => {
    const sx = 92 * s;
    const sy = 114 * s + offsetY;
    targetCtx.save();
    targetCtx.textAlign = 'left';
    targetCtx.textBaseline = 'alphabetic';

    if (config.senderEyebrow.trim()) {
      const spacedEyebrow = config.senderEyebrow.trim().toUpperCase().split('').join('\u200A');
      targetCtx.fillStyle = eyebrowColor;
      targetCtx.font = `600 ${Math.round(20 * s)}px "Plus Jakarta Sans", sans-serif`;
      targetCtx.fillText(spacedEyebrow, sx, sy);
    }

    if (config.invitationTitle.trim()) {
      targetCtx.fillStyle = titleColor;
      targetCtx.font = `italic 500 ${Math.round(43 * s)}px "Cormorant Garamond", Georgia, serif`;
      targetCtx.fillText(config.invitationTitle.trim(), sx + 22 * s, sy + 48 * s);
    }
    targetCtx.restore();
  };

  const senderEyebrowInk = paper.isDark ? '#E2DACD' : '#2E2822';
  const senderTitleInk = paper.isDark ? '#F5F0E6' : '#1E1915';
  if (config.printStyle === 'letterpress') {
    const rimCol = paper.isDark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.74)';
    const shCol = paper.isDark ? 'rgba(0,0,0,0.52)' : 'rgba(38,30,22,0.24)';
    drawTopLeftSender(ctx, rimCol, rimCol, 1.1 * s);
    drawTopLeftSender(ctx, shCol, shCol, -0.9 * s);
  }
  drawTopLeftSender(ctx, senderEyebrowInk, senderTitleInk, 0);
  drawTopLeftSender(mCtx, '#C8C8C8', '#DEDEDE', 0);

  // 3c. Top-Right Weathered Ink Postal Cancellation Postmark (paired with the 3D perforated stamp!)
  if (config.showStamp) {
    // Stamp occupies x=[0.783..0.930], y=[0.085..0.349] -> postmark & 3 waves sit crisply beside it!
    const pmX = width * 0.688;
    const pmY = height * 0.215;
    const pmR = 32 * s;
    const postmarkInk = paper.isDark ? 'rgba(226, 218, 204, 0.62)' : 'rgba(48, 41, 35, 0.72)';

    ctx.save();
    ctx.strokeStyle = postmarkInk;
    ctx.fillStyle = postmarkInk;

    // Outer dotted vintage postal seal ring
    ctx.lineWidth = Math.max(1.5, 2.3 * s);
    ctx.setLineDash([3.2 * s, 3.2 * s]);
    ctx.beginPath();
    ctx.arc(pmX, pmY, pmR, 0, Math.PI * 2);
    ctx.stroke();

    // Inner hairline ring
    ctx.setLineDash([]);
    ctx.lineWidth = Math.max(1.0, 1.3 * s);
    ctx.beginPath();
    ctx.arc(pmX, pmY, pmR - 6.5 * s, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp vintage postal stamp typography inside seal
    ctx.font = `700 ${Math.round(9.5 * s)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CORREO', pmX, pmY - 5.5 * s);
    ctx.fillText('V·I·P', pmX, pmY + 6.5 * s);

    // 3 crisp parallel sinusoidal cancellation wave strokes running directly to the 3D stamp edge
    ctx.lineWidth = Math.max(1.4, 2.1 * s);
    for (let row = -1; row <= 1; row++) {
      const yBase = pmY + row * 9.5 * s;
      ctx.beginPath();
      const startX = pmX + pmR + 10 * s;
      const endX = width * 0.806;
      const steps = 32;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = startX + (endX - startX) * t;
        const wave = Math.sin(t * Math.PI * 3.1) * 4.0 * s;
        if (i === 0) ctx.moveTo(x, yBase + wave);
        else ctx.lineTo(x, yBase + wave);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3d. Bottom-Left Crisp Italic Event Venue & Date Signature
  const eventFooterText = config.invitationSubtitle.trim();
  if (eventFooterText) {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = paper.isDark ? 'rgba(226, 220, 210, 0.86)' : 'rgba(54, 46, 39, 0.88)';
    ctx.font = `italic 500 ${Math.round(24.5 * s)}px "Cormorant Garamond", Georgia, serif`;
    ctx.fillText(eventFooterText, 92 * s, height - 80 * s);
    ctx.restore();
  }

  // 3e. Center Haute-Couture Recipient Addressing
  const drawRecipientTypography = (
    targetCtx: CanvasRenderingContext2D,
    salutationColor: string,
    nameColor: string,
    courtesyColor: string,
    ruleColor: string,
    offsetY = 0
  ) => {
    const cx = width * 0.5;
    const cy = height * 0.515 + offsetY;

    targetCtx.save();
    targetCtx.textAlign = 'center';
    targetCtx.textBaseline = 'middle';

    if (config.recipientSalutation.trim()) {
      targetCtx.fillStyle = salutationColor;
      targetCtx.font = `italic 500 ${Math.round(32 * s)}px "Cormorant Garamond", Georgia, serif`;
      targetCtx.fillText(config.recipientSalutation.trim(), cx, cy - 82 * s);
    }

    if (config.recipientName.trim()) {
      targetCtx.fillStyle = nameColor;
      let fontSize = Math.round(94 * s);
      targetCtx.font = `400 ${fontSize}px "Great Vibes", "Cormorant Garamond", Georgia, serif`;
      while (
        targetCtx.measureText(config.recipientName.trim()).width > width * 0.76 &&
        fontSize > Math.round(44 * s)
      ) {
        fontSize -= 2;
        targetCtx.font = `400 ${fontSize}px "Great Vibes", "Cormorant Garamond", Georgia, serif`;
      }
      targetCtx.fillText(config.recipientName.trim(), cx, cy - 8 * s);
    }

    // Crisp tapered horizontal hairline rule beneath recipient name
    targetCtx.strokeStyle = ruleColor;
    targetCtx.lineWidth = Math.max(1.2, 1.65 * s);
    targetCtx.beginPath();
    targetCtx.moveTo(cx - 134 * s, cy + 52 * s);
    targetCtx.lineTo(cx + 134 * s, cy + 52 * s);
    targetCtx.stroke();

    // Warm invitation lead-in + spaced event title + courtesy line
    targetCtx.fillStyle = salutationColor;
    targetCtx.font = `italic 500 ${Math.round(29 * s)}px "Cormorant Garamond", Georgia, serif`;
    targetCtx.fillText('Tenemos el agrado de invitarte a', cx, cy + 87 * s);

    const inviteLabel = config.invitationTitle.trim()
      ? config.invitationTitle.trim().toUpperCase().split('').join('\u2009')
      : '';
    const courtesyLabel = config.recipientCourtesy.trim()
      ? config.recipientCourtesy.trim().toUpperCase().split('').join('\u2009')
      : '';

    if (inviteLabel) {
      targetCtx.fillStyle = courtesyColor;
      targetCtx.font = `600 ${Math.round(24.5 * s)}px "Cormorant Garamond", Georgia, serif`;
      targetCtx.fillText(inviteLabel, cx, cy + 125 * s);
    }

    if (courtesyLabel) {
      targetCtx.fillStyle = salutationColor;
      targetCtx.font = `600 ${Math.round(14.5 * s)}px "Plus Jakarta Sans", sans-serif`;
      targetCtx.fillText(courtesyLabel, cx, cy + 156 * s);
    }
    targetCtx.restore();
  };

  if (config.showRecipient) {
    const style: PrintStyle = config.printStyle;

    if (style === 'letterpress') {
      const shadowCol = paper.isDark ? 'rgba(0,0,0,0.58)' : 'rgba(38,30,22,0.28)';
      const rimCol = paper.isDark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.82)';
      const inkCol = paper.isDark ? '#EFE9DF' : '#1E1813';
      const mutedInk = paper.isDark ? '#CFC7BB' : '#3E362E';
      const ruleCol = paper.isDark ? 'rgba(222,198,146,0.62)' : 'rgba(148,122,78,0.74)';

      drawRecipientTypography(ctx, rimCol, rimCol, rimCol, rimCol, 1.5);
      drawRecipientTypography(ctx, shadowCol, shadowCol, shadowCol, shadowCol, -1.2);
      drawRecipientTypography(ctx, mutedInk, inkCol, inkCol, ruleCol, 0);
    } else if (style === 'gold-foil') {
      const goldGrad = ctx.createLinearGradient(width * 0.2, height * 0.35, width * 0.8, height * 0.65);
      goldGrad.addColorStop(0, '#B88F3F');
      goldGrad.addColorStop(0.35, '#DFC078');
      goldGrad.addColorStop(0.6, '#C49A47');
      goldGrad.addColorStop(1, '#9E772E');
      drawRecipientTypography(
        ctx,
        '#B99246',
        goldGrad as unknown as string,
        '#B38B40',
        'rgba(186,146,72,0.75)',
        0
      );
    } else {
      const ink = paper.isDark ? '#EFECE6' : '#1E1915';
      const sub = paper.isDark ? '#CFC9BF' : '#3F3831';
      const ruleCol = paper.isDark ? 'rgba(220,196,148,0.58)' : 'rgba(146,120,78,0.72)';
      drawRecipientTypography(ctx, sub, ink, ink, ruleCol, 0);
    }

    drawRecipientTypography(mCtx, '#FFFFFF', '#FFFFFF', '#FFFFFF', '#A0A0A0', 0);
  }

  if (config.showRecipient && config.printStyle === 'gold-foil') {
    drawRecipientTypography(rCtx, '#3D3D3D', '#353535', '#3D3D3D', '#4A4A4A', 0);
    drawRecipientTypography(metCtx, '#E6E6E6', '#F0F0F0', '#E6E6E6', '#D4D4D4', 0);
  } else if (config.showRecipient && config.printStyle === 'ink') {
    drawRecipientTypography(rCtx, '#C8C8C8', '#C2C2C2', '#C8C8C8', '#B8B8B8', 0);
  }

  // 5. Combined Normal Map (tiled paper heightfield + indented letterpress mask)
  const normW = isSoftwareGl ? 384 : 600;
  const normH = isSoftwareGl ? 262 : 410;
  const maskSmallCanvas = document.createElement('canvas');
  maskSmallCanvas.width = normW;
  maskSmallCanvas.height = normH;
  const msCtx = maskSmallCanvas.getContext('2d')!;
  msCtx.filter = 'blur(0.7px)';
  msCtx.drawImage(maskCanvas, 0, 0, normW, normH);
  const maskData = msCtx.getImageData(0, 0, normW, normH).data;

  const combinedHeight = new Float32Array(normW * normH);
  const scaleTiles = config.paperTextureScale * profile.repeatMult;
  const debossDepth =
    config.showRecipient
      ? config.printStyle === 'letterpress'
        ? 0.55
        : config.printStyle === 'gold-foil'
          ? 0.28
          : 0.14
      : 0;

  for (let y = 0; y < normH; y++) {
    const gy = Math.floor((((y / normH) * scaleTiles * grainSize) % grainSize + grainSize) % grainSize);
    for (let x = 0; x < normW; x++) {
      const gx = Math.floor((((x / normW) * scaleTiles * grainSize) % grainSize + grainSize) % grainSize);
      const paperH = grainH[gy * grainSize + gx];
      const textMask = maskData[(y * normW + x) * 4] / 255;
      combinedHeight[y * normW + x] = Math.max(0, paperH * 0.72 + 0.28 - textMask * debossDepth);
    }
  }

  const normalRgba = computeScharrNormalMap(
    combinedHeight,
    normW,
    normH,
    profile.normalStrength * 1.05
  );
  const normalMap = new THREE.DataTexture(normalRgba, normW, normH, THREE.RGBAFormat);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = maxAnisotropy;
  normalMap.flipY = true;
  normalMap.needsUpdate = true;

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  const metalnessMap = new THREE.CanvasTexture(metalCanvas);
  metalnessMap.colorSpace = THREE.NoColorSpace;
  metalnessMap.anisotropy = maxAnisotropy;
  metalnessMap.needsUpdate = true;

  return {
    map,
    normalMap,
    roughnessMap,
    metalnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      metalnessMap.dispose();
    },
  };
}

export interface PostageStampTextures {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

const stampLogoCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadStampLogoImage(url: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  let cached = stampLogoCache.get(url);
  if (!cached) {
    cached = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    stampLogoCache.set(url, cached);
  }
  return cached;
}

/**
 * Generates an ultrarealistic full-PBR texture bundle for the 3D perforated commemorative postage stamp:
 * - Warm archival champagne-gold gummed cotton stamp paper with subtle micro-fiber grain
 * - Faint watermark + prominent embossed metallic gold foil render of the attached Golden Shield logo
 * - True PBR metalnessMap, roughnessMap, and Scharr-embossed normalMap so the golden shield
 *   catches real studio specular reflections as the envelope breathes and flips in 3D!
 */
export async function createPostageStampTextures(
  config: EnvelopeConfig,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): Promise<PostageStampTextures> {
  const w = isSoftwareGl ? 320 : 512;
  const h = isSoftwareGl ? 392 : 628;
  const s = w / 512;

  const logoImg = await loadStampLogoImage(config.stampLogoUrl);

  const albedo = document.createElement('canvas');
  albedo.width = w;
  albedo.height = h;
  const ctx = albedo.getContext('2d')!;

  // 1. Archival warm champagne-parchment stamp stock with gentle diagonal sheen
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, '#F1E8D5');
  bgGrad.addColorStop(0.52, '#E7D8BA');
  bgGrad.addColorStop(1, '#D9C49D');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Overlay authentic fine cotton stamp paper grain
  const grainSize = 256;
  const presetBitmap = getCachedPresetBitmap('cotton-350', grainSize);
  const grainH = extractNormalizedHeightfield(presetBitmap.data, grainSize, grainSize);
  const grainPbr = derivePaperPbrMaps(grainH, grainSize, grainSize, '#E9DBBF', 68);
  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = grainSize;
  tileCanvas.height = grainSize;
  tileCanvas.getContext('2d')!.putImageData(
    new ImageData(new Uint8ClampedArray(grainPbr.albedo), grainSize, grainSize),
    0,
    0
  );
  const pat = ctx.createPattern(tileCanvas, 'repeat');
  if (pat) {
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Subtle warm dark-gold inner vignette inside the perforated margin
  const vig = ctx.createRadialGradient(w * 0.48, h * 0.48, w * 0.12, w * 0.5, h * 0.5, w * 0.72);
  vig.addColorStop(0, 'rgba(255, 252, 244, 0.18)');
  vig.addColorStop(1, 'rgba(92, 68, 32, 0.16)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Subtle pale gummed perforated border rim (classic postage stamp white/ivory tooth edge)
  const rim = 26 * s;
  ctx.save();
  ctx.strokeStyle = 'rgba(252, 249, 241, 0.76)';
  ctx.lineWidth = rim;
  ctx.strokeRect(rim * 0.5, rim * 0.5, w - rim, h - rim);
  ctx.restore();

  // Inner commemorative parchment panel (rich antique warm champagne-bronze so golden shield shines!)
  const panelX = 36 * s;
  const panelY = 38 * s;
  const panelW = w - panelX * 2;
  const panelH = h - panelY * 2;
  const panelGrad = ctx.createLinearGradient(panelX, panelY, panelX + panelW, panelY + panelH);
  panelGrad.addColorStop(0, '#DFCEAE');
  panelGrad.addColorStop(0.5, '#D1BA90');
  panelGrad.addColorStop(1, '#BFA272');
  ctx.fillStyle = panelGrad;
  ctx.fillRect(panelX, panelY, panelW, panelH);

  // Rich full-bleed guilloché background watermark using the attached Golden Shield logo!
  if (logoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(panelX, panelY, panelW, panelH);
    ctx.clip();
    const wmSize = panelW * 1.24;
    ctx.globalAlpha = 0.24;
    ctx.filter = 'sepia(0.55) brightness(0.62) contrast(1.15)';
    ctx.drawImage(logoImg, (w - wmSize) * 0.5, (h - wmSize) * 0.51, wmSize, wmSize);
    ctx.restore();
  }

  // Fine engraved double antique-bronze border + metallic micro-bead outline inside the stamp panel
  ctx.save();
  ctx.strokeStyle = 'rgba(84, 58, 20, 0.72)';
  ctx.lineWidth = Math.max(1.4, 2.4 * s);
  ctx.strokeRect(panelX + 8 * s, panelY + 8 * s, panelW - 16 * s, panelH - 16 * s);
  ctx.strokeStyle = 'rgba(255, 246, 214, 0.55)';
  ctx.lineWidth = Math.max(0.9, 1.4 * s);
  ctx.strokeRect(panelX + 14 * s, panelY + 14 * s, panelW - 28 * s, panelH - 28 * s);
  ctx.restore();

  // Prepare PBR metalness, roughness, and emboss-height canvases for authentic gold foil relief
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#D8D8D8'; // matte stamp paper (~0.85)
  rCtx.fillRect(0, 0, w, h);

  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = w;
  metalCanvas.height = h;
  const metCtx = metalCanvas.getContext('2d')!;
  metCtx.fillStyle = '#080808';
  metCtx.fillRect(0, 0, w, h);

  const embossCanvas = document.createElement('canvas');
  embossCanvas.width = w;
  embossCanvas.height = h;
  const eCtx = embossCanvas.getContext('2d')!;
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  // Subtle metallic satin border in PBR maps
  rCtx.strokeStyle = '#686868';
  rCtx.lineWidth = 3 * s;
  rCtx.strokeRect(panelX + 9 * s, panelY + 9 * s, panelW - 18 * s, panelH - 18 * s);
  metCtx.strokeStyle = '#B8B8B8';
  metCtx.lineWidth = 3 * s;
  metCtx.strokeRect(panelX + 9 * s, panelY + 9 * s, panelW - 18 * s, panelH - 18 * s);
  eCtx.strokeStyle = '#909090';
  eCtx.lineWidth = 3 * s;
  eCtx.strokeRect(panelX + 9 * s, panelY + 9 * s, panelW - 18 * s, panelH - 18 * s);

  // 2. Prominent Central Embossed Golden Shield Logo (exact user-attached SVG!)
  const logoSize = w * 0.56;
  const logoX = (w - logoSize) * 0.5;
  const logoY = h * 0.505 - logoSize * 0.5;

  // Soft warm antique-espresso medallion halo behind the golden shield so the gold gleams richly
  const haloGrad = ctx.createRadialGradient(
    w * 0.5,
    h * 0.505,
    logoSize * 0.1,
    w * 0.5,
    h * 0.505,
    logoSize * 0.58
  );
  haloGrad.addColorStop(0, 'rgba(66, 46, 18, 0.28)');
  haloGrad.addColorStop(0.68, 'rgba(72, 50, 20, 0.14)');
  haloGrad.addColorStop(1, 'rgba(72, 50, 20, 0)');
  ctx.fillStyle = haloGrad;
  ctx.fillRect(panelX, panelY, panelW, panelH);

  if (logoImg) {
    // Crisp dark-bronze micro-emboss drop shadow directly under the metallic golden shield
    ctx.save();
    ctx.shadowColor = 'rgba(42, 26, 8, 0.52)';
    ctx.shadowBlur = 7 * s;
    ctx.shadowOffsetX = 2.5 * s;
    ctx.shadowOffsetY = 3.5 * s;
    ctx.drawImage(logoImg, logoX, logoY, logoSize, logoSize);
    ctx.restore();

    // Second sharp pass for crisp metallic edges
    ctx.drawImage(logoImg, logoX, logoY, logoSize, logoSize);

    // Extract exact SVG alpha silhouette into PBR metallic gold foil & raised emboss normal maps!
    const maskTmp = document.createElement('canvas');
    maskTmp.width = w;
    maskTmp.height = h;
    const mtCtx = maskTmp.getContext('2d')!;
    mtCtx.drawImage(logoImg, logoX, logoY, logoSize, logoSize);
    mtCtx.globalCompositeOperation = 'source-in';
    mtCtx.fillStyle = '#FFFFFF';
    mtCtx.fillRect(0, 0, w, h);

    // Gold foil roughness (~0.24 shiny brushed gold) + metalness (~0.92) + raised emboss relief
    rCtx.save();
    rCtx.drawImage(logoImg, logoX, logoY, logoSize, logoSize);
    rCtx.globalCompositeOperation = 'source-atop';
    rCtx.fillStyle = '#3E3E3E';
    rCtx.fillRect(logoX, logoY, logoSize, logoSize);
    rCtx.restore();

    metCtx.save();
    metCtx.drawImage(maskTmp, 0, 0);
    metCtx.restore();

    eCtx.save();
    eCtx.filter = 'blur(1.2px)';
    eCtx.drawImage(maskTmp, 0, 0);
    eCtx.restore();
  }

  // 3. Top & Bottom Commemorative Stamp Typography ("VIP PASS" / "GOLDEN")
  const drawStampLabels = (
    targetCtx: CanvasRenderingContext2D,
    topColor: string,
    bottomColor: string,
    offsetY = 0
  ) => {
    targetCtx.save();
    targetCtx.textAlign = 'center';
    targetCtx.textBaseline = 'middle';

    if (config.stampTopLabel.trim()) {
      const topSpaced = config.stampTopLabel.trim().toUpperCase().split('').join('\u200A');
      targetCtx.fillStyle = topColor;
      targetCtx.font = `800 ${Math.round(35 * s)}px "Plus Jakarta Sans", sans-serif`;
      targetCtx.fillText(topSpaced, w * 0.5, panelY + 56 * s + offsetY);
    }

    if (config.stampBottomLabel.trim()) {
      const botSpaced = config.stampBottomLabel.trim().toUpperCase().split('').join('\u2009');
      targetCtx.fillStyle = bottomColor;
      targetCtx.font = `700 ${Math.round(29 * s)}px "Cormorant Garamond", Georgia, serif`;
      targetCtx.fillText(botSpaced, w * 0.5, panelY + panelH - 50 * s + offsetY);
    }
    targetCtx.restore();
  };

  // Subtle recessed micro-highlight + crisp deep antique-bronze ink
  drawStampLabels(ctx, 'rgba(255,248,226,0.52)', 'rgba(255,248,226,0.48)', 1.4 * s);
  drawStampLabels(ctx, '#3A260C', '#442E11', 0);
  drawStampLabels(eCtx, '#B4B4B4', '#A4A4A4', 0);
  drawStampLabels(metCtx, '#B8B8B8', '#B8B8B8', 0);
  drawStampLabels(rCtx, '#4E4E4E', '#4E4E4E', 0);

  // 4. Authentic Over-Stamped Postal Cancellation Ink Kiss along left edge of stamp!
  ctx.save();
  ctx.strokeStyle = 'rgba(42, 35, 28, 0.46)';
  ctx.lineWidth = Math.max(1.5, 3.0 * s);
  for (let row = -1; row <= 1; row++) {
    const yBase = h * 0.5 + row * 19 * s;
    ctx.beginPath();
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      const x = -4 * s + t * (w * 0.22);
      const wave = Math.sin(t * Math.PI * 1.45 + 0.6) * 7.5 * s;
      if (i === 0) ctx.moveTo(x, yBase + wave);
      else ctx.lineTo(x, yBase + wave);
    }
    ctx.stroke();
  }
  ctx.restore();

  // 5. Compute Scharr Emboss Normal Map combining paper fiber grain + raised gold shield relief
  const normW = isSoftwareGl ? 200 : 320;
  const normH = isSoftwareGl ? 245 : 392;
  const eSmall = document.createElement('canvas');
  eSmall.width = normW;
  eSmall.height = normH;
  const esCtx = eSmall.getContext('2d')!;
  esCtx.drawImage(embossCanvas, 0, 0, normW, normH);
  const eData = esCtx.getImageData(0, 0, normW, normH).data;

  const stampH = new Float32Array(normW * normH);
  for (let y = 0; y < normH; y++) {
    const gy = Math.floor((y * 1.6) % grainSize);
    for (let x = 0; x < normW; x++) {
      const gx = Math.floor((x * 1.6) % grainSize);
      const fiber = grainH[gy * grainSize + gx];
      const emboss = eData[(y * normW + x) * 4] / 255;
      stampH[y * normW + x] = Math.min(1, fiber * 0.28 + emboss * 0.72);
    }
  }

  const normalRgba = computeScharrNormalMap(stampH, normW, normH, 2.8);
  const normalMap = new THREE.DataTexture(normalRgba, normW, normH, THREE.RGBAFormat);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = maxAnisotropy;
  normalMap.flipY = true;
  normalMap.needsUpdate = true;

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  const metalnessMap = new THREE.CanvasTexture(metalCanvas);
  metalnessMap.colorSpace = THREE.NoColorSpace;
  metalnessMap.anisotropy = maxAnisotropy;
  metalnessMap.needsUpdate = true;

  return {
    map,
    normalMap,
    roughnessMap,
    metalnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      metalnessMap.dispose();
    },
  };
}

/**
 * Generates a delicate directional paper-thickness drop shadow tucked directly beneath the 3D stamp.
 */
export function createStampShadowTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 304;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const layers = [
    { blur: 10, alpha: 0.34, padX: 38, padY: 42 },
    { blur: 3.5, alpha: 0.44, padX: 40, padY: 44 },
  ];
  for (const l of layers) {
    ctx.save();
    ctx.filter = `blur(${l.blur}px)`;
    ctx.fillStyle = `rgba(34, 26, 18, ${l.alpha})`;
    ctx.beginPath();
    ctx.roundRect(l.padX, l.padY, w - l.padX * 2, h - l.padY * 2, 4);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Draws an authentic botanical olive-branch liner, warm satin champagne liner, or plain cotton liner.
 */
export function createLinerTexture(
  linerStyle: LinerStyle,
  paperTone: EnvelopeConfig['paperTone'],
  maxAnisotropy: number,
  isSoftwareGl: boolean
): THREE.CanvasTexture {
  const width = isSoftwareGl ? 512 : 1024;
  const height = isSoftwareGl ? 512 : 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const paper = getPaperTonePreset(paperTone);

  if (linerStyle === 'plain') {
    const rgb = hexToRgb(paper.hex);
    const delta = paper.isDark ? 10 : -7;
    ctx.fillStyle = `rgb(${Math.max(0, Math.min(255, rgb.r + delta))}, ${Math.max(0, Math.min(255, rgb.g + delta))}, ${Math.max(0, Math.min(255, rgb.b + delta))})`;
    ctx.fillRect(0, 0, width, height);
  } else if (linerStyle === 'champagne') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#EFE4CF');
    grad.addColorStop(0.45, '#DFCDAE');
    grad.addColorStop(0.75, '#E9DBC2');
    grad.addColorStop(1, '#CEB996');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle silk satin diagonal weave lines
    ctx.strokeStyle = 'rgba(255,250,240,0.16)';
    ctx.lineWidth = 1;
    for (let i = -height; i < width + height; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i - height * 0.4, height);
      ctx.stroke();
    }
  } else {
    // Botanical olive branch engraving on warm archival ivory
    ctx.fillStyle = '#F5F0E5';
    ctx.fillRect(0, 0, width, height);

    // Subtle cream parchment tone wash
    const bgGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      width * 0.1,
      width * 0.5,
      height * 0.5,
      width * 0.72
    );
    bgGrad.addColorStop(0, 'rgba(255,253,248,0.5)');
    bgGrad.addColorStop(1, 'rgba(205,198,180,0.28)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    const drawOliveSprig = (
      x: number,
      y: number,
      rot: number,
      scale: number,
      alpha: number
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.scale(scale, scale);

      // Stem
      ctx.strokeStyle = `rgba(90, 102, 79, ${alpha})`;
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 110);
      ctx.bezierCurveTo(-10, 40, 14, -40, 2, -125);
      ctx.stroke();

      // Leaves along the stem
      const leafSpecs = [
        { t: -95, side: -1, len: 42, w: 12, ang: -0.6 },
        { t: -82, side: 1, len: 44, w: 12, ang: 0.58 },
        { t: -45, side: -1, len: 50, w: 14, ang: -0.68 },
        { t: -30, side: 1, len: 52, w: 14, ang: 0.65 },
        { t: 10, side: -1, len: 54, w: 15, ang: -0.72 },
        { t: 24, side: 1, len: 50, w: 14, ang: 0.7 },
        { t: 62, side: -1, len: 44, w: 13, ang: -0.78 },
        { t: 74, side: 1, len: 42, w: 12, ang: 0.76 },
      ];

      for (const leaf of leafSpecs) {
        ctx.save();
        ctx.translate(0, leaf.t);
        ctx.rotate(leaf.ang);

        ctx.fillStyle = `rgba(116, 130, 102, ${alpha * 0.42})`;
        ctx.strokeStyle = `rgba(82, 95, 72, ${alpha * 0.92})`;
        ctx.lineWidth = 1.4;

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(leaf.side * leaf.len * 0.5, -leaf.w, leaf.side * leaf.len, 0);
        ctx.quadraticCurveTo(leaf.side * leaf.len * 0.5, leaf.w, 0, 0);
        ctx.fill();
        ctx.stroke();

        // Central vein
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(leaf.side * leaf.len * 0.82, 0);
        ctx.strokeStyle = `rgba(82, 95, 72, ${alpha * 0.5})`;
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.restore();
      }

      // Tip leaf
      ctx.save();
      ctx.translate(2, -125);
      ctx.fillStyle = `rgba(116, 130, 102, ${alpha * 0.45})`;
      ctx.strokeStyle = `rgba(82, 95, 72, ${alpha * 0.9})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-9, -20, 0, -40);
      ctx.quadraticCurveTo(9, -20, 0, 0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Tiny olives
      const olives = [
        { x: -16, y: -12 },
        { x: 18, y: 44 },
      ];
      for (const ol of olives) {
        ctx.beginPath();
        ctx.ellipse(ol.x, ol.y, 5.5, 8, 0.35, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(104, 114, 86, ${alpha * 0.58})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(74, 84, 62, ${alpha * 0.85})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }

      ctx.restore();
    };

    const s = width / 1024;
    // Symmetrical botanical engraving composition across the liner
    drawOliveSprig(width * 0.24, height * 0.32, -0.45, 1.05 * s, 0.72);
    drawOliveSprig(width * 0.76, height * 0.32, 0.45, 1.05 * s, 0.72);
    drawOliveSprig(width * 0.5, height * 0.54, 0.08, 1.2 * s, 0.58);
    drawOliveSprig(width * 0.16, height * 0.74, -0.78, 0.95 * s, 0.64);
    drawOliveSprig(width * 0.84, height * 0.74, 0.78, 0.95 * s, 0.64);
    drawOliveSprig(width * 0.36, height * 0.14, 0.26, 0.85 * s, 0.52);
    drawOliveSprig(width * 0.64, height * 0.14, -0.26, 0.85 * s, 0.52);
    drawOliveSprig(width * 0.48, height * 0.86, -0.22, 0.9 * s, 0.56);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-resolution 400gsm invitation card texture with double fine engraved border
 * matching the HTML RSVP form typography and content identically.
 */
export function createInvitationCardTexture(
  config: EnvelopeConfig,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): THREE.CanvasTexture {
  const width = isSoftwareGl ? 768 : 1120;
  const height = isSoftwareGl ? 524 : 764;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Archival warm ivory cotton card stock (#FCFBF8)
  ctx.fillStyle = '#FCFBF8';
  ctx.fillRect(0, 0, width, height);

  // Subtle paper grain from active bitmap preset
  const grainSize = 256;
  const presetKey =
    config.paperBitmapPreset === 'custom' ? 'cotton-350' : config.paperBitmapPreset;
  const presetBitmap = getCachedPresetBitmap(presetKey, grainSize);
  const grainH = extractNormalizedHeightfield(presetBitmap.data, grainSize, grainSize);
  const grainPbr = derivePaperPbrMaps(grainH, grainSize, grainSize, '#FCFBF8', config.paperGrainOpacity * 0.75);
  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = grainSize;
  tileCanvas.height = grainSize;
  tileCanvas.getContext('2d')!.putImageData(
    new ImageData(new Uint8ClampedArray(grainPbr.albedo), grainSize, grainSize),
    0,
    0
  );
  const pat = ctx.createPattern(tileCanvas, 'repeat');
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, width, height);
  }

  const s = width / 1120;

  // Double engraved hairline frame matching DemoRsvpForm
  ctx.strokeStyle = 'rgba(168, 162, 158, 0.55)';
  ctx.lineWidth = Math.max(1, 1.5 * s);
  ctx.strokeRect(34 * s, 34 * s, width - 68 * s, height - 68 * s);

  ctx.strokeStyle = 'rgba(214, 211, 209, 0.72)';
  ctx.lineWidth = Math.max(1, 1 * s);
  ctx.strokeRect(46 * s, 46 * s, width - 92 * s, height - 92 * s);

  // Subtle corner ticks
  const cx = width * 0.5;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Eyebrow ("NOS CASAMOS · 18 DE OCTUBRE") — placed in upper 58% so it is clearly visible when emerging ~60%!
  const eyebrow = (config.invitationEyebrow || 'NOS CASAMOS · 18 DE OCTUBRE').toUpperCase();
  ctx.fillStyle = '#78716C';
  ctx.font = `500 ${Math.round(17 * s)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(eyebrow.split('').join('\u2009'), cx, height * 0.21);

  // Main Title ("Sofía & Mateo")
  const title = config.invitationTitle || 'Sofía & Mateo';
  ctx.fillStyle = '#1C1917';
  let titleSize = Math.round(84 * s);
  ctx.font = `400 ${titleSize}px "Cormorant Garamond", Georgia, serif`;
  while (ctx.measureText(title).width > width * 0.78 && titleSize > Math.round(40 * s)) {
    titleSize -= 3;
    ctx.font = `400 ${titleSize}px "Cormorant Garamond", Georgia, serif`;
  }
  ctx.fillText(title, cx, height * 0.34);

  // Fine hairline divider with delicate center diamond
  const divY = height * 0.445;
  ctx.strokeStyle = 'rgba(168, 162, 158, 0.55)';
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.beginPath();
  ctx.moveTo(cx - 110 * s, divY);
  ctx.lineTo(cx - 12 * s, divY);
  ctx.moveTo(cx + 12 * s, divY);
  ctx.lineTo(cx + 110 * s, divY);
  ctx.stroke();

  ctx.fillStyle = '#A8A29E';
  ctx.beginPath();
  ctx.moveTo(cx, divY - 4.5 * s);
  ctx.lineTo(cx + 4.5 * s, divY);
  ctx.lineTo(cx, divY + 4.5 * s);
  ctx.lineTo(cx - 4.5 * s, divY);
  ctx.closePath();
  ctx.fill();

  // Italic Subtitle ("Hacienda San Gabriel · Ciudad de México")
  const subtitle = config.invitationSubtitle || 'Hacienda San Gabriel · Ciudad de México';
  ctx.fillStyle = '#57534E';
  ctx.font = `italic 400 ${Math.round(32 * s)}px "Cormorant Garamond", Georgia, serif`;
  ctx.fillText(subtitle, cx, height * 0.53);

  // Lower editorial details (glimpsed as card finishes sliding out)
  ctx.fillStyle = '#78716C';
  ctx.font = `400 ${Math.round(17 * s)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText('Ceremonia 17:00 h  ·  Recepción 19:00 h  ·  Etiqueta formal', cx, height * 0.66);

  ctx.fillStyle = '#A8A29E';
  ctx.font = `500 ${Math.round(14 * s)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText('CONFIRMACIÓN DE ASISTENCIA · RSVP', cx, height * 0.79);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface WaxSealMaps {
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  aoMap: THREE.DataTexture;
  dispose: () => void;
}

/**
 * Generates high-resolution Normal, Roughness, and AO maps for the sculpted 3D wax seal medallion
 * with recessed inner stamp ring and debossed custom initials (up to 7 characters).
 */
export function createWaxSealMaps(
  initials: string,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): WaxSealMaps {
  const size = isSoftwareGl ? 256 : 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size * 0.5;
  const cy = size * 0.5;
  const r = size * 0.48;

  // Base height: mid-high molten wax outer lip
  ctx.fillStyle = '#B8B8B8';
  ctx.fillRect(0, 0, size, size);

  // Outer molten rolled bead (highest rim)
  const rimGrad = ctx.createRadialGradient(cx, cy, r * 0.64, cx, cy, r * 1.02);
  rimGrad.addColorStop(0.0, '#787878'); // recessed medallion floor
  rimGrad.addColorStop(0.28, '#828282');
  rimGrad.addColorStop(0.48, '#E6E6E6'); // raised outer poured bead lip
  rimGrad.addColorStop(0.78, '#D8D8D8');
  rimGrad.addColorStop(1.0, '#606060'); // sloping outer edge
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.02, 0, Math.PI * 2);
  ctx.fill();

  // Inner engraved stamp dish depression
  ctx.fillStyle = '#727272';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.69, 0, Math.PI * 2);
  ctx.fill();

  // Crisp raised inner ring around medallion
  ctx.strokeStyle = '#E5E5E5';
  ctx.lineWidth = size * 0.022;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.64, 0, Math.PI * 2);
  ctx.stroke();

  // Raised embossed initials in center of medallion (true bas-relief!)
  const label = (initials || 'S & M').trim().slice(0, 7);
  if (label) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontScale = label.length <= 3 ? 0.27 : label.length <= 5 ? 0.22 : 0.175;
    ctx.font = `600 ${Math.round(size * fontScale)}px "Cormorant Garamond", Georgia, serif`;
    // Softly blurred base bevel for realistic molten wax letter shoulders
    ctx.shadowColor = '#FFFFFF';
    ctx.shadowBlur = size * 0.015;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(label, cx, cy + size * 0.01);
    ctx.restore();
  }

  // Add ultra-subtle organic wax surface waviness so reflections look hand-poured, not CAD-perfect
  const raw = ctx.getImageData(0, 0, size, size);
  const noise = createTileableNoise(24, 7183);
  const heightfield = new Float32Array(size * size);
  const roughData = new Uint8ClampedArray(size * size * 4);
  const aoData = new Uint8ClampedArray(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const baseH = raw.data[i * 4] / 255;
      const organic = (noise(x / size, y / size) - 0.5) * 0.04;
      const h = Math.max(0, Math.min(1, baseH + organic));
      heightfield[i] = h;

      // Raised rim & embossed initials are slightly glossier (~0.24), recessed dish more satin (~0.42)
      const roughByte = Math.round((0.43 - h * 0.19) * 255);
      roughData[i * 4] = roughByte;
      roughData[i * 4 + 1] = roughByte;
      roughData[i * 4 + 2] = roughByte;
      roughData[i * 4 + 3] = 255;

      // AO accentuates the recessed stamp dish vs bright raised monogram & rim
      const aoByte = Math.round((0.64 + h * 0.36) * 255);
      aoData[i * 4] = aoByte;
      aoData[i * 4 + 1] = aoByte;
      aoData[i * 4 + 2] = aoByte;
      aoData[i * 4 + 3] = 255;
    }
  }

  const normalRgba = computeScharrNormalMap(heightfield, size, size, 6.6);

  const normalMap = new THREE.DataTexture(normalRgba, size, size, THREE.RGBAFormat);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.anisotropy = maxAnisotropy;
  normalMap.flipY = true;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.flipY = true;
  roughnessMap.needsUpdate = true;

  const aoMap = new THREE.DataTexture(aoData, size, size, THREE.RGBAFormat);
  aoMap.colorSpace = THREE.NoColorSpace;
  aoMap.anisotropy = maxAnisotropy;
  aoMap.flipY = true;
  aoMap.needsUpdate = true;

  return {
    normalMap,
    roughnessMap,
    aoMap,
    dispose: () => {
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
    },
  };
}

export interface BackdropTextures {
  map: THREE.Texture;
  normalMap: THREE.DataTexture;
  roughness: number;
  baseColorHex: string;
  cssTileUrl: string;
  isCoverImage: boolean;
  dispose: () => void;
}

/**
 * Generates procedural PBR table surface textures (Lino Natural, Travertino Mate,
 * Estudio Alabastro, Pizarra Nocturna, solid color, or custom image URL).
 */
export async function createBackdropTextures(
  config: EnvelopeConfig,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): Promise<BackdropTextures> {
  const size = isSoftwareGl ? 256 : 512;
  const preset: BackdropPresetId = config.backdropPreset;

  if (preset === 'image-url' && config.backdropImageUrl.trim()) {
    try {
      const imgData = await loadImageBitmapData(config.backdropImageUrl.trim(), size);
      const h = extractNormalizedHeightfield(imgData.data, size, size);
      const normRgba = computeScharrNormalMap(h, size, size, 1.2);
      const map = new THREE.DataTexture(imgData.data, size, size, THREE.RGBAFormat);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = maxAnisotropy;
      map.flipY = true;
      map.needsUpdate = true;
      const normalMap = new THREE.DataTexture(normRgba, size, size, THREE.RGBAFormat);
      normalMap.colorSpace = THREE.NoColorSpace;
      normalMap.flipY = true;
      normalMap.needsUpdate = true;
      return {
        map,
        normalMap,
        roughness: 0.88,
        baseColorHex: '#EDE9E1',
        cssTileUrl: config.backdropImageUrl.trim(),
        isCoverImage: true,
        dispose: () => {
          map.dispose();
          normalMap.dispose();
        },
      };
    } catch {
      // Fall back gracefully to natural linen if custom image fails CORS or load
    }
  }

  const baseHex =
    preset === 'solid'
      ? config.backdropSolidColor || '#E9E4DC'
      : getBackdropPreset(preset).baseHex;
  const baseRgb = hexToRgb(baseHex);

  const nLow = createTileableNoise(8, 3011);
  const nMid = createTileableNoise(28, 6043);
  const nHigh = createTileableNoise(92, 8117);

  const heightfield = new Float32Array(size * size);
  const albedo = new Uint8ClampedArray(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let h = 0.5;
      let amp = 0.05;

      if (preset === 'natural-linen') {
        // Fine cross-woven natural linen fabric threads
        const warp = Math.sin(u * Math.PI * 2 * 64) * 0.5 + 0.5;
        const weft = Math.sin(v * Math.PI * 2 * 64) * 0.5 + 0.5;
        const slub = nLow(u * 0.5, v * 2.0) * 0.35 + nMid(u, v) * 0.35;
        h = (warp * 0.34 + weft * 0.34) * 0.65 + slub * 0.55;
        amp = 0.075;
      } else if (preset === 'matte-travertine') {
        // Horizontal sedimentary travertine mineral bands & fine pores
        const strata = nLow(u * 0.4, v * 3.2) * 0.55 + nMid(u * 0.8, v * 4.0) * 0.3 + nHigh(u, v) * 0.15;
        const pore = nHigh(u * 2.0, v * 1.2) < 0.12 ? -0.25 : 0;
        h = Math.max(0, Math.min(1, strata + pore));
        amp = 0.11;
      } else if (preset === 'alabaster-studio') {
        // Ultra-refined smooth plaster studio sweep
        h = nLow(u, v) * 0.45 + nMid(u, v) * 0.35 + nHigh(u, v) * 0.2;
        amp = 0.032;
      } else if (preset === 'night-slate') {
        // Deep architectural honed slate stone
        const cleft = nLow(u * 1.2, v * 0.9) * 0.45 + nMid(u, v) * 0.35 + nHigh(u, v) * 0.2;
        h = cleft;
        amp = 0.18;
      } else {
        // Solid backdrop with barely perceptible matte micro-tooth
        h = 0.5 + (nHigh(u, v) - 0.5) * 0.15;
        amp = 0.018;
      }

      heightfield[y * size + x] = h;
      const mod = 1 + (h - 0.5) * amp;
      const idx = (y * size + x) * 4;
      albedo[idx] = Math.max(0, Math.min(255, Math.round(baseRgb.r * mod)));
      albedo[idx + 1] = Math.max(0, Math.min(255, Math.round(baseRgb.g * mod)));
      albedo[idx + 2] = Math.max(0, Math.min(255, Math.round(baseRgb.b * mod)));
      albedo[idx + 3] = 255;
    }
  }

  const normalRgba = computeScharrNormalMap(
    heightfield,
    size,
    size,
    preset === 'solid' ? 0.35 : preset === 'alabaster-studio' ? 0.7 : 1.7
  );

  const repeat = preset === 'natural-linen' ? 5.5 : 3.2;
  const map = createTiledDataTexture(albedo, size, THREE.SRGBColorSpace, maxAnisotropy, repeat);
  const normalMap = createTiledDataTexture(normalRgba, size, THREE.NoColorSpace, maxAnisotropy, repeat);

  // Also bake the exact same procedural linen/travertine/slate tile into a CSS data URL
  // so the persistent HTML backdrop matches the 3D studio 1:1 with zero scene-switch color shift
  let cssTileUrl = '';
  if (preset !== 'solid' && typeof document !== 'undefined') {
    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = size;
    tileCanvas.height = size;
    tileCanvas.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(albedo), size, size), 0, 0);
    cssTileUrl = tileCanvas.toDataURL('image/png');
  }

  return {
    map,
    normalMap,
    roughness: preset === 'night-slate' ? 0.84 : preset === 'matte-travertine' ? 0.88 : 0.94,
    baseColorHex: baseHex,
    cssTileUrl,
    isCoverImage: false,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
    },
  };
}

/**
 * Generates a soft rectangular-rounded contact ambient occlusion shadow texture
 * that grounds the 3D envelope onto the table surface and expands organically during lift/flip.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Core shadow rectangle occupies exactly 56.25% width (288px) x 52.08% height (200px),
  // leaving 112px X / 92px Y outer padding so even blur(24px) decays cleanly to 0% alpha
  // inside texture bounds — ZERO visible rectangle edge, while delivering deep floating presence!
  const layers = [
    { blur: 24, alpha: 0.34, padX: 112, padY: 92 },
    { blur: 11, alpha: 0.48, padX: 114, padY: 94 },
    { blur: 4.5, alpha: 0.56, padX: 116, padY: 96 },
  ];

  for (const l of layers) {
    ctx.save();
    ctx.filter = `blur(${l.blur}px)`;
    ctx.fillStyle = `rgba(28, 22, 16, ${l.alpha})`;
    ctx.beginPath();
    ctx.roundRect(l.padX, l.padY, w - l.padX * 2, h - l.padY * 2, 10);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft studio table shadow texture matching the upward-pointing opened triangular
 * top flap silhouette, using the exact same Gaussian warmth as createContactShadowTexture
 * and a soft hinge destination-out mask so it joins the envelope shadow with ZERO dark seam.
 */
export function createOpenFlapTableShadowTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 300;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Exact pixel scale parity with createContactShadowTexture (288px = ENVELOPE_W, 97.56 px/unit Y)
  // Hinge baseline sits at y = 240px; flap apex rises ~118px upward to y = 122px with generous blur margin
  const leftX = 112;
  const rightX = 400;
  const cx = 256;
  const hingeY = 240;
  const shoulderDx = 46; // 0.48 * 96
  const shoulderY = hingeY - 107; // 1.10 * 97.56
  const tipCtrlY = hingeY - 128; // Bezier apex at ~1.205 world units

  const drawOpenFlapPath = () => {
    ctx.beginPath();
    ctx.moveTo(leftX, hingeY);
    ctx.lineTo(rightX, hingeY);
    ctx.lineTo(cx + shoulderDx, shoulderY);
    ctx.quadraticCurveTo(cx, tipCtrlY, cx - shoulderDx, shoulderY);
    ctx.closePath();
  };

  // Identical warm studio shadow layers (slightly lighter alpha because single-ply open flap is thinner)
  const layers = [
    { blur: 22, alpha: 0.3 },
    { blur: 10, alpha: 0.44 },
    { blur: 4.5, alpha: 0.5 },
  ];

  for (const l of layers) {
    ctx.save();
    ctx.filter = `blur(${l.blur}px)`;
    ctx.fillStyle = `rgba(28, 22, 16, ${l.alpha})`;
    drawOpenFlapPath();
    ctx.fill();
    ctx.restore();
  }

  // Smooth destination-out fade across the hinge line so it splices cleanly with the rectangular
  // envelope shadow underneath without creating a double-dark band inside the envelope body!
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  const spliceGrad = ctx.createLinearGradient(0, hingeY - 16, 0, hingeY + 12);
  spliceGrad.addColorStop(0, 'rgba(0,0,0,0)');
  spliceGrad.addColorStop(0.65, 'rgba(0,0,0,0.86)');
  spliceGrad.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = spliceGrad;
  ctx.fillRect(0, hingeY - 16, w, h - (hingeY - 16));
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Maps envelope-local (x, y) coordinates on the back view (rotY = PI) directly into canvas pixels
 * so baked paper-on-paper micro-shadows align to the exact sub-pixel 3D beveled paper edges.
 */
function backLocalToCanvas(x: number, y: number, w: number, h: number): [number, number] {
  const cx = ((1.5 - x) / 3.0) * w;
  const cy = ((1.025 - y) / 2.05) * h;
  return [cx, cy];
}

/**
 * Generates an ultra-delicate, physically one-sided shadow cast ONLY by the trapezoidal bottom flap
 * onto the left & right side wings directly underneath it. Strictly clipped to the side-wing shapes
 * and masked outside the bottom flap so ZERO shadow pixels exist in the open V-throat or on the card.
 */
export function createBottomFlapOnWingsShadowTexture(): THREE.CanvasTexture {
  const w = 900;
  const h = 615;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const pt = (x: number, y: number) => backLocalToCanvas(x, y, w, h);

  // 1. Clip strictly to the union of the Left and Right side-wing paper shapes
  ctx.save();
  ctx.beginPath();
  // Left wing (+X side in local coords -> visual LEFT)
  ctx.moveTo(...pt(1.5, 1.013));
  ctx.lineTo(...pt(1.5, -1.013));
  ctx.lineTo(...pt(0.14, -0.14));
  ctx.quadraticCurveTo(...pt(0.06, 0), ...pt(0.14, 0.14));
  ctx.closePath();
  // Right wing (-X side in local coords -> visual RIGHT)
  ctx.moveTo(...pt(-1.5, 1.013));
  ctx.lineTo(...pt(-1.5, -1.013));
  ctx.lineTo(...pt(-0.14, -0.14));
  ctx.quadraticCurveTo(...pt(-0.06, 0), ...pt(-0.14, 0.14));
  ctx.closePath();
  ctx.clip();

  // 2. Draw soft directional cast shadow of the bottom trapezoidal flap (key light from top-left)
  const drawBottomFlapPath = (dx: number, dy: number) => {
    const p = (x: number, y: number): [number, number] => {
      const [cx, cy] = pt(x, y);
      return [cx + dx, cy + dy];
    };
    ctx.beginPath();
    ctx.moveTo(...p(-1.49, -1.025));
    ctx.lineTo(...p(1.49, -1.025));
    ctx.lineTo(...p(0.25, 0.09));
    ctx.quadraticCurveTo(...p(0, 0.26), ...p(-0.25, 0.09));
    ctx.closePath();
  };

  // Soft penumbra shadow cast underneath the curved bottom flap's cut edges (~1.5mm paper elevation)
  ctx.filter = 'blur(11px)';
  ctx.fillStyle = 'rgba(46, 37, 28, 0.21)';
  drawBottomFlapPath(4.5, 5.5);
  ctx.fill();

  // Tight ~1mm paper-thickness ambient occlusion hugging the exact folded edge seam
  ctx.filter = 'blur(2.6px)';
  ctx.strokeStyle = 'rgba(44, 35, 26, 0.24)';
  ctx.lineWidth = 4.2;
  drawBottomFlapPath(1.8, 2.0);
  ctx.stroke();

  // 3. Punch out the interior of the bottom flap itself so shadow is strictly ONE-SIDED (only outside edge!)
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'destination-out';
  drawBottomFlapPath(0, 0);
  ctx.fillStyle = '#000';
  ctx.fill();

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates the rich directional studio shadow cast by the CLOSED organically arched top
 * triangular flap onto the curved lower flaps (~1.5mm real lifted paper gap along diagonals).
 * Smoothly fades to 0 as soon as the top flap begins lifting.
 */
export function createTopFlapClosedShadowTexture(): THREE.CanvasTexture {
  const w = 900;
  const h = 615;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Exact SVG top flap contour: M 0,0 L 600,0 L 348,220 Q 300,262 252,220 Z scaled by 1.5 (900 x 615)
  const s = w / 600;
  const drawTopFlap = (dx: number, dy: number) => {
    ctx.beginPath();
    ctx.moveTo(0 + dx, 0 + dy);
    ctx.lineTo(600 * s + dx, 0 + dy);
    ctx.lineTo(348 * s + dx, 220 * s + dy);
    ctx.quadraticCurveTo(300 * s + dx, 262 * s + dy, 252 * s + dx, 220 * s + dy);
    ctx.closePath();
  };

  ctx.save();
  // Broad soft directional studio penumbra shifted down-right under the gently arched top flap
  ctx.filter = 'blur(14px)';
  ctx.fillStyle = 'rgba(38, 30, 22, 0.25)';
  drawTopFlap(5.5, 11.5);
  ctx.fill();

  // Crisp close-range ~1mm paper-edge contact occlusion right along the diagonal cut & tip
  ctx.filter = 'blur(3.6px)';
  ctx.fillStyle = 'rgba(34, 26, 18, 0.23)';
  drawTopFlap(2.2, 4.2);
  ctx.fill();

  // Remove shadow directly under the closed flap body so only the cast rim remains crisp
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'destination-out';
  drawTopFlap(0, -1);
  ctx.fillStyle = '#000';
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a delicate directional drop shadow seated strictly behind the 400gsm invitation card
 * so as the card slides out in front of the opened botanical liner, it casts a natural studio shadow.
 */
export function createCardDropShadowTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.filter = 'blur(18px)';
  ctx.fillStyle = 'rgba(38, 30, 22, 0.24)';
  ctx.beginPath();
  ctx.roundRect(42, 38, w - 84, h - 76, 8);
  ctx.fill();

  ctx.filter = 'blur(6px)';
  ctx.fillStyle = 'rgba(38, 30, 22, 0.18)';
  ctx.beginPath();
  ctx.roundRect(48, 42, w - 96, h - 84, 6);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a small soft circular shadow texture for the wax seal contact residue.
 */
export function createSealShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.1, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(32, 22, 16, 0.48)');
  grad.addColorStop(0.65, 'rgba(32, 22, 16, 0.22)');
  grad.addColorStop(1, 'rgba(32, 22, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
