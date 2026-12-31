import { loadPreferences } from '../../network/storage';

export interface Particle {
  active: boolean;
  kind: 'spark' | 'trail' | 'confetti' | 'ripple' | 'dust' | 'ring';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  endSize: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  rotation: number;
  vRot: number;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

const DEFAULT_MAX_PARTICLES = 260;
const DEFAULT_MAX_TEXTS = 24;

export class ParticleSystem {
  private particles: Particle[];
  private texts: FloatingText[];
  private cursor = 0;
  private textCursor = 0;

  constructor(maxParticles = DEFAULT_MAX_PARTICLES, maxTexts = DEFAULT_MAX_TEXTS) {
    this.particles = Array.from({ length: maxParticles }, () => ({
      active: false,
      kind: 'spark',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 2,
      endSize: 0,
      color: '#FFFFFF',
      alpha: 1,
      life: 0,
      maxLife: 1,
      gravity: 0,
      rotation: 0,
      vRot: 0,
    }));
    this.texts = Array.from({ length: maxTexts }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -40,
      text: '',
      color: '#FFFFFF',
      scale: 1,
      life: 0,
      maxLife: 1,
    }));
  }

  private reducedMotion(): boolean {
    return loadPreferences().reducedMotion;
  }

  private alloc(): Particle {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.particles.length;
    p.active = true;
    p.life = 0;
    p.gravity = 0;
    p.rotation = 0;
    p.vRot = 0;
    return p;
  }

  public clear(): void {
    for (const p of this.particles) p.active = false;
    for (const t of this.texts) t.active = false;
  }

  public burstSparks(x: number, y: number, color: string, count = 14, speed = 170): void {
    if (this.reducedMotion()) return;
    for (let i = 0; i < count; i++) {
      const p = this.alloc();
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = speed * (0.45 + Math.random() * 0.75);
      p.kind = 'spark';
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd;
      p.size = 2.5 + Math.random() * 2.5;
      p.endSize = 0.2;
      p.color = color;
      p.alpha = 1;
      p.maxLife = 0.28 + Math.random() * 0.25;
      p.gravity = 180;
    }
  }

  public trailDot(x: number, y: number, color: string, size = 5, maxLife = 0.22): void {
    if (this.reducedMotion()) return;
    const p = this.alloc();
    p.kind = 'trail';
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.size = size;
    p.endSize = 0.4;
    p.color = color;
    p.alpha = 0.55;
    p.maxLife = maxLife;
  }

  public burstConfetti(
    x: number,
    y: number,
    count = 36,
    palette = ['#22D3EE', '#F43F5E', '#FBBF24', '#10B981', '#A855F7', '#F97316']
  ): void {
    if (this.reducedMotion()) return;
    for (let i = 0; i < count; i++) {
      const p = this.alloc();
      const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9;
      const spd = 120 + Math.random() * 240;
      p.kind = 'confetti';
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd - 60;
      p.size = 5 + Math.random() * 4;
      p.endSize = 4;
      p.color = palette[i % palette.length];
      p.alpha = 1;
      p.maxLife = 1.0 + Math.random() * 0.7;
      p.gravity = 320;
      p.rotation = Math.random() * Math.PI * 2;
      p.vRot = (Math.random() - 0.5) * 12;
    }
  }

  public spawnRipple(x: number, y: number, color = '#38BDF8', endRadius = 46): void {
    const p = this.alloc();
    p.kind = 'ripple';
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.size = 6;
    p.endSize = endRadius;
    p.color = color;
    p.alpha = 0.85;
    p.maxLife = 0.55;
  }

  public burstDust(x: number, y: number, color = '#CBD5E1', count = 8): void {
    if (this.reducedMotion()) return;
    for (let i = 0; i < count; i++) {
      const p = this.alloc();
      const angle = Math.random() * Math.PI * 2;
      const spd = 25 + Math.random() * 65;
      p.kind = 'dust';
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd;
      p.size = 4 + Math.random() * 4;
      p.endSize = 11 + Math.random() * 6;
      p.color = color;
      p.alpha = 0.4;
      p.maxLife = 0.35 + Math.random() * 0.25;
    }
  }

  public spawnShockwave(x: number, y: number, color = '#FFFFFF', endRadius = 72): void {
    const p = this.alloc();
    p.kind = 'ring';
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.size = 10;
    p.endSize = endRadius;
    p.color = color;
    p.alpha = 0.9;
    p.maxLife = 0.32;
  }

  public spawnText(x: number, y: number, text: string, color = '#FBBF24', scale = 1): void {
    const t = this.texts[this.textCursor];
    this.textCursor = (this.textCursor + 1) % this.texts.length;
    t.active = true;
    t.x = x;
    t.y = y;
    t.vy = -52;
    t.text = text;
    t.color = color;
    t.scale = scale;
    t.life = 0;
    t.maxLife = 0.85;
  }

  public update(dt: number): void {
    const step = Math.min(0.05, Math.max(0, dt));
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += step;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * step;
      p.x += p.vx * step;
      p.y += p.vy * step;
      if (p.kind === 'spark' || p.kind === 'dust') {
        p.vx *= 0.94;
        p.vy *= 0.94;
      } else if (p.kind === 'confetti') {
        p.vx *= 0.97;
        p.rotation += p.vRot * step;
      }
    }

    for (const t of this.texts) {
      if (!t.active) continue;
      t.life += step;
      if (t.life >= t.maxLife) {
        t.active = false;
        continue;
      }
      t.y += t.vy * step;
      t.vy *= 0.94;
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      const ratio = p.life / p.maxLife;
      const inv = 1 - ratio;
      const radius = p.size + (p.endSize - p.size) * ratio;

      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha * inv);

      if (p.kind === 'ripple' || p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.kind === 'ring' ? Math.max(1, 5 * inv) : Math.max(1, 2.5 * inv);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, radius), 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'confetti') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, radius), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    for (const t of this.texts) {
      if (!t.active) continue;
      const ratio = t.life / t.maxLife;
      const inv = 1 - ratio;
      const pop = ratio < 0.2 ? 0.7 + (ratio / 0.2) * 0.4 : 1.1 - (ratio - 0.2) * 0.15;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, inv * 1.3));
      ctx.translate(t.x, t.y);
      ctx.scale(t.scale * pop, t.scale * pop);
      ctx.font = '900 18px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(11, 14, 20, 0.9)';
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }
  }
}

