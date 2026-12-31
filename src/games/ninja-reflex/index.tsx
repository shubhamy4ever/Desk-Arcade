import React, { useCallback, useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem, ScreenShakeController } from '../../engines/fx';
import type { GameBoardProps, GamePlugin } from '../types';
import {
  createInitialNinjaState,
  getNinjaBotAction,
  projectNinja,
  reduceNinja,
  type NinjaAction,
  type NinjaReflexState,
} from './logic';

interface Projectile {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  emoji: string;
  age: number;
  dur: number;
}

const TAU = Math.PI * 2;

const NinjaBoard: React.FC<GameBoardProps<NinjaReflexState, NinjaAction>> = ({
  view,
  myPlayerId,
  isHost,
  dispatch,
}) => {
  const particlesRef = useRef(new ParticleSystem(130, 10));
  const shakeRef = useRef(new ScreenShakeController());
  const projectilesRef = useRef<Projectile[]>([]);
  const smoothLogRef = useRef(0);
  const smoothTargetRef = useRef(0);
  const smoothBombRef = useRef(Math.PI);

  useEffect(() => {
    if (!isHost || view.phase === 'finished') return;
    if (view.trial === 'quickdraw' && view.phase === 'wait') {
      const t = setTimeout(() => {
        playSfx('hit');
        dispatch({ type: 'SIGNAL_SLASH' });
      }, 1500 + Math.random() * 2500);
      return () => clearTimeout(t);
    }
    if (view.trial !== 'quickdraw') {
      let last = performance.now();
      const id = setInterval(() => {
        const now = performance.now();
        const dtMs = Math.min(64, Math.max(16, now - last));
        last = now;
        dispatch({ type: 'TICK_SIM', dtMs });
      }, 33);
      return () => clearInterval(id);
    }
  }, [isHost, view.trial, view.phase, dispatch]);

  const spawnMyProjectile = useCallback(() => {
    const idx = Math.max(0, view.players.findIndex((p) => p.id === myPlayerId));
    const n = Math.max(1, view.players.length);
    const ang = (idx / n) * TAU;
    const cx = 160;
    const cy = 128;
    const me = view.players[idx];
    if (view.trial === 'knife' || view.trial === 'shuriken') {
      projectilesRef.current.push({
        fromX: cx + Math.cos(ang) * 102,
        fromY: cy + Math.sin(ang) * 96,
        toX: cx + Math.cos(ang) * (view.trial === 'knife' ? 48 : 74),
        toY: cy + Math.sin(ang) * (view.trial === 'knife' ? 48 : 74),
        color: me?.color ?? '#FACC15',
        emoji: view.trial === 'knife' ? '🗡️' : '✦',
        age: 0,
        dur: 0.22,
      });
    }
    particlesRef.current.burstSparks(cx, cy, me?.color ?? '#FACC15', 10, 130);
    if (view.trial === 'quickdraw') shakeRef.current.kick(10);
  }, [myPlayerId, view.players, view.trial]);

  const handleAct = useCallback(() => {
    if (view.phase === 'finished') return;
    playSfx('hit');
    spawnMyProjectile();
    dispatch({ type: 'ACT' });
  }, [view.phase, spawnMyProjectile, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleAct();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleAct]);

  const secsLeft = Math.max(0, Math.ceil((view.trialTimeLimitMs - view.simTimeMs) / 1000));
  const meIdx = Math.max(0, view.players.findIndex((p) => p.id === myPlayerId));
  const me = view.players[meIdx];
  const myAngle = (meIdx / Math.max(1, view.players.length)) * TAU;

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-2 px-2 pb-2 w-full max-w-lg mx-auto overflow-hidden">
      <div className="flex flex-wrap gap-1.5 justify-center w-full shrink-0">
        {view.players.map((p) => (
          <div
            key={p.id}
            className={`rounded-xl border px-2.5 py-1 text-xs font-bold ${
              p.id === myPlayerId ? 'bg-slate-800' : 'bg-slate-900/70'
            }`}
            style={{ borderColor: p.id === myPlayerId ? p.color : 'rgba(51,65,85,0.7)', color: p.color }}
          >
            {p.emoji} {p.nickname}: <span className="text-white font-mono">{p.score}</span>
          </div>
        ))}
      </div>

      <div className="w-full shrink-0 rounded-2xl border border-amber-400/40 bg-amber-500/10 px-3 py-1.5 flex items-center justify-between text-xs font-bold text-amber-100">
        <span className="truncate">{view.lastBanner}</span>
        {view.trial !== 'quickdraw' && <span className="font-mono shrink-0 ml-2">{secsLeft}s</span>}
      </div>

      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={320}
          logicalHeight={256}
          className="rounded-3xl border-2 border-slate-700 bg-[#0D0B18] cursor-pointer"
          style={{
            width: 'min(100cqw, calc(100cqh * 320 / 256))',
            height: 'min(100cqh, calc(100cqw * 256 / 320))',
          }}
        onClick={handleAct}
        onFrame={({ ctx, width, height, dt }) => {
          const cx = width / 2;
          const cy = height / 2;
          const k = Math.min(1, dt * 22);
          smoothLogRef.current += Math.atan2(Math.sin(view.logAngle - smoothLogRef.current), Math.cos(view.logAngle - smoothLogRef.current)) * k;
          smoothTargetRef.current += Math.atan2(Math.sin(view.targetAngle - smoothTargetRef.current), Math.cos(view.targetAngle - smoothTargetRef.current)) * k;
          smoothBombRef.current += Math.atan2(Math.sin(view.bombAngle - smoothBombRef.current), Math.cos(view.bombAngle - smoothBombRef.current)) * k;

          ctx.clearRect(0, 0, width, height);
          ctx.save();
          shakeRef.current.update(dt);
          shakeRef.current.apply(ctx);

          // Draw player ninja stations + YOUR bright dashed laser sightline on knife & shuriken!
          if (view.trial === 'knife' || view.trial === 'shuriken') {
            // Dashed orbit guide ring for shuriken
            if (view.trial === 'shuriken') {
              ctx.setLineDash([4, 6]);
              ctx.strokeStyle = 'rgba(148,163,184,0.28)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(cx, cy, 74, 0, TAU);
              ctx.stroke();
              ctx.setLineDash([]);
            }

            // YOUR laser aim sightline
            const aimR = view.trial === 'knife' ? 48 : 74;
            const sx = cx + Math.cos(myAngle) * 102;
            const sy = cy + Math.sin(myAngle) * 96;
            const tx = cx + Math.cos(myAngle) * aimR;
            const ty = cy + Math.sin(myAngle) * aimR;
            ctx.setLineDash([6, 4]);
            ctx.strokeStyle = me?.color ?? '#22D3EE';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(tx, ty);
            ctx.stroke();
            ctx.setLineDash([]);

            // Glowing impact reticle right where YOUR shot lands!
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(tx, ty, 9, 0, TAU);
            ctx.stroke();

            // Rim Ninjas
            view.players.forEach((p, idx) => {
              const ang = (idx / Math.max(1, view.players.length)) * TAU;
              const nx = cx + Math.cos(ang) * 108;
              const ny = cy + Math.sin(ang) * 98;
              ctx.fillStyle = p.color;
              ctx.beginPath();
              ctx.arc(nx, ny, p.id === myPlayerId ? 17 : 13, 0, TAU);
              ctx.fill();
              if (p.id === myPlayerId) {
                ctx.strokeStyle = '#FFFFFF';
                ctx.lineWidth = 3;
                ctx.stroke();
              }
              ctx.font = '15px serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(p.emoji, nx, ny);
            });
          }

          if (view.trial === 'knife') {
            // Spinning wooden log
            ctx.fillStyle = '#78350F';
            ctx.beginPath();
            ctx.arc(cx, cy, 46, 0, TAU);
            ctx.fill();
            ctx.strokeStyle = '#D97706';
            ctx.lineWidth = 4;
            ctx.stroke();
            // Wood grain rings
            ctx.strokeStyle = 'rgba(253,230,138,0.22)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, 28, 0, TAU);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx, cy, 14, 0, TAU);
            ctx.stroke();

            // Stuck Knives (colour coded!)
            for (const kn of view.stuckKnives) {
              const ang = kn.angle + smoothLogRef.current;
              const owner = view.players.find((p) => p.id === kn.ownerId);
              ctx.strokeStyle = owner?.color ?? '#CBD5E1';
              ctx.lineWidth = 5;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(cx + Math.cos(ang) * 40, cy + Math.sin(ang) * 40);
              ctx.lineTo(cx + Math.cos(ang) * 70, cy + Math.sin(ang) * 70);
              ctx.stroke();
            }
            const aAng = view.appleAngle + smoothLogRef.current;
            ctx.font = '22px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('🍎', cx + Math.cos(aAng) * 56, cy + Math.sin(aAng) * 56);
          } else if (view.trial === 'shuriken') {
            // Highlight bullseye & bomb cleanly with glowing rings
            const gx = cx + Math.cos(smoothTargetRef.current) * 74;
            const gy = cy + Math.sin(smoothTargetRef.current) * 74;
            const bx = cx + Math.cos(smoothBombRef.current) * 74;
            const by = cy + Math.sin(smoothBombRef.current) * 74;

            ctx.fillStyle = 'rgba(16,185,129,0.28)';
            ctx.beginPath();
            ctx.arc(gx, gy, 22, 0, TAU);
            ctx.fill();
            ctx.fillStyle = 'rgba(239,68,68,0.28)';
            ctx.beginPath();
            ctx.arc(bx, by, 22, 0, TAU);
            ctx.fill();

            ctx.font = '28px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('🎯', gx, gy);
            ctx.fillText('💣', bx, by);
            ctx.font = '18px serif';
            ctx.fillStyle = '#E2E8F0';
            ctx.fillText('✦', cx, cy);
          } else if (view.trial === 'quickdraw') {
            ctx.fillStyle = view.phase === 'active' ? '#FBBF24' : '#1E293B';
            ctx.fillRect(0, 0, width, height);
            ctx.fillStyle = view.phase === 'active' ? '#0B0E14' : '#F8FAFC';
            ctx.font = '900 38px ui-sans-serif, system-ui';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(view.phase === 'active' ? '⚔️ SLASH!' : 'WAIT...', cx, cy - 12);
            // Status pills for each ninja
            view.players.forEach((p, idx) => {
              const rank = view.strikeOrder.indexOf(p.id);
              const bad = view.falseStarted.includes(p.id);
              const tag = bad ? 'EARLY!' : rank >= 0 ? `#${rank + 1}` : 'READY';
              const px = 48 + (idx * (width - 96)) / Math.max(1, view.players.length - 1);
              ctx.fillStyle = bad ? '#EF4444' : rank >= 0 ? '#10B981' : '#334155';
              ctx.beginPath();
              ctx.roundRect(px - 28, height - 42, 56, 22, 8);
              ctx.fill();
              ctx.fillStyle = '#FFFFFF';
              ctx.font = '800 10px ui-monospace, monospace';
              ctx.fillText(tag, px, height - 31);
            });
          } else {
            // Bamboo Precision Chop with stalk visual
            ctx.fillStyle = '#14532D';
            ctx.fillRect(cx - 18, 12, 36, height - 24);
            ctx.fillStyle = '#16A34A';
            ctx.fillRect(cx - 12, 12, 24, height - 24);
            ctx.fillStyle = '#0F172A';
            ctx.beginPath();
            ctx.roundRect(24, cy - 22, width - 48, 44, 14);
            ctx.fill();
            ctx.fillStyle = '#22C55E';
            ctx.fillRect(cx - 58, cy - 18, 116, 36);
            ctx.fillStyle = '#FACC15';
            ctx.fillRect(cx - 20, cy - 18, 40, 36);
            const nx = cx + view.needlePos * 124;
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(nx - 4, cy - 32, 8, 64);
            ctx.fillStyle = '#F8FAFC';
            ctx.font = '800 12px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`Chops: ${me?.chops ?? 0}/5`, cx, cy + 56);
          }

          // Animate flying knives / shuriken
          const keep: Projectile[] = [];
          for (const pr of projectilesRef.current) {
            pr.age += dt;
            if (pr.age < pr.dur) {
              const t = pr.age / pr.dur;
              const px = pr.fromX + (pr.toX - pr.fromX) * t;
              const py = pr.fromY + (pr.toY - pr.fromY) * t;
              ctx.font = '20px serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(pr.emoji, px, py);
              keep.push(pr);
            }
          }
          projectilesRef.current = keep;

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);
          ctx.restore();
        }}
      />
      </div>

      <button
        type="button"
        disabled={view.phase === 'finished'}
        onClick={handleAct}
        className={`w-full shrink-0 rounded-2xl py-4 text-base font-black transition active:scale-[0.98] cursor-pointer ${
          view.trial === 'quickdraw' && view.phase === 'active'
            ? 'bg-amber-400 text-slate-950 shadow-[0_0_32px_rgba(251,191,36,0.5)]'
            : 'bg-violet-500 hover:bg-violet-400 text-white'
        }`}
      >
        {view.trial === 'knife'
          ? '🔪 THROW KNIFE AT RETICLE'
          : view.trial === 'shuriken'
            ? '✦ LAUNCH SHURIKEN AT RETICLE'
            : view.trial === 'quickdraw'
              ? view.phase === 'active'
                ? '⚔️ SLASH!'
                : 'HOLD… WAIT FOR FLASH'
              : '🎋 CHOP BAMBOO'}{' '}
        <kbd className="hidden sm:inline ml-2 rounded bg-black/25 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
      </button>
    </div>
  );
};

export const ninjaReflexPlugin: GamePlugin<
  NinjaReflexState,
  NinjaReflexState,
  NinjaAction,
  Record<string, never>
> = {
  id: 'ninja-reflex',
  name: 'Ninja',
  tagline: '4-round skill medley: Knife Throw, Shuriken, Quick-Draw & Bamboo Chop!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 2,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Round 1: Aim at your laser reticle & throw kunai into clean wood (+1) or apple (+2).',
    'Round 2: Launch shuriken along your sightline when 🎯 aligns (+2), avoid 💣 (−2).',
    'Round 3: Quick-Draw SLASH! flash duel (+4/+3/+2/+1, no false starts).',
    'Round 4: Bamboo Chop timing needle (gold +3, green +1).',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🥷',
  accentColor: '#FBBF24',
  defaultConfig: {},
  createInitialState: (players) => createInitialNinjaState(players),
  reduce: (s, a, id) => reduceNinja(s, a, id),
  projectForPlayer: projectNinja,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getNinjaBotAction,
  getBotMove: (s, id) => getNinjaBotAction(s, id, 'normal'),
  renderBoard: NinjaBoard,
};
