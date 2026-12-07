import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import gameData from '../../scripts/vite-game-data.mjs';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  plugins: [react(), gameData()],
  build: { outDir: '../../build/mockup', emptyOutDir: true },
  server: { host: '127.0.0.1', port: 5174, strictPort: true },
});
