import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { sanitizeMetaProgress } from './storage';
import { AuthUserInfo, GameSettings, MetaProgress, PlayerStatKey, SkillTreeNodeId } from './types';

export interface CloudSavePayload {
  meta: MetaProgress;
  settings: GameSettings;
  displayName?: string;
}

export function toAuthUserInfo(user: User | null): AuthUserInfo | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName || (user.email ? user.email.split('@')[0] : null),
    emailVerified: user.emailVerified,
  };
}

export function subscribeAuth(callback: (user: AuthUserInfo | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    callback(toAuthUserInfo(user));
  });
}

export function formatAuthErrorKorean(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
      ? err.code
      : '';
  switch (code) {
    case 'auth/invalid-email':
      return '올바른 이메일 형식을 입력해 주세요.';
    case 'auth/email-already-in-use':
      return '이미 가입된 이메일 주소입니다.';
    case 'auth/weak-password':
      return '비밀번호는 최소 6자 이상이어야 합니다.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return '이메일 또는 비밀번호가 올바르지 않습니다.';
    case 'auth/too-many-requests':
      return '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.';
    case 'auth/operation-not-allowed':
      return 'Firebase 콘솔에서 이메일/비밀번호 로그인을 활성화해야 합니다.';
    case 'auth/network-request-failed':
      return '네트워크 연결을 확인한 뒤 다시 시도해 주세요.';
    default:
      return err instanceof Error ? err.message : '인증 처리 중 오류가 발생했습니다.';
  }
}

export async function signUpWithEmail(
  email: string,
  password: string,
  nickname?: string,
): Promise<AuthUserInfo> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanNick = nickname?.trim().slice(0, 40);
  if (cleanNick) {
    try {
      await updateProfile(cred.user, { displayName: cleanNick });
    } catch {
      // Non-fatal profile name failure
    }
  }
  return toAuthUserInfo(cred.user)!;
}

export async function signInWithEmail(email: string, password: string): Promise<AuthUserInfo> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return toAuthUserInfo(cred.user)!;
}

export async function sendResetEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

function buildSaveDocumentBody(
  uid: string,
  meta: MetaProgress,
  settings: GameSettings,
  displayName?: string | null,
) {
  const safeMeta = sanitizeMetaProgress(meta);
  const body: Record<string, unknown> = {
    ownerId: uid,
    schemaVersion: 1,
    souls: Math.round(safeMeta.souls),
    bestLevel: Math.round(safeMeta.bestLevel),
    bestTime: safeMeta.bestTime,
    bestKills: Math.round(safeMeta.bestKills),
    highestStage: Math.round(safeMeta.highestStage),
    unlockedStages: Math.round(safeMeta.unlockedStages),
    selectedDifficulty: safeMeta.selectedDifficulty,
    stageRecords: safeMeta.stageRecords,
    codex: safeMeta.codex,
    accountLevel: Math.round(safeMeta.accountLevel),
    accountXp: safeMeta.accountXp,
    statPoints: Math.round(safeMeta.statPoints),
    statLevels: safeMeta.statLevels,
    skillPoints: Math.round(safeMeta.skillPoints),
    skillTree: safeMeta.skillTree,
    upgrades: safeMeta.upgrades,
    ownedCostumes: safeMeta.ownedCostumes.slice(0, 10),
    equippedCostume: safeMeta.equippedCostume,
    inventory: safeMeta.inventory.slice(0, 60),
    equipped: safeMeta.equipped,
    transactions: safeMeta.transactions.slice(0, 40),
    settings: {
      language: settings.language === 'en' || settings.language === 'ja' ? settings.language : 'ko',
      masterVolume: Math.round(settings.masterVolume),
      bgmVolume: Math.round(settings.bgmVolume),
      sfxVolume: Math.round(settings.sfxVolume),
      bgmEnabled: Boolean(settings.bgmEnabled),
      sfxEnabled: Boolean(settings.sfxEnabled),
      screenShake: Boolean(settings.screenShake),
      showMinimap: Boolean(settings.showMinimap),
      pixelCrisp: Boolean(settings.pixelCrisp),
      autoAttack: Boolean(settings.autoAttack),
      showDamageNumbers: settings.showDamageNumbers !== false,
    },
  };
  if (displayName && displayName.trim().length > 0) {
    body.displayName = displayName.trim().slice(0, 60);
  }
  return body;
}

export async function loadUserCloudData(uid: string): Promise<CloudSavePayload | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    const meta = sanitizeMetaProgress(data);
    const rawSettings = (data.settings && typeof data.settings === 'object' ? data.settings : {}) as Partial<GameSettings>;
    const settings: GameSettings = {
      language: rawSettings.language === 'en' || rawSettings.language === 'ja' ? rawSettings.language : 'ko',
      masterVolume: typeof rawSettings.masterVolume === 'number' ? rawSettings.masterVolume : 75,
      bgmVolume: typeof rawSettings.bgmVolume === 'number' ? rawSettings.bgmVolume : 48,
      sfxVolume: typeof rawSettings.sfxVolume === 'number' ? rawSettings.sfxVolume : 82,
      bgmEnabled: typeof rawSettings.bgmEnabled === 'boolean' ? rawSettings.bgmEnabled : true,
      sfxEnabled: typeof rawSettings.sfxEnabled === 'boolean' ? rawSettings.sfxEnabled : true,
      screenShake: typeof rawSettings.screenShake === 'boolean' ? rawSettings.screenShake : true,
      showMinimap: typeof rawSettings.showMinimap === 'boolean' ? rawSettings.showMinimap : true,
      pixelCrisp: typeof rawSettings.pixelCrisp === 'boolean' ? rawSettings.pixelCrisp : true,
      autoAttack: typeof rawSettings.autoAttack === 'boolean' ? rawSettings.autoAttack : false,
      showDamageNumbers: typeof rawSettings.showDamageNumbers === 'boolean' ? rawSettings.showDamageNumbers : true,
    };
    return {
      meta,
      settings,
      displayName: typeof data.displayName === 'string' ? data.displayName : undefined,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUserCloudData(
  uid: string,
  meta: MetaProgress,
  settings: GameSettings,
  displayName?: string | null,
): Promise<void> {
  const path = `users/${uid}`;
  const docRef = doc(db, 'users', uid);
  const body = buildSaveDocumentBody(uid, meta, settings, displayName);
  try {
    const existing = await getDoc(docRef);
    if (!existing.exists()) {
      await setDoc(docRef, {
        ...body,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = existing.data();
      const createdAtVal =
        existingData.createdAt instanceof Timestamp ? existingData.createdAt : serverTimestamp();
      const updatePayload: Record<string, unknown> = {
        ...body,
        updatedAt: serverTimestamp(),
      };
      delete updatePayload.ownerId;
      delete updatePayload.schemaVersion;
      if (existingData.createdAt instanceof Timestamp) {
        await updateDoc(docRef, updatePayload);
      } else {
        await setDoc(docRef, {
          ...body,
          createdAt: createdAtVal,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * Safely merges local guest progress into an existing cloud save without losing items,
 * costumes, SOUL, stat ranks, skill tree ranks, stage records, codex, or high records.
 */
export function mergeGuestIntoCloud(guestMeta: MetaProgress, cloudMeta: MetaProgress): MetaProgress {
  const ownedSet = new Set([...cloudMeta.ownedCostumes, ...guestMeta.ownedCostumes]);
  const ownedCostumes = Array.from(ownedSet).slice(0, 10);

  const itemMap = new Map(cloudMeta.inventory.map((i) => [i.uid, i]));
  for (const item of guestMeta.inventory) {
    if (!itemMap.has(item.uid)) {
      itemMap.set(item.uid, item);
    }
  }
  const inventory = Array.from(itemMap.values())
    .sort((a, b) => (b.isProtected ? 1 : 0) - (a.isProtected ? 1 : 0) || b.obtainedAt - a.obtainedAt)
    .slice(0, 60);

  const statLevels = { ...cloudMeta.statLevels };
  (Object.keys(statLevels) as PlayerStatKey[]).forEach((k) => {
    statLevels[k] = Math.max(cloudMeta.statLevels[k], guestMeta.statLevels[k]);
  });

  const skillTree = { ...cloudMeta.skillTree };
  (Object.keys(skillTree) as SkillTreeNodeId[]).forEach((k) => {
    skillTree[k] = Math.max(cloudMeta.skillTree[k], guestMeta.skillTree[k]);
  });

  const txMap = new Map(cloudMeta.transactions.map((t) => [t.id, t]));
  for (const t of guestMeta.transactions) {
    if (!txMap.has(t.id)) txMap.set(t.id, t);
  }
  const transactions = Array.from(txMap.values())
    .sort((a, b) => b.at - a.at)
    .slice(0, 40);

  // Merge stage records (keep best of each)
  const stageRecords: MetaProgress['stageRecords'] = { ...cloudMeta.stageRecords };
  Object.entries(guestMeta.stageRecords).forEach(([k, gRec]) => {
    const cRec = stageRecords[k];
    if (!cRec) {
      stageRecords[k] = gRec;
      return;
    }
    const diffRank = (d?: string) => (d === 'hell' ? 4 : d === 'nightmare' ? 3 : d === 'hard' ? 2 : 1);
    stageRecords[k] = {
      cleared: cRec.cleared || gRec.cleared,
      bestTime: cRec.bestTime === 0 ? gRec.bestTime : gRec.bestTime === 0 ? cRec.bestTime : Math.min(cRec.bestTime, gRec.bestTime),
      bestLevel: Math.max(cRec.bestLevel, gRec.bestLevel),
      bestKills: Math.max(cRec.bestKills, gRec.bestKills),
      clearCount: Math.max(cRec.clearCount, gRec.clearCount),
      highestDifficulty: diffRank(gRec.highestDifficulty) > diffRank(cRec.highestDifficulty)
        ? gRec.highestDifficulty
        : cRec.highestDifficulty,
    };
  });

  // Merge codex
  const mergedKilledMonsters: Record<string, number> = { ...cloudMeta.codex.killedMonsters };
  Object.entries(guestMeta.codex.killedMonsters).forEach(([k, v]) => {
    mergedKilledMonsters[k] = Math.max(mergedKilledMonsters[k] ?? 0, v);
  });
  const mergedKilledBosses: Record<string, number> = { ...cloudMeta.codex.killedBosses };
  Object.entries(guestMeta.codex.killedBosses).forEach(([k, v]) => {
    mergedKilledBosses[k] = Math.max(mergedKilledBosses[k] ?? 0, v);
  });

  return sanitizeMetaProgress({
    souls: Math.max(cloudMeta.souls, guestMeta.souls),
    bestLevel: Math.max(cloudMeta.bestLevel, guestMeta.bestLevel),
    bestTime: Math.max(cloudMeta.bestTime, guestMeta.bestTime),
    bestKills: Math.max(cloudMeta.bestKills, guestMeta.bestKills),
    highestStage: Math.max(cloudMeta.highestStage, guestMeta.highestStage),
    unlockedStages: Math.max(cloudMeta.unlockedStages, guestMeta.unlockedStages),
    selectedDifficulty: cloudMeta.selectedDifficulty || guestMeta.selectedDifficulty || 'normal',
    stageRecords,
    codex: {
      discoveredMonsters: Array.from(new Set([...cloudMeta.codex.discoveredMonsters, ...guestMeta.codex.discoveredMonsters])),
      killedMonsters: mergedKilledMonsters,
      discoveredBosses: Array.from(new Set([...cloudMeta.codex.discoveredBosses, ...guestMeta.codex.discoveredBosses])),
      killedBosses: mergedKilledBosses,
      discoveredItems: Array.from(new Set([...cloudMeta.codex.discoveredItems, ...guestMeta.codex.discoveredItems])),
    },
    accountLevel: Math.max(cloudMeta.accountLevel, guestMeta.accountLevel),
    accountXp: Math.max(cloudMeta.accountXp, guestMeta.accountXp),
    statPoints: Math.max(cloudMeta.statPoints, guestMeta.statPoints),
    statLevels,
    skillPoints: Math.max(cloudMeta.skillPoints, guestMeta.skillPoints),
    skillTree,
    upgrades: {
      attackPower: Math.max(cloudMeta.upgrades.attackPower, guestMeta.upgrades.attackPower),
      maxHp: Math.max(cloudMeta.upgrades.maxHp, guestMeta.upgrades.maxHp),
      moveSpeed: Math.max(cloudMeta.upgrades.moveSpeed, guestMeta.upgrades.moveSpeed),
      attackSpeed: Math.max(cloudMeta.upgrades.attackSpeed, guestMeta.upgrades.attackSpeed),
      critChance: Math.max(cloudMeta.upgrades.critChance, guestMeta.upgrades.critChance),
    },
    ownedCostumes,
    equippedCostume:
      cloudMeta.equippedCostume !== 'default'
        ? cloudMeta.equippedCostume
        : guestMeta.equippedCostume,
    inventory,
    equipped: { ...guestMeta.equipped, ...cloudMeta.equipped },
    transactions,
  });
}
