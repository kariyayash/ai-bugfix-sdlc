import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { env } from './config/env.js';
import { sandboxRouter, ticketsRouter } from './routes/tickets.js';

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'ai-bugfix-sdlc-server',
      aiProvider: env.AI_PROVIDER,
    });
  });

  app.use('/api/tickets', ticketsRouter);
  app.use('/api/sandbox', sandboxRouter);

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ error: err.message || 'Internal server error' });
  });

  return app;
}

