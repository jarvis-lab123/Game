import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import express from 'express';
import { createApp } from './app';
import { attachParty } from './party';

const app = createApp();
const dist = resolve(process.cwd(), 'dist');
if (existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h', setHeaders: (res, file) => { if (/sw\.js$|manifest\.webmanifest$|index\.html$/.test(file)) res.setHeader('Cache-Control', 'no-cache'); } }));
  app.get(/^\/(?!api|socket\.io).*/, (_req, res) => res.sendFile(resolve(dist, 'index.html'))); // SPA fallback
}
const http = createServer(app);
attachParty(http);
const port = Number(process.env.PORT ?? 8787);
http.listen(port, () => console.log(`Tiefgang listening on http://localhost:${port}${existsSync(dist) ? '' : ' (API only – run `npm run build` or `npm run dev`)'}`));
