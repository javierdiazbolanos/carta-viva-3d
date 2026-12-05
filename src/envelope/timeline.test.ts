import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACK_REST_POSE,
  ENTRANCE_DROP_DURATION,
  evaluateCardEmergence,
  evaluateEntranceDrop,
  evaluateFlapOpening,
  evaluateFlipPose,
  evaluateFloatingIdle,
  evaluateHandoff,
  evaluateOpenFlapShadow,
  evaluateSealBreak,
  FRONT_REST_POSE,
  getNextPhase,
  getPhaseDuration,
} from './timeline';
import {
  computeScharrNormalMap,
  derivePaperPbrMaps,
  extractNormalizedHeightfield,
  hexToRgb,
  makeSeamlessTileRgba,
} from './paperMath';
import { PAPER_BITMAP_PRESETS, PAPER_TONE_PRESETS } from '../types/envelope';

test('state machine transitions strictly through all 8 EnvelopePhase states with wax seal', () => {
  assert.equal(getNextPhase('front-idle', true), 'flipping');
  assert.equal(getNextPhase('flipping', true), 'back-sealed');
  assert.equal(getNextPhase('back-sealed', true), 'breaking-seal');
  assert.equal(getNextPhase('breaking-seal', true), 'opening');
  assert.equal(getNextPhase('opening', true), 'emerging');
  assert.equal(getNextPhase('emerging', true), 'handoff');
  assert.equal(getNextPhase('handoff', true), 'revealed');
  assert.equal(getNextPhase('revealed', true), 'revealed');
});

test('state machine skips breaking-seal cleanly when showWaxSeal is false', () => {
  assert.equal(getNextPhase('back-sealed', false), 'opening');
});

test('phase duration uses unhurried luxury flip pacing and respects speed presets', () => {
  const organic = getPhaseDuration('flipping', 'organic', false);
  const slow = getPhaseDuration('flipping', 'slow', false);
  const brisk = getPhaseDuration('flipping', 'brisk', false);
  const reduced = getPhaseDuration('flipping', 'organic', true);

  assert.ok(organic >= 2.5, 'organic flip should be unhurried (>= 2.5s) to savor the 3D turn');
  assert.ok(slow > organic);
  assert.ok(organic > brisk);
  assert.ok(reduced < brisk);
});

test('aerodynamic entrance drop enters from above and settles smoothly into poised ~5deg float', () => {
  const start = evaluateEntranceDrop(0, false);
  const mid = evaluateEntranceDrop(ENTRANCE_DROP_DURATION * 0.45, false);
  const end = evaluateEntranceDrop(ENTRANCE_DROP_DURATION, false);

  assert.equal(start.settled, false);
  assert.ok(start.offsetY > 2.5, 'envelope should begin gracefully above frame');
  assert.ok(start.shadowOpacityMult < 0.25, 'shadow should start faint when high');
  assert.ok(mid.offsetY < start.offsetY && mid.offsetY > -0.2);

  assert.equal(end.settled, true);
  assert.equal(end.offsetY, 0);
  assert.equal(end.rotZ, 0);
  assert.equal(end.shadowScaleMult, 1);

  const idleFront = evaluateFloatingIdle(0, 'front', true);
  assert.ok(Math.abs(idleFront.rotZ) > 0.06, 'resting float should keep organic ~4.6deg tilt');
  assert.ok(idleFront.posZ > 0.18, 'envelope should hover subtly above studio surface');
});

test('organic flip pose transitions seamlessly from FRONT_REST_POSE to BACK_REST_POSE via 90deg profile', () => {
  const start = evaluateFlipPose(0);
  const anticipation = evaluateFlipPose(0.18);
  const mid = evaluateFlipPose(0.5);
  const end = evaluateFlipPose(1);

  assert.ok(Math.abs(start.rotY - FRONT_REST_POSE.rotY) < 0.001);
  assert.ok(Math.abs(start.rotZ - FRONT_REST_POSE.rotZ) < 0.001);
  assert.ok(Math.abs(start.liftZ - FRONT_REST_POSE.posZ) < 0.001);

  // Anticipation lifts before completing the turn and introduces subtle pitch/roll
  assert.ok(anticipation.liftZ > FRONT_REST_POSE.posZ + 0.2, 'envelope should lift during anticipation');
  assert.ok(Math.abs(anticipation.rotX) > 0.04, 'pitch should tilt asymmetrically');
  assert.ok(anticipation.rotZ < FRONT_REST_POSE.rotZ, 'roll should sway organically');

  // Mid-flip around 90 degrees lifts gracefully while staying strictly inside viewport bounds
  assert.ok(Math.abs(mid.rotY - Math.PI / 2) < 0.28, 'mid-flip should pass through ~90deg');
  assert.ok(mid.liftZ > 0.65 && mid.liftZ < 0.95, 'mid-flip lift should be graceful and viewport-safe');
  assert.ok(mid.shadowScale > 1.2, 'shadow should expand when lifted');
  assert.ok(mid.shadowOpacity < start.shadowOpacity, 'shadow should soften when lifted');

  // Touchdown settles cleanly into BACK_REST_POSE
  assert.ok(Math.abs(end.rotY - BACK_REST_POSE.rotY) < 0.001);
  assert.ok(Math.abs(end.rotZ - BACK_REST_POSE.rotZ) < 0.001);
  assert.ok(Math.abs(end.liftZ - BACK_REST_POSE.posZ) < 0.001);
});

test('wax seal break begins with tension crack then smoothly separates 3 fragments + 5 shards', () => {
  const tension = evaluateSealBreak(0.1);
  assert.ok(tension.crackIntensity > 0.5);
  assert.equal(tension.fragments[0].opacity, 1);

  const mid = evaluateSealBreak(0.55);
  assert.equal(mid.fragments.length, 3);
  assert.equal(mid.shards.length, 5);
  assert.ok(Math.abs(mid.fragments[0].offsetX) > 0.15);
  assert.ok(mid.fragments[1].offsetX > 0.15);
  assert.ok(mid.fragments[2].offsetY < -0.15);
  assert.ok(mid.fragments[0].opacity < 0.9 && mid.fragments[0].opacity > 0.1);

  const end = evaluateSealBreak(1);
  assert.equal(end.fragments[0].opacity, 0);
  assert.equal(end.residueOpacity, 0);
});

test('flap opening rotates flat behind card (>180deg) and unrolls hinge Z cleanly behind pocket', () => {
  const start = evaluateFlapOpening(0);
  const mid = evaluateFlapOpening(0.5);
  const end = evaluateFlapOpening(1);

  assert.equal(start.angleRad, 0);
  assert.equal(start.bendAmount, 0);
  assert.ok(start.hingeZ < -0.04, 'closed flap should sit in front of back wings');
  assert.ok(mid.bendAmount > 0.12, 'paper flap should flex mid-swing');
  assert.ok(end.angleRad > Math.PI, 'opened flap should lie flat past 180deg behind card');
  assert.ok(end.hingeZ > 0.014, 'opened flap hinge must unroll strictly behind the invitation card');
  assert.ok(Math.abs(end.bendAmount) < 0.001, 'paper flap should relax at open rest');

  // Open-flap table shadow stays hidden below 90deg and unfolds smoothly to full silhouette at 180deg
  assert.equal(evaluateOpenFlapShadow(0).opacityFactor, 0);
  assert.equal(evaluateOpenFlapShadow(Math.PI * 0.5).opacityFactor, 0);
  const partial = evaluateOpenFlapShadow(Math.PI * 0.75);
  assert.ok(partial.projection > 0.65 && partial.opacityFactor > 0.5);
  const full = evaluateOpenFlapShadow(Math.PI);
  assert.equal(full.projection, 1);
  assert.equal(full.scaleY, 1);
  assert.ok(full.opacityFactor > 0.8);
});

test('card emergence continues seamlessly from flap anticipation with non-zero exit velocity', () => {
  const openEnd = evaluateFlapOpening(1);
  const start = evaluateCardEmergence(0);
  const nearStart = evaluateCardEmergence(0.05);
  const mid = evaluateCardEmergence(0.5);
  const nearEnd = evaluateCardEmergence(0.95);
  const end = evaluateCardEmergence(1);

  assert.ok(openEnd.cardAnticipationOffsetY > 0.1, 'flap tail should pre-lift card once flap clears pocket');
  assert.ok(Math.abs(start.cardOffsetY - openEnd.cardAnticipationOffsetY) < 0.0001, 'exact C0 match from opening to emerging');
  assert.equal(start.envelopeExtraShiftY, 0);
  assert.ok(mid.cardWorldY > start.cardWorldY && end.cardWorldY > mid.cardWorldY, 'card must rise upward in world space');
  assert.ok(nearStart.cardWorldY - start.cardWorldY > 0.015, 'emerging must start moving immediately with zero pause');
  assert.ok(end.cardWorldY - nearEnd.cardWorldY > 0.04, 'emerging must maintain cruising exit velocity into handoff (no stop!)');
  assert.ok(mid.envelopeExtraShiftY < start.envelopeExtraShiftY && end.envelopeExtraShiftY < mid.envelopeExtraShiftY);
  assert.ok(end.envelopeExtraShiftY <= -0.65, 'open envelope should visibly glide downward during emergence');
  assert.equal(end.cardOffsetZ, 0, 'card must stay strictly inside pocket Z channel behind wings');
});

test('handoff continues C0+C1 smoothly: card keeps rising upward in world space while open envelope drops to bottom', () => {
  const emEnd = evaluateCardEmergence(1);
  const hoStart = evaluateHandoff(0, false);
  const hoEarly = evaluateHandoff(0.15, false);
  const hoMid = evaluateHandoff(0.5, false);
  const hoEnd = evaluateHandoff(1, false);

  // Exact C0 continuity from end of emerging into start of handoff
  assert.ok(Math.abs(hoStart.envelopeY - (-0.42 + emEnd.envelopeExtraShiftY)) < 0.0001);
  assert.ok(Math.abs(hoStart.cardWorldY - emEnd.cardWorldY) < 0.0001);
  assert.ok(Math.abs(hoStart.cardOffsetY - emEnd.cardOffsetY) < 0.0001);
  assert.equal(hoStart.shadowOpacityMult, 1);

  // Card MUST rise monotonically UPWARD in world space with matching immediate momentum (never pause or drop!)
  assert.ok(hoEarly.cardWorldY > hoStart.cardWorldY + 0.18, 'handoff card must continue rising briskly at entry');
  assert.ok(hoMid.cardWorldY > hoEarly.cardWorldY);
  assert.ok(hoEnd.cardWorldY > hoMid.cardWorldY);
  assert.equal(hoEarly.cardOffsetZ, 0, 'card Z must stay 0 until card bottom clears envelope pocket lip');
  assert.ok(hoMid.cardOffsetZ > 0.2, 'card should glide gently forward once clear of pocket to match RSVP scale');

  // Open envelope glides smoothly downward toward the bottom while card dissolves cleanly
  assert.equal(hoStart.cardOpacity, 1);
  assert.equal(hoMid.cardOpacity, 0, '3D card should dissolve before mid-handoff so zero double-title ghosts');
  assert.ok(hoMid.envelopeY < hoStart.envelopeY - 0.9);
  assert.ok(hoEnd.envelopeY <= -3.2, 'open envelope should descend all the way toward bottom of frame');
  assert.equal(hoEnd.shadowOpacityMult, 0);
  assert.equal(hoEnd.cardShadowOpacity, 0);
});

test('Scharr normal map and paper PBR maps compute valid tangent-space normals and roughness', () => {
  const w = 8;
  const h = 8;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = x < 4 ? 80 : 210;
      const i = (y * w + x) * 4;
      rgba[i] = v;
      rgba[i + 1] = v;
      rgba[i + 2] = v;
      rgba[i + 3] = 255;
    }
  }

  const heightfield = extractNormalizedHeightfield(rgba, w, h);
  assert.equal(heightfield[0], 0);
  assert.equal(heightfield[4], 1);

  const normals = computeScharrNormalMap(heightfield, w, h, 2.5);
  // Flat interior pixel (x=1, y=1) should point straight up (128, 128, 255)
  const flatIdx = (1 * w + 1) * 4;
  assert.ok(Math.abs(normals[flatIdx] - 128) <= 1);
  assert.ok(Math.abs(normals[flatIdx + 1] - 128) <= 1);
  assert.equal(normals[flatIdx + 2], 255);

  // Edge pixel (x=3, y=1) transitions low->high in X, so nx should deviate significantly from 128
  const edgeIdx = (1 * w + 3) * 4;
  assert.ok(normals[edgeIdx] < 100);

  const pbr = derivePaperPbrMaps(heightfield, w, h, '#FAF9F6', 80);
  // Valley pixel (rougher) vs crest pixel (less rough)
  assert.ok(pbr.roughness[0] > pbr.roughness[4 * 4]);
  // AO darker in valley than crest
  assert.ok(pbr.ao[0] < pbr.ao[4 * 4]);
  assert.deepEqual(hexToRgb('#631720'), { r: 99, g: 23, b: 32 });
});

test('curated palette has 5 light + 5 dark tones, 4 textures, and makeSeamlessTileRgba wraps edges cleanly', () => {
  const light = PAPER_TONE_PRESETS.filter((t) => t.group === 'light');
  const dark = PAPER_TONE_PRESETS.filter((t) => t.group === 'dark');
  assert.equal(light.length, 5);
  assert.equal(dark.length, 5);
  assert.equal(PAPER_BITMAP_PRESETS.length, 4);

  // Create a synthetic tile with an intentional left-to-right gradient seam (0 -> 240)
  const size = 16;
  const rgba = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const v = Math.round((x / (size - 1)) * 240);
      rgba[idx] = v;
      rgba[idx + 1] = v;
      rgba[idx + 2] = v;
      rgba[idx + 3] = 255;
    }
  }
  const seamless = makeSeamlessTileRgba(rgba, size, size, 0.25);
  // Left edge (x=0) and right edge (x=size-1) should now match smoothly (difference << 240)
  const leftVal = seamless[(8 * size + 0) * 4];
  const rightVal = seamless[(8 * size + (size - 1)) * 4];
  assert.ok(Math.abs(leftVal - rightVal) < 25, `expected seamless edge continuity, got ${leftVal} vs ${rightVal}`);
});
