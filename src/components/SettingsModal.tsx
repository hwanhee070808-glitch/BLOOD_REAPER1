import React, { useState } from 'react';
import { Globe, Music, RotateCcw, Volume2, X } from 'lucide-react';
import { getStrings, LANGUAGE_LABELS, GameLanguage } from '../game/i18n';
import { GameSettings } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  hasSave: boolean;
  onChange: (next: GameSettings) => void;
  onClearSave: () => void;
  onClose: () => void;
}

const LANGUAGES: GameLanguage[] = ['ko', 'en', 'ja'];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  hasSave,
  onChange,
  onClearSave,
  onClose,
}) => {
  const [clearedNotice, setClearedNotice] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const t = getStrings(settings.language);

  const toggle = (
    key: keyof Pick<
      GameSettings,
      | 'bgmEnabled'
      | 'sfxEnabled'
      | 'screenShake'
      | 'showMinimap'
      | 'pixelCrisp'
      | 'autoAttack'
      | 'showDamageNumbers'
    >,
  ) => {
    onChange({ ...settings, [key]: !settings[key] });
  };

  return (
    <div
      className="anim-fade-in absolute inset-0 z-40 bg-[#0b0710]/86 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.settingsTitle}
    >
      <div className="anim-modal-in gothic-panel rounded-md w-full max-w-[520px] p-6 space-y-5 max-h-[92%] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#e4dfea]/12 pb-3">
          <div>
            <p className="text-[10px] tracking-[0.26em] text-[#cf8b99]">시스템 · {t.settingsSub}</p>
            <h2 className="font-gothic text-xl font-bold tracking-[0.08em] text-[#e4dfea]">
              {t.settingsTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.settingsClose}
            className="w-9 h-9 rounded flex items-center justify-center text-[#a89db8] hover:text-white hover:bg-[#241a2b] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Language Selector */}
        <div className="bg-[#16101c] border border-[#e4dfea]/12 rounded p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-sm text-[#e4dfea]">
            <Globe className="w-4 h-4 text-[#fbbf24]" />
            <span>언어 선택</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {LANGUAGES.map((lang) => {
              const active = (settings.language ?? 'ko') === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onChange({ ...settings, language: lang })}
                  className={`py-1.5 text-xs font-semibold rounded border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#b51f38] border-[#df2f4d] text-white'
                      : 'bg-[#1f1728] border-[#e4dfea]/12 text-[#b8aec6] hover:text-[#e4dfea]'
                  }`}
                >
                  {LANGUAGE_LABELS[lang]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Independent Audio Mix Sliders */}
        <div className="space-y-3.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="br-master-vol" className="text-[#e4dfea] inline-flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-[#cf8b99]" />
                마스터 볼륨
              </label>
              <span className="font-mono text-xs text-[#cf8b99] tabular-nums">
                {settings.masterVolume}%
              </span>
            </div>
            <input
              id="br-master-vol"
              type="range"
              min={0}
              max={100}
              value={settings.masterVolume}
              onChange={(e) => onChange({ ...settings, masterVolume: Number(e.target.value) })}
              className="br-slider w-full cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
            <div className="bg-[#16101c] border border-[#e4dfea]/10 rounded p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="br-bgm-vol" className="text-[#e4dfea] inline-flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5 text-[#c084fc]" />
                  배경음악 (BGM)
                </label>
                <span className="font-mono text-[11px] text-[#c4b5fd] tabular-nums">
                  {settings.bgmEnabled ? `${settings.bgmVolume}%` : '끄기'}
                </span>
              </div>
              <input
                id="br-bgm-vol"
                type="range"
                min={0}
                max={100}
                disabled={!settings.bgmEnabled}
                value={settings.bgmVolume}
                onChange={(e) => onChange({ ...settings, bgmVolume: Number(e.target.value) })}
                className="br-slider w-full cursor-pointer disabled:opacity-40"
              />
            </div>

            <div className="bg-[#16101c] border border-[#e4dfea]/10 rounded p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="br-sfx-vol" className="text-[#e4dfea] inline-flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-[#df2f4d]" />
                  효과음 (SFX)
                </label>
                <span className="font-mono text-[11px] text-[#f3a8b6] tabular-nums">
                  {settings.sfxEnabled ? `${settings.sfxVolume}%` : '끄기'}
                </span>
              </div>
              <input
                id="br-sfx-vol"
                type="range"
                min={0}
                max={100}
                disabled={!settings.sfxEnabled}
                value={settings.sfxVolume}
                onChange={(e) => onChange({ ...settings, sfxVolume: Number(e.target.value) })}
                className="br-slider w-full cursor-pointer disabled:opacity-40"
              />
            </div>
          </div>
        </div>

        <div className="h-px bg-[#e4dfea]/10" />

        {/* Toggle Rows */}
        <div className="space-y-3">
          {[
            {
              key: 'autoAttack' as const,
              label: '자동 기본 공격',
              desc: '클릭 없이도 가장 가까운 적 방향으로 자동 공격',
              checked: Boolean(settings.autoAttack),
            },
            {
              key: 'showDamageNumbers' as const,
              label: '피해 숫자 표시',
              desc: '전투 중 일반 및 치명타 피해 수치 출력',
              checked: settings.showDamageNumbers !== false,
            },
            {
              key: 'bgmEnabled' as const,
              label: '배경음악 재생',
              desc: '스테이지 및 보스전 고딕 사운드트랙',
              checked: settings.bgmEnabled,
            },
            {
              key: 'sfxEnabled' as const,
              label: '효과음 재생',
              desc: '공격 · 스킬 · 피격 · 보스 및 UI 사운드',
              checked: settings.sfxEnabled,
            },
            {
              key: 'screenShake' as const,
              label: '화면 흔들림',
              desc: '타격 및 보스 패턴 시 진동 연출',
              checked: settings.screenShake,
            },
            {
              key: 'showMinimap' as const,
              label: '미니맵 표시',
              desc: '우측 상단 구역 미니맵 활성화',
              checked: settings.showMinimap,
            },
            {
              key: 'pixelCrisp' as const,
              label: '픽셀 선명도 보정',
              desc: 'REI 도트 스프라이트 경계를 선명하게 유지',
              checked: settings.pixelCrisp,
            },
          ].map((row) => (
            <div key={row.key} className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm text-[#e4dfea]">{row.label}</p>
                <p className="text-[11px] text-[#9e93ad]">{row.desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={row.checked}
                onClick={() => toggle(row.key)}
                className={`w-11 h-6 rounded-sm border relative transition-colors cursor-pointer shrink-0 ${
                  row.checked
                    ? 'bg-[#b51f38] border-[#df2f4d]'
                    : 'bg-[#17111d] border-[#e4dfea]/20'
                }`}
              >
                <span
                  className={`absolute top-0.5 w-4 h-4 rounded-[2px] bg-[#e4dfea] transition-transform ${
                    row.checked ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          ))}
        </div>

        <div className="h-px bg-[#e4dfea]/10" />

        {/* Data Reset with 2-step confirmation */}
        <div className="flex items-center justify-between gap-3">
          <div className="text-xs text-[#9e93ad]">
            {clearedNotice
              ? '진행 저장 데이터가 초기화되었습니다.'
              : confirmReset
                ? '정말로 현재 이어하기 데이터를 삭제할까요?'
                : hasSave
                  ? '저장된 이어하기 데이터를 삭제합니다.'
                  : '삭제할 저장 데이터가 없습니다.'}
          </div>
          {confirmReset && hasSave ? (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2.5 py-1.5 text-xs border border-[#e4dfea]/16 bg-[#1d1524] hover:bg-[#2a1f33] text-[#d5cce2] transition-colors cursor-pointer"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearSave();
                  setConfirmReset(false);
                  setClearedNotice(true);
                }}
                className="px-2.5 py-1.5 text-xs border border-[#df2f4d] bg-[#b51f38] hover:bg-[#cc2743] text-white transition-colors cursor-pointer"
              >
                확인 삭제
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={!hasSave}
              onClick={() => {
                setClearedNotice(false);
                setConfirmReset(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#e4dfea]/16 bg-[#1d1524] hover:bg-[#b51f38] hover:border-[#b51f38] text-[#e4dfea] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              저장 초기화
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="br-btn-sheen w-full py-2.5 bg-[#b51f38] hover:bg-[#cc2743] text-white text-sm font-medium border border-[#e4dfea]/20 cursor-pointer"
        >
          {t.settingsClose}
        </button>
      </div>
    </div>
  );
};
