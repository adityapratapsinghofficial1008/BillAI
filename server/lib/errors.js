'use strict';

class ApiError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

function badRequest(message, details) {
  return new ApiError(400, message, details);
}

function unauthorized(message = 'Unauthorized') {
  return new ApiError(401, message);
}

function forbidden(message = 'Forbidden') {
  return new ApiError(403, message);
}

function notFound(message = 'Not found') {
  return new ApiError(404, message);
}

function conflict(message, details) {
  return new ApiError(409, message, details);
}

module.exports = {
  ApiError,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict,
};
