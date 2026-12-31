import { loadPreferences } from '../../network/storage';

/** Brief impact freeze-frame (30-50ms) for weighty collisions and big plays. */
export class HitStopController {
  private remaining = 0;

  public trigger(seconds = 0.04): void {
    if (loadPreferences().reducedMotion) return;
    this.remaining = Math.max(this.remaining, Math.min(0.08, seconds));
  }

  /** Returns true when simulation should freeze for this frame. */
  public update(dt: number): boolean {
    if (this.remaining <= 0) return false;
    this.remaining = Math.max(0, this.remaining - Math.min(0.05, dt));
    return true;
  }

  public isFrozen(): boolean {
    return this.remaining > 0;
  }
}

/** Directional damped screen shake respecting Reduced Motion preference. */
export class ScreenShakeController {
  private power = 0;
  private dirX = 0;
  private dirY = 0;
  private offsetX = 0;
  private offsetY = 0;

  public kick(strength = 7, dirX = 0, dirY = 0): void {
    if (loadPreferences().reducedMotion) return;
    this.power = Math.max(this.power, Math.min(18, strength));
    const len = Math.hypot(dirX, dirY);
    if (len > 0.001) {
      this.dirX = dirX / len;
      this.dirY = dirY / len;
    } else {
      this.dirX = 0;
      this.dirY = 0;
    }
  }

  public update(dt: number): { x: number; y: number } {
    if (this.power < 0.15) {
      this.power = 0;
      this.offsetX = 0;
      this.offsetY = 0;
      return { x: 0, y: 0 };
    }
    const decay = Math.pow(0.0015, Math.min(0.05, dt));
    this.power *= decay;
    const jitter = (Math.random() - 0.5) * 2 * this.power;
    if (this.dirX !== 0 || this.dirY !== 0) {
      this.offsetX = this.dirX * jitter + (Math.random() - 0.5) * this.power * 0.4;
      this.offsetY = this.dirY * jitter + (Math.random() - 0.5) * this.power * 0.4;
    } else {
      this.offsetX = (Math.random() - 0.5) * 2 * this.power;
      this.offsetY = (Math.random() - 0.5) * 2 * this.power;
    }
    return { x: this.offsetX, y: this.offsetY };
  }

  public apply(ctx: CanvasRenderingContext2D): void {
    if (this.offsetX !== 0 || this.offsetY !== 0) {
      ctx.translate(this.offsetX, this.offsetY);
    }
  }
}

