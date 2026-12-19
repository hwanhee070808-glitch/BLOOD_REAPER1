import React, { useState } from 'react';
import {
  Check,
  Flame,
  Gem,
  Heart,
  Lock,
  Orbit,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Unlock,
  Wind,
  X,
} from 'lucide-react';
import {
  COLLECTION_SPRITES,
  COSTUMES,
  INITIAL_SKILLS,
  META_UPGRADE_DEFS,
  RARITY_CONFIG,
  REI_SPRITES,
} from '../game/constants';
import { ALL_STAGES, DIFFICULTY_CONFIG, STAGE_MONSTERS } from '../game/worldData';
import { getEquipmentSellPrice, getMetaUpgradeCost, rarityRank } from '../game/progression';
import { formatClock } from '../game/storage';
import {
  EquipmentItem,
  MetaProgress,
  MetaUpgradeKey,
  RarityId,
  SkillId,
} from '../game/types';

export type ArchiveTab =
  | 'inventory'
  | 'upgrades'
  | 'codex_monsters'
  | 'codex_bosses'
  | 'codex_items'
  | 'codex_costumes'
  | 'codex_stages'
  | 'character'
  | 'skills'
  | 'lore';

interface CollectionModalProps {
  pixelCrisp: boolean;
  meta: MetaProgress;
  initialTab?: ArchiveTab;
  onEquipItem: (item: EquipmentItem) => void;
  onToggleProtect?: (uid: string) => void;
  onSellItem?: (uid: string) => void;
  onBuyUpgrade: (key: MetaUpgradeKey) => void;
  onClose: () => void;
}

const CODEX_RARITIES: RarityId[] = ['common', 'rare', 'epic', 'legendary', 'mythic'];

const CODEX_EQUIPMENT_TEMPLATES: Array<{
  id: EquipmentItem['templateId'];
  name: string;
  slot: EquipmentItem['slot'];
  description: string;
}> = [
  { id: 'blood_scythe', name: '혈월의 낫', slot: 'weapon', description: '적의 영혼을 베어 공격력을 강화하는 사신의 기본 무기' },
  { id: 'crimson_ring', name: '진홍의 반지', slot: 'ring', description: '붉은 달의 마력이 깃들어 치명타 확률을 높이는 반지' },
  { id: 'dark_necklace', name: '칠흑의 목걸이', slot: 'necklace', description: '어둠의 가호로 최대 체력을 끌어올리는 성물' },
  { id: 'soul_charm', name: '영혼의 부적', slot: 'charm', description: '흩어진 영혼과 경험치를 강하게 끌어당기는 부적' },
];

function skillIcon(id: SkillId) {
  switch (id) {
    case 'shot':
      return <Flame className="w-5 h-5 text-[#df2f4d]" />;
    case 'storm':
      return <Orbit className="w-5 h-5 text-[#c084fc]" />;
    case 'harvest':
      return <Sparkles className="w-5 h-5 text-[#f472b6]" />;
    case 'dash':
      return <Wind className="w-5 h-5 text-[#e4dfea]" />;
  }
}

function equipmentIcon(templateId: EquipmentItem['templateId'], color: string) {
  const props = { className: 'w-6 h-6', style: { color } };
  switch (templateId) {
    case 'blood_scythe':
      return <Swords {...props} />;
    case 'crimson_ring':
      return <Gem {...props} />;
    case 'dark_necklace':
      return <Shield {...props} />;
    case 'soul_charm':
      return <Sparkles {...props} />;
  }
}

const SLOT_LABELS: Record<EquipmentItem['slot'], string> = {
  weapon: '무기',
  ring: '반지',
  necklace: '목걸이',
  charm: '부적',
};

const SLOT_ORDER: Record<EquipmentItem['slot'], number> = {
  weapon: 1,
  ring: 2,
  necklace: 3,
  charm: 4,
};

type InventorySort = 'rarity' | 'newest' | 'slot' | 'name';
type SlotFilter = 'all' | EquipmentItem['slot'];

export const CollectionModal: React.FC<CollectionModalProps> = ({
  pixelCrisp,
  meta,
  initialTab = 'inventory',
  onEquipItem,
  onToggleProtect,
  onSellItem,
  onBuyUpgrade,
  onClose,
}) => {
  const [tab, setTab] = useState<ArchiveTab>(initialTab);
  const [sortBy, setSortBy] = useState<InventorySort>('rarity');
  const [slotFilter, setSlotFilter] = useState<SlotFilter>('all');
  const [confirmSell, setConfirmSell] = useState<EquipmentItem | null>(null);

  const codex = meta.codex ?? {
    discoveredMonsters: [],
    killedMonsters: {},
    discoveredBosses: [],
    killedBosses: {},
    discoveredItems: [],
  };

  const equippedTotals = Object.values(meta.equipped).reduce(
    (acc, uid) => {
      const item = meta.inventory.find((i) => i.uid === uid);
      if (!item) return acc;
      acc.atk += item.attackBonus;
      acc.crit += Math.round(item.critBonus * 100);
      acc.hp += item.maxHpBonus;
      acc.xp += Math.round(item.xpBonus * 100);
      return acc;
    },
    { atk: 0, crit: 0, hp: 0, xp: 0 },
  );

  const sortedInventory = meta.inventory
    .filter((item) => slotFilter === 'all' || item.slot === slotFilter)
    .sort((a, b) => {
      if (sortBy === 'newest') return b.obtainedAt - a.obtainedAt;
      if (sortBy === 'slot') {
        const diff = SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot];
        if (diff !== 0) return diff;
        return rarityRank(b.rarity) - rarityRank(a.rarity);
      }
      if (sortBy === 'name') {
        const cmp = a.name.localeCompare(b.name);
        if (cmp !== 0) return cmp;
        return rarityRank(b.rarity) - rarityRank(a.rarity);
      }
      const ra = rarityRank(a.rarity);
      const rb = rarityRank(b.rarity);
      if (rb !== ra) return rb - ra;
      return b.obtainedAt - a.obtainedAt;
    });

  return (
    <div
      className="anim-fade-in absolute inset-0 z-40 bg-[#0b0710]/88 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="도감 및 보관함"
    >
      <div className="anim-modal-in gothic-panel rounded-md w-full max-w-[1120px] h-[90%] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#e4dfea]/12 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-5">
            <div>
              <p className="text-[10px] tracking-[0.26em] text-[#cf8b99]">도감 · 보관함</p>
              <h2 className="font-gothic text-xl font-bold tracking-[0.08em] text-[#e4dfea]">
                컬렉션 · 도감
              </h2>
            </div>
            <div className="h-7 w-px bg-[#e4dfea]/14 hidden sm:block" />
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#c4b5fd] tabular-nums">
              <Sparkles className="w-3.5 h-3.5 text-[#a855f7]" />
              <span>보유 영혼</span>
              <span className="font-mono font-semibold text-[#e4dfea]">{meta.souls}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="w-9 h-9 rounded flex items-center justify-center text-[#a89db8] hover:text-white hover:bg-[#241a2b] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tab Bar */}
        <div className="px-5 sm:px-6 py-2.5 border-b border-[#e4dfea]/10 bg-[#130e1a] flex items-center gap-1 overflow-x-auto">
          {[
            { id: 'inventory' as const, label: '인벤토리' },
            { id: 'upgrades' as const, label: '영구 강화' },
            { id: 'codex_monsters' as const, label: `몬스터 (${codex.discoveredMonsters.length}/${STAGE_MONSTERS.length})` },
            { id: 'codex_bosses' as const, label: `보스 (${codex.discoveredBosses.length}/${ALL_STAGES.length})` },
            { id: 'codex_items' as const, label: `장비 도감` },
            { id: 'codex_costumes' as const, label: `코스튬 (${meta.ownedCostumes.length}/${COSTUMES.length})` },
            { id: 'codex_stages' as const, label: `지역 (${Object.values(meta.stageRecords).filter((r) => r.cleared).length}/15)` },
            { id: 'character' as const, label: '주인공 REI' },
            { id: 'skills' as const, label: '스킬' },
            { id: 'lore' as const, label: '세계관' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'bg-[#b51f38] text-white'
                  : 'text-[#a89db8] hover:text-[#e4dfea] hover:bg-[#1e1628]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {/* Inventory Tab */}
          {tab === 'inventory' && (
            <div className="space-y-4">
              {/* Equipped Stats Summary */}
              <div className="bg-[#16101c] border border-[#e4dfea]/12 rounded px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
                <div className="flex flex-wrap items-center gap-3 text-[#d5cce2]">
                  <span className="text-[#9e93ad]">장착 보너스</span>
                  <span className="text-[#f3a8b6] font-mono">공격력 +{equippedTotals.atk}</span>
                  <span className="text-[#fbbf24] font-mono">치명타 +{equippedTotals.crit}%</span>
                  <span className="text-[#fda4af] font-mono">체력 +{equippedTotals.hp}</span>
                  <span className="text-[#c4b5fd] font-mono">경험치 +{equippedTotals.xp}%</span>
                </div>
                <span className="text-[#a89db8]">
                  보유 {meta.inventory.length}개 · 최고 지역 {meta.highestStage}/15 · LV.{meta.bestLevel}
                </span>
              </div>

              {/* Filter & Sort Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1 bg-[#140f1a] border border-[#e4dfea]/10 p-1 rounded">
                  {(
                    [
                      { id: 'all', label: '전체' },
                      { id: 'weapon', label: '무기' },
                      { id: 'ring', label: '반지' },
                      { id: 'necklace', label: '목걸이' },
                      { id: 'charm', label: '부적' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSlotFilter(f.id)}
                      className={`px-2.5 py-1 text-[11px] rounded-sm transition-colors cursor-pointer ${
                        slotFilter === f.id
                          ? 'bg-[#2e1f3a] text-[#f4effa] border border-[#b51f38]/60'
                          : 'text-[#9e93ad] hover:text-[#e4dfea] border border-transparent'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="text-[#9e93ad]">정렬</span>
                  {(
                    [
                      { id: 'rarity', label: '등급순' },
                      { id: 'newest', label: '최신순' },
                      { id: 'slot', label: '슬롯순' },
                      { id: 'name', label: '이름순' },
                    ] as const
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSortBy(s.id)}
                      className={`px-2.5 py-1 rounded-sm border transition-colors cursor-pointer ${
                        sortBy === s.id
                          ? 'bg-[#b51f38] border-[#df2f4d] text-white'
                          : 'bg-[#17111e] border-[#e4dfea]/12 text-[#a89db8] hover:text-[#e4dfea]'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {sortedInventory.length === 0 ? (
                <div className="bg-[#16111c] border border-[#e4dfea]/10 rounded p-10 text-center text-xs text-[#9e93ad]">
                  해당 슬롯에 보유한 장비가 없습니다.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {sortedInventory.map((item) => {
                  const rarity = RARITY_CONFIG[item.rarity];
                  const isEquipped = meta.equipped[item.slot] === item.uid;
                  return (
                    <button
                      key={item.uid}
                      type="button"
                      onClick={() => onEquipItem(item)}
                      className="text-left rounded p-4 flex flex-col gap-3 transition-colors cursor-pointer"
                      style={{
                        background: isEquipped ? rarity.bg : 'rgba(22, 17, 28, 0.92)',
                        border: `1px solid ${isEquipped ? rarity.color : rarity.border}`,
                      }}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className="w-12 h-12 shrink-0 rounded bg-[#100d14] flex items-center justify-center"
                          style={{ border: `1px solid ${rarity.border}` }}
                        >
                          {equipmentIcon(item.templateId, rarity.color)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-semibold" style={{ color: rarity.color }}>
                              {rarity.label} · {SLOT_LABELS[item.slot]}
                            </span>
                            {isEquipped && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-white">
                                <Check className="w-3 h-3 text-[#df2f4d]" />
                                장착중
                              </span>
                            )}
                          </div>
                          <h3 className="font-gothic text-sm font-bold text-[#f3eff9] mt-0.5 truncate">
                            {item.name}
                          </h3>
                        </div>
                      </div>

                      <p className="text-xs text-[#a89db8] leading-relaxed">{item.description}</p>

                      <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold tabular-nums" style={{ color: rarity.color }}>
                          {item.statLabel}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {onToggleProtect && (
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleProtect(item.uid);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.stopPropagation();
                                  onToggleProtect(item.uid);
                                }
                              }}
                              title={item.isProtected ? '보호 해제' : '아이템 보호'}
                              className={`p-1 rounded border ${
                                item.isProtected
                                  ? 'bg-[#352915] border-[#fbbf24]/50 text-[#fde68a]'
                                  : 'bg-[#1f1726] border-[#e4dfea]/12 text-[#8f849f] hover:text-[#e4dfea]'
                              }`}
                            >
                              {item.isProtected ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                            </span>
                          )}
                          {onSellItem && !isEquipped && !item.isProtected && (
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmSell(item);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.stopPropagation();
                                  setConfirmSell(item);
                                }
                              }}
                              title={`판매 (+${getEquipmentSellPrice(item)} SOUL)`}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#361520] hover:bg-[#4e1d2e] border border-[#df2f4d]/45 text-[#fda4af] text-[10px] font-mono"
                            >
                              <Trash2 className="w-3 h-3" />
                              +{getEquipmentSellPrice(item)}
                            </span>
                          )}
                          <span className="text-[11px] text-[#b9aec8]">
                            {isEquipped ? '적용 중' : '장착'}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
                </div>
              )}
              {confirmSell && onSellItem && (
                <div className="fixed inset-0 z-50 bg-[#08050d]/80 flex items-center justify-center p-4">
                  <div className="gothic-panel rounded-md p-5 w-full max-w-[340px] text-center space-y-4 border border-[#df2f4d]/45">
                    <h4 className="font-gothic text-sm font-bold text-[#f5f1fa]">아이템 판매 확인</h4>
                    <p className="text-xs text-[#d6cedf]">
                      <strong style={{ color: RARITY_CONFIG[confirmSell.rarity].color }}>
                        [{RARITY_CONFIG[confirmSell.rarity].label}] {confirmSell.name}
                      </strong>
                      을(를) 판매하여{' '}
                      <strong className="text-[#c4b5fd]">
                        +{getEquipmentSellPrice(confirmSell)} SOUL
                      </strong>
                      을 받으시겠습니까?
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmSell(null)}
                        className="flex-1 py-2 text-xs bg-[#241a2b] text-[#e4dfea] border border-[#e4dfea]/14 cursor-pointer"
                      >
                        취소
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSellItem(confirmSell.uid);
                          setConfirmSell(null);
                        }}
                        className="flex-1 py-2 text-xs bg-[#b51f38] text-[#f5f1fa] border border-[#e4dfea]/25 cursor-pointer"
                      >
                        판매
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Permanent Upgrades Tab */}
          {tab === 'upgrades' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#a89db8]">
                  몬스터 처치로 획득한 <span className="text-[#c4b5fd]">SOUL</span>로 영구 능력을 강화합니다. 전투가 끝나도 유지됩니다.
                </p>
                <div className="flex items-center gap-1.5 text-sm font-mono tabular-nums text-[#e4dfea]">
                  <Sparkles className="w-4 h-4 text-[#a855f7]" />
                  <span>{meta.souls} SOUL</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {META_UPGRADE_DEFS.map((def) => {
                  const lv = meta.upgrades[def.key];
                  const isMax = lv >= def.maxLevel;
                  const cost = getMetaUpgradeCost(def.key, lv);
                  const canAfford = !isMax && meta.souls >= cost;

                  return (
                    <div
                      key={def.key}
                      className="bg-[#16111c] border border-[#e4dfea]/12 rounded p-4 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-2">
                          {def.key === 'maxHp' ? (
                            <Heart className="w-4 h-4 text-[#df2f4d] shrink-0" />
                          ) : (
                            <Swords className="w-4 h-4 text-[#cf8b99] shrink-0" />
                          )}
                          <h3 className="text-sm font-semibold text-[#f3eff9] truncate">
                            {def.label}
                          </h3>
                        </div>
                        <p className="text-[11px] text-[#9e93ad]">{def.desc}</p>
                        <div className="flex items-center gap-3 text-xs tabular-nums pt-0.5">
                          <span className="font-mono text-[#e4dfea]">
                            LV.{lv} / {def.maxLevel}
                          </span>
                          <span aria-hidden="true" className="text-[#5e526b]">
                            ·
                          </span>
                          <span className="text-[#f3a8b6]">{def.perLevelLabel}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onBuyUpgrade(def.key)}
                        className={`px-3.5 py-2 rounded text-xs font-medium font-mono tabular-nums whitespace-nowrap shrink-0 border transition-colors ${
                          isMax
                            ? 'bg-[#241a2b] border-[#e4dfea]/12 text-[#9e93ad] cursor-not-allowed'
                            : canAfford
                              ? 'bg-[#b51f38] hover:bg-[#cc2743] border-[#e4dfea]/25 text-white cursor-pointer'
                              : 'bg-[#1b1422] border-[#e4dfea]/10 text-[#7d728c] cursor-not-allowed'
                        }`}
                      >
                        {isMax ? 'MAX' : `${cost} SOUL`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Codex: Monsters (45) */}
          {tab === 'codex_monsters' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#b8aec6]">
                <span>전체 15개 지역에 서식하는 몬스터 45종 기록</span>
                <span className="font-mono text-[#fda4af]">
                  발견 {codex.discoveredMonsters.length} / {STAGE_MONSTERS.length}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {STAGE_MONSTERS.map((m) => {
                  const seen = codex.discoveredMonsters.includes(m.id);
                  const kills = codex.killedMonsters[m.id] ?? 0;
                  const st = ALL_STAGES.find((s) => s.index === m.stageIndex);
                  return (
                    <div
                      key={m.id}
                      className={`rounded p-3.5 border flex items-center gap-3 ${
                        seen
                          ? 'bg-[#16101d] border-[#e4dfea]/14'
                          : 'bg-[#110c16] border-[#e4dfea]/8 opacity-75'
                      }`}
                    >
                      <div
                        className="w-11 h-11 rounded shrink-0 flex items-center justify-center border"
                        style={{
                          background: seen ? m.color : '#0c0910',
                          borderColor: seen ? m.accentColor : 'rgba(228,223,234,0.12)',
                        }}
                      >
                        <Skull
                          className="w-5 h-5"
                          style={{ color: seen ? m.accentColor : '#4b4157' }}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono text-[#9e93ad]">
                            제{m.stageIndex}지역 · {st?.koreanName ?? ''}
                          </span>
                          {seen && (
                            <span className="text-[10px] font-mono text-[#fde68a]">
                              처치 {kills}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-[#f3eff9] truncate mt-0.5">
                          {seen ? m.name : '???'}
                        </h3>
                        <p className="text-[10px] text-[#9e93ad] truncate">
                          {seen
                            ? `체력 ${m.hp} · 공격 ${m.damage} · 드롭: ${m.dropHint}`
                            : '아직 조우하지 않은 적'}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Codex: Bosses (15) */}
          {tab === 'codex_bosses' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#b8aec6]">
                <span>각 지역을 지배하는 보스 15체 기록</span>
                <span className="font-mono text-[#fbbf24]">
                  발견 {codex.discoveredBosses.length} / {ALL_STAGES.length}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {ALL_STAGES.map((st) => {
                  const seen = codex.discoveredBosses.includes(st.bossKind);
                  const kills = codex.killedBosses[st.bossKind] ?? 0;
                  return (
                    <div
                      key={st.bossKind}
                      className="rounded p-4 border flex flex-col gap-2"
                      style={{
                        background: seen ? '#181020' : '#100c14',
                        borderColor: seen ? `${st.bossAccentColor}66` : 'rgba(228,223,234,0.1)',
                        opacity: seen ? 1 : 0.72,
                      }}
                    >
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-mono" style={{ color: seen ? st.bossAccentColor : '#6e647c' }}>
                          제{st.index}지역 · {st.koreanName}
                        </span>
                        {seen && kills > 0 && (
                          <span className="text-[#34d399] font-semibold">
                            토벌 {kills}회
                          </span>
                        )}
                      </div>
                      <h3 className="font-gothic text-base font-bold text-[#f5f1fa]">
                        {seen ? st.bossKoreanName : '???'}
                      </h3>
                      <p className="text-[11px] text-[#a89db8]">
                        {seen ? st.bossTitle : '보스와 조우하면 기록이 해금됩니다.'}
                      </p>
                      <div className="pt-2 mt-auto border-t border-white/10 flex items-center justify-between text-[10px] font-mono text-[#b8aec6]">
                        <span>{seen ? `체력 ${st.bossHp}` : '체력 ???'}</span>
                        <span className="text-[#c4b5fd]">
                          {seen ? `보상 ${st.bossSoulReward} SOUL` : '보상 ???'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Codex: Equipment Templates x 5 Rarities */}
          {tab === 'codex_items' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#b8aec6]">
                <span>장비 종류별 등급 수집 현황 (일반 ~ 신화)</span>
                <span className="font-mono text-[#c4b5fd]">
                  발견 {codex.discoveredItems.length} / {CODEX_EQUIPMENT_TEMPLATES.length * CODEX_RARITIES.length}
                </span>
              </div>
              <div className="space-y-3">
                {CODEX_EQUIPMENT_TEMPLATES.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="bg-[#16101d] border border-[#e4dfea]/12 rounded p-4 space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded bg-[#100d14] border border-[#e4dfea]/14 flex items-center justify-center">
                        {equipmentIcon(tpl.id, '#df2f4d')}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#f3eff9]">
                          {tpl.name} <span className="text-[11px] text-[#9e93ad] font-normal">· {SLOT_LABELS[tpl.slot]}</span>
                        </h3>
                        <p className="text-[11px] text-[#a89db8]">{tpl.description}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-5 gap-2">
                      {CODEX_RARITIES.map((rarity) => {
                        const key = `${tpl.id}:${rarity}`;
                        const found =
                          codex.discoveredItems.includes(key) ||
                          meta.inventory.some((i) => i.templateId === tpl.id && i.rarity === rarity);
                        const rc = RARITY_CONFIG[rarity];
                        return (
                          <div
                            key={key}
                            className="rounded px-2 py-2 text-center border text-[11px]"
                            style={{
                              background: found ? rc.bg : '#0f0b14',
                              borderColor: found ? rc.border : 'rgba(228,223,234,0.08)',
                              color: found ? rc.color : '#5b5169',
                            }}
                          >
                            <span className="font-bold">{found ? rc.label : '???'}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Codex: Costumes (6) */}
          {tab === 'codex_costumes' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {COSTUMES.map((c) => {
                const owned = meta.ownedCostumes.includes(c.id);
                const equipped = meta.equippedCostume === c.id;
                const rc = RARITY_CONFIG[c.rarity];
                return (
                  <div
                    key={c.id}
                    className="rounded border p-3.5 bg-[#16101d] flex flex-col gap-2"
                    style={{
                      borderColor: equipped ? '#4ade80' : owned ? rc.border : 'rgba(228,223,234,0.1)',
                      opacity: owned ? 1 : 0.72,
                    }}
                  >
                    <div className="h-36 bg-[#0f0b14] rounded flex items-center justify-center p-2">
                      <img
                        src={c.sprites.hero}
                        alt={c.name}
                        className={`max-h-full max-w-full object-contain ${
                          pixelCrisp ? 'pixelated' : ''
                        } ${owned ? '' : 'brightness-50 grayscale'}`}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px]">
                      <span style={{ color: rc.color }}>{rc.label}</span>
                      <span className={equipped ? 'text-[#86efac]' : owned ? 'text-[#c4b5fd]' : 'text-[#8b809a]'}>
                        {equipped ? '장착 중' : owned ? '보유 중' : '미보유'}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[#f3eff9]">{c.name}</h3>
                    <p className="text-[11px] text-[#9e93ad] line-clamp-2">{c.description}</p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Codex: Stage Progress (15) */}
          {tab === 'codex_stages' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {ALL_STAGES.map((st) => {
                const unlocked = st.index <= meta.unlockedStages;
                const rec = meta.stageRecords[String(st.index)];
                const cleared = Boolean(rec?.cleared);
                const diffInfo = rec?.highestDifficulty
                  ? DIFFICULTY_CONFIG[rec.highestDifficulty]
                  : null;
                return (
                  <div
                    key={st.id}
                    className={`rounded border p-3.5 space-y-2 ${
                      unlocked
                        ? 'bg-[#17111e] border-[#e4dfea]/14'
                        : 'bg-[#100c14] border-[#e4dfea]/8 opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-mono" style={{ color: unlocked ? st.bossAccentColor : '#6e647c' }}>
                        ACT {st.act} · 제{st.index}지역
                      </span>
                      {cleared ? (
                        <span className="inline-flex items-center gap-1 text-[#34d399] font-semibold">
                          <Trophy className="w-3 h-3" /> 정복 완료
                        </span>
                      ) : unlocked ? (
                        <span className="text-[#fbbf24]">도전 가능</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#756b84]">
                          <Lock className="w-3 h-3" /> 잠김
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-[#f3eff9]">{st.koreanName}</h3>
                    <p className="text-[11px] text-[#9e93ad]">보스: {st.bossKoreanName}</p>
                    {rec ? (
                      <div className="pt-2 border-t border-white/10 text-[10px] font-mono text-[#c8bfd4] flex items-center justify-between">
                        <span>{rec.bestTime > 0 ? formatClock(rec.bestTime) : '-'} · Lv.{rec.bestLevel}</span>
                        {diffInfo && <span style={{ color: diffInfo.color }}>{diffInfo.label}</span>}
                      </div>
                    ) : (
                      <div className="pt-2 border-t border-white/10 text-[10px] text-[#6e647c]">
                        클리어 기록 없음
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'character' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {COLLECTION_SPRITES.map((item) => (
                <article
                  key={item.id}
                  className="bg-[#16111c] border border-[#e4dfea]/10 rounded overflow-hidden flex flex-col"
                >
                  <div className="h-36 bg-[#1e1626] flex items-center justify-center p-2">
                    <img
                      src={item.src}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className={`max-h-full max-w-full object-contain ${pixelCrisp ? 'pixelated' : ''}`}
                    />
                  </div>
                  <div className="p-3">
                    <h3 className="text-xs font-semibold text-[#e4dfea]">{item.title}</h3>
                    <p className="text-[11px] text-[#9e93ad] mt-1 leading-snug line-clamp-2">
                      {item.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}

          {tab === 'skills' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {INITIAL_SKILLS.map((sk) => (
                <div
                  key={sk.id}
                  className="bg-[#16111c] border border-[#e4dfea]/12 rounded p-5 flex items-start gap-4"
                >
                  <div className="w-12 h-12 shrink-0 rounded bg-[#241a2b] border border-[#b51f38]/55 flex items-center justify-center">
                    {skillIcon(sk.id)}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-base font-semibold text-[#e4dfea]">{sk.name}</h3>
                      <span className="font-mono text-xs text-[#cf8b99] tabular-nums">
                        {sk.keyLabel} · {sk.cooldown.toFixed(1)}s
                      </span>
                    </div>
                    <p className="text-xs text-[#a89db8] mt-2 leading-relaxed">{sk.shortDesc}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'lore' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-5 h-[320px] bg-[#16111c] border border-[#e4dfea]/10 rounded flex items-center justify-center p-4">
                <img
                  src={REI_SPRITES.magic}
                  alt="월식 해방 포즈의 REI"
                  referrerPolicy="no-referrer"
                  className={`h-full w-auto object-contain ${pixelCrisp ? 'pixelated' : ''}`}
                />
              </div>
              <div className="md:col-span-7 space-y-4">
                <p className="text-xs tracking-[0.22em] text-[#cf8b99]">CHAPTER I</p>
                <h3 className="font-gothic text-2xl font-bold text-[#e4dfea]">붉은 달과 무너진 성당</h3>
                <div className="gothic-divider" />
                <p className="text-sm text-[#cfc7da] leading-7">
                  하늘이 붉은 달로 물든 밤, 종소리가 멈춘 고딕 도시는 이름 모를 그림자와 망령들로 가득 찼다.
                  은백색 머리카락에 붉은 리본을 묶은 사신 <strong className="text-white">REI</strong>는
                  무너진 성당 광장 한가운데서 밤의 균열을 베어내기 시작한다.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
