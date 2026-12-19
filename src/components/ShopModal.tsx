import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Coins,
  History,
  Lock,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  COSTUMES,
  RARITY_CONFIG,
  SELL_PRICES_BY_RARITY,
  SHOP_OFFERS,
} from '../game/constants';
import { getEquipmentSellPrice, rarityRank } from '../game/progression';
import {
  CostumeDef,
  CostumeId,
  EquipmentItem,
  MetaProgress,
  RarityId,
  ShopOffer,
} from '../game/types';

export type ShopTab = 'items' | 'costumes' | 'sell' | 'history';

interface ShopModalProps {
  meta: MetaProgress;
  pixelCrisp: boolean;
  initialTab?: ShopTab;
  onBuyOffer: (offer: ShopOffer) => EquipmentItem | null;
  onBuyCostume: (costumeId: CostumeId) => boolean;
  onEquipCostume: (costumeId: CostumeId) => void;
  onToggleProtect: (uid: string) => void;
  onSellItem: (uid: string) => void;
  onBulkSell: (maxRarity: RarityId) => number;
  onClose: () => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  meta,
  pixelCrisp,
  initialTab = 'costumes',
  onBuyOffer,
  onBuyCostume,
  onEquipCostume,
  onToggleProtect,
  onSellItem,
  onBulkSell,
  onClose,
}) => {
  const [tab, setTab] = useState<ShopTab>(initialTab);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingSellItem, setPendingSellItem] = useState<EquipmentItem | null>(null);
  const [pendingBulkRarity, setPendingBulkRarity] = useState<RarityId | null>(null);
  const [previewCostumeId, setPreviewCostumeId] = useState<CostumeId>(meta.equippedCostume);

  const equippedUidSet = useMemo(
    () => new Set(Object.values(meta.equipped).filter(Boolean) as string[]),
    [meta.equipped],
  );

  const sellableItems = useMemo(
    () =>
      meta.inventory
        .filter((i) => !equippedUidSet.has(i.uid))
        .sort((a, b) => rarityRank(b.rarity) - rarityRank(a.rarity) || b.obtainedAt - a.obtainedAt),
    [meta.inventory, equippedUidSet],
  );

  const bulkSummary = useMemo(() => {
    const calc = (maxR: RarityId) => {
      const rankLimit = rarityRank(maxR);
      const targets = sellableItems.filter(
        (i) => !i.isProtected && rarityRank(i.rarity) <= rankLimit,
      );
      return {
        count: targets.length,
        total: targets.reduce((acc, i) => acc + getEquipmentSellPrice(i), 0),
      };
    };
    return {
      common: calc('common'),
      rare: calc('rare'),
      epic: calc('epic'),
    };
  }, [sellableItems]);

  const previewCostume: CostumeDef =
    COSTUMES.find((c) => c.id === previewCostumeId) ?? COSTUMES[0];

  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
    };
  }, []);

  const showNotice = (msg: string) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setNotice(msg);
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setNotice((curr) => (curr === msg ? null : curr));
    }, 3000);
  };

  const handleOfferClick = (offer: ShopOffer) => {
    if (meta.souls < offer.cost) {
      showNotice('보유 SOUL이 부족합니다.');
      return;
    }
    const bought = onBuyOffer(offer);
    if (bought) {
      showNotice(`[${RARITY_CONFIG[bought.rarity].label}] ${bought.name} 획득 완료!`);
    }
  };

  const handleCostumeAction = (c: CostumeDef) => {
    const owned = meta.ownedCostumes.includes(c.id);
    if (owned) {
      onEquipCostume(c.id);
      setPreviewCostumeId(c.id);
      showNotice(`'${c.name}' 코스튬을 장착했습니다.`);
      return;
    }
    if (meta.souls < c.price) {
      showNotice('SOUL이 부족합니다.');
      return;
    }
    const ok = onBuyCostume(c.id);
    if (ok) {
      setPreviewCostumeId(c.id);
      showNotice(`'${c.name}' 코스튬 구매 및 장착 완료!`);
    }
  };

  const confirmSingleSell = () => {
    if (!pendingSellItem) return;
    const price = getEquipmentSellPrice(pendingSellItem);
    onSellItem(pendingSellItem.uid);
    showNotice(`${pendingSellItem.name} 판매 완료 (+${price} SOUL)`);
    setPendingSellItem(null);
  };

  const confirmBulkSell = () => {
    if (!pendingBulkRarity) return;
    const gained = onBulkSell(pendingBulkRarity);
    if (gained > 0) showNotice(`일괄 판매 완료 (+${gained} SOUL)`);
    setPendingBulkRarity(null);
  };

  return (
    <div
      className="anim-fade-in absolute inset-0 z-30 bg-[#0b0710]/86 backdrop-blur-sm flex items-center justify-center p-5"
      role="dialog"
      aria-modal="true"
      aria-label="혈월의 상점"
    >
      <div className="anim-modal-in gothic-panel rounded-md w-full max-w-[980px] h-[86%] flex flex-col overflow-hidden border border-[#e4dfea]/18 relative">
        {/* Header with NPC Banner */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e4dfea]/10 bg-[#140e1a]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded border border-[#b51f38]/50 bg-[#2a121e] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5 text-[#fda4af]" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] tracking-[0.24em] text-[#df2f4d] font-gothic">
                MERCHANT NPC · CARMEN
              </p>
              <h2 className="font-gothic text-lg font-bold tracking-[0.06em] text-[#e4dfea] truncate">
                혈월의 상인 카르멘
              </h2>
            </div>
            <div className="ml-4 px-3 py-1 rounded bg-[#211730] border border-[#c084fc]/35 font-mono text-xs text-[#e9d5ff] flex items-center gap-1.5 tabular-nums shrink-0">
              <Coins className="w-3.5 h-3.5 text-[#c4b5fd]" />
              {meta.souls.toLocaleString()} SOUL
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

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 px-6 py-2.5 bg-[#120d17] border-b border-[#e4dfea]/8 flex-wrap">
          {(
            [
              { id: 'costumes', label: '코스튬 상점 (6)', icon: Sparkles },
              { id: 'items', label: '장비 구매', icon: ShoppingBag },
              { id: 'sell', label: '아이템 판매', icon: Trash2 },
              { id: 'history', label: '거래 내역', icon: History },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-1.5 text-xs font-medium flex items-center gap-1.5 border transition-colors cursor-pointer ${
                tab === id
                  ? 'bg-[#b51f38] border-[#e4dfea]/25 text-[#f5f1fa]'
                  : 'bg-[#1e1526] border-[#e4dfea]/10 text-[#b8aec6] hover:text-[#e4dfea]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
          {notice && (
            <span className="ml-auto text-xs px-3 py-1 rounded bg-[#2a1724] border border-[#fbbf24]/40 text-[#fde68a]">
              {notice}
            </span>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'costumes' && (
            <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] gap-5 h-full">
              {/* Live Sprite Preview */}
              <div className="bg-[#150e1c] border border-[#e4dfea]/12 rounded p-4 flex flex-col items-center justify-between text-center">
                <div className="w-full">
                  <span
                    className="text-[10px] font-semibold tracking-wider px-2 py-0.5 rounded border"
                    style={{
                      color: RARITY_CONFIG[previewCostume.rarity].color,
                      borderColor: RARITY_CONFIG[previewCostume.rarity].border,
                      background: RARITY_CONFIG[previewCostume.rarity].bg,
                    }}
                  >
                    {RARITY_CONFIG[previewCostume.rarity].label}
                  </span>
                  <h3 className="font-gothic text-lg font-bold text-[#f5f1fa] mt-2">
                    {previewCostume.name}
                  </h3>
                  <p className="text-[10px] font-gothic tracking-[0.2em] text-[#9e93ad]">
                    {previewCostume.englishName}
                  </p>
                </div>

                <div className="relative w-full h-56 my-2 flex items-center justify-center bg-[radial-gradient(circle_at_50%_60%,rgba(181,31,56,0.22),transparent_70%)] rounded">
                  <img
                    src={previewCostume.sprites.hero}
                    alt={previewCostume.name}
                    className="max-h-full max-w-full object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.65)]"
                    style={{ imageRendering: pixelCrisp ? 'pixelated' : 'auto' }}
                  />
                </div>

                <div className="w-full space-y-2">
                  <p className="text-[11px] text-[#b8aec6] leading-relaxed">
                    {previewCostume.description}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCostumeAction(previewCostume)}
                    disabled={
                      meta.equippedCostume === previewCostume.id ||
                      (!meta.ownedCostumes.includes(previewCostume.id) &&
                        meta.souls < previewCostume.price)
                    }
                    className={`w-full py-2.5 text-xs font-semibold border transition-colors ${
                      meta.equippedCostume === previewCostume.id
                        ? 'bg-[#251a30] border-[#4ade80]/35 text-[#86efac] cursor-default'
                        : meta.ownedCostumes.includes(previewCostume.id)
                          ? 'bg-[#b51f38] hover:bg-[#cc2743] border-[#e4dfea]/25 text-[#f5f1fa] cursor-pointer'
                          : meta.souls >= previewCostume.price
                            ? 'bg-[#b51f38] hover:bg-[#cc2743] border-[#fbbf24]/50 text-[#fde68a] cursor-pointer'
                            : 'bg-[#1f1726] border-[#e4dfea]/10 text-[#6e647c] cursor-not-allowed'
                    }`}
                  >
                    {meta.equippedCostume === previewCostume.id
                      ? '현재 장착 중'
                      : meta.ownedCostumes.includes(previewCostume.id)
                        ? '무료 장착'
                        : `${previewCostume.price} SOUL 구매`}
                  </button>
                </div>
              </div>

              {/* 6-Costume Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 content-start">
                {COSTUMES.map((c) => {
                  const owned = meta.ownedCostumes.includes(c.id);
                  const equipped = meta.equippedCostume === c.id;
                  const selected = previewCostumeId === c.id;
                  const rc = RARITY_CONFIG[c.rarity];
                  return (
                    <div
                      key={c.id}
                      onClick={() => setPreviewCostumeId(c.id)}
                      className="p-3 rounded border transition-all cursor-pointer flex flex-col justify-between bg-[#160f1d]"
                      style={{
                        borderColor: equipped
                          ? '#4ade80'
                          : selected
                            ? '#fbbf24'
                            : rc.border,
                        boxShadow: selected ? '0 0 18px rgba(251,191,36,0.16)' : 'none',
                      }}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className="text-[10px] font-semibold" style={{ color: rc.color }}>
                            {rc.label}
                          </span>
                          {equipped ? (
                            <span className="text-[10px] text-[#86efac] flex items-center gap-0.5">
                              <Check className="w-3 h-3" /> 장착중
                            </span>
                          ) : owned ? (
                            <span className="text-[10px] text-[#c4b5fd]">보유</span>
                          ) : null}
                        </div>
                        <div className="h-28 flex items-center justify-center bg-[#0f0b14] rounded border border-[#e4dfea]/8 mb-2 overflow-hidden">
                          <img
                            src={c.sprites.hero}
                            alt={c.name}
                            className="h-full object-contain"
                            style={{ imageRendering: pixelCrisp ? 'pixelated' : 'auto' }}
                          />
                        </div>
                        <p className="text-xs font-bold text-[#f5f1fa] truncate">{c.name}</p>
                        <p className="text-[10px] font-mono text-[#9e93ad]">
                          {owned ? '영구 보유 (무료 교체)' : `${c.price} SOUL`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCostumeAction(c);
                        }}
                        disabled={equipped || (!owned && meta.souls < c.price)}
                        className={`mt-2 w-full py-1.5 text-[11px] font-medium border transition-colors ${
                          equipped
                            ? 'bg-[#192820] border-[#4ade80]/30 text-[#86efac] cursor-default'
                            : owned
                              ? 'bg-[#2a1a35] hover:bg-[#3a2448] border-[#c084fc]/35 text-[#f5f1fa] cursor-pointer'
                              : meta.souls >= c.price
                                ? 'bg-[#b51f38] hover:bg-[#cc2743] border-[#e4dfea]/20 text-[#fde68a] cursor-pointer'
                                : 'bg-[#1d1624] border-[#e4dfea]/8 text-[#6e647c] cursor-not-allowed'
                        }`}
                      >
                        {equipped ? '장착 중' : owned ? '장착' : '구매'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'items' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {SHOP_OFFERS.map((offer) => {
                const canAfford = meta.souls >= offer.cost;
                return (
                  <div
                    key={offer.id}
                    className="p-4 rounded bg-[#160f1d] border border-[#e4dfea]/12 flex flex-col justify-between gap-3"
                    style={{ borderColor: `${offer.accentColor}55` }}
                  >
                    <div>
                      <p
                        className="text-[10px] font-gothic tracking-[0.2em]"
                        style={{ color: offer.accentColor }}
                      >
                        {offer.kind === 'mystery_box' ? 'RELIC CHEST' : 'EQUIPMENT'}
                      </p>
                      <h3 className="font-gothic text-base font-bold text-[#f5f1fa] mt-1">
                        {offer.title}
                      </h3>
                      <p className="text-xs text-[#b8aec6] mt-1 leading-relaxed">
                        {offer.subtitle}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[#e4dfea]/10">
                      <span className="font-mono text-sm font-semibold text-[#c4b5fd] tabular-nums">
                        {offer.cost} SOUL
                      </span>
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => handleOfferClick(offer)}
                        className={`px-3.5 py-1.5 text-xs font-medium border transition-colors ${
                          canAfford
                            ? 'bg-[#b51f38] hover:bg-[#cc2743] border-[#e4dfea]/25 text-[#f5f1fa] cursor-pointer'
                            : 'bg-[#1f1726] border-[#e4dfea]/8 text-[#6e647c] cursor-not-allowed'
                        }`}
                      >
                        구매
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'sell' && (
            <div className="space-y-4">
              {/* Bulk Sell Bar */}
              <div className="p-3.5 bg-[#150e1c] border border-[#e4dfea]/12 rounded flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-2 text-xs text-[#b8aec6] mr-auto">
                  <ShieldCheck className="w-4 h-4 text-[#4ade80]" />
                  장착 중인 아이템과 <span className="text-[#fde68a]">보호(잠금)</span>된 아이템은 판매되지 않습니다.
                </div>
                {(['common', 'rare', 'epic'] as const).map((r) => {
                  const info = bulkSummary[r];
                  const label =
                    r === 'common' ? '일반' : r === 'rare' ? '희귀 이하' : '영웅 이하';
                  return (
                    <button
                      key={r}
                      type="button"
                      disabled={info.count === 0}
                      onClick={() => setPendingBulkRarity(r)}
                      className={`px-3 py-1.5 text-xs border transition-colors ${
                        info.count > 0
                          ? 'bg-[#2a1a22] hover:bg-[#3d1f2d] border-[#df2f4d]/45 text-[#fda4af] cursor-pointer'
                          : 'bg-[#1c1522] border-[#e4dfea]/8 text-[#6e647c] cursor-not-allowed'
                      }`}
                    >
                      {label} 일괄 ({info.count}개 · +{info.total} SOUL)
                    </button>
                  );
                })}
              </div>

              {/* Price Guide */}
              <div className="flex items-center gap-3 flex-wrap text-[11px] font-mono text-[#9e93ad]">
                <span>판매 단가:</span>
                {(['common', 'rare', 'epic', 'legendary', 'mythic'] as const).map((r) => (
                  <span key={r} style={{ color: RARITY_CONFIG[r].color }}>
                    {RARITY_CONFIG[r].label} {SELL_PRICES_BY_RARITY[r]}
                  </span>
                ))}
              </div>

              {sellableItems.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#8b809a]">
                  판매 가능한 미장착 아이템이 없습니다.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {sellableItems.map((item) => {
                    const rc = RARITY_CONFIG[item.rarity];
                    const price = getEquipmentSellPrice(item);
                    const locked = Boolean(item.isProtected);
                    return (
                      <div
                        key={item.uid}
                        className="p-3 bg-[#160f1d] border rounded flex items-center justify-between gap-3"
                        style={{ borderColor: locked ? 'rgba(251,191,36,0.45)' : rc.border }}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-semibold" style={{ color: rc.color }}>
                              [{rc.label}]
                            </span>
                            <span className="font-gothic text-sm font-bold text-[#e4dfea] truncate">
                              {item.name}
                            </span>
                            {locked && (
                              <span className="text-[10px] text-[#fde68a]">보호됨</span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#b8aec6] mt-0.5">{item.statLabel}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onToggleProtect(item.uid)}
                            className={`p-1.5 border cursor-pointer ${
                              locked
                                ? 'bg-[#352915] border-[#fbbf24]/50 text-[#fde68a]'
                                : 'bg-[#201728] border-[#e4dfea]/12 text-[#9e93ad] hover:text-[#e4dfea]'
                            }`}
                            title={locked ? '보호 해제' : '아이템 보호(잠금)'}
                          >
                            {locked ? (
                              <Lock className="w-3.5 h-3.5" />
                            ) : (
                              <Unlock className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={locked}
                            onClick={() => setPendingSellItem(item)}
                            className={`px-2.5 py-1.5 text-[11px] font-mono border ${
                              locked
                                ? 'bg-[#1b1420] border-[#e4dfea]/8 text-[#6e647c] cursor-not-allowed'
                                : 'bg-[#3b1520] hover:bg-[#521d2d] border-[#df2f4d]/50 text-[#fda4af] cursor-pointer'
                            }`}
                          >
                            +{price}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'history' && (
            <div className="space-y-2">
              {meta.transactions.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#8b809a]">
                  아직 구매·판매 내역이 없습니다.
                </div>
              ) : (
                meta.transactions.map((tx) => {
                  const positive = tx.amount >= 0;
                  return (
                    <div
                      key={tx.id}
                      className="px-4 py-2.5 bg-[#160f1d] border border-[#e4dfea]/10 rounded flex items-center justify-between gap-4 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="text-[10px] font-mono text-[#9e93ad] mr-2">
                          {new Date(tx.at).toLocaleString('ko-KR', {
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span className="text-[#f5f1fa] font-medium">{tx.label}</span>
                      </div>
                      <span
                        className={`font-mono font-semibold shrink-0 tabular-nums ${
                          positive ? 'text-[#86efac]' : 'text-[#fda4af]'
                        }`}
                      >
                        {positive ? `+${tx.amount}` : tx.amount} SOUL
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Sell Confirmation Dialog */}
        {(pendingSellItem || pendingBulkRarity) && (
          <div className="absolute inset-0 z-40 bg-[#08050d]/82 flex items-center justify-center p-6">
            <div className="gothic-panel rounded-md p-6 w-full max-w-[360px] text-center space-y-4 border border-[#df2f4d]/45">
              <h3 className="font-gothic text-base font-bold text-[#f5f1fa]">판매 확인</h3>
              {pendingSellItem ? (
                <p className="text-xs text-[#d6cedf] leading-relaxed">
                  <strong style={{ color: RARITY_CONFIG[pendingSellItem.rarity].color }}>
                    [{RARITY_CONFIG[pendingSellItem.rarity].label}] {pendingSellItem.name}
                  </strong>
                  을(를) 판매하여{' '}
                  <strong className="text-[#c4b5fd]">
                    +{getEquipmentSellPrice(pendingSellItem)} SOUL
                  </strong>
                  을 획득하시겠습니까?
                </p>
              ) : pendingBulkRarity ? (
                <p className="text-xs text-[#d6cedf] leading-relaxed">
                  보호되지 않은 미장착{' '}
                  <strong>
                    {pendingBulkRarity === 'common'
                      ? '일반'
                      : pendingBulkRarity === 'rare'
                        ? '희귀 이하'
                        : '영웅 이하'}
                  </strong>{' '}
                  아이템을 모두 판매하고{' '}
                  <strong className="text-[#c4b5fd]">
                    +{bulkSummary[pendingBulkRarity as 'common' | 'rare' | 'epic'].total} SOUL
                  </strong>
                  을 획득하시겠습니까?
                </p>
              ) : null}
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setPendingSellItem(null);
                    setPendingBulkRarity(null);
                  }}
                  className="flex-1 py-2 text-xs bg-[#241a2b] hover:bg-[#32243c] text-[#e4dfea] border border-[#e4dfea]/14 cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={pendingSellItem ? confirmSingleSell : confirmBulkSell}
                  className="flex-1 py-2 text-xs bg-[#b51f38] hover:bg-[#cc2743] text-[#f5f1fa] border border-[#e4dfea]/25 cursor-pointer"
                >
                  판매 확정
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
