import {
  CollectionSpriteItem,
  CostumeDef,
  CostumeId,
  ExpressionKey,
  GameSettings,
  MetaUpgradeKey,
  MonsterKind,
  PlayerStatDef,
  RarityId,
  ShopOffer,
  SkillBranchId,
  SkillDefinition,
  SkillTreeNodeDef,
} from './types';
import { ALL_STAGES } from './worldData';

export const PALETTE = {
  black: '#100D14',
  deepBg: '#09070C',
  purple: '#241A2B',
  purpleMid: '#31233B',
  purpleLine: '#453252',
  crimson: '#B51F38',
  crimsonBright: '#DF2F4D',
  crimsonDeep: '#6B1020',
  silver: '#E4DFEA',
  ash: '#9E93AD',
} as const;

export const WORLD = {
  width: 1800,
  height: 1200,
  tileW: 112,
  tileH: 64,
  playerRadius: 22,
} as const;

export const STAGES = ALL_STAGES;

export const REI_SPRITES = {
  hero: '/assets/sprites/hero_standing.png',
  chin: '/assets/sprites/portrait_chin.png',
  idleFront: '/assets/sprites/turn_front.png',
  idleSide: '/assets/sprites/turn_side.png',
  idleBack: '/assets/sprites/turn_back.png',
  walk1: '/assets/sprites/walk_1.png',
  walk2: '/assets/sprites/walk_2.png',
  alert: '/assets/sprites/jump_alert.png',
  magic: '/assets/sprites/magic_aura.png',
  sit: '/assets/sprites/sit_sad.png',
} as const;

export const REI_EXPRESSIONS: Record<ExpressionKey, string> = {
  neutral: '/assets/sprites/expr_neutral.png',
  angry: '/assets/sprites/expr_angry.png',
  happy: '/assets/sprites/expr_happy.png',
  surprised: '/assets/sprites/expr_surprised.png',
  sleepy: '/assets/sprites/expr_sleepy.png',
  chin: '/assets/sprites/portrait_chin.png',
};

export const INITIAL_SKILLS: SkillDefinition[] = [
  {
    id: 'shot',
    keyLabel: 'Q',
    name: 'BLOOD SHOT',
    shortDesc: '마우스 방향으로 관통하는 붉은 에너지 투사체를 발사합니다.',
    cooldown: 1.6,
    iconType: 'shot',
  },
  {
    id: 'storm',
    keyLabel: 'E',
    name: 'BLOOD STORM',
    shortDesc: '주변에 회전하는 붉은 낫 3자루를 생성해 접근하는 적을 베어냅니다.',
    cooldown: 7.5,
    iconType: 'storm',
  },
  {
    id: 'harvest',
    keyLabel: 'R',
    name: 'DEATH HARVEST',
    shortDesc: '넓은 범위의 적에게 강력한 광역 피해를 주고 소량의 체력을 흡수합니다.',
    cooldown: 11.0,
    iconType: 'harvest',
  },
  {
    id: 'dash',
    keyLabel: 'SPACE',
    name: 'DASH',
    shortDesc: '이동 방향으로 빠르게 회피하며 짧은 무적 시간을 얻습니다.',
    cooldown: 1.35,
    iconType: 'dash',
  },
];

export const COMBAT_BALANCE = {
  playerBaseHp: 120,
  playerSpeed: 268,
  basicAttackCooldown: 0.36,
  basicAttackDamage: 28,
  basicAttackReach: 122,
  baseCritChance: 0.08,
  critMultiplier: 1.75,
  dashSpeed: 720,
  dashDuration: 0.19,
  dashInvuln: 0.34,
  bloodShotSpeed: 640,
  bloodShotDamage: 46,
  bloodStormDuration: 4.5,
  bloodStormDamage: 24,
  bloodStormOrbitRadius: 96,
  deathHarvestRadius: 270,
  deathHarvestDamage: 112,
  deathHarvestHealPerHit: 3,
} as const;

export const RARITY_CONFIG: Record<
  RarityId,
  {
    label: string;
    color: string;
    border: string;
    bg: string;
    chance: number;
    multiplier: number;
  }
> = {
  common: {
    label: '일반',
    color: '#b4adc2',
    border: 'rgba(180, 173, 194, 0.38)',
    bg: 'rgba(36, 29, 44, 0.9)',
    chance: 0.56,
    multiplier: 1.0,
  },
  rare: {
    label: '희귀',
    color: '#60a5fa',
    border: 'rgba(96, 165, 250, 0.58)',
    bg: 'rgba(20, 32, 54, 0.92)',
    chance: 0.28,
    multiplier: 1.45,
  },
  epic: {
    label: '영웅',
    color: '#c084fc',
    border: 'rgba(192, 132, 252, 0.65)',
    bg: 'rgba(39, 21, 58, 0.92)',
    chance: 0.12,
    multiplier: 2.0,
  },
  legendary: {
    label: '전설',
    color: '#fbbf24',
    border: 'rgba(251, 191, 36, 0.78)',
    bg: 'rgba(54, 34, 18, 0.92)',
    chance: 0.04,
    multiplier: 2.85,
  },
  mythic: {
    label: '신화',
    color: '#fb7185',
    border: 'rgba(251, 113, 133, 0.88)',
    bg: 'rgba(68, 16, 36, 0.95)',
    chance: 0.008,
    multiplier: 4.1,
  },
};

export interface MetaUpgradeDef {
  key: MetaUpgradeKey;
  label: string;
  desc: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  perLevelLabel: string;
}

export const META_UPGRADE_DEFS: MetaUpgradeDef[] = [
  {
    key: 'attackPower',
    label: '기본 공격력 강화',
    desc: 'BLOOD SCYTHE 및 모든 공격의 기본 피해량 증가',
    maxLevel: 10,
    baseCost: 20,
    costStep: 18,
    perLevelLabel: '+4 공격력',
  },
  {
    key: 'maxHp',
    label: '최대 체력 강화',
    desc: '전투 시작 시 최대 체력 증가',
    maxLevel: 10,
    baseCost: 20,
    costStep: 16,
    perLevelLabel: '+18 HP',
  },
  {
    key: 'moveSpeed',
    label: '이동 속도 강화',
    desc: '전장 기동력과 회피 유연성 향상',
    maxLevel: 10,
    baseCost: 22,
    costStep: 20,
    perLevelLabel: '+4% 이동 속도',
  },
  {
    key: 'attackSpeed',
    label: '공격 속도 강화',
    desc: '낫을 휘두르는 간격 단축',
    maxLevel: 10,
    baseCost: 24,
    costStep: 22,
    perLevelLabel: '+5% 공격 속도',
  },
  {
    key: 'critChance',
    label: '치명타 확률 강화',
    desc: '1.75배 치명타 피해 발동 확률 증가',
    maxLevel: 10,
    baseCost: 26,
    costStep: 24,
    perLevelLabel: '+3% 치명타',
  },
];

export interface MonsterSpec {
  kind: MonsterKind;
  name: string;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  xpValue: number;
  soulValue: number;
  knockResist: number;
}

export const MONSTER_SPECS: Record<MonsterKind, MonsterSpec> = {
  shadow: {
    kind: 'shadow',
    name: 'SHADOW',
    hp: 64,
    speed: 102,
    damage: 10,
    radius: 20,
    xpValue: 22,
    soulValue: 3,
    knockResist: 0.15,
  },
  hunter: {
    kind: 'hunter',
    name: 'HUNTER',
    hp: 42,
    speed: 158,
    damage: 13,
    radius: 17,
    xpValue: 28,
    soulValue: 4,
    knockResist: 0.05,
  },
  tank: {
    kind: 'tank',
    name: 'TANK',
    hp: 190,
    speed: 64,
    damage: 22,
    radius: 29,
    xpValue: 54,
    soulValue: 10,
    knockResist: 0.72,
  },
  exploder: {
    kind: 'exploder',
    name: 'EXPLODER',
    hp: 48,
    speed: 124,
    damage: 26,
    radius: 21,
    xpValue: 34,
    soulValue: 6,
    knockResist: 0.1,
  },
};

export const DEFAULT_SETTINGS: GameSettings = {
  language: 'ko',
  masterVolume: 75,
  bgmVolume: 48,
  sfxVolume: 82,
  bgmEnabled: true,
  sfxEnabled: true,
  screenShake: true,
  showMinimap: true,
  pixelCrisp: true,
  autoAttack: false,
  showDamageNumbers: true,
};

export const COLLECTION_SPRITES: CollectionSpriteItem[] = [
  {
    id: 'hero',
    title: '공식 스탠딩',
    category: 'portrait',
    src: REI_SPRITES.hero,
    description: '은백색 장발, 붉은 리본, 오버핏 블랙 후드와 플랫폼 부츠를 갖춘 REI의 기본 디자인.',
  },
  {
    id: 'chin',
    title: '고민 / 대기',
    category: 'portrait',
    src: REI_SPRITES.chin,
    description: '붉은 달이 뜬 폐허에서 잠시 숨을 고르는 바스트샷.',
  },
  {
    id: 'expr_neutral',
    title: '냉정',
    category: 'expression',
    src: REI_EXPRESSIONS.neutral,
    description: '전투 전 흔들림 없는 기본 시선.',
  },
  {
    id: 'expr_angry',
    title: '격노',
    category: 'expression',
    src: REI_EXPRESSIONS.angry,
    description: '피해를 입거나 적과 대치할 때 드러나는 표정.',
  },
  {
    id: 'expr_happy',
    title: '미소',
    category: 'expression',
    src: REI_EXPRESSIONS.happy,
    description: '레벨업 또는 성물 획득 시의 희귀한 표정.',
  },
  {
    id: 'expr_surprised',
    title: '경계',
    category: 'expression',
    src: REI_EXPRESSIONS.surprised,
    description: '예상치 못한 기습에 반응하는 순간.',
  },
  {
    id: 'expr_sleepy',
    title: '나른함',
    category: 'expression',
    src: REI_EXPRESSIONS.sleepy,
    description: '전투의 긴장이 풀린 휴식 상태.',
  },
  {
    id: 'turn_front',
    title: '삼면도 · 정면',
    category: 'turnaround',
    src: REI_SPRITES.idleFront,
    description: '의상과 부츠 버클의 정면 대칭 기준.',
  },
  {
    id: 'turn_side',
    title: '삼면도 · 측면',
    category: 'turnaround',
    src: REI_SPRITES.idleSide,
    description: '이동 방향과 리본 실루엣의 측면 기준.',
  },
  {
    id: 'turn_back',
    title: '삼면도 · 후면',
    category: 'turnaround',
    src: REI_SPRITES.idleBack,
    description: '긴 은백색 머리카락과 붉은 리본 매듭 디테일.',
  },
  {
    id: 'walk_1',
    title: '이동 프레임 A',
    category: 'action',
    src: REI_SPRITES.walk1,
    description: '쿼터뷰 이동 시 사용하는 첫 번째 보폭 프레임.',
  },
  {
    id: 'walk_2',
    title: '이동 프레임 B',
    category: 'action',
    src: REI_SPRITES.walk2,
    description: '쿼터뷰 이동 시 사용하는 두 번째 보폭 프레임.',
  },
  {
    id: 'alert',
    title: '회피 / 도약',
    category: 'action',
    src: REI_SPRITES.alert,
    description: '그림자 회피 및 기습 반응 시 사용하는 모션.',
  },
  {
    id: 'magic',
    title: '월식 해방',
    category: 'action',
    src: REI_SPRITES.magic,
    description: 'DEATH HARVEST 및 BLOOD STORM 발동 시 드러나는 특수 포즈.',
  },
  {
    id: 'sit',
    title: '휴식',
    category: 'action',
    src: REI_SPRITES.sit,
    description: '고요한 달빛 아래 몸을 웅크린 대기 모션.',
  },
];

export const ZONE_NAME = 'DEAD CITY';

export const COSTUMES: CostumeDef[] = [
  {
    id: 'default',
    name: '기본 사신',
    englishName: 'REAPER DEFAULT',
    price: 0,
    rarity: 'common',
    description: '오버핏 블랙 후드와 붉은 리본을 두른 REI의 상징적인 기본 복장.',
    accentColor: '#b51f38',
    sprites: {
      hero: REI_SPRITES.hero,
      neutral: REI_EXPRESSIONS.neutral,
      angry: REI_EXPRESSIONS.angry,
      happy: REI_EXPRESSIONS.happy,
      surprised: REI_EXPRESSIONS.surprised,
      idleFront: REI_SPRITES.idleFront,
      walk1: REI_SPRITES.walk1,
      walk2: REI_SPRITES.walk2,
      alert: REI_SPRITES.alert,
      magic: REI_SPRITES.magic,
      sit: REI_SPRITES.sit,
    },
  },
  {
    id: 'midnight_maid',
    name: '한밤의 메이드',
    englishName: 'MIDNIGHT MAID',
    price: 180,
    rarity: 'rare',
    description: '칠흑의 레이스와 순백의 프릴이 어우러진 고딕 메이드 코스튬.',
    accentColor: '#94a3b8',
    sprites: {
      hero: '/assets/costumes/midnight_maid/hero_standing.png',
      neutral: '/assets/costumes/midnight_maid/expr_neutral.png',
      angry: '/assets/costumes/midnight_maid/expr_angry.png',
      happy: '/assets/costumes/midnight_maid/expr_happy.png',
      surprised: '/assets/costumes/midnight_maid/expr_surprised.png',
      idleFront: '/assets/costumes/midnight_maid/turn_front.png',
      walk1: '/assets/costumes/midnight_maid/walk_1.png',
      walk2: '/assets/costumes/midnight_maid/walk_2.png',
      alert: '/assets/costumes/midnight_maid/jump_alert.png',
      magic: '/assets/costumes/midnight_maid/magic_aura.png',
      sit: '/assets/costumes/midnight_maid/sit_sad.png',
    },
  },
  {
    id: 'shadow_hunter',
    name: '그림자 사냥꾼',
    englishName: 'SHADOW HUNTER',
    price: 280,
    rarity: 'rare',
    description: '고양이 귀 헤드드레스와 방울 꼬리를 두른 날렵한 밤의 추적자 복장.',
    accentColor: '#a78bfa',
    sprites: {
      hero: '/assets/costumes/shadow_hunter/hero_standing.png',
      neutral: '/assets/costumes/shadow_hunter/expr_neutral.png',
      angry: '/assets/costumes/shadow_hunter/expr_angry.png',
      happy: '/assets/costumes/shadow_hunter/expr_happy.png',
      surprised: '/assets/costumes/shadow_hunter/expr_surprised.png',
      idleFront: '/assets/costumes/shadow_hunter/turn_front.png',
      walk1: '/assets/costumes/shadow_hunter/walk_1.png',
      walk2: '/assets/costumes/shadow_hunter/walk_2.png',
      alert: '/assets/costumes/shadow_hunter/jump_alert.png',
      magic: '/assets/costumes/shadow_hunter/magic_aura.png',
      sit: '/assets/costumes/shadow_hunter/sit_sad.png',
    },
  },
  {
    id: 'white_wraith',
    name: '백색의 망령',
    englishName: 'WHITE WRAITH',
    price: 420,
    rarity: 'epic',
    description: '빛바랜 천사의 날개와 부서진 헤일로를 지닌 순백의 망령 예복.',
    accentColor: '#e2e8f0',
    sprites: {
      hero: '/assets/costumes/white_wraith/hero_standing.png',
      neutral: '/assets/costumes/white_wraith/expr_neutral.png',
      angry: '/assets/costumes/white_wraith/expr_angry.png',
      happy: '/assets/costumes/white_wraith/expr_happy.png',
      surprised: '/assets/costumes/white_wraith/expr_surprised.png',
      idleFront: '/assets/costumes/white_wraith/turn_front.png',
      walk1: '/assets/costumes/white_wraith/walk_1.png',
      walk2: '/assets/costumes/white_wraith/walk_2.png',
      alert: '/assets/costumes/white_wraith/jump_alert.png',
      magic: '/assets/costumes/white_wraith/magic_aura.png',
      sit: '/assets/costumes/white_wraith/sit_sad.png',
    },
  },
  {
    id: 'abyss_empress',
    name: '심연의 여제',
    englishName: 'ABYSS EMPRESS',
    price: 560,
    rarity: 'epic',
    description: '흑요석 뿔과 박쥐 날개, 심연의 꼬리를 휘두르는 군림자의 예장.',
    accentColor: '#c084fc',
    sprites: {
      hero: '/assets/costumes/abyss_empress/hero_standing.png',
      neutral: '/assets/costumes/abyss_empress/expr_neutral.png',
      angry: '/assets/costumes/abyss_empress/expr_angry.png',
      happy: '/assets/costumes/abyss_empress/expr_happy.png',
      surprised: '/assets/costumes/abyss_empress/expr_surprised.png',
      idleFront: '/assets/costumes/abyss_empress/turn_front.png',
      walk1: '/assets/costumes/abyss_empress/walk_1.png',
      walk2: '/assets/costumes/abyss_empress/walk_2.png',
      alert: '/assets/costumes/abyss_empress/jump_alert.png',
      magic: '/assets/costumes/abyss_empress/magic_aura.png',
      sit: '/assets/costumes/abyss_empress/sit_sad.png',
    },
  },
  {
    id: 'blood_queen',
    name: '피의 여왕',
    englishName: 'BLOOD QUEEN',
    price: 750,
    rarity: 'legendary',
    description: '붉은 박쥐 망토와 밤의 월광을 걸친 혈족의 여왕 정복.',
    accentColor: '#fb7185',
    sprites: {
      hero: '/assets/costumes/blood_queen/hero_standing.png',
      neutral: '/assets/costumes/blood_queen/expr_neutral.png',
      angry: '/assets/costumes/blood_queen/expr_angry.png',
      happy: '/assets/costumes/blood_queen/expr_happy.png',
      surprised: '/assets/costumes/blood_queen/expr_surprised.png',
      idleFront: '/assets/costumes/blood_queen/turn_front.png',
      walk1: '/assets/costumes/blood_queen/walk_1.png',
      walk2: '/assets/costumes/blood_queen/walk_2.png',
      alert: '/assets/costumes/blood_queen/jump_alert.png',
      magic: '/assets/costumes/blood_queen/magic_aura.png',
      sit: '/assets/costumes/blood_queen/sit_sad.png',
    },
  },
];

export function getCostumeDef(id: CostumeId | undefined): CostumeDef {
  return COSTUMES.find((c) => c.id === id) ?? COSTUMES[0];
}

export const PLAYER_STAT_DEFS: PlayerStatDef[] = [
  { key: 'attackPower', label: '공격력', shortDesc: '기본 낫과 모든 스킬 피해 상승', maxRank: 25, perRankLabel: '+3' },
  { key: 'attackSpeed', label: '공격 속도', shortDesc: '낫 휘두르기 간격 단축', maxRank: 20, perRankLabel: '+4%' },
  { key: 'critChance', label: '치명타 확률', shortDesc: '치명타 발동 확률 증가', maxRank: 20, perRankLabel: '+2%' },
  { key: 'critDamage', label: '치명타 피해량', shortDesc: '치명타 피해 배율 증가', maxRank: 20, perRankLabel: '+8%' },
  { key: 'maxHp', label: '최대 체력', shortDesc: '최대 생명력 상한 증가', maxRank: 25, perRankLabel: '+16 HP' },
  { key: 'defense', label: '방어력', shortDesc: '받는 모든 피해 감소', maxRank: 25, perRankLabel: '+2 DEF' },
  { key: 'hpRegen', label: '체력 회복', shortDesc: '전투 중 매초 체력 자동 회복', maxRank: 20, perRankLabel: '+0.6/s' },
  { key: 'moveSpeed', label: '이동 속도', shortDesc: '캐릭터 이동 속도 향상', maxRank: 20, perRankLabel: '+2.5%' },
  { key: 'dashDistance', label: '회피 거리', shortDesc: 'SPACE 대시 이동 거리 증가', maxRank: 15, perRankLabel: '+6%' },
  { key: 'skillDamage', label: '스킬 피해량', shortDesc: 'Q · E · R 스킬 위력 강화', maxRank: 25, perRankLabel: '+6%' },
];

export const SKILL_BRANCH_META: Record<
  SkillBranchId,
  { label: string; english: string; color: string; bg: string; border: string; desc: string }
> = {
  blood: {
    label: '혈의 계열',
    english: 'BLOOD',
    color: '#fb7185',
    bg: 'rgba(136, 19, 55, 0.24)',
    border: 'rgba(251, 113, 133, 0.45)',
    desc: '흡혈과 출혈, 선혈 폭발로 전장을 지배하는 공격 계열',
  },
  shadow: {
    label: '그림자의 계열',
    english: 'SHADOW',
    color: '#c4b5fd',
    bg: 'rgba(76, 29, 149, 0.26)',
    border: 'rgba(196, 181, 253, 0.42)',
    desc: '기동력과 회피, 잔영 기습을 극대화하는 암살 계열',
  },
  reaper: {
    label: '사신의 계열',
    english: 'REAPER',
    color: '#fcd34d',
    bg: 'rgba(120, 53, 15, 0.24)',
    border: 'rgba(252, 211, 77, 0.42)',
    desc: '거대한 낫과 영혼 수확, 처형 일격을 강화하는 정통 계열',
  },
  abyss: {
    label: '심연의 계열',
    english: 'ABYSS',
    color: '#67e8f9',
    bg: 'rgba(21, 94, 117, 0.24)',
    border: 'rgba(103, 232, 249, 0.4)',
    desc: '다중 투사체와 부식 장막, 보스 파쇄에 특화된 심연 계열',
  },
};

export const SKILL_TREE_DEFS: SkillTreeNodeDef[] = [
  // BLOOD (5)
  { id: 'blood_1', branch: 'blood', tier: 1, prereqId: null, maxRank: 3, name: '혈의 갈증', description: '몬스터를 처치할 때마다 체력을 흡수합니다.', effectPerRank: '처치 시 HP +2' },
  { id: 'blood_2', branch: 'blood', tier: 2, prereqId: 'blood_1', maxRank: 3, name: '출혈의 낫', description: '기본 공격에 적을 지속적으로 베는 출혈 피해를 더합니다.', effectPerRank: '출혈 DPS +8' },
  { id: 'blood_3', branch: 'blood', tier: 3, prereqId: 'blood_2', maxRank: 3, name: '선혈 폭발', description: '적 처치 시 주변 적에게 핏빛 폭발 피해를 입힙니다.', effectPerRank: '폭발 피해 +24' },
  { id: 'blood_4', branch: 'blood', tier: 4, prereqId: 'blood_3', maxRank: 3, name: '핏빛 공명', description: 'BLOOD SHOT(Q)의 에너지 위력을 증폭시킵니다.', effectPerRank: 'Q 피해 +22%' },
  { id: 'blood_5', branch: 'blood', tier: 5, prereqId: 'blood_4', maxRank: 2, name: '진홍의 폭주', description: '체력이 50% 이하일 때 공격력이 크게 상승합니다.', effectPerRank: '저체력 공격력 +25%' },

  // SHADOW (5)
  { id: 'shadow_1', branch: 'shadow', tier: 1, prereqId: null, maxRank: 3, name: '암영 보법', description: '어둠에 스며들어 이동 속도가 상승합니다.', effectPerRank: '이동 속도 +6%' },
  { id: 'shadow_2', branch: 'shadow', tier: 2, prereqId: 'shadow_1', maxRank: 3, name: '환영 도약', description: '회피(SPACE) 쿨다운을 단축합니다.', effectPerRank: '회피 쿨다운 -8%' },
  { id: 'shadow_3', branch: 'shadow', tier: 3, prereqId: 'shadow_2', maxRank: 3, name: '그림자 장막', description: '회피 후 무적 유지 시간이 길어집니다.', effectPerRank: '무적 시간 +0.10초' },
  { id: 'shadow_4', branch: 'shadow', tier: 4, prereqId: 'shadow_3', maxRank: 3, name: '기습의 칼날', description: '회피 직후 공격 시 치명타 확률이 크게 상승합니다.', effectPerRank: '기습 치명타 +15%' },
  { id: 'shadow_5', branch: 'shadow', tier: 5, prereqId: 'shadow_4', maxRank: 2, name: '칠흑의 잔영', description: '회피 시작 지점의 잔영이 주변 적을 베어냅니다.', effectPerRank: '잔영 피해 +45' },

  // REAPER (5)
  { id: 'reaper_1', branch: 'reaper', tier: 1, prereqId: null, maxRank: 3, name: '사신의 낫날', description: 'BLOOD SCYTHE의 기본 공격 사거리가 넓어집니다.', effectPerRank: '사거리 +16px' },
  { id: 'reaper_2', branch: 'reaper', tier: 2, prereqId: 'reaper_1', maxRank: 3, name: '폭풍의 칼날', description: 'BLOOD STORM(E)의 회전 낫 개수와 위력을 높입니다.', effectPerRank: '낫 +1 / 피해 +12%' },
  { id: 'reaper_3', branch: 'reaper', tier: 3, prereqId: 'reaper_2', maxRank: 3, name: '영혼 수확자', description: '전투에서 획득하는 SOUL 재화가 증가합니다.', effectPerRank: 'SOUL +15%' },
  { id: 'reaper_4', branch: 'reaper', tier: 4, prereqId: 'reaper_3', maxRank: 3, name: '사형 선고', description: '체력이 35% 이하인 적에게 강력한 처형 피해를 가합니다.', effectPerRank: '처형 피해 +20%' },
  { id: 'reaper_5', branch: 'reaper', tier: 5, prereqId: 'reaper_4', maxRank: 2, name: '대수확', description: 'DEATH HARVEST(R)의 쿨다운을 줄이고 범위를 확장합니다.', effectPerRank: '쿨 -12% / 범위 +15%' },

  // ABYSS (5)
  { id: 'abyss_1', branch: 'abyss', tier: 1, prereqId: null, maxRank: 3, name: '심연의 외피', description: '어둠의 가호로 방어력이 영구 상승합니다.', effectPerRank: '방어력 +4' },
  { id: 'abyss_2', branch: 'abyss', tier: 2, prereqId: 'abyss_1', maxRank: 3, name: '공허의 탄환', description: 'BLOOD SHOT(Q) 발사 시 추가 투사체를 부채꼴로 날립니다.', effectPerRank: '투사체 +1' },
  { id: 'abyss_3', branch: 'abyss', tier: 3, prereqId: 'abyss_2', maxRank: 3, name: '부식의 장막', description: 'REI 주변의 적에게 매초 심연의 지속 피해를 줍니다.', effectPerRank: '장막 DPS +14' },
  { id: 'abyss_4', branch: 'abyss', tier: 4, prereqId: 'abyss_3', maxRank: 3, name: '심연의 탐식', description: '모든 경험치 구슬의 획득량을 높입니다.', effectPerRank: '경험치 +12%' },
  { id: 'abyss_5', branch: 'abyss', tier: 5, prereqId: 'abyss_4', maxRank: 2, name: '군주의 낙인', description: '보스 몬스터에게 가하는 모든 피해가 대폭 상승합니다.', effectPerRank: '보스 피해 +22%' },
];

export const SELL_PRICES_BY_RARITY: Record<RarityId, number> = {
  common: 12,
  rare: 32,
  epic: 78,
  legendary: 185,
  mythic: 420,
};

export const SHOP_OFFERS: ShopOffer[] = [
  {
    id: 'offer_mystery_any',
    title: '혈월의 성유물 상자',
    subtitle: '무작위 장비 1종 획득 (희귀 이상 확률 상승)',
    cost: 48,
    kind: 'mystery_box',
    guaranteedMinRarity: 'common',
    accentColor: '#c084fc',
  },
  {
    id: 'offer_mystery_epic',
    title: '심연의 보물함',
    subtitle: '영웅 등급 이상 장비 확정 지급',
    cost: 165,
    kind: 'mystery_box',
    guaranteedMinRarity: 'epic',
    accentColor: '#fbbf24',
  },
  {
    id: 'offer_scythe_rare',
    title: 'BLOOD SCYTHE',
    subtitle: '희귀 등급 무기 · 공격력 대폭 상승',
    cost: 85,
    kind: 'equipment',
    templateId: 'blood_scythe',
    rarity: 'rare',
    accentColor: '#60a5fa',
  },
  {
    id: 'offer_ring_rare',
    title: 'CRIMSON RING',
    subtitle: '희귀 등급 반지 · 치명타 확률 상승',
    cost: 80,
    kind: 'equipment',
    templateId: 'crimson_ring',
    rarity: 'rare',
    accentColor: '#60a5fa',
  },
  {
    id: 'offer_necklace_epic',
    title: 'DARK NECKLACE',
    subtitle: '영웅 등급 목걸이 · 최대 체력 대폭 상승',
    cost: 155,
    kind: 'equipment',
    templateId: 'dark_necklace',
    rarity: 'epic',
    accentColor: '#c084fc',
  },
  {
    id: 'offer_charm_epic',
    title: 'SOUL CHARM',
    subtitle: '영웅 등급 부적 · 경험치 획득량 대폭 상승',
    cost: 145,
    kind: 'equipment',
    templateId: 'soul_charm',
    rarity: 'epic',
    accentColor: '#c084fc',
  },
];

