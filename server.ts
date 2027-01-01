import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { optionalAuth } from './server/authMiddleware.ts';
import { adminRouter } from './server/routes/adminRoutes.ts';
import { appRouter } from './server/routes/appRoutes.ts';
import { authRouter } from './server/routes/authRoutes.ts';
import { oauthApiRouter, oauthCallbackRouter } from './server/routes/oauthRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // OAuth callback routes (must run before Vite/static catch-all)
  app.use('/auth/callback', oauthCallbackRouter);

  // Attach verified Supabase user context if Bearer token is present
  app.use('/api', optionalAuth);

  // API routes
  app.use('/api/auth', oauthApiRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', appRouter);

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(__dirname, 'dist'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mintori server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Mintori server:', err);
  process.exit(1);
});
