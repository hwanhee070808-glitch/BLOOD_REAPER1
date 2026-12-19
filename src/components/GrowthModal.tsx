import React, { useMemo, useState } from 'react';
import { Lock, Plus, Shield, Sparkles, Swords, X, Zap } from 'lucide-react';
import {
  PLAYER_STAT_DEFS,
  SKILL_BRANCH_META,
  SKILL_TREE_DEFS,
} from '../game/constants';
import { canUnlockSkillNode, computeEffectiveStats, createEmptyRunUpgrades } from '../game/progression';
import {
  MetaProgress,
  PlayerStatKey,
  SkillBranchId,
  SkillTreeNodeId,
} from '../game/types';

export type GrowthTab = 'stats' | 'skills';

interface GrowthModalProps {
  meta: MetaProgress;
  initialTab?: GrowthTab;
  onAllocateStat: (stat: PlayerStatKey) => void;
  onUnlockSkill: (nodeId: SkillTreeNodeId) => void;
  onClose: () => void;
}

const BRANCH_ORDER: SkillBranchId[] = ['blood', 'shadow', 'reaper', 'abyss'];

export const GrowthModal: React.FC<GrowthModalProps> = ({
  meta,
  initialTab = 'stats',
  onAllocateStat,
  onUnlockSkill,
  onClose,
}) => {
  const [tab, setTab] = useState<GrowthTab>(initialTab);
  const [activeBranch, setActiveBranch] = useState<SkillBranchId>('blood');

  const effective = useMemo(
    () => computeEffectiveStats(meta, createEmptyRunUpgrades(), 1),
    [meta],
  );

  const branchNodes = useMemo(
    () => SKILL_TREE_DEFS.filter((n) => n.branch === activeBranch).sort((a, b) => a.tier - b.tier),
    [activeBranch],
  );

  const totalSpentSkills = useMemo(
    () => Object.values(meta.skillTree).reduce((acc, v) => acc + v, 0),
    [meta.skillTree],
  );

  const branchMeta = SKILL_BRANCH_META[activeBranch];

  const getStatLiveValue = (key: PlayerStatKey): string => {
    switch (key) {
      case 'attackPower':
        return `${effective.attackDamage}`;
      case 'attackSpeed':
        return `${Math.round(effective.attackSpeedMult * 100)}%`;
      case 'critChance':
        return `${Math.round(effective.critChance * 100)}%`;
      case 'critDamage':
        return `${Math.round(effective.critDamageMult * 100)}%`;
      case 'maxHp':
        return `${effective.maxHp}`;
      case 'defense':
        return `${effective.defense}`;
      case 'hpRegen':
        return `${effective.hpRegenPerSec.toFixed(1)}/s`;
      case 'moveSpeed':
        return `${effective.moveSpeed}`;
      case 'dashDistance':
        return `${Math.round(effective.dashDistanceMult * 100)}%`;
      case 'skillDamage':
        return `${Math.round(effective.skillDamageMult * 100)}%`;
    }
  };

  return (
    <div
      className="anim-fade-in absolute inset-0 z-30 bg-[#0b0710]/86 backdrop-blur-sm flex items-center justify-center p-5"
      role="dialog"
      aria-modal="true"
      aria-label="캐릭터 성장"
    >
      <div className="anim-modal-in gothic-panel rounded-md w-full max-w-[940px] h-[84%] flex flex-col overflow-hidden border border-[#e4dfea]/18">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e4dfea]/10 bg-[#140e1a]">
          <div className="flex items-center gap-4 min-w-0">
            <div>
              <p className="text-[10px] tracking-[0.22em] text-[#df2f4d] font-gothic">
                캐릭터 성장
              </p>
              <h2 className="font-gothic text-lg font-bold tracking-[0.08em] text-[#e4dfea]">
                성장 · 능력치 및 스킬 트리
              </h2>
            </div>
            <div className="hidden sm:flex items-center gap-2 ml-2 pl-4 border-l border-[#e4dfea]/10 text-xs font-mono tabular-nums">
              <span className="px-2.5 py-1 rounded bg-[#2a1a20] border border-[#fbbf24]/35 text-[#fde68a]">
                STAT {meta.statPoints}
              </span>
              <span className="px-2.5 py-1 rounded bg-[#211730] border border-[#c084fc]/35 text-[#e9d5ff]">
                SKILL {meta.skillPoints}
              </span>
              <span className="px-2.5 py-1 rounded bg-[#1a1324] border border-[#e4dfea]/12 text-[#b8aec6]">
                LV.{meta.accountLevel}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center bg-[#241a2b] hover:bg-[#32243c] text-[#e4dfea] border border-[#e4dfea]/14 cursor-pointer"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 px-6 py-3 bg-[#120d17] border-b border-[#e4dfea]/8">
          <button
            type="button"
            onClick={() => setTab('stats')}
            className={`px-4 py-1.5 text-xs font-medium flex items-center gap-2 border transition-colors cursor-pointer ${
              tab === 'stats'
                ? 'bg-[#b51f38] border-[#e4dfea]/25 text-[#f5f1fa]'
                : 'bg-[#1e1526] border-[#e4dfea]/10 text-[#b8aec6] hover:text-[#e4dfea]'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            능력치 강화 (10)
            {meta.statPoints > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded bg-[#fbbf24] text-[#100d14] text-[10px] font-bold">
                {meta.statPoints}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('skills')}
            className={`px-4 py-1.5 text-xs font-medium flex items-center gap-2 border transition-colors cursor-pointer ${
              tab === 'skills'
                ? 'bg-[#b51f38] border-[#e4dfea]/25 text-[#f5f1fa]'
                : 'bg-[#1e1526] border-[#e4dfea]/10 text-[#b8aec6] hover:text-[#e4dfea]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            스킬 트리 (20)
            {meta.skillPoints > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded bg-[#c084fc] text-[#100d14] text-[10px] font-bold">
                {meta.skillPoints}
              </span>
            )}
          </button>
          <div className="ml-auto text-[11px] text-[#9e93ad]">
            레벨업 시 <span className="text-[#fde68a]">STAT +2</span> ·{' '}
            <span className="text-[#e9d5ff]">SKILL +1</span> 지급
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'stats' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {PLAYER_STAT_DEFS.map((def) => {
                  const rank = meta.statLevels[def.key] ?? 0;
                  const maxed = rank >= def.maxRank;
                  const canAdd = meta.statPoints > 0 && !maxed;
                  return (
                    <div
                      key={def.key}
                      className="flex items-center justify-between gap-3 p-3.5 bg-[#160f1d] border border-[#e4dfea]/12 hover:border-[#b51f38]/45 rounded transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#f5f1fa]">{def.label}</span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#241a2b] text-[#fde68a]">
                            {rank}/{def.maxRank}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#9e93ad] mt-0.5">{def.shortDesc}</p>
                        <div className="flex items-center gap-3 mt-1.5 text-[11px] font-mono tabular-nums">
                          <span className="text-[#e4dfea]">
                            현재: <strong className="text-[#fda4af]">{getStatLiveValue(def.key)}</strong>
                          </span>
                          <span className="text-[#9e93ad]">강화당 {def.perRankLabel}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!canAdd}
                        onClick={() => onAllocateStat(def.key)}
                        className={`shrink-0 px-3 py-2 text-xs font-medium flex items-center gap-1 border transition-colors ${
                          canAdd
                            ? 'bg-[#b51f38] hover:bg-[#cc2743] border-[#e4dfea]/25 text-[#f5f1fa] cursor-pointer'
                            : 'bg-[#1f1726] border-[#e4dfea]/8 text-[#6e647c] cursor-not-allowed'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {maxed ? 'MAX' : '+1'}
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="p-3 bg-[#150e1b] border border-[#e4dfea]/10 rounded flex items-center gap-2.5 text-[11px] text-[#b8aec6]">
                <Shield className="w-4 h-4 text-[#fbbf24] shrink-0" />
                투자한 모든 능력치는 즉시 실제 전투(공격력, 치명타 배율, 방어력, 체력 재생, 회피 거리 등)에 반영됩니다.
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Branch selector */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {BRANCH_ORDER.map((bId) => {
                  const bm = SKILL_BRANCH_META[bId];
                  const ranks = SKILL_TREE_DEFS.filter((n) => n.branch === bId).reduce(
                    (acc, n) => acc + (meta.skillTree[n.id] ?? 0),
                    0,
                  );
                  const active = activeBranch === bId;
                  return (
                    <button
                      key={bId}
                      type="button"
                      onClick={() => setActiveBranch(bId)}
                      className="p-3 text-left rounded border transition-all cursor-pointer"
                      style={{
                        background: active ? bm.bg : 'rgba(22, 15, 29, 0.9)',
                        borderColor: active ? bm.border : 'rgba(228, 223, 234, 0.1)',
                      }}
                    >
                      <p
                        className="font-gothic text-[10px] tracking-[0.2em]"
                        style={{ color: bm.color }}
                      >
                        {bm.english}
                      </p>
                      <p className="text-sm font-bold text-[#f5f1fa] mt-0.5">{bm.label}</p>
                      <p className="text-[10px] font-mono text-[#9e93ad] mt-1">투자 {ranks} 포인트</p>
                    </button>
                  );
                })}
              </div>

              {/* Active branch summary */}
              <div
                className="px-4 py-2.5 rounded border flex items-center justify-between gap-4 text-xs"
                style={{ background: branchMeta.bg, borderColor: branchMeta.border }}
              >
                <span className="text-[#f5f1fa]">{branchMeta.desc}</span>
                <span className="font-mono text-[11px] shrink-0 text-[#e4dfea]">
                  전체 투자: {totalSpentSkills} SP
                </span>
              </div>

              {/* 5-tier linear chain */}
              <div className="space-y-2.5">
                {branchNodes.map((node, idx) => {
                  const rank = meta.skillTree[node.id] ?? 0;
                  const prereqMet =
                    !node.prereqId || (meta.skillTree[node.prereqId] ?? 0) >= 1;
                  const unlocked = canUnlockSkillNode(meta, node);
                  const maxed = rank >= node.maxRank;

                  return (
                    <div key={node.id} className="relative">
                      {idx > 0 && (
                        <div
                          className="w-0.5 h-2.5 mx-8"
                          style={{
                            background: prereqMet ? branchMeta.color : 'rgba(228,223,234,0.16)',
                          }}
                        />
                      )}
                      <div
                        className="flex items-center justify-between gap-4 p-3.5 rounded border transition-colors"
                        style={{
                          background: rank > 0 ? 'rgba(28, 19, 36, 0.96)' : 'rgba(18, 13, 24, 0.9)',
                          borderColor:
                            rank > 0
                              ? branchMeta.border
                              : prereqMet
                                ? 'rgba(228,223,234,0.16)'
                                : 'rgba(228,223,234,0.08)',
                          opacity: prereqMet ? 1 : 0.62,
                        }}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            className="w-11 h-11 rounded border flex flex-col items-center justify-center shrink-0 font-gothic"
                            style={{
                              background: rank > 0 ? branchMeta.bg : '#150e1c',
                              borderColor: rank > 0 ? branchMeta.border : 'rgba(228,223,234,0.14)',
                              color: rank > 0 ? branchMeta.color : '#8b809a',
                            }}
                          >
                            {prereqMet ? (
                              <>
                                <Zap className="w-3.5 h-3.5" />
                                <span className="text-[9px] leading-none mt-0.5">T{node.tier}</span>
                              </>
                            ) : (
                              <Lock className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-[#f5f1fa]">{node.name}</span>
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#241a2b] text-[#e4dfea]">
                                랭크 {rank}/{node.maxRank}
                              </span>
                              <span
                                className="text-[10px] font-mono px-1.5 py-0.5 rounded border"
                                style={{
                                  color: branchMeta.color,
                                  borderColor: branchMeta.border,
                                  background: 'rgba(16,13,20,0.6)',
                                }}
                              >
                                {node.effectPerRank}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#b8aec6] mt-0.5">{node.description}</p>
                            {!prereqMet && (
                              <p className="text-[10px] text-[#f87171] mt-1">
                                선행 스킬(T{node.tier - 1})을 먼저 1랭크 이상 해금해야 합니다.
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!unlocked}
                          onClick={() => onUnlockSkill(node.id)}
                          className={`shrink-0 px-3.5 py-2 text-xs font-medium border transition-colors ${
                            unlocked
                              ? 'bg-[#b51f38] hover:bg-[#cc2743] border-[#e4dfea]/25 text-[#f5f1fa] cursor-pointer'
                              : 'bg-[#1f1726] border-[#e4dfea]/8 text-[#6e647c] cursor-not-allowed'
                          }`}
                        >
                          {maxed ? 'MAX' : rank > 0 ? '강화 (1 SP)' : '해금 (1 SP)'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
