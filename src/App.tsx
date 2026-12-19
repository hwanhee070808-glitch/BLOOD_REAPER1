/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TitleMenu } from './components/TitleMenu';
import { GameHUD } from './components/GameHUD';
import { PauseOverlay } from './components/PauseOverlay';
import { LevelUpModal } from './components/LevelUpModal';
import { ArchiveTab, CollectionModal } from './components/CollectionModal';
import { GrowthModal } from './components/GrowthModal';
import { ShopModal } from './components/ShopModal';
import { AccountModal } from './components/AccountModal';
import { SettingsModal } from './components/SettingsModal';
import { WorldMapModal } from './components/WorldMapModal';
import { BloodReaperEngine } from './game/engine';
import { testConnection } from './firebase';
import {
  loadUserCloudData,
  mergeGuestIntoCloud,
  saveUserCloudData,
  subscribeAuth,
} from './game/cloudSync';
import {
  COSTUMES,
  INITIAL_SKILLS,
  PLAYER_STAT_DEFS,
  RARITY_CONFIG,
  SKILL_TREE_DEFS,
  ZONE_NAME,
} from './game/constants';
import { getStageByIndex } from './game/worldData';
import { getStrings } from './game/i18n';
import {
  getBgmMoodForStage,
  playGameSound,
  stopBgm,
  unlockAudioContext,
  updateBgmState,
} from './game/audio';
import {
  appendTransaction,
  canUnlockSkillNode,
  computeEffectiveStats,
  createEmptyRunUpgrades,
  createEquipmentItem,
  createTransaction,
  difficultyRank,
  getEquipmentSellPrice,
  getMetaUpgradeCost,
  rarityRank,
  recordCodexBoss,
  recordCodexItem,
  recordCodexMonster,
  rollEquipmentDropWithMinRarity,
} from './game/progression';
import {
  clearSaveSnapshot,
  formatClock,
  loadMetaProgress,
  loadSaveSnapshot,
  loadSettings,
  writeMetaProgress,
  writeSaveSnapshot,
  writeSettings,
} from './game/storage';
import {
  AuthUserInfo,
  CostumeId,
  DifficultyId,
  EquipmentItem,
  GameScreen,
  GameSettings,
  HUDState,
  MetaProgress,
  MetaUpgradeKey,
  PlayerStatKey,
  RarityId,
  SaveSnapshot,
  ShopOffer,
  SkillId,
  SkillTreeNodeId,
  StageClearSummary,
  UpgradeCardOption,
} from './game/types';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; detail: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, detail: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, detail: error?.message || '알 수 없는 오류' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="w-screen h-screen bg-[#09070C] text-[#e4dfea] flex items-center justify-center p-6">
          <div className="gothic-panel rounded-md p-6 max-w-md text-center space-y-3 border border-[#df2f4d]/50">
            <h2 className="font-gothic text-lg font-bold text-[#fda4af]">오류가 발생했습니다</h2>
            <p className="text-xs text-[#b8aec6] break-words">{this.state.detail}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-[#b51f38] text-white text-xs font-medium cursor-pointer"
            >
              페이지 새로고침
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <BloodReaperApp />
    </AppErrorBoundary>
  );
}

function BloodReaperApp() {
  const [screen, setScreen] = useState<GameScreen>('TITLE');
  const [previousScreen, setPreviousScreen] = useState<
    'TITLE' | 'PAUSED' | 'GAME_OVER' | 'STAGE_CLEAR' | 'VICTORY'
  >('TITLE');
  const [collectionTab, setCollectionTab] = useState<ArchiveTab>('inventory');
  const [settings, setSettings] = useState<GameSettings>(loadSettings);
  const [meta, setMeta] = useState<MetaProgress>(loadMetaProgress);
  const [saveSnapshot, setSaveSnapshot] = useState<SaveSnapshot | null>(loadSaveSnapshot);
  const [levelUpState, setLevelUpState] = useState<{ level: number; cards: UpgradeCardOption[] } | null>(
    null,
  );
  const [stageClearSummary, setStageClearSummary] = useState<StageClearSummary | null>(null);
  const [authUser, setAuthUser] = useState<AuthUserInfo | null>(null);
  const [cloudReadyUid, setCloudReadyUid] = useState<string | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const settingsRef = useRef(settings);

  const [hud, setHud] = useState<HUDState>(() => {
    const initMeta = loadMetaProgress();
    const initStats = computeEffectiveStats(initMeta, createEmptyRunUpgrades(), 1);
    return {
      hp: initStats.maxHp,
      maxHp: initStats.maxHp,
      xp: 0,
      xpToNext: 85,
      level: 1,
      kills: 0,
      runSouls: 0,
      totalSouls: initMeta.souls,
      survivalTime: 0,
      expression: 'neutral',
      stageId: 'dead_city',
      stageIndex: 1,
      act: 1,
      difficulty: initMeta.selectedDifficulty ?? 'normal',
      zoneName: ZONE_NAME,
      wave: 1,
      waveProgress: 0,
      boss: null,
      bossWarning: null,
      storyBanner: null,
      skills: INITIAL_SKILLS.map((s) => ({
        id: s.id,
        keyLabel: s.keyLabel,
        name: s.name,
        cooldownMax: s.cooldown,
        cooldownLeft: 0,
        activeFlash: 0,
      })),
      statusHint: 'WASD 이동 · 좌클릭 낫 공격 · Q/E/R 스킬 · SPACE 회피',
      playerHitFlash: 0,
      lastDropNotice: null,
      computedStats: initStats,
    };
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BloodReaperEngine | null>(null);
  const pendingSaveRef = useRef<SaveSnapshot | null>(null);
  const pendingStartRef = useRef<{ stageIndex: number; difficulty: DifficultyId } | null>(null);
  const metaRef = useRef(meta);
  const hudRef = useRef(hud);
  const screenRef = useRef(screen);
  hudRef.current = hud;
  screenRef.current = screen;

  const pendingSoulsRef = useRef(0);
  const pendingMonsterSeenRef = useRef(new Set<string>());
  const pendingMonsterKillsRef = useRef(new Map<string, number>());
  const flushTimerRef = useRef<number | null>(null);
  const metaSaveTimerRef = useRef<number | null>(null);
  const lastEngineMetaSigRef = useRef('');

  const flushRunMeta = useCallback(() => {
    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    const soulsDelta = pendingSoulsRef.current;
    const seenList = Array.from(pendingMonsterSeenRef.current);
    const killEntries = Array.from(pendingMonsterKillsRef.current.entries());
    if (soulsDelta === 0 && seenList.length === 0 && killEntries.length === 0) return;

    pendingSoulsRef.current = 0;
    pendingMonsterSeenRef.current.clear();
    pendingMonsterKillsRef.current.clear();

    setMeta((prev) => {
      let codex = prev.codex;
      for (const id of seenList) {
        if (!codex.discoveredMonsters.includes(id)) {
          codex = recordCodexMonster(codex, id, false);
        }
      }
      for (const [id, count] of killEntries) {
        for (let i = 0; i < count; i++) {
          codex = recordCodexMonster(codex, id, true);
        }
      }
      return {
        ...prev,
        souls: prev.souls + soulsDelta,
        codex,
      };
    });
  }, []);

  const scheduleFlushRunMeta = useCallback(() => {
    if (flushTimerRef.current !== null) return;
    flushTimerRef.current = window.setTimeout(() => {
      flushTimerRef.current = null;
      flushRunMeta();
    }, 1500);
  }, [flushRunMeta]);

  useEffect(() => {
    metaRef.current = meta;
    // Only notify the running engine when combat-affecting fields actually change
    const engineSig = JSON.stringify({
      c: meta.equippedCostume,
      e: meta.equipped,
      u: meta.upgrades,
      s: meta.statLevels,
      t: meta.skillTree,
      d: meta.selectedDifficulty,
    });
    if (engineRef.current && engineSig !== lastEngineMetaSigRef.current) {
      lastEngineMetaSigRef.current = engineSig;
      engineRef.current.updateMeta(meta);
    } else if (!engineRef.current) {
      lastEngineMetaSigRef.current = engineSig;
    }

    if (metaSaveTimerRef.current !== null) {
      window.clearTimeout(metaSaveTimerRef.current);
      metaSaveTimerRef.current = null;
    }
    if (screenRef.current === 'PLAYING') {
      metaSaveTimerRef.current = window.setTimeout(() => {
        metaSaveTimerRef.current = null;
        writeMetaProgress(metaRef.current);
      }, 450);
    } else {
      writeMetaProgress(meta);
    }
  }, [meta]);

  useEffect(() => {
    settingsRef.current = settings;
    writeSettings(settings);
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  useEffect(() => {
    return () => {
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      if (metaSaveTimerRef.current !== null) {
        window.clearTimeout(metaSaveTimerRef.current);
        metaSaveTimerRef.current = null;
      }
      writeMetaProgress(metaRef.current);
    };
  }, []);

  // Startup Firebase connectivity check + Auth subscription with safe guest-to-cloud migration
  useEffect(() => {
    testConnection().catch(() => {});
    const unsub = subscribeAuth(async (user) => {
      setAuthUser(user);
      if (!user) {
        setCloudReadyUid(null);
        setCloudSyncStatus('idle');
        return;
      }
      setCloudSyncStatus('syncing');
      try {
        const cloud = await loadUserCloudData(user.uid);
        if (cloud) {
          const mergedMeta = mergeGuestIntoCloud(metaRef.current, cloud.meta);
          setMeta(mergedMeta);
          metaRef.current = mergedMeta;
          writeMetaProgress(mergedMeta);
          await saveUserCloudData(user.uid, mergedMeta, settingsRef.current, user.displayName);
        } else {
          await saveUserCloudData(user.uid, metaRef.current, settingsRef.current, user.displayName);
        }
        setCloudReadyUid(user.uid);
        setCloudSyncStatus('synced');
        setLastSyncAt(Date.now());
      } catch {
        setCloudSyncStatus('error');
      }
    });
    return () => unsub();
  }, []);

  // Debounced cloud auto-save for authenticated users
  useEffect(() => {
    if (!authUser || cloudReadyUid !== authUser.uid) return;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      setCloudSyncStatus('syncing');
      saveUserCloudData(authUser.uid, metaRef.current, settingsRef.current, authUser.displayName)
        .then(() => {
          setCloudSyncStatus('synced');
          setLastSyncAt(Date.now());
        })
        .catch(() => {
          setCloudSyncStatus('error');
        });
    }, 1200);
    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };
  }, [meta, settings, authUser, cloudReadyUid]);

  // Unlock Web Audio on first user gesture so BGM/SFX play cleanly in browsers
  useEffect(() => {
    const unlock = () => {
      unlockAudioContext();
      if (screen === 'TITLE') {
        updateBgmState('title', settings.masterVolume, settings.bgmVolume, settings.bgmEnabled);
      }
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      stopBgm();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Synchronize atmospheric gothic BGM with current screen, stage, and boss state
  useEffect(() => {
    if (
      screen === 'TITLE' ||
      screen === 'WORLD_MAP' ||
      ((screen === 'COLLECTION' || screen === 'SETTINGS') && previousScreen === 'TITLE')
    ) {
      updateBgmState('title', settings.masterVolume, settings.bgmVolume, settings.bgmEnabled);
    } else if (screen === 'PLAYING' || screen === 'LEVEL_UP' || screen === 'PAUSED') {
      const st = getStageByIndex(hud.stageIndex);
      const mood = hud.boss ? 'boss' : getBgmMoodForStage(st.act, st.biome);
      updateBgmState(
        mood,
        settings.masterVolume,
        screen === 'PAUSED' ? settings.bgmVolume * 0.45 : settings.bgmVolume,
        settings.bgmEnabled,
      );
    } else if (screen === 'GAME_OVER' || screen === 'STAGE_CLEAR' || screen === 'VICTORY') {
      updateBgmState(null, settings.masterVolume, settings.bgmVolume, false);
    }
  }, [screen, previousScreen, hud.boss, hud.stageIndex, settings.masterVolume, settings.bgmVolume, settings.bgmEnabled]);

  // Global Escape key handler for modals and pause resume
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      if (
        screen === 'COLLECTION' ||
        screen === 'SETTINGS' ||
        screen === 'GROWTH' ||
        screen === 'SHOP' ||
        screen === 'ACCOUNT'
      ) {
        playGameSound('pause', settings.masterVolume, settings.sfxEnabled, settings.sfxVolume);
        setScreen(previousScreen);
      } else if (screen === 'WORLD_MAP') {
        playGameSound('pause', settings.masterVolume, settings.sfxEnabled, settings.sfxVolume);
        setScreen('TITLE');
      } else if (screen === 'PAUSED') {
        playGameSound('confirm', settings.masterVolume, settings.sfxEnabled, settings.sfxVolume);
        setScreen('PLAYING');
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [screen, previousScreen, settings.masterVolume, settings.sfxEnabled, settings.sfxVolume]);

  const isInRun =
    screen === 'PLAYING' ||
    screen === 'PAUSED' ||
    screen === 'LEVEL_UP' ||
    screen === 'STAGE_CLEAR' ||
    screen === 'VICTORY' ||
    screen === 'GAME_OVER' ||
    ((screen === 'SETTINGS' ||
      screen === 'COLLECTION' ||
      screen === 'GROWTH' ||
      screen === 'SHOP' ||
      screen === 'ACCOUNT') &&
      (previousScreen === 'PAUSED' ||
        previousScreen === 'GAME_OVER' ||
        previousScreen === 'STAGE_CLEAR' ||
        previousScreen === 'VICTORY'));

  useEffect(() => {
    if (!isInRun) {
      if (engineRef.current) {
        engineRef.current.destroy();
        engineRef.current = null;
      }
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!engineRef.current) {
      const engine = new BloodReaperEngine(
        canvas,
        settingsRef.current,
        metaRef.current,
        {
          onHudUpdate: (nextHud) => setHud(nextHud),
          onPauseRequest: () => {
            flushRunMeta();
            setScreen((curr) => (curr === 'PLAYING' ? 'PAUSED' : curr));
          },
          onLevelUp: (newLevel, options) => {
            flushRunMeta();
            setMeta((prev) => ({
              ...prev,
              bestLevel: Math.max(prev.bestLevel, newLevel),
              accountLevel: Math.max(prev.accountLevel, newLevel),
              statPoints: prev.statPoints + 2,
              skillPoints: prev.skillPoints + 1,
            }));
            setLevelUpState({ level: newLevel, cards: options });
            setScreen('LEVEL_UP');
          },
          onSoulEarned: (amount) => {
            pendingSoulsRef.current += amount;
            scheduleFlushRunMeta();
          },
          onEquipmentDropped: (item: EquipmentItem) => {
            setMeta((prev) => ({
              ...prev,
              inventory: [item, ...prev.inventory].slice(0, 60),
              codex: recordCodexItem(prev.codex, item),
            }));
          },
          onMonsterSeen: (monsterId: string) => {
            if (!metaRef.current.codex.discoveredMonsters.includes(monsterId)) {
              pendingMonsterSeenRef.current.add(monsterId);
              scheduleFlushRunMeta();
            }
          },
          onMonsterKilled: (monsterId: string) => {
            pendingMonsterKillsRef.current.set(
              monsterId,
              (pendingMonsterKillsRef.current.get(monsterId) ?? 0) + 1,
            );
            scheduleFlushRunMeta();
          },
          onBossSeen: (bossKind: string) => {
            setMeta((prev) => {
              if (prev.codex.discoveredBosses.includes(bossKind)) return prev;
              return { ...prev, codex: recordCodexBoss(prev.codex, bossKind, false) };
            });
          },
          onBossKilled: (bossKind: string) => {
            setMeta((prev) => ({
              ...prev,
              codex: recordCodexBoss(prev.codex, bossKind, true),
            }));
          },
          onStageClear: (summary: StageClearSummary) => {
            flushRunMeta();
            const snapHud = hudRef.current;
            setStageClearSummary(summary);
            setMeta((prev) => {
              const key = String(summary.stageIndex);
              const prevRec = prev.stageRecords[key];
              const runDiff = snapHud.difficulty ?? prev.selectedDifficulty ?? 'normal';
              const bestDiff =
                !prevRec || difficultyRank(runDiff) >= difficultyRank(prevRec.highestDifficulty)
                  ? runDiff
                  : prevRec.highestDifficulty;
              const bestTime =
                !prevRec || prevRec.bestTime <= 0
                  ? Math.round(snapHud.survivalTime)
                  : Math.min(prevRec.bestTime, Math.round(snapHud.survivalTime));
              return {
                ...prev,
                highestStage: Math.max(prev.highestStage, summary.stageIndex),
                unlockedStages: Math.max(prev.unlockedStages, Math.min(15, summary.stageIndex + 1)),
                stageRecords: {
                  ...prev.stageRecords,
                  [key]: {
                    cleared: true,
                    bestTime,
                    bestLevel: Math.max(prevRec?.bestLevel ?? 0, snapHud.level),
                    bestKills: Math.max(prevRec?.bestKills ?? 0, snapHud.kills),
                    clearCount: (prevRec?.clearCount ?? 0) + 1,
                    highestDifficulty: bestDiff,
                  },
                },
                codex: recordCodexItem(prev.codex, summary.rewardItem),
              };
            });
            if (summary.isFinalStage) {
              clearSaveSnapshot();
              setSaveSnapshot(null);
              setScreen('VICTORY');
            } else {
              setScreen('STAGE_CLEAR');
            }
          },
          onGameOver: (finalHud) => {
            flushRunMeta();
            setHud(finalHud);
            setMeta((prev) => ({
              ...prev,
              bestLevel: Math.max(prev.bestLevel, finalHud.level),
              bestTime: Math.max(prev.bestTime, finalHud.survivalTime),
              bestKills: Math.max(prev.bestKills, finalHud.kills),
              highestStage: Math.max(prev.highestStage, finalHud.stageIndex),
            }));
            clearSaveSnapshot();
            setSaveSnapshot(null);
            setScreen('GAME_OVER');
          },
        },
        pendingSaveRef.current,
      );
      pendingSaveRef.current = null;
      if (pendingStartRef.current) {
        engine.startStage(pendingStartRef.current.stageIndex, pendingStartRef.current.difficulty);
        pendingStartRef.current = null;
      }
      engineRef.current = engine;
    }

    engineRef.current.setMinimapCanvas(settings.showMinimap ? minimapRef.current : null);

    if (screen === 'PLAYING') {
      engineRef.current.start();
    } else {
      engineRef.current.pause();
      engineRef.current.renderSingleFrame();
    }
  }, [isInRun, screen, flushRunMeta, scheduleFlushRunMeta]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setMinimapCanvas(settings.showMinimap ? minimapRef.current : null);
    }
  }, [settings.showMinimap, isInRun]);

  useEffect(() => {
    return () => {
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, []);

  const sfx = useCallback(
    (kind: Parameters<typeof playGameSound>[0]) => {
      playGameSound(kind, settings.masterVolume, settings.sfxEnabled, settings.sfxVolume);
    },
    [settings.masterVolume, settings.sfxEnabled, settings.sfxVolume],
  );

  const handleStartNew = () => {
    sfx('confirm');
    pendingSaveRef.current = null;
    pendingStartRef.current = { stageIndex: 1, difficulty: metaRef.current.selectedDifficulty ?? 'normal' };
    setLevelUpState(null);
    setStageClearSummary(null);
    if (engineRef.current) {
      engineRef.current.startStage(1, metaRef.current.selectedDifficulty ?? 'normal');
      pendingStartRef.current = null;
    }
    setScreen('PLAYING');
  };

  const handleOpenWorldMap = () => {
    sfx('confirm');
    setScreen('WORLD_MAP');
  };

  const handleSelectDifficulty = (difficulty: DifficultyId) => {
    sfx('hover');
    setMeta((prev) => ({ ...prev, selectedDifficulty: difficulty }));
  };

  const handleStartStage = (stageIndex: number, difficulty: DifficultyId) => {
    sfx('confirm');
    pendingSaveRef.current = null;
    pendingStartRef.current = { stageIndex, difficulty };
    setMeta((prev) => ({ ...prev, selectedDifficulty: difficulty }));
    setLevelUpState(null);
    setStageClearSummary(null);
    if (engineRef.current) {
      engineRef.current.startStage(stageIndex, difficulty);
      pendingStartRef.current = null;
    }
    setScreen('PLAYING');
  };

  const handleContinue = () => {
    if (!saveSnapshot) return;
    sfx('confirm');
    pendingStartRef.current = null;
    pendingSaveRef.current = saveSnapshot;
    setLevelUpState(null);
    setStageClearSummary(null);
    if (engineRef.current) {
      engineRef.current.resetRun(saveSnapshot);
    }
    setScreen('PLAYING');
  };

  const handlePause = () => {
    flushRunMeta();
    sfx('pause');
    setScreen('PAUSED');
  };

  const handleResume = () => {
    sfx('confirm');
    setScreen('PLAYING');
  };

  const handleSummonBoss = () => {
    sfx('confirm');
    engineRef.current?.summonBossNow();
    setScreen('PLAYING');
  };

  const handleAdvanceStage = () => {
    flushRunMeta();
    sfx('confirm');
    setStageClearSummary(null);
    engineRef.current?.advanceToNextStage();
    setScreen('PLAYING');
  };

  const handleRestart = () => {
    flushRunMeta();
    sfx('confirm');
    setLevelUpState(null);
    setStageClearSummary(null);
    engineRef.current?.resetRun(null);
    setScreen('PLAYING');
  };

  const handleSaveAndQuit = () => {
    flushRunMeta();
    sfx('confirm');
    if (engineRef.current) {
      const snap = engineRef.current.getSaveSnapshot();
      writeSaveSnapshot(snap);
      setSaveSnapshot(snap);
      setMeta((prev) => ({
        ...prev,
        bestLevel: Math.max(prev.bestLevel, snap.level),
        bestTime: Math.max(prev.bestTime, snap.survivalTime),
        bestKills: Math.max(prev.bestKills, snap.kills),
        highestStage: Math.max(prev.highestStage, snap.stageIndex),
      }));
    }
    setLevelUpState(null);
    setStageClearSummary(null);
    setScreen('TITLE');
  };

  const handleOpenCollection = (
    tab: ArchiveTab,
    from: 'TITLE' | 'PAUSED' | 'GAME_OVER' | 'STAGE_CLEAR' | 'VICTORY',
  ) => {
    sfx('confirm');
    setCollectionTab(tab);
    setPreviousScreen(from);
    setScreen('COLLECTION');
  };

  const handleOpenSettings = (from: 'TITLE' | 'PAUSED') => {
    sfx('confirm');
    setPreviousScreen(from);
    setScreen('SETTINGS');
  };

  const handleCloseModal = () => {
    sfx('pause');
    setScreen(previousScreen);
  };

  const handleSelectLevelUpCard = (card: UpgradeCardOption) => {
    setLevelUpState(null);
    setScreen('PLAYING');
    engineRef.current?.applyCardSelection(card);
  };

  const handleEquipItem = (item: EquipmentItem) => {
    sfx('confirm');
    setMeta((prev) => ({
      ...prev,
      equipped: {
        ...prev.equipped,
        [item.slot]: item.uid,
      },
    }));
  };

  const handleBuyUpgrade = (key: MetaUpgradeKey) => {
    setMeta((prev) => {
      const currentLv = prev.upgrades[key];
      const cost = getMetaUpgradeCost(key, currentLv);
      if (currentLv >= 10 || prev.souls < cost) return prev;
      sfx('levelup');
      return {
        ...prev,
        souls: prev.souls - cost,
        upgrades: {
          ...prev.upgrades,
          [key]: currentLv + 1,
        },
      };
    });
  };

  const handleOpenGrowth = (
    from: 'TITLE' | 'PAUSED' | 'GAME_OVER' | 'STAGE_CLEAR' | 'VICTORY',
  ) => {
    sfx('confirm');
    setPreviousScreen(from);
    setScreen('GROWTH');
  };

  const handleOpenShop = (
    from: 'TITLE' | 'PAUSED' | 'GAME_OVER' | 'STAGE_CLEAR' | 'VICTORY',
  ) => {
    sfx('confirm');
    setPreviousScreen(from);
    setScreen('SHOP');
  };

  const handleOpenAccount = (from: 'TITLE' | 'PAUSED') => {
    sfx('confirm');
    setPreviousScreen(from);
    setScreen('ACCOUNT');
  };

  const handleAllocateStat = (stat: PlayerStatKey) => {
    const def = PLAYER_STAT_DEFS.find((d) => d.key === stat);
    if (!def) return;
    setMeta((prev) => {
      if (prev.statPoints < 1 || prev.statLevels[stat] >= def.maxRank) return prev;
      sfx('confirm');
      return {
        ...prev,
        statPoints: prev.statPoints - 1,
        statLevels: {
          ...prev.statLevels,
          [stat]: prev.statLevels[stat] + 1,
        },
      };
    });
  };

  const handleUnlockSkill = (nodeId: SkillTreeNodeId) => {
    const node = SKILL_TREE_DEFS.find((n) => n.id === nodeId);
    if (!node) return;
    setMeta((prev) => {
      if (!canUnlockSkillNode(prev, node)) return prev;
      sfx('levelup');
      return {
        ...prev,
        skillPoints: prev.skillPoints - 1,
        skillTree: {
          ...prev.skillTree,
          [nodeId]: (prev.skillTree[nodeId] ?? 0) + 1,
        },
      };
    });
  };

  const handleBuyOffer = (offer: ShopOffer): EquipmentItem | null => {
    if (metaRef.current.souls < offer.cost) return null;
    const item =
      offer.kind === 'equipment' && offer.templateId && offer.rarity
        ? createEquipmentItem(offer.templateId, offer.rarity)
        : rollEquipmentDropWithMinRarity(offer.guaranteedMinRarity ?? 'common');
    sfx('itemDrop');
    setMeta((prev) => {
      if (prev.souls < offer.cost) return prev;
      const tx = createTransaction(
        'buy_item',
        `${offer.title} (${RARITY_CONFIG[item.rarity].label} ${item.name})`,
        -offer.cost,
      );
      return {
        ...prev,
        souls: prev.souls - offer.cost,
        inventory: [item, ...prev.inventory].slice(0, 60),
        transactions: appendTransaction(prev.transactions, tx),
        codex: recordCodexItem(prev.codex, item),
      };
    });
    return item;
  };

  const handleBuyCostume = (costumeId: CostumeId): boolean => {
    const def = COSTUMES.find((c) => c.id === costumeId);
    if (!def) return false;
    if (metaRef.current.ownedCostumes.includes(costumeId)) return false;
    if (metaRef.current.souls < def.price) return false;
    sfx('levelup');
    setMeta((prev) => {
      if (prev.ownedCostumes.includes(costumeId) || prev.souls < def.price) return prev;
      const tx = createTransaction('buy_costume', `코스튬 구매: ${def.name}`, -def.price);
      return {
        ...prev,
        souls: prev.souls - def.price,
        ownedCostumes: [...prev.ownedCostumes, costumeId],
        equippedCostume: costumeId,
        transactions: appendTransaction(prev.transactions, tx),
      };
    });
    return true;
  };

  const handleEquipCostume = (costumeId: CostumeId) => {
    sfx('confirm');
    setMeta((prev) => {
      if (!prev.ownedCostumes.includes(costumeId)) return prev;
      return {
        ...prev,
        equippedCostume: costumeId,
      };
    });
  };

  const handleToggleProtect = (uid: string) => {
    sfx('hover');
    setMeta((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) =>
        i.uid === uid ? { ...i, isProtected: !i.isProtected } : i,
      ),
    }));
  };

  const handleSellItem = (uid: string) => {
    sfx('confirm');
    setMeta((prev) => {
      const equippedSet = new Set(Object.values(prev.equipped).filter(Boolean));
      if (equippedSet.has(uid)) return prev;
      const target = prev.inventory.find((i) => i.uid === uid);
      if (!target || target.isProtected) return prev;
      const price = getEquipmentSellPrice(target);
      const tx = createTransaction(
        'sell_item',
        `판매: [${RARITY_CONFIG[target.rarity].label}] ${target.name}`,
        price,
      );
      return {
        ...prev,
        souls: prev.souls + price,
        inventory: prev.inventory.filter((i) => i.uid !== uid),
        transactions: appendTransaction(prev.transactions, tx),
      };
    });
  };

  const handleBulkSell = (maxRarity: RarityId): number => {
    const rankLimit = rarityRank(maxRarity);
    const equippedSet = new Set(Object.values(metaRef.current.equipped).filter(Boolean));
    const toSell = metaRef.current.inventory.filter(
      (i) => !equippedSet.has(i.uid) && !i.isProtected && rarityRank(i.rarity) <= rankLimit,
    );
    if (toSell.length === 0) return 0;
    const total = toSell.reduce((acc, i) => acc + getEquipmentSellPrice(i), 0);
    const sellIds = new Set(toSell.map((i) => i.uid));
    sfx('confirm');
    setMeta((prev) => {
      const tx = createTransaction(
        'bulk_sell',
        `일괄 판매 (${toSell.length}개 · ${RARITY_CONFIG[maxRarity].label} 이하)`,
        total,
      );
      return {
        ...prev,
        souls: prev.souls + total,
        inventory: prev.inventory.filter((i) => !sellIds.has(i.uid)),
        transactions: appendTransaction(prev.transactions, tx),
      };
    });
    return total;
  };

  const handleManualSync = async () => {
    if (!authUser) return;
    setCloudSyncStatus('syncing');
    try {
      await saveUserCloudData(authUser.uid, metaRef.current, settingsRef.current, authUser.displayName);
      setCloudSyncStatus('synced');
      setLastSyncAt(Date.now());
    } catch {
      setCloudSyncStatus('error');
    }
  };

  const handleClearSave = () => {
    clearSaveSnapshot();
    setSaveSnapshot(null);
  };

  const handleTriggerSkill = (id: SkillId) => {
    engineRef.current?.triggerSkill(id);
  };

  return (
    <div className="w-screen h-screen bg-[#09070C] flex items-center justify-center overflow-hidden">
      <div className="relative w-full max-w-[177.78vh] max-h-full aspect-[16/9] bg-[#100D14] overflow-hidden shadow-[0_0_80px_rgba(0,0,0,0.85)] border border-[#241A2B]">
        {/* Main Menu */}
        {screen === 'TITLE' && (
          <TitleMenu
            saveSnapshot={saveSnapshot}
            bestTime={meta.bestTime}
            bestKills={meta.bestKills}
            bestLevel={meta.bestLevel}
            highestStage={meta.highestStage}
            souls={meta.souls}
            equippedCostume={meta.equippedCostume}
            unspentStatPoints={meta.statPoints}
            unspentSkillPoints={meta.skillPoints}
            authUser={authUser}
            pixelCrisp={settings.pixelCrisp}
            language={settings.language}
            onStartNew={handleStartNew}
            onContinue={handleContinue}
            onOpenWorldMap={handleOpenWorldMap}
            onOpenCollection={() => handleOpenCollection('inventory', 'TITLE')}
            onOpenGrowth={() => handleOpenGrowth('TITLE')}
            onOpenShop={() => handleOpenShop('TITLE')}
            onOpenAccount={() => handleOpenAccount('TITLE')}
            onOpenSettings={() => handleOpenSettings('TITLE')}
            onHoverSound={() => sfx('hover')}
          />
        )}

        {/* World Map (15 Stages · 3 ACTs · 4 Difficulties) */}
        {screen === 'WORLD_MAP' && (
          <WorldMapModal
            meta={meta}
            onSelectDifficulty={handleSelectDifficulty}
            onStartStage={handleStartStage}
            onClose={() => {
              sfx('pause');
              setScreen('TITLE');
            }}
            onHover={() => sfx('hover')}
          />
        )}

        {/* Active Canvas Game World */}
        {isInRun && (
          <div className="relative w-full h-full">
            <canvas ref={canvasRef} className="block w-full h-full cursor-crosshair" />
            <GameHUD
              hud={hud}
              equippedCostume={meta.equippedCostume}
              showMinimap={settings.showMinimap}
              pixelCrisp={settings.pixelCrisp}
              minimapRef={minimapRef}
              onPause={handlePause}
              onTriggerSkill={handleTriggerSkill}
            />
          </div>
        )}

        {/* Level Up 3-Card Selection */}
        {screen === 'LEVEL_UP' && levelUpState && (
          <LevelUpModal
            level={levelUpState.level}
            cards={levelUpState.cards}
            onSelect={handleSelectLevelUpCard}
          />
        )}

        {/* Pause Overlay */}
        {screen === 'PAUSED' && (
          <PauseOverlay
            hud={hud}
            unspentGrowthPoints={meta.statPoints + meta.skillPoints}
            onResume={handleResume}
            onRestart={handleRestart}
            onOpenInventory={() => handleOpenCollection('inventory', 'PAUSED')}
            onOpenGrowth={() => handleOpenGrowth('PAUSED')}
            onOpenShop={() => handleOpenShop('PAUSED')}
            onOpenSettings={() => handleOpenSettings('PAUSED')}
            onSaveAndQuit={handleSaveAndQuit}
            onSummonBoss={handleSummonBoss}
          />
        )}

        {/* Stage Clear Overlay */}
        {screen === 'STAGE_CLEAR' && stageClearSummary && (
          <div
            className="anim-fade-in absolute inset-0 z-30 bg-[#0b0710]/82 backdrop-blur-sm flex items-center justify-center p-6"
            role="dialog"
            aria-modal="true"
            aria-label="지역 정복 완료"
          >
            <div className="anim-modal-in gothic-panel rounded-md w-full max-w-[440px] p-7 space-y-5 text-center border border-[#fbbf24]/45">
              <div>
                <p className="text-[11px] tracking-[0.2em] text-[#fbbf24] mb-1">
                  제{stageClearSummary.stageIndex}지역 정복 완료
                </p>
                <h2 className="font-gothic text-2xl font-bold tracking-[0.08em] text-[#e4dfea]">
                  {getStageByIndex(stageClearSummary.stageIndex).koreanName}
                </h2>
                <p className="text-xs text-[#cf8b99] mt-1.5">
                  보스 <span className="font-gothic text-[#f5f1fa]">{getStageByIndex(stageClearSummary.stageIndex).bossKoreanName}</span> 토벌 완료
                </p>
                <div className="gothic-divider mt-4" />
              </div>

              <div className="bg-[#160f1d] border border-[#e4dfea]/12 rounded p-4 space-y-2.5 text-left">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#9e93ad]">보스 토벌 보상</span>
                  <span className="font-mono font-semibold text-[#c4b5fd] tabular-nums">
                    +{stageClearSummary.soulReward} SOUL
                  </span>
                </div>
                <div className="h-px bg-[#e4dfea]/10" />
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span
                      className="text-[10px] font-semibold tracking-wider"
                      style={{ color: RARITY_CONFIG[stageClearSummary.rewardItem.rarity].color }}
                    >
                      [{RARITY_CONFIG[stageClearSummary.rewardItem.rarity].label}]
                    </span>
                    <p className="font-gothic text-sm font-bold text-[#e4dfea] truncate">
                      {stageClearSummary.rewardItem.name}
                    </p>
                  </div>
                  <span className="text-xs text-[#fde68a] shrink-0">
                    {stageClearSummary.rewardItem.statLabel}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handleAdvanceStage}
                  className="br-btn-sheen w-full py-3 bg-[#b51f38] hover:bg-[#cc2743] text-[#f5f1fa] font-medium text-sm border border-[#e4dfea]/25 cursor-pointer"
                >
                  {getStrings(settings.language).stageClearNext}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sfx('confirm');
                    setStageClearSummary(null);
                    setScreen('WORLD_MAP');
                  }}
                  className="w-full py-2.5 bg-[#241a2b] hover:bg-[#32243c] text-[#fde68a] text-sm border border-[#fbbf24]/30 transition-colors cursor-pointer"
                >
                  월드맵으로 이동
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCollection('inventory', 'STAGE_CLEAR')}
                  className="w-full py-2.5 bg-[#241a2b] hover:bg-[#32243c] text-[#e4dfea] text-sm border border-[#e4dfea]/14 transition-colors cursor-pointer"
                >
                  인벤토리 · 영구 강화
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sfx('pause');
                    setStageClearSummary(null);
                    setScreen('TITLE');
                  }}
                  className="w-full py-2.5 bg-transparent hover:bg-[#241a2b]/60 text-[#b8aec6] hover:text-[#e4dfea] text-sm border border-[#e4dfea]/10 transition-colors cursor-pointer"
                >
                  메인 메뉴로
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Final Victory Overlay */}
        {screen === 'VICTORY' && stageClearSummary && (
          <div
            className="anim-fade-in absolute inset-0 z-30 bg-[#0b0710]/86 backdrop-blur-sm flex items-center justify-center p-6"
            role="dialog"
            aria-modal="true"
            aria-label="최종 승리"
          >
            <div className="anim-modal-in gothic-panel rounded-md w-full max-w-[460px] p-7 space-y-5 text-center border border-[#fbbf24]/55 shadow-[0_0_50px_rgba(251,191,36,0.16)]">
              <div>
                <p className="text-[11px] tracking-[0.26em] text-[#fbbf24] mb-1">
                  {getStrings(settings.language).victoryTitle}
                </p>
                <h2 className="font-gothic text-2xl sm:text-3xl font-extrabold tracking-[0.08em] text-[#f5f1fa]">
                  죽음의 황제 토벌
                </h2>
                <p className="text-xs text-[#cf8b99] mt-1.5">
                  {getStrings(settings.language).victorySub}
                </p>
                <div className="gothic-divider mt-4" />
              </div>

              <div className="bg-[#160f1d] border border-[#e4dfea]/12 rounded p-4 space-y-2 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[#9e93ad]">도달한 지역</span>
                  <span className="text-[#e4dfea] font-gothic">
                    제{stageClearSummary.stageIndex}지역 · {getStageByIndex(stageClearSummary.stageIndex).koreanName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9e93ad]">처치한 몬스터 수</span>
                  <span className="text-[#f3a8b6] font-mono">{hud.kills}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9e93ad]">생존 시간</span>
                  <span className="text-[#e4dfea] font-mono">{formatClock(hud.survivalTime)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9e93ad]">최고 레벨</span>
                  <span className="text-[#e4dfea] font-mono">
                    LV.{Math.max(meta.bestLevel, hud.level)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9e93ad]">획득한 SOUL</span>
                  <span className="text-[#c4b5fd] font-mono font-semibold">+{hud.runSouls} SOUL</span>
                </div>
                <div className="h-px bg-[#e4dfea]/10 my-1" />
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span
                    className="font-gothic font-bold truncate"
                    style={{ color: RARITY_CONFIG[stageClearSummary.rewardItem.rarity].color }}
                  >
                    [{RARITY_CONFIG[stageClearSummary.rewardItem.rarity].label}]{' '}
                    {stageClearSummary.rewardItem.name}
                  </span>
                  <span className="text-[#fde68a] shrink-0">
                    {stageClearSummary.rewardItem.statLabel}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handleRestart}
                  className="br-btn-sheen w-full py-3 bg-[#b51f38] hover:bg-[#cc2743] text-[#f5f1fa] font-medium text-sm border border-[#e4dfea]/25 cursor-pointer"
                >
                  다시 도전
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sfx('confirm');
                    setStageClearSummary(null);
                    setScreen('WORLD_MAP');
                  }}
                  className="w-full py-2.5 bg-[#241a2b] hover:bg-[#32243c] text-[#fde68a] text-sm border border-[#fbbf24]/30 transition-colors cursor-pointer"
                >
                  월드맵으로 이동
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCollection('upgrades', 'VICTORY')}
                  className="w-full py-2.5 bg-[#241a2b] hover:bg-[#32243c] text-[#e4dfea] text-sm border border-[#e4dfea]/14 transition-colors cursor-pointer"
                >
                  영구 강화 · 인벤토리
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sfx('pause');
                    setStageClearSummary(null);
                    setScreen('TITLE');
                  }}
                  className="w-full py-2.5 bg-transparent hover:bg-[#241a2b]/60 text-[#b8aec6] hover:text-[#e4dfea] text-sm border border-[#e4dfea]/10 transition-colors cursor-pointer"
                >
                  메인 메뉴로
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Game Over Overlay */}
        {screen === 'GAME_OVER' && (
          <div
            className="anim-fade-in absolute inset-0 z-30 bg-[#0b0710]/82 backdrop-blur-sm flex items-center justify-center p-6"
            role="dialog"
            aria-modal="true"
            aria-label="사망"
          >
            <div className="anim-modal-in gothic-panel rounded-md w-full max-w-[420px] p-7 space-y-5 text-center">
              <div>
                <p className="text-[11px] tracking-[0.22em] text-[#df2f4d] mb-1">
                  {getStrings(settings.language).gameOverSub}
                </p>
                <h2 className="font-gothic text-2xl font-bold tracking-[0.12em] text-[#e4dfea]">
                  {getStrings(settings.language).gameOverTitle}
                </h2>
                <div className="gothic-divider mt-4" />
              </div>

              <div className="bg-[#160f1d] border border-[#e4dfea]/12 rounded p-4 space-y-2 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[#9e93ad]">처치한 몬스터 수</span>
                  <span className="text-[#f3a8b6] font-mono">{hud.kills}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9e93ad]">생존 시간</span>
                  <span className="text-[#e4dfea] font-mono">{formatClock(hud.survivalTime)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9e93ad]">도달한 지역</span>
                  <span className="text-[#e4dfea] font-gothic">
                    제{hud.stageIndex}지역 · {hud.zoneName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9e93ad]">최고 레벨</span>
                  <span className="text-[#e4dfea] font-mono">
                    LV.{Math.max(meta.bestLevel, hud.level)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9e93ad]">획득한 SOUL</span>
                  <span className="text-[#c4b5fd] font-mono font-semibold">+{hud.runSouls} SOUL</span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handleRestart}
                  className="br-btn-sheen w-full py-3 bg-[#b51f38] hover:bg-[#cc2743] text-[#f5f1fa] font-medium text-sm border border-[#e4dfea]/25 cursor-pointer"
                >
                  다시 시작
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sfx('confirm');
                    setScreen('WORLD_MAP');
                  }}
                  className="w-full py-2.5 bg-[#241a2b] hover:bg-[#32243c] text-[#fde68a] text-sm border border-[#fbbf24]/30 transition-colors cursor-pointer"
                >
                  월드맵으로 이동
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCollection('upgrades', 'GAME_OVER')}
                  className="w-full py-2.5 bg-[#241a2b] hover:bg-[#32243c] text-[#e4dfea] text-sm border border-[#e4dfea]/14 transition-colors cursor-pointer"
                >
                  영구 강화 · 인벤토리
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sfx('pause');
                    setScreen('TITLE');
                  }}
                  className="w-full py-2.5 bg-transparent hover:bg-[#241a2b]/60 text-[#b8aec6] hover:text-[#e4dfea] text-sm border border-[#e4dfea]/10 transition-colors cursor-pointer"
                >
                  메인 메뉴로
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Collection / Inventory / Permanent Upgrades Modal */}
        {screen === 'COLLECTION' && (
          <CollectionModal
            pixelCrisp={settings.pixelCrisp}
            meta={meta}
            initialTab={collectionTab}
            onEquipItem={handleEquipItem}
            onToggleProtect={handleToggleProtect}
            onSellItem={handleSellItem}
            onBuyUpgrade={handleBuyUpgrade}
            onClose={handleCloseModal}
          />
        )}

        {/* Character Growth (10 Stats + 20 Skill Tree) Modal */}
        {screen === 'GROWTH' && (
          <GrowthModal
            meta={meta}
            onAllocateStat={handleAllocateStat}
            onUnlockSkill={handleUnlockSkill}
            onClose={handleCloseModal}
          />
        )}

        {/* Shop NPC (Carmen): Costumes + Gear + Sell + History */}
        {screen === 'SHOP' && (
          <ShopModal
            meta={meta}
            pixelCrisp={settings.pixelCrisp}
            onBuyOffer={handleBuyOffer}
            onBuyCostume={handleBuyCostume}
            onEquipCostume={handleEquipCostume}
            onToggleProtect={handleToggleProtect}
            onSellItem={handleSellItem}
            onBulkSell={handleBulkSell}
            onClose={handleCloseModal}
          />
        )}

        {/* Firebase Account & Cloud Save Modal */}
        {screen === 'ACCOUNT' && (
          <AccountModal
            user={authUser}
            cloudSyncStatus={cloudSyncStatus}
            lastSyncAt={lastSyncAt}
            onManualSync={handleManualSync}
            onClose={handleCloseModal}
          />
        )}

        {/* Settings Modal */}
        {screen === 'SETTINGS' && (
          <SettingsModal
            settings={settings}
            hasSave={saveSnapshot !== null}
            onChange={setSettings}
            onClearSave={handleClearSave}
            onClose={handleCloseModal}
          />
        )}
      </div>
    </div>
  );
}
