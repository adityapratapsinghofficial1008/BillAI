'use strict';

const { z } = require('zod');

const uuid = z
  .string()
  .trim()
  .uuid('Must be a valid UUID');

const email = z
  .string()
  .trim()
  .toLowerCase()
  .email('Invalid email address')
  .max(254, 'Email address is too long');

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(128, 'Password must be at most 128 characters long');

function displayName(label) {
  return z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(120, `${label} must be 120 characters or fewer`);
}

module.exports = {
  z,
  uuid,
  email,
  password,
  displayName,
};
