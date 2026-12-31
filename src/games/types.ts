import type React from 'react';
import type {
  BotDifficulty,
  GameCategory,
  GameEvent,
  GameLogEntry,
  PlayStyle,
  RoomPlayer,
} from '../types/protocol';

export interface GameBoardProps<TPublicView, TAction> {
  view: TPublicView;
  myPlayerId: string;
  isHost: boolean;
  dispatch: (action: TAction) => void;
  events: GameEvent[];
}

export interface GameSettingsProps<TConfig> {
  config: TConfig;
  onChange: (next: TConfig) => void;
  disabled?: boolean;
}

export interface GameReduceResult<TState> {
  state: TState;
  events?: GameEvent[];
  error?: string;
}

export interface ActionDescription {
  verb: string;
  tone?: 'neutral' | 'good' | 'danger' | 'special';
}

export interface GamePlugin<
  TState = any,
  TPublicView = any,
  TAction = any,
  TConfig = any,
> {
  id: string;
  name: string;
  tagline: string;
  category: GameCategory;
  playStyle: PlayStyle;
  rulesSummary: string[];
  minPlayers: number;
  maxPlayers: number;
  icon: string;
  accentColor: string;
  avgMinutes?: number;
  supports2v2?: boolean;
  passAndPlayReady?: boolean;
  partyCupEligible?: boolean;
  defaultConfig: TConfig;
  createInitialState: (players: RoomPlayer[], config: TConfig) => TState;
  reduce: (
    state: TState,
    action: TAction,
    senderPlayerId: string
  ) => GameReduceResult<TState>;
  projectForPlayer: (state: TState, playerId: string) => TPublicView;
  getWinnerId: (state: TState) => string | null;
  getCurrentTurnPlayerId?: (state: TState) => string | null;
  /** Standardized bot action selector supporting difficulty tiers. */
  getBotAction?: (
    state: TState,
    botPlayerId: string,
    difficulty: BotDifficulty
  ) => TAction | null;
  /** Legacy alias kept for existing game plugins. */
  getBotMove?: (state: TState, botPlayerId: string) => TAction | null;
  getAutoMove?: (state: TState, playerId: string) => TAction | null;
  /** Optional crisp action formatter for the in-game Last Move bar. */
  describeAction?: (
    prevState: TState,
    action: TAction,
    nextState: TState,
    actorName: string
  ) => ActionDescription | string | null;
  /** Optional final player ranking (winner first) for accurate Party Cup scoring. */
  getRankings?: (state: TState) => string[];
  formatLog?: (events: GameEvent[], state: TState) => GameLogEntry[];
  renderBoard: React.FC<GameBoardProps<TPublicView, TAction>>;
  renderSettings?: React.FC<GameSettingsProps<TConfig>>;
}
