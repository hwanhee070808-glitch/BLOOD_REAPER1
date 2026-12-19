import { DEFAULT_SETTINGS } from './constants';
import { createStarterMetaProgress } from './progression';
import { GameSettings, MetaProgress, SaveSnapshot } from './types';

const SAVE_KEY = 'blood-reaper-save-v1';
const SETTINGS_KEY = 'blood-reaper-settings-v1';
const META_KEY = 'blood-reaper-meta-v1';

function safeNum(val: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function isValidTemplateId(v: unknown): boolean {
  return v === 'blood_scythe' || v === 'crimson_ring' || v === 'dark_necklace' || v === 'soul_charm';
}

function isValidSlot(v: unknown): boolean {
  return v === 'weapon' || v === 'ring' || v === 'necklace' || v === 'charm';
}

function isValidRarity(v: unknown): boolean {
  return v === 'common' || v === 'rare' || v === 'epic' || v === 'legendary' || v === 'mythic';
}

function isValidDifficulty(v: unknown): v is MetaProgress['selectedDifficulty'] {
  return v === 'normal' || v === 'hard' || v === 'nightmare' || v === 'hell';
}

function isValidLanguage(v: unknown): v is GameSettings['language'] {
  return v === 'ko' || v === 'en' || v === 'ja';
}

export function loadSaveSnapshot(): SaveSnapshot | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SaveSnapshot>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.hp !== 'number' || !Number.isFinite(parsed.hp)) return null;
    if (typeof parsed.survivalTime !== 'number' || !Number.isFinite(parsed.survivalTime)) return null;

    const maxHp = safeNum(parsed.maxHp, 120, 1, 99999);
    const runUp = parsed.runUpgrades && typeof parsed.runUpgrades === 'object' ? parsed.runUpgrades : undefined;

    return {
      savedAt: safeNum(parsed.savedAt, Date.now(), 0),
      stageIndex: Math.round(safeNum(parsed.stageIndex, 1, 1, 15)),
      difficulty: isValidDifficulty(parsed.difficulty) ? parsed.difficulty : 'normal',
      stageTime: safeNum(parsed.stageTime, 0, 0, 100000),
      hp: safeNum(parsed.hp, maxHp, 1, maxHp),
      maxHp,
      xp: safeNum(parsed.xp, 0, 0, 10000000),
      xpToNext: safeNum(parsed.xpToNext, 85, 10, 10000000),
      level: Math.round(safeNum(parsed.level, 1, 1, 999)),
      kills: Math.round(safeNum(parsed.kills, 0, 0, 9999999)),
      runSouls: Math.round(safeNum(parsed.runSouls, 0, 0, 9999999)),
      survivalTime: safeNum(parsed.survivalTime, 0, 0, 1000000),
      playerX: safeNum(parsed.playerX, 900, 104, 1696),
      playerY: safeNum(parsed.playerY, 600, 132, 1110),
      zoneName: typeof parsed.zoneName === 'string' && parsed.zoneName.length > 0 ? parsed.zoneName : '죽음의 도시',
      runUpgrades: runUp
        ? {
            attackPower: safeNum(runUp.attackPower, 0, 0, 10000),
            attackSpeed: safeNum(runUp.attackSpeed, 0, 0, 10),
            moveSpeed: safeNum(runUp.moveSpeed, 0, 0, 5),
            maxHp: safeNum(runUp.maxHp, 0, 0, 50000),
            critChance: safeNum(runUp.critChance, 0, 0, 0.85),
            dashCooldown: safeNum(runUp.dashCooldown, 0, 0, 0.55),
            skillDamage: safeNum(runUp.skillDamage, 0, 0, 20),
            xpGain: safeNum(runUp.xpGain, 0, 0, 20),
          }
        : undefined,
    };
  } catch {
    return null;
  }
}

export function writeSaveSnapshot(snapshot: SaveSnapshot): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSaveSnapshot(): void {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage errors
  }
}

const VALID_COSTUMES = new Set<string>([
  'default',
  'blood_queen',
  'white_wraith',
  'shadow_hunter',
  'midnight_maid',
  'abyss_empress',
]);

const VALID_TX_KINDS = new Set<string>(['buy_item', 'buy_costume', 'sell_item', 'bulk_sell']);

export function sanitizeMetaProgress(raw: unknown): MetaProgress {
  const starter = createStarterMetaProgress();
  if (!raw || typeof raw !== 'object') return starter;
  const parsed = raw as Partial<MetaProgress>;

  const validInventory = Array.isArray(parsed.inventory)
    ? parsed.inventory
        .filter(
          (item) =>
            item &&
            typeof item === 'object' &&
            typeof item.uid === 'string' &&
            isValidTemplateId(item.templateId) &&
            isValidSlot(item.slot) &&
            isValidRarity(item.rarity) &&
            typeof item.name === 'string',
        )
        .map((item) => ({
          ...item,
          attackBonus: safeNum(item.attackBonus, 0, 0, 10000),
          critBonus: safeNum(item.critBonus, 0, 0, 1),
          maxHpBonus: safeNum(item.maxHpBonus, 0, 0, 50000),
          xpBonus: safeNum(item.xpBonus, 0, 0, 10),
          obtainedAt: safeNum(item.obtainedAt, Date.now(), 0),
          isProtected: Boolean(item.isProtected),
        }))
    : [];

  const inventory = validInventory.length > 0 ? validInventory.slice(0, 60) : starter.inventory;
  const uidSet = new Set(inventory.map((i) => i.uid));
  const equipped: MetaProgress['equipped'] = {};
  if (parsed.equipped && typeof parsed.equipped === 'object') {
    (['weapon', 'ring', 'necklace', 'charm'] as const).forEach((slot) => {
      const uid = parsed.equipped?.[slot];
      if (typeof uid === 'string' && uidSet.has(uid)) {
        equipped[slot] = uid;
      }
    });
  }
  if (!equipped.weapon) {
    const firstWeapon = inventory.find((i) => i.slot === 'weapon');
    if (firstWeapon) equipped.weapon = firstWeapon.uid;
  }

  const sl = parsed.statLevels ?? starter.statLevels;
  const statLevels: MetaProgress['statLevels'] = {
    attackPower: Math.round(safeNum(sl.attackPower, 0, 0, 25)),
    attackSpeed: Math.round(safeNum(sl.attackSpeed, 0, 0, 20)),
    critChance: Math.round(safeNum(sl.critChance, 0, 0, 20)),
    critDamage: Math.round(safeNum(sl.critDamage, 0, 0, 20)),
    maxHp: Math.round(safeNum(sl.maxHp, 0, 0, 25)),
    defense: Math.round(safeNum(sl.defense, 0, 0, 25)),
    hpRegen: Math.round(safeNum(sl.hpRegen, 0, 0, 20)),
    moveSpeed: Math.round(safeNum(sl.moveSpeed, 0, 0, 20)),
    dashDistance: Math.round(safeNum(sl.dashDistance, 0, 0, 15)),
    skillDamage: Math.round(safeNum(sl.skillDamage, 0, 0, 25)),
  };

  const st = parsed.skillTree ?? starter.skillTree;
  const skillTree: MetaProgress['skillTree'] = {
    blood_1: Math.round(safeNum(st.blood_1, 0, 0, 3)),
    blood_2: Math.round(safeNum(st.blood_2, 0, 0, 3)),
    blood_3: Math.round(safeNum(st.blood_3, 0, 0, 3)),
    blood_4: Math.round(safeNum(st.blood_4, 0, 0, 3)),
    blood_5: Math.round(safeNum(st.blood_5, 0, 0, 2)),
    shadow_1: Math.round(safeNum(st.shadow_1, 0, 0, 3)),
    shadow_2: Math.round(safeNum(st.shadow_2, 0, 0, 3)),
    shadow_3: Math.round(safeNum(st.shadow_3, 0, 0, 3)),
    shadow_4: Math.round(safeNum(st.shadow_4, 0, 0, 3)),
    shadow_5: Math.round(safeNum(st.shadow_5, 0, 0, 2)),
    reaper_1: Math.round(safeNum(st.reaper_1, 0, 0, 3)),
    reaper_2: Math.round(safeNum(st.reaper_2, 0, 0, 3)),
    reaper_3: Math.round(safeNum(st.reaper_3, 0, 0, 3)),
    reaper_4: Math.round(safeNum(st.reaper_4, 0, 0, 3)),
    reaper_5: Math.round(safeNum(st.reaper_5, 0, 0, 2)),
    abyss_1: Math.round(safeNum(st.abyss_1, 0, 0, 3)),
    abyss_2: Math.round(safeNum(st.abyss_2, 0, 0, 3)),
    abyss_3: Math.round(safeNum(st.abyss_3, 0, 0, 3)),
    abyss_4: Math.round(safeNum(st.abyss_4, 0, 0, 3)),
    abyss_5: Math.round(safeNum(st.abyss_5, 0, 0, 2)),
  };

  const ownedRaw = Array.isArray(parsed.ownedCostumes)
    ? parsed.ownedCostumes.filter((c): c is MetaProgress['equippedCostume'] => typeof c === 'string' && VALID_COSTUMES.has(c))
    : [];
  const ownedSet = new Set<MetaProgress['equippedCostume']>(['default', ...ownedRaw]);
  const ownedCostumes = Array.from(ownedSet).slice(0, 10);

  const equippedCostume: MetaProgress['equippedCostume'] =
    typeof parsed.equippedCostume === 'string' &&
    VALID_COSTUMES.has(parsed.equippedCostume) &&
    ownedSet.has(parsed.equippedCostume as MetaProgress['equippedCostume'])
      ? (parsed.equippedCostume as MetaProgress['equippedCostume'])
      : 'default';

  const transactions = Array.isArray(parsed.transactions)
    ? parsed.transactions
        .filter(
          (tx) =>
            tx &&
            typeof tx === 'object' &&
            typeof tx.id === 'string' &&
            typeof tx.label === 'string' &&
            VALID_TX_KINDS.has(tx.kind) &&
            typeof tx.amount === 'number' &&
            Number.isFinite(tx.amount),
        )
        .slice(0, 40)
        .map((tx) => ({
          id: tx.id.slice(0, 64),
          kind: tx.kind,
          label: tx.label.slice(0, 80),
          amount: Math.round(tx.amount),
          at: safeNum(tx.at, Date.now(), 0),
        }))
    : [];

  const highestStage = Math.round(safeNum(parsed.highestStage, 1, 1, 15));
  const unlockedStages = Math.round(
    safeNum(parsed.unlockedStages, Math.max(1, highestStage), 1, 15),
  );
  const selectedDifficulty = isValidDifficulty(parsed.selectedDifficulty)
    ? parsed.selectedDifficulty
    : 'normal';

  const stageRecords: MetaProgress['stageRecords'] = {};
  if (parsed.stageRecords && typeof parsed.stageRecords === 'object') {
    Object.entries(parsed.stageRecords)
      .slice(0, 15)
      .forEach(([k, v]) => {
        const idx = Number(k);
        if (!Number.isInteger(idx) || idx < 1 || idx > 15 || !v || typeof v !== 'object') return;
        const rec = v as Partial<MetaProgress['stageRecords'][string]>;
        stageRecords[String(idx)] = {
          cleared: Boolean(rec.cleared),
          bestTime: safeNum(rec.bestTime, 0, 0, 100000),
          bestLevel: Math.round(safeNum(rec.bestLevel, 1, 1, 999)),
          bestKills: Math.round(safeNum(rec.bestKills, 0, 0, 9999999)),
          clearCount: Math.round(safeNum(rec.clearCount, 0, 0, 99999)),
          highestDifficulty: isValidDifficulty(rec.highestDifficulty)
            ? rec.highestDifficulty
            : 'normal',
        };
      });
  }

  const rawCodex = parsed.codex && typeof parsed.codex === 'object' ? parsed.codex : undefined;
  const discoveredMonsters = Array.isArray(rawCodex?.discoveredMonsters)
    ? Array.from(new Set(rawCodex.discoveredMonsters.filter((x): x is string => typeof x === 'string'))).slice(0, 60)
    : [];
  const discoveredBosses = Array.isArray(rawCodex?.discoveredBosses)
    ? Array.from(new Set(rawCodex.discoveredBosses.filter((x): x is string => typeof x === 'string'))).slice(0, 20)
    : [];
  const discoveredItems = Array.isArray(rawCodex?.discoveredItems)
    ? Array.from(new Set(rawCodex.discoveredItems.filter((x): x is string => typeof x === 'string'))).slice(0, 40)
    : inventory.map((i) => `${i.templateId}:${i.rarity}`).slice(0, 40);
  const killedMonsters: Record<string, number> = {};
  if (rawCodex?.killedMonsters && typeof rawCodex.killedMonsters === 'object') {
    Object.entries(rawCodex.killedMonsters)
      .slice(0, 60)
      .forEach(([k, v]) => {
        if (typeof k === 'string' && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
          killedMonsters[k.slice(0, 32)] = Math.round(Math.min(9999999, v));
        }
      });
  }
  const killedBosses: Record<string, number> = {};
  if (rawCodex?.killedBosses && typeof rawCodex.killedBosses === 'object') {
    Object.entries(rawCodex.killedBosses)
      .slice(0, 20)
      .forEach(([k, v]) => {
        if (typeof k === 'string' && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
          killedBosses[k.slice(0, 32)] = Math.round(Math.min(999999, v));
        }
      });
  }

  return {
    souls: Math.round(safeNum(parsed.souls, starter.souls, 0, 99999999)),
    bestLevel: Math.round(safeNum(parsed.bestLevel, starter.bestLevel, 1, 999)),
    bestTime: safeNum(parsed.bestTime, starter.bestTime, 0, 10000000),
    bestKills: Math.round(safeNum(parsed.bestKills, starter.bestKills, 0, 9999999)),
    highestStage,
    unlockedStages,
    selectedDifficulty,
    stageRecords,
    codex: {
      discoveredMonsters,
      killedMonsters,
      discoveredBosses,
      killedBosses,
      discoveredItems,
    },
    accountLevel: Math.round(safeNum(parsed.accountLevel, starter.bestLevel, 1, 999)),
    accountXp: safeNum(parsed.accountXp, 0, 0, 100000000),
    statPoints: Math.round(safeNum(parsed.statPoints, 0, 0, 9999)),
    statLevels,
    skillPoints: Math.round(safeNum(parsed.skillPoints, 0, 0, 9999)),
    skillTree,
    upgrades: {
      attackPower: Math.round(safeNum(parsed.upgrades?.attackPower, 0, 0, 10)),
      maxHp: Math.round(safeNum(parsed.upgrades?.maxHp, 0, 0, 10)),
      moveSpeed: Math.round(safeNum(parsed.upgrades?.moveSpeed, 0, 0, 10)),
      attackSpeed: Math.round(safeNum(parsed.upgrades?.attackSpeed, 0, 0, 10)),
      critChance: Math.round(safeNum(parsed.upgrades?.critChance, 0, 0, 10)),
    },
    ownedCostumes,
    equippedCostume,
    inventory,
    equipped,
    transactions,
  };
}

export function loadMetaProgress(): MetaProgress {
  const starter = createStarterMetaProgress();
  try {
    const raw = window.localStorage.getItem(META_KEY);
    if (!raw) return starter;
    return sanitizeMetaProgress(JSON.parse(raw));
  } catch {
    return starter;
  }
}

export function writeMetaProgress(meta: MetaProgress): void {
  try {
    window.localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SETTINGS };
    return {
      language: isValidLanguage(parsed.language) ? parsed.language : DEFAULT_SETTINGS.language,
      masterVolume: Math.round(safeNum(parsed.masterVolume, DEFAULT_SETTINGS.masterVolume, 0, 100)),
      bgmVolume: Math.round(safeNum(parsed.bgmVolume, DEFAULT_SETTINGS.bgmVolume, 0, 100)),
      sfxVolume: Math.round(safeNum(parsed.sfxVolume, DEFAULT_SETTINGS.sfxVolume, 0, 100)),
      bgmEnabled: typeof parsed.bgmEnabled === 'boolean' ? parsed.bgmEnabled : DEFAULT_SETTINGS.bgmEnabled,
      sfxEnabled: typeof parsed.sfxEnabled === 'boolean' ? parsed.sfxEnabled : DEFAULT_SETTINGS.sfxEnabled,
      screenShake:
        typeof parsed.screenShake === 'boolean' ? parsed.screenShake : DEFAULT_SETTINGS.screenShake,
      showMinimap:
        typeof parsed.showMinimap === 'boolean' ? parsed.showMinimap : DEFAULT_SETTINGS.showMinimap,
      pixelCrisp:
        typeof parsed.pixelCrisp === 'boolean' ? parsed.pixelCrisp : DEFAULT_SETTINGS.pixelCrisp,
      autoAttack:
        typeof parsed.autoAttack === 'boolean' ? parsed.autoAttack : DEFAULT_SETTINGS.autoAttack,
      showDamageNumbers:
        typeof parsed.showDamageNumbers === 'boolean'
          ? parsed.showDamageNumbers
          : DEFAULT_SETTINGS.showDamageNumbers,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function writeSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
