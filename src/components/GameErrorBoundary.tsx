import React from 'react';
import { AlertTriangle, LayoutGrid, RotateCcw } from 'lucide-react';
import { systemLog } from '../utils/systemLog';

interface GameErrorBoundaryProps {
  gameName?: string;
  onBackToLobby: () => void;
  onRestart?: () => void;
  resetKey?: string;
  children: React.ReactNode;
}

interface GameErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class GameErrorBoundary extends React.Component<
  GameErrorBoundaryProps,
  GameErrorBoundaryState
> {
  public state: GameErrorBoundaryState = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): GameErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error.',
    };
  }

  public componentDidCatch(error: Error): void {
    systemLog.error(
      `boundary:${this.props.gameName || 'game'}`,
      error?.stack || error?.message || 'React boundary caught error'
    );
  }

  public componentDidUpdate(prevProps: GameErrorBoundaryProps): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  public render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-4">
        <div className="max-w-sm w-full glass-panel rounded-3xl p-6 space-y-4 border border-rose-500/40">
          <div className="h-14 w-14 mx-auto rounded-2xl bg-rose-500/15 border border-rose-400/50 flex items-center justify-center text-rose-300">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-black text-white">Game hit a snag</h3>
            <p className="text-xs text-slate-400 break-words">
              {this.state.message}
            </p>
          </div>
          <div className="flex gap-2">
            {this.props.onRestart && (
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  this.props.onRestart?.();
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 py-2.5 text-xs font-black text-slate-950 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restart
              </button>
            )}
            <button
              type="button"
              onClick={this.props.onBackToLobby}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 py-2.5 text-xs font-bold text-slate-200 cursor-pointer"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Lobby
            </button>
          </div>
        </div>
      </div>
    );
  }
}

