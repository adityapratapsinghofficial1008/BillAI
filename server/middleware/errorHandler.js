'use strict';

const env = require('../lib/env');

function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.path}`,
    code: 'NOT_FOUND',
  });
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  let statusCode = Number(error.statusCode || error.status) || 500;
  let message = error.message || 'Internal Server Error';
  let code = typeof error.code === 'string' && !/^\d/.test(error.code) ? error.code : undefined;
  let details = error.details;

  if (error.name === 'ZodError') {
    statusCode = 400;
    message = error.issues[0]?.message || 'Invalid request';
    code = 'VALIDATION_ERROR';
    details = error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
  } else if (error.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request body is too large';
    code = 'PAYLOAD_TOO_LARGE';
  } else if (error.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Invalid JSON body';
    code = 'INVALID_JSON';
  } else if (error.code === '23505') {
    statusCode = 409;
    message = 'A record with these details already exists';
    code = 'DUPLICATE';
    details = undefined;
  } else if (error.code === '23503') {
    statusCode = 409;
    message = 'This record is still referenced by other data';
    code = 'FOREIGN_KEY_CONFLICT';
    details = undefined;
  } else if (error.code === '22P02') {
    statusCode = 400;
    message = 'Invalid identifier or value format';
    code = 'INVALID_VALUE';
    details = undefined;
  }

  if (statusCode >= 500 && env.isProduction) {
    // Never leak internal/database messages to clients in production.
    message = 'Internal Server Error';
    details = undefined;
    code = code || 'INTERNAL_ERROR';
  }

  if (!code) {
    code = statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR';
  }

  const logLine = `[${req.id || '-'}] ${req.method} ${req.path} -> ${statusCode} ${code}: ${message}`;
  if (statusCode >= 500) {
    console.error(logLine);
    if (error.stack) console.error(error.stack);
  } else {
    console.warn(logLine);
  }

  const payload = { error: message, code };
  if (details) payload.details = details;
  if (!env.isProduction && statusCode >= 500 && error.stack) payload.stack = error.stack;

  res.status(statusCode).json(payload);
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
