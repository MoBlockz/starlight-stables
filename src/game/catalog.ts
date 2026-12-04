import { PALETTE } from './palette';

export type HorseId =
  | 'starlight'
  | 'clover'
  | 'blossom'
  | 'buttercup'
  | 'moonbeam'
  | 'berry';

export type ManeStyleId =
  | 'lavender'
  | 'pearl'
  | 'cottonPink'
  | 'golden'
  | 'rainbow'
  | 'royalViolet';

export type TackThemeId =
  | 'royalPurple'
  | 'princessPink'
  | 'mintMeadow'
  | 'roseGold'
  | 'starlightSky'
  | 'berryVelvet';

export type HorseAccessoryId =
  | 'unicornHorn'
  | 'flowerCrown'
  | 'royalTiara'
  | 'butterflyWings'
  | 'satinBows'
  | 'classic';

export type RiderOutfitId =
  | 'princess'
  | 'prince'
  | 'equestrian'
  | 'fairy'
  | 'sunsetRider';

export type RiderSkinId = 'porcelain' | 'light' | 'warm' | 'caramel' | 'deep';
export type RiderHairId = 'golden' | 'chestnut' | 'plum' | 'rose' | 'espresso' | 'honey';

export type BiomeId = 'meadow' | 'sakura' | 'snow' | 'sunset' | 'rainbow';
export type RidePace = 'trot' | 'canter';
export type RideMode = 'explore' | 'race' | 'jumping' | 'barrels';
export type TreatId = 'carrot' | 'apple' | 'sugarStar' | 'cupcake';

export interface HorseDefinition {
  id: HorseId;
  name: string;
  tagline: string;
  coat: string;
  coatShade: string;
  coatHighlight: string;
  muzzle: string;
  hoof: string;
  eyeIris: string;
  pattern: 'dapple' | 'sock' | 'heart' | 'blaze' | 'starry' | 'pinto';
  patternColor: string;
  defaultMane: ManeStyleId;
  defaultAccessory: HorseAccessoryId;
}

export interface ManeStyle {
  id: ManeStyleId;
  name: string;
  primary: string;
  secondary: string;
  isRainbow?: boolean;
}

export interface TackTheme {
  id: TackThemeId;
  name: string;
  blanket: string;
  blanketTrim: string;
  saddle: string;
  bridle: string;
  gem: string;
}

export interface HorseAccessory {
  id: HorseAccessoryId;
  name: string;
  icon: string;
}

export interface RiderOutfit {
  id: RiderOutfitId;
  name: string;
  icon: string;
  top: string;
  trim: string;
  bottom: string;
  boots: string;
  headgear: 'tiara' | 'crown' | 'helmet' | 'flowerHalo';
  hasCape?: boolean;
  hasWings?: boolean;
}

export interface BiomeDefinition {
  id: BiomeId;
  name: string;
  subtitle: string;
  icon: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  hillFar: string;
  hillMid: string;
  hillNear: string;
  groundTop: string;
  groundMain: string;
  pathColor: string;
  pathEdge: string;
  castleColor: string;
  castleRoof: string;
  accentColor: string;
  ambientParticle: 'petal' | 'snow' | 'sparkle' | 'bubble' | 'butterfly';
  trailLength: number; // world units (pixels)
}

export interface TreatDefinition {
  id: TreatId;
  name: string;
  icon: string;
  color: string;
  accent: string;
  bondGain: number;
}

export const HORSES: readonly HorseDefinition[] = [
  {
    id: 'starlight',
    name: 'Starlight',
    tagline: 'Dreamy Lavender Dapple',
    coat: '#D4B8FA',
    coatShade: '#B491E6',
    coatHighlight: '#EEE2FF',
    muzzle: '#F7E7F8',
    hoof: '#7E46C2',
    eyeIris: '#6F3CC0',
    pattern: 'dapple',
    patternColor: '#F5ECFF',
    defaultMane: 'pearl',
    defaultAccessory: 'unicornHorn',
  },
  {
    id: 'clover',
    name: 'Clover',
    tagline: 'Sunny Cream Palomino',
    coat: '#F7DFB2',
    coatShade: '#DFBC82',
    coatHighlight: '#FFF4DC',
    muzzle: '#FCEAD5',
    hoof: '#9F77BD',
    eyeIris: '#4FA886',
    pattern: 'sock',
    patternColor: '#FCF8FF',
    defaultMane: 'pearl',
    defaultAccessory: 'flowerCrown',
  },
  {
    id: 'blossom',
    name: 'Blossom',
    tagline: 'Sweet Cherry-Pink Roan',
    coat: '#FBC7E0',
    coatShade: '#E49CC0',
    coatHighlight: '#FFE8F3',
    muzzle: '#FFF0F7',
    hoof: '#C84B9E',
    eyeIris: '#C84B9E',
    pattern: 'heart',
    patternColor: '#FFF5FA',
    defaultMane: 'cottonPink',
    defaultAccessory: 'satinBows',
  },
  {
    id: 'buttercup',
    name: 'Buttercup',
    tagline: 'Warm Honey Chestnut',
    coat: '#E3A47B',
    coatShade: '#C47F58',
    coatHighlight: '#F7C9A6',
    muzzle: '#F3D0B8',
    hoof: '#7B5D86',
    eyeIris: '#9E6138',
    pattern: 'blaze',
    patternColor: '#FFF6EB',
    defaultMane: 'golden',
    defaultAccessory: 'classic',
  },
  {
    id: 'moonbeam',
    name: 'Moonbeam',
    tagline: 'Glowing Pearl Pony',
    coat: '#FAF5FF',
    coatShade: '#DFD2F2',
    coatHighlight: '#FFFFFF',
    muzzle: '#FFE4F0',
    hoof: '#A16AE8',
    eyeIris: '#5AA4E6',
    pattern: 'starry',
    patternColor: '#FFE57F',
    defaultMane: 'rainbow',
    defaultAccessory: 'royalTiara',
  },
  {
    id: 'berry',
    name: 'Berry',
    tagline: 'Royal Plum Paint',
    coat: '#A57AD6',
    coatShade: '#7E54B3',
    coatHighlight: '#C9A8F0',
    muzzle: '#EEDDFB',
    hoof: '#5B2C8E',
    eyeIris: '#7E46C2',
    pattern: 'pinto',
    patternColor: '#FCF8FF',
    defaultMane: 'royalViolet',
    defaultAccessory: 'butterflyWings',
  },
] as const;

export const MANE_STYLES: readonly ManeStyle[] = [
  { id: 'pearl', name: 'Pearl Silk', primary: '#FFF7FF', secondary: '#E6D6FC' },
  { id: 'lavender', name: 'Lavender', primary: '#B88CF2', secondary: '#E6D6FC' },
  { id: 'cottonPink', name: 'Cotton Pink', primary: '#F89ACA', secondary: '#FFD6EC' },
  { id: 'golden', name: 'Honey Gold', primary: '#F7CE68', secondary: '#FFF099' },
  { id: 'royalViolet', name: 'Royal Plum', primary: '#7E46C2', secondary: '#C9A4F7' },
  {
    id: 'rainbow',
    name: 'Rainbow Magic',
    primary: '#F279B8',
    secondary: '#9DD7FF',
    isRainbow: true,
  },
] as const;

export const TACK_THEMES: readonly TackTheme[] = [
  {
    id: 'royalPurple',
    name: 'Royal Purple',
    blanket: PALETTE.purpleRoyal,
    blanketTrim: PALETTE.goldBright,
    saddle: PALETTE.purpleDeep,
    bridle: PALETTE.gold,
    gem: PALETTE.blushPink,
  },
  {
    id: 'princessPink',
    name: 'Princess Pink',
    blanket: PALETTE.rosePink,
    blanketTrim: PALETTE.pearl,
    saddle: PALETTE.berry,
    bridle: PALETTE.goldBright,
    gem: PALETTE.aquaPastel,
  },
  {
    id: 'mintMeadow',
    name: 'Mint Meadow',
    blanket: PALETTE.meadowGreen,
    blanketTrim: PALETTE.butterYellow,
    saddle: '#5D8E7A',
    bridle: PALETTE.gold,
    gem: PALETTE.rosePink,
  },
  {
    id: 'roseGold',
    name: 'Rose Gold',
    blanket: '#F4A9A8',
    blanketTrim: PALETTE.goldBright,
    saddle: '#B57179',
    bridle: PALETTE.goldBright,
    gem: PALETTE.lavender,
  },
  {
    id: 'starlightSky',
    name: 'Starlight Sky',
    blanket: '#7CC2F7',
    blanketTrim: PALETTE.sparkleWhite,
    saddle: '#5B7AC4',
    bridle: PALETTE.goldBright,
    gem: PALETTE.goldBright,
  },
  {
    id: 'berryVelvet',
    name: 'Berry Velvet',
    blanket: PALETTE.berry,
    blanketTrim: PALETTE.lavenderSoft,
    saddle: PALETTE.purpleDeep,
    bridle: PALETTE.cottonPink,
    gem: PALETTE.goldBright,
  },
] as const;

export const HORSE_ACCESSORIES: readonly HorseAccessory[] = [
  { id: 'unicornHorn', name: 'Magic Horn', icon: '🦄' },
  { id: 'flowerCrown', name: 'Flower Crown', icon: '🌸' },
  { id: 'royalTiara', name: 'Royal Tiara', icon: '👑' },
  { id: 'butterflyWings', name: 'Fairy Wings', icon: '🦋' },
  { id: 'satinBows', name: 'Satin Bows', icon: '🎀' },
  { id: 'classic', name: 'Classic Horse', icon: '🐴' },
] as const;

export const RIDER_OUTFITS: readonly RiderOutfit[] = [
  {
    id: 'princess',
    name: 'Princess Pink',
    icon: '👸',
    top: PALETTE.rosePink,
    trim: PALETTE.goldBright,
    bottom: PALETTE.cottonPink,
    boots: PALETTE.berry,
    headgear: 'tiara',
    hasCape: true,
  },
  {
    id: 'prince',
    name: 'Royal Prince',
    icon: '🤴',
    top: PALETTE.purpleRoyal,
    trim: PALETTE.gold,
    bottom: PALETTE.purpleDeep,
    boots: PALETTE.slateDark,
    headgear: 'crown',
    hasCape: true,
  },
  {
    id: 'equestrian',
    name: 'Lavender Rider',
    icon: '🏇',
    top: PALETTE.purpleBright,
    trim: PALETTE.pearl,
    bottom: PALETTE.ivory,
    boots: PALETTE.purpleDeep,
    headgear: 'helmet',
  },
  {
    id: 'fairy',
    name: 'Blossom Fairy',
    icon: '🧚',
    top: PALETTE.lavender,
    trim: PALETTE.cottonPink,
    bottom: PALETTE.blushPink,
    boots: PALETTE.purpleRoyal,
    headgear: 'flowerHalo',
    hasWings: true,
  },
  {
    id: 'sunsetRider',
    name: 'Sunset Gold',
    icon: '✨',
    top: '#F5A69B',
    trim: PALETTE.goldBright,
    bottom: PALETTE.peachCream,
    boots: '#9B6580',
    headgear: 'helmet',
  },
] as const;

export const RIDER_SKINS: readonly { id: RiderSkinId; name: string; color: string }[] = [
  { id: 'porcelain', name: 'Porcelain', color: PALETTE.skinPorcelain },
  { id: 'light', name: 'Peach', color: PALETTE.skinLight },
  { id: 'warm', name: 'Warm Honey', color: PALETTE.skinWarm },
  { id: 'caramel', name: 'Caramel', color: PALETTE.skinCaramel },
  { id: 'deep', name: 'Chestnut', color: PALETTE.skinDeep },
] as const;

export const RIDER_HAIR: readonly { id: RiderHairId; name: string; color: string }[] = [
  { id: 'golden', name: 'Golden', color: '#F5C96B' },
  { id: 'honey', name: 'Honey Brown', color: '#B57B4C' },
  { id: 'chestnut', name: 'Chestnut', color: '#7D4C3E' },
  { id: 'espresso', name: 'Dark Plum', color: '#4A3154' },
  { id: 'plum', name: 'Lilac', color: '#A16AE8' },
  { id: 'rose', name: 'Rose Pink', color: '#F279B8' },
] as const;

export const BIOMES: readonly BiomeDefinition[] = [
  {
    id: 'meadow',
    name: 'Lavender Meadow',
    subtitle: 'Wildflowers, bunnies & castle spires',
    icon: '🌷',
    skyTop: '#A6D8FF',
    skyMid: '#D8E7FF',
    skyBottom: '#F7E9FF',
    hillFar: '#CDB8F5',
    hillMid: '#A5E3BA',
    hillNear: '#84DA9F',
    groundTop: '#76D396',
    groundMain: '#64C286',
    pathColor: '#F3DFC8',
    pathEdge: '#DFC5AA',
    castleColor: '#EFE4FF',
    castleRoof: '#8B54CF',
    accentColor: '#A16AE8',
    ambientParticle: 'butterfly',
    trailLength: 7400,
  },
  {
    id: 'sakura',
    name: 'Sakura Blossom Trail',
    subtitle: 'Swirling cherry petals & cozy pagodas',
    icon: '🌸',
    skyTop: '#F9B4D8',
    skyMid: '#FFD6EC',
    skyBottom: '#FFF2F9',
    hillFar: '#EBBCE3',
    hillMid: '#D5E8B9',
    hillNear: '#9ADBA7',
    groundTop: '#8BD69D',
    groundMain: '#76C48B',
    pathColor: '#FCE5EE',
    pathEdge: '#F0BFD3',
    castleColor: '#FFF0F6',
    castleRoof: '#E26BA9',
    accentColor: '#F279B8',
    ambientParticle: 'petal',
    trailLength: 7600,
  },
  {
    id: 'snow',
    name: 'Crystal Snow Valley',
    subtitle: 'Lavender aurora, sparkle snow & ice palace',
    icon: '❄️',
    skyTop: '#7C6CD1',
    skyMid: '#B9A7F5',
    skyBottom: '#E6EEFF',
    hillFar: '#C7CDF7',
    hillMid: '#DCE7FF',
    hillNear: '#EEF4FF',
    groundTop: '#F7FAFF',
    groundMain: '#DCE7FB',
    pathColor: '#E5DCFA',
    pathEdge: '#C7B8EE',
    castleColor: '#EFF7FF',
    castleRoof: '#7DC8F7',
    accentColor: '#8EE8E8',
    ambientParticle: 'snow',
    trailLength: 7800,
  },
  {
    id: 'sunset',
    name: 'Rose-Gold Dunes',
    subtitle: 'Peach sunset skies & glowing oasis palace',
    icon: '🌅',
    skyTop: '#A46FD9',
    skyMid: '#F59CC4',
    skyBottom: '#FFE4BA',
    hillFar: '#E6A6C9',
    hillMid: '#F5C5A3',
    hillNear: '#F8D4AA',
    groundTop: '#FADFB7',
    groundMain: '#ECC594',
    pathColor: '#FFF0D4',
    pathEdge: '#E8C59B',
    castleColor: '#FFEFE3',
    castleRoof: '#E38A9E',
    accentColor: '#F5C542',
    ambientParticle: 'sparkle',
    trailLength: 7800,
  },
  {
    id: 'rainbow',
    name: 'Rainbow Garden',
    subtitle: 'Pastel rainbows, bubbles & crystal blooms',
    icon: '🌈',
    skyTop: '#93CCF9',
    skyMid: '#D7C4FA',
    skyBottom: '#FFE4F4',
    hillFar: '#C9B5F8',
    hillMid: '#9DE6C5',
    hillNear: '#83DEA8',
    groundTop: '#7AD9A6',
    groundMain: '#63C492',
    pathColor: '#F7EAFB',
    pathEdge: '#DFC7F2',
    castleColor: '#FCF8FF',
    castleRoof: '#A16AE8',
    accentColor: '#C84B9E',
    ambientParticle: 'bubble',
    trailLength: 8000,
  },
] as const;

export const TREATS: readonly TreatDefinition[] = [
  {
    id: 'carrot',
    name: 'Sparkle Carrot',
    icon: '🥕',
    color: '#FF9E64',
    accent: '#8CE0A8',
    bondGain: 10,
  },
  {
    id: 'apple',
    name: 'Honey Apple',
    icon: '🍎',
    color: '#F26B8A',
    accent: '#FFE57F',
    bondGain: 12,
  },
  {
    id: 'sugarStar',
    name: 'Starlight Cookie',
    icon: '⭐',
    color: '#FFE57F',
    accent: '#F9B4D8',
    bondGain: 16,
  },
  {
    id: 'cupcake',
    name: 'Unicorn Cake',
    icon: '🧁',
    color: '#F9B4D8',
    accent: '#C9A4F7',
    bondGain: 20,
  },
] as const;

export function getHorseById(id: HorseId): HorseDefinition {
  return HORSES.find((h) => h.id === id) ?? HORSES[0];
}

export function getManeById(id: ManeStyleId): ManeStyle {
  return MANE_STYLES.find((m) => m.id === id) ?? MANE_STYLES[0];
}

export function getTackById(id: TackThemeId): TackTheme {
  return TACK_THEMES.find((t) => t.id === id) ?? TACK_THEMES[0];
}

export function getOutfitById(id: RiderOutfitId): RiderOutfit {
  return RIDER_OUTFITS.find((o) => o.id === id) ?? RIDER_OUTFITS[0];
}

export function getSkinById(id: RiderSkinId): string {
  return RIDER_SKINS.find((s) => s.id === id)?.color ?? PALETTE.skinLight;
}

export function getHairById(id: RiderHairId): string {
  return RIDER_HAIR.find((h) => h.id === id)?.color ?? '#F5C96B';
}

export function getBiomeById(id: BiomeId): BiomeDefinition {
  return BIOMES.find((b) => b.id === id) ?? BIOMES[0];
}
