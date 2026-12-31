import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { loadConfig } from './config.js';
import { createMemoryRepository } from './repositories/memory.js';
import { createAuthService } from './services/authService.js';
import { createNotesService } from './services/notesService.js';
import { createControllers } from './controllers/controllers.js';
import { requestContext, rateLimit, errorHandler, notFoundHandler } from './middleware/http.js';
import { unauthorized } from './errors.js';
import { authRoutes } from './routes/auth.js';
import { notesRoutes } from './routes/notes.js';

// App factory: tests inject an in-memory repo + config; index.js wires the real one.
export function createApp({ repo = createMemoryRepository(), config = loadConfig() } = {}) {
  const app = express();
  const startedAt = Date.now();
  const authService = createAuthService(repo, config);
  const notesService = createNotesService(repo, config);
  const c = createControllers({ authService, notesService, repo, config, startedAt });

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({
    origin(origin, cb) {
      if (!origin || config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)) return cb(null, true);
      return cb(null, false);
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  }));
  app.use(requestContext);
  app.use(express.json({ limit: config.bodyLimit }));
  app.use('/api', rateLimit(config.rateLimit));

  const requireAuth = async (req, res, next) => {
    try {
      const [scheme, token] = (req.get('authorization') || '').split(' ');
      if (scheme !== 'Bearer' || !token) throw unauthorized('Send an "Authorization: Bearer <accessToken>" header.');
      req.user = await authService.verifyAccessToken(token);
      next();
    } catch (e) { next(e); }
  };
  const authLimiter = rateLimit(config.authRateLimit, 'AUTH_RATE_LIMITED');

  app.get('/api/health', c.health);
  app.get('/api/ready', c.ready);

  app.use('/api/auth', authRoutes(c, { requireAuth, authLimiter }));
  app.use('/api/notes', notesRoutes(c, { requireAuth }));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
