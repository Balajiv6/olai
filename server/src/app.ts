import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import session from 'express-session';
import createMemoryStore from 'memorystore';
import authRoutes from './routes/auth';
import uploadRoutes from './routes/upload';
import dataRoutes from './routes/data';
import exportRoutes from './routes/export';
import attachmentRoutes from './routes/attachments';
import { authGuard } from './middleware/authGuard';
import { getAllowedOrigins, getSessionSecret, getSameSite, isProduction } from './config';

const MemoryStore = createMemoryStore(session);

const app = express();
app.disable('x-powered-by');

// Behind a reverse proxy / TLS terminator set TRUST_PROXY (e.g. 1) so req.ip and secure cookies work.
if (process.env.TRUST_PROXY) {
  const tp = process.env.TRUST_PROXY;
  app.set('trust proxy', /^\d+$/.test(tp) ? Number(tp) : tp);
}

// "same-site" (not same-origin) so the dev client on :5173 can show attachment images served from :3001.
app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));

// Strict origin allow-list. Requests without an Origin header (same-origin, curl) are allowed;
// a browser request from any other origin is rejected outright (this also blocks cross-site writes).
const allowedOrigins = getAllowedOrigins();
app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.get('origin');
  if (!origin || allowedOrigins.includes(origin) || origin === `${req.protocol}://${req.get('host')}`) {
    next();
    return;
  }
  res.status(403).json({ error: 'Origin not allowed.' });
});
app.use(cors({
  origin: (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin)),
  credentials: true,
}));

// Small body limit everywhere; only the data save/restore route (JSON backup import) may be larger.
const jsonSmall = express.json({ limit: '5mb' });
const jsonLarge = express.json({ limit: '25mb' });
app.use((req: Request, res: Response, next: NextFunction) => {
  const isDataSave = req.method === 'PUT' && /^\/api\/data\/?$/.test(req.path);
  (isDataSave ? jsonLarge : jsonSmall)(req, res, next);
});
app.use(express.urlencoded({ limit: '100kb', extended: false }));

const sameSite = getSameSite();
app.use(session({
  secret: getSessionSecret(),
  resave: false,
  saveUninitialized: false,
  store: new MemoryStore({ checkPeriod: 60 * 60 * 1000 }),
  cookie: {
    httpOnly: true,
    secure: isProduction() || sameSite === 'none',
    sameSite,
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
  },
}));

// Public auth routes
app.use('/api/auth', authRoutes);

// Protected routes
app.use('/api/upload', authGuard, uploadRoutes);
app.use('/api/data', authGuard, dataRoutes);
app.use('/api/export', authGuard, exportRoutes);
app.use('/api/attachments', authGuard, attachmentRoutes);

// Error handler: never leak internal error messages to the client.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.type === 'entity.too.large' || err?.code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({ error: 'Payload too large.' });
  } else if (err?.type === 'entity.parse.failed' || err?.name === 'MulterError' || err instanceof URIError) {
    res.status(400).json({ error: 'Invalid request.' });
  } else {
    console.error('[server] Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

export default app;
