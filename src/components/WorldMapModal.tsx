import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Lock, Play, ShieldAlert, Skull, Trophy } from 'lucide-react';
import { ACT_LIST, ALL_STAGES, DIFFICULTY_CONFIG, DIFFICULTY_ORDER } from '../game/worldData';
import { ActNumber, DifficultyId, MetaProgress } from '../game/types';
import { formatClock } from '../game/storage';

interface WorldMapModalProps {
  meta: MetaProgress;
  onSelectDifficulty: (difficulty: DifficultyId) => void;
  onStartStage: (stageIndex: number, difficulty: DifficultyId) => void;
  onClose: () => void;
  onHover?: () => void;
}

export function WorldMapModal({
  meta,
  onSelectDifficulty,
  onStartStage,
  onClose,
  onHover,
}: WorldMapModalProps) {
  const [selectedAct, setSelectedAct] = useState<ActNumber>(1);
  const diff = meta.selectedDifficulty || 'normal';
  const diffCfg = DIFFICULTY_CONFIG[diff] ?? DIFFICULTY_CONFIG.normal;

  const actStages = ALL_STAGES.filter((s) => s.act === selectedAct);
  const clearedTotal = Object.values(meta.stageRecords).filter((r) => r.cleared).length;

  return (
    <div className="br-fade-in absolute inset-0 z-30 flex items-center justify-center bg-[#09060d]/90 p-5 backdrop-blur-md">
      <div className="flex h-full max-h-[650px] w-full max-w-[1160px] flex-col overflow-hidden border border-[#df2f4d]/35 bg-[#120d19]/96 shadow-[0_30px_90px_rgba(0,0,0,0.88)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e4dfea]/10 bg-[#1a1224]/90 px-6 py-4">
          <div className="flex items-center gap-4">
            <button
              onClick={onClose}
              onMouseEnter={onHover}
              className="flex cursor-pointer items-center gap-1.5 border border-[#e4dfea]/18 bg-[#241a2b] px-3.5 py-2 text-xs font-semibold text-[#e4dfea] transition-all hover:border-[#df2f4d]/60 hover:bg-[#312138]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              돌아가기
            </button>
            <div>
              <p className="font-mono text-[10px] tracking-[0.26em] text-[#df2f4d]">WORLD MAP</p>
              <h2 className="text-xl font-bold tracking-wide text-[#e4dfea]">
                월드맵 · 지역 선택
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <div className="border border-[#e4dfea]/12 bg-[#100d14] px-3.5 py-1.5 text-[#c8bfd4]">
              해금 지역 <span className="ml-1 font-mono font-bold text-[#fbbf24]">{meta.unlockedStages}/15</span>
            </div>
            <div className="border border-[#e4dfea]/12 bg-[#100d14] px-3.5 py-1.5 text-[#c8bfd4]">
              정복 완료 <span className="ml-1 font-mono font-bold text-[#34d399]">{clearedTotal}/15</span>
            </div>
          </div>
        </div>

        {/* Difficulty Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e4dfea]/10 bg-[#150f1e] px-6 py-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#fb7185]" />
            <span className="text-xs font-semibold text-[#e4dfea]">난이도 선택</span>
            <div className="ml-2 flex items-center gap-1.5">
              {DIFFICULTY_ORDER.map((id) => {
                const c = DIFFICULTY_CONFIG[id];
                const active = diff === id;
                return (
                  <button
                    key={id}
                    onClick={() => onSelectDifficulty(id)}
                    onMouseEnter={onHover}
                    className="cursor-pointer border px-3 py-1.5 text-xs font-bold transition-all"
                    style={{
                      color: active ? '#100d14' : c.color,
                      background: active ? c.color : c.bg,
                      borderColor: active ? c.color : c.border,
                    }}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>
          <p className="text-[11px]" style={{ color: diffCfg.color }}>
            {diffCfg.desc}
          </p>
        </div>

        {/* ACT Tabs */}
        <div className="grid grid-cols-3 border-b border-[#e4dfea]/10 bg-[#120d19]">
          {ACT_LIST.map((act) => {
            const active = selectedAct === act.act;
            const stagesInAct = ALL_STAGES.filter((s) => s.act === act.act);
            const clearedInAct = stagesInAct.filter((s) => meta.stageRecords[String(s.index)]?.cleared).length;
            return (
              <button
                key={act.act}
                onClick={() => setSelectedAct(act.act)}
                onMouseEnter={onHover}
                className={`cursor-pointer border-b-2 px-5 py-3 text-left transition-all ${
                  active
                    ? 'bg-[#21162c] text-[#e4dfea]'
                    : 'border-transparent bg-transparent text-[#9d92ac] hover:bg-[#1a1222]'
                }`}
                style={{ borderBottomColor: active ? act.color : 'transparent' }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">{act.title}</span>
                  <span className="font-mono text-[11px]" style={{ color: act.color }}>
                    {clearedInAct}/5
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-[#9b8fae]">{act.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Stage Grid */}
        <div className="grid flex-1 grid-cols-5 gap-3.5 overflow-y-auto p-5">
          {actStages.map((stage) => {
            const unlocked = stage.index <= meta.unlockedStages;
            const rec = meta.stageRecords[String(stage.index)];
            const cleared = Boolean(rec?.cleared);
            const recDiff = rec?.highestDifficulty
              ? DIFFICULTY_CONFIG[rec.highestDifficulty]
              : null;

            return (
              <div
                key={stage.id}
                className={`flex flex-col justify-between border p-3.5 transition-all ${
                  unlocked
                    ? 'border-[#e4dfea]/16 bg-[#1a1224] hover:border-[#df2f4d]/70 hover:bg-[#231730]'
                    : 'border-[#e4dfea]/8 bg-[#120d17] opacity-65'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className="font-mono text-xs font-bold"
                      style={{ color: unlocked ? stage.bossAccentColor : '#6e647c' }}
                    >
                      {String(stage.index).padStart(2, '0')}
                    </span>
                    {cleared ? (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-[#34d399]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        완료
                      </span>
                    ) : !unlocked ? (
                      <Lock className="h-3.5 w-3.5 text-[#756b84]" />
                    ) : (
                      <span className="text-[10px] font-semibold text-[#fbbf24]">도전 가능</span>
                    )}
                  </div>

                  {/* Biome Preview Swatch */}
                  <div
                    className="mt-2.5 h-16 w-full border border-[#e4dfea]/10 p-2 flex flex-col justify-end relative overflow-hidden"
                    style={{
                      background: `radial-gradient(circle at 75% 25%, ${stage.palette.skyGlow}, transparent 70%), linear-gradient(135deg, ${stage.palette.floorA}, ${stage.palette.baseBg})`,
                    }}
                  >
                    <span className="font-mono text-[9px] uppercase tracking-wider text-[#e4dfea]/60">
                      {stage.name}
                    </span>
                    <span className="text-sm font-bold text-[#f3eef9]">{stage.koreanName}</span>
                  </div>

                  <p className="mt-2 text-[11px] leading-snug text-[#a99eba]">{stage.subtitle}</p>

                  <div className="mt-2.5 flex items-center gap-1.5 border-t border-[#e4dfea]/10 pt-2 text-[11px] text-[#e4dfea]/90">
                    <Skull className="h-3.5 w-3.5 shrink-0" style={{ color: stage.bossAccentColor }} />
                    <span className="truncate font-semibold">{stage.bossKoreanName}</span>
                  </div>

                  {rec && (
                    <div className="mt-2 space-y-1 bg-[#100d14]/80 p-2 text-[10px] text-[#b4a9c4]">
                      <div className="flex justify-between">
                        <span>최단 기록</span>
                        <span className="font-mono text-[#e4dfea]">{rec.bestTime > 0 ? formatClock(rec.bestTime) : '-'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>최고 레벨 · 처치</span>
                        <span className="font-mono text-[#e4dfea]">Lv.{rec.bestLevel} / {rec.bestKills}</span>
                      </div>
                      {recDiff && (
                        <div className="flex justify-between">
                          <span>최고 난이도</span>
                          <span className="font-bold" style={{ color: recDiff.color }}>{recDiff.label}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <button
                  disabled={!unlocked}
                  onClick={() => unlocked && onStartStage(stage.index, diff)}
                  onMouseEnter={unlocked ? onHover : undefined}
                  className={`mt-3 flex w-full items-center justify-center gap-1.5 border py-2 text-xs font-bold transition-all ${
                    unlocked
                      ? 'cursor-pointer border-[#df2f4d]/70 bg-[#b51f38] text-white hover:bg-[#df2f4d]'
                      : 'cursor-not-allowed border-[#e4dfea]/10 bg-[#1a1520] text-[#6d637b]'
                  }`}
                >
                  {unlocked ? (
                    <>
                      {cleared ? <Trophy className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      {cleared ? '다시 도전' : '출전하기'}
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5" />
                      이전 지역 클리어 필요
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
