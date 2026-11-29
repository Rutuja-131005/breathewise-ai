import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createApiRouter } from './server/routes/api.js';

dotenv.config({ override: true });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

export function createApp(options?: { enableVite?: boolean }) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : false);

  // Strict JSON body limit to prevent payload abuse
  app.use(express.json({ limit: '64kb' }));

  // Optional explicit CORS allowlist; same-origin requests need no CORS headers.
  const allowedOrigin = process.env.CORS_ORIGIN?.trim();
  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestOrigin = req.headers.origin;
    if (requestOrigin && req.path.startsWith('/api')) {
      const hostOrigin = req.headers.host ? `${req.protocol}://${req.headers.host}` : '';
      const isSameOrigin = requestOrigin === hostOrigin;
      const isExplicitlyAllowed = Boolean(allowedOrigin && requestOrigin === allowedOrigin);
      if (!isSameOrigin && !isExplicitlyAllowed) {
        res.status(403).json({ error: 'Cross-origin API access denied.' });
        return;
      }
      if (isExplicitlyAllowed) {
        res.setHeader('Access-Control-Allow-Origin', allowedOrigin!);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        if (req.method === 'OPTIONS') {
          res.status(204).end();
          return;
        }
      }
    }
    next();
  });

  // Security headers compatible with Vite dev/prod and Google Fonts
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), interest-cohort=()'
    );
    if (isProduction) {
      res.setHeader(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
          "font-src 'self' https://fonts.gstatic.com",
          "img-src 'self' data:",
          "connect-src 'self' https://*.open-meteo.com",
          "object-src 'none'",
          "base-uri 'self'",
        ].join('; ')
      );
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Mount backend API routes
  app.use('/api', createApiRouter());

  // Unknown API route fallback
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Express JSON parse error handler
  app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Malformed JSON request payload.' });
      return;
    }
    next(err);
  });

  return { app, enableVite: options?.enableVite ?? !isProduction };
}

async function startServer() {
  const { app, enableVite } = createApp();
  const distDir = path.resolve(__dirname, 'dist');

  if (enableVite) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { maxAge: '1h' }));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.info(`BreatheWise server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    server.close(() => {
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isEntrypoint) {
  startServer().catch((err) => {
    console.error(
      'Failed to start BreatheWise server:',
      err instanceof Error ? err.message : err
    );
    process.exit(1);
  });
}
