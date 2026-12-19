import {
  COMBAT_BALANCE,
  getCostumeDef,
  INITIAL_SKILLS,
  MONSTER_SPECS,
  PALETTE,
  RARITY_CONFIG,
  STAGES,
  WORLD,
} from './constants';
import { BgmMood, getBgmMoodForStage, playGameSound } from './audio';
import {
  applyUpgradeCard,
  computeEffectiveStats,
  createEmptyRunUpgrades,
  getXpRequiredForLevel,
  rollBossDrop,
  rollEquipmentDrop,
  rollEquipmentDropWithMinRarity,
  rollLevelUpCards,
} from './progression';
import {
  DIFFICULTY_CONFIG,
  getMonstersForStage,
  getStageByIndex,
} from './worldData';
import {
  Afterimage,
  BloodOrb,
  BossEntity,
  ComputedStats,
  DifficultyId,
  DyingEnemyEffect,
  EnemyEntity,
  EnemyProjectile,
  EquipmentItem,
  FloatingNumber,
  GameSettings,
  HUDState,
  MetaProgress,
  MonsterKind,
  Particle,
  PillarObstacle,
  PlayerState,
  ProjectileEntity,
  RunUpgrades,
  SaveSnapshot,
  ShockwaveEffect,
  SkillId,
  SkillSlotState,
  SlashEffect,
  StageClearSummary,
  StageConfig,
  StormState,
  TelegraphZone,
  TorchProp,
  UpgradeCardOption,
  WorldEventProp,
} from './types';

interface EngineCallbacks {
  onHudUpdate: (hud: HUDState) => void;
  onPauseRequest: () => void;
  onLevelUp: (newLevel: number, options: UpgradeCardOption[]) => void;
  onSoulEarned: (amount: number) => void;
  onEquipmentDropped: (item: EquipmentItem) => void;
  onStageClear: (summary: StageClearSummary) => void;
  onGameOver: (finalHud: HUDState) => void;
  onMonsterSeen?: (monsterId: string) => void;
  onMonsterKilled?: (monsterId: string) => void;
  onBossSeen?: (bossKind: string) => void;
  onBossKilled?: (bossKind: string) => void;
}

interface AmbientEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

type DrawEntryKind =
  | 'pillar'
  | 'torch'
  | 'event'
  | 'orb'
  | 'dying'
  | 'enemy'
  | 'boss'
  | 'afterimage'
  | 'player';

interface DrawEntry {
  y: number;
  kind: DrawEntryKind;
  ref: unknown;
}

// Persistent module-level caches prevent duplicate image decoding and gradient churn across runs/restarts
const SHARED_SPRITE_CACHE = new Map<string, HTMLImageElement>();
const SHARED_GLOW_CACHE = new Map<string, HTMLCanvasElement>();

function getOrLoadSprite(src: string, onLoad?: () => void): HTMLImageElement {
  const existing = SHARED_SPRITE_CACHE.get(src);
  if (existing) {
    if (existing.complete) {
      if (onLoad) queueMicrotask(onLoad);
    } else if (onLoad) {
      existing.addEventListener('load', onLoad, { once: true });
      existing.addEventListener('error', onLoad, { once: true });
    }
    return existing;
  }
  const img = new Image();
  img.decoding = 'async';
  if (onLoad) {
    img.addEventListener('load', onLoad, { once: true });
    img.addEventListener('error', onLoad, { once: true });
  }
  img.src = src;
  SHARED_SPRITE_CACHE.set(src, img);
  return img;
}

function getRadialGlowSprite(key: string, size: number, stops: Array<[number, string]>): HTMLCanvasElement | null {
  const cached = SHARED_GLOW_CACHE.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  if (!gctx) return null;
  const half = size / 2;
  const grad = gctx.createRadialGradient(half, half, 1, half, half, half);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);
  if (SHARED_GLOW_CACHE.size > 48) {
    const firstKey = SHARED_GLOW_CACHE.keys().next().value;
    if (firstKey !== undefined) SHARED_GLOW_CACHE.delete(firstKey);
  }
  SHARED_GLOW_CACHE.set(key, c);
  return c;
}

export class BloodReaperEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;

  private callbacks: EngineCallbacks;
  private settings: GameSettings;
  private meta: MetaProgress;
  private runUpgrades: RunUpgrades = createEmptyRunUpgrades();
  private cachedStats: ComputedStats;
  private pendingLevels = 0;

  private stageIndex = 1; // 1..15
  private difficulty: DifficultyId = 'normal';
  private stageTime = 0;
  private storyTimer = 0;
  private bossWarningTimer = 0;
  private bossSpawned = false;
  private boss: BossEntity | null = null;
  private bossDyingBurstAccum = 0;
  private powerBuffTimer = 0;
  private worldEvents: WorldEventProp[] = [];
  private nextEventId = 1;
  private seenMonstersInRun = new Set<string>();
  private floorCache: HTMLCanvasElement | null = null;
  private floorCacheStage = -1;
  private cachedSkyGrad: CanvasGradient | null = null;
  private cachedSkyKey = '';
  private cachedVigGrad: CanvasGradient | null = null;
  private cachedVigKey = '';
  private resizeObserver: ResizeObserver | null = null;
  private drawQueue: DrawEntry[] = [];
  private drawQueueLen = 0;

  private rafId: number | null = null;
  private lastTime = 0;
  private hudEmitAccum = 0;
  private running = false;
  private destroyed = false;
  private worldTime = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private playerHitVignette = 0;
  private gameOverTriggered = false;
  private stageClearTriggered = false;
  private lastDropNotice: string | null = null;
  private lastDropTimer = 0;

  private width = 1280;
  private height = 720;
  private cameraX = WORLD.width / 2;
  private cameraY = WORLD.height / 2;
  private mouseX = 640;
  private mouseY = 360;
  private mouseDown = false;

  private keys = new Set<string>();
  private sprites: Record<string, HTMLImageElement> = {};
  private fallbackSprites: Record<string, HTMLImageElement> = {};
  private spritesLoaded = false;
  private loadedCostumeId = '';
  private postDashCritTimer = 0;
  private bleedTimers = new Map<number, number>();
  private bleedTickAccum = 0;
  private auraTickAccum = 0;

  private player!: PlayerState;
  private skills: SkillSlotState[] = [];
  private storm: StormState = {
    activeTimer: 0,
    angle: 0,
    bladeCount: 3,
    orbitRadius: COMBAT_BALANCE.bloodStormOrbitRadius,
    damage: COMBAT_BALANCE.bloodStormDamage,
  };
  private pillars: PillarObstacle[] = [];
  private torches: TorchProp[] = [];
  private enemies: EnemyEntity[] = [];
  private dyingEnemies: DyingEnemyEffect[] = [];
  private telegraphs: TelegraphZone[] = [];
  private enemyProjectiles: EnemyProjectile[] = [];
  private projectiles: ProjectileEntity[] = [];
  private orbs: BloodOrb[] = [];
  private slashes: SlashEffect[] = [];
  private shockwaves: ShockwaveEffect[] = [];
  private particles: Particle[] = [];
  private afterimages: Afterimage[] = [];
  private floatingNumbers: FloatingNumber[] = [];
  private embers: AmbientEmber[] = [];

  private nextEnemyId = 1;
  private nextProjectileId = 1;
  private nextOrbId = 1;
  private nextTelegraphId = 1;
  private spawnTimer = 0;
  private statusHint = 'WASD 이동 · 좌클릭 낫 공격 · Q/E/R 스킬 · SPACE 회피';

  constructor(
    canvas: HTMLCanvasElement,
    settings: GameSettings,
    meta: MetaProgress,
    callbacks: EngineCallbacks,
    initialSave?: SaveSnapshot | null,
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false }) ?? canvas.getContext('2d');
    if (!context) throw new Error('2D Canvas context not available');
    this.ctx = context;
    this.settings = { ...settings };
    this.meta = meta;
    this.callbacks = callbacks;
    this.cachedStats = computeEffectiveStats(this.meta, this.runUpgrades, 1);

    this.preloadSprites();
    this.initAmbientEmbers();
    this.resize();
    this.resetRun(initialSave ?? null);
    this.bindEvents();
  }

  private refreshStats(): ComputedStats {
    this.cachedStats = computeEffectiveStats(
      this.meta,
      this.runUpgrades,
      this.player ? this.player.level : 1,
    );
    return this.cachedStats;
  }

  private getStage(): StageConfig {
    return getStageByIndex(this.stageIndex);
  }

  private getDifficulty() {
    return DIFFICULTY_CONFIG[this.difficulty] ?? DIFFICULTY_CONFIG.normal;
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
    this.minimapCtx = canvas ? canvas.getContext('2d') : null;
  }

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next };
  }

  public updateMeta(nextMeta: MetaProgress): void {
    const prevStats = this.cachedStats;
    const prevCostume = this.meta.equippedCostume;
    this.meta = nextMeta;
    if (nextMeta.equippedCostume !== prevCostume) {
      this.preloadSprites();
    }
    const nextStats = this.refreshStats();
    const hpDiff = nextStats.maxHp - prevStats.maxHp;
    this.player.maxHp = nextStats.maxHp;
    if (hpDiff > 0) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + hpDiff);
    } else {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp);
    }
    this.player.speed = nextStats.moveSpeed;
    this.storm.bladeCount = 3 + nextStats.stormExtraBlades;
    this.syncDashCooldown();
    this.emitHud();
  }

  public getComputedStats(): ComputedStats {
    return this.cachedStats;
  }

  public summonBossNow(): void {
    if (this.bossSpawned || this.stageClearTriggered || this.gameOverTriggered) return;
    this.stageTime = this.getStage().waveDuration;
    this.spawnBoss();
    this.emitHud();
  }

  public getBgmMood(): BgmMood {
    if (this.boss && this.boss.dyingTimer <= 0) return 'boss';
    const stage = this.getStage();
    return getBgmMoodForStage(stage.act, stage.biome);
  }

  public startStage(stageIndex: number, difficulty?: DifficultyId): void {
    this.stageIndex = Math.max(1, Math.min(STAGES.length, Math.round(stageIndex)));
    this.difficulty = difficulty ?? this.meta.selectedDifficulty ?? 'normal';
    this.gameOverTriggered = false;
    this.stageClearTriggered = false;
    this.playerHitVignette = 0;
    this.shakeTimer = 0;
    this.spawnTimer = 0;
    this.pendingLevels = 0;
    this.powerBuffTimer = 0;
    this.lastDropNotice = null;
    this.lastDropTimer = 0;
    this.stageTime = 0;
    this.storyTimer = 4.6;
    this.bossWarningTimer = 0;
    this.bossSpawned = false;
    this.boss = null;
    this.bossDyingBurstAccum = 0;
    this.floorCacheStage = -1;
    this.cachedSkyKey = '';
    this.seenMonstersInRun.clear();
    this.bleedTimers.clear();
    this.bleedTickAccum = 0;
    this.auraTickAccum = 0;
    this.postDashCritTimer = 0;

    this.runUpgrades = createEmptyRunUpgrades();
    this.player.level = 1;
    const computed = this.refreshStats();

    this.buildArena();
    this.spawnWorldEvents();

    this.player.x = WORLD.width / 2;
    this.player.y = WORLD.height / 2 + 50;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.maxHp = computed.maxHp;
    this.player.hp = computed.maxHp;
    this.player.xp = 0;
    this.player.xpToNext = getXpRequiredForLevel(1);
    this.player.level = 1;
    this.player.kills = 0;
    this.player.runSouls = 0;
    this.player.survivalTime = 0;
    this.player.speed = computed.moveSpeed;
    this.player.invulnTimer = 0.5;
    this.player.deathAnimTimer = 0;
    this.player.hitFlash = 0;
    this.player.hitRecoilTimer = 0;
    this.player.expression = 'neutral';
    this.syncDashCooldown();

    this.cameraX = this.player.x;
    this.cameraY = this.player.y;
    this.enemies = [];
    this.dyingEnemies = [];
    this.telegraphs = [];
    this.enemyProjectiles = [];
    this.projectiles = [];
    this.orbs = [];
    this.slashes = [];
    this.shockwaves = [];
    this.particles = [];
    this.afterimages = [];
    this.floatingNumbers = [];

    this.spawnMonster();
    this.spawnMonster();
    this.spawnMonster();
    this.spawnMonster();

    this.emitHud();
  }

  public advanceToNextStage(): void {
    if (this.stageIndex >= STAGES.length) {
      this.startStage(1, this.difficulty);
      return;
    }
    this.stageIndex += 1;
    this.stageTime = 0;
    this.storyTimer = 4.6;
    this.bossWarningTimer = 0;
    this.bossSpawned = false;
    this.boss = null;
    this.bossDyingBurstAccum = 0;
    this.stageClearTriggered = false;
    this.spawnTimer = 0;
    this.floorCacheStage = -1;
    this.cachedSkyKey = '';
    this.powerBuffTimer = 0;
    this.bleedTimers.clear();
    this.bleedTickAccum = 0;
    this.auraTickAccum = 0;
    this.postDashCritTimer = 0;

    this.buildArena();
    this.spawnWorldEvents();
    this.enemies = [];
    this.dyingEnemies = [];
    this.telegraphs = [];
    this.enemyProjectiles = [];
    this.projectiles = [];
    this.orbs = [];
    this.slashes = [];
    this.shockwaves = [];
    this.particles = [];
    this.afterimages = [];
    this.floatingNumbers = [];

    this.player.x = WORLD.width / 2;
    this.player.y = WORLD.height / 2 + 80;
    this.player.hp = this.player.maxHp;
    this.cameraX = this.player.x;
    this.cameraY = this.player.y;

    this.spawnMonster();
    this.spawnMonster();
    this.spawnMonster();

    this.emitHud();
  }

  public applyCardSelection(card: UpgradeCardOption): void {
    const prevMaxHp = this.player.maxHp;
    this.runUpgrades = applyUpgradeCard(this.runUpgrades, card);
    const nextStats = this.refreshStats();
    this.player.maxHp = nextStats.maxHp;
    if (nextStats.maxHp > prevMaxHp) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + (nextStats.maxHp - prevMaxHp));
    }
    this.player.speed = nextStats.moveSpeed;
    this.syncDashCooldown();

    this.playSfx('confirm');
    this.floatingNumbers.push({
      x: this.player.x,
      y: this.player.y - 78,
      text: card.valueLabel,
      color: RARITY_CONFIG[card.rarity].color,
      scale: 1.15,
      life: 1.0,
      maxLife: 1.0,
    });
    this.emitHud();

    if (this.pendingLevels > 0) {
      this.pendingLevels -= 1;
      this.callbacks.onLevelUp(this.player.level, rollLevelUpCards());
    }
  }

  private syncDashCooldown(): void {
    const stats = this.getComputedStats();
    const dashSlot = this.skills.find((s) => s.id === 'dash');
    const baseDash = INITIAL_SKILLS.find((s) => s.id === 'dash');
    if (dashSlot && baseDash) {
      dashSlot.cooldownMax = Number(
        (baseDash.cooldown * stats.dashCooldownMult).toFixed(2),
      );
      dashSlot.cooldownLeft = Math.min(dashSlot.cooldownLeft, dashSlot.cooldownMax);
    }
    const harvestSlot = this.skills.find((s) => s.id === 'harvest');
    const baseHarvest = INITIAL_SKILLS.find((s) => s.id === 'harvest');
    if (harvestSlot && baseHarvest) {
      harvestSlot.cooldownMax = Number(
        (baseHarvest.cooldown * stats.harvestCooldownMult).toFixed(2),
      );
      harvestSlot.cooldownLeft = Math.min(harvestSlot.cooldownLeft, harvestSlot.cooldownMax);
    }
  }

  public start(): void {
    if (this.running || this.destroyed) return;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.running = true;
    this.lastTime = performance.now();
    this.emitHud();
    const loop = (now: number) => {
      if (!this.running || this.destroyed) {
        this.rafId = null;
        return;
      }
      const rawDt = (now - this.lastTime) / 1000;
      const dt = Number.isFinite(rawDt) ? Math.max(0, Math.min(0.05, rawDt)) : 0;
      this.lastTime = now;
      try {
        this.update(dt);
      } catch (err) {
        console.error('BLOOD REAPER update error:', err);
      }
      try {
        this.render();
      } catch (err) {
        console.error('BLOOD REAPER render error:', err);
      }
      try {
        this.renderMinimap();
      } catch (err) {
        console.error('BLOOD REAPER minimap error:', err);
      }
      if (this.running && !this.destroyed) {
        this.rafId = requestAnimationFrame(loop);
      } else {
        this.rafId = null;
      }
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public pause(): void {
    this.running = false;
    this.mouseDown = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.keys.clear();
  }

  public destroy(): void {
    this.destroyed = true;
    this.pause();
    this.unbindEvents();
    this.floorCache = null;
    this.cachedSkyGrad = null;
    this.cachedVigGrad = null;
    this.drawQueue.length = 0;
    this.drawQueueLen = 0;
    this.bleedTimers.clear();
    this.seenMonstersInRun.clear();
    this.enemies.length = 0;
    this.projectiles.length = 0;
    this.enemyProjectiles.length = 0;
    this.particles.length = 0;
    this.slashes.length = 0;
    this.shockwaves.length = 0;
    this.orbs.length = 0;
    this.dyingEnemies.length = 0;
    this.afterimages.length = 0;
    this.floatingNumbers.length = 0;
  }

  private rollDamage(baseAmount: number, options?: { isBoss?: boolean; targetHpRatio?: number }): { damage: number; isCrit: boolean } {
    const stats = this.getComputedStats();
    const critChance = Math.min(
      0.98,
      stats.critChance + (this.postDashCritTimer > 0 ? stats.postDashCritBonus : 0),
    );
    const isCrit = Math.random() < critChance;
    let dmg = baseAmount;
    if (this.powerBuffTimer > 0) {
      dmg *= 1.35;
    }
    if (this.player && this.player.hp <= this.player.maxHp * 0.5 && stats.crimsonFrenzyBonus > 0) {
      dmg *= 1 + stats.crimsonFrenzyBonus;
    }
    if (options?.targetHpRatio !== undefined && options.targetHpRatio <= 0.35 && stats.executeBonusPct > 0) {
      dmg *= 1 + stats.executeBonusPct;
    }
    if (options?.isBoss && stats.bossDamageMult > 1) {
      dmg *= stats.bossDamageMult;
    }
    return {
      damage: Math.round(isCrit ? dmg * stats.critDamageMult : dmg),
      isCrit,
    };
  }

  public triggerBasicAttack(): void {
    if (!this.running || this.gameOverTriggered || this.stageClearTriggered || this.player.deathAnimTimer > 0) return;
    if (this.player.basicAttackCooldown > 0) return;

    const stats = this.getComputedStats();
    this.player.basicAttackCooldown = COMBAT_BALANCE.basicAttackCooldown / stats.attackSpeedMult;
    this.player.attackAnimTimer = Math.min(0.22, this.player.basicAttackCooldown * 0.72);
    this.player.attackSwingDir = this.player.attackSwingDir === 1 ? -1 : 1;
    this.player.attackAngle = this.player.aimAngle;
    this.player.expression = 'angry';
    this.player.expressionTimer = 0.5;

    const angle = this.player.aimAngle;
    const reach = COMBAT_BALANCE.basicAttackReach + stats.attackReachBonus;

    this.slashes.push({
      x: this.player.x + Math.cos(angle) * 20,
      y: this.player.y + Math.sin(angle) * 14,
      angle,
      swingDir: this.player.attackSwingDir,
      radius: reach,
      life: 0.22,
      maxLife: 0.22,
    });

    this.playSfx('slash');
    const hitCount = this.damageTargetsInArc(angle, reach + 24, stats.attackDamage, 240, true);
    if (hitCount > 0) this.addShake(0.08, 3.8);
    else this.addShake(0.04, 1.3);
  }

  public triggerSkill(id: SkillId): void {
    if (!this.running || this.gameOverTriggered || this.stageClearTriggered || this.player.deathAnimTimer > 0) return;
    const slot = this.skills.find((s) => s.id === id);
    if (!slot || slot.cooldownLeft > 0) return;

    const stats = this.getComputedStats();
    slot.cooldownLeft = slot.cooldownMax;
    slot.activeFlash = 0.28;

    if (id === 'shot') {
      const angle = this.player.aimAngle;
      const speed = COMBAT_BALANCE.bloodShotSpeed;
      const baseDmg = Math.round(
        (COMBAT_BALANCE.bloodShotDamage + (stats.attackDamage - COMBAT_BALANCE.basicAttackDamage) * 0.9) *
          stats.skillDamageMult *
          stats.bloodShotMult,
      );
      this.player.attackAnimTimer = 0.2;
      this.player.magicAnimTimer = Math.max(this.player.magicAnimTimer, 0.24);
      this.player.expression = 'angry';
      this.player.expressionTimer = 0.7;

      const totalShots = 1 + stats.extraProjectiles;
      const spreadStep = totalShots > 1 ? 0.16 : 0;
      for (let s = 0; s < totalShots; s++) {
        const offset = (s - (totalShots - 1) / 2) * spreadStep;
        const shotAngle = angle + offset;
        this.projectiles.push({
          id: this.nextProjectileId++,
          x: this.player.x + Math.cos(shotAngle) * 34,
          y: this.player.y - 22 + Math.sin(shotAngle) * 24,
          vx: Math.cos(shotAngle) * speed,
          vy: Math.sin(shotAngle) * speed,
          angle: shotAngle,
          radius: 22,
          damage: baseDmg,
          life: 1.35,
          maxLife: 1.35,
          hitIds: [],
        });
      }

      this.spawnBurst(
        this.player.x + Math.cos(angle) * 36,
        this.player.y - 22 + Math.sin(angle) * 24,
        8 + stats.extraProjectiles * 3,
        PALETTE.crimsonBright,
        130,
      );
      this.playSfx('shot');
      this.addShake(0.08, 3.2);
    } else if (id === 'storm') {
      this.storm.activeTimer = COMBAT_BALANCE.bloodStormDuration;
      this.storm.bladeCount = 3 + stats.stormExtraBlades;
      this.storm.damage = Math.round(
        (COMBAT_BALANCE.bloodStormDamage + (stats.attackDamage - COMBAT_BALANCE.basicAttackDamage) * 0.45) *
          stats.skillDamageMult *
          stats.stormDamageMult,
      );
      this.player.magicAnimTimer = 0.55;
      this.player.expression = 'surprised';
      this.player.expressionTimer = 0.85;

      this.shockwaves.push({
        x: this.player.x,
        y: this.player.y,
        radius: 24,
        maxRadius: 135,
        color: '#df2f4d',
        life: 0.35,
        maxLife: 0.35,
      });
      this.playSfx('storm');
      this.addShake(0.12, 4.2);
    } else if (id === 'harvest') {
      const radius = Math.round(COMBAT_BALANCE.deathHarvestRadius * stats.harvestRadiusMult);
      const baseDmg = Math.round(
        (COMBAT_BALANCE.deathHarvestDamage + (stats.attackDamage - COMBAT_BALANCE.basicAttackDamage) * 1.6) *
          stats.skillDamageMult,
      );
      this.player.magicAnimTimer = 0.9;
      this.player.expression = 'happy';
      this.player.expressionTimer = 1.1;

      this.shockwaves.push({
        x: this.player.x,
        y: this.player.y,
        radius: 36,
        maxRadius: radius,
        color: PALETTE.crimsonBright,
        life: 0.95,
        maxLife: 0.95,
        isRune: true,
      });
      this.shockwaves.push({
        x: this.player.x,
        y: this.player.y,
        radius: 20,
        maxRadius: radius * 0.72,
        color: PALETTE.silver,
        life: 0.65,
        maxLife: 0.65,
      });

      const hits = this.damageTargetsInRadius(this.player.x, this.player.y, radius, baseDmg, 360);
      if (hits > 0) {
        const heal = Math.min(
          this.player.maxHp - this.player.hp,
          hits * COMBAT_BALANCE.deathHarvestHealPerHit,
        );
        if (heal > 0) {
          this.player.hp += heal;
          this.floatingNumbers.push({
            x: this.player.x,
            y: this.player.y - 72,
            text: `+${Math.round(heal)}`,
            color: '#f9a8d4',
            scale: 1.05,
            life: 0.75,
            maxLife: 0.75,
          });
        }
      }

      this.spawnBurst(this.player.x, this.player.y - 16, 32, PALETTE.crimsonBright, 260);
      this.playSfx('harvest');
      this.addShake(0.28, 8.5);
    } else if (id === 'dash') {
      const originX = this.player.x;
      const originY = this.player.y;
      let dx = this.player.vx;
      let dy = this.player.vy;
      if (Math.hypot(dx, dy) < 8) {
        dx = Math.cos(this.player.aimAngle);
        dy = Math.sin(this.player.aimAngle);
      }
      const len = Math.hypot(dx, dy) || 1;
      this.player.dashDirX = dx / len;
      this.player.dashDirY = dy / len;
      this.player.dashTimer = COMBAT_BALANCE.dashDuration;
      this.player.invulnTimer = Math.max(
        this.player.invulnTimer,
        COMBAT_BALANCE.dashInvuln + stats.dashInvulnBonus,
      );
      if (stats.postDashCritBonus > 0) {
        this.postDashCritTimer = 1.8;
      }
      // SHADOW_5: afterimage slash at dash origin
      if (stats.afterimageDamage > 0) {
        this.shockwaves.push({
          x: originX,
          y: originY,
          radius: 16,
          maxRadius: 112,
          color: '#c084fc',
          life: 0.38,
          maxLife: 0.38,
        });
        this.damageTargetsInRadius(originX, originY, 112, stats.afterimageDamage * stats.skillDamageMult, 160);
      }
      this.player.expression = 'surprised';
      this.player.expressionTimer = 0.4;
      this.playSfx('dash');
      this.spawnBurst(this.player.x, this.player.y - 10, 10, '#c084fc', 120);
    }

    this.emitHud();
  }

  public getSaveSnapshot(): SaveSnapshot {
    const stage = this.getStage();
    return {
      savedAt: Date.now(),
      stageIndex: this.stageIndex,
      difficulty: this.difficulty,
      stageTime: this.stageTime,
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      xp: this.player.xp,
      xpToNext: this.player.xpToNext,
      level: this.player.level,
      kills: this.player.kills,
      runSouls: this.player.runSouls,
      survivalTime: this.player.survivalTime,
      playerX: Math.round(this.player.x),
      playerY: Math.round(this.player.y),
      zoneName: stage.koreanName,
      runUpgrades: { ...this.runUpgrades },
    };
  }

  public resetRun(snapshot: SaveSnapshot | null): void {
    this.gameOverTriggered = false;
    this.stageClearTriggered = false;
    this.playerHitVignette = 0;
    this.shakeTimer = 0;
    this.spawnTimer = 0;
    this.pendingLevels = 0;
    this.powerBuffTimer = 0;
    this.lastDropNotice = null;
    this.lastDropTimer = 0;

    this.stageIndex = snapshot ? Math.max(1, Math.min(STAGES.length, snapshot.stageIndex)) : 1;
    this.difficulty = snapshot?.difficulty ?? this.meta.selectedDifficulty ?? 'normal';
    this.stageTime = snapshot ? snapshot.stageTime : 0;
    this.storyTimer = 4.6;
    this.bossWarningTimer = 0;
    this.bossSpawned = false;
    this.boss = null;
    this.bossDyingBurstAccum = 0;
    this.floorCacheStage = -1;
    this.cachedSkyKey = '';
    this.seenMonstersInRun.clear();
    this.bleedTimers.clear();
    this.bleedTickAccum = 0;
    this.auraTickAccum = 0;

    this.runUpgrades = snapshot?.runUpgrades ? { ...snapshot.runUpgrades } : createEmptyRunUpgrades();
    const startLevel = snapshot ? snapshot.level : 1;
    this.cachedStats = computeEffectiveStats(this.meta, this.runUpgrades, startLevel);
    const computed = this.cachedStats;

    this.buildArena();
    this.spawnWorldEvents();

    this.player = {
      x: snapshot ? snapshot.playerX : WORLD.width / 2,
      y: snapshot ? snapshot.playerY : WORLD.height / 2 + 50,
      vx: 0,
      vy: 0,
      facing: -1,
      aimAngle: 0,
      hp: snapshot ? Math.max(1, Math.min(computed.maxHp, snapshot.hp)) : computed.maxHp,
      maxHp: computed.maxHp,
      xp: snapshot ? snapshot.xp : 0,
      xpToNext: snapshot ? snapshot.xpToNext : getXpRequiredForLevel(startLevel),
      level: startLevel,
      kills: snapshot ? snapshot.kills : 0,
      runSouls: snapshot ? snapshot.runSouls : 0,
      survivalTime: snapshot ? snapshot.survivalTime : 0,
      speed: computed.moveSpeed,
      isMoving: false,
      walkCycle: 0,
      dashTimer: 0,
      dashDirX: 0,
      dashDirY: 0,
      invulnTimer: 0.4,
      basicAttackCooldown: 0,
      attackAnimTimer: 0,
      attackSwingDir: 1,
      attackAngle: 0,
      magicAnimTimer: 0,
      hitFlash: 0,
      hitRecoilTimer: 0,
      deathAnimTimer: 0,
      expression: 'neutral',
      expressionTimer: 0,
    };

    this.skills = INITIAL_SKILLS.map((def) => ({
      id: def.id,
      keyLabel: def.keyLabel,
      name: def.name,
      cooldownMax:
        def.id === 'dash' ? Number((def.cooldown * computed.dashCooldownMult).toFixed(2)) : def.cooldown,
      cooldownLeft: 0,
      activeFlash: 0,
    }));

    this.storm = {
      activeTimer: 0,
      angle: 0,
      bladeCount: 3 + computed.stormExtraBlades,
      orbitRadius: COMBAT_BALANCE.bloodStormOrbitRadius,
      damage: COMBAT_BALANCE.bloodStormDamage,
    };
    this.bleedTimers.clear();
    this.postDashCritTimer = 0;

    this.cameraX = this.player.x;
    this.cameraY = this.player.y;
    this.enemies = [];
    this.dyingEnemies = [];
    this.telegraphs = [];
    this.enemyProjectiles = [];
    this.projectiles = [];
    this.orbs = [];
    this.slashes = [];
    this.shockwaves = [];
    this.particles = [];
    this.afterimages = [];
    this.floatingNumbers = [];

    this.spawnMonster('shadow');
    this.spawnMonster('shadow');
    this.spawnMonster('shadow');
    this.spawnMonster('hunter');

    this.emitHud();
  }

  public renderSingleFrame(): void {
    this.render();
    this.renderMinimap();
  }

  private playSfx(kind: Parameters<typeof playGameSound>[0]) {
    playGameSound(
      kind,
      this.settings.masterVolume,
      this.settings.sfxEnabled,
      this.settings.sfxVolume,
    );
  }

  private addShake(duration: number, intensity: number) {
    if (!this.settings.screenShake) return;
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  private preloadSprites(): void {
    const defaultCostume = getCostumeDef('default');
    const costume = getCostumeDef(this.meta.equippedCostume);
    if (this.loadedCostumeId === costume.id && this.spritesLoaded) return;
    this.loadedCostumeId = costume.id;
    this.spritesLoaded = false;

    const defSp = defaultCostume.sprites;
    const defEntries: Array<[string, string]> = [
      ['idle', defSp.idleFront],
      ['walk1', defSp.walk1],
      ['walk2', defSp.walk2],
      ['alert', defSp.alert],
      ['magic', defSp.magic],
      ['sit', defSp.sit],
    ];
    for (const [key, src] of defEntries) {
      this.fallbackSprites[key] = getOrLoadSprite(src);
    }

    const sp = costume.sprites;
    const entries: Array<[string, string]> = [
      ['idle', sp.idleFront],
      ['walk1', sp.walk1],
      ['walk2', sp.walk2],
      ['alert', sp.alert],
      ['magic', sp.magic],
      ['sit', sp.sit],
    ];
    let done = 0;
    const activeCostumeId = costume.id;
    const markDone = () => {
      done++;
      if (this.destroyed || this.loadedCostumeId !== activeCostumeId) return;
      if (done >= entries.length) {
        this.spritesLoaded = true;
      }
      if (!this.running) {
        this.renderSingleFrame();
      }
    };
    for (const [key, src] of entries) {
      this.sprites[key] = getOrLoadSprite(src, markDone);
    }
  }

  private buildArena(): void {
    const cx = WORLD.width / 2;
    const cy = WORLD.height / 2;
    const stage = this.getStage();
    const b = stage.biome;

    if (b === 'forest' || b === 'village') {
      // Organic scattered grove / cottage ruins
      this.pillars = [
        { x: cx - 350, y: cy - 190, radius: 38, height: 148, broken: false },
        { x: cx + 365, y: cy - 175, radius: 40, height: 156, broken: false },
        { x: cx - 400, y: cy + 190, radius: 36, height: 138, broken: false },
        { x: cx + 355, y: cy + 205, radius: 34, height: 92, broken: true },
        { x: cx - 630, y: cy - 30, radius: 42, height: 162, broken: false },
        { x: cx + 630, y: cy + 25, radius: 40, height: 154, broken: false },
        { x: cx, y: cy - 340, radius: 36, height: 102, broken: true },
      ];
      this.torches = [
        { x: cx - 195, y: cy - 135, phase: 0.4 },
        { x: cx + 195, y: cy - 135, phase: 2.2 },
        { x: cx - 500, y: cy + 115, phase: 1.1 },
        { x: cx + 500, y: cy + 115, phase: 3.6 },
      ];
    } else if (b === 'castle' || b === 'cathedral' || b === 'heaven' || b === 'sanctum') {
      // Grand symmetrical colonnade hall
      this.pillars = [
        { x: cx - 380, y: cy - 230, radius: 36, height: 166, broken: false },
        { x: cx + 380, y: cy - 230, radius: 36, height: 166, broken: false },
        { x: cx - 380, y: cy + 195, radius: 36, height: 166, broken: false },
        { x: cx + 380, y: cy + 195, radius: 36, height: 166, broken: false },
        { x: cx - 635, y: cy - 15, radius: 40, height: 156, broken: false },
        { x: cx + 635, y: cy - 15, radius: 40, height: 156, broken: false },
      ];
      this.torches = [
        { x: cx - 210, y: cy - 150, phase: 0.3 },
        { x: cx + 210, y: cy - 150, phase: 1.6 },
        { x: cx - 210, y: cy + 150, phase: 2.8 },
        { x: cx + 210, y: cy + 150, phase: 4.0 },
        { x: cx - 520, y: cy - 210, phase: 0.9 },
        { x: cx + 520, y: cy - 210, phase: 3.2 },
      ];
    } else if (b === 'clockwork' || b === 'void' || b === 'dragon') {
      // Radial octagonal formation
      this.pillars = Array.from({ length: 6 }, (_, i) => {
        const a = (i * Math.PI * 2) / 6 + 0.25;
        return {
          x: cx + Math.cos(a) * 440,
          y: cy + Math.sin(a) * 265,
          radius: 36,
          height: b === 'void' ? 132 : 148,
          broken: i % 2 === 1 && b === 'dragon',
        };
      });
      this.torches = [
        { x: cx - 240, y: cy - 90, phase: 0.6 },
        { x: cx + 240, y: cy - 90, phase: 2.4 },
        { x: cx, y: cy + 205, phase: 4.2 },
        { x: cx, y: cy - 255, phase: 1.5 },
      ];
    } else {
      // City, Catacombs, Ice, Hell, Sunken, Battlefield: ruined avenues
      this.pillars = [
        { x: cx - 390, y: cy - 185, radius: 34, height: 118, broken: true },
        { x: cx + 390, y: cy - 185, radius: 34, height: 96, broken: true },
        { x: cx - 390, y: cy + 210, radius: 34, height: 74, broken: true },
        { x: cx + 390, y: cy + 210, radius: 34, height: 124, broken: false },
        { x: cx - 645, y: cy - 15, radius: 38, height: 126, broken: b === 'battlefield' },
        { x: cx + 645, y: cy - 15, radius: 38, height: 102, broken: true },
      ];
      this.torches = [
        { x: cx - 225, y: cy - 115, phase: 0.2 },
        { x: cx + 225, y: cy - 115, phase: 1.7 },
        { x: cx - 225, y: cy + 165, phase: 2.9 },
        { x: cx + 225, y: cy + 165, phase: 4.1 },
      ];
    }
  }

  private spawnWorldEvents(): void {
    const cx = WORLD.width / 2;
    const cy = WORLD.height / 2;
    this.worldEvents = [];
    const kinds: WorldEventProp['kind'][] = ['chest', 'shrine_heal', 'shrine_power'];
    const count = this.stageIndex % 2 === 0 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count + Math.random() * 0.9;
      const distX = 290 + Math.random() * 260;
      const distY = 180 + Math.random() * 140;
      this.worldEvents.push({
        id: this.nextEventId++,
        kind: kinds[(i + this.stageIndex) % kinds.length],
        x: Math.max(170, Math.min(WORLD.width - 170, cx + Math.cos(a) * distX)),
        y: Math.max(195, Math.min(WORLD.height - 140, cy + Math.sin(a) * distY)),
        opened: false,
        pulsePhase: Math.random() * Math.PI * 2,
      });
    }
  }

  private initAmbientEmbers(): void {
    this.embers = Array.from({ length: 36 }, () => ({
      x: Math.random() * WORLD.width,
      y: Math.random() * WORLD.height,
      vx: 8 + Math.random() * 14,
      vy: -(16 + Math.random() * 24),
      size: 1.4 + Math.random() * 2.4,
      alpha: 0.35 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  private getCurrentWave(): number {
    if (this.bossSpawned) return 4;
    const dur = this.getStage().waveDuration;
    if (this.stageTime < dur * 0.34) return 1;
    if (this.stageTime < dur * 0.68) return 2;
    return 3;
  }

  private pickMonsterKind(): MonsterKind {
    const wave = this.getCurrentWave();
    const r = Math.random();
    if (wave === 1) {
      return r < 0.78 ? 'shadow' : 'hunter';
    }
    if (wave === 2) {
      if (r < 0.44) return 'shadow';
      if (r < 0.76) return 'hunter';
      return 'exploder';
    }
    // Wave 3 & Boss phase: full mix including Tanks!
    if (r < 0.28) return 'shadow';
    if (r < 0.56) return 'hunter';
    if (r < 0.8) return 'exploder';
    return 'tank';
  }

  private spawnMonster(forcedKind?: MonsterKind): void {
    const diff = this.getDifficulty();
    const stagePool = getMonstersForStage(this.stageIndex);
    const wave = this.getCurrentWave();

    const arch = forcedKind
      ? stagePool.find((m) => m.behavior === forcedKind) ?? stagePool[Math.floor(Math.random() * stagePool.length)]
      : stagePool[Math.floor(Math.random() * stagePool.length)];

    const kind = forcedKind ?? (arch ? arch.behavior : this.pickMonsterKind());
    const spec = MONSTER_SPECS[kind];
    const isElite = !forcedKind && wave >= 2 && Math.random() < (this.difficulty === 'hell' ? 0.24 : 0.14);

    const hpBase = arch ? arch.hp : Math.round(spec.hp * Math.pow(1.16, this.stageIndex - 1));
    const dmgBase = arch ? arch.damage : Math.round(spec.damage * (1 + (this.stageIndex - 1) * 0.14));
    const spdBase = arch ? arch.speed : spec.speed * (1 + (this.stageIndex - 1) * 0.015);
    const radBase = arch ? arch.radius : spec.radius;
    const xpBase = arch ? arch.xpValue : spec.xpValue;
    const soulBase = arch ? arch.soulValue : spec.soulValue;

    const eliteHpMult = isElite ? 2.25 : 1.0;
    const eliteDmgMult = isElite ? 1.32 : 1.0;
    const eliteRewardMult = isElite ? 2.4 : 1.0;

    const angle = Math.random() * Math.PI * 2;
    const dist = 340 + Math.random() * 220;
    const x = Math.max(120, Math.min(WORLD.width - 120, this.player.x + Math.cos(angle) * dist));
    const y = Math.max(150, Math.min(WORLD.height - 110, this.player.y + Math.sin(angle) * dist * 0.72));

    if (arch && !this.seenMonstersInRun.has(arch.id)) {
      this.seenMonstersInRun.add(arch.id);
      this.callbacks.onMonsterSeen?.(arch.id);
    }

    const finalHp = Math.round(hpBase * diff.hpMult * eliteHpMult);
    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      archetypeId: arch?.id,
      name: arch?.name,
      color: arch?.color,
      accentColor: arch?.accentColor,
      motif: arch?.motif,
      isElite,
      x,
      y,
      radius: isElite ? radBase + 5 : radBase,
      hp: finalHp,
      maxHp: finalHp,
      speed: spdBase * diff.speedMult,
      damage: Math.round(dmgBase * diff.damageMult * eliteDmgMult),
      xpValue: Math.round(xpBase * diff.rewardMult * eliteRewardMult),
      soulValue: Math.round(soulBase * diff.rewardMult * eliteRewardMult),
      knockResist: isElite ? Math.min(0.85, spec.knockResist + 0.3) : spec.knockResist,
      phase: Math.random() * Math.PI * 2,
      hitFlash: 0,
      hurtPop: 0,
      vxKnock: 0,
      vyKnock: 0,
      attackCooldown: 0,
      lungeTimer: 0,
      lungeDirX: 0,
      lungeDirY: 0,
      fuseTimer: -1,
      stormHitTimer: 0,
    });
  }

  private spawnBoss(): void {
    const stage = this.getStage();
    const diff = this.getDifficulty();
    this.bossSpawned = true;
    const spawnX = WORLD.width / 2;
    const spawnY = Math.max(220, this.player.y - 250);
    const scaledHp = Math.round(stage.bossHp * diff.hpMult);

    this.boss = {
      kind: stage.bossKind,
      name: stage.bossName,
      koreanName: stage.bossKoreanName,
      title: stage.bossTitle,
      accentColor: stage.bossAccentColor,
      x: spawnX,
      y: spawnY,
      radius: stage.bossKind === 'death_emperor' ? 56 : stage.bossKind === 'dread_wyrm' ? 54 : 48,
      hp: scaledHp,
      maxHp: scaledHp,
      speed: stage.bossSpeed * (1 + (diff.speedMult - 1) * 0.6),
      damage: Math.round(stage.bossDamage * diff.damageMult),
      phase: 1,
      hitFlash: 0,
      hurtPop: 0,
      attackCooldown: 2.0 * diff.bossCadenceMult,
      specialCooldown: 4.5 * diff.bossCadenceMult,
      dashTimer: 0,
      dashDirX: 0,
      dashDirY: 0,
      stormHitTimer: 0,
      animTime: 0,
      dyingTimer: 0,
    };

    this.callbacks.onBossSeen?.(stage.bossKind);
    this.bossWarningTimer = 2.6;
    this.shockwaves.push({
      x: spawnX,
      y: spawnY,
      radius: 28,
      maxRadius: 340,
      color: stage.bossAccentColor || PALETTE.crimsonBright,
      life: 1.0,
      maxLife: 1.0,
      isRune: true,
    });
    this.spawnBurst(spawnX, spawnY - 24, 34, stage.bossAccentColor || PALETTE.crimsonBright, 260);
    this.playSfx('bossSpawn');
    this.addShake(0.42, 9.5);
  }

  private damageTargetsInArc(
    angle: number,
    reach: number,
    baseDamage: number,
    knockForce: number,
    applyBleed = false,
  ): number {
    let hits = 0;
    const stats = this.getComputedStats();
    for (const enemy of this.enemies) {
      const dx = enemy.x - this.player.x;
      const dy = enemy.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > reach + enemy.radius) continue;
      const enemyAngle = Math.atan2(dy, dx);
      let diff = enemyAngle - angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) <= 1.18 || dist < 48) {
        const len = dist || 1;
        const { damage, isCrit } = this.rollDamage(baseDamage, {
          targetHpRatio: enemy.hp / enemy.maxHp,
        });
        this.applyEnemyDamage(
          enemy,
          damage,
          (dx / len) * knockForce,
          (dy / len) * knockForce,
          isCrit ? '#fbbf24' : '#e4dfea',
          isCrit ? 1.32 : 1,
          isCrit,
        );
        if (applyBleed && stats.bleedDps > 0) {
          this.bleedTimers.set(enemy.id, 3.0);
        }
        hits++;
      }
    }

    if (this.boss && this.boss.dyingTimer <= 0) {
      const dx = this.boss.x - this.player.x;
      const dy = this.boss.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= reach + this.boss.radius) {
        const enemyAngle = Math.atan2(dy, dx);
        let diff = enemyAngle - angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) <= 1.2 || dist < 68) {
          const { damage, isCrit } = this.rollDamage(baseDamage, {
            isBoss: true,
            targetHpRatio: this.boss.hp / this.boss.maxHp,
          });
          this.applyBossDamage(damage, isCrit);
          hits++;
        }
      }
    }

    if (hits > 0) this.playSfx('hit');
    return hits;
  }

  private damageTargetsInRadius(
    cx: number,
    cy: number,
    radius: number,
    baseDamage: number,
    knockForce: number,
  ): number {
    let hits = 0;
    for (const enemy of this.enemies) {
      const dx = enemy.x - cx;
      const dy = enemy.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist <= radius + enemy.radius) {
        const len = dist || 1;
        const { damage, isCrit } = this.rollDamage(baseDamage, {
          targetHpRatio: enemy.hp / enemy.maxHp,
        });
        this.applyEnemyDamage(
          enemy,
          damage,
          (dx / len) * knockForce,
          (dy / len) * knockForce,
          isCrit ? '#fbbf24' : '#ff9eb1',
          isCrit ? 1.38 : 1.18,
          isCrit,
        );
        hits++;
      }
    }

    if (this.boss && this.boss.dyingTimer <= 0) {
      const dist = Math.hypot(this.boss.x - cx, this.boss.y - cy);
      if (dist <= radius + this.boss.radius) {
        const { damage, isCrit } = this.rollDamage(baseDamage, {
          isBoss: true,
          targetHpRatio: this.boss.hp / this.boss.maxHp,
        });
        this.applyBossDamage(damage, isCrit);
        hits++;
      }
    }

    if (hits > 0) this.playSfx('hit');
    return hits;
  }

  private applyBossDamage(damage: number, isCrit: boolean): void {
    const boss = this.boss;
    if (!boss || boss.dyingTimer > 0) return;

    boss.hp = Math.max(0, boss.hp - damage);
    boss.hitFlash = 0.14;
    boss.hurtPop = 0.12;
    this.spawnBurst(boss.x, boss.y - 34, isCrit ? 14 : 9, isCrit ? '#fbbf24' : PALETTE.crimsonBright, 190);
    if (this.settings.showDamageNumbers !== false) {
      this.pushFloatingNumber({
        x: boss.x + (Math.random() - 0.5) * 32,
        y: boss.y - boss.radius - 46,
        text: isCrit ? `${damage}!` : `${damage}`,
        color: isCrit ? '#fbbf24' : '#e4dfea',
        scale: isCrit ? 1.4 : 1.08,
        life: 0.7,
        maxLife: 0.7,
      });
    }

    // Phase 2 transition at 50% HP
    if (boss.phase === 1 && boss.hp > 0 && boss.hp <= boss.maxHp * 0.5) {
      boss.phase = 2;
      this.shockwaves.push({
        x: boss.x,
        y: boss.y,
        radius: 30,
        maxRadius: 280,
        color: boss.accentColor || '#df2f4d',
        life: 0.85,
        maxLife: 0.85,
        isRune: true,
      });
      this.spawnBurst(boss.x, boss.y - 30, 30, boss.accentColor || '#df2f4d', 260);
      this.playSfx('bossSpawn');
      this.addShake(0.35, 8.5);
      this.pushFloatingNumber({
        x: boss.x,
        y: boss.y - boss.radius - 82,
        text: '2페이즈 각성!',
        color: '#ff4d6d',
        scale: 1.45,
        life: 1.4,
        maxLife: 1.4,
      });
    }

    if (boss.hp <= 0) {
      boss.dyingTimer = 1.45;
      this.telegraphs = [];
      this.enemyProjectiles = [];
      this.playSfx('bossDeath');
      this.addShake(0.6, 10.5);
      this.shockwaves.push({
        x: boss.x,
        y: boss.y,
        radius: 30,
        maxRadius: 360,
        color: '#fbbf24',
        life: 0.9,
        maxLife: 0.9,
        isRune: true,
      });
    }
  }

  private applyEnemyDamage(
    enemy: EnemyEntity,
    damage: number,
    kx: number,
    ky: number,
    numColor = '#e4dfea',
    scale = 1,
    isCrit = false,
  ): void {
    enemy.hp -= damage;
    enemy.hitFlash = 0.14;
    enemy.hurtPop = 0.14;
    const resist = 1 - enemy.knockResist;
    enemy.vxKnock += kx * resist;
    enemy.vyKnock += ky * resist;
    this.spawnBurst(enemy.x, enemy.y - 14, isCrit ? 12 : 8, isCrit ? '#fbbf24' : PALETTE.crimsonBright, isCrit ? 175 : 135);
    if (this.settings.showDamageNumbers !== false) {
      this.pushFloatingNumber({
        x: enemy.x + (Math.random() - 0.5) * 18,
        y: enemy.y - enemy.radius - 22,
        text: isCrit ? `${damage}!` : `${damage}`,
        color: numColor,
        scale,
        life: 0.65,
        maxLife: 0.65,
      });
    }
  }

  private applyPlayerDamage(amount: number, sourceX: number, sourceY: number): void {
    if (
      this.player.invulnTimer > 0 ||
      this.player.deathAnimTimer > 0 ||
      this.gameOverTriggered ||
      this.stageClearTriggered
    ) {
      return;
    }

    const stats = this.getComputedStats();
    const mitigated = Math.max(1, Math.round(amount - stats.defense * 0.45));
    this.player.hp = Math.max(0, this.player.hp - mitigated);
    this.player.invulnTimer = 0.72;
    this.player.hitFlash = 0.3;
    this.player.hitRecoilTimer = 0.18;
    this.playerHitVignette = 0.52;
    this.player.expression = 'angry';
    this.player.expressionTimer = 0.85;

    const dx = this.player.x - sourceX;
    const dy = this.player.y - sourceY;
    const len = Math.hypot(dx, dy) || 1;
    this.player.x = Math.max(106, Math.min(WORLD.width - 106, this.player.x + (dx / len) * 20));
    this.player.y = Math.max(134, Math.min(WORLD.height - 90, this.player.y + (dy / len) * 14));

    this.spawnBurst(this.player.x, this.player.y - 22, 12, '#ff4d6d', 150);
    this.pushFloatingNumber({
      x: this.player.x,
      y: this.player.y - 72,
      text: `-${mitigated}`,
      color: '#ff4d6d',
      scale: 1.18,
      life: 0.82,
      maxLife: 0.82,
    });
    this.playSfx('playerHit');
    this.addShake(0.18, 6.5);

    if (this.player.hp <= 0) {
      // Begin dramatic REI death animation before showing GAME OVER overlay
      this.player.deathAnimTimer = 0.95;
      this.player.vx = 0;
      this.player.vy = 0;
      this.mouseDown = false;
      this.keys.clear();
      this.playSfx('gameover');
      this.spawnBurst(this.player.x, this.player.y - 28, 28, PALETTE.crimsonBright, 190);
      this.spawnBurst(this.player.x, this.player.y - 28, 18, PALETTE.silver, 140);
      this.addShake(0.45, 8);
      this.emitHud();
    }
  }

  private detonateExploder(enemy: EnemyEntity): void {
    const blastRadius = 115;
    this.shockwaves.push({
      x: enemy.x,
      y: enemy.y,
      radius: 18,
      maxRadius: blastRadius,
      color: '#ff6b4a',
      life: 0.42,
      maxLife: 0.42,
    });
    this.spawnBurst(enemy.x, enemy.y - 12, 22, '#ff6b4a', 230);
    this.spawnBurst(enemy.x, enemy.y - 12, 12, PALETTE.crimsonBright, 160);
    this.playSfx('explode');
    this.addShake(0.24, 7.5);

    const pdist = Math.hypot(this.player.x - enemy.x, this.player.y - enemy.y);
    if (pdist <= blastRadius) {
      this.applyPlayerDamage(enemy.damage, enemy.x, enemy.y);
    }

    for (const other of this.enemies) {
      if (other.id === enemy.id) continue;
      const d = Math.hypot(other.x - enemy.x, other.y - enemy.y);
      if (d <= blastRadius) {
        this.applyEnemyDamage(
          other,
          20,
          ((other.x - enemy.x) / (d || 1)) * 180,
          ((other.y - enemy.y) / (d || 1)) * 140,
          '#ff9f7f',
        );
      }
    }

    enemy.hp = 0;
  }

  private pushFloatingNumber(num: FloatingNumber): void {
    if (this.floatingNumbers.length >= 64) {
      this.floatingNumbers.shift();
    }
    this.floatingNumbers.push(num);
  }

  private spawnBurst(x: number, y: number, count: number, color: string, speed: number): void {
    const budget = Math.min(count, Math.max(0, 160 - this.particles.length));
    for (let i = 0; i < budget; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.75);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 20,
        size: 2.2 + Math.random() * 3.4,
        color,
        life: 0.3 + Math.random() * 0.32,
        maxLife: 0.62,
      });
    }
  }

  private handleEnemyDeath(e: EnemyEntity): void {
    const stats = this.getComputedStats();
    const soulReward = Math.max(1, Math.round(e.soulValue * stats.soulGainMult));
    this.player.kills += 1;
    this.player.runSouls += soulReward;
    this.callbacks.onSoulEarned(soulReward);
    this.bleedTimers.delete(e.id);

    // BLOOD_1: Lifesteal on kill
    if (stats.lifeStealOnKill > 0 && this.player.hp < this.player.maxHp) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + stats.lifeStealOnKill);
    }

    // BLOOD_3: Blood Nova on kill
    if (stats.bloodNovaDamage > 0) {
      this.shockwaves.push({
        x: e.x,
        y: e.y,
        radius: 10,
        maxRadius: 94,
        color: '#fb7185',
        life: 0.34,
        maxLife: 0.34,
      });
      for (const other of this.enemies) {
        if (other.id === e.id || other.hp <= 0) continue;
        if (Math.hypot(other.x - e.x, other.y - e.y) <= 94 + other.radius) {
          other.hp -= stats.bloodNovaDamage;
          other.hitFlash = 0.1;
          this.pushFloatingNumber({
            x: other.x,
            y: other.y - other.radius - 16,
            text: `${stats.bloodNovaDamage}`,
            color: '#fb7185',
            scale: 0.88,
            life: 0.5,
            maxLife: 0.5,
          });
        }
      }
    }

    if (this.dyingEnemies.length < 24) {
      this.dyingEnemies.push({
        x: e.x,
        y: e.y,
        kind: e.kind,
        radius: e.radius,
        life: 0.36,
        maxLife: 0.36,
        spin: (Math.random() - 0.5) * 6,
      });
    }
    this.spawnBurst(e.x, e.y - 12, 16, PALETTE.crimsonBright, 175);
    this.playSfx('death');

    // Auto-merge excess orbs for high-wave performance
    if (this.orbs.length >= 70) {
      this.orbs[0].xpValue += e.xpValue;
    } else {
      this.orbs.push({
        id: this.nextOrbId++,
        x: e.x,
        y: e.y,
        xpValue: e.xpValue,
        bobPhase: Math.random() * Math.PI * 2,
      });
    }

    this.pushFloatingNumber({
      x: e.x,
      y: e.y - 40,
      text: `+${soulReward} SOUL`,
      color: '#c4b5fd',
      scale: 0.78,
      life: 0.9,
      maxLife: 0.9,
    });

    const dropChance = e.isElite ? 0.85 : e.kind === 'tank' ? 0.36 : 0.14;
    if (e.archetypeId) {
      this.callbacks.onMonsterKilled?.(e.archetypeId);
    }
    if (Math.random() < dropChance) {
      const diff = this.getDifficulty();
      const stageBoost = (this.stageIndex - 1) * 0.015;
      const item = e.isElite
        ? rollEquipmentDropWithMinRarity(this.stageIndex >= 10 ? 'epic' : 'rare', diff.rarityBoost + stageBoost)
        : rollEquipmentDrop(diff.rarityBoost + stageBoost);
      const rc = RARITY_CONFIG[item.rarity];
      this.callbacks.onEquipmentDropped(item);
      this.lastDropNotice = `[${rc.label}] ${item.name} 획득`;
      this.lastDropTimer = 3.2;
      this.playSfx('itemDrop');
      this.spawnBurst(e.x, e.y - 16, 18, rc.color, 195);
      this.shockwaves.push({
        x: e.x,
        y: e.y,
        radius: 12,
        maxRadius: 96,
        color: rc.color,
        life: 0.55,
        maxLife: 0.55,
      });
      this.pushFloatingNumber({
        x: e.x,
        y: e.y - 64,
        text: `[${rc.label}] ${item.name}`,
        color: rc.color,
        scale: 1.0,
        life: 1.25,
        maxLife: 1.25,
      });
    }
  }

  private updateBoss(dt: number): void {
    const boss = this.boss;
    if (!boss) return;

    boss.animTime += dt;
    if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);
    if (boss.hurtPop > 0) boss.hurtPop = Math.max(0, boss.hurtPop - dt);
    if (boss.stormHitTimer > 0) boss.stormHitTimer = Math.max(0, boss.stormHitTimer - dt);

    // Boss death explosion sequence
    if (boss.dyingTimer > 0) {
      boss.dyingTimer -= dt;
      this.bossDyingBurstAccum += dt;
      if (this.bossDyingBurstAccum >= 0.16) {
        this.bossDyingBurstAccum = 0;
        const ox = (Math.random() - 0.5) * boss.radius * 1.4;
        const oy = (Math.random() - 0.5) * boss.radius * 1.2 - 26;
        this.spawnBurst(boss.x + ox, boss.y + oy, 18, boss.accentColor || PALETTE.crimsonBright, 220);
        this.addShake(0.1, 5.5);
        this.playSfx('explode');
      }

      if (boss.dyingTimer <= 0) {
        const stage = this.getStage();
        const diff = this.getDifficulty();
        const rewardSouls = Math.round(stage.bossSoulReward * diff.rewardMult);
        this.stageClearTriggered = true;
        this.player.kills += 1;
        this.player.runSouls += rewardSouls;
        this.callbacks.onSoulEarned(rewardSouls);
        this.callbacks.onBossKilled?.(stage.bossKind);

        const rewardItem = rollBossDrop(stage.index, this.difficulty);
        this.callbacks.onEquipmentDropped(rewardItem);

        this.playSfx('stageClear');
        this.boss = null;
        this.emitHud();
        this.pause();
        this.callbacks.onStageClear({
          stageIndex: stage.index,
          stageName: stage.koreanName,
          bossName: `${stage.bossKoreanName} (${stage.bossName})`,
          soulReward: rewardSouls,
          rewardItem,
          isFinalStage: stage.index >= STAGES.length,
        });
      }
      return;
    }

    const diff = this.getDifficulty();
    const dx = this.player.x - boss.x;
    const dy = this.player.y - boss.y;
    const dist = Math.hypot(dx, dy) || 1;
    const dirX = dx / dist;
    const dirY = dy / dist;
    const aimToPlayer = Math.atan2(dy, dx);
    const accent = boss.accentColor || '#df2f4d';

    const speedMult = boss.phase === 2 ? 1.28 : 1.0;

    if (boss.dashTimer > 0) {
      boss.dashTimer -= dt;
      boss.x += boss.dashDirX * 520 * dt;
      boss.y += boss.dashDirY * 390 * dt;
      if (Math.random() < 0.7) {
        this.spawnBurst(boss.x, boss.y - 16, 2, accent, 70);
      }
    } else {
      boss.x += dirX * boss.speed * speedMult * dt;
      boss.y += dirY * boss.speed * speedMult * 0.78 * dt;
    }

    boss.x = Math.max(120, Math.min(WORLD.width - 120, boss.x));
    boss.y = Math.max(160, Math.min(WORLD.height - 100, boss.y));

    // Contact damage
    if (dist < boss.radius + WORLD.playerRadius - 4) {
      this.applyPlayerDamage(Math.round(boss.damage * 0.75), boss.x, boss.y);
    }

    // Normal telegraphed attack (pattern family based on boss kind + stage)
    boss.attackCooldown -= dt;
    if (boss.attackCooldown <= 0) {
      boss.attackCooldown = (boss.phase === 2 ? 2.3 : 3.1) * diff.bossCadenceMult;
      const pattern = this.stageIndex % 3;

      if (pattern === 1) {
        // Targeted judgment rings
        const rings = boss.phase === 2 ? 3 : 2;
        for (let i = 0; i < rings; i++) {
          this.telegraphs.push({
            id: this.nextTelegraphId++,
            shape: 'circle',
            x: this.player.x + (i === 0 ? 0 : (Math.random() - 0.5) * 230),
            y: this.player.y + (i === 0 ? 0 : (Math.random() - 0.5) * 140),
            radius: 102,
            angle: 0,
            length: 0,
            width: 0,
            timer: 1.0 + i * 0.12,
            duration: 1.0 + i * 0.12,
            damage: boss.damage,
            color: accent,
          });
        }
      } else if (pattern === 2) {
        // Heavy cleave slam ahead of boss
        this.telegraphs.push({
          id: this.nextTelegraphId++,
          shape: 'circle',
          x: boss.x + Math.cos(aimToPlayer) * 85,
          y: boss.y + Math.sin(aimToPlayer) * 60,
          radius: boss.phase === 2 ? 152 : 124,
          angle: 0,
          length: 0,
          width: 0,
          timer: 0.9,
          duration: 0.9,
          damage: boss.damage,
          color: accent,
        });
      } else {
        // Meteor barrage circles
        const count = boss.phase === 2 ? 4 : 3;
        for (let i = 0; i < count; i++) {
          this.telegraphs.push({
            id: this.nextTelegraphId++,
            shape: 'circle',
            x: this.player.x + (i === 0 ? 0 : (Math.random() - 0.5) * 330),
            y: this.player.y + (i === 0 ? 0 : (Math.random() - 0.5) * 210),
            radius: 92,
            angle: 0,
            length: 0,
            width: 0,
            timer: 1.05 + i * 0.14,
            duration: 1.05 + i * 0.14,
            damage: boss.damage,
            color: accent,
          });
        }
      }
    }

    // Special telegraphed attack
    boss.specialCooldown -= dt;
    if (boss.specialCooldown <= 0) {
      boss.specialCooldown = (boss.phase === 2 ? 4.2 : 5.6) * diff.bossCadenceMult;
      const specMode = (Math.floor(boss.animTime) + this.stageIndex) % 3;

      if (specMode === 0) {
        // Projectile fan rays
        const lanes = boss.phase === 2 ? 5 : 3;
        for (let i = 0; i < lanes; i++) {
          const spread = (i - (lanes - 1) / 2) * 0.28;
          const a = aimToPlayer + spread;
          this.telegraphs.push({
            id: this.nextTelegraphId++,
            shape: 'line',
            x: boss.x,
            y: boss.y,
            radius: 0,
            angle: a,
            length: 540,
            width: 34,
            timer: 0.92,
            duration: 0.92,
            damage: boss.damage,
            color: accent,
          });
        }
      } else if (specMode === 1) {
        // Charge dash lane + rush
        this.telegraphs.push({
          id: this.nextTelegraphId++,
          shape: 'line',
          x: boss.x,
          y: boss.y,
          radius: 0,
          angle: aimToPlayer,
          length: 460,
          width: 72,
          timer: 0.82,
          duration: 0.82,
          damage: Math.round(boss.damage * 1.12),
          color: accent,
        });
        boss.dashTimer = 0.42;
        boss.dashDirX = dirX;
        boss.dashDirY = dirY;
      } else {
        // Cross / radial nova beams + Phase 2 minions
        const rays = boss.phase === 2 ? 6 : 4;
        for (let i = 0; i < rays; i++) {
          const a = (i * Math.PI * 2) / rays + boss.animTime * 0.35;
          this.telegraphs.push({
            id: this.nextTelegraphId++,
            shape: 'line',
            x: boss.x,
            y: boss.y,
            radius: 0,
            angle: a,
            length: 560,
            width: 38,
            timer: 1.0,
            duration: 1.0,
            damage: boss.damage,
            color: accent,
          });
        }
        if (boss.phase === 2 && this.enemies.length < 6) {
          this.spawnMonster();
          this.spawnMonster();
        }
      }
    }
  }

  private resolveTelegraphs(dt: number): void {
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const t = this.telegraphs[i];
      t.timer -= dt;
      if (t.timer <= 0) {
        if (t.shape === 'circle') {
          this.shockwaves.push({
            x: t.x,
            y: t.y,
            radius: 16,
            maxRadius: t.radius,
            color: t.color,
            life: 0.38,
            maxLife: 0.38,
          });
          this.spawnBurst(t.x, t.y - 8, 16, t.color, 180);
          this.playSfx('explode');
          this.addShake(0.16, 5.5);

          const dist = Math.hypot(this.player.x - t.x, this.player.y - t.y);
          if (dist <= t.radius) {
            this.applyPlayerDamage(t.damage, t.x, t.y);
          }
        } else {
          // Line lane fires fast crimson projectile beam
          this.enemyProjectiles.push({
            x: t.x,
            y: t.y - 18,
            vx: Math.cos(t.angle) * 580,
            vy: Math.sin(t.angle) * 580,
            radius: Math.max(14, t.width * 0.42),
            damage: t.damage,
            life: 0.95,
            color: t.color,
          });
          this.playSfx('shot');
        }
        this.telegraphs.splice(i, 1);
      }
    }
  }

  private update(dt: number): void {
    if (this.gameOverTriggered || this.stageClearTriggered) return;

    this.worldTime += dt;
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.playerHitVignette > 0) this.playerHitVignette = Math.max(0, this.playerHitVignette - dt);

    // Handle REI's death animation sequence before Game Over screen
    if (this.player.deathAnimTimer > 0) {
      this.player.deathAnimTimer -= dt;
      this.compactEffects(dt);
      if (Math.random() < 0.45) {
        this.spawnBurst(
          this.player.x + (Math.random() - 0.5) * 32,
          this.player.y - 24,
          1,
          Math.random() < 0.5 ? '#df2f4d' : '#e4dfea',
          65,
        );
      }
      if (this.player.deathAnimTimer <= 0) {
        this.player.deathAnimTimer = 0;
        this.gameOverTriggered = true;
        this.emitHud();
        this.pause();
        this.callbacks.onGameOver(this.getHudSnapshot());
      }
      return;
    }

    this.player.survivalTime += dt;
    this.stageTime += dt;

    if (this.storyTimer > 0) this.storyTimer = Math.max(0, this.storyTimer - dt);
    if (this.bossWarningTimer > 0) this.bossWarningTimer = Math.max(0, this.bossWarningTimer - dt);
    if (this.lastDropTimer > 0) {
      this.lastDropTimer = Math.max(0, this.lastDropTimer - dt);
      if (this.lastDropTimer === 0) this.lastDropNotice = null;
    }

    // Spawn stage boss once wave timer completes
    const stage = this.getStage();
    if (!this.bossSpawned && this.stageTime >= stage.waveDuration) {
      this.spawnBoss();
    }

    const worldMouseX = this.cameraX - this.width / 2 + this.mouseX;
    const worldMouseY = this.cameraY - this.height / 2 + this.mouseY;
    this.player.aimAngle = Math.atan2(worldMouseY - (this.player.y - 24), worldMouseX - this.player.x);
    this.player.facing = worldMouseX >= this.player.x ? 1 : -1;

    for (const slot of this.skills) {
      if (slot.cooldownLeft > 0) slot.cooldownLeft = Math.max(0, slot.cooldownLeft - dt);
      if (slot.activeFlash > 0) slot.activeFlash = Math.max(0, slot.activeFlash - dt);
    }
    if (this.player.basicAttackCooldown > 0) {
      this.player.basicAttackCooldown = Math.max(0, this.player.basicAttackCooldown - dt);
    }
    if (this.player.invulnTimer > 0) this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    if (this.player.attackAnimTimer > 0) this.player.attackAnimTimer = Math.max(0, this.player.attackAnimTimer - dt);
    if (this.player.magicAnimTimer > 0) this.player.magicAnimTimer = Math.max(0, this.player.magicAnimTimer - dt);
    if (this.player.hitFlash > 0) this.player.hitFlash = Math.max(0, this.player.hitFlash - dt);
    if (this.player.hitRecoilTimer > 0) this.player.hitRecoilTimer = Math.max(0, this.player.hitRecoilTimer - dt);
    if (this.player.expressionTimer > 0) {
      this.player.expressionTimer = Math.max(0, this.player.expressionTimer - dt);
      if (this.player.expressionTimer === 0) this.player.expression = 'neutral';
    }

    if (this.powerBuffTimer > 0) {
      this.powerBuffTimer = Math.max(0, this.powerBuffTimer - dt);
    }

    if ((this.mouseDown || this.settings.autoAttack) && this.player.basicAttackCooldown <= 0) {
      this.triggerBasicAttack();
    }

    // World events (chests & shrines) pickup / activation
    for (const ev of this.worldEvents) {
      if (ev.opened) continue;
      ev.pulsePhase += dt * 3.2;
      const dist = Math.hypot(this.player.x - ev.x, this.player.y - ev.y);
      if (dist <= 48) {
        ev.opened = true;
        const diff = this.getDifficulty();
        if (ev.kind === 'chest') {
          const bonusSouls = Math.round((25 + this.stageIndex * 8) * diff.rewardMult);
          this.player.runSouls += bonusSouls;
          this.callbacks.onSoulEarned(bonusSouls);
          const item = rollEquipmentDropWithMinRarity(
            this.stageIndex >= 11 ? 'epic' : 'rare',
            diff.rarityBoost + 0.1,
          );
          this.callbacks.onEquipmentDropped(item);
          const rc = RARITY_CONFIG[item.rarity];
          this.lastDropNotice = `보물 상자! [${rc.label}] ${item.name} +${bonusSouls} SOUL`;
          this.lastDropTimer = 3.6;
          this.spawnBurst(ev.x, ev.y - 16, 22, rc.color, 210);
          this.playSfx('itemDrop');
        } else if (ev.kind === 'shrine_heal') {
          const heal = Math.round(this.player.maxHp * 0.45);
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
          this.lastDropNotice = `치유의 샘: 체력 +${heal} 회복`;
          this.lastDropTimer = 2.8;
          this.spawnBurst(ev.x, ev.y - 16, 18, '#5eead4', 170);
          this.playSfx('levelup');
        } else {
          this.powerBuffTimer = 12;
          this.lastDropNotice = '피의 제단: 12초간 공격력 35% 증폭!';
          this.lastDropTimer = 3.0;
          this.spawnBurst(ev.x, ev.y - 16, 20, '#fb7185', 190);
          this.playSfx('harvest');
        }
        this.shockwaves.push({
          x: ev.x,
          y: ev.y,
          radius: 14,
          maxRadius: 120,
          color: ev.kind === 'shrine_heal' ? '#5eead4' : '#fbbf24',
          life: 0.55,
          maxLife: 0.55,
          isRune: true,
        });
      }
    }

    let ix = 0;
    let iy = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;
    if (ix !== 0 && iy !== 0) {
      const inv = 1 / Math.SQRT2;
      ix *= inv;
      iy *= inv;
    }

    const frameStats = this.getComputedStats();
    // Passive HP regeneration stat
    if (frameStats.hpRegenPerSec > 0 && this.player.hp > 0 && this.player.hp < this.player.maxHp) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + frameStats.hpRegenPerSec * dt);
    }
    if (this.postDashCritTimer > 0) this.postDashCritTimer = Math.max(0, this.postDashCritTimer - dt);

    // BLOOD_2 Bleed DoT tick (every 0.5s)
    if (frameStats.bleedDps > 0 && this.bleedTimers.size > 0) {
      this.bleedTickAccum += dt;
      if (this.bleedTickAccum >= 0.5) {
        this.bleedTickAccum = 0;
        const tickDmg = Math.max(1, Math.round(frameStats.bleedDps * 0.5));
        for (const enemy of this.enemies) {
          const left = this.bleedTimers.get(enemy.id);
          if (left === undefined) continue;
          if (left <= 0.5) this.bleedTimers.delete(enemy.id);
          else this.bleedTimers.set(enemy.id, left - 0.5);
          enemy.hp -= tickDmg;
          this.pushFloatingNumber({
            x: enemy.x + (Math.random() - 0.5) * 14,
            y: enemy.y - enemy.radius - 14,
            text: `${tickDmg}`,
            color: '#f43f5e',
            scale: 0.8,
            life: 0.45,
            maxLife: 0.45,
          });
        }
      }
    }

    // ABYSS_3 Corrosion Aura tick (every 0.6s within 140px)
    if (frameStats.abyssAuraDps > 0) {
      this.auraTickAccum += dt;
      if (this.auraTickAccum >= 0.6) {
        this.auraTickAccum = 0;
        const tickDmg = Math.max(1, Math.round(frameStats.abyssAuraDps * 0.6));
        for (const enemy of this.enemies) {
          if (Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y) <= 140 + enemy.radius) {
            enemy.hp -= tickDmg;
            this.pushFloatingNumber({
              x: enemy.x,
              y: enemy.y - enemy.radius - 12,
              text: `${tickDmg}`,
              color: '#67e8f9',
              scale: 0.78,
              life: 0.45,
              maxLife: 0.45,
            });
          }
        }
        if (
          this.boss &&
          this.boss.dyingTimer <= 0 &&
          Math.hypot(this.boss.x - this.player.x, this.boss.y - this.player.y) <= 140 + this.boss.radius
        ) {
          this.applyBossDamage(Math.round(tickDmg * frameStats.bossDamageMult), false);
        }
      }
    }

    if (this.player.dashTimer > 0) {
      this.player.dashTimer = Math.max(0, this.player.dashTimer - dt);
      const dashSpd = COMBAT_BALANCE.dashSpeed * frameStats.dashDistanceMult;
      this.player.vx = this.player.dashDirX * dashSpd;
      this.player.vy = this.player.dashDirY * (dashSpd * 0.78);
      this.afterimages.push({
        x: this.player.x,
        y: this.player.y,
        facing: this.player.facing,
        alpha: 0.52,
      });
    } else {
      const targetVx = ix * this.player.speed;
      const targetVy = iy * this.player.speed * 0.8;
      const accel = Math.min(1, dt * 16);
      this.player.vx += (targetVx - this.player.vx) * accel;
      this.player.vy += (targetVy - this.player.vy) * accel;
    }

    this.player.isMoving = Math.hypot(this.player.vx, this.player.vy) > 14;
    if (this.player.isMoving) this.player.walkCycle += dt * 8.2;

    this.player.x += this.player.vx * dt;
    this.player.y += this.player.vy * dt;

    const padX = 104;
    const padTop = 132;
    const padBot = 90;
    if (!Number.isFinite(this.player.x)) this.player.x = WORLD.width / 2;
    if (!Number.isFinite(this.player.y)) this.player.y = WORLD.height / 2 + 50;
    this.player.x = Math.max(padX, Math.min(WORLD.width - padX, this.player.x));
    this.player.y = Math.max(padTop, Math.min(WORLD.height - padBot, this.player.y));

    for (const pillar of this.pillars) {
      const dx = this.player.x - pillar.x;
      const dy = this.player.y - pillar.y;
      const minDist = WORLD.playerRadius + pillar.radius * 0.85;
      const dist = Math.hypot(dx, dy);
      if (dist > 0 && dist < minDist) {
        const push = minDist - dist;
        this.player.x += (dx / dist) * push;
        this.player.y += (dy / dist) * push;
      }
    }

    const minCamX = this.width / 2 - 40;
    const maxCamX = WORLD.width - this.width / 2 + 40;
    const targetCamX =
      minCamX > maxCamX ? WORLD.width / 2 : Math.max(minCamX, Math.min(maxCamX, this.player.x));
    const minCamY = this.height / 2 - 40;
    const maxCamY = WORLD.height - this.height / 2 + 40;
    const targetCamY =
      minCamY > maxCamY ? WORLD.height / 2 : Math.max(minCamY, Math.min(maxCamY, this.player.y));
    this.cameraX += (targetCamX - this.cameraX) * Math.min(1, dt * 7.5);
    this.cameraY += (targetCamY - this.cameraY) * Math.min(1, dt * 7.5);

    // BLOOD STORM orbiting scythes
    if (this.storm.activeTimer > 0) {
      this.storm.activeTimer = Math.max(0, this.storm.activeTimer - dt);
      this.storm.angle += dt * 5.8;

      for (let b = 0; b < this.storm.bladeCount; b++) {
        const a = this.storm.angle + (b * Math.PI * 2) / this.storm.bladeCount;
        const bx = this.player.x + Math.cos(a) * this.storm.orbitRadius;
        const by = this.player.y - 16 + Math.sin(a) * this.storm.orbitRadius * 0.68;

        for (const enemy of this.enemies) {
          if (enemy.stormHitTimer > 0) continue;
          const dist = Math.hypot(enemy.x - bx, enemy.y - 16 - by);
          if (dist <= enemy.radius + 26) {
            enemy.stormHitTimer = 0.38;
            const dx = enemy.x - this.player.x;
            const dy = enemy.y - this.player.y;
            const len = Math.hypot(dx, dy) || 1;
            const { damage, isCrit } = this.rollDamage(this.storm.damage);
            this.applyEnemyDamage(
              enemy,
              damage,
              (dx / len) * 165,
              (dy / len) * 130,
              isCrit ? '#fbbf24' : '#fda4af',
              isCrit ? 1.25 : 1,
              isCrit,
            );
            this.playSfx('hit');
          }
        }

        if (this.boss && this.boss.dyingTimer <= 0 && this.boss.stormHitTimer <= 0) {
          const dist = Math.hypot(this.boss.x - bx, this.boss.y - 24 - by);
          if (dist <= this.boss.radius + 28) {
            this.boss.stormHitTimer = 0.42;
            const { damage, isCrit } = this.rollDamage(this.storm.damage);
            this.applyBossDamage(damage, isCrit);
            this.playSfx('hit');
          }
        }
      }
    }

    // Player projectiles (BLOOD SHOT)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.life -= dt;
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;

      if (Math.random() < 0.65 && this.particles.length < 180) {
        this.particles.push({
          x: proj.x + (Math.random() - 0.5) * 10,
          y: proj.y + (Math.random() - 0.5) * 10,
          vx: -proj.vx * 0.12,
          vy: -proj.vy * 0.12,
          size: 3,
          color: '#ff4d6d',
          life: 0.24,
          maxLife: 0.24,
        });
      }

      for (const enemy of this.enemies) {
        if (proj.hitIds.includes(enemy.id)) continue;
        const dist = Math.hypot(enemy.x - proj.x, enemy.y - 18 - proj.y);
        if (dist <= enemy.radius + proj.radius) {
          proj.hitIds.push(enemy.id);
          const len = Math.hypot(proj.vx, proj.vy) || 1;
          const { damage, isCrit } = this.rollDamage(proj.damage);
          this.applyEnemyDamage(
            enemy,
            damage,
            (proj.vx / len) * 210,
            (proj.vy / len) * 160,
            isCrit ? '#fbbf24' : '#ff7a96',
            isCrit ? 1.32 : 1.1,
            isCrit,
          );
          this.playSfx('hit');
        }
      }

      if (this.boss && this.boss.dyingTimer <= 0 && !proj.hitIds.includes(-999)) {
        const dist = Math.hypot(this.boss.x - proj.x, this.boss.y - 24 - proj.y);
        if (dist <= this.boss.radius + proj.radius) {
          proj.hitIds.push(-999);
          const { damage, isCrit } = this.rollDamage(proj.damage);
          this.applyBossDamage(damage, isCrit);
          this.playSfx('hit');
        }
      }

      if (
        proj.life <= 0 ||
        proj.x < 72 ||
        proj.x > WORLD.width - 72 ||
        proj.y < 92 ||
        proj.y > WORLD.height - 60
      ) {
        this.projectiles.splice(i, 1);
      }
    }

    // Enemy / boss projectiles
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      ep.life -= dt;
      ep.x += ep.vx * dt;
      ep.y += ep.vy * dt;
      const d = Math.hypot(this.player.x - ep.x, this.player.y - 20 - ep.y);
      if (d <= ep.radius + WORLD.playerRadius - 4) {
        this.applyPlayerDamage(ep.damage, ep.x, ep.y);
        this.enemyProjectiles.splice(i, 1);
        continue;
      }
      if (ep.life <= 0) this.enemyProjectiles.splice(i, 1);
    }

    // Update Boss & Telegraphs
    this.updateBoss(dt);
    this.resolveTelegraphs(dt);

    // Monster AI update
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.phase += dt * 2;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.hurtPop > 0) e.hurtPop = Math.max(0, e.hurtPop - dt);
      if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      if (e.stormHitTimer > 0) e.stormHitTimer = Math.max(0, e.stormHitTimer - dt);

      const dx = this.player.x - e.x;
      const dy = this.player.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const dirX = dx / dist;
      const dirY = dy / dist;

      e.x += e.vxKnock * dt;
      e.y += e.vyKnock * dt;
      e.vxKnock *= Math.pow(0.06, dt);
      e.vyKnock *= Math.pow(0.06, dt);

      if (e.kind === 'shadow') {
        e.x += dirX * e.speed * dt;
        e.y += dirY * e.speed * 0.8 * dt;
      } else if (e.kind === 'hunter') {
        if (e.lungeTimer > 0) {
          e.lungeTimer -= dt;
          e.x += e.lungeDirX * 330 * dt;
          e.y += e.lungeDirY * 260 * dt;
        } else {
          e.x += dirX * e.speed * dt;
          e.y += dirY * e.speed * 0.82 * dt;
          if (dist < 195 && dist > 60 && e.attackCooldown <= 0) {
            e.lungeTimer = 0.24;
            e.lungeDirX = dirX;
            e.lungeDirY = dirY;
            e.attackCooldown = 2.4;
          }
        }
      } else if (e.kind === 'tank') {
        e.x += dirX * e.speed * dt;
        e.y += dirY * e.speed * 0.78 * dt;
      } else if (e.kind === 'exploder') {
        if (e.fuseTimer >= 0) {
          e.fuseTimer -= dt;
          if (e.fuseTimer <= 0) this.detonateExploder(e);
        } else {
          e.x += dirX * e.speed * dt;
          e.y += dirY * e.speed * 0.82 * dt;
          if (dist < 108) e.fuseTimer = 0.85;
        }
      }

      for (let j = i - 1; j >= 0; j--) {
        const o = this.enemies[j];
        const sx = e.x - o.x;
        const sy = e.y - o.y;
        const minSep = e.radius + o.radius - 4;
        const sdSq = sx * sx + sy * sy;
        if (sdSq > 0 && sdSq < minSep * minSep) {
          const sd = Math.sqrt(sdSq);
          const push = (minSep - sd) * 0.35;
          const inv = 1 / sd;
          e.x += sx * inv * push;
          e.y += sy * inv * push;
          o.x -= sx * inv * push;
          o.y -= sy * inv * push;
        }
      }

      e.x = Math.max(96, Math.min(WORLD.width - 96, e.x));
      e.y = Math.max(122, Math.min(WORLD.height - 82, e.y));

      if (e.kind !== 'exploder' && e.hp > 0) {
        const postDist = Math.hypot(this.player.x - e.x, this.player.y - e.y);
        if (postDist < e.radius + WORLD.playerRadius - 2) {
          this.applyPlayerDamage(e.damage, e.x, e.y);
        }
      }

      if (e.hp <= 0) {
        this.handleEnemyDeath(e);
        this.enemies.splice(i, 1);
      }
    }

    // Wave-based spawning (fewer trash mobs while boss is active)
    const wave = this.getCurrentWave();
    const maxEnemies = this.bossSpawned
      ? 5
      : wave === 1
        ? 7
        : wave === 2
          ? 12
          : 16;
    const spawnInterval = this.bossSpawned ? 4.2 : wave === 1 ? 2.1 : wave === 2 ? 1.45 : 1.0;

    this.spawnTimer += dt;
    if (this.spawnTimer >= spawnInterval && this.enemies.length < maxEnemies) {
      this.spawnTimer = 0;
      this.spawnMonster();
    }

    // XP blood orbs + Level Up
    const xpMult = this.getComputedStats().xpGainMult;
    let leveledUpNow = false;
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      orb.bobPhase += dt * 4.5;
      const dx = this.player.x - orb.x;
      const dy = this.player.y - orb.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 195) {
        orb.x += (dx / (dist || 1)) * 355 * dt;
        orb.y += (dy / (dist || 1)) * 355 * dt;
      }
      if (dist < 30) {
        this.player.xp += Math.round(orb.xpValue * xpMult);
        this.playSfx('orb');
        while (this.player.xp >= this.player.xpToNext) {
          this.player.xp -= this.player.xpToNext;
          this.player.level += 1;
          this.player.xpToNext = getXpRequiredForLevel(this.player.level);
          this.refreshStats();
          this.player.expression = 'happy';
          this.player.expressionTimer = 1.5;
          this.shockwaves.push({
            x: this.player.x,
            y: this.player.y,
            radius: 20,
            maxRadius: 210,
            color: '#fbbf24',
            life: 0.72,
            maxLife: 0.72,
            isRune: true,
          });
          this.spawnBurst(this.player.x, this.player.y - 24, 22, '#fbbf24', 210);
          this.pushFloatingNumber({
            x: this.player.x,
            y: this.player.y - 88,
            text: '+2 STAT · +1 SKILL',
            color: '#fde68a',
            scale: 1.08,
            life: 1.4,
            maxLife: 1.4,
          });
          this.playSfx('levelup');
          if (!leveledUpNow) leveledUpNow = true;
          else this.pendingLevels += 1;
        }
        this.orbs.splice(i, 1);
      }
    }

    if (leveledUpNow) {
      this.emitHud();
      this.pause();
      this.callbacks.onLevelUp(this.player.level, rollLevelUpCards());
      return;
    }

    this.compactEffects(dt);

    for (const ember of this.embers) {
      ember.x += (ember.vx + Math.sin(this.worldTime + ember.phase) * 10) * dt;
      ember.y += ember.vy * dt;
      if (ember.y < 0) ember.y = WORLD.height;
      if (ember.x > WORLD.width) ember.x = 0;
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private pushDraw(y: number, kind: DrawEntryKind, ref: unknown): void {
    const idx = this.drawQueueLen++;
    const existing = this.drawQueue[idx];
    if (existing) {
      existing.y = y;
      existing.kind = kind;
      existing.ref = ref;
    } else {
      this.drawQueue.push({ y, kind, ref });
    }
  }

  private compactEffects(dt: number): void {
    // In-place compaction avoids per-frame array allocations under heavy load
    let w = 0;
    for (let i = 0; i < this.dyingEnemies.length; i++) {
      const d = this.dyingEnemies[i];
      d.life -= dt;
      if (d.life > 0) this.dyingEnemies[w++] = d;
    }
    this.dyingEnemies.length = w;

    w = 0;
    for (let i = 0; i < this.slashes.length; i++) {
      const s = this.slashes[i];
      s.life -= dt;
      if (s.life > 0) this.slashes[w++] = s;
    }
    this.slashes.length = w;

    w = 0;
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life > 0 && sw.maxLife > 0 && Number.isFinite(sw.maxRadius) && sw.maxRadius > 0) {
        const t = Math.max(0, Math.min(1, 1 - sw.life / sw.maxLife));
        sw.radius = Math.max(0, sw.maxRadius * (1 - Math.pow(1 - t, 3)));
        this.shockwaves[w++] = sw;
      }
    }
    this.shockwaves.length = w;
    if (this.shockwaves.length > 32) {
      this.shockwaves.splice(0, this.shockwaves.length - 32);
    }

    w = 0;
    const damp = Math.pow(0.06, dt);
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life > 0 && p.maxLife > 0 && Number.isFinite(p.x) && Number.isFinite(p.y)) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= damp;
        p.vy *= damp;
        this.particles[w++] = p;
      }
    }
    this.particles.length = w;
    if (this.particles.length > 160) {
      this.particles.splice(0, this.particles.length - 160);
    }
    if (this.orbs.length > 60) {
      this.orbs.splice(0, this.orbs.length - 60);
    }
    if (this.projectiles.length > 36) {
      this.projectiles.splice(0, this.projectiles.length - 36);
    }
    if (this.enemyProjectiles.length > 52) {
      this.enemyProjectiles.splice(0, this.enemyProjectiles.length - 52);
    }
    if (this.telegraphs.length > 18) {
      this.telegraphs.splice(0, this.telegraphs.length - 18);
    }

    w = 0;
    for (let i = 0; i < this.afterimages.length; i++) {
      const a = this.afterimages[i];
      a.alpha -= dt * 2.5;
      if (a.alpha > 0) this.afterimages[w++] = a;
    }
    this.afterimages.length = w;
    if (this.afterimages.length > 14) {
      this.afterimages.splice(0, this.afterimages.length - 14);
    }

    w = 0;
    for (let i = 0; i < this.floatingNumbers.length; i++) {
      const f = this.floatingNumbers[i];
      f.life -= dt;
      if (f.life > 0 && f.maxLife > 0 && Number.isFinite(f.x) && Number.isFinite(f.y)) {
        f.y -= 38 * dt;
        this.floatingNumbers[w++] = f;
      }
    }
    this.floatingNumbers.length = w;
  }

  private render(): void {
    if (this.width <= 0 || this.height <= 0) return;
    const ctx = this.ctx;
    const stage = this.getStage();
    ctx.save();
    try {
      ctx.fillStyle = stage.palette.baseBg;
      ctx.fillRect(0, 0, this.width, this.height);

      // Stage sky glow (cached per stage + viewport size)
      const skyKey = `${stage.index}:${this.width}x${this.height}`;
      if (!this.cachedSkyGrad || this.cachedSkyKey !== skyKey) {
        const skyRadius = Math.max(40, this.width * 0.72);
        const skyGrad = ctx.createRadialGradient(
          this.width * 0.5,
          -40,
          30,
          this.width * 0.5,
          120,
          skyRadius,
        );
        skyGrad.addColorStop(0, stage.palette.skyGlow);
        skyGrad.addColorStop(1, 'rgba(16, 13, 20, 0)');
        this.cachedSkyGrad = skyGrad;
        this.cachedSkyKey = skyKey;
      }
      ctx.fillStyle = this.cachedSkyGrad;
      ctx.fillRect(0, 0, this.width, this.height);

      let shakeX = 0;
      let shakeY = 0;
      if (this.shakeTimer > 0) {
        shakeX = (Math.random() - 0.5) * this.shakeIntensity * 2;
        shakeY = (Math.random() - 0.5) * this.shakeIntensity * 2;
      }
      const camLeft = this.cameraX - this.width / 2 + shakeX;
      const camTop = this.cameraY - this.height / 2 + shakeY;

      ctx.translate(-camLeft, -camTop);

      this.renderFloor(ctx, camLeft, camTop, stage);

      // Boss red telegraph warning zones on floor
      for (const t of this.telegraphs) {
        if (!Number.isFinite(t.duration) || t.duration <= 0) continue;
        const progress = Math.max(0, Math.min(1, 1 - Math.max(0, t.timer / t.duration)));
        ctx.save();
        try {
          if (t.shape === 'circle') {
            const outerR = Math.max(0, t.radius);
            const innerR = Math.max(0, outerR * progress);
            if (outerR > 0) {
              ctx.translate(t.x, t.y);
              ctx.scale(1, 0.65);
              ctx.strokeStyle = `rgba(223, 47, 77, ${0.55 + progress * 0.45})`;
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(0, 0, outerR, 0, Math.PI * 2);
              ctx.stroke();

              if (innerR > 0) {
                ctx.fillStyle = `rgba(223, 47, 77, ${0.14 + progress * 0.28})`;
                ctx.beginPath();
                ctx.arc(0, 0, innerR, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          } else {
            ctx.translate(t.x, t.y);
            ctx.rotate(t.angle);
            ctx.fillStyle = `rgba(223, 47, 77, ${0.14 + progress * 0.28})`;
            ctx.fillRect(0, -t.width / 2, t.length, t.width);
            ctx.strokeStyle = `rgba(255, 100, 125, ${0.5 + progress * 0.5})`;
            ctx.lineWidth = 2;
            ctx.strokeRect(0, -t.width / 2, t.length, t.width);
            // Inner charge bar
            ctx.fillStyle = 'rgba(255, 214, 224, 0.45)';
            ctx.fillRect(0, -3, t.length * progress, 6);
          }
        } finally {
          ctx.restore();
        }
      }

      // Exploder warning fuse telegraph rings
      for (const e of this.enemies) {
        if (e.kind === 'exploder' && e.fuseTimer >= 0) {
          const progress = Math.max(0, Math.min(1, 1 - e.fuseTimer / 0.85));
          ctx.save();
          try {
            ctx.translate(e.x, e.y);
            ctx.scale(1, 0.65);
            ctx.strokeStyle = `rgba(255, 107, 74, ${0.45 + progress * 0.55})`;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(0, 0, 115, 0, Math.PI * 2);
            ctx.stroke();
            const innerR = 115 * progress;
            if (innerR > 0) {
              ctx.fillStyle = `rgba(255, 77, 109, ${0.12 + progress * 0.22})`;
              ctx.beginPath();
              ctx.arc(0, 0, innerR, 0, Math.PI * 2);
              ctx.fill();
            }
          } finally {
            ctx.restore();
          }
        }
      }

      for (const wave of this.shockwaves) {
        if (!Number.isFinite(wave.radius) || wave.radius <= 0 || !Number.isFinite(wave.maxLife) || wave.maxLife <= 0) {
          continue;
        }
        const ratio = Math.max(0, Math.min(1, wave.life / wave.maxLife));
        ctx.save();
        try {
          ctx.translate(wave.x, wave.y);
          ctx.scale(1, 0.58);
          ctx.globalAlpha = ratio * 0.92;
          ctx.strokeStyle = wave.color;
          ctx.lineWidth = wave.isRune ? 4.5 : 3;
          ctx.beginPath();
          ctx.arc(0, 0, wave.radius, 0, Math.PI * 2);
          ctx.stroke();

          if (wave.isRune) {
            ctx.rotate(this.worldTime * 1.1);
            ctx.strokeStyle = 'rgba(228, 223, 234, 0.55)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(0, 0, wave.radius * 0.8, 0, Math.PI * 2);
            ctx.stroke();
            for (let k = 0; k < 6; k++) {
              const a = (k * Math.PI) / 3;
              ctx.beginPath();
              ctx.moveTo(Math.cos(a) * wave.radius * 0.35, Math.sin(a) * wave.radius * 0.35);
              ctx.lineTo(Math.cos(a) * wave.radius * 0.94, Math.sin(a) * wave.radius * 0.94);
              ctx.stroke();
            }
          }
        } finally {
          ctx.restore();
        }
      }

      this.drawQueueLen = 0;

      for (let i = 0; i < this.pillars.length; i++) {
        const pillar = this.pillars[i];
        this.pushDraw(pillar.y, 'pillar', pillar);
      }
      for (let i = 0; i < this.torches.length; i++) {
        const torch = this.torches[i];
        this.pushDraw(torch.y, 'torch', torch);
      }
      for (let i = 0; i < this.worldEvents.length; i++) {
        const ev = this.worldEvents[i];
        if (!ev.opened) this.pushDraw(ev.y, 'event', ev);
      }
      for (let i = 0; i < this.orbs.length; i++) {
        const orb = this.orbs[i];
        this.pushDraw(orb.y, 'orb', orb);
      }
      for (let i = 0; i < this.dyingEnemies.length; i++) {
        const d = this.dyingEnemies[i];
        this.pushDraw(d.y, 'dying', d);
      }
      for (let i = 0; i < this.enemies.length; i++) {
        const enemy = this.enemies[i];
        this.pushDraw(enemy.y, 'enemy', enemy);
      }
      if (this.boss) {
        this.pushDraw(this.boss.y, 'boss', this.boss);
      }
      for (let i = 0; i < this.afterimages.length; i++) {
        const img = this.afterimages[i];
        this.pushDraw(img.y - 2, 'afterimage', img);
      }
      this.pushDraw(this.player.y, 'player', this.player);

      // Trim unused tail references only if length shrunk dramatically, and sort active slice via insertion sort (nearly sorted per frame = O(n), zero allocations)
      const q = this.drawQueue;
      const qLen = this.drawQueueLen;
      for (let i = 1; i < qLen; i++) {
        const cur = q[i];
        let j = i - 1;
        while (j >= 0 && q[j].y > cur.y) {
          q[j + 1] = q[j];
          j--;
        }
        q[j + 1] = cur;
      }

      for (let i = 0; i < qLen; i++) {
        const entry = q[i];
        ctx.save();
        try {
          switch (entry.kind) {
            case 'pillar':
              this.drawStageProp(ctx, entry.ref as PillarObstacle, stage);
              break;
            case 'torch':
              this.drawTorch(ctx, entry.ref as TorchProp, stage);
              break;
            case 'event':
              this.drawWorldEvent(ctx, entry.ref as WorldEventProp);
              break;
            case 'orb':
              this.drawOrb(ctx, entry.ref as BloodOrb);
              break;
            case 'dying':
              this.drawDyingEnemy(ctx, entry.ref as DyingEnemyEffect);
              break;
            case 'enemy':
              this.drawEnemy(ctx, entry.ref as EnemyEntity);
              break;
            case 'boss':
              this.drawBoss(ctx, entry.ref as BossEntity);
              break;
            case 'afterimage':
              this.drawAfterimage(ctx, entry.ref as Afterimage);
              break;
            case 'player':
              this.drawPlayer(ctx);
              break;
          }
        } catch (err) {
          console.error('BLOOD REAPER entity draw error:', err);
        } finally {
          ctx.restore();
        }
      }

      if (this.storm.activeTimer > 0) {
        ctx.save();
        try {
          this.drawBloodStorm(ctx);
        } finally {
          ctx.restore();
        }
      }
      for (const proj of this.projectiles) {
        ctx.save();
        try {
          this.drawProjectile(ctx, proj);
        } finally {
          ctx.restore();
        }
      }
      for (const ep of this.enemyProjectiles) {
        ctx.save();
        try {
          this.drawEnemyProjectile(ctx, ep);
        } finally {
          ctx.restore();
        }
      }
      for (const slash of this.slashes) {
        ctx.save();
        try {
          this.drawSlash(ctx, slash);
        } finally {
          ctx.restore();
        }
      }

      for (const p of this.particles) {
        if (!Number.isFinite(p.maxLife) || p.maxLife <= 0) continue;
        const a = Math.max(0, Math.min(1, p.life / p.maxLife));
        const r = p.size * a;
        if (!Number.isFinite(r) || r <= 0) continue;
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      for (const ember of this.embers) {
        if (!Number.isFinite(ember.size) || ember.size <= 0) continue;
        ctx.globalAlpha = Math.max(
          0,
          Math.min(1, ember.alpha * (0.55 + 0.45 * Math.sin(this.worldTime * 3 + ember.phase))),
        );
        ctx.fillStyle =
          stage.biome === 'ice'
            ? '#bae6fd'
            : stage.biome === 'hell'
              ? '#fb923c'
              : stage.biome === 'sunken'
                ? '#5eead4'
                : stage.biome === 'village'
                  ? '#bef264'
                  : stage.biome === 'clockwork' || stage.biome === 'heaven' || stage.biome === 'sanctum'
                    ? '#fde047'
                    : stage.biome === 'void' || stage.biome === 'castle'
                      ? '#c084fc'
                      : stage.biome === 'forest' || stage.biome === 'cathedral'
                        ? '#fb7185'
                        : ember.phase > 3.1
                          ? '#f43f5e'
                          : '#e4dfea';
        ctx.beginPath();
        ctx.arc(ember.x, ember.y, ember.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      for (const f of this.floatingNumbers) {
        if (!Number.isFinite(f.maxLife) || f.maxLife <= 0) continue;
        const a = Math.max(0, Math.min(1, f.life / f.maxLife));
        const age = 1 - a;
        // Snappy pop-in spring scale for combat numbers
        const pop = age < 0.16 ? 0.72 + (age / 0.16) * 0.52 : Math.max(1.0, 1.24 - (age - 0.16) * 0.85);
        if (!Number.isFinite(pop) || pop <= 0) continue;
        ctx.save();
        try {
          ctx.translate(f.x, f.y);
          ctx.scale(pop, pop);
          ctx.globalAlpha = Math.min(1, a * 1.35);
          ctx.font = `700 ${Math.round(18 * f.scale)}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.strokeStyle = 'rgba(16, 13, 20, 0.94)';
          ctx.lineWidth = 4;
          ctx.strokeText(f.text, 0, 0);
          ctx.fillStyle = f.color;
          ctx.fillText(f.text, 0, 0);
        } finally {
          ctx.restore();
        }
      }
    } finally {
      ctx.restore();
    }

    const vigKey = `${this.width}x${this.height}`;
    if (!this.cachedVigGrad || this.cachedVigKey !== vigKey) {
      const vig = ctx.createRadialGradient(
        this.width / 2,
        this.height / 2,
        Math.max(1, this.height * 0.34),
        this.width / 2,
        this.height / 2,
        Math.max(2, this.width * 0.72),
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(8, 5, 12, 0.74)');
      this.cachedVigGrad = vig;
      this.cachedVigKey = vigKey;
    }
    ctx.fillStyle = this.cachedVigGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    if (this.playerHitVignette > 0) {
      const hitSprite = getRadialGlowSprite('hit_vig', 128, [
        [0, 'rgba(181, 31, 56, 0)'],
        [0.45, 'rgba(181, 31, 56, 0.08)'],
        [1, 'rgba(223, 47, 77, 0.9)'],
      ]);
      if (hitSprite) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.65, this.playerHitVignette * 1.15);
        ctx.drawImage(hitSprite, 0, 0, this.width, this.height);
        ctx.restore();
      }
    }
  }

  private ensureFloorCache(stage: StageConfig): HTMLCanvasElement | null {
    if (this.floorCache && this.floorCacheStage === stage.index) return this.floorCache;
    if (typeof document === 'undefined') return null;

    const off = this.floorCache ?? document.createElement('canvas');
    off.width = WORLD.width;
    off.height = WORLD.height;
    const fctx = off.getContext('2d');
    if (!fctx) return null;

    fctx.clearRect(0, 0, WORLD.width, WORLD.height);
    fctx.fillStyle = stage.palette.floorB;
    fctx.fillRect(72, 92, WORLD.width - 144, WORLD.height - 150);

    const tw = WORLD.tileW;
    const th = WORLD.tileH;
    const maxCol = Math.ceil(WORLD.width / tw);
    const maxRow = Math.ceil(WORLD.height / (th / 2));

    for (let row = 0; row <= maxRow; row++) {
      for (let col = 0; col <= maxCol; col++) {
        const cx = col * tw + (row % 2 === 1 ? tw / 2 : 0);
        const cy = row * (th / 2);
        if (cx < 86 || cx > WORLD.width - 86 || cy < 110 || cy > WORLD.height - 76) continue;

        const checker = (row + col) % 2 === 0;
        const hash = Math.abs(Math.sin(row * 127.1 + col * 311.7) * 43758.5453) % 1;
        fctx.beginPath();
        fctx.moveTo(cx, cy - th / 2);
        fctx.lineTo(cx + tw / 2, cy);
        fctx.lineTo(cx, cy + th / 2);
        fctx.lineTo(cx - tw / 2, cy);
        fctx.closePath();

        fctx.fillStyle = hash < 0.09 ? stage.palette.floorAccent : checker ? stage.palette.floorA : stage.palette.floorB;
        fctx.fill();
        fctx.strokeStyle =
          stage.id === 'blood_forest'
            ? 'rgba(190, 60, 80, 0.06)'
            : 'rgba(228, 223, 234, 0.05)';
        fctx.lineWidth = 1;
        fctx.stroke();
      }
    }

    const centerX = WORLD.width / 2;
    const centerY = WORLD.height / 2 + 12;
    const b = stage.biome;

    // Biome-specific ground details (never just a palette swap)
    if (b === 'city') {
      fctx.fillStyle = 'rgba(228, 223, 234, 0.1)';
      for (let rx = 180; rx < WORLD.width - 200; rx += 92) {
        if (rx > centerX - 180 && rx < centerX + 120) continue;
        fctx.fillRect(rx, centerY - 6, 46, 10);
      }
    } else if (b === 'forest') {
      fctx.strokeStyle = 'rgba(190, 24, 58, 0.18)';
      fctx.lineWidth = 3;
      for (let i = 0; i < 14; i++) {
        const rx = 200 + ((i * 197) % 1400);
        const ry = 180 + ((i * 251) % 820);
        fctx.beginPath();
        fctx.moveTo(rx - 45, ry);
        fctx.quadraticCurveTo(rx, ry + 18, rx + 52, ry - 12);
        fctx.stroke();
      }
    } else if (b === 'village') {
      fctx.strokeStyle = 'rgba(163, 230, 53, 0.1)';
      fctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const wx = 180 + ((i * 173) % 1440);
        const wy = 190 + ((i * 229) % 800);
        fctx.strokeRect(wx - 24, wy - 14, 48, 28);
      }
    } else if (b === 'catacombs') {
      fctx.fillStyle = 'rgba(226, 232, 240, 0.08)';
      for (let gx = 200; gx < WORLD.width - 200; gx += 180) {
        fctx.fillRect(gx - 22, 210, 44, 64);
        fctx.fillRect(gx - 22, WORLD.height - 260, 44, 64);
      }
    } else if (b === 'ice') {
      fctx.strokeStyle = 'rgba(125, 211, 252, 0.18)';
      fctx.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        const ix = 220 + ((i * 233) % 1360);
        const iy = 200 + ((i * 193) % 760);
        fctx.beginPath();
        fctx.moveTo(ix - 55, iy + 18);
        fctx.lineTo(ix, iy - 12);
        fctx.lineTo(ix + 65, iy + 22);
        fctx.stroke();
      }
    } else if (b === 'hell') {
      fctx.strokeStyle = 'rgba(249, 115, 22, 0.28)';
      fctx.lineWidth = 5;
      for (let i = 0; i < 8; i++) {
        const lx = 200 + i * 190;
        fctx.beginPath();
        fctx.moveTo(lx, 140);
        fctx.quadraticCurveTo(lx + (i % 2 === 0 ? 45 : -45), centerY, lx + 20, WORLD.height - 130);
        fctx.stroke();
      }
    } else if (b === 'sunken') {
      fctx.strokeStyle = 'rgba(45, 212, 191, 0.16)';
      fctx.lineWidth = 2;
      for (let r = 280; r <= 620; r += 110) {
        fctx.beginPath();
        fctx.ellipse(centerX, centerY, r, r * 0.56, 0, 0, Math.PI * 2);
        fctx.stroke();
      }
    } else if (b === 'clockwork') {
      fctx.save();
      fctx.translate(centerX, centerY);
      fctx.scale(1, 0.56);
      fctx.strokeStyle = 'rgba(251, 191, 36, 0.2)';
      fctx.lineWidth = 4;
      for (const gr of [290, 420]) {
        fctx.beginPath();
        fctx.arc(0, 0, gr, 0, Math.PI * 2);
        fctx.stroke();
        for (let t = 0; t < 16; t++) {
          const a = (t * Math.PI * 2) / 16;
          fctx.beginPath();
          fctx.moveTo(Math.cos(a) * (gr - 14), Math.sin(a) * (gr - 14));
          fctx.lineTo(Math.cos(a) * (gr + 16), Math.sin(a) * (gr + 16));
          fctx.stroke();
        }
      }
      fctx.restore();
    } else if (b === 'cathedral') {
      // Crimson carpet runner along central nave
      fctx.fillStyle = 'rgba(190, 18, 60, 0.22)';
      fctx.fillRect(centerX - 64, 110, 128, WORLD.height - 190);
      fctx.strokeStyle = 'rgba(251, 191, 36, 0.26)';
      fctx.lineWidth = 3;
      fctx.strokeRect(centerX - 64, 110, 128, WORLD.height - 190);
    } else if (b === 'void') {
      fctx.fillStyle = 'rgba(165, 180, 252, 0.2)';
      for (let i = 0; i < 65; i++) {
        const sx = 110 + ((i * 271) % 1580);
        const sy = 120 + ((i * 199) % 940);
        fctx.fillRect(sx, sy, (i % 3) + 1.5, (i % 3) + 1.5);
      }
    } else if (b === 'battlefield') {
      // Fallen sword scars
      fctx.strokeStyle = 'rgba(248, 113, 113, 0.16)';
      fctx.lineWidth = 2.5;
      for (let i = 0; i < 18; i++) {
        const sx = 180 + ((i * 211) % 1440);
        const sy = 180 + ((i * 167) % 820);
        fctx.beginPath();
        fctx.moveTo(sx - 20, sy + 14);
        fctx.lineTo(sx + 24, sy - 16);
        fctx.stroke();
      }
    } else if (b === 'dragon') {
      // Giant skeletal rib arcs around the nest
      fctx.strokeStyle = 'rgba(240, 171, 252, 0.14)';
      fctx.lineWidth = 8;
      for (let i = -2; i <= 2; i++) {
        fctx.beginPath();
        fctx.ellipse(centerX + i * 160, centerY, 90, 240, 0.2 * i, 0, Math.PI * 2);
        fctx.stroke();
      }
    } else if (b === 'heaven' || b === 'sanctum') {
      // Golden marble halo floor inlay
      fctx.save();
      fctx.translate(centerX, centerY);
      fctx.scale(1, 0.56);
      fctx.strokeStyle = b === 'sanctum' ? 'rgba(251, 191, 36, 0.3)' : 'rgba(254, 240, 138, 0.24)';
      fctx.lineWidth = 3;
      fctx.beginPath();
      fctx.arc(0, 0, 350, 0, Math.PI * 2);
      fctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI * 2) / 12;
        fctx.beginPath();
        fctx.moveTo(Math.cos(a) * 210, Math.sin(a) * 210);
        fctx.lineTo(Math.cos(a) * 350, Math.sin(a) * 350);
        fctx.stroke();
      }
      fctx.restore();
    }

    fctx.save();
    fctx.translate(centerX, centerY);
    fctx.scale(1, 0.56);

    const crestGlow = fctx.createRadialGradient(0, 0, 20, 0, 0, 260);
    crestGlow.addColorStop(0, stage.palette.skyGlow);
    crestGlow.addColorStop(1, 'rgba(16, 13, 20, 0)');
    fctx.fillStyle = crestGlow;
    fctx.beginPath();
    fctx.arc(0, 0, 260, 0, Math.PI * 2);
    fctx.fill();

    fctx.strokeStyle = stage.palette.border;
    fctx.lineWidth = 3;
    fctx.beginPath();
    fctx.arc(0, 0, 210, 0, Math.PI * 2);
    fctx.stroke();

    if (b === 'castle' || b === 'sanctum' || b === 'cathedral') {
      fctx.fillStyle = stage.palette.floorAccent;
      fctx.beginPath();
      fctx.arc(0, 0, 118, 0, Math.PI * 2);
      fctx.fill();
      fctx.strokeStyle = b === 'sanctum' ? '#fbbf24' : '#df2f4d';
      fctx.lineWidth = 3;
      fctx.stroke();
    }

    fctx.strokeStyle = 'rgba(228, 223, 234, 0.14)';
    fctx.lineWidth = 1.5;
    fctx.beginPath();
    fctx.arc(0, 0, 174, 0, Math.PI * 2);
    fctx.stroke();

    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      fctx.beginPath();
      fctx.moveTo(Math.cos(a) * 140, Math.sin(a) * 140);
      fctx.lineTo(Math.cos(a) * 210, Math.sin(a) * 210);
      fctx.stroke();
    }
    fctx.restore();

    fctx.strokeStyle = stage.palette.floorAccent;
    fctx.lineWidth = 6;
    fctx.strokeRect(72, 92, WORLD.width - 144, WORLD.height - 150);
    fctx.strokeStyle = stage.palette.border;
    fctx.lineWidth = 1.5;
    fctx.strokeRect(80, 100, WORLD.width - 160, WORLD.height - 166);

    this.floorCache = off;
    this.floorCacheStage = stage.index;
    return off;
  }

  private renderFloor(
    ctx: CanvasRenderingContext2D,
    camLeft: number,
    camTop: number,
    stage: StageConfig,
  ): void {
    const cached = this.ensureFloorCache(stage);
    if (!cached) return;
    const left = Math.max(0, Math.floor(camLeft));
    const top = Math.max(0, Math.floor(camTop));
    const right = Math.min(WORLD.width, Math.ceil(camLeft + this.width + 2));
    const bottom = Math.min(WORLD.height, Math.ceil(camTop + this.height + 2));
    const sw = right - left;
    const sh = bottom - top;
    if (sw > 0 && sh > 0) {
      ctx.drawImage(cached, left, top, sw, sh, left, top, sw, sh);
    }
  }

  private drawWorldEvent(ctx: CanvasRenderingContext2D, ev: WorldEventProp): void {
    const pulse = 0.85 + 0.15 * Math.sin(ev.pulsePhase);
    const color = ev.kind === 'chest' ? '#fbbf24' : ev.kind === 'shrine_heal' ? '#5eead4' : '#fb7185';
    ctx.save();
    ctx.translate(ev.x, ev.y);

    const glowSprite = getRadialGlowSprite(
      `ev_${ev.kind}`,
      96,
      ev.kind === 'chest'
        ? [
            [0, 'rgba(251,191,36,0.45)'],
            [1, 'rgba(16,13,20,0)'],
          ]
        : ev.kind === 'shrine_heal'
          ? [
              [0, 'rgba(94,234,212,0.4)'],
              [1, 'rgba(16,13,20,0)'],
            ]
          : [
              [0, 'rgba(251,113,133,0.45)'],
              [1, 'rgba(16,13,20,0)'],
            ],
    );
    if (glowSprite) {
      const r = 48 * pulse;
      ctx.drawImage(glowSprite, -r, -12 - r, r * 2, r * 2);
    }

    if (ev.kind === 'chest') {
      ctx.fillStyle = '#3b2416';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.4;
      ctx.fillRect(-18, -22, 36, 22);
      ctx.strokeRect(-18, -22, 36, 22);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-18, -14, 36, 4);
      ctx.fillRect(-4, -17, 8, 9);
    } else {
      ctx.fillStyle = '#1b1426';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, -4, 22, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -42 * pulse);
      ctx.lineTo(10, -18);
      ctx.lineTo(0, -8);
      ctx.lineTo(-10, -18);
      ctx.closePath();
      ctx.fill();
    }

    ctx.font = '700 11px "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(16,13,20,0.92)';
    ctx.lineWidth = 3;
    const label = ev.kind === 'chest' ? '보물 상자' : ev.kind === 'shrine_heal' ? '치유의 샘' : '피의 제단';
    ctx.strokeText(label, 0, -48);
    ctx.fillText(label, 0, -48);
    ctx.restore();
  }

  private drawStageProp(ctx: CanvasRenderingContext2D, p: PillarObstacle, stage: StageConfig): void {
    const b = stage.biome;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(p.x + 10, p.y + 8, p.radius * 1.4, p.radius * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();

    if ((b === 'forest' || b === 'village') && !p.broken) {
      // Twisted crimson/moss tree
      ctx.fillStyle = b === 'village' ? '#24221a' : '#241016';
      ctx.fillRect(p.x - 14, p.y - p.height + 36, 28, p.height - 36);
      const cy = p.y - p.height + 24;
      ctx.fillStyle = b === 'village' ? '#2e3824' : '#6f1428';
      ctx.beginPath();
      ctx.arc(p.x - 24, cy + 10, 36, 0, Math.PI * 2);
      ctx.arc(p.x + 26, cy + 12, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = b === 'village' ? '#3f4f2e' : '#9f1c37';
      ctx.beginPath();
      ctx.arc(p.x, cy - 10, 42, 0, Math.PI * 2);
      ctx.fill();
    } else if (b === 'castle' || b === 'cathedral' || b === 'ice' || b === 'void') {
      // Column topped with glowing biome crystal
      const w = p.radius * 1.6;
      const h = p.height;
      const grad = ctx.createLinearGradient(p.x - w / 2, p.y - h, p.x + w / 2, p.y);
      grad.addColorStop(0, stage.palette.floorAccent);
      grad.addColorStop(1, stage.palette.baseBg);
      ctx.fillStyle = grad;
      ctx.fillRect(p.x - w / 2, p.y - h, w, h);

      ctx.fillStyle = stage.bossAccentColor;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - h - 28);
      ctx.lineTo(p.x + 15, p.y - h + 6);
      ctx.lineTo(p.x, p.y - h + 18);
      ctx.lineTo(p.x - 15, p.y - h + 6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - h - 22);
      ctx.lineTo(p.x + 5, p.y - h + 2);
      ctx.lineTo(p.x, p.y - h + 8);
      ctx.closePath();
      ctx.fill();
    } else if (b === 'clockwork') {
      // Standing brass gear monument
      const w = p.radius * 1.5;
      const h = p.height;
      ctx.fillStyle = '#2d2318';
      ctx.fillRect(p.x - w / 2, p.y - h, w, h);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y - h, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x, p.y - h, 10, 0, Math.PI * 2);
      ctx.stroke();
    } else if (b === 'battlefield') {
      // Giant fallen greatsword monument
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.broken ? 0.22 : -0.14);
      ctx.fillStyle = '#475569';
      ctx.fillRect(-10, -p.height, 20, p.height);
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(-30, -p.height + 28, 60, 10);
      ctx.restore();
    } else if (b === 'hell' || b === 'dragon') {
      // Volcanic obsidian spire / dragon rib horn
      ctx.fillStyle = b === 'hell' ? '#2c120d' : '#25152c';
      ctx.strokeStyle = stage.bossAccentColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x - 24, p.y);
      ctx.lineTo(p.x - 8, p.y - p.height);
      ctx.lineTo(p.x + 12, p.y - p.height + 16);
      ctx.lineTo(p.x + 24, p.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // City, Catacombs, Sunken, Heaven, Sanctum architectural pillar
      const w = p.radius * 1.65;
      const h = p.height;
      const grad = ctx.createLinearGradient(p.x - w / 2, p.y - h, p.x + w / 2, p.y);
      grad.addColorStop(0, b === 'heaven' ? '#4a4354' : stage.palette.floorAccent);
      grad.addColorStop(0.55, stage.palette.floorA);
      grad.addColorStop(1, stage.palette.baseBg);
      ctx.fillStyle = grad;
      ctx.fillRect(p.x - w / 2, p.y - h, w, h);

      ctx.fillStyle = b === 'sanctum' ? '#fbbf24' : p.broken ? stage.palette.floorAccent : stage.palette.border;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - h, w * 0.56, p.radius * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = stage.palette.border;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawTorch(ctx: CanvasRenderingContext2D, t: TorchProp, stage: StageConfig): void {
    const flameColor = stage.bossAccentColor || PALETTE.crimsonBright;
    const flicker = 0.86 + 0.14 * Math.sin(this.worldTime * 8 + t.phase);
    const glowR = Math.max(8, 145 * flicker);
    ctx.save();
    const torchGlow = getRadialGlowSprite(`torch_${stage.index}`, 96, [
      [0, stage.palette.skyGlow],
      [1, 'rgba(16, 13, 20, 0)'],
    ]);
    if (torchGlow) {
      ctx.drawImage(torchGlow, t.x - glowR, t.y - 10 - glowR, glowR * 2, glowR * 2);
    }

    ctx.fillStyle = '#18121f';
    ctx.fillRect(t.x - 4, t.y - 44, 8, 44);
    ctx.fillStyle = '#33253d';
    ctx.beginPath();
    ctx.ellipse(t.x, t.y - 44, 14, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = flameColor;
    ctx.beginPath();
    ctx.moveTo(t.x - 8, t.y - 44);
    ctx.quadraticCurveTo(t.x - 2, t.y - 72 * flicker, t.x, t.y - 74 * flicker);
    ctx.quadraticCurveTo(t.x + 8, t.y - 60 * flicker, t.x + 8, t.y - 44);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(t.x, t.y - 51, Math.max(0.5, 3.6 * flicker), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawBoss(ctx: CanvasRenderingContext2D, b: BossEntity): void {
    const bob = Math.sin(b.animTime * 2.8) * 6;
    const isDying = b.dyingTimer > 0;
    const deathFade = isDying ? Math.max(0.15, b.dyingTimer / 1.4) : 1;
    const popScale = (b.hurtPop > 0 ? 1 + (b.hurtPop / 0.12) * 0.14 : 1) * (isDying ? 0.65 + deathFade * 0.45 : 1);
    const isHit = b.hitFlash > 0;
    const accent = b.accentColor || '#df2f4d';

    ctx.save();
    ctx.globalAlpha = deathFade;

    // Ground boss aura ring
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 8, b.radius * 1.15, b.radius * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = b.phase === 2 ? '#fbbf24' : accent;
    ctx.lineWidth = b.phase === 2 ? 3.2 : 2.2;
    ctx.stroke();

    ctx.translate(b.x, b.y - 48 + bob);
    ctx.scale(popScale, popScale);

    // Radiating aura glow (pre-rendered offscreen sprite)
    const auraR = b.radius * 2.25;
    const bossGlow = getRadialGlowSprite(
      isHit ? 'boss_hit_white' : `boss_aura_${accent}`,
      128,
      [
        [0, isHit ? 'rgba(255,255,255,0.85)' : `${accent}66`],
        [1, 'rgba(16,13,20,0)'],
      ],
    );
    if (bossGlow) {
      ctx.drawImage(bossGlow, -auraR, -auraR, auraR * 2, auraR * 2);
    }

    const isWinged =
      b.kind === 'first_sin' ||
      b.kind === 'dread_wyrm' ||
      b.kind === 'fallen_seraph' ||
      b.kind === 'void_devourer';
    const isArmored =
      b.kind === 'blood_knight' ||
      b.kind === 'abyss_warden' ||
      b.kind === 'ash_executioner' ||
      b.kind === 'ruin_warlord';
    const isEmperor = b.kind === 'death_emperor';

    if (isWinged) {
      // Winged seraph / dragon / void devourer
      const wingSpan = b.kind === 'dread_wyrm' ? 112 : b.kind === 'fallen_seraph' ? 104 : 92;
      ctx.fillStyle = isHit ? '#ffffff' : b.phase === 2 ? '#3f0e22' : '#1f1224';
      ctx.strokeStyle = b.phase === 2 ? '#fbbf24' : accent;
      ctx.lineWidth = 2.6;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * 12, -10);
        ctx.lineTo(side * wingSpan, -52 + Math.sin(b.animTime * 4) * 8);
        ctx.lineTo(side * (wingSpan - 24), 14);
        ctx.lineTo(side * 18, 22);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = isHit ? '#ffffff' : '#160d1f';
      ctx.beginPath();
      ctx.moveTo(0, -52);
      ctx.lineTo(30, 40);
      ctx.lineTo(-30, 40);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Broken / radiant halo
      ctx.strokeStyle = b.kind === 'fallen_seraph' ? '#fde047' : accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -56, 25, 0, Math.PI * 2);
      ctx.stroke();
    } else if (isArmored) {
      // Horned plate knight / executioner / warlord
      ctx.fillStyle = isHit ? '#ffffff' : '#2a1220';
      ctx.beginPath();
      ctx.moveTo(-36, -34);
      ctx.lineTo(36, -34);
      ctx.lineTo(44, 42);
      ctx.lineTo(-44, 42);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = isHit ? '#ffffff' : '#1a1224';
      ctx.strokeStyle = b.phase === 2 ? '#fbbf24' : accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(-32, -38, 64, 74, 10);
      } else {
        ctx.rect(-32, -38, 64, 74);
      }
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isHit ? '#ffffff' : '#241628';
      ctx.beginPath();
      ctx.arc(0, -44, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-16, -48);
      ctx.lineTo(-36, -80);
      ctx.lineTo(-6, -56);
      ctx.moveTo(16, -48);
      ctx.lineTo(36, -80);
      ctx.lineTo(6, -56);
      ctx.fill();

      ctx.save();
      ctx.translate(40, 0);
      ctx.rotate(Math.sin(b.animTime * 2) * 0.26 - 0.3);
      ctx.fillStyle = b.phase === 2 ? accent : '#e4dfea';
      ctx.fillRect(-5, -76, 10, 92);
      ctx.fillStyle = accent;
      ctx.fillRect(-16, 12, 32, 8);
      ctx.restore();
    } else {
      // Floating sovereign / chrono arbiter / frost / cardinal / pontiff / death emperor
      ctx.strokeStyle = b.phase === 2 ? '#fbbf24' : accent;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, -6, isEmperor ? 66 : 58, 0, Math.PI * 2);
      ctx.stroke();

      if (b.kind === 'chrono_arbiter') {
        ctx.save();
        ctx.rotate(b.animTime * 0.9);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -46);
        ctx.moveTo(0, 0);
        ctx.lineTo(30, 8);
        ctx.stroke();
        ctx.restore();
      }

      if (isEmperor || b.kind === 'crimson_cardinal' || b.kind === 'frost_sovereign') {
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(side * 60, -10);
          ctx.rotate(b.animTime * 2.5 * side);
          this.drawScytheGraphic(ctx, isEmperor ? 1.05 : 0.85);
          ctx.restore();
        }
      }

      ctx.fillStyle = isHit ? '#ffffff' : '#140c21';
      ctx.strokeStyle = b.phase === 2 ? '#fbbf24' : accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -58);
      ctx.lineTo(44, 48);
      ctx.lineTo(-44, 48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isEmperor ? '#fbbf24' : accent;
      ctx.beginPath();
      ctx.moveTo(-22, -56);
      ctx.lineTo(-14, -80);
      ctx.lineTo(-5, -62);
      ctx.lineTo(0, -88);
      ctx.lineTo(5, -62);
      ctx.lineTo(14, -80);
      ctx.lineTo(22, -56);
      ctx.closePath();
      ctx.fill();
    }

    if (!isHit) {
      ctx.fillStyle = isEmperor ? '#df2f4d' : accent;
      ctx.fillRect(-11, -34, 7, 5);
      ctx.fillRect(4, -34, 7, 5);
    }

    ctx.restore();
  }

  private drawEnemyProjectile(ctx: CanvasRenderingContext2D, ep: EnemyProjectile): void {
    const r = ep.radius * 1.9;
    const glow = getRadialGlowSprite(`eproj_${ep.color}`, 64, [
      [0, '#ffe4ea'],
      [0.45, ep.color],
      [1, 'rgba(181,31,56,0)'],
    ]);
    if (glow) {
      ctx.drawImage(glow, ep.x - r, ep.y - r, r * 2, r * 2);
    } else {
      ctx.fillStyle = ep.color;
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, ep.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawOrb(ctx: CanvasRenderingContext2D, orb: BloodOrb): void {
    const bob = Math.sin(orb.bobPhase) * 4;
    const oy = orb.y - 14 + bob;
    const glow = getRadialGlowSprite('blood_orb', 48, [
      [0, '#ffd6e0'],
      [0.4, PALETTE.crimsonBright],
      [1, 'rgba(181, 31, 56, 0)'],
    ]);
    if (glow) {
      ctx.drawImage(glow, orb.x - 16, oy - 16, 32, 32);
    } else {
      ctx.fillStyle = PALETTE.crimsonBright;
      ctx.beginPath();
      ctx.arc(orb.x, oy, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawDyingEnemy(ctx: CanvasRenderingContext2D, d: DyingEnemyEffect): void {
    if (!Number.isFinite(d.maxLife) || d.maxLife <= 0 || !Number.isFinite(d.radius) || d.radius <= 0) {
      return;
    }
    const t = Math.max(0, Math.min(1, d.life / d.maxLife));
    if (t <= 0) return;
    ctx.save();
    ctx.translate(d.x, d.y - 20);
    ctx.rotate(d.spin * (1 - t));
    ctx.scale(t * 1.15, t * 1.15);
    ctx.globalAlpha = t;
    ctx.fillStyle = PALETTE.crimsonBright;
    ctx.beginPath();
    ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity): void {
    const bob = Math.sin(e.phase * 1.9) * (e.kind === 'tank' ? 2 : 5);
    const popScale = e.hurtPop > 0 ? 1 + (e.hurtPop / 0.14) * 0.22 : 1;
    const isHit = e.hitFlash > 0;

    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + 4, e.radius * 0.95, e.radius * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
    if (e.isElite) {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    const bodyY = e.y - (e.kind === 'tank' ? 30 : 24) + bob;
    const fill = isHit ? '#ffffff' : e.color || '#241a2b';
    const edge = isHit ? '#ffffff' : e.isElite ? '#fbbf24' : e.accentColor || '#8b5cf6';
    const motif = e.motif ?? (e.kind === 'tank' ? 'armored' : e.kind === 'hunter' ? 'beast' : e.kind === 'exploder' ? 'volatile' : 'wraith');

    ctx.save();
    ctx.translate(e.x, bodyY);
    ctx.scale(popScale, popScale);

    if (motif === 'winged' || motif === 'seraph') {
      ctx.fillStyle = fill;
      ctx.strokeStyle = edge;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -e.radius);
      ctx.lineTo(e.radius * 1.45, -e.radius * 0.6);
      ctx.lineTo(e.radius * 0.8, e.radius * 0.4);
      ctx.lineTo(0, e.radius * 0.85);
      ctx.lineTo(-e.radius * 0.8, e.radius * 0.4);
      ctx.lineTo(-e.radius * 1.45, -e.radius * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (motif === 'seraph' && !isHit) {
        ctx.strokeStyle = edge;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -e.radius - 6, 9, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (motif === 'crystalline' || motif === 'clock') {
      ctx.fillStyle = fill;
      ctx.strokeStyle = edge;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -e.radius - 5);
      ctx.lineTo(e.radius * 0.95, 0);
      ctx.lineTo(0, e.radius + 4);
      ctx.lineTo(-e.radius * 0.95, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (motif === 'clock' && !isHit) {
        ctx.strokeStyle = edge;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -e.radius * 0.6);
        ctx.moveTo(0, 0);
        ctx.lineTo(e.radius * 0.45, 2);
        ctx.stroke();
      }
    } else if (motif === 'bone') {
      ctx.fillStyle = fill;
      ctx.strokeStyle = edge;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -3, e.radius * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-e.radius * 0.45, e.radius * 0.15, e.radius * 0.9, e.radius * 0.52);
    } else if (motif === 'armored') {
      ctx.fillStyle = fill;
      ctx.strokeStyle = edge;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(-e.radius * 0.9, -e.radius * 0.95, e.radius * 1.8, e.radius * 1.85, 8);
      } else {
        ctx.rect(-e.radius * 0.9, -e.radius * 0.95, e.radius * 1.8, e.radius * 1.85);
      }
      ctx.fill();
      ctx.stroke();
    } else if (motif === 'volatile' || motif === 'flame') {
      const pulsing =
        e.fuseTimer >= 0
          ? 1 + Math.sin(this.worldTime * 36) * 0.16
          : 1 + Math.sin(this.worldTime * 6) * 0.06;
      ctx.scale(pulsing, pulsing);
      ctx.fillStyle = isHit ? '#ffffff' : e.fuseTimer >= 0 ? '#ff6b4a' : fill;
      ctx.strokeStyle = edge;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (motif === 'beast') {
      ctx.fillStyle = fill;
      ctx.strokeStyle = edge;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -e.radius - 6);
      ctx.lineTo(e.radius * 0.5, -e.radius + 3);
      ctx.lineTo(e.radius * 1.25, -4);
      ctx.lineTo(e.radius * 0.45, e.radius);
      ctx.lineTo(-e.radius * 0.45, e.radius);
      ctx.lineTo(-e.radius * 1.25, -4);
      ctx.lineTo(-e.radius * 0.5, -e.radius + 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = fill;
      ctx.strokeStyle = edge;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -e.radius - 4);
      ctx.quadraticCurveTo(e.radius * 1.1, -2, e.radius * 0.65, e.radius + 3);
      ctx.lineTo(0, e.radius * 0.62);
      ctx.lineTo(-e.radius * 0.65, e.radius + 3);
      ctx.quadraticCurveTo(-e.radius * 1.1, -2, 0, -e.radius - 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    if (!isHit) {
      ctx.fillStyle = edge;
      ctx.fillRect(-6, -4, 4, 3);
      ctx.fillRect(2, -4, 4, 3);
    }
    ctx.restore();

    if (e.hp < e.maxHp || e.kind === 'tank' || e.isElite) {
      const bw = e.isElite ? 58 : e.kind === 'tank' ? 54 : 38;
      const ratio = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = 'rgba(16,13,20,0.88)';
      ctx.fillRect(e.x - bw / 2, bodyY - e.radius - 14, bw, 5);
      ctx.fillStyle = e.isElite ? '#fbbf24' : e.kind === 'exploder' ? '#fb923c' : PALETTE.crimsonBright;
      ctx.fillRect(e.x - bw / 2 + 1, bodyY - e.radius - 13, (bw - 2) * ratio, 3);
    }
  }

  private drawAfterimage(ctx: CanvasRenderingContext2D, img: Afterimage): void {
    const sprite = this.sprites.alert || this.sprites.idle;
    if (!sprite || !sprite.complete || sprite.naturalWidth <= 0 || sprite.naturalHeight <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, img.alpha * 0.65));
    ctx.translate(img.x, img.y);
    ctx.scale(img.facing === 1 ? -1 : 1, 1);
    const drawH = 126;
    const drawW = (sprite.naturalWidth / sprite.naturalHeight) * drawH;
    ctx.drawImage(sprite, -drawW / 2, -drawH + 8, drawW, drawH);
    ctx.restore();
  }

  private drawScytheGraphic(ctx: CanvasRenderingContext2D, scale = 1): void {
    ctx.save();
    ctx.scale(scale, scale);

    ctx.strokeStyle = '#3b2b44';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-26, 20);
    ctx.lineTo(38, -28);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.crimsonBright;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(14, -10);
    ctx.lineTo(28, -20);
    ctx.stroke();

    ctx.fillStyle = PALETTE.silver;
    ctx.strokeStyle = PALETTE.crimsonBright;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(38, -28);
    ctx.quadraticCurveTo(68, -12, 54, 24);
    ctx.quadraticCurveTo(50, -6, 28, -20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawBloodStorm(ctx: CanvasRenderingContext2D): void {
    for (let b = 0; b < this.storm.bladeCount; b++) {
      const a = this.storm.angle + (b * Math.PI * 2) / this.storm.bladeCount;
      const bx = this.player.x + Math.cos(a) * this.storm.orbitRadius;
      const by = this.player.y - 16 + Math.sin(a) * this.storm.orbitRadius * 0.68;

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(this.worldTime * 11 + b * 2);
      this.drawScytheGraphic(ctx, 0.72);
      ctx.restore();
    }
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, proj: ProjectileEntity): void {
    ctx.save();
    ctx.translate(proj.x, proj.y);
    ctx.rotate(proj.angle);

    const projGlow = getRadialGlowSprite('player_shot_glow', 64, [
      [0, 'rgba(255, 190, 204, 0.9)'],
      [0.45, 'rgba(223, 47, 77, 0.65)'],
      [1, 'rgba(181, 31, 56, 0)'],
    ]);
    if (projGlow) {
      ctx.drawImage(projGlow, -32, -32, 64, 64);
    }

    ctx.fillStyle = '#ffe4ea';
    ctx.strokeStyle = PALETTE.crimsonBright;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 18, -1.1, 1.1);
    ctx.quadraticCurveTo(6, 0, Math.cos(-1.1) * 18, Math.sin(-1.1) * 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    ctx.save();

    const isDying = p.deathAnimTimer > 0;
    const deathT = isDying ? Math.max(0, p.deathAnimTimer / 0.95) : 1;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 5, 32 * (isDying ? 0.65 + deathT * 0.35 : 1), 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // Skill / Dash / Idle ground ring
    if (p.magicAnimTimer > 0 && !isDying) {
      ctx.strokeStyle = 'rgba(223, 47, 77, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 5, 48 + Math.sin(this.worldTime * 14) * 5, 21, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (!isDying) {
      ctx.strokeStyle =
        p.invulnTimer > 0 && p.dashTimer > 0
          ? 'rgba(228,223,234,0.8)'
          : 'rgba(181, 31, 56, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 5, 38, 16, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (!isDying) {
      ctx.save();
      ctx.translate(p.x, p.y - 4);
      ctx.rotate(p.aimAngle);
      ctx.fillStyle = 'rgba(223, 47, 77, 0.75)';
      ctx.beginPath();
      ctx.moveTo(48, 0);
      ctx.lineTo(39, -5);
      ctx.lineTo(39, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (isDying) {
      ctx.globalAlpha = Math.max(0.18, deathT);
    } else if (p.hitFlash > 0) {
      ctx.globalAlpha = 0.78;
    } else if (p.invulnTimer > 0 && p.dashTimer <= 0 && Math.floor(this.worldTime * 18) % 2 === 0) {
      ctx.globalAlpha = 0.58;
    }

    // Determine explicit animation state (IDLE / WALK / ATTACK / DASH / HIT / SKILL / DEATH)
    let key = 'idle';
    let drawH = 126;
    let bobY = Math.sin(this.worldTime * 3.5) * 2.5;
    let tilt = 0;

    if (isDying) {
      key = 'sit';
      drawH = 114;
      bobY = (1 - deathT) * 14;
      tilt = (1 - deathT) * 0.22 * -p.facing;
    } else if (p.hitRecoilTimer > 0) {
      key = 'alert';
      drawH = 124;
      bobY = -3;
      tilt = -0.18 * p.facing;
    } else if (p.magicAnimTimer > 0) {
      key = 'magic';
      drawH = 148;
      bobY = -9 + Math.sin(this.worldTime * 7) * 4;
    } else if (p.dashTimer > 0) {
      key = 'alert';
      drawH = 132;
      bobY = -6;
      tilt = 0.2 * p.facing;
    } else if (p.attackAnimTimer > 0.04) {
      key = 'alert';
      drawH = 132;
      bobY = -4;
      tilt = 0.1 * p.facing;
    } else if (p.isMoving) {
      key = Math.floor(p.walkCycle) % 2 === 0 ? 'walk1' : 'walk2';
      drawH = 128;
      bobY = Math.abs(Math.sin(p.walkCycle * Math.PI)) * -6;
      tilt = 0.04 * (p.vx >= 0 ? 1 : -1);
    }

    const primary = this.sprites[key];
    const idleSprite = this.sprites.idle;
    const fallbackKey = this.fallbackSprites[key];
    const fallbackIdle = this.fallbackSprites.idle;
    const sprite =
      primary && primary.complete && primary.naturalWidth > 0 && primary.naturalHeight > 0
        ? primary
        : idleSprite && idleSprite.complete && idleSprite.naturalWidth > 0 && idleSprite.naturalHeight > 0
          ? idleSprite
          : fallbackKey && fallbackKey.complete && fallbackKey.naturalWidth > 0 && fallbackKey.naturalHeight > 0
            ? fallbackKey
            : fallbackIdle && fallbackIdle.complete && fallbackIdle.naturalWidth > 0 && fallbackIdle.naturalHeight > 0
              ? fallbackIdle
              : null;

    ctx.imageSmoothingEnabled = !this.settings.pixelCrisp;
    ctx.save();
    ctx.translate(p.x, p.y + bobY);
    if (tilt !== 0) ctx.rotate(tilt);
    if (p.facing === 1 && key !== 'idle') ctx.scale(-1, 1);
    if (sprite) {
      const drawW = (sprite.naturalWidth / sprite.naturalHeight) * drawH;
      ctx.drawImage(sprite, -drawW / 2, -drawH + 10, drawW, drawH);
    } else {
      // Guaranteed silhouette fallback so REI never disappears while sprites decode
      ctx.fillStyle = '#0e0b14';
      ctx.beginPath();
      ctx.roundRect(-14, -70, 28, 44, 8);
      ctx.fill();
      ctx.fillStyle = '#181320';
      ctx.fillRect(-10, -26, 7, 26);
      ctx.fillRect(3, -26, 7, 26);
      ctx.fillStyle = '#e4dfea';
      ctx.beginPath();
      ctx.arc(0, -82, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#df2f4d';
      ctx.fillRect(-7, -84, 5, 4);
      ctx.fillRect(2, -84, 5, 4);
      ctx.beginPath();
      ctx.moveTo(10, -88);
      ctx.lineTo(24, -78);
      ctx.lineTo(14, -68);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Crimson hit-rim flash overlay when damaged
    if (p.hitFlash > 0 && !isDying) {
      const hitGlow = getRadialGlowSprite('player_hit_rim', 96, [
        [0, 'rgba(255, 77, 109, 0.85)'],
        [1, 'rgba(223, 47, 77, 0)'],
      ]);
      if (hitGlow) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p.hitFlash * 2.2);
        ctx.drawImage(hitGlow, p.x - 54, p.y - 96, 108, 108);
        ctx.restore();
      }
    }

    if (!isDying) {
      ctx.save();
      ctx.translate(p.x, p.y - 34 + bobY * 0.5);
      if (p.attackAnimTimer > 0) {
        const t = 1 - p.attackAnimTimer / 0.22;
        const swingOffset = (-1.15 + t * 2.3) * p.attackSwingDir;
        ctx.rotate(p.attackAngle + swingOffset);
        this.drawScytheGraphic(ctx, 1.08);
      } else {
        ctx.rotate(p.aimAngle + 0.45 * p.facing);
        ctx.scale(0.82, 0.82);
        this.drawScytheGraphic(ctx, 1);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private drawSlash(ctx: CanvasRenderingContext2D, s: SlashEffect): void {
    if (!Number.isFinite(s.maxLife) || s.maxLife <= 0 || !Number.isFinite(s.radius) || s.radius <= 0) {
      return;
    }
    const t = Math.max(0, Math.min(1, s.life / s.maxLife));
    if (t <= 0) return;
    ctx.save();
    ctx.translate(s.x, s.y - 26);
    ctx.rotate(s.angle);
    ctx.scale(1, s.swingDir);
    ctx.globalAlpha = t;

    ctx.strokeStyle = PALETTE.crimsonBright;
    ctx.lineWidth = Math.max(0.5, 22 * t);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, s.radius * 0.78, -1.12, 1.12);
    ctx.stroke();

    ctx.strokeStyle = '#ffe4ea';
    ctx.lineWidth = Math.max(0.5, 6 * t);
    ctx.beginPath();
    ctx.arc(0, 0, s.radius * 0.83, -0.95, 0.95);
    ctx.stroke();

    ctx.restore();
  }

  private renderMinimap(): void {
    if (!this.minimapCanvas || !this.minimapCtx || !this.settings.showMinimap) return;
    const mctx = this.minimapCtx;
    const mw = this.minimapCanvas.width;
    const mh = this.minimapCanvas.height;
    const sx = mw / WORLD.width;
    const sy = mh / WORLD.height;

    mctx.clearRect(0, 0, mw, mh);
    mctx.fillStyle = '#120d18';
    mctx.fillRect(0, 0, mw, mh);

    mctx.strokeStyle = 'rgba(228, 223, 234, 0.22)';
    mctx.lineWidth = 1;
    mctx.strokeRect(72 * sx, 92 * sy, (WORLD.width - 144) * sx, (WORLD.height - 150) * sy);

    mctx.strokeStyle = 'rgba(181, 31, 56, 0.45)';
    mctx.beginPath();
    mctx.arc((WORLD.width / 2) * sx, (WORLD.height / 2) * sy, 18, 0, Math.PI * 2);
    mctx.stroke();

    mctx.fillStyle = '#3d2e4c';
    for (const p of this.pillars) {
      mctx.fillRect(p.x * sx - 2.5, p.y * sy - 2.5, 5, 5);
    }

    mctx.fillStyle = '#c084fc';
    for (const orb of this.orbs) {
      mctx.fillRect(orb.x * sx - 1.3, orb.y * sy - 1.3, 2.6, 2.6);
    }

    for (const e of this.enemies) {
      if (e.kind === 'tank') {
        mctx.fillStyle = '#e11d48';
        mctx.fillRect(e.x * sx - 3.5, e.y * sy - 3.5, 7, 7);
      } else if (e.kind === 'exploder') {
        mctx.fillStyle = '#fb923c';
        mctx.beginPath();
        mctx.arc(e.x * sx, e.y * sy, 2.8, 0, Math.PI * 2);
        mctx.fill();
      } else if (e.kind === 'hunter') {
        mctx.fillStyle = '#f43f5e';
        mctx.beginPath();
        mctx.arc(e.x * sx, e.y * sy, 2.4, 0, Math.PI * 2);
        mctx.fill();
      } else {
        mctx.fillStyle = '#a855f7';
        mctx.beginPath();
        mctx.arc(e.x * sx, e.y * sy, 2.2, 0, Math.PI * 2);
        mctx.fill();
      }
    }

    if (this.boss) {
      mctx.fillStyle = '#fbbf24';
      mctx.beginPath();
      mctx.arc(this.boss.x * sx, this.boss.y * sy, 5, 0, Math.PI * 2);
      mctx.fill();
      mctx.strokeStyle = '#df2f4d';
      mctx.lineWidth = 1.5;
      mctx.stroke();
    }

    mctx.fillStyle = PALETTE.silver;
    mctx.beginPath();
    mctx.arc(this.player.x * sx, this.player.y * sy, 3.8, 0, Math.PI * 2);
    mctx.fill();
    mctx.strokeStyle = PALETTE.crimson;
    mctx.lineWidth = 1.5;
    mctx.stroke();
  }

  private getHudSnapshot(): HUDState {
    const stage = this.getStage();
    const wave = this.getCurrentWave();
    const waveProgress = this.bossSpawned ? 1 : Math.min(1, this.stageTime / stage.waveDuration);

    return {
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      xp: this.player.xp,
      xpToNext: this.player.xpToNext,
      level: this.player.level,
      kills: this.player.kills,
      runSouls: this.player.runSouls,
      totalSouls: this.meta.souls,
      survivalTime: this.player.survivalTime,
      expression: this.player.expression,
      stageId: stage.id,
      stageIndex: stage.index,
      zoneName: stage.koreanName,
      act: stage.act,
      difficulty: this.difficulty,
      wave,
      waveProgress,
      boss: this.boss
        ? {
            name: this.boss.koreanName ? `${this.boss.koreanName}` : this.boss.name,
            title: this.boss.title,
            hp: Math.round(this.boss.hp),
            maxHp: this.boss.maxHp,
            phase: this.boss.phase,
          }
        : null,
      bossWarning:
        this.bossWarningTimer > 0 && this.boss
          ? { name: this.boss.koreanName ? `${this.boss.koreanName}` : this.boss.name, title: this.boss.title }
          : null,
      storyBanner:
        this.storyTimer > 0
          ? { title: `제${stage.index}지역 · ${stage.koreanName}`, quote: stage.storyQuote }
          : null,
      skills: this.skills.map((s) => ({ ...s })),
      statusHint: this.statusHint,
      playerHitFlash: this.player.hitFlash,
      lastDropNotice: this.lastDropNotice,
      computedStats: this.getComputedStats(),
    };
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate(this.getHudSnapshot());
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'Escape' && this.running) {
      this.callbacks.onPauseRequest();
      return;
    }
    if (!this.running || this.gameOverTriggered || this.stageClearTriggered) return;
    this.keys.add(e.code);

    if (e.repeat) return;
    if (e.code === 'KeyQ') this.triggerSkill('shot');
    else if (e.code === 'KeyE') this.triggerSkill('storm');
    else if (e.code === 'KeyR') this.triggerSkill('harvest');
    else if (e.code === 'Space') this.triggerSkill('dash');
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleWindowBlur = () => {
    this.keys.clear();
    this.mouseDown = false;
  };

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.keys.clear();
      this.mouseDown = false;
    } else {
      this.lastTime = performance.now();
    }
  };

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handleMouseMove = (e: MouseEvent) => {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.mouseX = ((e.clientX - rect.left) / rect.width) * this.width;
    this.mouseY = ((e.clientY - rect.top) / rect.height) * this.height;
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (e.button !== 0 || !this.running || this.player.deathAnimTimer > 0) return;
    this.handleMouseMove(e);
    this.mouseDown = true;
    this.triggerBasicAttack();
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseDown = false;
  };

  private resize = () => {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nextW = Math.max(320, Math.round(rect.width));
    const nextH = Math.max(180, Math.round(rect.height));
    const targetBufW = Math.round(nextW * dpr);
    const targetBufH = Math.round(nextH * dpr);
    if (this.width !== nextW || this.height !== nextH || this.canvas.width !== targetBufW || this.canvas.height !== targetBufH) {
      this.width = nextW;
      this.height = nextH;
      this.canvas.width = targetBufW;
      this.canvas.height = targetBufH;
      this.cachedSkyKey = '';
      this.cachedVigKey = '';
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.canvas.addEventListener('mousemove', this.handleMouseMove);
    this.canvas.addEventListener('mousedown', this.handleMouseDown);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas);
    }
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('resize', this.resize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.canvas.removeEventListener('mousemove', this.handleMouseMove);
    this.canvas.removeEventListener('mousedown', this.handleMouseDown);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
  }
}
