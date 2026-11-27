import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  applyApiHeaders,
  handleAirQuality,
  handleAssistantChat,
  handleAssistantGuidance,
  handleGeocode,
  handleHealth,
} from './api/_lib/nabhantaraApi.ts';

const PORT = Number(process.env.PORT) || 3000;

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '128kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api', (_req, res, next) => {
    applyApiHeaders(res);
    next();
  });

  app.get('/api/health', (req: Request, res: Response) => handleHealth(req, res));
  app.get('/api/geocode', (req: Request, res: Response) => handleGeocode(req, res));
  app.get('/api/air-quality', (req: Request, res: Response) => handleAirQuality(req, res));
  app.post('/api/assistant/chat', (req: Request, res: Response) => handleAssistantChat(req, res));
  app.post('/api/assistant/guidance', (req: Request, res: Response) => handleAssistantGuidance(req, res));

  return app;
}

async function startServer() {
  const app = createApp();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { maxAge: '1d' }));
    app.get('*', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`NABHANTARA server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    server.close(() => {
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start NABHANTARA server:', err);
  process.exit(1);
});
