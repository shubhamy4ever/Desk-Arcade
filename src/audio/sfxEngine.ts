import { loadPreferences } from '../network/storage';

export type SfxProfile =
  | 'tap'
  | 'hover'
  | 'cardFlip'
  | 'cardPlace'
  | 'diceRoll'
  | 'tick'
  | 'countdown'
  | 'score'
  | 'hit'
  | 'bounce'
  | 'explosion'
  | 'buzzer'
  | 'error'
  | 'winFanfare'
  | 'loseTone';

export type LegacySoundCue = 'turn' | 'pop' | 'alert' | 'boom' | 'win';

class SfxEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private unlockInstalled = false;
  private unlockListenersAttached = false;
  private unlockHandler: (() => void) | null = null;

  private getAudioContextCtor(): typeof AudioContext | null {
    if (typeof window === 'undefined') return null;
    return (
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
      null
    );
  }

  private attachUnlockListeners(): void {
    if (this.unlockListenersAttached || !this.unlockHandler || typeof window === 'undefined') return;
    this.unlockListenersAttached = true;
    window.addEventListener('pointerdown', this.unlockHandler, { passive: true, capture: true });
    window.addEventListener('keydown', this.unlockHandler, { passive: true, capture: true });
    window.addEventListener('touchend', this.unlockHandler, { passive: true, capture: true });
  }

  private detachUnlockListeners(): void {
    if (!this.unlockListenersAttached || !this.unlockHandler || typeof window === 'undefined') return;
    this.unlockListenersAttached = false;
    window.removeEventListener('pointerdown', this.unlockHandler, { capture: true });
    window.removeEventListener('keydown', this.unlockHandler, { capture: true });
    window.removeEventListener('touchend', this.unlockHandler, { capture: true });
  }

  public installUnlock(): void {
    if (this.unlockInstalled || typeof window === 'undefined') return;
    this.unlockInstalled = true;

    this.unlockHandler = () => {
      const ctx = this.ensureContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        ctx.resume()
          .then(() => {
            if (ctx.state === 'running') {
              this.detachUnlockListeners();
            }
          })
          .catch(() => {});
      }
      // Play a single silent 1-sample buffer to satisfy iOS Safari & Android WebView unlock, then detach!
      if (ctx.state === 'running') {
        try {
          const buf = ctx.createBuffer(1, 1, ctx.sampleRate);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          src.start(0);
        } catch {
          // ignore
        }
        this.detachUnlockListeners();
      }
    };

    this.attachUnlockListeners();
  }

  private ensureContext(): AudioContext | null {
    const Ctx = this.getAudioContextCtor();
    if (!Ctx) return null;
    if (!this.ctx) {
      try {
        const ctx = new Ctx();
        ctx.onstatechange = () => {
          if (ctx.state === 'running') {
            this.detachUnlockListeners();
          } else if (ctx.state === 'suspended') {
            this.attachUnlockListeners();
          }
        };
        this.ctx = ctx;
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private getMasterVolume(): number {
    const prefs = loadPreferences();
    const vol = typeof prefs.soundVolume === 'number' ? prefs.soundVolume : 0.7;
    return Math.max(0, Math.min(1, vol));
  }

  public isEnabled(): boolean {
    return loadPreferences().soundEnabled;
  }

  private tone(
    ctx: AudioContext,
    freq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.12,
    delaySec = 0
  ): void {
    const vol = this.getMasterVolume();
    if (vol <= 0.001) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freq), now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + durationSec);
    }
    const peak = Math.max(0.0002, gainPeak * vol);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.015, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.025);
  }

  private noise(
    ctx: AudioContext,
    durationSec: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    gainPeak = 0.12,
    delaySec = 0
  ): void {
    const vol = this.getMasterVolume();
    if (vol <= 0.001) return;
    const now = ctx.currentTime + delaySec;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(60, freqStart), now);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), now + durationSec);
    }
    const gain = ctx.createGain();
    const peak = Math.max(0.0002, gainPeak * vol);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + durationSec + 0.02);
  }

  public unlockAndResume(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  public play(profile: SfxProfile, force = false): void {
    if (!force && !this.isEnabled()) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      switch (profile) {
        case 'tap':
          this.tone(ctx, 560, 320, 0.045, 'triangle', 0.09);
          break;
        case 'hover':
          this.tone(ctx, 780, 920, 0.03, 'sine', 0.03);
          break;
        case 'cardFlip':
          this.noise(ctx, 0.06, 'bandpass', 2400, 1200, 0.09, 0);
          this.tone(ctx, 420, 680, 0.05, 'triangle', 0.05, 0.01);
          break;
        case 'cardPlace':
          this.noise(ctx, 0.055, 'lowpass', 1400, 420, 0.14, 0);
          this.tone(ctx, 210, 95, 0.06, 'sine', 0.11, 0);
          break;
        case 'diceRoll':
          for (let i = 0; i < 4; i++) {
            this.noise(ctx, 0.035, 'bandpass', 1800 + Math.random() * 1400, 900, 0.09, i * 0.045);
            this.tone(ctx, 320 + Math.random() * 200, 180, 0.03, 'square', 0.025, i * 0.045);
          }
          break;
        case 'tick':
          this.tone(ctx, 1050, 820, 0.035, 'sine', 0.07);
          break;
        case 'countdown':
          this.tone(ctx, 660, 660, 0.09, 'triangle', 0.11);
          break;
        case 'score':
          this.tone(ctx, 523.25, 523.25, 0.08, 'triangle', 0.1, 0);
          this.tone(ctx, 783.99, 1046.5, 0.14, 'triangle', 0.12, 0.075);
          break;
        case 'hit':
          this.noise(ctx, 0.07, 'lowpass', 950, 180, 0.18, 0);
          this.tone(ctx, 180, 58, 0.11, 'sawtooth', 0.14, 0);
          break;
        case 'bounce':
          this.tone(ctx, 280, 490, 0.085, 'sine', 0.1);
          break;
        case 'explosion':
          this.noise(ctx, 0.36, 'lowpass', 1600, 110, 0.24, 0);
          this.tone(ctx, 160, 34, 0.32, 'sawtooth', 0.18, 0);
          break;
        case 'buzzer':
          this.tone(ctx, 185, 165, 0.24, 'sawtooth', 0.1, 0);
          this.tone(ctx, 152, 140, 0.24, 'square', 0.06, 0);
          break;
        case 'error':
          this.tone(ctx, 260, 190, 0.1, 'square', 0.06, 0);
          this.tone(ctx, 190, 130, 0.14, 'square', 0.06, 0.09);
          break;
        case 'winFanfare':
          this.tone(ctx, 523.25, 523.25, 0.11, 'triangle', 0.12, 0);
          this.tone(ctx, 659.25, 659.25, 0.11, 'triangle', 0.12, 0.09);
          this.tone(ctx, 783.99, 783.99, 0.12, 'triangle', 0.13, 0.18);
          this.tone(ctx, 1046.5, 1046.5, 0.32, 'triangle', 0.15, 0.28);
          break;
        case 'loseTone':
          this.tone(ctx, 392, 370, 0.14, 'triangle', 0.11, 0);
          this.tone(ctx, 349.23, 311.13, 0.16, 'triangle', 0.11, 0.14);
          this.tone(ctx, 261.63, 210, 0.32, 'sawtooth', 0.07, 0.3);
          break;
      }
    } catch {
      // Never allow audio failures to break gameplay
    }
  }

  public playLegacy(cue: LegacySoundCue, force = false): void {
    switch (cue) {
      case 'turn':
        this.play('countdown', force);
        break;
      case 'pop':
        this.play('tap', force);
        break;
      case 'alert':
        this.play('buzzer', force);
        break;
      case 'boom':
        this.play('explosion', force);
        break;
      case 'win':
        this.play('winFanfare', force);
        break;
    }
  }

  public playTestSound(): void {
    this.unlockAndResume();
    this.play('score', true);
  }
}

export const sfxEngine = new SfxEngine();

export function installSfxUnlock(): void {
  sfxEngine.installUnlock();
}

export function playSfx(profile: SfxProfile, force = false): void {
  sfxEngine.play(profile, force);
}

export function playTestSound(): void {
  sfxEngine.playTestSound();
}

