'use strict';

const path = require('path');

// Load the server-local .env regardless of the process working directory.
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

function required(name) {
  const value = process.env[name];
  if (value !== undefined && value !== '') return value;
  throw new Error(`Missing required environment variable: ${name}`);
}

function optional(name, fallback = '') {
  const value = process.env[name];
  return value === undefined ? fallback : value;
}

function int(name) {
  const raw = required(name);
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Environment variable ${name} must be an integer (received "${raw}").`);
  }
  return parsed;
}

function bool(name) {
  const raw = required(name).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(raw)) return true;
  if (['0', 'false', 'no', 'off'].includes(raw)) return false;
  throw new Error(`Environment variable ${name} must be true or false (received "${raw}").`);
}

function stripTrailingSlash(value) {
  return String(value).replace(/\/+$/, '');
}

const NODE_ENV = required('NODE_ENV');
const isProduction = NODE_ENV === 'production';

const JWT_SECRET = required('JWT_SECRET');
if (JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters long.');
}

const DATABASE_URL = required('DATABASE_URL');
if (!/^postgres(ql)?:\/\//i.test(DATABASE_URL)) {
  throw new Error('DATABASE_URL must start with postgres:// or postgresql://');
}

const CLIENT_URL = stripTrailingSlash(required('CLIENT_URL'));
const GATEWAY_URL = stripTrailingSlash(required('GATEWAY_URL'));

const CORS_ORIGINS = required('CORS_ORIGINS')
  .split(',')
  .map((origin) => stripTrailingSlash(origin.trim()))
  .filter(Boolean);

const BREVO_API_KEY = optional('BREVO_API_KEY');
const BREVO_SENDER_EMAIL = optional('BREVO_SENDER_EMAIL');
const BREVO_SENDER_NAME = optional('BREVO_SENDER_NAME');
const BREVO_API_URL = optional('BREVO_API_URL');

if (BREVO_API_KEY && !BREVO_SENDER_EMAIL) {
  throw new Error('BREVO_SENDER_EMAIL is required when BREVO_API_KEY is set.');
}
if (BREVO_API_KEY && !BREVO_SENDER_NAME) {
  throw new Error('BREVO_SENDER_NAME is required when BREVO_API_KEY is set.');
}
if (BREVO_API_KEY && !BREVO_API_URL) {
  throw new Error('BREVO_API_URL is required when BREVO_API_KEY is set.');
}

const config = {
  NODE_ENV,
  isProduction,
  PORT: int('PORT'),
  TRUST_PROXY: int('TRUST_PROXY'),
  BODY_LIMIT: required('BODY_LIMIT'),

  DATABASE_URL,
  DATABASE_SSL: bool('DATABASE_SSL'),
  DATABASE_SSL_REJECT_UNAUTHORIZED: bool('DATABASE_SSL_REJECT_UNAUTHORIZED'),
  PG_POOL_MAX: int('PG_POOL_MAX'),

  JWT_SECRET,
  JWT_EXPIRES_IN: required('JWT_EXPIRES_IN'),
  JWT_ISSUER: required('JWT_ISSUER'),
  JWT_AUDIENCE: required('JWT_AUDIENCE'),

  CLIENT_URL,
  CORS_ORIGINS,
  CORS_ALLOW_VERCEL_PREVIEWS: bool('CORS_ALLOW_VERCEL_PREVIEWS'),
  GATEWAY_URL,

  GROQ_BASE_URL: stripTrailingSlash(required('GROQ_BASE_URL')),
  OPENAI_BASE_URL: stripTrailingSlash(required('OPENAI_BASE_URL')),
  ANTHROPIC_BASE_URL: stripTrailingSlash(required('ANTHROPIC_BASE_URL')),
  GEMINI_BASE_URL: stripTrailingSlash(required('GEMINI_BASE_URL')),
  ANTHROPIC_VERSION: required('ANTHROPIC_VERSION'),

  BREVO_API_KEY,
  BREVO_SENDER_EMAIL,
  BREVO_SENDER_NAME,
  BREVO_REPLY_TO: optional('BREVO_REPLY_TO'),
  BREVO_API_URL,
  BREVO_TIMEOUT_MS: int('BREVO_TIMEOUT_MS'),

  AUTH_RATE_LIMIT_WINDOW_MS: int('AUTH_RATE_LIMIT_WINDOW_MS'),
  AUTH_RATE_LIMIT_MAX: int('AUTH_RATE_LIMIT_MAX'),
  API_RATE_LIMIT_WINDOW_MS: int('API_RATE_LIMIT_WINDOW_MS'),
  API_RATE_LIMIT_MAX: int('API_RATE_LIMIT_MAX'),
  GATEWAY_RATE_LIMIT_WINDOW_MS: int('GATEWAY_RATE_LIMIT_WINDOW_MS'),
  GATEWAY_RATE_LIMIT_MAX: int('GATEWAY_RATE_LIMIT_MAX'),
};

if (isProduction && !config.BREVO_API_KEY) {
  console.warn(
    '[config] BREVO_API_KEY is not set. Verification and invitation emails will not be delivered.'
  );
}

if (isProduction && config.CORS_ORIGINS.length === 0) {
  console.warn('[config] CORS_ORIGINS is empty. Browser requests from Vercel will be blocked.');
}

if (isProduction && /localhost|127\.0\.0\.1/i.test(config.CLIENT_URL)) {
  console.warn(
    '[config] CLIENT_URL still points to localhost. Verification and invitation emails will contain unusable links.'
  );
}

if (isProduction && /localhost|127\.0\.0\.1/i.test(config.GATEWAY_URL)) {
  console.warn(
    '[config] GATEWAY_URL still points to localhost. Invitation emails will show the wrong gateway URL.'
  );
}

module.exports = config;
