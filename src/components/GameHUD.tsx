import React, { useEffect, useState } from 'react';
import { Flame, Orbit, Skull, Pause, Sparkles, Wind } from 'lucide-react';
import { getCostumeDef, REI_EXPRESSIONS } from '../game/constants';
import { DIFFICULTY_CONFIG } from '../game/worldData';
import { formatClock } from '../game/storage';
import { CostumeId, HUDState, SkillId } from '../game/types';

interface GameHUDProps {
  hud: HUDState;
  equippedCostume: CostumeId;
  showMinimap: boolean;
  pixelCrisp: boolean;
  minimapRef: React.RefObject<HTMLCanvasElement | null>;
  onPause: () => void;
  onTriggerSkill: (id: SkillId) => void;
}

function renderSkillIcon(id: SkillId) {
  switch (id) {
    case 'shot':
      return <Flame className="w-5 h-5" />;
    case 'storm':
      return <Orbit className="w-5 h-5" />;
    case 'harvest':
      return <Sparkles className="w-5 h-5" />;
    case 'dash':
      return <Wind className="w-5 h-5" />;
  }
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  equippedCostume,
  showMinimap,
  pixelCrisp,
  minimapRef,
  onPause,
  onTriggerSkill,
}) => {
  const diffCfg = DIFFICULTY_CONFIG[hud.difficulty ?? 'normal'] ?? DIFFICULTY_CONFIG.normal;
  const costumeSprites = getCostumeDef(equippedCostume).sprites;
  const portraitSrc =
    hud.expression === 'angry'
      ? costumeSprites.angry
      : hud.expression === 'happy'
        ? costumeSprites.happy
        : hud.expression === 'surprised'
          ? costumeSprites.surprised
          : hud.expression === 'neutral'
            ? costumeSprites.neutral
            : REI_EXPRESSIONS[hud.expression] ?? costumeSprites.neutral;
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const xpPct = Math.max(0, Math.min(100, (hud.xp / hud.xpToNext) * 100));
  const isLowHp = hpPct <= 30 && hud.hp > 0;
  const [lagHpPct, setLagHpPct] = useState(hpPct);

  useEffect(() => {
    if (hpPct >= lagHpPct) {
      setLagHpPct(hpPct);
      return;
    }
    const id = window.setTimeout(() => setLagHpPct(hpPct), 240);
    return () => window.clearTimeout(id);
  }, [hpPct, lagHpPct]);

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3.5 sm:p-5">
      {/* Top Row: Player Vitality (Left) · Timer/Kills (Center) · Minimap & Pause (Right) */}
      <div className="flex items-start justify-between gap-4">
        {/* Player Portrait + HP + XP */}
        <div
          className={`pointer-events-auto gothic-panel rounded-md p-2.5 flex items-center gap-3 min-w-[248px] sm:min-w-[290px] transition-colors ${
            hud.playerHitFlash > 0
              ? '!border-[#df2f4d]'
              : isLowHp
                ? 'anim-hp-low !border-[#df2f4d]/80'
                : ''
          }`}
        >
          <div className="relative w-14 h-14 shrink-0 rounded bg-[#140e1b] border border-[#b51f38]/55 overflow-hidden flex items-end justify-center">
            <img
              src={portraitSrc}
              alt="REI"
              referrerPolicy="no-referrer"
              className={`w-full h-full object-contain ${pixelCrisp ? 'pixelated' : ''}`}
            />
          </div>
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-gothic text-sm font-bold tracking-[0.12em] text-[#e4dfea]">
                REI
              </span>
              <span className="font-mono text-[11px] text-[#cf8b99] tabular-nums">
                LV.{hud.level}
              </span>
            </div>

            {/* HP Bar with delayed trailing damage bar */}
            <div>
              <div className="flex items-center justify-between text-[10px] mb-0.5 tabular-nums">
                <span className={isLowHp ? 'text-[#ff4d6d] font-semibold' : 'text-[#c9b7c4]'}>체력</span>
                <span className="font-mono text-[#e4dfea]">
                  {hud.hp} / {hud.maxHp}
                </span>
              </div>
              <div className="relative h-2.5 w-full bg-[#120d16] border border-[#e4dfea]/12 overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 transition-all duration-300 ease-out"
                  style={{
                    width: `${lagHpPct}%`,
                    backgroundColor: 'rgba(255, 210, 218, 0.72)',
                  }}
                />
                <div
                  className="relative h-full transition-all duration-100"
                  style={{
                    width: `${hpPct}%`,
                    background: 'linear-gradient(90deg, #7a1224 0%, #b51f38 55%, #df2f4d 100%)',
                  }}
                />
              </div>
            </div>

            {/* XP Gauge */}
            <div>
              <div className="flex items-center justify-between text-[10px] mb-0.5 tabular-nums">
                <span className="text-[#9e93ad]">경험치</span>
                <span className="font-mono text-[#b9aec8]">{Math.round(xpPct)}%</span>
              </div>
              <div className="h-1.5 w-full bg-[#120d16] border border-[#e4dfea]/10 overflow-hidden">
                <div
                  className="h-full transition-all duration-200"
                  style={{
                    width: `${xpPct}%`,
                    background: 'linear-gradient(90deg, #6b21a8 0%, #a855f7 60%, #e4dfea 100%)',
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Center Survival Time, Kills, SOUL & Stage/Wave */}
        <div className="flex flex-col items-center gap-1.5 flex-1 max-w-[540px] px-2">
          <div className="gothic-panel rounded-md px-4 sm:px-5 py-1.5 sm:py-2 flex items-center gap-4 sm:gap-5">
            <div className="text-center">
              <span className="block text-[9px] tracking-[0.18em] text-[#9e93ad]">생존 시간</span>
              <span className="block font-mono text-base sm:text-xl font-semibold text-[#e4dfea] tabular-nums">
                {formatClock(hud.survivalTime)}
              </span>
            </div>
            <div className="h-6 w-px bg-[#e4dfea]/14" />
            <div className="text-center">
              <span className="block text-[9px] tracking-[0.18em] text-[#9e93ad]">처치</span>
              <span className="inline-flex items-center gap-1.5 font-mono text-base sm:text-xl font-semibold text-[#f3a8b6] tabular-nums">
                <Skull className="w-3.5 h-3.5 text-[#b51f38]" />
                {hud.kills}
              </span>
            </div>
            <div className="h-6 w-px bg-[#e4dfea]/14" />
            <div className="text-center">
              <span className="block text-[9px] tracking-[0.18em] text-[#9e93ad]">영혼</span>
              <span className="inline-flex items-center gap-1 font-mono text-base sm:text-xl font-semibold text-[#c4b5fd] tabular-nums">
                <Sparkles className="w-3.5 h-3.5 text-[#a855f7]" />
                {hud.totalSouls}
              </span>
            </div>
          </div>

          {/* Stage & Wave Progress Strip */}
          <div className="gothic-panel rounded px-3 py-1 flex items-center gap-2.5 w-full max-w-[420px]">
            <span
              className="px-1.5 py-0.5 text-[9px] font-bold border shrink-0"
              style={{
                color: diffCfg.color,
                borderColor: diffCfg.border,
                background: diffCfg.bg,
              }}
            >
              {diffCfg.label}
            </span>
            <span className="text-[11px] font-bold text-[#e4dfea] whitespace-nowrap">
              제{hud.stageIndex}지역 · {hud.zoneName}
            </span>
            <span className="h-3 w-px bg-[#e4dfea]/16" />
            {hud.wave >= 4 ? (
              <span className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#df2f4d] animate-pulse whitespace-nowrap ml-auto">
                보스전
              </span>
            ) : (
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <span className="font-mono text-[10px] font-semibold text-[#cf8b99] whitespace-nowrap">
                  웨이브 {hud.wave}/3
                </span>
                <div className="h-1.5 flex-1 bg-[#120d16] border border-[#e4dfea]/12 overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${Math.max(0, Math.min(100, hud.waveProgress * 100))}%`,
                      background: 'linear-gradient(90deg, #7a1224 0%, #b51f38 60%, #df2f4d 100%)',
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Boss Health Bar */}
          {hud.boss && (
            <div className="w-full max-w-[440px] gothic-panel rounded-md px-3.5 py-2 border border-[#df2f4d]/65 shadow-[0_6px_28px_rgba(181,31,56,0.35)] mt-0.5">
              <div className="flex items-baseline justify-between gap-2 mb-1">
                <div className="flex items-baseline gap-2 min-w-0">
                  <span className="font-gothic text-xs sm:text-sm font-bold tracking-[0.14em] text-[#f5f1fa] truncate">
                    {hud.boss.name}
                  </span>
                  <span className="hidden sm:inline text-[10px] text-[#cf8b99] truncate">
                    {hud.boss.title}
                  </span>
                  {hud.boss.phase === 2 && (
                    <span className="font-mono text-[9px] font-bold tracking-[0.12em] px-1.5 py-0.5 bg-[#b51f38]/85 text-[#fde68a] border border-[#fbbf24]/50">
                      2페이즈
                    </span>
                  )}
                </div>
                <span className="font-mono text-[10px] text-[#e4dfea] tabular-nums shrink-0">
                  {Math.max(0, Math.ceil(hud.boss.hp))} / {hud.boss.maxHp}
                </span>
              </div>
              <div className="h-2.5 w-full bg-[#120d16] border border-[#df2f4d]/40 overflow-hidden">
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${Math.max(0, Math.min(100, (hud.boss.hp / hud.boss.maxHp) * 100))}%`,
                    background:
                      hud.boss.phase === 2
                        ? 'linear-gradient(90deg, #991b1b 0%, #df2f4d 50%, #fb7185 100%)'
                        : 'linear-gradient(90deg, #5f0f20 0%, #b51f38 55%, #df2f4d 100%)',
                  }}
                />
              </div>
            </div>
          )}

          {hud.lastDropNotice && (
            <div className="gothic-panel rounded px-3.5 py-1 text-xs font-medium text-[#fde68a] border border-[#fbbf24]/50">
              {hud.lastDropNotice}
            </div>
          )}
        </div>

        {/* Right Minimap + Pause */}
        <div className="pointer-events-auto flex items-start gap-2.5">
          {showMinimap && (
            <div className="gothic-panel rounded-md p-1.5 hidden sm:block">
              <canvas
                ref={minimapRef}
                width={150}
                height={100}
                className="block rounded-[2px] border border-[#e4dfea]/12"
              />
              <span className="block text-[9px] text-[#9e93ad] text-center mt-1 truncate max-w-[150px]">
                제{hud.stageIndex}지역 · {hud.zoneName}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={onPause}
            aria-label="일시정지"
            title="일시정지 (ESC)"
            className="gothic-panel rounded-md w-11 h-11 flex items-center justify-center text-[#e4dfea] hover:border-[#b51f38] hover:text-white transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Non-blocking Stage Story Event Banner */}
      {hud.storyBanner && !hud.bossWarning && (
        <div className="anim-modal-in pointer-events-none self-center my-auto pb-[18%] flex flex-col items-center text-center px-6">
          <div className="gothic-panel rounded-md px-7 py-3.5 border border-[#b51f38]/55 shadow-[0_12px_40px_rgba(0,0,0,0.65)] max-w-[560px]">
            <p className="font-gothic text-sm sm:text-base font-bold tracking-[0.26em] text-[#df2f4d] mb-1.5">
              {hud.storyBanner.title}
            </p>
            <p className="text-xs sm:text-sm text-[#e4dfea]/95 italic leading-relaxed">
              &ldquo;{hud.storyBanner.quote}&rdquo;
            </p>
          </div>
        </div>
      )}

      {/* Dramatic Boss Spawn Warning Slash */}
      {hud.bossWarning && (
        <div className="anim-boss-warn pointer-events-none self-center my-auto pb-[14%] w-full max-w-[680px]">
          <div
            className="px-8 py-4 text-center border-y-2 border-[#df2f4d]"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(122,18,36,0.88) 22%, rgba(28,10,18,0.95) 50%, rgba(122,18,36,0.88) 78%, transparent 100%)',
            }}
          >
            <p className="font-mono text-[11px] font-bold tracking-[0.28em] text-[#fde68a]">
              경고 · 보스 출현
            </p>
            <p className="font-gothic text-2xl sm:text-3xl font-extrabold tracking-[0.16em] text-[#f5f1fa] gothic-title-glow mt-1">
              {hud.bossWarning.name}
            </p>
            <p className="text-xs text-[#fca5a5] mt-0.5">{hud.bossWarning.title}</p>
          </div>
        </div>
      )}

      {/* Bottom Row: Key Hints (Left) · Skill Slots (Center) */}
      <div className="flex items-end justify-between gap-4">
        <p className="hidden md:block text-[11px] text-[#9e93ad]/90 tracking-wide bg-[#100D14]/65 px-3 py-1.5 rounded border border-[#e4dfea]/10">
          {hud.statusHint}
        </p>

        {/* 4 Skill Slots */}
        <div className="pointer-events-auto mx-auto md:mx-0 md:mr-auto md:ml-[10%] flex items-center gap-2.5">
          {hud.skills.map((slot) => {
            const onCd = slot.cooldownLeft > 0;
            const cdRatio = onCd ? slot.cooldownLeft / slot.cooldownMax : 0;
            return (
              <button
                key={slot.id}
                type="button"
                onClick={() => onTriggerSkill(slot.id)}
                className={`relative w-14 h-14 sm:w-[62px] sm:h-[62px] rounded-md gothic-panel flex flex-col items-center justify-center gap-0.5 overflow-hidden transition-all duration-150 cursor-pointer ${
                  slot.activeFlash > 0
                    ? 'border-[#df2f4d] scale-95'
                    : onCd
                      ? 'border-[#e4dfea]/12 opacity-80'
                      : 'border-[#e4dfea]/24 hover:border-[#b51f38]'
                }`}
                title={`${slot.name} (${slot.keyLabel})`}
              >
                <span className={onCd ? 'text-[#7c708a]' : 'text-[#e4dfea]'}>
                  {renderSkillIcon(slot.id)}
                </span>
                <span className="text-[9px] text-[#a79cb8] truncate max-w-[54px]">{slot.name}</span>

                {/* Cooldown Sweep */}
                {onCd && (
                  <div
                    className="absolute inset-x-0 bottom-0 bg-[#100d14]/78 pointer-events-none flex items-center justify-center"
                    style={{ height: `${Math.min(100, cdRatio * 100)}%` }}
                  />
                )}
                {onCd && (
                  <span className="absolute inset-0 flex items-center justify-center font-mono text-sm font-bold text-[#e4dfea] tabular-nums drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                    {slot.cooldownLeft.toFixed(1)}
                  </span>
                )}

                {/* Keybind badge */}
                <span className="absolute top-1 left-1.5 font-mono text-[8px] font-semibold text-[#cf8b99]">
                  {slot.keyLabel === 'SPACE' ? 'SPC' : slot.keyLabel}
                </span>
              </button>
            );
          })}
        </div>

        <div className="hidden md:block w-[160px]" aria-hidden="true" />
      </div>
    </div>
  );
};
