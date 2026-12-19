import React, { useEffect } from 'react';
import {
  Crosshair,
  Flame,
  Heart,
  Sparkles,
  Swords,
  Wind,
  Zap,
} from 'lucide-react';
import { RARITY_CONFIG } from '../game/constants';
import { UpgradeCardOption, UpgradeStatKey } from '../game/types';

interface LevelUpModalProps {
  level: number;
  cards: UpgradeCardOption[];
  onSelect: (card: UpgradeCardOption) => void;
}

function renderStatIcon(statKey: UpgradeStatKey, color: string) {
  const props = { className: 'w-6 h-6', style: { color } };
  switch (statKey) {
    case 'attackPower':
      return <Swords {...props} />;
    case 'attackSpeed':
      return <Zap {...props} />;
    case 'moveSpeed':
      return <Wind {...props} />;
    case 'maxHp':
      return <Heart {...props} />;
    case 'critChance':
      return <Crosshair {...props} />;
    case 'dashCooldown':
      return <Wind {...props} />;
    case 'skillDamage':
      return <Flame {...props} />;
    case 'xpGain':
      return <Sparkles {...props} />;
  }
}

export const LevelUpModal: React.FC<LevelUpModalProps> = ({ level, cards, onSelect }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '1' && cards[0]) onSelect(cards[0]);
      else if (e.key === '2' && cards[1]) onSelect(cards[1]);
      else if (e.key === '3' && cards[2]) onSelect(cards[2]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cards, onSelect]);

  return (
    <div
      className="anim-fade-in absolute inset-0 z-40 bg-[#09060d]/84 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="레벨업 스킬 선택"
    >
      <div className="w-full max-w-[860px] space-y-6 text-center">
        <div className="anim-modal-in">
          <p className="font-mono text-xs tracking-[0.2em] text-[#cf8b99] mb-1">
            레벨 {level} 달성
          </p>
          <h2 className="font-gothic text-3xl sm:text-4xl font-bold tracking-[0.08em] text-[#e4dfea] gothic-title-glow">
            레벨 업
          </h2>
          <p className="text-xs text-[#9e93ad] mt-2">
            강화 카드 1개를 선택하세요 (숫자키 1 · 2 · 3)
          </p>
          <div className="gothic-divider max-w-[320px] mx-auto mt-4" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {cards.map((card, index) => {
            const rarity = RARITY_CONFIG[card.rarity];
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelect(card)}
                className="anim-card-in br-btn-sheen group text-left rounded-md p-5 flex flex-col justify-between gap-5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e4dfea]"
                style={{
                  animationDelay: `${index * 85}ms`,
                  background: rarity.bg,
                  border: `1.5px solid ${rarity.border}`,
                  boxShadow: `0 12px 30px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.08)`,
                }}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[11px] font-semibold tracking-[0.14em]"
                      style={{ color: rarity.color }}
                    >
                      {rarity.label}
                    </span>
                    <span className="font-mono text-[11px] text-[#9e93ad]">[{index + 1}]</span>
                  </div>

                  <div
                    className="w-12 h-12 rounded flex items-center justify-center bg-[#100d14]/70"
                    style={{ border: `1px solid ${rarity.border}` }}
                  >
                    {renderStatIcon(card.statKey, rarity.color)}
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-[#f4effa]">{card.title}</h3>
                    <p className="text-xs text-[#b8adc8] mt-1.5 leading-relaxed">
                      {card.description}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-white/10 flex items-center justify-between">
                  <span
                    className="font-mono text-sm font-semibold tabular-nums"
                    style={{ color: rarity.color }}
                  >
                    {card.valueLabel}
                  </span>
                  <span className="text-[11px] text-[#d9d0e8] group-hover:text-white">
                    선택
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
