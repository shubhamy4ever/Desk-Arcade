/**
 * Offscreen sprite cache for glowing orbs, balls, pucks, halos, and particles.
 * Pre-renders radial gradients ONCE per (kind, color, radius) onto offscreen
 * canvases so 60 FPS Canvas 2D loops blit crisp sprites with ctx.drawImage()
 * and NEVER call expensive per-frame ctx.shadowBlur on Android WebViews.
 */

const orbCache = new Map<string, HTMLCanvasElement>();
const haloCache = new Map<string, HTMLCanvasElement>();
const MAX_CACHE_ENTRIES = 128;

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  return [c, ctx];
}

function evictIfNeeded(cache: Map<string, HTMLCanvasElement>): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
}

/**
 * Returns a cached glowing orb sprite canvas (diameter = (radius + glowPad) * 2).
 * Drawn centered at (cx, cy) via drawCachedOrb().
 */
export function getCachedOrbSprite(color: string, radius = 20): HTMLCanvasElement | null {
  const r = Math.max(4, Math.round(radius));
  const key = `${color}|${r}`;
  const hit = orbCache.get(key);
  if (hit) return hit;

  const pad = Math.round(r * 0.65);
  const size = (r + pad) * 2;
  const created = makeCanvas(size);
  if (!created) return null;
  const [canvas, ctx] = created;
  const cx = size / 2;
  const cy = size / 2;

  // Outer soft glow halo (replaces ctx.shadowBlur!)
  const halo = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r + pad);
  halo.addColorStop(0, `${color}aa`);
  halo.addColorStop(0.55, `${color}38`);
  halo.addColorStop(1, `${color}00`);
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, r + pad, 0, Math.PI * 2);
  ctx.fill();

  // Glossy spherical orb body
  const body = ctx.createRadialGradient(cx - r * 0.34, cy - r * 0.36, r * 0.08, cx, cy, r);
  body.addColorStop(0, '#FFFFFF');
  body.addColorStop(0.32, color);
  body.addColorStop(0.88, color);
  body.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Tiny crisp specular highlight
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.3, cy - r * 0.32, r * 0.22, r * 0.14, -Math.PI / 5, 0, Math.PI * 2);
  ctx.fill();

  evictIfNeeded(orbCache);
  orbCache.set(key, canvas);
  return canvas;
}

/**
 * Returns a cached soft radial glow halo sprite (for particles, pucks, balls, coins).
 */
export function getCachedHaloSprite(color: string, radius = 24): HTMLCanvasElement | null {
  const r = Math.max(4, Math.round(radius));
  const key = `${color}|${r}`;
  const hit = haloCache.get(key);
  if (hit) return hit;

  const size = r * 2;
  const created = makeCanvas(size);
  if (!created) return null;
  const [canvas, ctx] = created;
  const cx = r;
  const cy = r;

  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  grad.addColorStop(0, `${color}dd`);
  grad.addColorStop(0.45, `${color}55`);
  grad.addColorStop(1, `${color}00`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  evictIfNeeded(haloCache);
  haloCache.set(key, canvas);
  return canvas;
}

/**
 * Fast blit helper drawing a cached glowing orb centered at (x, y) with logical radius.
 * Falls back cleanly to a plain filled circle in non-DOM test environments.
 */
export function drawCachedOrb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  spriteRadius = 24
): void {
  const sprite = getCachedOrbSprite(color, spriteRadius);
  if (!sprite) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const padRatio = 1.65;
  const drawSize = radius * 2 * padRatio;
  ctx.drawImage(sprite, x - drawSize / 2, y - drawSize / 2, drawSize, drawSize);
}

/** Fast blit helper drawing a cached soft radial glow halo centered at (x, y). */
export function drawCachedHalo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string
): void {
  const sprite = getCachedHaloSprite(color, 24);
  if (!sprite) return;
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
}

export function clearGlowCache(): void {
  orbCache.clear();
  haloCache.clear();
}
