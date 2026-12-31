import React, { useEffect, useRef, useState } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import {
  ArcadeCanvas,
  HitStopController,
  ParticleSystem,
  ScreenShakeController,
  slerpAngle,
} from '../../engines/fx';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_CROC_CONFIG,
  createInitialCrocState,
  getCrocBotAction,
  projectCroc,
  reduceCroc,
  type CrocAction,
  type CrocConfig,
  type CrocState,
} from './logic';

const CrocSettings: React.FC<GameSettingsProps<CrocConfig>> = ({ config, onChange, disabled }) => (
  <div className="flex items-center justify-between gap-2 text-xs">
    <span className="text-slate-300 font-semibold">Jaw Size (Teeth)</span>
    <div className="flex gap-1">
      {(['auto', '12', '16', '20'] as const).map((m) => (
        <button
          key={m}
          type="button"
          disabled={disabled}
          onClick={() => onChange({ teethMode: m })}
          className={`rounded-lg border px-2 py-1 font-bold capitalize cursor-pointer ${
            config.teethMode === m
              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
              : 'border-slate-700 text-slate-400'
          }`}
        >
          {m === 'auto' ? 'Auto' : m}
        </button>
      ))}
    </div>
  </div>
);

const CrocBoard: React.FC<GameBoardProps<ReturnType<typeof projectCroc>, CrocAction>> = ({
  view,
  myPlayerId,
  dispatch,
}) => {
  const [snapAnim, setSnapAnim] = useState(false);
  const [selectorSlot, setSelectorSlot] = useState(0);
  const crocAngleRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem(130, 8));
  const shakeRef = useRef(new ScreenShakeController());
  const hitStopRef = useRef(new HitStopController());

  const turnPlayer = view.players[view.turnIndex];
  const isMyTurn = turnPlayer?.id === myPlayerId && !view.winnerId;
  const openTeeth = Array.from({ length: view.teethCount }, (_, i) => i).filter(
    (i) => !view.pressedTeeth.includes(i)
  );
  const highlightedTooth = openTeeth.length > 0 ? openTeeth[selectorSlot % openTeeth.length] : -1;

  // 1-button hopping selector every 0.45s
  useEffect(() => {
    if (!isMyTurn || openTeeth.length === 0) return;
    const id = setInterval(() => setSelectorSlot((s) => s + 1), 450);
    return () => clearInterval(id);
  }, [isMyTurn, openTeeth.length]);

  useEffect(() => {
    if (view.seq === 0) return;
    if (view.lastSnapped) {
      playSfx('explosion');
      hitStopRef.current.trigger(0.04);
      shakeRef.current.kick(14);
      particlesRef.current.burstSparks(150, 150, '#F43F5E', 24, 190);
      setSnapAnim(true);
      const t = setTimeout(() => setSnapAnim(false), 600);
      return () => clearTimeout(t);
    }
    playSfx('tap');
  }, [view.seq, view.lastSnapped]);

  useEffect(() => {
    if (!isMyTurn) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && highlightedTooth >= 0) {
        e.preventDefault();
        dispatch({ type: 'PRESS_TOOTH', index: highlightedTooth });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMyTurn, highlightedTooth, dispatch]);

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-2 px-2 pb-2 w-full max-w-lg mx-auto overflow-hidden">
      <div
        className={`w-full shrink-0 rounded-2xl border px-3 py-2 text-center text-xs font-black transition ${
          snapAnim
            ? 'border-rose-400 bg-rose-500/30 text-rose-100 scale-105'
            : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-100'
        }`}
      >
        {view.lastBanner}
      </div>

      {/* Top-down rotating Crocodile Canvas */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={300}
          logicalHeight={200}
          className="rounded-3xl border border-emerald-500/35 bg-[#081C15]"
          style={{
            width: 'min(100cqw, calc(100cqh * 300 / 200))',
            height: 'min(100cqh, calc(100cqw * 200 / 300))',
          }}
        onFrame={({ ctx, width, height, dt }) => {
          hitStopRef.current.update(dt);
          const cx = width / 2;
          const cy = height / 2;
          const targetAng = (view.turnIndex / Math.max(1, view.players.length)) * Math.PI * 2;
          crocAngleRef.current = slerpAngle(crocAngleRef.current, targetAng, dt * 6);

          ctx.clearRect(0, 0, width, height);
          ctx.save();
          shakeRef.current.update(dt);
          shakeRef.current.apply(ctx);

          // Radial player seats around rim
          view.players.forEach((p, idx) => {
            const ang = (idx / view.players.length) * Math.PI * 2;
            const px = cx + Math.cos(ang) * 110;
            const py = cy + Math.sin(ang) * 76;
            ctx.fillStyle = p.eliminated ? 'rgba(51,65,85,0.4)' : p.color;
            ctx.beginPath();
            ctx.arc(px, py, idx === view.turnIndex ? 18 : 14, 0, Math.PI * 2);
            ctx.fill();
            ctx.font = '15px serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(p.emoji, px, py);
          });

          // Rotating Crocodile Body
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(crocAngleRef.current);
          ctx.fillStyle = '#047857';
          ctx.beginPath();
          ctx.roundRect(-50, -28, 108, 56, 26);
          ctx.fill();
          ctx.strokeStyle = '#34D399';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          // Open / Snapped Jaws
          ctx.fillStyle = snapAnim ? '#9F1239' : '#4C0519';
          ctx.beginPath();
          ctx.roundRect(10, snapAnim ? -10 : -20, 48, snapAnim ? 20 : 40, 12);
          ctx.fill();
          // Eyes
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.arc(-8, -14, 6, 0, Math.PI * 2);
          ctx.arc(-8, 14, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0B0E14';
          ctx.beginPath();
          ctx.arc(-6, -14, 2.5, 0, Math.PI * 2);
          ctx.arc(-6, 14, 2.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          particlesRef.current.update(dt);
          particlesRef.current.render(ctx);
          ctx.restore();
        }}
      />
      </div>

      {/* Interactive Lower-Jaw Teeth (auto-scales for 12 / 16 / 20 teeth!) */}
      <div className="w-full shrink-0 glass-panel rounded-3xl p-2.5 space-y-2 border border-emerald-500/35">
        <div
          className={`grid gap-1.5 ${
            view.teethCount >= 20
              ? 'grid-cols-5 sm:grid-cols-10'
              : view.teethCount >= 16
                ? 'grid-cols-4 sm:grid-cols-8'
                : 'grid-cols-6'
          }`}
        >
          {Array.from({ length: view.teethCount }, (_, idx) => {
            const pressed = view.pressedTeeth.includes(idx);
            const isHighlighted = isMyTurn && idx === highlightedTooth;
            return (
              <button
                key={idx}
                type="button"
                disabled={!isMyTurn || pressed}
                onClick={() => dispatch({ type: 'PRESS_TOOTH', index: idx })}
                className={`${view.teethCount >= 16 ? 'h-11' : 'h-14'} rounded-b-2xl rounded-t-md border-2 font-mono text-xs font-black transition-transform duration-150 ${
                  pressed
                    ? 'bg-rose-950/60 border-rose-900/40 text-rose-400/50 scale-y-50 translate-y-2'
                    : isHighlighted
                      ? 'bg-amber-200 border-amber-400 text-slate-950 scale-105 shadow-[0_0_16px_rgba(251,191,36,0.5)] cursor-pointer'
                      : isMyTurn
                        ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-amber-100 active:scale-90 cursor-pointer'
                        : 'bg-slate-200/80 border-slate-400 text-slate-600 opacity-80'
                }`}
              >
                {pressed ? '×' : idx + 1}
              </button>
            );
          })}
        </div>

        {isMyTurn && highlightedTooth >= 0 && (
          <button
            type="button"
            onClick={() => dispatch({ type: 'PRESS_TOOTH', index: highlightedTooth })}
            className="w-full rounded-xl bg-amber-400 hover:bg-amber-300 py-2.5 text-sm font-black text-slate-950 cursor-pointer"
          >
            Press Highlighted Tooth #{highlightedTooth + 1} <kbd className="hidden sm:inline ml-1 rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-mono">SPACE</kbd>
          </button>
        )}
      </div>
    </div>
  );
};

export const crocodileChompPlugin: GamePlugin<
  CrocState,
  ReturnType<typeof projectCroc>,
  CrocAction,
  CrocConfig
> = {
  id: 'crocodile-chomp',
  name: 'Crocodile',
  tagline: 'The crocodile turns to face you — press safe teeth & dodge the trap!',
  category: 'arcade',
  playStyle: 'silent',
  avgMinutes: 1,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    '12, 16, or 20 teeth (auto-scales for bigger groups) with 1 secret trap tooth.',
    'Tap any tooth directly OR press Space / button to press the hopping highlighted tooth.',
    'Snap shuts jaws violently & eliminates you (2p mode: 3 lives). Last standing wins!',
  ],
  minPlayers: 2,
  maxPlayers: 8,
  icon: '🐊',
  accentColor: '#10B981',
  defaultConfig: DEFAULT_CROC_CONFIG,
  createInitialState: createInitialCrocState,
  reduce: (s, a, id) => reduceCroc(s, a, id),
  projectForPlayer: projectCroc,
  getWinnerId: (s) => s.winnerId,
  getCurrentTurnPlayerId: (s) => (s.winnerId ? null : s.players[s.turnIndex]?.id ?? null),
  getBotAction: getCrocBotAction,
  getBotMove: (s, id) => getCrocBotAction(s, id, 'normal'),
  getAutoMove: (s, id) => getCrocBotAction(s, id, 'normal'),
  renderBoard: CrocBoard,
  renderSettings: CrocSettings,
};
