'use strict';

const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const env = require('./lib/env');
const routes = require('./routes');
const db = require('./db');
const { ApiError } = require('./lib/errors');
const { apiLimiter } = require('./middleware/rateLimit');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', env.TRUST_PROXY);

// ---------------------------------------------------------------------------
// Security & request plumbing
// ---------------------------------------------------------------------------
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const vercelPreviewPattern = /^https:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.vercel\.app$/i;

app.use(
  cors({
    origin(origin, callback) {
      // Non-browser clients (curl, server-to-server SDKs) send no Origin.
      if (!origin) return callback(null, true);

      const normalized = origin.replace(/\/+$/, '');
      if (env.CORS_ORIGINS.includes(normalized)) return callback(null, true);

      if (env.CORS_ALLOW_VERCEL_PREVIEWS && vercelPreviewPattern.test(normalized)) {
        return callback(null, true);
      }

      return callback(new ApiError(403, `Origin not allowed by CORS: ${origin}`));
    },
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Authorization',
      'Content-Type',
      'Accept',
      'X-BillAI-Key',
      'X-Request-Id',
      'X-Api-Key',
      'x-api-key',
      'anthropic-version',
      'anthropic-beta',
      'anthropic-dangerous-direct-browser-access',
      'openai-organization',
      'openai-project',
      'x-goog-api-key',
      'x-stainless-lang',
      'x-stainless-package-version',
      'x-stainless-os',
      'x-stainless-arch',
      'x-stainless-runtime',
      'x-stainless-runtime-version',
      'x-stainless-retry-count',
      'x-stainless-timeout',
      'x-stainless-helper-method',
    ],
    exposedHeaders: [
      'X-Request-Id',
      'X-BillAI-Request-Id',
      'Content-Type',
      'Retry-After',
    ],
    credentials: false,
    maxAge: 86_400,
  })
);

app.use((req, res, next) => {
  const incoming = req.get('x-request-id');
  req.id =
    incoming && /^[A-Za-z0-9._:-]{1,128}$/.test(incoming)
      ? incoming
      : crypto.randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
});

app.use(express.json({ limit: env.BODY_LIMIT }));
app.use(express.urlencoded({ extended: false, limit: env.BODY_LIMIT }));

// ---------------------------------------------------------------------------
// Health & discovery
// ---------------------------------------------------------------------------
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'BillAI Gateway',
    environment: env.NODE_ENV,
    uptime_seconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.get('/health/db', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ status: 'ok', database: 'reachable' });
  } catch (error) {
    console.error('[health] Database check failed:', error.message);
    res.status(503).json({ status: 'error', database: 'unreachable' });
  }
});

app.get('/', (req, res) => {
  res.json({
    service: 'BillAI',
    description: 'Metadata-only AI gateway, team budget controls, and spend dashboard.',
    health: '/health',
    gateway: '/v1/{groq|openai|anthropic|gemini}/*',
    dashboard: '/api',
  });
});

// ---------------------------------------------------------------------------
// Application routes
// ---------------------------------------------------------------------------
app.use('/api', apiLimiter);
app.use('/', routes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
