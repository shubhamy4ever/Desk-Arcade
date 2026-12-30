import { registerPlugin } from '@capacitor/core';

export interface LanServerStartOptions {
  httpPort?: number;
  wsPort?: number;
}

export interface LanServerStatus {
  running: boolean;
  ips: string[];
  primaryIp: string;
  httpPort: number;
  wsPort: number;
}

export interface LanServerPluginInterface {
  startServer(options?: LanServerStartOptions): Promise<LanServerStatus>;
  stopServer(): Promise<{ stopped: boolean }>;
  getServerStatus(): Promise<LanServerStatus>;
}

export const LanServer = registerPlugin<LanServerPluginInterface>('LanServer');

