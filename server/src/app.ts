import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { silentLog, type Log } from './lib/logger';
import { errorHandler } from './middlewares/error-handler';
import { apiRoutes } from './routes';
import type { Services } from './services';

export interface AppDeps {
  services: Services;
  /** The built React app. In dev, Vite serves it instead. */
  clientDist?: string;
  log?: Log;
}

export function createApp({ services, clientDist, log = silentLog }: AppDeps) {
  const app = express();
  app.use(express.json({ limit: '256kb' }));
  app.use('/api', apiRoutes(services));

  if (clientDist && fs.existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist));
    app.get(/.*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.use(errorHandler(log));
  return app;
}
