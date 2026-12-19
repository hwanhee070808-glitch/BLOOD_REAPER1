import React, { useState } from 'react';
import { Cloud, CloudOff, KeyRound, LogOut, Mail, RefreshCw, Shield, User, X } from 'lucide-react';
import {
  formatAuthErrorKorean,
  sendResetEmail,
  signInWithEmail,
  signOutAccount,
  signUpWithEmail,
} from '../game/cloudSync';
import { AuthUserInfo } from '../game/types';

interface AccountModalProps {
  user: AuthUserInfo | null;
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  lastSyncAt: number | null;
  onManualSync: () => Promise<void>;
  onClose: () => void;
}

type AuthMode = 'login' | 'signup' | 'reset';

export const AccountModal: React.FC<AccountModalProps> = ({
  user,
  cloudSyncStatus,
  lastSyncAt,
  onManualSync,
  onClose,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (!email.trim()) {
      setMessage({ kind: 'err', text: '이메일 주소를 입력해 주세요.' });
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
        setMessage({
          kind: 'ok',
          text: '로그인 성공! 로컬 게스트 데이터가 클라우드와 안전하게 병합됩니다.',
        });
      } else if (mode === 'signup') {
        if (password.length < 6) {
          setMessage({ kind: 'err', text: '비밀번호는 최소 6자 이상이어야 합니다.' });
          setBusy(false);
          return;
        }
        await signUpWithEmail(email, password, nickname);
        setMessage({
          kind: 'ok',
          text: '회원가입 완료! 현재 진행 데이터가 클라우드에 자동 저장됩니다.',
        });
      } else {
        await sendResetEmail(email);
        setMessage({
          kind: 'ok',
          text: '비밀번호 재설정 메일을 발송했습니다. 메일함을 확인해 주세요.',
        });
      }
    } catch (err) {
      setMessage({ kind: 'err', text: formatAuthErrorKorean(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await signOutAccount();
      setMessage({ kind: 'ok', text: '로그아웃되었습니다. 게스트 모드로 전환됩니다.' });
    } catch (err) {
      setMessage({ kind: 'err', text: formatAuthErrorKorean(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="anim-fade-in absolute inset-0 z-30 bg-[#0b0710]/86 backdrop-blur-sm flex items-center justify-center p-5"
      role="dialog"
      aria-modal="true"
      aria-label="계정 및 클라우드 저장"
    >
      <div className="anim-modal-in gothic-panel rounded-md w-full max-w-[440px] overflow-hidden border border-[#e4dfea]/18">
        <div className="flex items-center justify-between px-6 py-4 bg-[#140e1a] border-b border-[#e4dfea]/10">
          <div>
            <p className="text-[10px] tracking-[0.22em] text-[#df2f4d] font-gothic">
              계정 · 클라우드
            </p>
            <h2 className="font-gothic text-lg font-bold tracking-[0.06em] text-[#e4dfea]">
              계정 · 클라우드 저장
            </h2>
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

        <div className="p-6 space-y-4">
          {user ? (
            <div className="space-y-4">
              <div className="p-4 bg-[#160f1d] border border-[#4ade80]/35 rounded space-y-2.5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#241a2b] border border-[#4ade80]/45 flex items-center justify-center">
                    <User className="w-5 h-5 text-[#86efac]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#f5f1fa] truncate">
                      {user.displayName || 'REAPER'}
                    </p>
                    <p className="text-[11px] font-mono text-[#9e93ad] truncate">{user.email}</p>
                  </div>
                </div>
                <div className="h-px bg-[#e4dfea]/10" />
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 text-[#86efac]">
                    <Cloud className="w-3.5 h-3.5" />
                    {cloudSyncStatus === 'syncing'
                      ? '클라우드 동기화 중...'
                      : cloudSyncStatus === 'error'
                        ? '동기화 오류 발생'
                        : '클라우드 저장 활성화'}
                  </span>
                  {lastSyncAt && (
                    <span className="font-mono text-[#9e93ad]">
                      {new Date(lastSyncAt).toLocaleTimeString('ko-KR', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  )}
                </div>
              </div>

              <p className="text-[11px] text-[#b8aec6] leading-relaxed">
                레벨, 능력치, 20개 스킬 트리, SOUL, 코스튬, 인벤토리, 거래 내역, 설정이 Firebase Firestore에 자동 저장됩니다.
              </p>

              {message && (
                <p
                  className={`text-xs px-3 py-2 rounded border ${
                    message.kind === 'ok'
                      ? 'bg-[#12261c] border-[#4ade80]/40 text-[#86efac]'
                      : 'bg-[#2a121a] border-[#df2f4d]/50 text-[#fda4af]'
                  }`}
                >
                  {message.text}
                </p>
              )}

              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={busy || cloudSyncStatus === 'syncing'}
                  onClick={onManualSync}
                  className="flex-1 py-2.5 text-xs font-medium bg-[#241a2b] hover:bg-[#32243c] border border-[#e4dfea]/18 text-[#e4dfea] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  지금 동기화
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleLogout}
                  className="flex-1 py-2.5 text-xs font-medium bg-[#3b1520] hover:bg-[#521d2d] border border-[#df2f4d]/50 text-[#fda4af] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  로그아웃
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="p-3 bg-[#171020] border border-[#e4dfea]/12 rounded flex items-center gap-2.5 text-[11px] text-[#b8aec6]">
                <CloudOff className="w-4 h-4 text-[#fbbf24] shrink-0" />
                <span>
                  현재 <strong className="text-[#fde68a]">게스트 모드</strong>로 플레이 중입니다.
                  회원가입/로그인 시 기존 게스트 기록이 클라우드로 안전하게 병합됩니다.
                </span>
              </div>

              <div className="flex gap-1.5 bg-[#120d17] p-1 rounded border border-[#e4dfea]/10">
                {(
                  [
                    { id: 'login', label: '로그인' },
                    { id: 'signup', label: '회원가입' },
                    { id: 'reset', label: '비밀번호 재설정' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setMode(t.id);
                      setMessage(null);
                    }}
                    className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                      mode === t.id
                        ? 'bg-[#b51f38] text-[#f5f1fa]'
                        : 'text-[#9e93ad] hover:text-[#e4dfea]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="space-y-3">
                {mode === 'signup' && (
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#b8aec6]">닉네임 (선택)</span>
                    <input
                      type="text"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      maxLength={40}
                      placeholder="예: 붉은 달의 사신"
                      className="w-full px-3 py-2 text-xs bg-[#100c16] border border-[#e4dfea]/16 rounded text-[#f5f1fa] focus:outline-none focus:border-[#b51f38]"
                    />
                  </label>
                )}

                <label className="block space-y-1">
                  <span className="text-[11px] text-[#b8aec6] flex items-center gap-1">
                    <Mail className="w-3 h-3" /> 이메일
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="reaper@example.com"
                    className="w-full px-3 py-2 text-xs bg-[#100c16] border border-[#e4dfea]/16 rounded text-[#f5f1fa] focus:outline-none focus:border-[#b51f38]"
                  />
                </label>

                {mode !== 'reset' && (
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#b8aec6] flex items-center gap-1">
                      <KeyRound className="w-3 h-3" /> 비밀번호
                    </span>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="6자 이상 입력"
                      className="w-full px-3 py-2 text-xs bg-[#100c16] border border-[#e4dfea]/16 rounded text-[#f5f1fa] focus:outline-none focus:border-[#b51f38]"
                    />
                  </label>
                )}

                {message && (
                  <p
                    className={`text-xs px-3 py-2 rounded border ${
                      message.kind === 'ok'
                        ? 'bg-[#12261c] border-[#4ade80]/40 text-[#86efac]'
                        : 'bg-[#2a121a] border-[#df2f4d]/50 text-[#fda4af]'
                    }`}
                  >
                    {message.text}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="br-btn-sheen w-full py-2.5 bg-[#b51f38] hover:bg-[#cc2743] text-[#f5f1fa] text-xs font-semibold border border-[#e4dfea]/25 cursor-pointer disabled:opacity-60"
                >
                  {busy
                    ? '처리 중...'
                    : mode === 'login'
                      ? '로그인 및 클라우드 연결'
                      : mode === 'signup'
                        ? '계정 생성 및 저장'
                        : '재설정 메일 보내기'}
                </button>
              </form>

              <div className="pt-2 border-t border-[#e4dfea]/10 flex items-center justify-between text-[11px] text-[#9e93ad]">
                <span className="flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-[#c084fc]" />
                  Firebase Auth 보안 인증
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  className="text-[#e4dfea] hover:text-[#fda4af] underline cursor-pointer"
                >
                  게스트로 계속하기
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
