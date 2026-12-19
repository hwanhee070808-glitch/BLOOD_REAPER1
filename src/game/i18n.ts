export type GameLanguage = 'ko' | 'en' | 'ja';

export const LANGUAGE_LABELS: Record<GameLanguage, string> = {
  ko: '한국어',
  en: 'English',
  ja: '日本語',
};

export interface I18nStrings {
  menuStart: string;
  menuStartSub: string;
  menuContinue: string;
  menuContinueEmpty: string;
  menuWorldMap: string;
  menuWorldMapSub: string;
  menuCollection: string;
  menuCollectionSub: string;
  menuSettings: string;
  menuSettingsSub: string;
  btnGrowth: string;
  btnShop: string;
  btnGuest: string;
  btnAccount: string;
  hudSurvival: string;
  hudKills: string;
  hudSouls: string;
  hudHint: string;
  pauseTitle: string;
  pauseResume: string;
  pauseSaveQuit: string;
  pauseRestart: string;
  pauseSummonBoss: string;
  settingsTitle: string;
  settingsSub: string;
  settingsClose: string;
  gameOverTitle: string;
  gameOverSub: string;
  victoryTitle: string;
  victorySub: string;
  levelUpTitle: string;
  levelUpHint: string;
  stageClearNext: string;
  stageClearTitle: string;
}

const KO: I18nStrings = {
  menuStart: '게임 시작',
  menuStartSub: '새로운 원정을 시작합니다',
  menuContinue: '이어하기',
  menuContinueEmpty: '저장된 진행 없음',
  menuWorldMap: '월드맵',
  menuWorldMapSub: '15개 지역 · 4단계 난이도 선택',
  menuCollection: '도감 · 보관함',
  menuCollectionSub: '몬스터 · 보스 · 장비 · 코스튬 기록',
  menuSettings: '환경 설정',
  menuSettingsSub: '언어 · 오디오 · 화면 · 조작 설정',
  btnGrowth: '성장',
  btnShop: '상점',
  btnGuest: '게스트',
  btnAccount: '계정',
  hudSurvival: '생존 시간',
  hudKills: '처치',
  hudSouls: '영혼(SOUL)',
  hudHint: 'WASD 이동 · 좌클릭 낫 공격 · Q/E/R 스킬 · SPACE 회피',
  pauseTitle: '일시정지',
  pauseResume: '계속하기',
  pauseSaveQuit: '저장 후 메인 메뉴',
  pauseRestart: '처음부터 다시 시작',
  pauseSummonBoss: '보스 즉시 소환',
  settingsTitle: '환경 설정',
  settingsSub: '언어 · 오디오 · 화면 · 조작',
  settingsClose: '닫기',
  gameOverTitle: '사망',
  gameOverSub: '붉은 달 아래 쓰러졌습니다',
  victoryTitle: '최종 승리',
  victorySub: '죽음의 황제를 토벌하고 심연의 밤을 끝냈습니다.',
  levelUpTitle: '레벨 업',
  levelUpHint: '강화 카드 1개를 선택하세요 (숫자키 1 · 2 · 3)',
  stageClearNext: '다음 지역 진입',
  stageClearTitle: '지역 정복 완료',
};

// Placeholder dictionaries ready for future English / Japanese expansion
const EN: I18nStrings = {
  ...KO,
  menuStart: 'GAME START',
  menuStartSub: 'Begin a new expedition',
  menuContinue: 'CONTINUE',
  menuContinueEmpty: 'No saved run',
  menuWorldMap: 'WORLD MAP',
  menuWorldMapSub: '15 Stages · 4 Difficulties',
  menuCollection: 'CODEX & ARCHIVE',
  menuCollectionSub: 'Monsters · Bosses · Gear · Costumes',
  menuSettings: 'SETTINGS',
  menuSettingsSub: 'Language · Audio · Display · Controls',
  btnGrowth: 'Growth',
  btnShop: 'Shop',
  btnGuest: 'Guest',
  btnAccount: 'Account',
  hudSurvival: 'TIME',
  hudKills: 'KILLS',
  hudSouls: 'SOUL',
  hudHint: 'WASD Move · LMB Slash · Q/E/R Skills · SPACE Dash',
  pauseTitle: 'PAUSED',
  pauseResume: 'Resume',
  pauseSaveQuit: 'Save & Title',
  pauseRestart: 'Restart Stage',
  pauseSummonBoss: 'Summon Boss',
  settingsTitle: 'SETTINGS',
  settingsSub: 'Language · Audio · Display · Controls',
  settingsClose: 'Close',
  gameOverTitle: 'FALLEN',
  gameOverSub: 'Slain beneath the Blood Moon',
  victoryTitle: 'VICTORY',
  victorySub: 'You defeated the Death Emperor.',
  levelUpTitle: 'LEVEL UP',
  levelUpHint: 'Choose 1 upgrade card (Keys 1 · 2 · 3)',
  stageClearNext: 'Next Stage',
  stageClearTitle: 'STAGE CLEARED',
};

const JA: I18nStrings = {
  ...KO,
  menuStart: 'ゲーム開始',
  menuStartSub: '新たな遠征を始める',
  menuContinue: 'つづきから',
  menuContinueEmpty: 'セーブデータなし',
  menuWorldMap: 'ワールドマップ',
  menuWorldMapSub: '全15ステージ・4難易度',
  menuCollection: '図鑑・保管庫',
  menuCollectionSub: 'モンスター・ボス・装備・衣装',
  menuSettings: '環境設定',
  menuSettingsSub: '言語・音量・画面・操作',
  btnGrowth: '成長',
  btnShop: 'ショップ',
  btnGuest: 'ゲスト',
  btnAccount: 'アカウント',
  hudSurvival: '生存時間',
  hudKills: '討伐',
  hudSouls: 'ソウル',
  pauseTitle: '一時停止',
  pauseResume: '再開する',
  pauseSaveQuit: '保存してタイトルへ',
  pauseRestart: '最初からやり直す',
  pauseSummonBoss: 'ボス即時召喚',
  settingsTitle: '環境設定',
  settingsClose: '閉じる',
  gameOverTitle: '敗北',
  victoryTitle: '完全勝利',
  levelUpTitle: 'レベルアップ',
  stageClearNext: '次の地域へ',
  stageClearTitle: 'ステージクリア',
};

export const I18N: Record<GameLanguage, I18nStrings> = {
  ko: KO,
  en: EN,
  ja: JA,
};

export function getStrings(lang: GameLanguage | undefined): I18nStrings {
  if (lang === 'en') return I18N.en;
  if (lang === 'ja') return I18N.ja;
  return I18N.ko;
}
