export type EnvelopePhase =
  | 'front-idle'
  | 'flipping'
  | 'back-sealed'
  | 'breaking-seal'
  | 'opening'
  | 'emerging'
  | 'handoff'
  | 'revealed';

export type PrintStyle = 'ink' | 'letterpress' | 'gold-foil';
export type PaperToneId =
  | 'cotton-white'
  | 'archival-ivory'
  | 'champagne-sand'
  | 'dusty-rose'
  | 'soft-sage'
  | 'midnight-navy'
  | 'deep-burgundy'
  | 'forest-emerald'
  | 'espresso-cocoa'
  | 'obsidian-charcoal';
export type PaperBitmapPresetId =
  | 'cotton-350'
  | 'linen-laid'
  | 'handmade-fibers'
  | 'vintage-parchment'
  | 'custom';
export type LinerStyle = 'botanical' | 'champagne' | 'plain';
export type BackdropPresetId =
  | 'natural-linen'
  | 'matte-travertine'
  | 'alabaster-studio'
  | 'night-slate'
  | 'solid'
  | 'image-url';
export type AnimationSpeedId = 'slow' | 'organic' | 'brisk';
export type TriggerMode = 'click' | 'auto';

export interface PaperTonePreset {
  id: PaperToneId;
  label: string;
  shortLabel: string;
  group: 'light' | 'dark';
  hex: string;
  isDark: boolean;
  edgeHex: string;
  inkHex: string;
}

export interface PaperBitmapPreset {
  id: Exclude<PaperBitmapPresetId, 'custom'>;
  label: string;
  shortLabel: string;
  description: string;
}

export interface WaxPreset {
  id: string;
  label: string;
  hex: string;
}

export interface BackdropPreset {
  id: Exclude<BackdropPresetId, 'solid' | 'image-url'>;
  label: string;
  baseHex: string;
  accentHex: string;
  isDark: boolean;
}

export interface EnvelopeConfig {
  // Recipient, sender & postage stamp on envelope front
  showRecipient: boolean;
  recipientSalutation: string;
  recipientName: string;
  recipientCourtesy: string;
  printStyle: PrintStyle;
  showStamp: boolean;
  senderEyebrow: string;
  stampTopLabel: string;
  stampBottomLabel: string;
  stampLogoUrl: string;

  // Paper, bitmap PBR & inner liner
  paperTone: PaperToneId;
  paperBitmapPreset: PaperBitmapPresetId;
  customPaperBitmapUrl: string;
  customPaperBitmapName: string;
  normalScale: number; // 0..100
  paperGrainOpacity: number; // 25..100
  paperTextureScale: number; // 0.5..2.5
  linerStyle: LinerStyle;

  // 3D Wax seal
  showWaxSeal: boolean;
  waxInitials: string;
  waxColor: string;

  // Stage surface / backdrop
  backdropPreset: BackdropPresetId;
  backdropSolidColor: string;
  backdropImageUrl: string;

  // Animation & card/form header
  speed: AnimationSpeedId;
  triggerMode: TriggerMode;
  removeEnvelopeAfterReveal: boolean;
  invitationEyebrow: string;
  invitationTitle: string;
  invitationSubtitle: string;
}

export const PAPER_TONE_PRESETS: PaperTonePreset[] = [
  // 5 Tonos Claros (Editorial Bridal & Daylight Couture)
  {
    id: 'cotton-white',
    label: 'Blanco Algodón',
    shortLabel: 'Algodón',
    group: 'light',
    hex: '#FAF9F6',
    isDark: false,
    edgeHex: '#EAE4DA',
    inkHex: '#2A2724',
  },
  {
    id: 'archival-ivory',
    label: 'Marfil Crema',
    shortLabel: 'Marfil',
    group: 'light',
    hex: '#F3ECE0',
    isDark: false,
    edgeHex: '#DFD4C0',
    inkHex: '#2E2822',
  },
  {
    id: 'champagne-sand',
    label: 'Champán Arena',
    shortLabel: 'Champán',
    group: 'light',
    hex: '#E7DEC9',
    isDark: false,
    edgeHex: '#D1C4AA',
    inkHex: '#2D2721',
  },
  {
    id: 'dusty-rose',
    label: 'Rosa Empolvado',
    shortLabel: 'Rosa',
    group: 'light',
    hex: '#EFE2DE',
    isDark: false,
    edgeHex: '#DCCAC4',
    inkHex: '#3B2B29',
  },
  {
    id: 'soft-sage',
    label: 'Verde Salvia',
    shortLabel: 'Salvia',
    group: 'light',
    hex: '#DFE5DB',
    isDark: false,
    edgeHex: '#C8D0C2',
    inkHex: '#263026',
  },
  // 5 Tonos Oscuros (Evening Black-Tie Couture)
  {
    id: 'midnight-navy',
    label: 'Azul Noche',
    shortLabel: 'Azul',
    group: 'dark',
    hex: '#1E2D42',
    isDark: true,
    edgeHex: '#131E2E',
    inkHex: '#F3ECE0',
  },
  {
    id: 'deep-burgundy',
    label: 'Borgoña Vino',
    shortLabel: 'Borgoña',
    group: 'dark',
    hex: '#571B26',
    isDark: true,
    edgeHex: '#3D111A',
    inkHex: '#F6EDE7',
  },
  {
    id: 'forest-emerald',
    label: 'Verde Bosque',
    shortLabel: 'Bosque',
    group: 'dark',
    hex: '#20392E',
    isDark: true,
    edgeHex: '#14261E',
    inkHex: '#F0F1EA',
  },
  {
    id: 'espresso-cocoa',
    label: 'Chocolate Espresso',
    shortLabel: 'Espresso',
    group: 'dark',
    hex: '#3F2E26',
    isDark: true,
    edgeHex: '#2B1F19',
    inkHex: '#F3EBE2',
  },
  {
    id: 'obsidian-charcoal',
    label: 'Negro Carbón',
    shortLabel: 'Carbón',
    group: 'dark',
    hex: '#27292C',
    isDark: true,
    edgeHex: '#1A1C1E',
    inkHex: '#EFECE6',
  },
];

export const PAPER_BITMAP_PRESETS: PaperBitmapPreset[] = [
  {
    id: 'cotton-350',
    label: 'Algodón 350g Prensado',
    shortLabel: 'Algodón',
    description: 'Grano fino aterciopelado y mate',
  },
  {
    id: 'linen-laid',
    label: 'Lino Verjurado',
    shortLabel: 'Lino',
    description: 'Trama tejida con surcos cruzados',
  },
  {
    id: 'handmade-fibers',
    label: 'Artesanal con Fibras',
    shortLabel: 'Artesanal',
    description: 'Fibras vegetales largas en relieve',
  },
  {
    id: 'vintage-parchment',
    label: 'Pergamino Veteado',
    shortLabel: 'Pergamino',
    description: 'Nubosidad orgánica y vetas suaves',
  },
];

export const WAX_PRESETS: WaxPreset[] = [
  { id: 'burgundy', label: 'Borgoña Clásico', hex: '#631720' },
  { id: 'antique-gold', label: 'Oro Antiguo', hex: '#B38E48' },
  { id: 'olive-green', label: 'Verde Olivo', hex: '#465744' },
  { id: 'midnight-blue', label: 'Azul Noche', hex: '#20324B' },
  { id: 'terracotta', label: 'Terracota', hex: '#9A4634' },
  { id: 'pearl-ivory', label: 'Marfil Perla', hex: '#DDD5C7' },
];

export const BACKDROP_PRESETS: BackdropPreset[] = [
  {
    id: 'natural-linen',
    label: 'Lino Natural',
    baseHex: '#EDE9E1',
    accentHex: '#DFD9CE',
    isDark: false,
  },
  {
    id: 'matte-travertine',
    label: 'Travertino Mate',
    baseHex: '#EDE7DC',
    accentHex: '#DED6C7',
    isDark: false,
  },
  {
    id: 'alabaster-studio',
    label: 'Estudio Alabastro',
    baseHex: '#F5F3EF',
    accentHex: '#E9E6E0',
    isDark: false,
  },
  {
    id: 'night-slate',
    label: 'Pizarra Nocturna',
    baseHex: '#23262A',
    accentHex: '#181B1E',
    isDark: true,
  },
];

export const ANIMATION_SPEEDS: Record<AnimationSpeedId, { label: string; factor: number }> = {
  slow: { label: 'Pausada (0.7×)', factor: 0.7 },
  organic: { label: 'Orgánica (1.0×)', factor: 1.0 },
  brisk: { label: 'Ágil (1.4×)', factor: 1.4 },
};

export const DEFAULT_ENVELOPE_CONFIG: EnvelopeConfig = {
  showRecipient: true,
  recipientSalutation: 'Estimado:',
  recipientName: 'Javier Díaz Bolaños',
  recipientCourtesy: 'E.S.M.',
  printStyle: 'letterpress',
  showStamp: true,
  senderEyebrow: 'INVITACIÓN PERSONAL',
  stampTopLabel: 'VIP PASS',
  stampBottomLabel: 'GOLDEN',
  stampLogoUrl: '/assets/aistudio/golden-shield-favicon_d7f5f92e.svg',

  paperTone: 'cotton-white',
  paperBitmapPreset: 'cotton-350',
  customPaperBitmapUrl: '',
  customPaperBitmapName: '',
  normalScale: 68,
  paperGrainOpacity: 72,
  paperTextureScale: 1.15,
  linerStyle: 'botanical',

  showWaxSeal: true,
  waxInitials: 'S & M',
  waxColor: '#631720',

  backdropPreset: 'natural-linen',
  backdropSolidColor: '#E9E4DC',
  backdropImageUrl: '',

  speed: 'organic',
  triggerMode: 'click',
  removeEnvelopeAfterReveal: true,
  invitationEyebrow: 'NOS CASAMOS · 18 DE OCTUBRE',
  invitationTitle: 'Sofía & Mateo',
  invitationSubtitle: 'Hacienda San Gabriel · Ciudad de México',
};

export function getPaperTonePreset(id: PaperToneId): PaperTonePreset {
  return PAPER_TONE_PRESETS.find((t) => t.id === id) ?? PAPER_TONE_PRESETS[0];
}

export function getBackdropPreset(id: BackdropPresetId): BackdropPreset {
  return (
    BACKDROP_PRESETS.find((b) => b.id === id) ??
    BACKDROP_PRESETS[0]
  );
}

export function isBackdropDark(config: EnvelopeConfig): boolean {
  if (config.backdropPreset === 'solid') {
    const clean = config.backdropSolidColor.replace('#', '');
    if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return 0.299 * r + 0.587 * g + 0.114 * b < 115;
    }
    return false;
  }
  if (config.backdropPreset === 'image-url') {
    return false;
  }
  return getBackdropPreset(config.backdropPreset).isDark;
}
