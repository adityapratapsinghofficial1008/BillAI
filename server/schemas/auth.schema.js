'use strict';

const { z, email, password } = require('./common');

const registerSchema = z
  .object({
    email,
    password,
  })
  .strict();

const loginSchema = z
  .object({
    email,
    password: z.string().min(1, 'Password is required').max(128, 'Password is too long'),
  })
  .strict();

const resendVerificationSchema = z
  .object({
    email,
  })
  .strict();

const forgotPasswordSchema = z
  .object({
    email,
  })
  .strict();

const resetPasswordSchema = z
  .object({
    token: z
      .string()
      .trim()
      .min(32, 'Invalid password reset token')
      .max(256, 'Invalid password reset token'),
    password,
  })
  .strict();

module.exports = {
  registerSchema,
  loginSchema,
  resendVerificationSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
};
