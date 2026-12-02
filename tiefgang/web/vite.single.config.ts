// Builds ONE self-contained HTML file (all JS, CSS, fonts inlined) that runs offline from file:// with no server.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { resolve } from 'node:path';

export default defineConfig({
  root: resolve(__dirname),
  base: './',
  publicDir: false,
  plugins: [react(), viteSingleFile()],
  define: { __LOCAL__: 'true' },
  resolve: { alias: { '@shared': resolve(__dirname, '../shared') } },
  build: { outDir: resolve(__dirname, '../dist-single'), emptyOutDir: true, assetsInlineLimit: 100_000_000, cssCodeSplit: false, chunkSizeWarningLimit: 5000, rollupOptions: { input: resolve(__dirname, 'single.html') } },
});
