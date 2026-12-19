import {
  COMBAT_BALANCE,
  META_UPGRADE_DEFS,
  RARITY_CONFIG,
  SELL_PRICES_BY_RARITY,
  SKILL_TREE_DEFS,
} from './constants';
import {
  CodexData,
  ComputedStats,
  DifficultyId,
  EquipmentItem,
  MetaProgress,
  MetaUpgradeKey,
  PlayerStatLevels,
  RarityId,
  RunUpgrades,
  SkillTreeLevels,
  SkillTreeNodeDef,
  TransactionKind,
  TransactionRecord,
  UpgradeCardOption,
  UpgradeStatKey,
} from './types';
import { DIFFICULTY_CONFIG } from './worldData';

export function createEmptyCodex(): CodexData {
  return {
    discoveredMonsters: [],
    killedMonsters: {},
    discoveredBosses: [],
    killedBosses: {},
    discoveredItems: [],
  };
}

export function difficultyRank(d?: DifficultyId): number {
  switch (d) {
    case 'hell':
      return 4;
    case 'nightmare':
      return 3;
    case 'hard':
      return 2;
    default:
      return 1;
  }
}

export function recordCodexMonster(codex: CodexData, monsterId: string, killed: boolean): CodexData {
  const discovered = codex.discoveredMonsters.includes(monsterId)
    ? codex.discoveredMonsters
    : [...codex.discoveredMonsters, monsterId].slice(0, 60);
  if (!killed) {
    return discovered === codex.discoveredMonsters ? codex : { ...codex, discoveredMonsters: discovered };
  }
  const prev = codex.killedMonsters[monsterId] ?? 0;
  return {
    ...codex,
    discoveredMonsters: discovered,
    killedMonsters: { ...codex.killedMonsters, [monsterId]: prev + 1 },
  };
}

export function recordCodexBoss(codex: CodexData, bossKind: string, killed: boolean): CodexData {
  const discovered = codex.discoveredBosses.includes(bossKind)
    ? codex.discoveredBosses
    : [...codex.discoveredBosses, bossKind].slice(0, 20);
  if (!killed) {
    return discovered === codex.discoveredBosses ? codex : { ...codex, discoveredBosses: discovered };
  }
  const prev = codex.killedBosses[bossKind] ?? 0;
  return {
    ...codex,
    discoveredBosses: discovered,
    killedBosses: { ...codex.killedBosses, [bossKind]: prev + 1 },
  };
}

export function recordCodexItem(codex: CodexData, item: EquipmentItem): CodexData {
  const key = `${item.templateId}:${item.rarity}`;
  if (codex.discoveredItems.includes(key)) return codex;
  return {
    ...codex,
    discoveredItems: [...codex.discoveredItems, key].slice(0, 40),
  };
}

export function createEmptyStatLevels(): PlayerStatLevels {
  return {
    attackPower: 0,
    attackSpeed: 0,
    critChance: 0,
    critDamage: 0,
    maxHp: 0,
    defense: 0,
    hpRegen: 0,
    moveSpeed: 0,
    dashDistance: 0,
    skillDamage: 0,
  };
}

export function createEmptySkillTree(): SkillTreeLevels {
  return {
    blood_1: 0,
    blood_2: 0,
    blood_3: 0,
    blood_4: 0,
    blood_5: 0,
    shadow_1: 0,
    shadow_2: 0,
    shadow_3: 0,
    shadow_4: 0,
    shadow_5: 0,
    reaper_1: 0,
    reaper_2: 0,
    reaper_3: 0,
    reaper_4: 0,
    reaper_5: 0,
    abyss_1: 0,
    abyss_2: 0,
    abyss_3: 0,
    abyss_4: 0,
    abyss_5: 0,
  };
}

export function getEquipmentSellPrice(item: EquipmentItem): number {
  return SELL_PRICES_BY_RARITY[item.rarity] ?? 10;
}

export function canUnlockSkillNode(meta: MetaProgress, node: SkillTreeNodeDef): boolean {
  const rank = meta.skillTree[node.id] ?? 0;
  if (rank >= node.maxRank) return false;
  if (meta.skillPoints < 1) return false;
  if (node.prereqId && (meta.skillTree[node.prereqId] ?? 0) < 1) return false;
  return true;
}

export function createTransaction(
  kind: TransactionKind,
  label: string,
  amount: number,
): TransactionRecord {
  return {
    id: `tx-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    kind,
    label: label.slice(0, 80),
    amount: Math.round(amount),
    at: Date.now(),
  };
}

export function appendTransaction(
  prev: TransactionRecord[],
  tx: TransactionRecord,
): TransactionRecord[] {
  return [tx, ...prev].slice(0, 40);
}

export function rollEquipmentDropWithMinRarity(
  minRarity: RarityId,
  rarityBoost = 0,
): EquipmentItem {
  const templates: EquipmentItem['templateId'][] = [
    'blood_scythe',
    'crimson_ring',
    'dark_necklace',
    'soul_charm',
  ];
  const pick = templates[Math.floor(Math.random() * templates.length)];
  const minRank = rarityRank(minRarity);
  let rarity = rollRarity(rarityBoost);
  if (rarityRank(rarity) < minRank) {
    if (minRarity === 'legendary') {
      rarity = Math.random() < Math.min(0.45, 0.08 + rarityBoost * 0.65) ? 'mythic' : 'legendary';
    } else if (minRarity === 'epic') {
      const r = Math.random();
      if (r < 0.04 + rarityBoost * 0.16) rarity = 'mythic';
      else if (r < 0.28 + rarityBoost * 0.32) rarity = 'legendary';
      else rarity = 'epic';
    } else if (minRarity === 'rare') {
      const r = Math.random();
      if (r < 0.015 + rarityBoost * 0.08) rarity = 'mythic';
      else if (r < 0.1 + rarityBoost * 0.2) rarity = 'legendary';
      else if (r < 0.35 + rarityBoost * 0.25) rarity = 'epic';
      else rarity = 'rare';
    } else {
      rarity = minRarity;
    }
  }
  return createEquipmentItem(pick, rarity);
}

export function rollBossDrop(stageIndex: number, difficulty: DifficultyId = 'normal'): EquipmentItem {
  const diff = DIFFICULTY_CONFIG[difficulty] ?? DIFFICULTY_CONFIG.normal;
  const stageBoost = (stageIndex - 1) * 0.025;
  const minRarity: RarityId = stageIndex >= 11 ? 'legendary' : stageIndex >= 6 ? 'epic' : 'rare';
  return rollEquipmentDropWithMinRarity(minRarity, diff.rarityBoost + stageBoost);
}

export function getSkillNodeDef(id: SkillTreeNodeDef['id']): SkillTreeNodeDef | undefined {
  return SKILL_TREE_DEFS.find((d) => d.id === id);
}

export function createEmptyRunUpgrades(): RunUpgrades {
  return {
    attackPower: 0,
    attackSpeed: 0,
    moveSpeed: 0,
    maxHp: 0,
    critChance: 0,
    dashCooldown: 0,
    skillDamage: 0,
    xpGain: 0,
  };
}

export function getXpRequiredForLevel(level: number): number {
  return Math.round(85 * Math.pow(1.28, Math.max(0, level - 1)));
}

export function getMetaUpgradeCost(key: MetaUpgradeKey, currentLevel: number): number {
  const def = META_UPGRADE_DEFS.find((d) => d.key === key);
  if (!def) return 9999;
  return def.baseCost + currentLevel * def.costStep;
}

export function rollRarity(boost = 0): RarityId {
  const r = Math.random();
  const mythicChance = Math.min(0.28, RARITY_CONFIG.mythic.chance + boost * 0.14);
  const legChance = Math.min(0.45, RARITY_CONFIG.legendary.chance + boost * 0.34);
  const epicChance = Math.min(0.4, RARITY_CONFIG.epic.chance + boost * 0.25);
  const rareChance = RARITY_CONFIG.rare.chance;

  if (r < mythicChance) return 'mythic';
  if (r < mythicChance + legChance) return 'legendary';
  if (r < mythicChance + legChance + epicChance) return 'epic';
  if (r < mythicChance + legChance + epicChance + rareChance) return 'rare';
  return 'common';
}

const UPGRADE_POOL: Array<{
  statKey: UpgradeStatKey;
  title: string;
  description: string;
  baseAmount: number;
  format: (amount: number) => string;
}> = [
  {
    statKey: 'attackPower',
    title: '공격력 증가',
    description: '기본 낫 공격과 스킬의 위력이 상승합니다.',
    baseAmount: 6,
    format: (v) => `공격력 +${v}`,
  },
  {
    statKey: 'attackSpeed',
    title: '공격 속도 증가',
    description: 'BLOOD SCYTHE를 더 빠르게 휘두릅니다.',
    baseAmount: 10,
    format: (v) => `공격 속도 +${v}%`,
  },
  {
    statKey: 'moveSpeed',
    title: '이동 속도 증가',
    description: '적의 포위를 더 민첩하게 벗어납니다.',
    baseAmount: 7,
    format: (v) => `이동 속도 +${v}%`,
  },
  {
    statKey: 'maxHp',
    title: '최대 체력 증가',
    description: '최대 체력이 늘어나고 증가량만큼 회복됩니다.',
    baseAmount: 22,
    format: (v) => `최대 체력 +${v}`,
  },
  {
    statKey: 'critChance',
    title: '치명타 확률 증가',
    description: '1.75배 피해를 주는 치명타 확률이 상승합니다.',
    baseAmount: 6,
    format: (v) => `치명타 확률 +${v}%`,
  },
  {
    statKey: 'dashCooldown',
    title: '회피 쿨다운 감소',
    description: 'SPACE 회피 대시를 더 자주 사용할 수 있습니다.',
    baseAmount: 10,
    format: (v) => `회피 쿨다운 -${v}%`,
  },
  {
    statKey: 'skillDamage',
    title: '스킬 피해 증가',
    description: 'BLOOD SHOT · STORM · HARVEST 피해가 강화됩니다.',
    baseAmount: 14,
    format: (v) => `스킬 피해 +${v}%`,
  },
  {
    statKey: 'xpGain',
    title: '경험치 획득량 증가',
    description: '경험치 구슬에서 얻는 경험치가 증가합니다.',
    baseAmount: 15,
    format: (v) => `경험치 획득 +${v}%`,
  },
];

export function rollLevelUpCards(): UpgradeCardOption[] {
  const pool = [...UPGRADE_POOL];
  const picks: UpgradeCardOption[] = [];

  for (let i = 0; i < 3; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    const chosen = pool.splice(idx, 1)[0];
    const rarity = rollRarity();
    const mult = RARITY_CONFIG[rarity].multiplier;
    const rawAmount = Math.round(chosen.baseAmount * mult);

    picks.push({
      id: `${chosen.statKey}-${rarity}-${Date.now()}-${i}`,
      statKey: chosen.statKey,
      rarity,
      title: chosen.title,
      description: chosen.description,
      valueLabel: chosen.format(rawAmount),
      amount: rawAmount,
    });
  }

  return picks;
}

export function applyUpgradeCard(prev: RunUpgrades, card: UpgradeCardOption): RunUpgrades {
  const next = { ...prev };
  switch (card.statKey) {
    case 'attackPower':
      next.attackPower += card.amount;
      break;
    case 'attackSpeed':
      next.attackSpeed += card.amount / 100;
      break;
    case 'moveSpeed':
      next.moveSpeed += card.amount / 100;
      break;
    case 'maxHp':
      next.maxHp += card.amount;
      break;
    case 'critChance':
      next.critChance = Math.min(0.85, next.critChance + card.amount / 100);
      break;
    case 'dashCooldown':
      next.dashCooldown = Math.min(0.55, next.dashCooldown + card.amount / 100);
      break;
    case 'skillDamage':
      next.skillDamage += card.amount / 100;
      break;
    case 'xpGain':
      next.xpGain += card.amount / 100;
      break;
  }
  return next;
}

export function createEquipmentItem(
  templateId: EquipmentItem['templateId'],
  rarity: RarityId,
): EquipmentItem {
  const mult = RARITY_CONFIG[rarity].multiplier;
  const uid = `${templateId}-${rarity}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

  switch (templateId) {
    case 'blood_scythe': {
      const atk = Math.round(8 * mult);
      return {
        uid,
        templateId,
        slot: 'weapon',
        name: 'BLOOD SCYTHE',
        rarity,
        description: '붉은 달의 마력이 깃든 거대한 낫. 베는 순간 적의 생기를 가릅니다.',
        statLabel: `공격력 +${atk}`,
        attackBonus: atk,
        critBonus: 0,
        maxHpBonus: 0,
        xpBonus: 0,
        obtainedAt: Date.now(),
      };
    }
    case 'crimson_ring': {
      const crit = Math.round(5 * mult);
      return {
        uid,
        templateId,
        slot: 'ring',
        name: 'CRIMSON RING',
        rarity,
        description: '핏빛 루비가 박힌 고딕 반지. 치명적인 일격을 이끌어냅니다.',
        statLabel: `치명타 확률 +${crit}%`,
        attackBonus: 0,
        critBonus: crit / 100,
        maxHpBonus: 0,
        xpBonus: 0,
        obtainedAt: Date.now(),
      };
    }
    case 'dark_necklace': {
      const hp = Math.round(24 * mult);
      return {
        uid,
        templateId,
        slot: 'necklace',
        name: 'DARK NECKLACE',
        rarity,
        description: '어둠의 성유물이 담긴 목걸이. 착용자의 생명력을 크게 끌어올립니다.',
        statLabel: `최대 체력 +${hp}`,
        attackBonus: 0,
        critBonus: 0,
        maxHpBonus: hp,
        xpBonus: 0,
        obtainedAt: Date.now(),
      };
    }
    case 'soul_charm': {
      const xp = Math.round(12 * mult);
      return {
        uid,
        templateId,
        slot: 'charm',
        name: 'SOUL CHARM',
        rarity,
        description: '흩어진 영혼의 결정을 모으는 부적. 경험치 구슬의 효능을 높입니다.',
        statLabel: `경험치 획득 +${xp}%`,
        attackBonus: 0,
        critBonus: 0,
        maxHpBonus: 0,
        xpBonus: xp / 100,
        obtainedAt: Date.now(),
      };
    }
  }
}

export function rollEquipmentDrop(rarityBoost = 0): EquipmentItem {
  const templates: EquipmentItem['templateId'][] = [
    'blood_scythe',
    'crimson_ring',
    'dark_necklace',
    'soul_charm',
  ];
  const pick = templates[Math.floor(Math.random() * templates.length)];
  const rarity = rollRarity(rarityBoost);
  return createEquipmentItem(pick, rarity);
}

export function createStarterMetaProgress(): MetaProgress {
  const starterScythe = createEquipmentItem('blood_scythe', 'common');
  starterScythe.isProtected = true;
  return {
    souls: 0,
    bestLevel: 1,
    bestTime: 0,
    bestKills: 0,
    highestStage: 1,
    unlockedStages: 1,
    selectedDifficulty: 'normal',
    stageRecords: {},
    codex: {
      discoveredMonsters: [],
      killedMonsters: {},
      discoveredBosses: [],
      killedBosses: {},
      discoveredItems: [`${starterScythe.templateId}:${starterScythe.rarity}`],
    },
    accountLevel: 1,
    accountXp: 0,
    statPoints: 0,
    statLevels: createEmptyStatLevels(),
    skillPoints: 0,
    skillTree: createEmptySkillTree(),
    upgrades: {
      attackPower: 0,
      maxHp: 0,
      moveSpeed: 0,
      attackSpeed: 0,
      critChance: 0,
    },
    ownedCostumes: ['default'],
    equippedCostume: 'default',
    inventory: [starterScythe],
    equipped: {
      weapon: starterScythe.uid,
    },
    transactions: [],
  };
}

export function computeEffectiveStats(
  meta: MetaProgress,
  run: RunUpgrades,
  level: number,
): ComputedStats {
  let equipAtk = 0;
  let equipCrit = 0;
  let equipHp = 0;
  let equipXp = 0;

  for (const uid of Object.values(meta.equipped)) {
    if (!uid) continue;
    const item = meta.inventory.find((i) => i.uid === uid);
    if (!item) continue;
    equipAtk += item.attackBonus;
    equipCrit += item.critBonus;
    equipHp += item.maxHpBonus;
    equipXp += item.xpBonus;
  }

  const sl = meta.statLevels;
  const st = meta.skillTree;

  const levelAtkBonus = (level - 1) * 3;
  const metaAtk = meta.upgrades.attackPower * 4;
  const metaHp = meta.upgrades.maxHp * 18;
  const metaMove = meta.upgrades.moveSpeed * 0.04;
  const metaAspd = meta.upgrades.attackSpeed * 0.05;
  const metaCrit = meta.upgrades.critChance * 0.03;

  // 10 allocated stats
  const statAtk = sl.attackPower * 3;
  const statAspd = sl.attackSpeed * 0.04;
  const statCrit = sl.critChance * 0.02;
  const statCritDmg = sl.critDamage * 0.08;
  const statHp = sl.maxHp * 16;
  const statDef = sl.defense * 2;
  const statRegen = sl.hpRegen * 0.6;
  const statMove = sl.moveSpeed * 0.025;
  const statDashDist = sl.dashDistance * 0.06;
  const statSkillDmg = sl.skillDamage * 0.06;

  // 20 skill tree bonuses
  const blood1 = st.blood_1 ?? 0;
  const blood2 = st.blood_2 ?? 0;
  const blood3 = st.blood_3 ?? 0;
  const blood4 = st.blood_4 ?? 0;
  const blood5 = st.blood_5 ?? 0;

  const shadow1 = st.shadow_1 ?? 0;
  const shadow2 = st.shadow_2 ?? 0;
  const shadow3 = st.shadow_3 ?? 0;
  const shadow4 = st.shadow_4 ?? 0;
  const shadow5 = st.shadow_5 ?? 0;

  const reaper1 = st.reaper_1 ?? 0;
  const reaper2 = st.reaper_2 ?? 0;
  const reaper3 = st.reaper_3 ?? 0;
  const reaper4 = st.reaper_4 ?? 0;
  const reaper5 = st.reaper_5 ?? 0;

  const abyss1 = st.abyss_1 ?? 0;
  const abyss2 = st.abyss_2 ?? 0;
  const abyss3 = st.abyss_3 ?? 0;
  const abyss4 = st.abyss_4 ?? 0;
  const abyss5 = st.abyss_5 ?? 0;

  return {
    attackDamage:
      COMBAT_BALANCE.basicAttackDamage + levelAtkBonus + metaAtk + statAtk + run.attackPower + equipAtk,
    attackSpeedMult: 1 + metaAspd + statAspd + run.attackSpeed,
    moveSpeed: Math.round(COMBAT_BALANCE.playerSpeed * (1 + metaMove + statMove + shadow1 * 0.06 + run.moveSpeed)),
    maxHp: COMBAT_BALANCE.playerBaseHp + metaHp + statHp + run.maxHp + equipHp,
    critChance: Math.min(0.95, COMBAT_BALANCE.baseCritChance + metaCrit + statCrit + run.critChance + equipCrit),
    critDamageMult: COMBAT_BALANCE.critMultiplier + statCritDmg,
    defense: statDef + abyss1 * 4,
    hpRegenPerSec: statRegen,
    dashCooldownMult: Math.max(0.35, 1 - run.dashCooldown - shadow2 * 0.08),
    dashDistanceMult: 1 + statDashDist,
    dashInvulnBonus: shadow3 * 0.1,
    skillDamageMult: 1 + statSkillDmg + run.skillDamage,
    xpGainMult: 1 + run.xpGain + equipXp + abyss4 * 0.12,
    soulGainMult: 1 + reaper3 * 0.15,
    attackReachBonus: reaper1 * 16,
    lifeStealOnKill: blood1 * 2,
    bleedDps: blood2 * 8,
    bloodNovaDamage: blood3 * 24,
    bloodShotMult: 1 + blood4 * 0.22,
    crimsonFrenzyBonus: blood5 * 0.25,
    postDashCritBonus: shadow4 * 0.15,
    afterimageDamage: shadow5 * 45,
    stormExtraBlades: reaper2,
    stormDamageMult: 1 + reaper2 * 0.12,
    executeBonusPct: reaper4 * 0.2,
    harvestCooldownMult: Math.max(0.65, 1 - reaper5 * 0.12),
    harvestRadiusMult: 1 + reaper5 * 0.15,
    extraProjectiles: abyss2,
    abyssAuraDps: abyss3 * 14,
    bossDamageMult: 1 + abyss5 * 0.22,
  };
}

export function rarityRank(r: RarityId): number {
  switch (r) {
    case 'mythic':
      return 5;
    case 'legendary':
      return 4;
    case 'epic':
      return 3;
    case 'rare':
      return 2;
    default:
      return 1;
  }
}
