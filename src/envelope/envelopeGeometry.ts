import * as THREE from 'three';

/**
 * Exact 600 x 410 proportion mapped to 3.0 x 2.05 Three.js world units.
 */
export const ENVELOPE_W = 3.0;
export const ENVELOPE_H = 2.05;
export const PAPER_THICKNESS = 0.016;
export const ENVELOPE_DEPTH = 0.092;

/**
 * Normalizes UVs of an ExtrudeGeometry onto [0..1] in envelope space and populates uv2 for aoMap.
 */
function normalizeEnvelopeUVs(
  geo: THREE.BufferGeometry,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  flipU = false
) {
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    let u = (x - minX) / spanX;
    const v = (y - minY) / spanY;
    if (flipU) u = 1 - u;
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }

  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('uv2', new THREE.BufferAttribute(uv.slice(), 2));
}

function addUv2(geo: THREE.BufferGeometry) {
  if (geo.attributes.uv && !geo.attributes.uv2) {
    geo.setAttribute('uv2', geo.attributes.uv.clone());
  }
}

/**
 * Exact vertical pillow height of the cushioned front cotton face at any local envelope (x, y).
 * Combines central card-belly puffing, organic mid-edge fold fullness (pinched at corners),
 * and whisper-soft handmade cotton paper tension ripple. Shared with the 3D postage stamp.
 */
export function sampleFrontPillowZ(x: number, y: number): number {
  const nx = Math.max(0, Math.min(1, (x + ENVELOPE_W * 0.5) / ENVELOPE_W));
  const ny = Math.max(0, Math.min(1, (y + ENVELOPE_H * 0.5) / ENVELOPE_H));
  const sx = Math.sin(nx * Math.PI);
  const sy = Math.sin(ny * Math.PI);
  const corePillow = Math.pow(Math.max(0, sx * sy), 0.68) * 0.054;
  // Soft folded-edge fullness along mid-spans (pinches cleanly to 0 at all 4 corners!)
  const edgeFullness = (Math.pow(sx, 1.35) + Math.pow(sy, 1.35)) * 0.0068;
  // Subtle organic handmade-paper surface ripple
  const organicWave =
    sx *
    sy *
    (0.0026 * Math.sin(nx * 3.4 + ny * 2.1 + 0.5) +
      0.0017 * Math.cos(nx * 5.2 - ny * 3.9));
  return corePillow + edgeFullness + organicWave;
}

/**
 * Builds the organically pillowed front face of the envelope (+Z facing camera at front-idle).
 * Gentle central cushion + subtle handmade paper ripple catches raking light like real cotton stock.
 */
export function createFrontPillowedGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(ENVELOPE_W, ENVELOPE_H, 32, 22);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, sampleFrontPillowZ(x, y));
  }

  geo.computeVertexNormals();
  addUv2(geo);
  return geo;
}

export const STAMP_W = 0.44;
export const STAMP_H = 0.54;
export const STAMP_CENTER_X = 1.07;
export const STAMP_CENTER_Y = 0.58;
export const STAMP_ROT_Z = -0.026; // ~-1.5deg authentic hand-affixed micro-tilt

/**
 * Builds a real 3D scalloped-edge perforated postage stamp extruded with beveled paper thickness
 * and conformed vertex-by-vertex onto the curved pillowed front face of the envelope,
 * plus a conformed soft shadow plane tucked directly underneath the perforated teeth.
 */
export function createPostageStampGeometries(): {
  stampGeo: THREE.BufferGeometry;
  shadowGeo: THREE.BufferGeometry;
} {
  const hw = STAMP_W * 0.5;
  const hh = STAMP_H * 0.5;
  const notchesX = 9;
  const notchesY = 11;
  const stepX = STAMP_W / notchesX;
  const stepY = STAMP_H / notchesY;
  const notchR = 0.014;

  // Build perforated stamp silhouette clockwise with crisp semicircular scalloped notches
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);

  // Bottom edge (-hw -> +hw)
  for (let i = 0; i < notchesX; i++) {
    const cx = -hw + (i + 0.5) * stepX;
    shape.lineTo(cx - notchR, -hh);
    shape.absarc(cx, -hh, notchR, Math.PI, 0, true);
  }
  shape.lineTo(hw, -hh);

  // Right edge (-hh -> +hh)
  for (let i = 0; i < notchesY; i++) {
    const cy = -hh + (i + 0.5) * stepY;
    shape.lineTo(hw, cy - notchR);
    shape.absarc(hw, cy, notchR, -Math.PI / 2, Math.PI / 2, true);
  }
  shape.lineTo(hw, hh);

  // Top edge (+hw -> -hw)
  for (let i = notchesX - 1; i >= 0; i--) {
    const cx = -hw + (i + 0.5) * stepX;
    shape.lineTo(cx + notchR, hh);
    shape.absarc(cx, hh, notchR, 0, Math.PI, true);
  }
  shape.lineTo(-hw, hh);

  // Left edge (+hh -> -hh)
  for (let i = notchesY - 1; i >= 0; i--) {
    const cy = -hh + (i + 0.5) * stepY;
    shape.lineTo(-hw, cy + notchR);
    shape.absarc(-hw, cy, notchR, Math.PI / 2, (3 * Math.PI) / 2, true);
  }
  shape.closePath();

  const stampGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0052,
    bevelEnabled: true,
    bevelThickness: 0.001,
    bevelSize: 0.0008,
    bevelSegments: 1,
    curveSegments: 6,
  });

  // Normalize UVs in local stamp coordinates before transforming onto the curved envelope surface
  normalizeEnvelopeUVs(stampGeo, -hw, hw, -hh, hh, false);

  const cosR = Math.cos(STAMP_ROT_Z);
  const sinR = Math.sin(STAMP_ROT_Z);

  const conformToFrontSurface = (geo: THREE.BufferGeometry, zLift: number, offsetX = 0, offsetY = 0) => {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      const lz = pos.getZ(i);
      const ex = STAMP_CENTER_X + offsetX + lx * cosR - ly * sinR;
      const ey = STAMP_CENTER_Y + offsetY + lx * sinR + ly * cosR;
      const ez = sampleFrontPillowZ(ex, ey) + zLift + lz;
      pos.setXYZ(i, ex, ey, ez);
    }
    geo.computeVertexNormals();
  };

  // Seat perforated 3D stamp strictly proud of front cotton pillowing (zero clipping!)
  conformToFrontSurface(stampGeo, 0.0022);

  // Conformed directional paper-thickness drop shadow tucked strictly beneath the 3D stamp
  const shadowGeo = new THREE.PlaneGeometry(STAMP_W * 1.38, STAMP_H * 1.34, 4, 4);
  addUv2(shadowGeo);
  conformToFrontSurface(shadowGeo, 0.001, 0.012, -0.014);

  return { stampGeo, shadowGeo };
}

function lineToSubdivided(
  shape: THREE.Shape,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  steps: number
) {
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    shape.lineTo(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
  }
}

/**
 * Builds the 3-sided U-shaped beveled perimeter wall (Left, Bottom, Right) sculpted with an
 * organic lens-shaped stuffed-envelope thickness profile: crisply pinched at the 4 corners
 * and gently puffed through the mid-spans of each folded edge so the 90deg flip silhouette
 * looks like real folded 350gsm cotton stationery rather than a rigid flat board.
 */
export function createEnvelopeEdgeFrameGeometry(): THREE.BufferGeometry {
  const hw = ENVELOPE_W * 0.5;
  const hh = ENVELOPE_H * 0.5;
  const r = 0.016;
  const wall = 0.026;

  const uShape = new THREE.Shape();
  uShape.moveTo(-hw, hh - 0.006);
  lineToSubdivided(uShape, -hw, hh - 0.006, -hw, -hh + r, 10);
  uShape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  lineToSubdivided(uShape, -hw + r, -hh, hw - r, -hh, 14);
  uShape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  lineToSubdivided(uShape, hw, -hh + r, hw, hh - 0.006, 10);
  uShape.lineTo(hw - wall, hh - 0.006);
  lineToSubdivided(uShape, hw - wall, hh - 0.006, hw - wall, -hh + wall, 10);
  lineToSubdivided(uShape, hw - wall, -hh + wall, -hw + wall, -hh + wall, 14);
  lineToSubdivided(uShape, -hw + wall, -hh + wall, -hw + wall, hh - 0.006, 10);
  uShape.closePath();

  const geo = new THREE.ExtrudeGeometry(uShape, {
    depth: ENVELOPE_DEPTH - 0.008,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.006,
    bevelSegments: 3,
    curveSegments: 8,
  });
  // Center along Z then sculpt organic pinched-corner / puffed-mid-edge lens curvature
  geo.translate(0, 0, -(ENVELOPE_DEPTH - 0.008) * 0.5);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const nx = Math.max(0, Math.min(1, (vx + hw) / ENVELOPE_W));
    const ny = Math.max(0, Math.min(1, (vy + hh) / ENVELOPE_H));
    // Pinched crisp corners -> plump organic cotton mid-edges + micro paper wave
    const edgeBelly = Math.max(Math.sin(nx * Math.PI), Math.sin(ny * Math.PI));
    const bellyPow = Math.pow(edgeBelly, 1.15);
    // Keep front (+Z) flush with front pillow perimeter (+0.041..+0.051) and back (-Z) strictly behind
    // the curved bottom flap (-0.024..-0.035) so perimeter thickness reads organically with ZERO edge bleed!
    const lensScale = vz >= 0 ? 0.84 + bellyPow * 0.2 : 0.5 + bellyPow * 0.22;
    const microRipple = Math.sin(nx * 9.5 + ny * 7.2) * 0.0014 * edgeBelly;
    pos.setZ(i, vz * lensScale + microRipple);
  }
  geo.computeVertexNormals();
  normalizeEnvelopeUVs(geo, -hw, hw, -hh, hh);
  return geo;
}

/**
 * Builds the folded front-top paper lip and subtle recessed pocket mouth along the top edge
 * so all 4 sides exhibit tangible 350gsm folded cotton thickness when rotating in 3D,
 * while leaving the central pocket slot cleanly open for the 400gsm invitation card.
 */
export function createTopPocketLipGeometries(): {
  frontLipGeo: THREE.BufferGeometry;
  pocketShadowGeo: THREE.BufferGeometry;
} {
  const hh = ENVELOPE_H * 0.5;

  // Front top folded cotton sheet edge (strictly on the +Z front wall [+0.034..+0.048], behind emerging card!)
  const frontLipGeo = new THREE.BoxGeometry(ENVELOPE_W - 0.01, 0.014, 0.014, 16, 1, 1);
  frontLipGeo.translate(0, hh - 0.007, 0.041);
  // Gently bow top front lip to match sampleFrontPillowZ mid-edge puffing
  const fPos = frontLipGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const x = fPos.getX(i);
    const nx = Math.max(0, Math.min(1, (x + ENVELOPE_W * 0.5) / ENVELOPE_W));
    fPos.setZ(i, fPos.getZ(i) + Math.pow(Math.sin(nx * Math.PI), 1.35) * 0.0068);
  }
  frontLipGeo.computeVertexNormals();
  addUv2(frontLipGeo);

  // Subtle recessed pocket cavity strip strictly BEHIND the card channel ([+0.022..+0.034])
  const pocketShadowGeo = new THREE.BoxGeometry(ENVELOPE_W - 0.056, 0.014, 0.012);
  pocketShadowGeo.translate(0, hh - 0.014, 0.028);
  addUv2(pocketShadowGeo);

  return { frontLipGeo, pocketShadowGeo };
}

/**
 * Organic pillow curvature (negative Z = toward viewer on back side) for the left/right side wings.
 */
function sampleWingOrganicZ(u: number, yNorm: number, sideSign: number): number {
  const vBell = Math.sin(Math.max(0, Math.min(1, yNorm)) * Math.PI);
  // Rolls softly off the folded vertical spine (u=0 -> 0) and domes outward up to -0.0115 over the card
  const arch = Math.sin(u * Math.PI * 0.78) * (0.0045 + 0.005 * vBell);
  // Subtle ~1mm lifted cut-paper lip along diagonal inner edge + whisper-soft handmade wave
  const edgeCurl = Math.pow(u, 2.2) * vBell * 0.002;
  const ripple = Math.sin(yNorm * 5.2 + u * 3.1 + sideSign) * 0.0009 * u * vBell;
  return -(arch + edgeCurl + ripple);
}

/**
 * Builds a subdivided 3D organically curved left or right side wing with a crisp ~1.2mm beveled
 * cut-paper edge rim (group 0 = cotton face, group 1 = beveled edge rim).
 * Strictly stays on local -Z so the tucked invitation card never clips.
 */
export function createSideWingGeometry(side: 'left' | 'right'): THREE.BufferGeometry {
  const hw = ENVELOPE_W * 0.5;
  const hh = ENVELOPE_H * 0.5;
  const sideSign = side === 'left' ? 1 : -1; // +X is visual LEFT when envelope is flipped 180deg
  const rowsY = 18;
  const colsU = 12;
  const edgeThick = 0.0085;

  const yMin = -hh + 0.012;
  const yMax = hh - 0.012;

  // Inner diagonal edge X(y) matching the original rounded triangular wing contour cleanly
  const sampleInnerX = (y: number): number => {
    const absY = Math.abs(y);
    const maxY = hh - 0.012;
    if (absY <= 0.14) {
      // Smooth rounded nose curving from 0.14 down to 0.095 at y = 0
      const k = absY / 0.14;
      return sideSign * (0.095 + 0.045 * k * k);
    }
    const frac = (absY - 0.14) / Math.max(0.001, maxY - 0.14);
    return sideSign * (0.14 + frac * (hw - 0.14));
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  const faceIndices: number[] = [];
  const edgeIndices: number[] = [];

  const pushVert = (x: number, y: number, z: number): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    const u = 1 - (x + hw) / ENVELOPE_W;
    const v = (y + hh) / ENVELOPE_H;
    uvs.push(u, v);
    return idx;
  };

  // 1. Main curved outer cotton face (facing -Z)
  const grid: number[][] = [];
  for (let r = 0; r <= rowsY; r++) {
    const yNorm = r / rowsY;
    const y = yMin + yNorm * (yMax - yMin);
    const xOuter = sideSign * hw;
    const xInner = sampleInnerX(y);
    const rowIdx: number[] = [];
    for (let c = 0; c <= colsU; c++) {
      const u = c / colsU; // 0 at outer vertical fold spine -> 1 at inner diagonal cut
      const x = xOuter + (xInner - xOuter) * u;
      const z = sampleWingOrganicZ(u, yNorm, sideSign);
      rowIdx.push(pushVert(x, y, z));
    }
    grid.push(rowIdx);
  }

  for (let r = 0; r < rowsY; r++) {
    for (let c = 0; c < colsU; c++) {
      const a = grid[r][c];
      const b = grid[r][c + 1];
      const d = grid[r + 1][c];
      const e = grid[r + 1][c + 1];
      // Ensure outward normal always points -Z regardless of sideSign
      if (sideSign > 0) {
        // x decreases as c increases, y increases as r increases -> (b-a)x(d-a) = (-dx,0)x(0,+dy) = -Z
        faceIndices.push(a, b, d, b, e, d);
      } else {
        // x increases as c increases, y increases as r increases -> (d-a)x(b-a) = -Z
        faceIndices.push(a, d, b, b, d, e);
      }
    }
  }

  // 2. Crisp ~1.2mm cut-paper thickness bevel rim along the diagonal inner edge (c = colsU)
  const rimFront: number[] = [];
  const rimBack: number[] = [];
  for (let r = 0; r <= rowsY; r++) {
    const yNorm = r / rowsY;
    const y = yMin + yNorm * (yMax - yMin);
    const xInner = sampleInnerX(y);
    const zFront = sampleWingOrganicZ(1, yNorm, sideSign);
    rimFront.push(pushVert(xInner, y, zFront));
    rimBack.push(pushVert(xInner - sideSign * 0.0025, y, zFront + edgeThick));
  }
  for (let r = 0; r < rowsY; r++) {
    const a = rimFront[r];
    const b = rimBack[r];
    const d = rimFront[r + 1];
    const e = rimBack[r + 1];
    if (sideSign > 0) {
      edgeIndices.push(a, d, b, b, d, e);
    } else {
      edgeIndices.push(a, b, d, b, e, d);
    }
  }

  const allIndices = new Uint32Array(faceIndices.length + edgeIndices.length);
  allIndices.set(faceIndices, 0);
  allIndices.set(edgeIndices, faceIndices.length);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('uv2', new THREE.Float32BufferAttribute(uvs.slice(), 2));
  geo.setIndex(new THREE.BufferAttribute(allIndices, 1));
  geo.clearGroups();
  geo.addGroup(0, faceIndices.length, 0);
  geo.addGroup(faceIndices.length, edgeIndices.length, 1);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Exact rounded trapezoidal top Y contour of the bottom flap for any local x in [-hw..+hw].
 */
function sampleBottomFlapTopY(x: number): number {
  const hw = ENVELOPE_W * 0.5;
  const hh = ENVELOPE_H * 0.5;
  const absX = Math.abs(x);
  if (absX <= 0.25) {
    // Quadratic Bezier apex: (-0.25, 0.09) -> control (0, 0.26) -> (+0.25, 0.09)
    const t = 0.5 + absX / 0.5;
    const omt = 1 - t;
    return omt * omt * 0.09 + 2 * omt * t * 0.26 + t * t * 0.09;
  }
  const frac = Math.min(1, (absX - 0.25) / Math.max(0.001, hw - 0.01 - 0.25));
  return 0.09 * (1 - frac) + -hh * frac;
}

/**
 * Organic pillow curvature (negative Z = toward viewer on back side) for the trapezoidal bottom flap.
 */
function sampleBottomFlapOrganicZ(xNorm: number, v: number): number {
  const sx = Math.sin(Math.max(0, Math.min(1, xNorm)) * Math.PI);
  // Soft rolled bottom fold crease (v=0 -> 0) arching organically outward up to -0.0175 over the wings
  const belly = Math.sin(v * Math.PI * 0.84) * Math.pow(sx, 0.62) * 0.014;
  // Subtle ~1.2mm paper tension along the diagonal cut edges + gentle handmade wave
  const diagonalLift = Math.pow(v, 1.8) * Math.pow(sx, 0.9) * 0.0032;
  const ripple = Math.sin(xNorm * 6.4 - v * 3.8) * 0.0012 * sx * v;
  return -(belly + diagonalLift + ripple);
}

/**
 * Builds a subdivided 3D organically curved trapezoidal bottom flap with a crisp ~1.3mm beveled
 * cut-paper edge rim (group 0 = cotton face, group 1 = beveled edge rim) that billows gently
 * over the thick invitation card and side wings beneath it.
 */
export function createBottomFlapGeometry(): THREE.BufferGeometry {
  const hw = ENVELOPE_W * 0.5;
  const hh = ENVELOPE_H * 0.5;
  const colsX = 28;
  const rowsV = 14;
  const edgeThick = 0.0095;

  const positions: number[] = [];
  const uvs: number[] = [];
  const faceIndices: number[] = [];
  const edgeIndices: number[] = [];

  const pushVert = (x: number, y: number, z: number): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    uvs.push(1 - (x + hw) / ENVELOPE_W, (y + hh) / ENVELOPE_H);
    return idx;
  };

  const grid: number[][] = [];
  for (let r = 0; r <= rowsV; r++) {
    const v = r / rowsV; // 0 at bottom fold crease -> 1 at diagonal/apex cut edge
    const rowIdx: number[] = [];
    for (let c = 0; c <= colsX; c++) {
      const xNorm = c / colsX;
      const x = (-hw + 0.01) + xNorm * (ENVELOPE_W - 0.02);
      const yTop = Math.max(-hh + 0.006, sampleBottomFlapTopY(x));
      const y = -hh + v * (yTop - -hh);
      const z = sampleBottomFlapOrganicZ(xNorm, v);
      rowIdx.push(pushVert(x, y, z));
    }
    grid.push(rowIdx);
  }

  // x increases with c, y increases with r -> (d-a)x(b-a) points -Z (toward viewer on back!)
  for (let r = 0; r < rowsV; r++) {
    for (let c = 0; c < colsX; c++) {
      const a = grid[r][c];
      const b = grid[r][c + 1];
      const d = grid[r + 1][c];
      const e = grid[r + 1][c + 1];
      faceIndices.push(a, d, b, b, d, e);
    }
  }

  // Crisp ~1.3mm beveled cut-paper rim skirt along the top diagonal & rounded-apex contour (r = rowsV)
  const rimFront: number[] = [];
  const rimBack: number[] = [];
  for (let c = 0; c <= colsX; c++) {
    const xNorm = c / colsX;
    const x = (-hw + 0.01) + xNorm * (ENVELOPE_W - 0.02);
    const yTop = Math.max(-hh + 0.006, sampleBottomFlapTopY(x));
    const zFront = sampleBottomFlapOrganicZ(xNorm, 1);
    rimFront.push(pushVert(x, yTop, zFront));
    rimBack.push(pushVert(x, yTop + 0.0028, zFront + edgeThick));
  }
  for (let c = 0; c < colsX; c++) {
    const a = rimFront[c];
    const b = rimFront[c + 1];
    const d = rimBack[c];
    const e = rimBack[c + 1];
    edgeIndices.push(a, d, b, b, d, e);
  }

  const allIndices = new Uint32Array(faceIndices.length + edgeIndices.length);
  allIndices.set(faceIndices, 0);
  allIndices.set(edgeIndices, faceIndices.length);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('uv2', new THREE.Float32BufferAttribute(uvs.slice(), 2));
  geo.setIndex(new THREE.BufferAttribute(allIndices, 1));
  geo.clearGroups();
  geo.addGroup(0, faceIndices.length, 0);
  geo.addGroup(faceIndices.length, edgeIndices.length, 1);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a subdivided shadow plane conformed to the gentle pillowing of the curved back flaps
 * so layered 1-2mm flap shadows hug the organic paper curvature cleanly with zero Z-fighting.
 */
export function createConformedBackShadowGeometry(archAmplitude: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(ENVELOPE_W, ENVELOPE_H, 20, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = Math.max(0, Math.min(1, (x + ENVELOPE_W * 0.5) / ENVELOPE_W));
    const ny = Math.max(0, Math.min(1, (y + ENVELOPE_H * 0.5) / ENVELOPE_H));
    // Note: mesh is rotated Y = PI in scene, so local +Z faces toward camera (-Z in envelope space!)
    const dome = Math.pow(Math.max(0, Math.sin(nx * Math.PI) * Math.sin(ny * Math.PI)), 0.72);
    pos.setZ(i, dome * archAmplitude);
  }
  geo.computeVertexNormals();
  addUv2(geo);
  return geo;
}

/**
 * Exact Y contour of the triangular top flap from SVG specification:
 * M 0,0 L 600,0 L 348,220 Q 300,262 252,220 Z
 * Mapped onto x in [-ENVELOPE_W/2 .. +ENVELOPE_W/2], returning drop below top hinge (0..~1.21).
 */
export function topFlapContourDrop(xNorm: number): number {
  // xNorm in [-1..1] corresponds to svgX in [0..600] where 0 -> 300
  const absX = Math.abs(xNorm) * 300; // 0..300 from center to outer corner
  const svgToWorld = ENVELOPE_W / 600; // 0.005 world units per svg px

  if (absX <= 48) {
    // Quadratic Bezier tip: P0=(252,220), P1=(300,262), P2=(348,220)
    // Symmetrically, x(t) = 252 + 96*t -> t = 0.5 + (absX / 96)
    const t = 0.5 + absX / 96;
    const omt = 1 - t;
    const svgY = omt * omt * 220 + 2 * omt * t * 262 + t * t * 220;
    return svgY * svgToWorld;
  }

  // Straight diagonal from (48, 220) to (300, 0)
  const frac = (absX - 48) / (300 - 48);
  const svgY = 220 * (1 - frac);
  return Math.max(0, svgY * svgToWorld);
}

export interface FlexibleFlapMeshData {
  group: THREE.Group;
  outerGeo: THREE.BufferGeometry;
  innerLinerGeo: THREE.BufferGeometry;
  outerRestPos: Float32Array;
  innerRestPos: Float32Array;
  outerVWeights: Float32Array;
  innerVWeights: Float32Array;
  applyBend: (bendAmount: number, openProgress?: number) => void;
  dispose: () => void;
}

/**
 * Organic resting folded-paper curvature for the closed top triangular flap (-Z = proud toward viewer):
 * - Soft rounded ~1.5mm folded cotton shoulder arch across the upper-mid flap
 * - Subtle organic ~1mm lift along the diagonal cut edges (catching grazing studio light!)
 * - Soft gentle press-down right at the lower tip where the hand-pressed crimson wax seal anchors it
 */
function sampleTopFlapRestArchZ(xNorm: number, v: number): number {
  const absX = Math.abs(xNorm);
  const lateralMask = Math.cos(Math.min(1, absX) * Math.PI * 0.5);
  // Natural puffed cotton paper shoulder arching gently off the top crease (-0.023 peak)
  const shoulderRoll = Math.sin(v * Math.PI) * Math.pow(Math.max(0, lateralMask), 0.55) * 0.023;
  // Subtle ~1.2mm lifted edge along the diagonal wings
  const diagonalLift = Math.sin(v * Math.PI * 0.85) * Math.sin(absX * Math.PI) * 0.0085;
  // Soft dimple right around the wax-seal tip, clamped so archZ ALWAYS stays <= -0.001 (zero shadow poke!)
  const tipPress =
    Math.exp(-((absX / 0.24) ** 2)) * Math.pow(Math.max(0, (v - 0.56) / 0.44), 1.55) * 0.0065;
  const microRipple = Math.sin(xNorm * 4.6 + v * 5.2) * 0.0014 * lateralMask * Math.sin(v * Math.PI);
  return -Math.max(0.001, shoulderRoll + diagonalLift - tipPress + microRipple);
}

/**
 * Builds the hinged top triangular flap pivoted at y = 0 (top fold crease),
 * subdivided into 14 rows x 26 cols with authentic organic resting paper curvature when closed
 * and dynamic aerodynamic flex + flat relaxation as it unfolds behind the card.
 */
export function createFlexibleTopFlap(
  outerMat: THREE.Material,
  linerMat: THREE.Material,
  innerPaperMat: THREE.Material
): FlexibleFlapMeshData {
  const cols = 26;
  const rows = 14;
  const hw = ENVELOPE_W * 0.5;
  const flapThickness = PAPER_THICKNESS * 0.96;

  const buildTriangularGrid = (
    scaleX: number,
    marginTop: number,
    marginTip: number,
    zOffset: number,
    facingNegZ: boolean
  ) => {
    const vertCount = (rows + 1) * (cols + 1);
    const positions = new Float32Array(vertCount * 3);
    const flatRestPos = new Float32Array(vertCount * 3);
    const restArch = new Float32Array(vertCount);
    const uvs = new Float32Array(vertCount * 2);
    const vWeights = new Float32Array(vertCount);
    const indices: number[] = [];

    for (let r = 0; r <= rows; r++) {
      const v = r / rows; // 0 at hinge, 1 at pointed contour edge
      for (let c = 0; c <= cols; c++) {
        const u = c / cols; // 0..1
        const xNorm = u * 2 - 1; // -1..1
        const x = xNorm * hw * scaleX;
        const maxDrop = Math.max(0.015, topFlapContourDrop(xNorm) - marginTip);
        const y = -(marginTop + v * Math.max(0.005, maxDrop - marginTop));
        const archZ = sampleTopFlapRestArchZ(xNorm, v);

        const idx = r * (cols + 1) + c;
        flatRestPos[idx * 3] = x;
        flatRestPos[idx * 3 + 1] = y;
        flatRestPos[idx * 3 + 2] = zOffset;
        restArch[idx] = archZ;

        // Start in closed organic curved state (openProgress = 0)
        positions[idx * 3] = x;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = zOffset + archZ;

        // Flip U so liner/texture reads cleanly without mirroring when open
        uvs[idx * 2] = 1 - u;
        uvs[idx * 2 + 1] = 1 - (Math.abs(y) / 1.32);

        // Bend weight increases smoothly with distance from hinge (y=0)
        const distFromHinge = Math.abs(y) / 1.25;
        vWeights[idx] = Math.pow(distFromHinge, 1.75);
      }
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * (cols + 1) + c;
        const b = a + 1;
        const d = (r + 1) * (cols + 1) + c;
        const e = d + 1;
        if (facingNegZ) {
          indices.push(a, b, d);
          indices.push(b, e, d);
        } else {
          indices.push(a, d, b);
          indices.push(b, d, e);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('uv2', new THREE.BufferAttribute(uvs.slice(), 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    return {
      geo,
      restPos: flatRestPos,
      restArch,
      vWeights,
    };
  };

  // Outer cotton face (-Z when closed)
  const outer = buildTriangularGrid(1.0, 0, 0, -flapThickness * 0.5, true);
  // Inner cotton backing (+Z when closed, reveals cotton border perimeter around the liner!)
  const innerBacking = buildTriangularGrid(1.0, 0, 0, flapThickness * 0.5, false);
  // Bonded decorative liner inset by crisp 0.085 cotton border margin (+Z slightly proud of inner backing)
  const innerLiner = buildTriangularGrid(0.935, 0.03, 0.095, flapThickness * 0.5 + 0.0025, false);

  // Build thin closed perimeter bevel skirt connecting outer and innerBacking along the contour (v = 1)
  const skirtVerts: number[] = [];
  const skirtFlatVerts: number[] = [];
  const skirtUvs: number[] = [];
  const skirtWeights: number[] = [];
  const skirtArch: number[] = [];
  const skirtIndices: number[] = [];

  for (let c = 0; c <= cols; c++) {
    const idxBottom = rows * (cols + 1) + c;
    const ox = outer.restPos[idxBottom * 3];
    const oy = outer.restPos[idxBottom * 3 + 1];
    const oz = outer.restPos[idxBottom * 3 + 2];
    const iz = innerBacking.restPos[idxBottom * 3 + 2];
    const archZ = outer.restArch[idxBottom];
    const w = outer.vWeights[idxBottom];
    const u = c / cols;

    skirtFlatVerts.push(ox, oy, oz);
    skirtVerts.push(ox, oy, oz + archZ);
    skirtUvs.push(u, 0);
    skirtWeights.push(w);
    skirtArch.push(archZ);

    skirtFlatVerts.push(ox, oy, iz);
    skirtVerts.push(ox, oy, iz + archZ);
    skirtUvs.push(u, 1);
    skirtWeights.push(w);
    skirtArch.push(archZ);
  }
  for (let c = 0; c < cols; c++) {
    const a = c * 2;
    const b = a + 1;
    const d = a + 2;
    const e = a + 3;
    skirtIndices.push(a, d, b);
    skirtIndices.push(b, d, e);
  }

  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(skirtVerts), 3));
  skirtGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(skirtUvs), 2));
  skirtGeo.setAttribute('uv2', new THREE.BufferAttribute(new Float32Array(skirtUvs), 2));
  skirtGeo.setIndex(skirtIndices);
  skirtGeo.computeVertexNormals();
  const skirtRestPos = new Float32Array(skirtFlatVerts);
  const skirtVWeights = new Float32Array(skirtWeights);
  const skirtArchArr = new Float32Array(skirtArch);

  const outerMesh = new THREE.Mesh(outer.geo, outerMat);
  outerMesh.castShadow = true;
  outerMesh.receiveShadow = true;

  const innerBackingMesh = new THREE.Mesh(innerBacking.geo, innerPaperMat);
  innerBackingMesh.receiveShadow = true;

  const innerLinerMesh = new THREE.Mesh(innerLiner.geo, linerMat);
  innerLinerMesh.receiveShadow = true;

  const skirtMesh = new THREE.Mesh(skirtGeo, innerPaperMat);

  const group = new THREE.Group();
  group.add(outerMesh, innerBackingMesh, innerLinerMesh, skirtMesh);

  const applyBend = (bendAmount: number, openProgress = 0) => {
    const archFactor = Math.max(0, 1 - openProgress * 1.15);
    const deform = (
      geo: THREE.BufferGeometry,
      rest: Float32Array,
      arch: Float32Array,
      weights: Float32Array
    ) => {
      const attr = geo.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < weights.length; i++) {
        const w = weights[i];
        arr[i * 3] = rest[i * 3];
        arr[i * 3 + 1] = rest[i * 3 + 1] + w * bendAmount * bendAmount * 0.08;
        arr[i * 3 + 2] = rest[i * 3 + 2] + arch[i] * archFactor + w * bendAmount;
      }
      attr.needsUpdate = true;
      geo.computeVertexNormals();
    };

    deform(outer.geo, outer.restPos, outer.restArch, outer.vWeights);
    deform(innerBacking.geo, innerBacking.restPos, innerBacking.restArch, innerBacking.vWeights);
    deform(innerLiner.geo, innerLiner.restPos, innerLiner.restArch, innerLiner.vWeights);
    deform(skirtGeo, skirtRestPos, skirtArchArr, skirtVWeights);
  };

  return {
    group,
    outerGeo: outer.geo,
    innerLinerGeo: innerLiner.geo,
    outerRestPos: outer.restPos,
    innerRestPos: innerLiner.restPos,
    outerVWeights: outer.vWeights,
    innerVWeights: innerLiner.vWeights,
    applyBend,
    dispose: () => {
      outer.geo.dispose();
      innerBacking.geo.dispose();
      innerLiner.geo.dispose();
      skirtGeo.dispose();
    },
  };
}

/**
 * Builds the thick 400gsm invitation card geometry (beveled solid card with distinct front face + edge).
 */
export function createInvitationCardGeometry(): {
  bodyGeo: THREE.BufferGeometry;
  faceGeo: THREE.BufferGeometry;
} {
  const cardW = 2.74;
  const cardH = 1.86;
  const hw = cardW * 0.5;
  const hh = cardH * 0.5;
  const r = 0.012;

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.0025,
    bevelSegments: 2,
    curveSegments: 6,
  });
  bodyGeo.translate(0, 0, -0.009);
  normalizeEnvelopeUVs(bodyGeo, -hw, hw, -hh, hh);

  // Crisp printed face sitting cleanly proud of the card body (0.0125)
  const faceGeo = new THREE.PlaneGeometry(cardW - 0.008, cardH - 0.008, 1, 1);
  addUv2(faceGeo);

  return { bodyGeo, faceGeo };
}

/**
 * Polar radius of the organic hand-poured molten wax seal silhouette.
 */
function waxSealRadius(theta: number): number {
  return (
    0.295 *
    (1 +
      0.055 * Math.cos(3 * theta + 0.45) +
      0.036 * Math.sin(5 * theta - 0.72) +
      0.021 * Math.cos(7 * theta + 1.15) +
      0.012 * Math.sin(2 * theta + 2.0))
  );
}

/**
 * Sculpted vertical profile zTop(rNorm) of the hand-poured wax seal:
 * - Inner medallion dish (0..0.64): softly recessed (~0.036)
 * - Raised poured molten lip (0.64..0.88): smooth plump wax ridge peaking at ~0.056
 * - Rounded molten outer shoulder (0.88..1.0): curves gracefully down to paper contact (~0.008)
 */
function waxTopHeight(rNorm: number): number {
  if (rNorm < 0.62) {
    // Gently concave inner stamped dish
    const k = rNorm / 0.62;
    return 0.044 + 0.004 * k * k;
  }
  if (rNorm < 0.87) {
    // Raised molten wax rolled bead (visibly proud in 3D profile during flip)
    const k = (rNorm - 0.62) / 0.25;
    const arch = Math.sin(k * Math.PI);
    return 0.048 + arch * 0.025;
  }
  // Smooth rounded molten shoulder sloping down to the paper
  const k = Math.min(1, (rNorm - 0.87) / 0.13);
  return 0.048 * Math.cos(k * Math.PI * 0.44) + 0.005;
}

/**
 * Evaluates a point along a jagged organic fracture ray from center (rNorm=0) to perimeter (rNorm=1).
 * Both adjacent fragments share the EXACT same function so their seams lock together with zero gap!
 */
function sampleCrackRay(angle: number, jitterSign: number, rNorm: number): [number, number] {
  const rMax = waxSealRadius(angle);
  const r = rNorm * rMax;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // Organic subtle zigzag that vanishes cleanly at rNorm=0 and rNorm=1
  const env = Math.sin(rNorm * Math.PI);
  const offset = env * jitterSign * (0.015 * Math.sin(rNorm * Math.PI * 2.15) + 0.006 * Math.sin(rNorm * Math.PI * 4.0));
  const px = -sin;
  const py = cos;
  return [cos * r + px * offset, sin * r + py * offset];
}

/**
 * Builds a watertight 3D volumetric wax seal fragment covering [startAngle..endAngle]
 * with sculpted top molten wax relief (group 0) and matte fractured side walls + base (group 1).
 */
function createWaxFragmentGeometry(
  startAngle: number,
  endAngle: number,
  startJitterSign: number,
  endJitterSign: number
): THREE.BufferGeometry {
  const radialSteps = 14;
  const angularSteps = 26;
  const span = 0.34;

  const positions: number[] = [];
  const uvs: number[] = [];
  const topIndices: number[] = [];
  const wallIndices: number[] = [];

  const pushVertex = (x: number, y: number, z: number): number => {
    const idx = positions.length / 3;
    positions.push(x, y, z);
    uvs.push((x + span) / (2 * span), (y + span) / (2 * span));
    return idx;
  };

  // Sample 2D (x, y) across the polar wedge grid, smoothly blending crack offsets at boundaries
  const gridXY: Array<Array<[number, number]>> = [];
  for (let ir = 0; ir <= radialSteps; ir++) {
    const rNorm = ir / radialSteps;
    const row: Array<[number, number]> = [];
    const [sx, sy] = sampleCrackRay(startAngle, startJitterSign, rNorm);
    const [ex, ey] = sampleCrackRay(endAngle, endJitterSign, rNorm);

    for (let it = 0; it <= angularSteps; it++) {
      const u = it / angularSteps;
      if (ir === 0) {
        row.push([0, 0]);
      } else if (it === 0) {
        row.push([sx, sy]);
      } else if (it === angularSteps) {
        row.push([ex, ey]);
      } else {
        const a = startAngle + (endAngle - startAngle) * u;
        const r = rNorm * waxSealRadius(a);
        // Smoothly propagate boundary crack jitter into interior so triangles never fold
        const bx = Math.cos(a) * r;
        const by = Math.sin(a) * r;
        const startBaseX = Math.cos(startAngle) * rNorm * waxSealRadius(startAngle);
        const startBaseY = Math.sin(startAngle) * rNorm * waxSealRadius(startAngle);
        const endBaseX = Math.cos(endAngle) * rNorm * waxSealRadius(endAngle);
        const endBaseY = Math.sin(endAngle) * rNorm * waxSealRadius(endAngle);
        const dx = (sx - startBaseX) * (1 - u) + (ex - endBaseX) * u;
        const dy = (sy - startBaseY) * (1 - u) + (ey - endBaseY) * u;
        row.push([bx + dx, by + dy]);
      }
    }
    gridXY.push(row);
  }

  // 1. Top sculpted molten surface (+Z normal) -> group 0 (outerWaxMat)
  const topGrid: number[][] = [];
  for (let ir = 0; ir <= radialSteps; ir++) {
    const rNorm = ir / radialSteps;
    const z = waxTopHeight(rNorm);
    const rowIdx: number[] = [];
    for (let it = 0; it <= angularSteps; it++) {
      const [x, y] = gridXY[ir][it];
      rowIdx.push(pushVertex(x, y, z));
    }
    topGrid.push(rowIdx);
  }

  for (let ir = 0; ir < radialSteps; ir++) {
    for (let it = 0; it < angularSteps; it++) {
      const a = topGrid[ir][it];
      const b = topGrid[ir + 1][it];
      const c = topGrid[ir + 1][it + 1];
      const d = topGrid[ir][it + 1];
      if (ir === 0) {
        topIndices.push(a, b, c);
      } else {
        topIndices.push(a, b, c);
        topIndices.push(a, c, d);
      }
    }
  }

  // 2. Outer molten rim vertical skirt (rNorm = 1, z from top down to 0) -> group 0 (outerWaxMat)
  for (let it = 0; it < angularSteps; it++) {
    const [x0, y0] = gridXY[radialSteps][it];
    const [x1, y1] = gridXY[radialSteps][it + 1];
    const zTop = waxTopHeight(1);
    const v0 = pushVertex(x0, y0, zTop);
    const v1 = pushVertex(x0, y0, 0);
    const v2 = pushVertex(x1, y1, 0);
    const v3 = pushVertex(x1, y1, zTop);
    topIndices.push(v0, v1, v2, v0, v2, v3);
  }

  // 3. Matte fractured interior side walls along startAngle & endAngle -> group 1 (innerFractureMat)
  for (let ir = 0; ir < radialSteps; ir++) {
    const z0 = waxTopHeight(ir / radialSteps);
    const z1 = waxTopHeight((ir + 1) / radialSteps);

    // Start fracture wall (outward normal points clockwise from startAngle)
    const [sx0, sy0] = gridXY[ir][0];
    const [sx1, sy1] = gridXY[ir + 1][0];
    const a0 = pushVertex(sx0, sy0, z0);
    const a1 = pushVertex(sx0, sy0, 0);
    const a2 = pushVertex(sx1, sy1, 0);
    const a3 = pushVertex(sx1, sy1, z1);
    wallIndices.push(a0, a2, a1, a0, a3, a2);

    // End fracture wall (outward normal points counter-clockwise from endAngle)
    const [ex0, ey0] = gridXY[ir][angularSteps];
    const [ex1, ey1] = gridXY[ir + 1][angularSteps];
    const b0 = pushVertex(ex0, ey0, z0);
    const b1 = pushVertex(ex0, ey0, 0);
    const b2 = pushVertex(ex1, ey1, 0);
    const b3 = pushVertex(ex1, ey1, z1);
    wallIndices.push(b0, b1, b2, b0, b2, b3);
  }

  // 4. Flat adhesive bottom cap (z = 0, facing -Z) -> group 1 (innerFractureMat)
  const centerBottom = pushVertex(0, 0, 0);
  const rimBottom: number[] = [];
  for (let it = 0; it <= angularSteps; it++) {
    const [x, y] = gridXY[radialSteps][it];
    rimBottom.push(pushVertex(x, y, 0));
  }
  for (let it = 0; it < angularSteps; it++) {
    wallIndices.push(centerBottom, rimBottom[it + 1], rimBottom[it]);
  }

  const allIndices = new Uint32Array(topIndices.length + wallIndices.length);
  allIndices.set(topIndices, 0);
  allIndices.set(wallIndices, topIndices.length);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('uv2', new THREE.Float32BufferAttribute(uvs.slice(), 2));
  geo.setIndex(new THREE.BufferAttribute(allIndices, 1));
  geo.clearGroups();
  geo.addGroup(0, topIndices.length, 0);
  geo.addGroup(topIndices.length, wallIndices.length, 1);
  geo.computeVertexNormals();
  return geo;
}

export interface WaxSealAssembly {
  root: THREE.Group;
  hitProxy: THREE.Mesh;
  fragments: [THREE.Mesh, THREE.Mesh, THREE.Mesh];
  shards: THREE.Mesh[];
  crackLine: THREE.Mesh;
  residueShadow: THREE.Mesh;
  dispose: () => void;
}

/**
 * Builds the 3D sculpted wax seal pre-split into 3 watertight interlocking volumetric fragments
 * with seamless UV alignment when intact, a hairline fracture line for tension phase,
 * 5 micro-shards, a dedicated raycast hit proxy, and a soft residue shadow disc.
 */
export function buildWaxSealAssembly(
  outerWaxMat: THREE.MeshPhysicalMaterial,
  innerFractureMat: THREE.MeshStandardMaterial,
  shardMat: THREE.MeshStandardMaterial,
  crackMat: THREE.MeshBasicMaterial,
  residueMat: THREE.MeshBasicMaterial
): WaxSealAssembly {
  const root = new THREE.Group();

  // 3 organic fracture ray angles splitting the seal cleanly into upper-left, upper-right, and lower pieces
  const a0 = 1.48; // ~85 deg
  const a1 = 3.56; // ~204 deg
  const a2 = 5.76; // ~330 deg

  const fragMaterials: [THREE.Material, THREE.Material] = [outerWaxMat, innerFractureMat];

  const geoA = createWaxFragmentGeometry(a0, a1, 1, -1);
  const geoB = createWaxFragmentGeometry(a2, a0 + Math.PI * 2, 1, 1);
  const geoC = createWaxFragmentGeometry(a1, a2, -1, 1);

  const fragA = new THREE.Mesh(geoA, fragMaterials);
  const fragB = new THREE.Mesh(geoB, fragMaterials);
  const fragC = new THREE.Mesh(geoC, fragMaterials);
  for (const f of [fragA, fragB, fragC]) {
    f.castShadow = true;
    f.receiveShadow = true;
  }

  // Hairline dark fracture crack overlay visible during the initial ~140ms tension moment
  const buildCrackRibbon = (angle: number, jitterSign: number) => {
    const steps = 12;
    const w = 0.0052;
    const subGeo = new THREE.BufferGeometry();
    const verts: number[] = [];
    const inds: number[] = [];

    for (let i = 0; i < steps; i++) {
      const r0 = i / steps;
      const r1 = (i + 1) / steps;
      const [x0, y0] = sampleCrackRay(angle, jitterSign, r0);
      const [x1, y1] = sampleCrackRay(angle, jitterSign, r1);
      const z0 = waxTopHeight(r0) + 0.003;
      const z1 = waxTopHeight(r1) + 0.003;
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * w;
      const ny = (dx / len) * w;
      const base = verts.length / 3;
      verts.push(x0 - nx, y0 - ny, z0);
      verts.push(x0 + nx, y0 + ny, z0);
      verts.push(x1 - nx, y1 - ny, z1);
      verts.push(x1 + nx, y1 + ny, z1);
      inds.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    subGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    subGeo.setIndex(inds);
    return subGeo;
  };

  // Combine the 3 crack ribbons into a single BufferGeometry
  const r0 = buildCrackRibbon(a0, 1);
  const r1 = buildCrackRibbon(a1, -1);
  const r2 = buildCrackRibbon(a2, 1);
  const combinedCrackGeo = mergeSimplePosGeometries([r0, r1, r2]);
  r0.dispose();
  r1.dispose();
  r2.dispose();

  const crackLine = new THREE.Mesh(combinedCrackGeo, crackMat);
  crackLine.visible = false;

  // 5 tiny organic faceted wax micro-shards
  const shardGeo = new THREE.DodecahedronGeometry(0.022, 0);
  shardGeo.scale(1.25, 0.72, 0.55);
  const shards: THREE.Mesh[] = [];
  const shardHomes: Array<[number, number]> = [
    [-0.08, 0.11],
    [0.10, 0.08],
    [-0.06, -0.10],
    [0.09, -0.09],
    [0.0, 0.02],
  ];
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Mesh(shardGeo, shardMat);
    s.position.set(shardHomes[i][0], shardHomes[i][1], 0.038);
    s.visible = false;
    s.castShadow = true;
    shards.push(s);
    root.add(s);
  }

  // Soft wax contact shadow / residue disc right underneath the seal
  const residueGeo = new THREE.CircleGeometry(0.37, 32);
  const residueShadow = new THREE.Mesh(residueGeo, residueMat);
  residueShadow.position.set(0, -0.008, 0.001);

  // Invisible generous raycast target cylinder for crisp click/hover targeting
  const hitGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.14, 24);
  hitGeo.rotateX(Math.PI / 2);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitProxy = new THREE.Mesh(hitGeo, hitMat);
  hitProxy.position.set(0, 0, 0.035);
  hitProxy.name = 'wax-seal-hit';

  root.add(residueShadow, fragA, fragB, fragC, crackLine, hitProxy);

  return {
    root,
    hitProxy,
    fragments: [fragA, fragB, fragC],
    shards,
    crackLine,
    residueShadow,
    dispose: () => {
      geoA.dispose();
      geoB.dispose();
      geoC.dispose();
      combinedCrackGeo.dispose();
      shardGeo.dispose();
      residueGeo.dispose();
      hitGeo.dispose();
      hitMat.dispose();
    },
  };
}

function mergeSimplePosGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const indices = new Uint16Array(totalIndices);
  let vOffset = 0;
  let iOffset = 0;

  for (const g of geos) {
    const p = g.attributes.position.array as Float32Array;
    positions.set(p, vOffset * 3);
    if (g.index) {
      const idx = g.index.array;
      for (let i = 0; i < idx.length; i++) {
        indices[iOffset + i] = idx[i] + vOffset;
      }
      iOffset += idx.length;
    }
    vOffset += g.attributes.position.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}
