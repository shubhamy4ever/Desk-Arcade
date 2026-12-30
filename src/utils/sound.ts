import { loadPreferences } from '../network/storage';

export type SoundCue = 'turn' | 'pop' | 'alert' | 'boom' | 'win';

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone(
  ctx: AudioContext,
  freq: number,
  endFreq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delaySec = 0
): void {
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/** Strictly opt-in offline Web Audio SFX (defaults to OFF for desk-stealth). */
export function playSound(cue: SoundCue, force = false): void {
  if (!force && !loadPreferences().soundEnabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  switch (cue) {
    case 'turn':
      tone(ctx, 520, 660, 0.11, 'sine', 0.05);
      break;
    case 'pop':
      tone(ctx, 320, 480, 0.07, 'triangle', 0.05);
      break;
    case 'alert':
      tone(ctx, 440, 260, 0.14, 'square', 0.04);
      break;
    case 'boom':
      tone(ctx, 180, 45, 0.28, 'sawtooth', 0.09);
      break;
    case 'win':
      tone(ctx, 523, 523, 0.12, 'triangle', 0.07, 0);
      tone(ctx, 659, 659, 0.12, 'triangle', 0.07, 0.1);
      tone(ctx, 784, 784, 0.22, 'triangle', 0.08, 0.2);
      break;
  }
}

