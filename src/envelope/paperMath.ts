export interface RGB {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return { r: Number.isNaN(r) ? 250 : r, g: Number.isNaN(g) ? 249 : g, b: Number.isNaN(b) ? 246 : b };
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return { r: Number.isNaN(r) ? 250 : r, g: Number.isNaN(g) ? 249 : g, b: Number.isNaN(b) ? 246 : b };
  }
  return { r: 250, g: 249, b: 246 };
}

export function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Extracts a normalized [0..1] heightfield from RGBA bitmap pixels
 * with adaptive micro-contrast stretching so any uploaded paper bitmap yields crisp relief.
 */
export function extractNormalizedHeightfield(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): Float32Array {
  const count = width * height;
  const raw = new Float32Array(count);
  let minVal = 1.0;
  let maxVal = 0.0;

  for (let i = 0; i < count; i++) {
    const idx = i * 4;
    const lum = (0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2]) / 255;
    raw[i] = lum;
    if (lum < minVal) minVal = lum;
    if (lum > maxVal) maxVal = lum;
  }

  const span = maxVal - minVal;
  if (span < 0.005) {
    raw.fill(0.5);
    return raw;
  }

  const invSpan = 1 / span;
  for (let i = 0; i < count; i++) {
    const v = (raw[i] - minVal) * invSpan;
    raw[i] = v < 1e-6 ? 0 : v > 1 - 1e-6 ? 1 : v;
  }
  return raw;
}

/**
 * Computes a tangent-space normal map RGBA buffer using a Scharr 3x3 gradient operator
 * with tileable wrap-around edge sampling so RepeatWrapping stays seamless.
 */
export function computeScharrNormalMap(
  heightfield: Float32Array,
  width: number,
  height: number,
  strength = 2.6
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);

  const sample = (x: number, y: number): number => {
    const wx = ((x % width) + width) % width;
    const wy = ((y % height) + height) % height;
    return heightfield[wy * width + wx];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tl = sample(x - 1, y - 1);
      const tc = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const ml = sample(x - 1, y);
      const mr = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const bc = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      // Scharr operator (more rotationally isotropic than standard Sobel)
      const dx = (3 * tr + 10 * mr + 3 * br - (3 * tl + 10 * ml + 3 * bl)) / 16;
      const dy = (3 * bl + 10 * bc + 3 * br - (3 * tl + 10 * tc + 3 * tr)) / 16;

      let nx = -dx * strength;
      let ny = dy * strength; // OpenGL tangent space (+Y up)
      let nz = 1.0;

      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * width + x) * 4;
      out[idx] = clampByte((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }

  return out;
}

/**
 * Guarantees mathematically seamless RepeatWrapping on any photographic paper bitmap by
 * cross-blending edge bands against a half-tile toroidally shifted copy using a smooth cosine diamond mask.
 */
export function makeSeamlessTileRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  blendFraction = 0.16
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length);
  const halfW = width >> 1;
  const halfH = height >> 1;
  const edgeBand = Math.max(0.04, Math.min(0.45, blendFraction));

  // Smooth weight = 1 in center interior, drops smoothly to 0 along all 4 outer borders
  const edgeMask = (u: number): number => {
    const dist = Math.min(u, 1 - u);
    if (dist >= edgeBand) return 1;
    const t = dist / edgeBand;
    return 0.5 - 0.5 * Math.cos(t * Math.PI);
  };

  for (let y = 0; y < height; y++) {
    const wy = edgeMask((y + 0.5) / height);
    const sy = (y + halfH) % height;
    for (let x = 0; x < width; x++) {
      const wx = edgeMask((x + 0.5) / width);
      const sx = (x + halfW) % width;
      const wOrig = wx * wy;
      const wShift = 1 - wOrig;

      const idx = (y * width + x) * 4;
      const sIdx = (sy * width + sx) * 4;
      out[idx] = clampByte(rgba[idx] * wOrig + rgba[sIdx] * wShift);
      out[idx + 1] = clampByte(rgba[idx + 1] * wOrig + rgba[sIdx + 1] * wShift);
      out[idx + 2] = clampByte(rgba[idx + 2] * wOrig + rgba[sIdx + 2] * wShift);
      out[idx + 3] = 255;
    }
  }

  return out;
}

/**
 * Generates PBR albedo, roughness, and ambient occlusion RGBA buffers from a normalized heightfield
 * and target paper tone, keeping whites clean and dark jewel tones rich without washing out.
 */
export function derivePaperPbrMaps(
  heightfield: Float32Array,
  width: number,
  height: number,
  paperHex: string,
  grainOpacityPct: number,
  contrastBoost = 1.0
): {
  albedo: Uint8ClampedArray;
  roughness: Uint8ClampedArray;
  ao: Uint8ClampedArray;
} {
  const count = width * height;
  const albedo = new Uint8ClampedArray(count * 4);
  const roughness = new Uint8ClampedArray(count * 4);
  const ao = new Uint8ClampedArray(count * 4);

  const base = hexToRgb(paperHex);
  const baseLum = (0.299 * base.r + 0.587 * base.g + 0.114 * base.b) / 255;
  const grainFactor = Math.max(0.25, Math.min(1, grainOpacityPct / 100));
  const boost = Math.max(0.5, Math.min(2.2, contrastBoost));

  // Keep tonal variation delicate on velvety cotton, richer on fibrous/parchment stocks & dark jewel tones
  const variationAmplitude = (baseLum > 0.6 ? 0.088 : 0.22) * grainFactor * boost;

  for (let i = 0; i < count; i++) {
    const h = heightfield[i]; // 0 = valley, 1 = crest
    const centered = h - 0.5;
    const mod = 1 + centered * variationAmplitude;
    const idx = i * 4;

    albedo[idx] = clampByte(base.r * mod);
    albedo[idx + 1] = clampByte(base.g * mod);
    albedo[idx + 2] = clampByte(base.b * mod);
    albedo[idx + 3] = 255;

    // Valleys completely matte (~0.95), cellulose crests subtly more diffusive (~0.78)
    const roughVal = Math.max(0.72, 0.95 - h * 0.16 * grainFactor * Math.min(1.3, boost));
    const roughByte = clampByte(roughVal * 255);
    roughness[idx] = roughByte;
    roughness[idx + 1] = roughByte;
    roughness[idx + 2] = roughByte;
    roughness[idx + 3] = 255;

    // Subtle crevice darkening in valleys for tactile depth even under soft fill light
    const aoVal = Math.max(0.58, 1.0 - (1.0 - h) * 0.26 * grainFactor * Math.min(1.35, boost));
    const aoByte = clampByte(aoVal * 255);
    ao[idx] = aoByte;
    ao[idx + 1] = aoByte;
    ao[idx + 2] = aoByte;
    ao[idx + 3] = 255;
  }

  return { albedo, roughness, ao };
}
