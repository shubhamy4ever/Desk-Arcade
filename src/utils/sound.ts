import { sfxEngine, type LegacySoundCue, type SfxProfile } from '../audio/sfxEngine';

export type SoundCue = LegacySoundCue | SfxProfile;

/** Procedural offline Web Audio SFX wrapper (delegates to sfxEngine). */
export function playSound(cue: SoundCue, force = false): void {
  if (cue === 'turn' || cue === 'pop' || cue === 'alert' || cue === 'boom' || cue === 'win') {
    sfxEngine.playLegacy(cue, force);
    return;
  }
  sfxEngine.play(cue, force);
}
