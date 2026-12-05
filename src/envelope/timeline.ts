import { AnimationSpeedId, ANIMATION_SPEEDS, EnvelopePhase } from '../types/envelope';

/**
 * Base durations in seconds at speed 1.0x (Organic).
 * Unhurried, editorial luxury pacing so every paper fold, 90deg thickness profile,
 * wax fracture, and card glide can be savored smoothly.
 */
export const BASE_PHASE_DURATIONS: Record<
  Exclude<EnvelopePhase, 'front-idle' | 'back-sealed' | 'revealed'>,
  number
> = {
  flipping: 2.85,
  'breaking-seal': 1.12,
  opening: 1.48,
  emerging: 1.38,
  handoff: 2.15,
};

/** Duration in seconds for the initial aerodynamic paper drop from above into centered float */
export const ENTRANCE_DROP_DURATION = 2.35;

const DEG2RAD = Math.PI / 180;

/**
 * Poised, organic non-rigid floating angles (~4.6deg artistic roll + gentle pitch/yaw)
 * so the envelope floats naturally like an editorial still-life rather than a flat rigid card.
 */
export const FRONT_REST_POSE = {
  posY: 0,
  posZ: 0.22,
  rotX: 2.8 * DEG2RAD,
  rotY: -2.2 * DEG2RAD,
  rotZ: -4.6 * DEG2RAD,
} as const;

export const BACK_REST_POSE = {
  posY: 0,
  posZ: 0.16,
  rotX: 2.0 * DEG2RAD,
  rotY: Math.PI + 1.8 * DEG2RAD,
  rotZ: 3.6 * DEG2RAD,
} as const;

export function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

export function easeInOutQuint(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 16 * x * x * x * x * x : 1 - Math.pow(-2 * x + 2, 5) / 2;
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutQuart(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 4);
}

export function easeInCubic(t: number): number {
  const x = clamp01(t);
  return x * x * x;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function getPhaseDuration(
  phase: Exclude<EnvelopePhase, 'front-idle' | 'back-sealed' | 'revealed'>,
  speed: AnimationSpeedId,
  reducedMotion: boolean
): number {
  const speedFactor = ANIMATION_SPEEDS[speed]?.factor ?? 1.0;
  const motionFactor = reducedMotion ? 2.4 : 1.0;
  return BASE_PHASE_DURATIONS[phase] / (speedFactor * motionFactor);
}

export function getNextPhase(phase: EnvelopePhase, showWaxSeal: boolean): EnvelopePhase {
  switch (phase) {
    case 'front-idle':
      return 'flipping';
    case 'flipping':
      return 'back-sealed';
    case 'back-sealed':
      return showWaxSeal ? 'breaking-seal' : 'opening';
    case 'breaking-seal':
      return 'opening';
    case 'opening':
      return 'emerging';
    case 'emerging':
      return 'handoff';
    case 'handoff':
      return 'revealed';
    case 'revealed':
      return 'revealed';
  }
}

export type AnimatingEnvelopePhase = Exclude<
  EnvelopePhase,
  'front-idle' | 'back-sealed' | 'revealed'
>;

export function isAnimatingPhase(phase: EnvelopePhase): phase is AnimatingEnvelopePhase {
  return (
    phase === 'flipping' ||
    phase === 'breaking-seal' ||
    phase === 'opening' ||
    phase === 'emerging' ||
    phase === 'handoff'
  );
}

export interface EntranceDropPose {
  /** True once aerodynamic drop has smoothly converged into the floating pose */
  settled: boolean;
  /** Offset in Y above center (+2.95 -> 0) */
  offsetY: number;
  /** Offset in Z toward camera (+0.58 -> 0) */
  offsetZ: number;
  /** Aerodynamic pitch delta in radians */
  rotX: number;
  /** Aerodynamic yaw delta in radians */
  rotY: number;
  /** Aerodynamic roll delta in radians */
  rotZ: number;
  /** Shadow scale multiplier (1.42 when high -> 1.0 settled) */
  shadowScaleMult: number;
  /** Shadow opacity multiplier (0.14 when high -> 1.0 settled) */
  shadowOpacityMult: number;
}

/**
 * Aerodynamic paper drop from above:
 * Heavy 350gsm cotton stationery enters from above the frame, catches an invisible
 * cushion of air with a whisper-soft damped harmonic flutter, and settles seamlessly
 * into its poised ~5deg floating equilibrium with zero snap at t = 1.
 */
export function evaluateEntranceDrop(
  elapsedSec: number,
  reducedMotion = false
): EntranceDropPose {
  if (reducedMotion || elapsedSec >= ENTRANCE_DROP_DURATION) {
    return {
      settled: true,
      offsetY: 0,
      offsetZ: 0,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      shadowScaleMult: 1,
      shadowOpacityMult: 1,
    };
  }

  const t = clamp01(elapsedSec / ENTRANCE_DROP_DURATION);
  const omt = 1 - t;

  // Smooth air-cushioned descent with gentle feather-like cushion dip that vanishes cleanly at t=1
  const fallEase = 1 - Math.pow(omt, 3.35);
  const airCushion = -Math.sin(t * Math.PI * 1.4) * Math.pow(omt, 2.2) * 0.22;
  const offsetY = (1 - fallEase) * 2.95 + airCushion;
  const offsetZ = Math.pow(omt, 2.5) * 0.56;

  // Damped aerodynamic paper flutter (pitch, yaw, roll) decaying smoothly to 0
  const rotX =
    Math.pow(omt, 2.1) * (13.5 * DEG2RAD) -
    Math.sin(t * Math.PI * 1.55) * Math.pow(omt, 1.95) * (4.0 * DEG2RAD);
  const rotZ =
    -Math.pow(omt, 1.9) * (9.5 * DEG2RAD) +
    Math.sin(t * Math.PI * 1.35) * Math.pow(omt, 1.8) * (3.5 * DEG2RAD);
  const rotY = -Math.pow(omt, 2.3) * (8.0 * DEG2RAD);

  const heightFactor = clamp01(offsetY / 2.95);
  const shadowScaleMult = 1 + heightFactor * 0.42;
  const shadowOpacityMult = 1 - heightFactor * 0.84;

  return {
    settled: false,
    offsetY,
    offsetZ,
    rotX,
    rotY,
    rotZ,
    shadowScaleMult,
    shadowOpacityMult,
  };
}

export interface FloatingIdlePose {
  posY: number;
  posZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
}

/**
 * Evaluates the living poised floating pose for front-idle or back-sealed.
 * Keeps a natural ~5deg organic diagonal tilt plus subtle slow sinusoidal breathing.
 */
export function evaluateFloatingIdle(
  timeSec: number,
  side: 'front' | 'back',
  reducedMotion = false
): FloatingIdlePose {
  const base = side === 'front' ? FRONT_REST_POSE : BACK_REST_POSE;
  if (reducedMotion) {
    return {
      posY: base.posY,
      posZ: base.posZ,
      rotX: base.rotX,
      rotY: base.rotY,
      rotZ: base.rotZ,
    };
  }

  const amp = side === 'front' ? 1.0 : 0.72;
  return {
    posY: base.posY + Math.sin(timeSec * 1.32) * 0.028 * amp,
    posZ: base.posZ + Math.sin(timeSec * 1.32 - 0.55) * 0.022 * amp,
    rotX: base.rotX + Math.sin(timeSec * 0.92 + 0.4) * (0.7 * DEG2RAD) * amp,
    rotY: base.rotY + Math.sin(timeSec * 0.72 + 1.1) * (0.55 * DEG2RAD) * amp,
    rotZ: base.rotZ + Math.cos(timeSec * 0.8) * (0.65 * DEG2RAD) * amp,
  };
}

export interface FlipPose {
  /** Rotation around Y in radians (FRONT_REST_POSE.rotY -> BACK_REST_POSE.rotY) */
  rotY: number;
  /** Pitch around X in radians (asymmetric lift tilt) */
  rotX: number;
  /** Roll around Z in radians (organic hand-turn sway) */
  rotZ: number;
  /** Elevation toward camera (+Z in world space, perpendicular to table) */
  liftZ: number;
  /** Slight vertical lift in Y during arc */
  liftY: number;
  /** Contact shadow expansion scale (1.06 floating -> 1.34 apex) */
  shadowScale: number;
  /** Contact shadow opacity (0.44 floating -> 0.16 apex) */
  shadowOpacity: number;
  /** Contact shadow offset in X/Y following light direction as envelope rises */
  shadowOffsetX: number;
  shadowOffsetY: number;
}

/**
 * Evaluates the slow, unhurried 3-stage organic flip choreography:
 * Starts seamlessly from FRONT_REST_POSE (~-4.6deg roll float) and lands seamlessly
 * into BACK_REST_POSE (~+3.6deg roll float) with a sweeping mid-arc 90deg profile showcase.
 */
export function evaluateFlipPose(progress: number, reducedMotion = false): FlipPose {
  const t = clamp01(progress);
  const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

  if (reducedMotion) {
    const ease = easeInOutCubic(t);
    const arc = Math.sin(ease * Math.PI);
    return {
      rotY: lerp(FRONT_REST_POSE.rotY, BACK_REST_POSE.rotY, ease),
      rotX: lerp(FRONT_REST_POSE.rotX, BACK_REST_POSE.rotX, ease),
      rotZ: lerp(FRONT_REST_POSE.rotZ, BACK_REST_POSE.rotZ, ease),
      liftZ: lerp(FRONT_REST_POSE.posZ, BACK_REST_POSE.posZ, ease) + arc * 0.48,
      liftY: arc * 0.05,
      shadowScale: 1.04 + arc * 0.18,
      shadowOpacity: 0.42 - arc * 0.16,
      shadowOffsetX: 0.08 + arc * 0.14,
      shadowOffsetY: -0.10 - arc * 0.16,
    };
  }

  // Stage 1 (0..0.32): Unhurried anticipation & buoyant lift from floating plane
  const liftUp = smoothstep(0.0, 0.34, t);
  // Stage 3 (0.68..1.0): Silky weighted descent back into back-sealed floating plane
  const settleDown = 1 - smoothstep(0.66, 0.97, t);
  // Whisper-soft air-cushion settle in final 12%
  const settlePhase = clamp01((t - 0.88) / 0.12);
  const microCushion =
    t > 0.88 ? Math.sin(settlePhase * Math.PI) * (1 - settlePhase) * 0.016 : 0;

  const airProfile = liftUp * settleDown;
  const baseZ = lerp(FRONT_REST_POSE.posZ, BACK_REST_POSE.posZ, easeInOutCubic(t));
  // Controlled, graceful lift (+0.56) keeps the 90deg rotating corners 100% inside the viewport
  const liftZ = baseZ + airProfile * 0.56 + microCushion;
  const liftY = airProfile * 0.08 + microCushion * 0.25;

  // Stage 2: Main 180deg Y turn with silky quintic acceleration/deceleration so 90deg profile lingers gracefully
  const turnT = clamp01((t - 0.10) / 0.78);
  const turnEase = easeInOutQuint(turnT);
  const overshoot =
    t > 0.82 && t < 0.99
      ? Math.sin(((t - 0.82) / 0.17) * Math.PI) * 0.014 * (1 - (t - 0.82) / 0.17)
      : 0;
  const rotY = lerp(FRONT_REST_POSE.rotY, BACK_REST_POSE.rotY, turnEase) + overshoot;

  // Pitch (X): delicate forward tilt on lift, gently reversing into poised back rest
  const baseRotX = lerp(FRONT_REST_POSE.rotX, BACK_REST_POSE.rotX, easeInOutCubic(t));
  const pitchLift = Math.sin(clamp01(t / 0.54) * Math.PI) * (7.5 * DEG2RAD);
  const pitchSettle =
    -Math.sin(clamp01((t - 0.50) / 0.50) * Math.PI) * (3.6 * DEG2RAD);
  const rotX = baseRotX + pitchLift + pitchSettle;

  // Roll (Z): fluid asymmetric wrist-roll arc transitioning seamlessly from -4.6deg to +3.6deg
  const baseRotZ = lerp(FRONT_REST_POSE.rotZ, BACK_REST_POSE.rotZ, easeInOutCubic(t));
  const rollArc = -Math.sin(clamp01((t - 0.05) / 0.88) * Math.PI) * (4.6 * DEG2RAD);
  const rotZ = baseRotZ + rollArc;

  const shadowScale = 1.05 + airProfile * 0.24;
  const shadowOpacity = 0.44 - airProfile * 0.24;
  const shadowOffsetX = 0.09 + airProfile * 0.28;
  const shadowOffsetY = -0.11 - airProfile * 0.32;

  return {
    rotY,
    rotX,
    rotZ,
    liftZ,
    liftY,
    shadowScale,
    shadowOpacity,
    shadowOffsetX,
    shadowOffsetY,
  };
}

export interface SealFragmentPose {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  opacity: number;
  scale: number;
}

export interface SealBreakState {
  /** 0..1 tension fracture crack line visibility during initial ~140ms */
  crackIntensity: number;
  /** Subtle residue shadow beneath seal */
  residueOpacity: number;
  /** 3 main fractured wax body pieces */
  fragments: [SealFragmentPose, SealFragmentPose, SealFragmentPose];
  /** 5 tiny wax micro-shards */
  shards: SealFragmentPose[];
}

/**
 * Evaluates the elegant wax seal fracture & separation choreography.
 * First ~15% (~140ms): hairline fracture tension without sudden disappearance.
 * 15%..100%: 3 main fragments + 5 micro-shards gracefully separate along curved arcs and fade.
 */
export function evaluateSealBreak(progress: number, reducedMotion = false): SealBreakState {
  const t = clamp01(progress);
  const tensionEnd = 0.16; // ~145ms at 0.92s base duration

  if (t <= tensionEnd) {
    const k = clamp01(t / tensionEnd);
    const microShift = easeOutCubic(k) * 0.008;
    const identity = (dx: number, dy: number): SealFragmentPose => ({
      offsetX: dx * microShift,
      offsetY: dy * microShift,
      offsetZ: k * 0.006,
      rotX: 0,
      rotY: 0,
      rotZ: dx * k * 0.02,
      opacity: 1,
      scale: 1,
    });
    return {
      crackIntensity: easeOutCubic(k),
      residueOpacity: 0.45,
      fragments: [identity(-1, 0.35), identity(1, 0.2), identity(0.05, -1)],
      shards: Array.from({ length: 5 }, () => ({
        offsetX: 0,
        offsetY: 0,
        offsetZ: 0,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        opacity: 0,
        scale: 0.4,
      })),
    };
  }

  const sepT = clamp01((t - tensionEnd) / (1 - tensionEnd));
  const ease = easeOutQuart(sepT);
  const travelMult = reducedMotion ? 0.45 : 1.0;
  const fade = 1 - smoothstep(0.28, 0.96, sepT);

  // Curved editorial arcs (gentle outward drift + slight lift + soft gravity settle)
  const makeFrag = (
    vx: number,
    vy: number,
    vz: number,
    rx: number,
    ry: number,
    rz: number
  ): SealFragmentPose => ({
    offsetX: vx * ease * travelMult,
    offsetY: (vy * ease - 0.14 * sepT * sepT) * travelMult,
    offsetZ: (vz * Math.sin(sepT * Math.PI * 0.72)) * travelMult,
    rotX: rx * ease * travelMult,
    rotY: ry * ease * travelMult,
    rotZ: rz * ease * travelMult,
    opacity: fade,
    scale: 1 - sepT * 0.12,
  });

  const fragments: [SealFragmentPose, SealFragmentPose, SealFragmentPose] = [
    makeFrag(-0.34, 0.14, 0.24, 0.38, -0.52, 0.42),
    makeFrag(0.36, 0.09, 0.26, -0.32, 0.56, -0.46),
    makeFrag(0.04, -0.32, 0.20, 0.54, 0.18, -0.24),
  ];

  const shardSpecs: Array<[number, number, number, number, number, number]> = [
    [-0.46, 0.26, 0.34, 1.1, -0.8, 0.9],
    [0.48, 0.22, 0.32, -0.9, 1.1, -1.2],
    [-0.24, -0.40, 0.28, 0.8, 0.7, -0.7],
    [0.28, -0.38, 0.30, -1.2, -0.6, 1.0],
    [0.06, 0.34, 0.38, 0.7, -1.1, 0.6],
  ];

  const shardFade = smoothstep(0.0, 0.08, sepT) * (1 - smoothstep(0.24, 0.84, sepT));
  const shards = shardSpecs.map(([vx, vy, vz, rx, ry, rz]) => ({
    offsetX: vx * ease * travelMult,
    offsetY: (vy * ease - 0.18 * sepT * sepT) * travelMult,
    offsetZ: vz * Math.sin(sepT * Math.PI * 0.68) * travelMult,
    rotX: rx * ease * travelMult,
    rotY: ry * ease * travelMult,
    rotZ: rz * ease * travelMult,
    opacity: shardFade,
    scale: (0.75 + 0.25 * (1 - sepT)),
  }));

  return {
    crackIntensity: Math.max(0, 1 - sepT * 3),
    residueOpacity: 0.45 * (1 - smoothstep(0.35, 1.0, sepT)),
    fragments,
    shards,
  };
}

export interface FlapOpeningState {
  /** Top flap hinge rotation in radians (0 = closed, ~3.168 rad / 181.5deg = flat behind envelope) */
  angleRad: number;
  /** Physical paper-spine unroll Z of top flap pivot (-0.082 closed -> +0.036 open behind card!) */
  hingeZ: number;
  /** Dynamic paper bend proportional to angular velocity (0 at rest, peaks mid-swing) */
  bendAmount: number;
  /** Downward framing shift of envelope group flowing with exit momentum straight into emergence */
  envelopeShiftY: number;
  /** Gentle early card anticipation lift once flap clears >135deg behind pocket lip (zero pause!) */
  cardAnticipationOffsetY: number;
  /** 0..1 smooth leveling from organic back-sealed tilt toward centered upright presentation */
  levelProgress: number;
}

export function evaluateFlapOpening(progress: number, reducedMotion = false): FlapOpeningState {
  const t = clamp01(progress);
  // Open to 181.5deg so the opened triangular flap lies flat behind the pocket & invitation card
  const maxAngle = 181.5 * DEG2RAD;
  const ease = easeInOutCubic(t);
  const angleRad = ease * maxAngle;

  // As the thick folded cotton hinge unrolls past 90deg, its crease plane rolls from -0.082 (over curved flaps)
  // smoothly back to +0.036 (flush with the envelope's rear wall, strictly BEHIND the emerging card!)
  const unroll = smoothstep(0.18, 0.84, t);
  const hingeZ = -0.082 + unroll * (0.036 - -0.082);

  // Angular velocity bell curve peaking mid-swing for natural aerodynamic paper flex
  const velocityBell = Math.sin(t * Math.PI);
  const bendAmount = reducedMotion ? 0 : velocityBell * velocityBell * 0.21;

  // Smoothly accelerate downward with non-zero exit momentum (f(0)=0, f(1)=1, f'(0)=0, f'(1)=1.45)
  // so the envelope flows seamlessly into emerging without stopping!
  const shiftCurve = t * t * (1.55 - 0.55 * t);
  const envelopeShiftY = shiftCurve === 0 ? 0 : -shiftCurve * 0.42;

  // Once the flap has swung well past 135deg behind the card channel (t >= 0.62), begin gliding
  // the invitation card gently upward so emergence is already in motion at t = 1 (zero pause!)
  const antT = clamp01((t - 0.62) / 0.38);
  const cardAnticipationOffsetY = antT * antT * 0.14;

  const levelProgress = easeInOutCubic(t);

  return {
    angleRad,
    hingeZ,
    bendAmount,
    envelopeShiftY,
    cardAnticipationOffsetY,
    levelProgress,
  };
}

export interface OpenFlapShadowState {
  /** 0 while flap is <90deg, smoothly unfolds to 1 as flap opens to 180deg */
  projection: number;
  /** Vertical scale applied to the hinged triangular shadow plane */
  scaleY: number;
  /** Multiplier applied to the main contact shadow opacity */
  opacityFactor: number;
}

/**
 * Evaluates the soft studio table shadow cast by the opening triangular top flap
 * once it swings past 90deg above the envelope's top hinge.
 */
export function evaluateOpenFlapShadow(angleRad: number): OpenFlapShadowState {
  const projection = clamp01(-Math.cos(angleRad));
  if (projection <= 0.005) {
    return { projection: 0, scaleY: 0.01, opacityFactor: 0 };
  }
  return {
    projection,
    scaleY: 0.14 + 0.86 * projection,
    opacityFactor: smoothstep(0.0, 0.58, projection) * 0.88,
  };
}

export interface CardEmergenceState {
  /** 0 = continuation from flap anticipation, 1 = emerged smoothly at cruising speed into handoff */
  slideProgress: number;
  /** Local Y offset of invitation card relative to pocket home (-0.03) */
  cardOffsetY: number;
  /** Keep Z strictly 0 inside the pocket channel so the card NEVER penetrates the opaque side wings */
  cardOffsetZ: number;
  /** Simultaneous downward glide of the open envelope as the sheet rises upward */
  envelopeExtraShiftY: number;
  /** True world-space Y of the emerging card (strictly rising upward with zero velocity stop!) */
  cardWorldY: number;
}

/**
 * C1-continuous opposing extraction choreography:
 * Picks up seamlessly from the opening anticipation tail (cardWorldY = -0.31, envelopeY = -0.42)
 * and glides continuously upward (+0.48) while the open envelope glides downward (-1.08),
 * exiting at full graceful cruising speed straight into handoff with ZERO deceleration pause!
 */
export function evaluateCardEmergence(progress: number): CardEmergenceState {
  const t = clamp01(progress);
  // Monotonic ramp with positive entry & exit derivatives: f(0)=0, f(1)=1, f'(0)=0.56, f'(1)=1.44
  const flowEase = 0.56 * t + 0.44 * t * t;

  const envelopeExtraShiftY = flowEase === 0 ? 0 : -flowEase * 0.66;
  const envelopeY = -0.42 + envelopeExtraShiftY; // -0.42 -> -1.08

  // Exact C0+C1 continuation from end of evaluateFlapOpening: -0.45 + 0.14 = -0.31 -> +0.48
  const startCardWorldY = -0.45 + 0.14;
  const cardWorldY = startCardWorldY + flowEase * (0.48 - startCardWorldY);
  // Convert back to local offset relative to card home (-0.03 inside envelopeGroup)
  const rawOffset = cardWorldY - envelopeY + 0.03;
  const cardOffsetY = Math.abs(rawOffset) < 1e-9 ? 0 : rawOffset;

  return {
    slideProgress: flowEase,
    cardOffsetY,
    cardOffsetZ: 0,
    envelopeExtraShiftY,
    cardWorldY,
  };
}

export interface HandoffState {
  /** Continuous open-envelope Y position descending smoothly all the way to the bottom edge */
  envelopeY: number;
  /** True world-space Y of the 3D card continuing smoothly UPWARD (+0.48 -> +1.12) */
  cardWorldY: number;
  /** Local Y offset of card inside envelopeGroup so cardWorldY rises while envelopeY drops */
  cardOffsetY: number;
  /** Gentle forward Z glide toward camera ONLY after card bottom clears pocket edge, matching RSVP scale */
  cardOffsetZ: number;
  /** Smooth 3D card dissolve (1 -> 0) right as the pre-mounted rising HTML RSVP sheet takes over */
  cardOpacity: number;
  /** Floating studio shadow opacity multiplier (1 -> 0) as the envelope dissolves downward */
  shadowOpacityMult: number;
  /** Card drop shadow opacity fading gently as handoff completes */
  cardShadowOpacity: number;
}

/**
 * Seamless C1-continuous opposing-motion handoff choreography:
 * - Open envelope continues downward (-1.08 -> -3.30) at matching entry speed with zero stutter.
 * - 3D invitation sheet continues rising upward (+0.48 -> +1.12) at matching entry speed, gently
 *   gliding forward in Z once clear of the pocket lip and cross-fading cleanly into the pre-mounted
 *   rising HTML RSVP sheet with zero delay or pause.
 */
export function evaluateHandoff(progress: number, reducedMotion = false): HandoffState {
  const t = clamp01(progress);
  // Cubic Hermite matching emerging exit speed: h(0)=0, h(1)=1, h'(0)=0.68, h'(1)=0.42 (strictly monotonic)
  const descentEase = -0.9 * t * t * t + 1.22 * t * t + 0.68 * t;
  // Cubic Hermite matching card upward exit speed and decelerating feather-soft to rest:
  // h(0)=0, h(1)=1, h'(0)=2.65, h'(1)=0 (derivative (1-t)(2.65 - 1.95t) > 0 for all t in [0,1))
  const riseEase = 0.65 * t * t * t - 2.3 * t * t + 2.65 * t;

  const startEnvelopeY = -0.42 - 0.66; // -1.08 (exact C0+C1 match with end of evaluateCardEmergence)
  const dropDistance = reducedMotion ? 1.2 : 2.22;
  const envelopeY = startEnvelopeY - descentEase * dropDistance; // -1.08 -> -3.30

  // Card continues rising strictly UPWARD in world space (+0.48 -> +1.12) — NEVER drops or pauses!
  const startCardWorldY = 0.48;
  const cardWorldY = startCardWorldY + riseEase * (reducedMotion ? 0.28 : 0.64);
  const cardOffsetY = cardWorldY - envelopeY + 0.03;

  // Begin subtle forward Z scale-match ONLY after t >= 0.18 (card bottom strictly clear of pocket lip!)
  const cardOffsetZ = reducedMotion ? 0 : smoothstep(0.18, 0.7, t) * 0.76;

  // Smooth cross-fade 3D card out as the pre-mounted rising HTML RSVP sheet rises seamlessly in sync
  const cardOpacity = 1 - smoothstep(0.03, 0.4, t);
  const shadowOpacityMult = 1 - smoothstep(0.04, 0.78, t);
  const cardShadowOpacity = 0.62 * (1 - smoothstep(0.0, 0.32, t));

  return {
    envelopeY,
    cardWorldY,
    cardOffsetY,
    cardOffsetZ,
    cardOpacity,
    shadowOpacityMult,
    cardShadowOpacity,
  };
}
