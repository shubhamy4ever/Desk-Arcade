import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    host: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('matter-js')) return 'vendor-physics';
            if (id.includes('qrcode') || id.includes('lucide-react')) return 'vendor-utils';
            if (id.includes('react')) return 'vendor-react';
            return 'vendor-misc';
          }
          if (id.includes('/src/data/')) return 'game-data';
          if (
            id.includes('/src/games/school-bingo') ||
            id.includes('/src/games/dots-and-boxes') ||
            id.includes('/src/games/minesweeper-battle') ||
            id.includes('/src/games/quoridor') ||
            id.includes('/src/games/colour-flood') ||
            id.includes('/src/games/ultimate-ttt') ||
            id.includes('/src/games/onitama') ||
            id.includes('/src/games/sos') ||
            id.includes('/src/games/connect-4') ||
            id.includes('/src/games/micro-tactics') ||
            id.includes('/src/games/chain-reaction')
          ) {
            return 'games-grid';
          }
          if (
            id.includes('/src/games/bluff') ||
            id.includes('/src/games/bhabhi') ||
            id.includes('/src/games/joker-donkey') ||
            id.includes('/src/games/least-count') ||
            id.includes('/src/games/uno-house') ||
            id.includes('/src/games/satte-pe-satta') ||
            id.includes('/src/games/call-break') ||
            id.includes('/src/games/dehla-pakad') ||
            id.includes('/src/games/court-piece') ||
            id.includes('/src/games/teen-patti') ||
            id.includes('/src/games/sequence') ||
            id.includes('/src/games/exploding-kittens') ||
            id.includes('/src/games/skull-and-roses') ||
            id.includes('/src/games/coup') ||
            id.includes('/src/games/love-letter')
          ) {
            return 'games-cards';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    globals: true,
  },
});
