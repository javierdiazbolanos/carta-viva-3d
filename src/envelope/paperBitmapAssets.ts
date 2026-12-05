import cottonTexUrl from '../assets/images/paper_tex_cotton_1796228753724.jpg';
import linenTexUrl from '../assets/images/paper_tex_linen_1796228755216.jpg';
import handmadeTexUrl from '../assets/images/paper_tex_handmade_1796228758894.jpg';
import parchmentTexUrl from '../assets/images/paper_tex_parchment_1796228756922.jpg';
import { PaperBitmapPresetId } from '../types/envelope';

/**
 * High-resolution seamless photographic paper bitmap assets bundled by Vite.
 * Kept in a dedicated client-only module so Node unit tests never import binary .jpg files.
 */
export const PAPER_BITMAP_ASSET_URLS: Record<
  Exclude<PaperBitmapPresetId, 'custom'>,
  string
> = {
  'cotton-350': cottonTexUrl,
  'linen-laid': linenTexUrl,
  'handmade-fibers': handmadeTexUrl,
  'vintage-parchment': parchmentTexUrl,
};
