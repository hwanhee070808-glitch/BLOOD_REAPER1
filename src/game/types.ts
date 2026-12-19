export type GameScreen =
  | 'TITLE'
  | 'PLAYING'
  | 'PAUSED'
  | 'LEVEL_UP'
  | 'STAGE_CLEAR'
  | 'VICTORY'
  | 'GAME_OVER'
  | 'WORLD_MAP'
  | 'COLLECTION'
  | 'GROWTH'
  | 'SHOP'
  | 'ACCOUNT'
  | 'SETTINGS';

export type DifficultyId = 'normal' | 'hard' | 'nightmare' | 'hell';

export type ActNumber = 1 | 2 | 3;

export type BiomeTheme =
  | 'city'
  | 'forest'
  | 'castle'
  | 'village'
  | 'catacombs'
  | 'ice'
  | 'hell'
  | 'sunken'
  | 'clockwork'
  | 'cathedral'
  | 'void'
  | 'battlefield'
  | 'dragon'
  | 'heaven'
  | 'sanctum';

export type StageId =
  | 'dead_city'
  | 'blood_forest'
  | 'abyss_castle'
  | 'forgotten_village'
  | 'silent_catacombs'
  | 'frozen_tomb'
  | 'hellfire_wastes'
  | 'sunken_kingdom'
  | 'stopped_clocktower'
  | 'blood_cathedral'
  | 'void_dimension'
  | 'demon_battlefield'
  | 'dragon_abyss'
  | 'fallen_heaven'
  | 'sanctum_of_death';

export type BossKind =
  | 'first_sin'
  | 'blood_knight'
  | 'abyss_warden'
  | 'plague_elder'
  | 'bone_pontiff'
  | 'frost_sovereign'
  | 'ash_executioner'
  | 'tide_empress'
  | 'chrono_arbiter'
  | 'crimson_cardinal'
  | 'void_devourer'
  | 'ruin_warlord'
  | 'dread_wyrm'
  | 'fallen_seraph'
  | 'death_emperor';

export interface MonsterArchetypeDef {
  id: string;
  stageIndex: number;
  name: string;
  englishName: string;
  behavior: MonsterKind;
  color: string;
  accentColor: string;
  motif: 'wraith' | 'beast' | 'armored' | 'volatile' | 'winged' | 'crystalline' | 'clock' | 'bone' | 'flame' | 'seraph';
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  xpValue: number;
  soulValue: number;
  dropHint: string;
}

export interface StageRecord {
  cleared: boolean;
  bestTime: number;
  bestLevel: number;
  bestKills: number;
  clearCount: number;
  highestDifficulty?: DifficultyId;
}

export interface CodexData {
  discoveredMonsters: string[];
  killedMonsters: Record<string, number>;
  discoveredBosses: string[];
  killedBosses: Record<string, number>;
  discoveredItems: string[]; // format: `${templateId}:${rarity}`
}

export interface WorldEventProp {
  id: number;
  kind: 'chest' | 'shrine_heal' | 'shrine_power';
  x: number;
  y: number;
  opened: boolean;
  pulsePhase: number;
}

export type CostumeId =
  | 'default'
  | 'blood_queen'
  | 'white_wraith'
  | 'shadow_hunter'
  | 'midnight_maid'
  | 'abyss_empress';

export interface CostumeSpriteSet {
  hero: string;
  neutral: string;
  angry: string;
  happy: string;
  surprised: string;
  idleFront: string;
  walk1: string;
  walk2: string;
  alert: string;
  magic: string;
  sit: string;
}

export interface CostumeDef {
  id: CostumeId;
  name: string;
  englishName: string;
  price: number;
  rarity: RarityId;
  description: string;
  accentColor: string;
  sprites: CostumeSpriteSet;
}

export type PlayerStatKey =
  | 'attackPower'
  | 'attackSpeed'
  | 'critChance'
  | 'critDamage'
  | 'maxHp'
  | 'defense'
  | 'hpRegen'
  | 'moveSpeed'
  | 'dashDistance'
  | 'skillDamage';

export type PlayerStatLevels = Record<PlayerStatKey, number>;

export interface PlayerStatDef {
  key: PlayerStatKey;
  label: string;
  shortDesc: string;
  maxRank: number;
  perRankLabel: string;
}

export type SkillBranchId = 'blood' | 'shadow' | 'reaper' | 'abyss';

export type SkillTreeNodeId =
  | 'blood_1' | 'blood_2' | 'blood_3' | 'blood_4' | 'blood_5'
  | 'shadow_1' | 'shadow_2' | 'shadow_3' | 'shadow_4' | 'shadow_5'
  | 'reaper_1' | 'reaper_2' | 'reaper_3' | 'reaper_4' | 'reaper_5'
  | 'abyss_1' | 'abyss_2' | 'abyss_3' | 'abyss_4' | 'abyss_5';

export type SkillTreeLevels = Record<SkillTreeNodeId, number>;

export interface SkillTreeNodeDef {
  id: SkillTreeNodeId;
  branch: SkillBranchId;
  tier: 1 | 2 | 3 | 4 | 5;
  prereqId: SkillTreeNodeId | null;
  maxRank: number;
  name: string;
  description: string;
  effectPerRank: string;
}

export type TransactionKind = 'buy_item' | 'buy_costume' | 'sell_item' | 'bulk_sell';

export interface TransactionRecord {
  id: string;
  kind: TransactionKind;
  label: string;
  amount: number; // positive = SOUL gained, negative = SOUL spent
  at: number;
}

export interface ShopOffer {
  id: string;
  title: string;
  subtitle: string;
  cost: number;
  kind: 'equipment' | 'mystery_box';
  templateId?: EquipmentItem['templateId'];
  rarity?: RarityId;
  guaranteedMinRarity?: RarityId;
  accentColor: string;
}

export interface AuthUserInfo {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
}

export interface StageConfig {
  id: StageId;
  index: number; // 1..15
  act: ActNumber;
  actTitle: string;
  biome: BiomeTheme;
  name: string;
  koreanName: string;
  subtitle: string;
  storyQuote: string;
  bossKind: BossKind;
  bossName: string;
  bossKoreanName: string;
  bossTitle: string;
  bossHp: number;
  bossSpeed: number;
  bossDamage: number;
  bossSoulReward: number;
  bossAccentColor: string;
  waveDuration: number; // total seconds before boss spawns
  palette: {
    floorA: string;
    floorB: string;
    floorAccent: string;
    baseBg: string;
    skyGlow: string;
    border: string;
    fog: string;
  };
}

export type SkillId = 'shot' | 'storm' | 'harvest' | 'dash';

export type RarityId = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type UpgradeStatKey =
  | 'attackPower'
  | 'attackSpeed'
  | 'moveSpeed'
  | 'maxHp'
  | 'critChance'
  | 'dashCooldown'
  | 'skillDamage'
  | 'xpGain';

export type MetaUpgradeKey =
  | 'attackPower'
  | 'maxHp'
  | 'moveSpeed'
  | 'attackSpeed'
  | 'critChance';

export type EquipmentSlot = 'weapon' | 'ring' | 'necklace' | 'charm';

export interface UpgradeCardOption {
  id: string;
  statKey: UpgradeStatKey;
  rarity: RarityId;
  title: string;
  description: string;
  valueLabel: string;
  amount: number;
}

export interface RunUpgrades {
  attackPower: number;
  attackSpeed: number;
  moveSpeed: number;
  maxHp: number;
  critChance: number;
  dashCooldown: number;
  skillDamage: number;
  xpGain: number;
}

export interface EquipmentItem {
  uid: string;
  templateId: 'blood_scythe' | 'crimson_ring' | 'dark_necklace' | 'soul_charm';
  slot: EquipmentSlot;
  name: string;
  rarity: RarityId;
  description: string;
  statLabel: string;
  attackBonus: number;
  critBonus: number;
  maxHpBonus: number;
  xpBonus: number;
  obtainedAt: number;
  isProtected?: boolean;
}

export interface MetaUpgradeLevels {
  attackPower: number;
  maxHp: number;
  moveSpeed: number;
  attackSpeed: number;
  critChance: number;
}

export interface MetaProgress {
  souls: number;
  bestLevel: number;
  bestTime: number;
  bestKills: number;
  highestStage: number; // 1..15
  unlockedStages: number; // 1..15
  selectedDifficulty: DifficultyId;
  stageRecords: Record<string, StageRecord>;
  codex: CodexData;
  accountLevel: number;
  accountXp: number;
  statPoints: number;
  statLevels: PlayerStatLevels;
  skillPoints: number;
  skillTree: SkillTreeLevels;
  upgrades: MetaUpgradeLevels;
  ownedCostumes: CostumeId[];
  equippedCostume: CostumeId;
  inventory: EquipmentItem[];
  equipped: Partial<Record<EquipmentSlot, string>>;
  transactions: TransactionRecord[];
}

export interface ComputedStats {
  attackDamage: number;
  attackSpeedMult: number;
  moveSpeed: number;
  maxHp: number;
  critChance: number;
  critDamageMult: number;
  defense: number;
  hpRegenPerSec: number;
  dashCooldownMult: number;
  dashDistanceMult: number;
  dashInvulnBonus: number;
  skillDamageMult: number;
  xpGainMult: number;
  soulGainMult: number;
  attackReachBonus: number;
  // Skill tree passive combat modifiers
  lifeStealOnKill: number;
  bleedDps: number;
  bloodNovaDamage: number;
  bloodShotMult: number;
  crimsonFrenzyBonus: number;
  postDashCritBonus: number;
  afterimageDamage: number;
  stormExtraBlades: number;
  stormDamageMult: number;
  executeBonusPct: number;
  harvestCooldownMult: number;
  harvestRadiusMult: number;
  extraProjectiles: number;
  abyssAuraDps: number;
  bossDamageMult: number;
}

export interface SkillDefinition {
  id: SkillId;
  keyLabel: string;
  name: string;
  shortDesc: string;
  cooldown: number;
  iconType: 'shot' | 'storm' | 'harvest' | 'dash';
}

export interface SkillSlotState {
  id: SkillId;
  keyLabel: string;
  name: string;
  cooldownMax: number;
  cooldownLeft: number;
  activeFlash: number;
}

export type ExpressionKey = 'neutral' | 'angry' | 'happy' | 'surprised' | 'sleepy' | 'chin';

export type MonsterKind = 'shadow' | 'hunter' | 'tank' | 'exploder';

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  aimAngle: number;
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  kills: number;
  runSouls: number;
  survivalTime: number;
  speed: number;
  isMoving: boolean;
  walkCycle: number;
  dashTimer: number;
  dashDirX: number;
  dashDirY: number;
  invulnTimer: number;
  basicAttackCooldown: number;
  attackAnimTimer: number;
  attackSwingDir: 1 | -1;
  attackAngle: number;
  magicAnimTimer: number;
  hitFlash: number;
  hitRecoilTimer: number;
  deathAnimTimer: number;
  expression: ExpressionKey;
  expressionTimer: number;
}

export interface PillarObstacle {
  x: number;
  y: number;
  radius: number;
  height: number;
  broken: boolean;
}

export interface TorchProp {
  x: number;
  y: number;
  phase: number;
}

export interface EnemyEntity {
  id: number;
  kind: MonsterKind;
  archetypeId?: string;
  name?: string;
  color?: string;
  accentColor?: string;
  motif?: MonsterArchetypeDef['motif'];
  isElite?: boolean;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  xpValue: number;
  soulValue: number;
  knockResist: number;
  phase: number;
  hitFlash: number;
  hurtPop: number;
  vxKnock: number;
  vyKnock: number;
  attackCooldown: number;
  lungeTimer: number;
  lungeDirX: number;
  lungeDirY: number;
  fuseTimer: number;
  stormHitTimer: number;
}

export interface TelegraphZone {
  id: number;
  shape: 'circle' | 'line';
  x: number;
  y: number;
  radius: number; // for circle
  angle: number; // for line
  length: number; // for line
  width: number; // for line
  timer: number;
  duration: number;
  damage: number;
  color: string;
}

export interface BossEntity {
  kind: BossKind;
  name: string;
  koreanName?: string;
  title: string;
  accentColor?: string;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  phase: 1 | 2;
  hitFlash: number;
  hurtPop: number;
  attackCooldown: number;
  specialCooldown: number;
  dashTimer: number;
  dashDirX: number;
  dashDirY: number;
  stormHitTimer: number;
  animTime: number;
  dyingTimer: number; // >0 while playing death animation
}

export interface EnemyProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  color: string;
}

export interface DyingEnemyEffect {
  x: number;
  y: number;
  kind: MonsterKind;
  radius: number;
  life: number;
  maxLife: number;
  spin: number;
}

export interface ProjectileEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  hitIds: number[];
}

export interface StormState {
  activeTimer: number;
  angle: number;
  bladeCount: number;
  orbitRadius: number;
  damage: number;
}

export interface BloodOrb {
  id: number;
  x: number;
  y: number;
  xpValue: number;
  bobPhase: number;
}

export interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  swingDir: 1 | -1;
  radius: number;
  life: number;
  maxLife: number;
}

export interface ShockwaveEffect {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  isRune?: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface Afterimage {
  x: number;
  y: number;
  facing: -1 | 1;
  alpha: number;
}

export interface FloatingNumber {
  x: number;
  y: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface BossHudInfo {
  name: string;
  title: string;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
}

export interface StageClearSummary {
  stageIndex: number;
  stageName: string;
  bossName: string;
  soulReward: number;
  rewardItem: EquipmentItem;
  isFinalStage: boolean;
}

export interface HUDState {
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  kills: number;
  runSouls: number;
  totalSouls: number;
  survivalTime: number;
  expression: ExpressionKey;
  stageId: StageId;
  stageIndex: number;
  zoneName: string;
  act?: ActNumber;
  difficulty?: DifficultyId;
  wave: number; // 1, 2, 3, or 4 (boss)
  waveProgress: number; // 0..1 toward boss spawn
  boss: BossHudInfo | null;
  bossWarning: { name: string; title: string } | null;
  storyBanner: { title: string; quote: string } | null;
  skills: SkillSlotState[];
  statusHint: string;
  playerHitFlash: number;
  lastDropNotice: string | null;
  computedStats: ComputedStats;
}

export interface SaveSnapshot {
  savedAt: number;
  stageIndex: number;
  difficulty?: DifficultyId;
  stageTime: number;
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  kills: number;
  runSouls: number;
  survivalTime: number;
  playerX: number;
  playerY: number;
  zoneName: string;
  runUpgrades?: RunUpgrades;
}

export interface GameSettings {
  language: 'ko' | 'en' | 'ja';
  masterVolume: number;
  bgmVolume: number;
  sfxVolume: number;
  bgmEnabled: boolean;
  sfxEnabled: boolean;
  screenShake: boolean;
  showMinimap: boolean;
  pixelCrisp: boolean;
  autoAttack: boolean;
  showDamageNumbers: boolean;
}

export interface CollectionSpriteItem {
  id: string;
  title: string;
  category: 'portrait' | 'expression' | 'turnaround' | 'action';
  src: string;
  description: string;
}
