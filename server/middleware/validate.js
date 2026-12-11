'use strict';

const { ApiError } = require('../lib/errors');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function formatIssues(error) {
  return error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
}

function validationError(error) {
  const issues = formatIssues(error);
  return new ApiError(400, issues[0]?.message || 'Invalid request', issues);
}

function validateBody(schema) {
  return function validateBodyMiddleware(req, res, next) {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) return next(validationError(result.error));
    req.body = result.data;
    return next();
  };
}

function validateQuery(schema) {
  return function validateQueryMiddleware(req, res, next) {
    const result = schema.safeParse(req.query ?? {});
    if (!result.success) return next(validationError(result.error));
    req.validatedQuery = result.data;
    return next();
  };
}

function validateUuidParams(...names) {
  return function validateUuidParamsMiddleware(req, res, next) {
    for (const name of names) {
      const value = req.params[name];
      if (!UUID_RE.test(String(value || ''))) {
        return next(new ApiError(400, `Invalid ${name}`));
      }
    }
    return next();
  };
}

module.exports = {
  validateBody,
  validateQuery,
  validateUuidParams,
  UUID_RE,
};
