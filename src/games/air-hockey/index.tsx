import React, { useEffect, useRef } from 'react';
import { playSfx } from '../../audio/sfxEngine';
import { ArcadeCanvas, ParticleSystem } from '../../engines/fx';
import type { GameBoardProps, GamePlugin, GameSettingsProps } from '../types';
import {
  DEFAULT_AIR_HOCKEY_CONFIG,
  createInitialAirHockeyState,
  getAirHockeyBotAction,
  projectAirHockey,
  reduceAirHockey,
  type AirHockeyAction,
  type AirHockeyConfig,
  type AirHockeyState,
} from './logic';

const AirHockeySettings: React.FC<GameSettingsProps<AirHockeyConfig>> = ({
  config,
  onChange,
  disabled,
}) => (
  <div className="space-y-2 text-xs">
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300">Goal Target</span>
      <div className="flex gap-1">
        {([5, 7] as const).map((g) => (
          <button
            key={g}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, targetGoals: g })}
            className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
              config.targetGoals === g
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            First to {g}
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-300">Table Size</span>
      <div className="flex gap-1">
        {(['auto', 'standard', 'large'] as const).map((sz) => (
          <button
            key={sz}
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, tableSize: sz })}
            className={`rounded-lg border px-2 py-1 font-bold capitalize cursor-pointer ${
              (config.tableSize ?? 'auto') === sz
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700 text-slate-400'
            }`}
          >
            {sz === 'auto' ? 'Auto (3+)' : sz}
          </button>
        ))}
      </div>
    </div>
  </div>
);

const AirHockeyBoard: React.FC<GameBoardProps<AirHockeyState, AirHockeyAction>> = ({
  view,
  isHost,
  dispatch,
}) => {
  const particlesRef = useRef(new ParticleSystem(110, 8));
  const lastGoalRef = useRef(0);
  const draggingRef = useRef(false);
  const smoothPuckRef = useRef<{ x: number; y: number } | null>(null);
  const smoothMalletsRef = useRef<Record<string, { x: number; y: number }>>({});

  useEffect(() => {
    if (!isHost || view.winnerId) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dtMs = Math.min(64, Math.max(16, now - last));
      last = now;
      dispatch({ type: 'STEP_SIM', dtMs });
    }, 33);
    return () => clearInterval(id);
  }, [isHost, view.winnerId, dispatch]);

  useEffect(() => {
    if (view.lastGoalSeq !== lastGoalRef.current && view.lastGoalSeq > 0) {
      lastGoalRef.current = view.lastGoalSeq;
      playSfx('score');
      particlesRef.current.burstSparks(140, 180, '#22D3EE', 22, 180);
      particlesRef.current.spawnText(140, 160, 'GOAL!', '#22D3EE', 1.25);
    }
  }, [view.lastGoalSeq]);

  const tw = view.tableW || 280;
  const th = view.tableH || 360;
  const goalHalfW = view.goalHalfW || 60;

  const sendPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * tw;
    const y = ((e.clientY - rect.top) / rect.height) * th;
    dispatch({ type: 'MOVE_MALLET', x, y });
  };

  const team0Name = view.mallets.find((m) => m.team === 0)?.nickname ?? 'Bottom';
  const team1Name = view.mallets.find((m) => m.team === 1)?.nickname ?? 'Top';

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-between gap-2 px-2 pb-2 w-full max-w-lg mx-auto">
      <div className="w-full glass-panel rounded-2xl px-4 py-2 flex items-center justify-between gap-2 text-sm font-black font-mono shrink-0">
        <span className="text-cyan-300 truncate max-w-[38%]">{team0Name} {view.scores[0]}</span>
        <span className="text-[11px] text-[#A3A7C0] shrink-0">TO {view.config.targetGoals}</span>
        <span className="text-rose-300 truncate max-w-[38%]">{view.scores[1]} {team1Name}</span>
      </div>

      <div className="flex-1 min-h-0 w-full flex items-center justify-center" style={{ containerType: 'size' }}>
        <ArcadeCanvas
          logicalWidth={tw}
          logicalHeight={th}
          className="rounded-3xl border-2 border-cyan-400/50 bg-[#080F1E]"
          style={{
            width: `min(100cqw, calc(100cqh * ${tw} / ${th}))`,
            height: `min(100cqh, calc(100cqw * ${th} / ${tw}))`,
          }}
          onPointerDown={(e) => { draggingRef.current = true; sendPointer(e); }}
          onPointerMove={(e) => { if (draggingRef.current) sendPointer(e); }}
          onPointerUp={() => { draggingRef.current = false; }}
          onPointerCancel={() => { draggingRef.current = false; }}
          onFrame={({ ctx, width, height, dt }) => {
            ctx.clearRect(0, 0, width, height);
            ctx.strokeStyle = 'rgba(34,211,238,0.28)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, height / 2);
            ctx.lineTo(width, height / 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(width / 2, height / 2, 42, 0, Math.PI * 2);
            ctx.stroke();
            // Clear symmetric goal mouths matching physics slot
            const gx = width / 2 - goalHalfW;
            ctx.fillStyle = 'rgba(244,63,94,0.55)';
            ctx.fillRect(gx, 0, goalHalfW * 2, 10);
            ctx.fillStyle = 'rgba(34,211,238,0.55)';
            ctx.fillRect(gx, height - 10, goalHalfW * 2, 10);
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(gx - 2, 0, 4, 14);
            ctx.fillRect(width / 2 + goalHalfW - 2, 0, 4, 14);
            ctx.fillRect(gx - 2, height - 14, 4, 14);
            ctx.fillRect(width / 2 + goalHalfW - 2, height - 14, 4, 14);

            const k = Math.min(1, dt * 26);
            const sp = smoothPuckRef.current;
            let px = view.puck.x;
            let py = view.puck.y;
            if (sp && Math.hypot(view.puck.x - sp.x, view.puck.y - sp.y) < 90) {
              px = sp.x + (view.puck.x - sp.x) * k;
              py = sp.y + (view.puck.y - sp.y) * k;
            }
            smoothPuckRef.current = { x: px, y: py };

            particlesRef.current.trailDot(px, py, '#FFFFFF', 7, 0.14);
            particlesRef.current.update(dt);
            particlesRef.current.render(ctx);

            for (const m of view.mallets) {
              const sm = smoothMalletsRef.current[m.id];
              let mx = m.x;
              let my = m.y;
              if (sm && Math.hypot(m.x - sm.x, m.y - sm.y) < 90) {
                mx = sm.x + (m.x - sm.x) * k;
                my = sm.y + (m.y - sm.y) * k;
              }
              smoothMalletsRef.current[m.id] = { x: mx, y: my };

              ctx.fillStyle = m.color;
              ctx.beginPath();
              ctx.arc(mx, my, 20, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#FFFFFF';
              ctx.lineWidth = 3;
              ctx.stroke();
            }

            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(px, py, 12, 0, Math.PI * 2);
            ctx.fill();

            if (view.scorePauseMs > 0 && view.scoreOverlay) {
              ctx.fillStyle = 'rgba(11,14,20,0.68)';
              ctx.fillRect(0, 0, width, height);
              ctx.fillStyle = '#22D3EE';
              ctx.font = '900 22px ui-sans-serif, system-ui';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(view.scoreOverlay, width / 2, height / 2 - 14);
              ctx.fillStyle = '#FFFFFF';
              ctx.font = '900 18px ui-monospace, monospace';
              ctx.fillText(`${view.scores[0]} — ${view.scores[1]}`, width / 2, height / 2 + 16);
              ctx.fillStyle = 'rgba(255,255,255,0.2)';
              ctx.fillRect(width / 2 - 70, height / 2 + 38, 140, 5);
              ctx.fillStyle = '#22D3EE';
              ctx.fillRect(width / 2 - 70, height / 2 + 38, 140 * Math.min(1, view.scorePauseMs / 2200), 5);
            }
          }}
        />
      </div>
    </div>
  );
};

export const airHockeyPlugin: GamePlugin<
  AirHockeyState,
  AirHockeyState,
  AirHockeyAction,
  AirHockeyConfig
> = {
  id: 'air-hockey',
  name: 'Air Hockey',
  tagline: 'Sub-stepped neon ice rink — smash blazing puck shots to 5/7 goals!',
  category: 'physics',
  playStyle: 'silent',
  avgMinutes: 2,
  supports2v2: true,
  passAndPlayReady: true,
  partyCupEligible: true,
  rulesSummary: [
    'Drag your mallet inside your own half to defend and smash shots.',
    '4× sub-stepped collision physics + anti-stuck corner nudge.',
  ],
  minPlayers: 2,
  maxPlayers: 4,
  icon: '🏒',
  accentColor: '#22D3EE',
  defaultConfig: DEFAULT_AIR_HOCKEY_CONFIG,
  createInitialState: createInitialAirHockeyState,
  reduce: (s, a, id) => reduceAirHockey(s, a, id),
  projectForPlayer: projectAirHockey,
  getWinnerId: (s) => s.winnerId,
  getBotAction: getAirHockeyBotAction,
  getBotMove: (s, id) => getAirHockeyBotAction(s, id, 'normal'),
  renderBoard: AirHockeyBoard,
  renderSettings: AirHockeySettings,
};
