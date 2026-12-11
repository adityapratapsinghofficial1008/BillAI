'use strict';

const rateLimit = require('express-rate-limit');
const env = require('../lib/env');

function limitHandler(req, res) {
  res.status(429).json({
    error: 'Too many requests. Please try again later.',
    code: 'RATE_LIMITED',
  });
}

const common = {
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: limitHandler,
  skip: () => env.NODE_ENV === 'test',
};

const authLimiter = rateLimit({
  ...common,
  windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
  max: env.AUTH_RATE_LIMIT_MAX,
  message: 'Too many authentication attempts. Please try again later.',
});

const apiLimiter = rateLimit({
  ...common,
  windowMs: env.API_RATE_LIMIT_WINDOW_MS,
  max: env.API_RATE_LIMIT_MAX,
});

const gatewayLimiter = rateLimit({
  ...common,
  windowMs: env.GATEWAY_RATE_LIMIT_WINDOW_MS,
  max: env.GATEWAY_RATE_LIMIT_MAX,
});

module.exports = {
  authLimiter,
  apiLimiter,
  gatewayLimiter,
};
