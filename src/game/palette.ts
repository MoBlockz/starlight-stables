/**
 * Starlight Stables — Shared Cohesive Pastel Storybook Palette.
 * Mirrors Unicorn Kingdom's visual philosophy:
 * - Signature purples, rose pinks, pearl creams, buttercream & royal gold.
 * - ZERO harsh black (#000000): soft plum ink (#3B264F) & berry dark (#2D1B40) everywhere.
 */
export const PALETTE = {
  // Signature purples
  purpleDeep: '#5B2C8E',
  purpleRoyal: '#7E46C2',
  purpleBright: '#A16AE8',
  lavender: '#C9A4F7',
  lavenderSoft: '#E6D6FC',
  lavenderMist: '#F4ECFF',

  // Rose & cotton pinks
  berry: '#C84B9E',
  rosePink: '#F279B8',
  cottonPink: '#F9B4D8',
  blushPink: '#FFD6EC',
  peachCream: '#FFE8D6',

  // Pearl, creams & lilac-tinted stone neutrals
  pearl: '#FCF8FF',
  ivory: '#F7EFFB',
  stoneLight: '#DDD2EE',
  stoneMid: '#BFB0DA',
  stoneDark: '#8F7DB2',
  slateDark: '#584878',

  // Royal gold & sparkles
  goldBright: '#FFE57F',
  gold: '#F5C542',
  goldDeep: '#C99224',
  sparkleWhite: '#FFFFFF',

  // Pastel nature & accents
  mintGrass: '#8CE0A8',
  meadowGreen: '#6ECB93',
  leafMint: '#7AD9A6',
  skyPastel: '#9DD7FF',
  aquaPastel: '#8EE8E8',
  butterYellow: '#FFF099',

  // Cozy barn & storybook woods
  woodCream: '#F3DFC8',
  woodBlossom: '#F2C1D6',
  woodLilac: '#D7BDE8',
  woodPlum: '#9F77BD',
  woodWarm: '#E2B59A',
  woodBark: '#7B5D86',

  // Soft storybook outlines & cute faces (never #000000!)
  ink: '#3B264F',
  eyeDark: '#2D1B40',
  blush: '#FF94C2',

  // Inclusive warm rider skin tones
  skinPorcelain: '#FFE4D4',
  skinLight: '#FFE0CC',
  skinWarm: '#F4C29F',
  skinCaramel: '#D99B72',
  skinDeep: '#9B6549',
} as const;

export const RAINBOW_RIBBON_COLORS = [
  PALETTE.rosePink,
  PALETTE.peachCream,
  PALETTE.goldBright,
  PALETTE.mintGrass,
  PALETTE.skyPastel,
  PALETTE.lavender,
] as const;

export type PaletteColor = (typeof PALETTE)[keyof typeof PALETTE];
