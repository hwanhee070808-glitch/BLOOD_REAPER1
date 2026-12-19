import React from 'react';
import { formatClock } from '../game/storage';
import { HUDState } from '../game/types';

interface PauseOverlayProps {
  hud: HUDState;
  unspentGrowthPoints?: number;
  onResume: () => void;
  onRestart: () => void;
  onOpenInventory: () => void;
  onOpenGrowth: () => void;
  onOpenShop: () => void;
  onOpenSettings: () => void;
  onSaveAndQuit: () => void;
  onSummonBoss?: () => void;
}

export const PauseOverlay: React.FC<PauseOverlayProps> = ({
  hud,
  unspentGrowthPoints = 0,
  onResume,
  onRestart,
  onOpenInventory,
  onOpenGrowth,
  onOpenShop,
  onOpenSettings,
  onSaveAndQuit,
  onSummonBoss,
}) => {
  return (
    <div
      className="anim-fade-in absolute inset-0 z-30 bg-[#0b0710]/78 backdrop-blur-sm flex items-center justify-center p-6"
      role="dialog"
      aria-modal="true"
      aria-label="일시정지"
    >
      <div className="anim-modal-in gothic-panel rounded-md w-full max-w-[390px] p-7 space-y-6 text-center">
        <div>
          <p className="text-[11px] tracking-[0.18em] text-[#cf8b99] mb-1">
            제{hud.stageIndex}지역 · {hud.zoneName}
          </p>
          <h2 className="font-gothic text-2xl font-bold tracking-[0.14em] text-[#e4dfea]">
            일시정지
          </h2>
          <div className="gothic-divider mt-4" />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-[#b8aec6] tabular-nums">
          <span>LV.{hud.level}</span>
          <span aria-hidden="true">·</span>
          <span>생존 {formatClock(hud.survivalTime)}</span>
          <span aria-hidden="true">·</span>
          <span>처치 {hud.kills}</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#c4b5fd]">{hud.totalSouls} SOUL</span>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="br-btn-sheen w-full py-3 bg-[#b51f38] hover:bg-[#cc2743] text-[#f5f1fa] font-medium text-sm border border-[#e4dfea]/25 cursor-pointer"
          >
            계속하기
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenGrowth}
              className="py-2.5 bg-[#241a2b] hover:bg-[#32243c] text-[#fde68a] text-xs font-medium border border-[#fbbf24]/30 transition-colors cursor-pointer"
            >
              성장·스킬 {unspentGrowthPoints > 0 ? `(${unspentGrowthPoints})` : ''}
            </button>
            <button
              type="button"
              onClick={onOpenShop}
              className="py-2.5 bg-[#241a2b] hover:bg-[#32243c] text-[#fda4af] text-xs font-medium border border-[#df2f4d]/30 transition-colors cursor-pointer"
            >
              상점·코스튬
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenInventory}
            className="w-full py-2.5 bg-[#241a2b] hover:bg-[#32243c] text-[#e4dfea] text-sm border border-[#e4dfea]/14 transition-colors cursor-pointer"
          >
            인벤토리 · 영구 강화
          </button>
          {onSummonBoss && hud.wave < 4 && (
            <button
              type="button"
              onClick={onSummonBoss}
              className="w-full py-2.5 bg-[#351322] hover:bg-[#4b1a30] text-[#fca5a5] text-sm border border-[#df2f4d]/45 transition-colors cursor-pointer"
            >
              보스 즉시 소환
            </button>
          )}
          <button
            type="button"
            onClick={onSaveAndQuit}
            className="w-full py-2.5 bg-[#1b1422] hover:bg-[#2a1f33] text-[#e4dfea] text-sm border border-[#e4dfea]/12 transition-colors cursor-pointer"
          >
            저장 후 메인 메뉴
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full py-2.5 bg-[#1b1422] hover:bg-[#2a1f33] text-[#e4dfea] text-sm border border-[#e4dfea]/12 transition-colors cursor-pointer"
          >
            설정
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 bg-transparent hover:bg-[#241a2b]/60 text-[#b8aec6] hover:text-[#e4dfea] text-sm border border-[#e4dfea]/10 transition-colors cursor-pointer"
          >
            처음부터 다시 시작
          </button>
        </div>
      </div>
    </div>
  );
};
