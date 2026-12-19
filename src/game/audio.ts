let ctx: AudioContext | null = null;
let bgmGainNode: GainNode | null = null;
let bgmTimer: number | null = null;
let bgmStep = 0;
let currentBgmMood: BgmMood | null = null;
let currentBgmVol = 0.36;
let currentBgmActive = false;

export type BgmMood = 'title' | 'dead_city' | 'blood_forest' | 'abyss_castle' | 'boss';

export function getBgmMoodForStage(act: 1 | 2 | 3, biome?: string): BgmMood {
  if (biome === 'forest' || biome === 'village' || biome === 'sunken' || biome === 'ice') {
    return 'blood_forest';
  }
  if (act === 3 || biome === 'castle' || biome === 'cathedral' || biome === 'hell' || biome === 'clockwork') {
    return 'abyss_castle';
  }
  return 'dead_city';
}

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!ctx) ctx = new AudioCtor();
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function ensureBgmGain(): GainNode | null {
  const ac = ensureContext();
  if (!ac) return null;
  if (!bgmGainNode) {
    bgmGainNode = ac.createGain();
    bgmGainNode.gain.setValueAtTime(0.0001, ac.currentTime);
    bgmGainNode.connect(ac.destination);
  }
  return bgmGainNode;
}

function playOsc(
  freq: number,
  duration: number,
  volume: number,
  type: OscillatorType = 'triangle',
  endFreq?: number,
  delay = 0,
  targetNode?: AudioNode,
) {
  const ac = ensureContext();
  if (!ac || volume <= 0.0005) return;
  const now = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(32, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.025, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(targetNode ?? ac.destination);
  osc.start(now);
  osc.stop(now + duration + 0.04);
}

// Gothic minor/Phrygian note progressions per scene mood
const BGM_PATTERNS: Record<
  BgmMood,
  { bass: number[]; lead: number[]; tempoMs: number; leadWave: OscillatorType }
> = {
  title: {
    bass: [73.42, 73.42, 65.41, 69.3], // D2, C2, C#2
    lead: [293.66, 349.23, 440, 329.63, 293.66, 261.63, 293.66, 220],
    tempoMs: 780,
    leadWave: 'sine',
  },
  dead_city: {
    bass: [73.42, 73.42, 87.31, 65.41],
    lead: [293.66, 261.63, 220, 261.63, 293.66, 349.23, 329.63, 220],
    tempoMs: 560,
    leadWave: 'triangle',
  },
  blood_forest: {
    bass: [65.41, 77.78, 61.74, 58.27],
    lead: [261.63, 311.13, 392.0, 293.66, 261.63, 233.08, 311.13, 246.94],
    tempoMs: 520,
    leadWave: 'triangle',
  },
  abyss_castle: {
    bass: [55.0, 58.27, 65.41, 49.0],
    lead: [220, 261.63, 329.63, 246.94, 220, 311.13, 293.66, 207.65],
    tempoMs: 490,
    leadWave: 'sawtooth',
  },
  boss: {
    bass: [73.42, 73.42, 77.78, 65.41, 73.42, 82.41, 65.41, 58.27],
    lead: [293.66, 293.66, 311.13, 440, 392.0, 349.23, 311.13, 261.63],
    tempoMs: 310,
    leadWave: 'sawtooth',
  },
};

function scheduleBgmTick() {
  if (!currentBgmActive || !currentBgmMood) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  const ac = ctx;
  const bus = bgmGainNode;
  if (!ac || !bus || ac.state !== 'running') return;

  const pat = BGM_PATTERNS[currentBgmMood];
  const step = bgmStep++;
  const bassFreq = pat.bass[step % pat.bass.length];
  const leadFreq = pat.lead[step % pat.lead.length];

  // Dark gothic pulse bass every other step
  if (step % 2 === 0 || currentBgmMood === 'boss') {
    playOsc(bassFreq, (pat.tempoMs / 1000) * 1.4, 0.22, 'triangle', bassFreq * 0.985, 0, bus);
  }
  // Sub drone on bar downbeat
  if (step % 8 === 0) {
    playOsc(bassFreq * 0.5, (pat.tempoMs / 1000) * 6.5, 0.16, 'sine', undefined, 0, bus);
  }
  // Arpeggiated bell / strings motif
  playOsc(
    leadFreq,
    (pat.tempoMs / 1000) * (currentBgmMood === 'title' ? 1.5 : 0.95),
    pat.leadWave === 'sawtooth' ? 0.045 : 0.085,
    pat.leadWave,
    undefined,
    0,
    bus,
  );
  // Subtle gothic fifth harmony in boss / abyss castle
  if ((currentBgmMood === 'boss' || currentBgmMood === 'abyss_castle') && step % 4 === 2) {
    playOsc(leadFreq * 1.5, (pat.tempoMs / 1000) * 0.7, 0.032, 'sine', undefined, 0, bus);
  }
}

export function updateBgmState(
  mood: BgmMood | null,
  masterVolume: number,
  bgmVolume: number,
  enabled: boolean,
): void {
  const effective = enabled ? Math.max(0, Math.min(1, (masterVolume / 100) * (bgmVolume / 100))) * 0.38 : 0;
  currentBgmVol = effective;

  if (!mood || effective <= 0.001) {
    currentBgmActive = false;
    if (bgmTimer !== null) {
      window.clearInterval(bgmTimer);
      bgmTimer = null;
    }
    if (ctx && bgmGainNode) {
      bgmGainNode.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15);
    }
    currentBgmMood = mood;
    return;
  }

  const moodChanged = mood !== currentBgmMood;
  currentBgmMood = mood;
  currentBgmActive = true;

  const bus = ensureBgmGain();
  if (bus && ctx) {
    bus.gain.setTargetAtTime(currentBgmVol, ctx.currentTime, 0.18);
  }

  if (moodChanged || bgmTimer === null) {
    if (bgmTimer !== null) {
      window.clearInterval(bgmTimer);
      bgmTimer = null;
    }
    const pat = BGM_PATTERNS[mood];
    scheduleBgmTick();
    bgmTimer = window.setInterval(scheduleBgmTick, pat.tempoMs);
  }
}

export function stopBgm(): void {
  currentBgmActive = false;
  if (bgmTimer !== null) {
    window.clearInterval(bgmTimer);
    bgmTimer = null;
  }
  if (ctx && bgmGainNode) {
    bgmGainNode.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
  }
}

export function unlockAudioContext(): void {
  ensureContext();
}

export type SoundKind =
  | 'hover'
  | 'confirm'
  | 'slash'
  | 'shot'
  | 'storm'
  | 'harvest'
  | 'dash'
  | 'hit'
  | 'playerHit'
  | 'explode'
  | 'death'
  | 'orb'
  | 'itemDrop'
  | 'levelup'
  | 'gameover'
  | 'bossSpawn'
  | 'bossDeath'
  | 'stageClear'
  | 'pause';

const LAST_SOUND_TIME = new Map<SoundKind, number>();
const SOUND_COOLDOWN_MS: Partial<Record<SoundKind, number>> = {
  hit: 48,
  death: 60,
  orb: 65,
  slash: 45,
  explode: 75,
  hover: 40,
};

export function playGameSound(
  kind: SoundKind,
  masterVolume = 75,
  enabled = true,
  sfxVolume = 82,
): void {
  if (!enabled || masterVolume <= 0 || sfxVolume <= 0) return;
  const minGap = SOUND_COOLDOWN_MS[kind];
  if (minGap) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = LAST_SOUND_TIME.get(kind) ?? 0;
    if (now - prev < minGap) return;
    LAST_SOUND_TIME.set(kind, now);
  }
  const v = (masterVolume / 100) * (sfxVolume / 100) * 0.11;

  switch (kind) {
    case 'hover':
      playOsc(340, 0.055, v * 0.34, 'sine', 290);
      break;
    case 'confirm':
      playOsc(240, 0.14, v * 0.8, 'triangle', 180);
      playOsc(480, 0.24, v * 0.52, 'sine', 480, 0.035);
      break;
    case 'slash':
      playOsc(600, 0.11, v * 0.82, 'sawtooth', 115);
      playOsc(260, 0.12, v * 0.52, 'triangle', 84, 0.02);
      break;
    case 'shot':
      playOsc(760, 0.14, v * 0.65, 'sawtooth', 240);
      playOsc(440, 0.18, v * 0.45, 'triangle', 175, 0.03);
      break;
    case 'storm':
      playOsc(290, 0.24, v * 0.72, 'triangle', 580);
      playOsc(430, 0.34, v * 0.55, 'sawtooth', 190, 0.05);
      break;
    case 'harvest':
      playOsc(146.83, 0.55, v * 0.95, 'sawtooth', 82);
      playOsc(293.66, 0.45, v * 0.7, 'triangle', 493.88, 0.05);
      playOsc(587.33, 0.45, v * 0.5, 'sine', 240, 0.14);
      break;
    case 'dash':
      playOsc(470, 0.12, v * 0.62, 'triangle', 170);
      playOsc(260, 0.1, v * 0.35, 'sine', 520, 0.02);
      break;
    case 'hit':
      playOsc(215, 0.08, v * 0.65, 'square', 88);
      break;
    case 'playerHit':
      playOsc(145, 0.18, v * 0.9, 'sawtooth', 60);
      playOsc(95, 0.22, v * 0.65, 'square', 46, 0.03);
      break;
    case 'explode':
      playOsc(135, 0.32, v * 0.95, 'sawtooth', 42);
      playOsc(88, 0.38, v * 0.85, 'square', 36, 0.02);
      break;
    case 'death':
      playOsc(290, 0.15, v * 0.48, 'triangle', 92);
      break;
    case 'orb':
      playOsc(660, 0.1, v * 0.4, 'sine', 880);
      break;
    case 'itemDrop':
      playOsc(523.25, 0.14, v * 0.62, 'sine', 659.25, 0);
      playOsc(783.99, 0.24, v * 0.68, 'triangle', 1046.5, 0.08);
      break;
    case 'levelup':
      playOsc(392, 0.16, v * 0.72, 'triangle', 392, 0);
      playOsc(493.88, 0.16, v * 0.72, 'triangle', 493.88, 0.09);
      playOsc(587.33, 0.28, v * 0.78, 'triangle', 783.99, 0.18);
      break;
    case 'bossSpawn':
      playOsc(110, 0.68, v * 1.0, 'sawtooth', 55, 0);
      playOsc(164.81, 0.56, v * 0.75, 'triangle', 82.4, 0.12);
      playOsc(220, 0.48, v * 0.62, 'sawtooth', 110, 0.24);
      break;
    case 'bossDeath':
      playOsc(293.66, 0.42, v * 0.95, 'sawtooth', 73.42, 0);
      playOsc(146.83, 0.65, v * 0.9, 'sawtooth', 42, 0.16);
      playOsc(587.33, 0.5, v * 0.6, 'triangle', 110, 0.28);
      playOsc(880, 0.38, v * 0.42, 'sine', 440, 0.45);
      break;
    case 'stageClear':
      playOsc(329.63, 0.22, v * 0.75, 'triangle', 329.63, 0);
      playOsc(440, 0.24, v * 0.8, 'triangle', 440, 0.14);
      playOsc(554.37, 0.34, v * 0.82, 'triangle', 659.25, 0.28);
      playOsc(659.25, 0.48, v * 0.72, 'sine', 880, 0.42);
      break;
    case 'gameover':
      playOsc(220, 0.35, v * 0.82, 'sawtooth', 165, 0);
      playOsc(165, 0.55, v * 0.75, 'triangle', 98, 0.22);
      playOsc(110, 0.65, v * 0.6, 'sine', 65, 0.45);
      break;
    case 'pause':
      playOsc(260, 0.14, v * 0.5, 'sine', 196);
      break;
  }
}
