import 'dotenv/config';
import express from 'express';
import { optionalAuth } from '../server/authMiddleware.ts';
import { adminRouter } from '../server/routes/adminRoutes.ts';
import { appRouter } from '../server/routes/appRoutes.ts';
import { authRouter } from '../server/routes/authRoutes.ts';
import { oauthApiRouter, oauthCallbackRouter } from '../server/routes/oauthRoutes.ts';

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

export default app;
