import React from 'react';
import { ChevronRight, Cloud, ShoppingBag, Sparkles, User } from 'lucide-react';
import { getCostumeDef } from '../game/constants';
import { getStrings, GameLanguage } from '../game/i18n';
import { formatClock } from '../game/storage';
import { AuthUserInfo, CostumeId, SaveSnapshot } from '../game/types';

interface TitleMenuProps {
  saveSnapshot: SaveSnapshot | null;
  bestTime: number;
  bestKills: number;
  bestLevel: number;
  highestStage?: number;
  souls: number;
  equippedCostume: CostumeId;
  unspentStatPoints: number;
  unspentSkillPoints: number;
  authUser: AuthUserInfo | null;
  pixelCrisp: boolean;
  language?: GameLanguage;
  onStartNew: () => void;
  onContinue: () => void;
  onOpenWorldMap: () => void;
  onOpenCollection: () => void;
  onOpenGrowth: () => void;
  onOpenShop: () => void;
  onOpenAccount: () => void;
  onOpenSettings: () => void;
  onHoverSound: () => void;
}

const EMBERS = [
  { left: '12%', bottom: '8%', delay: '0s', duration: '6.8s', size: 3 },
  { left: '26%', bottom: '4%', delay: '1.4s', duration: '7.6s', size: 2.5 },
  { left: '42%', bottom: '6%', delay: '2.9s', duration: '6.2s', size: 3.5 },
  { left: '58%', bottom: '10%', delay: '0.7s', duration: '8.1s', size: 2 },
  { left: '71%', bottom: '5%', delay: '3.6s', duration: '7.2s', size: 3 },
  { left: '84%', bottom: '8%', delay: '2.1s', duration: '6.5s', size: 2.5 },
  { left: '91%', bottom: '12%', delay: '4.2s', duration: '7.9s', size: 3 },
  { left: '64%', bottom: '2%', delay: '5.1s', duration: '6.4s', size: 2 },
];

export const TitleMenu: React.FC<TitleMenuProps> = ({
  saveSnapshot,
  bestTime,
  bestKills,
  bestLevel,
  highestStage = 1,
  souls,
  equippedCostume,
  unspentStatPoints,
  unspentSkillPoints,
  authUser,
  pixelCrisp,
  language = 'ko',
  onStartNew,
  onContinue,
  onOpenWorldMap,
  onOpenCollection,
  onOpenGrowth,
  onOpenShop,
  onOpenAccount,
  onOpenSettings,
  onHoverSound,
}) => {
  const costume = getCostumeDef(equippedCostume);
  const totalGrowthPts = unspentStatPoints + unspentSkillPoints;
  const t = getStrings(language);
  const menuItems: Array<{
    id: string;
    label: string;
    sub: string;
    disabled?: boolean;
    primary?: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'start',
      label: t.menuStart,
      sub: t.menuStartSub,
      primary: true,
      onClick: onStartNew,
    },
    {
      id: 'continue',
      label: t.menuContinue,
      sub: saveSnapshot
        ? `LV.${saveSnapshot.level} · 제${saveSnapshot.stageIndex}지역 · ${formatClock(saveSnapshot.survivalTime)}`
        : t.menuContinueEmpty,
      disabled: !saveSnapshot,
      onClick: onContinue,
    },
    {
      id: 'worldmap',
      label: t.menuWorldMap,
      sub: t.menuWorldMapSub,
      onClick: onOpenWorldMap,
    },
    {
      id: 'collection',
      label: t.menuCollection,
      sub: t.menuCollectionSub,
      onClick: onOpenCollection,
    },
    {
      id: 'settings',
      label: t.menuSettings,
      sub: t.menuSettingsSub,
      onClick: onOpenSettings,
    },
  ];

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#100D14] select-none">
      {/* Dramatic Night-to-Crimson Sky */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 69% 38%, rgba(181,31,56,0.42) 0%, rgba(92,16,32,0.28) 28%, rgba(36,26,43,0.88) 58%, #100D14 100%)',
        }}
      />

      {/* Huge Blood Moon behind REI */}
      <div className="absolute right-[10%] top-[6%] w-[36%] aspect-square pointer-events-none">
        <div
          className="anim-moon-halo absolute inset-[-18%] rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(223,47,77,0.52) 0%, rgba(181,31,56,0.2) 50%, rgba(16,13,20,0) 74%)',
          }}
        />
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background:
              'radial-gradient(circle at 38% 36%, #f05a74 0%, #c82542 42%, #7a1224 78%, #3c0a14 100%)',
            boxShadow: 'inset -18px -18px 42px rgba(16,13,20,0.55), 0 0 80px rgba(181,31,56,0.45)',
          }}
        />
        {/* Subtle moon craters */}
        <div className="absolute left-[24%] top-[28%] w-[16%] h-[16%] rounded-full bg-[#6d1022]/30 blur-[2px]" />
        <div className="absolute right-[26%] top-[46%] w-[22%] h-[20%] rounded-full bg-[#4a0b17]/35 blur-[3px]" />
        <div className="absolute left-[40%] bottom-[22%] w-[14%] h-[12%] rounded-full bg-[#520c1a]/28 blur-[2px]" />
      </div>

      {/* Ruined Gothic City Skyline (Distant Layer) */}
      <svg
        className="absolute inset-x-0 bottom-[6%] w-full h-[54%] pointer-events-none opacity-85"
        viewBox="0 0 1600 500"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 500 L0 310 L40 310 L40 245 L62 195 L84 245 L84 320 L132 320 L132 270 L170 270 L170 335 L230 335 L230 220 L248 160 L264 210 L290 210 L290 340 L355 340 L355 250 L382 250 L382 190 L402 128 L422 190 L422 250 L452 250 L452 365 L520 365 L520 290 L575 290 L575 350 L645 350 L645 268 L690 268 L690 340 L765 340 L765 215 L784 148 L804 215 L804 315 L872 315 L872 355 L930 355 L930 235 L958 175 L985 235 L985 320 L1050 320 L1050 280 L1115 280 L1115 190 L1138 118 L1162 190 L1162 270 L1215 270 L1215 335 L1285 335 L1285 250 L1315 198 L1342 250 L1342 325 L1410 325 L1410 225 L1436 160 L1462 225 L1462 300 L1525 300 L1525 255 L1600 255 L1600 500 Z"
          fill="#1b1222"
        />
      </svg>

      {/* Ruined Cathedral Foreground Silhouette */}
      <svg
        className="absolute inset-x-0 bottom-0 w-full h-[38%] pointer-events-none"
        viewBox="0 0 1600 360"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 360 L0 190 L38 170 L66 80 L94 170 L94 240 L160 240 L160 210 L210 210 L210 278 L280 278 L280 235 L312 180 L345 235 L345 292 L465 292 L465 258 L545 258 L545 305 L650 305 L650 276 L720 276 L720 310 L960 310 L960 274 L1035 274 L1035 296 L1185 296 L1185 245 L1245 245 L1245 280 L1345 280 L1345 200 L1382 125 L1418 200 L1418 258 L1495 258 L1495 162 L1526 92 L1558 162 L1558 228 L1600 228 L1600 360 Z"
          fill="#100D14"
        />
        {/* Broken gothic arch rim highlight */}
        <path
          d="M66 80 L94 170 M312 180 L345 235 M1382 125 L1418 200 M1526 92 L1558 162"
          stroke="rgba(181,31,56,0.45)"
          strokeWidth="2"
          fill="none"
        />
      </svg>

      {/* Low Drifting Crimson Mist */}
      <div
        className="anim-mist absolute inset-x-[-10%] bottom-[8%] h-[28%] pointer-events-none blur-2xl"
        style={{
          background:
            'linear-gradient(180deg, rgba(181,31,56,0) 0%, rgba(181,31,56,0.18) 52%, rgba(36,26,43,0.45) 100%)',
        }}
      />

      {/* Rising Ash Embers */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {EMBERS.map((e, i) => (
          <span
            key={i}
            className="anim-ember absolute rounded-full"
            style={{
              left: e.left,
              bottom: e.bottom,
              width: e.size,
              height: e.size,
              animationDelay: e.delay,
              animationDuration: e.duration,
              backgroundColor: i % 2 === 0 ? '#ff4d6d' : '#e4dfea',
              boxShadow: i % 2 === 0 ? '0 0 8px #b51f38' : '0 0 6px #e4dfea',
            }}
          />
        ))}
      </div>

      {/* Compact Top-Right Quick Hub: Growth · Shop · Account */}
      <div className="absolute top-[4.5%] right-[4%] z-30 flex items-center gap-2">
        <button
          type="button"
          onMouseEnter={onHoverSound}
          onClick={onOpenGrowth}
          className="px-3 py-1.5 bg-[#1a1322]/86 hover:bg-[#2a1d35] border border-[#e4dfea]/18 hover:border-[#fbbf24]/55 text-[#e4dfea] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#fde68a]" />
          {t.btnGrowth}
          {totalGrowthPts > 0 && (
            <span className="px-1.5 py-0.2 rounded bg-[#fbbf24] text-[#100d14] text-[10px] font-bold font-mono">
              {totalGrowthPts}
            </span>
          )}
        </button>
        <button
          type="button"
          onMouseEnter={onHoverSound}
          onClick={onOpenShop}
          className="px-3 py-1.5 bg-[#1a1322]/86 hover:bg-[#2a1d35] border border-[#e4dfea]/18 hover:border-[#b51f38]/65 text-[#e4dfea] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <ShoppingBag className="w-3.5 h-3.5 text-[#fda4af]" />
          {t.btnShop}
        </button>
        <button
          type="button"
          onMouseEnter={onHoverSound}
          onClick={onOpenAccount}
          className="px-3 py-1.5 bg-[#1a1322]/86 hover:bg-[#2a1d35] border border-[#e4dfea]/18 hover:border-[#4ade80]/55 text-[#e4dfea] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer max-w-[160px]"
        >
          {authUser ? (
            <Cloud className="w-3.5 h-3.5 text-[#86efac] shrink-0" />
          ) : (
            <User className="w-3.5 h-3.5 text-[#c4b5fd] shrink-0" />
          )}
          <span className="truncate">{authUser ? authUser.displayName || t.btnAccount : t.btnGuest}</span>
        </button>
      </div>

      {/* Prominent Protagonist REI on the Right (Live Equipped Costume) */}
      <div className="absolute right-[4%] lg:right-[6.5%] bottom-[2%] h-[92%] w-[48%] flex items-end justify-center pointer-events-none">
        {/* Soft crimson-violet backlight behind REI */}
        <div
          className="absolute bottom-[12%] w-[58%] h-[68%] rounded-full blur-3xl opacity-45"
          style={{
            background:
              'radial-gradient(circle, rgba(223,47,77,0.5) 0%, rgba(36,26,43,0.1) 68%, transparent 100%)',
          }}
        />
        <img
          src={costume.sprites.hero}
          alt={`주인공 REI - ${costume.name}`}
          referrerPolicy="no-referrer"
          draggable={false}
          className={`anim-rei-float relative z-10 h-full w-auto object-contain drop-shadow-[0_18px_36px_rgba(0,0,0,0.75)] ${
            pixelCrisp ? 'pixelated' : ''
          }`}
        />
      </div>

      {/* Left Gothic Title & Menu Column */}
      <div className="relative z-20 h-full flex flex-col justify-between px-[7%] py-[6%] max-w-[54%]">
        {/* Brand Title */}
        <div className="pt-[2%]">
          <p className="text-[11px] sm:text-xs tracking-[0.38em] text-[#cf8b99] font-medium mb-3">
            GOTHIC ACTION ROGUELIKE
          </p>
          <h1 className="font-gothic font-extrabold tracking-[0.06em] leading-[0.94] text-[#e4dfea] gothic-title-glow text-[clamp(2.4rem,5.4vw,4.9rem)]">
            BLOOD
            <span className="block text-[#df2f4d] mt-1">REAPER</span>
          </h1>
          <div className="gothic-divider w-[82%] max-w-[360px] mt-5" />
        </div>

        {/* 4 Functional Main Menu Buttons */}
        <nav aria-label="메인 메뉴" className="flex flex-col gap-2.5 sm:gap-3 w-full max-w-[340px]">
          {menuItems.map((item) => {
            const isDisabled = Boolean(item.disabled);
            return (
              <button
                key={item.id}
                type="button"
                disabled={isDisabled}
                onMouseEnter={() => {
                  if (!isDisabled) onHoverSound();
                }}
                onClick={item.onClick}
                className={`br-btn-sheen group relative w-full flex items-center justify-between px-5 py-3 sm:py-3.5 text-left cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#df2f4d] ${
                  item.primary
                    ? 'bg-[#b51f38]/92 hover:bg-[#cc2743] text-[#f5f1fa] border border-[#e4dfea]/35 shadow-[0_6px_24px_rgba(181,31,56,0.38)]'
                    : 'bg-[#1a1322]/82 hover:bg-[#2a1d35]/94 text-[#e4dfea] border border-[#e4dfea]/16 hover:border-[#b51f38]/75'
                }`}
              >
                <div>
                  <span className="block font-gothic text-sm sm:text-base font-bold tracking-[0.14em] whitespace-nowrap">
                    {item.label}
                  </span>
                  <span
                    className={`block text-[11px] mt-0.5 tabular-nums ${
                      item.primary ? 'text-[#f3d4da]' : 'text-[#9e93ad]'
                    }`}
                  >
                    {item.sub}
                  </span>
                </div>
                <ChevronRight
                  className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                    isDisabled ? '' : 'group-hover:translate-x-1'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Quiet Footer Line */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] sm:text-xs text-[#9e93ad] tabular-nums">
          <span>영혼 {souls}</span>
          <span aria-hidden="true">·</span>
          <span>최고 지역 {highestStage}/15</span>
          <span aria-hidden="true">·</span>
          <span>최고 LV.{bestLevel}</span>
          {bestTime > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                최고 기록 {formatClock(bestTime)} · {bestKills}처치
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
