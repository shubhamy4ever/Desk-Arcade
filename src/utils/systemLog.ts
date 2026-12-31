export type SystemLogLevel = 'info' | 'warn' | 'error' | 'bot' | 'net';

export interface SystemLogEntry {
  id: string;
  level: SystemLogLevel;
  source: string;
  message: string;
  timestamp: number;
}

const MAX_SYSTEM_LOGS = 200;
type Listener = (entries: SystemLogEntry[]) => void;

class SystemLogStore {
  private entries: SystemLogEntry[] = [];
  private listeners = new Set<Listener>();
  private installedGlobalHandlers = false;

  public installGlobalErrorCapture(): void {
    if (this.installedGlobalHandlers || typeof window === 'undefined') return;
    this.installedGlobalHandlers = true;

    window.addEventListener('error', (event) => {
      this.error('window', event.message || 'Unhandled runtime error');
    });

    window.addEventListener('unhandledrejection', (event) => {
      const reason = event.reason;
      const msg =
        reason instanceof Error
          ? reason.message
          : typeof reason === 'string'
            ? reason
            : 'Unhandled promise rejection';
      this.error('promise', msg);
    });
  }

  public add(level: SystemLogLevel, source: string, message: string): void {
    const entry: SystemLogEntry = {
      id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      level,
      source,
      message: message.slice(0, 320),
      timestamp: Date.now(),
    };
    this.entries = [...this.entries.slice(-(MAX_SYSTEM_LOGS - 1)), entry];
    for (const listener of this.listeners) {
      listener(this.entries);
    }
  }

  public info(source: string, message: string): void {
    this.add('info', source, message);
  }

  public net(source: string, message: string): void {
    this.add('net', source, message);
  }

  public bot(source: string, message: string): void {
    this.add('bot', source, message);
  }

  public warn(source: string, message: string): void {
    this.add('warn', source, message);
  }

  public error(source: string, message: string): void {
    this.add('error', source, message);
  }

  public getEntries(): SystemLogEntry[] {
    return this.entries;
  }

  public clear(): void {
    this.entries = [];
    for (const listener of this.listeners) {
      listener(this.entries);
    }
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.entries);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public formatAsText(meta?: { roomCode?: string; ip?: string; gameId?: string }): string {
    const header = [
      `Desk Arcade Diagnostics — ${new Date().toISOString()}`,
      meta?.roomCode ? `Room: ${meta.roomCode}` : null,
      meta?.ip ? `LAN: ${meta.ip}` : null,
      meta?.gameId ? `Game: ${meta.gameId}` : null,
    ]
      .filter(Boolean)
      .join(' | ');
    const lines = this.entries.map((e) => {
      const t = new Date(e.timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      return `[${t}] [${e.level.toUpperCase()}] [${e.source}] ${e.message}`;
    });
    return [header, ...lines].join('\n');
  }
}

export const systemLog = new SystemLogStore();

