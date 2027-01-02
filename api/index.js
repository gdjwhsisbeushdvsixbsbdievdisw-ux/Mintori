import 'dotenv/config';
import express from 'express';
import { optionalAuth } from '../server/authMiddleware.js';
import { adminRouter } from '../server/routes/adminRoutes.js';
import { appRouter } from '../server/routes/appRoutes.js';
import { authRouter } from '../server/routes/authRoutes.js';
import { oauthApiRouter, oauthCallbackRouter } from '../server/routes/oauthRoutes.js';

const app = express();

app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));

// OAuth callback routes
app.use('/auth/callback', oauthCallbackRouter);

// Attach verified user context if Bearer token is present
app.use('/api', optionalAuth);

// API routes
app.use('/api/auth', oauthApiRouter);
app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);
app.use('/api', appRouter);

app.use((err, _req, res, _next) => {
  console.error('Unhandled API error:', err);
  if (res.headersSent) return;
  res.status(500).json({ error: 'Lỗi máy chủ nội bộ.' });
});

export default function handler(req, res) {
  return app(req, res);
}
