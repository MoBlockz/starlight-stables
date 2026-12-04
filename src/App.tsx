import { useCallback, useEffect, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { BoutiqueScreen } from './components/BoutiqueScreen';
import { HomeScreen } from './components/HomeScreen';
import { RibbonsScreen } from './components/RibbonsScreen';
import { RideScreen } from './components/RideScreen';
import { StableScreen } from './components/StableScreen';
import { getHorseById, type BiomeId, type HorseId, type RideMode, type RidePace, type TreatDefinition } from './game/catalog';
import {
  applyRideRewards,
  applyStableCare,
  loadSaveState,
  persistSaveState,
  type HorseStyleConfig,
  type RideRewardSummary,
  type RiderStyleConfig,
  type SaveState,
} from './state/saveStore';

type Screen = 'home' | 'ride' | 'stable' | 'boutique' | 'ribbons';

export function App() {
  const [save, setSave] = useState<SaveState>(() => loadSaveState());
  const [screen, setScreen] = useState<Screen>('home');

  // Keep Web Audio toggle synced & unlock cleanly on very first iPad touch
  useEffect(() => {
    soundEngine.setEnabled(save.soundEnabled);
  }, [save.soundEnabled]);

  useEffect(() => {
    const unlockOnce = () => {
      soundEngine.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  const updateSave = useCallback((updater: (prev: SaveState) => SaveState) => {
    setSave((prev) => {
      const next = updater(prev);
      persistSaveState(next);
      return next;
    });
  }, []);

  const handleSelectBiome = (selectedBiome: BiomeId) =>
    updateSave((prev) => ({ ...prev, selectedBiome }));

  const handleSelectPace = (pace: RidePace) => updateSave((prev) => ({ ...prev, pace }));

  const handleSelectMode = (mode: RideMode) => updateSave((prev) => ({ ...prev, mode }));

  const handleToggleSound = () =>
    updateSave((prev) => {
      const soundEnabled = !prev.soundEnabled;
      soundEngine.setEnabled(soundEnabled);
      if (soundEnabled) {
        soundEngine.unlock();
        soundEngine.playSparkle();
      }
      return { ...prev, soundEnabled };
    });

  const handleRideComplete = useCallback(
    (summary: RideRewardSummary) => {
      updateSave((prev) => applyRideRewards(prev, summary));
    },
    [updateSave],
  );

  const handleSelectHorse = (horseId: HorseId) => {
    const horse = getHorseById(horseId);
    updateSave((prev) => ({
      ...prev,
      horseStyle: {
        ...prev.horseStyle,
        horseId,
        maneId: horse.defaultMane,
        accessoryId: horse.defaultAccessory,
      },
    }));
  };

  const handleUpdateHorseStyle = (patch: Partial<HorseStyleConfig>) =>
    updateSave((prev) => ({
      ...prev,
      horseStyle: { ...prev.horseStyle, ...patch },
    }));

  const handleUpdateRiderStyle = (patch: Partial<RiderStyleConfig>) =>
    updateSave((prev) => ({
      ...prev,
      riderStyle: { ...prev.riderStyle, ...patch },
    }));

  const handleBrush = () => updateSave((prev) => applyStableCare(prev, { type: 'brush' }));

  const handlePet = () => updateSave((prev) => applyStableCare(prev, { type: 'pet' }));

  const handleFeed = (treat: TreatDefinition) =>
    updateSave((prev) =>
      applyStableCare(prev, { type: 'feed', treatId: treat.id, bondGain: treat.bondGain }),
    );

  if (screen === 'ride') {
    return (
      <RideScreen
        save={save}
        onSelectBiome={handleSelectBiome}
        onSelectPace={handleSelectPace}
        onSelectMode={handleSelectMode}
        onToggleSound={handleToggleSound}
        onRideComplete={handleRideComplete}
        onExitHome={() => setScreen('home')}
        onGoStable={() => setScreen('stable')}
      />
    );
  }

  if (screen === 'stable') {
    return (
      <StableScreen
        save={save}
        onSelectHorse={handleSelectHorse}
        onBrush={handleBrush}
        onPet={handlePet}
        onFeed={handleFeed}
        onGoRide={() => setScreen('ride')}
        onGoBoutique={() => setScreen('boutique')}
        onExitHome={() => setScreen('home')}
      />
    );
  }

  if (screen === 'boutique') {
    return (
      <BoutiqueScreen
        save={save}
        onUpdateHorseStyle={handleUpdateHorseStyle}
        onUpdateRiderStyle={handleUpdateRiderStyle}
        onGoRide={() => setScreen('ride')}
        onExitHome={() => setScreen('home')}
      />
    );
  }

  if (screen === 'ribbons') {
    return (
      <RibbonsScreen
        save={save}
        onPlayBiome={(biomeId) => {
          handleSelectBiome(biomeId);
          setScreen('ride');
        }}
        onExitHome={() => setScreen('home')}
      />
    );
  }

  return (
    <HomeScreen
      save={save}
      onSelectBiome={handleSelectBiome}
      onSelectPace={handleSelectPace}
      onSelectMode={handleSelectMode}
      onToggleSound={handleToggleSound}
      onStartRide={() => setScreen('ride')}
      onOpenStable={() => setScreen('stable')}
      onOpenBoutique={() => setScreen('boutique')}
      onOpenRibbons={() => setScreen('ribbons')}
    />
  );
}
