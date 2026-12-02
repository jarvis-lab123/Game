import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  root: resolve(__dirname),
  plugins: [react()],
  resolve: { alias: { '@shared': resolve(__dirname, '../shared') } },
  build: { outDir: resolve(__dirname, '../dist'), emptyOutDir: true, chunkSizeWarningLimit: 700 },
  server: { port: 5173, proxy: { '/api': 'http://localhost:8787', '/socket.io': { target: 'http://localhost:8787', ws: true } } },
});
