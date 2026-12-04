import {
  BIOMES,
  HORSES,
  type BiomeId,
  type HorseAccessoryId,
  type HorseId,
  type ManeStyleId,
  type RideMode,
  type RidePace,
  type RiderHairId,
  type RiderOutfitId,
  type RiderSkinId,
  type TackThemeId,
  type TreatId,
} from '../game/catalog';

export const SAVE_STORAGE_KEY = 'starlight-stables-save-v1';

export interface HorseStyleConfig {
  horseId: HorseId;
  maneId: ManeStyleId;
  tackId: TackThemeId;
  accessoryId: HorseAccessoryId;
}

export interface RiderStyleConfig {
  outfitId: RiderOutfitId;
  skinId: RiderSkinId;
  hairId: RiderHairId;
}

export interface HorseCareState {
  bond: number; // 0..100 (5 glowing hearts!)
  shine: number; // 0..100 (grooming sparkle!)
  treatsEaten: number;
}

export interface BiomeProgress {
  bestStars: number; // 0..3
  completions: number;
  bestScore: number;
}

export interface SaveState {
  version: 1;
  horseStyle: HorseStyleConfig;
  riderStyle: RiderStyleConfig;
  selectedBiome: BiomeId;
  pace: RidePace;
  mode: RideMode;
  soundEnabled: boolean;
  treats: Record<TreatId, number>;
  horseCare: Record<HorseId, HorseCareState>;
  biomeProgress: Record<BiomeId, BiomeProgress>;
  totalRides: number;
  totalJumpsCleared: number;
  totalStarsCollected: number;
  rosettesEarned: number;
}

export function createDefaultSaveState(): SaveState {
  const horseCare = {} as Record<HorseId, HorseCareState>;
  for (const horse of HORSES) {
    horseCare[horse.id] = { bond: 40, shine: 75, treatsEaten: 0 };
  }
  const biomeProgress = {} as Record<BiomeId, BiomeProgress>;
  for (const biome of BIOMES) {
    biomeProgress[biome.id] = { bestStars: 0, completions: 0, bestScore: 0 };
  }

  return {
    version: 1,
    horseStyle: {
      horseId: 'starlight',
      maneId: 'pearl',
      tackId: 'royalPurple',
      accessoryId: 'unicornHorn',
    },
    riderStyle: {
      outfitId: 'princess',
      skinId: 'light',
      hairId: 'golden',
    },
    selectedBiome: 'meadow',
    pace: 'trot',
    mode: 'race',
    soundEnabled: true,
    treats: {
      carrot: 10,
      apple: 8,
      sugarStar: 5,
      cupcake: 3,
    },
    horseCare,
    biomeProgress,
    totalRides: 0,
    totalJumpsCleared: 0,
    totalStarsCollected: 0,
    rosettesEarned: 0,
  };
}

export function loadSaveState(storage: Pick<Storage, 'getItem'> | null = getSafeStorage()): SaveState {
  const defaults = createDefaultSaveState();
  if (!storage) return defaults;

  try {
    const raw = storage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    if (!parsed || typeof parsed !== 'object') return defaults;

    const mergedCare = { ...defaults.horseCare };
    if (parsed.horseCare && typeof parsed.horseCare === 'object') {
      for (const horse of HORSES) {
        const entry = parsed.horseCare[horse.id];
        if (entry && typeof entry === 'object') {
          mergedCare[horse.id] = {
            bond: clampNum(entry.bond, 0, 100, 40),
            shine: clampNum(entry.shine, 0, 100, 75),
            treatsEaten: clampNum(entry.treatsEaten, 0, 99999, 0),
          };
        }
      }
    }

    const mergedBiomes = { ...defaults.biomeProgress };
    if (parsed.biomeProgress && typeof parsed.biomeProgress === 'object') {
      for (const biome of BIOMES) {
        const entry = parsed.biomeProgress[biome.id];
        if (entry && typeof entry === 'object') {
          mergedBiomes[biome.id] = {
            bestStars: clampNum(entry.bestStars, 0, 3, 0),
            completions: clampNum(entry.completions, 0, 99999, 0),
            bestScore: clampNum(entry.bestScore, 0, 999999, 0),
          };
        }
      }
    }

    return {
      version: 1,
      horseStyle: {
        ...defaults.horseStyle,
        ...(parsed.horseStyle ?? {}),
      },
      riderStyle: {
        ...defaults.riderStyle,
        ...(parsed.riderStyle ?? {}),
      },
      selectedBiome: BIOMES.some((b) => b.id === parsed.selectedBiome)
        ? (parsed.selectedBiome as BiomeId)
        : defaults.selectedBiome,
      pace: parsed.pace === 'canter' ? 'canter' : 'trot',
      mode:
        parsed.mode === 'explore' ||
        parsed.mode === 'race' ||
        parsed.mode === 'jumping' ||
        parsed.mode === 'barrels'
          ? parsed.mode
          : defaults.mode,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      treats: {
        carrot: Math.max(3, clampNum(parsed.treats?.carrot, 0, 999, defaults.treats.carrot)),
        apple: Math.max(3, clampNum(parsed.treats?.apple, 0, 999, defaults.treats.apple)),
        sugarStar: Math.max(1, clampNum(parsed.treats?.sugarStar, 0, 999, defaults.treats.sugarStar)),
        cupcake: Math.max(1, clampNum(parsed.treats?.cupcake, 0, 999, defaults.treats.cupcake)),
      },
      horseCare: mergedCare,
      biomeProgress: mergedBiomes,
      totalRides: clampNum(parsed.totalRides, 0, 99999, 0),
      totalJumpsCleared: clampNum(parsed.totalJumpsCleared, 0, 999999, 0),
      totalStarsCollected: clampNum(parsed.totalStarsCollected, 0, 999999, 0),
      rosettesEarned: clampNum(parsed.rosettesEarned, 0, 99999, 0),
    };
  } catch {
    return defaults;
  }
}

export function persistSaveState(
  state: SaveState,
  storage: Pick<Storage, 'setItem'> | null = getSafeStorage(),
) {
  if (!storage) return;
  try {
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore Safari private browsing quota errors gracefully
  }
}

export interface RideRewardSummary {
  biomeId: BiomeId;
  mode: RideMode;
  starsAwarded: 1 | 2 | 3;
  score: number;
  jumpsCleared: number;
  starsCollected: number;
  carrotsCollected: number;
  applesCollected: number;
}

export function applyRideRewards(state: SaveState, reward: RideRewardSummary): SaveState {
  const prevBiome = state.biomeProgress[reward.biomeId];
  const horseId = state.horseStyle.horseId;
  const prevCare = state.horseCare[horseId];

  return {
    ...state,
    treats: {
      carrot: Math.min(999, state.treats.carrot + Math.max(2, reward.carrotsCollected)),
      apple: Math.min(999, state.treats.apple + Math.max(1, reward.applesCollected)),
      sugarStar: Math.min(999, state.treats.sugarStar + (reward.starsAwarded >= 2 ? 2 : 1)),
      cupcake: Math.min(999, state.treats.cupcake + (reward.starsAwarded === 3 ? 1 : 0)),
    },
    horseCare: {
      ...state.horseCare,
      [horseId]: {
        ...prevCare,
        bond: Math.min(100, prevCare.bond + 12),
        // Riding makes the horse slightly dusty so brushing in the stable feels rewarding!
        shine: Math.max(35, prevCare.shine - 15),
      },
    },
    biomeProgress: {
      ...state.biomeProgress,
      [reward.biomeId]: {
        bestStars: Math.max(prevBiome.bestStars, reward.starsAwarded),
        completions: prevBiome.completions + 1,
        bestScore: Math.max(prevBiome.bestScore, reward.score),
      },
    },
    totalRides: state.totalRides + 1,
    totalJumpsCleared: state.totalJumpsCleared + reward.jumpsCleared,
    totalStarsCollected: state.totalStarsCollected + reward.starsCollected,
    rosettesEarned: state.rosettesEarned + 1,
  };
}

export function applyStableCare(
  state: SaveState,
  action: { type: 'brush'; amount?: number } | { type: 'pet'; amount?: number } | { type: 'feed'; treatId: TreatId; bondGain: number },
): SaveState {
  const horseId = state.horseStyle.horseId;
  const prevCare = state.horseCare[horseId];

  if (action.type === 'brush') {
    return {
      ...state,
      horseCare: {
        ...state.horseCare,
        [horseId]: {
          ...prevCare,
          shine: Math.min(100, prevCare.shine + (action.amount ?? 8)),
          bond: Math.min(100, prevCare.bond + 3),
        },
      },
    };
  }

  if (action.type === 'pet') {
    return {
      ...state,
      horseCare: {
        ...state.horseCare,
        [horseId]: {
          ...prevCare,
          bond: Math.min(100, prevCare.bond + (action.amount ?? 6)),
        },
      },
    };
  }

  // Feed treat: never drop below 1 on basic carrots/apples so a 5-year-old is never stuck!
  const currentCount = state.treats[action.treatId];
  const minFloor = action.treatId === 'carrot' || action.treatId === 'apple' ? 1 : 0;
  const nextCount = Math.max(minFloor, currentCount - 1);

  return {
    ...state,
    treats: {
      ...state.treats,
      [action.treatId]: nextCount,
    },
    horseCare: {
      ...state.horseCare,
      [horseId]: {
        ...prevCare,
        bond: Math.min(100, prevCare.bond + action.bondGain),
        treatsEaten: prevCare.treatsEaten + 1,
      },
    },
  };
}

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function getSafeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}
