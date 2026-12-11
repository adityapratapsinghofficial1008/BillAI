'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const db = require('../db');
const asyncHandler = require('../lib/asyncHandler');
const { ApiError } = require('../lib/errors');
const { generateToken, hashToken } = require('../lib/tokens');
const {
  sendVerificationEmail,
  sendPasswordResetEmail,
} = require('../lib/mailer');
const { authMiddleware, signToken } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const { validateBody } = require('../middleware/validate');
const {
  registerSchema,
  loginSchema,
  resendVerificationSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  email,
} = require('../schemas');

const router = express.Router();

// A valid bcrypt hash used to keep failed-login timing roughly constant.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(crypto.randomUUID(), 10);

router.use(authLimiter);

// POST /api/auth/register
router.post(
  '/register',
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { email: userEmail, password } = req.body;

    const existing = await db.query('SELECT id FROM users WHERE email = $1', [userEmail]);
    if (existing.rows.length > 0) {
      throw new ApiError(409, 'An account with this email address already exists');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const verificationToken = generateToken();
    const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const result = await db.query(
      `INSERT INTO users
         (email, password_hash, email_verified, verification_token_hash, verification_token_expires)
       VALUES ($1, $2, FALSE, $3, $4)
       RETURNING id, email, email_verified, created_at`,
      [userEmail, passwordHash, hashToken(verificationToken), verificationExpires]
    );

    const mail = await sendVerificationEmail({ to: userEmail, token: verificationToken });

    const payload = {
      message: mail.success
        ? 'Registration successful. Check your email for a verification link.'
        : 'Registration successful, but the verification email could not be delivered. Use “Resend verification” to try again.',
      emailSent: mail.success,
      user: result.rows[0],
    };

    res.status(201).json(payload);
  })
);

// GET /api/auth/verify?token=...
router.get(
  '/verify',
  asyncHandler(async (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!token) throw new ApiError(400, 'Verification token is required');

    const result = await db.query(
      `SELECT id, email
         FROM users
        WHERE verification_token_hash = $1
          AND verification_token_expires > NOW()
        LIMIT 1`,
      [hashToken(token)]
    );

    if (result.rows.length === 0) {
      throw new ApiError(400, 'Invalid or expired verification token');
    }

    const user = result.rows[0];

    await db.query(
      `UPDATE users
          SET email_verified = TRUE,
              verification_token_hash = NULL,
              verification_token_expires = NULL
        WHERE id = $1`,
      [user.id]
    );

    res.json({
      message: 'Email address verified successfully. You can now log in.',
      email: user.email,
    });
  })
);

// POST /api/auth/login
router.post(
  '/login',
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email: userEmail, password } = req.body;

    const result = await db.query(
      `SELECT id, email, password_hash, email_verified, token_version, created_at
         FROM users
        WHERE email = $1
        LIMIT 1`,
      [userEmail]
    );

    const user = result.rows[0];
    const passwordMatches = await bcrypt.compare(
      password,
      user?.password_hash || DUMMY_PASSWORD_HASH
    );

    if (!user || !passwordMatches) {
      throw new ApiError(401, 'Invalid email or password');
    }

    if (!user.email_verified) {
      throw new ApiError(403, 'Please verify your email address before logging in.');
    }

    await db.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [user.id]);

    res.json({
      token: signToken(user),
      user: {
        id: user.id,
        email: user.email,
        email_verified: user.email_verified,
        created_at: user.created_at,
      },
    });
  })
);

// POST /api/auth/resend-verification
router.post(
  '/resend-verification',
  validateBody(resendVerificationSchema),
  asyncHandler(async (req, res) => {
    const { email: userEmail } = req.body;

    const result = await db.query(
      'SELECT id, email, email_verified FROM users WHERE email = $1 LIMIT 1',
      [userEmail]
    );

    const user = result.rows[0];
    let mail = null;
    let verificationToken = null;

    if (user && !user.email_verified) {
      verificationToken = generateToken();
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      await db.query(
        `UPDATE users
            SET verification_token_hash = $1,
                verification_token_expires = $2
          WHERE id = $3`,
        [hashToken(verificationToken), expiresAt, user.id]
      );

      mail = await sendVerificationEmail({ to: user.email, token: verificationToken });
    }

    const payload = {
      message:
        'If an unverified account exists for that email address, a new verification link has been sent.',
      emailSent: Boolean(mail?.success),
    };

    res.json(payload);
  })
);

// POST /api/auth/forgot-password
router.post(
  '/forgot-password',
  validateBody(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    const { email: userEmail } = req.body;

    const result = await db.query(
      'SELECT id, email FROM users WHERE email = $1 LIMIT 1',
      [userEmail]
    );

    const user = result.rows[0];
    let mail = null;

    if (user) {
      const resetToken = generateToken();
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      await db.query(
        `UPDATE users
            SET password_reset_token_hash = $1,
                password_reset_expires = $2
          WHERE id = $3`,
        [hashToken(resetToken), expiresAt, user.id]
      );

      mail = await sendPasswordResetEmail({ to: user.email, token: resetToken });
    }

    const payload = {
      message: 'If an account exists for that email address, a password reset link has been sent.',
      emailSent: Boolean(mail?.success),
    };

    res.json(payload);
  })
);

// POST /api/auth/reset-password
router.post(
  '/reset-password',
  validateBody(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const { token, password } = req.body;

    const result = await db.query(
      `SELECT id, email, token_version
         FROM users
        WHERE password_reset_token_hash = $1
          AND password_reset_expires > NOW()
        LIMIT 1`,
      [hashToken(token)]
    );

    const user = result.rows[0];
    if (!user) throw new ApiError(400, 'Invalid or expired password reset token');

    const passwordHash = await bcrypt.hash(password, 10);

    await db.query(
      `UPDATE users
          SET password_hash = $1,
              password_reset_token_hash = NULL,
              password_reset_expires = NULL,
              email_verified = TRUE,
              token_version = token_version + 1
        WHERE id = $2`,
      [passwordHash, user.id]
    );

    const refreshed = await db.query(
      'SELECT id, email, email_verified, token_version, created_at FROM users WHERE id = $1',
      [user.id]
    );

    res.json({
      message: 'Password reset successfully. You are now signed in.',
      token: signToken(refreshed.rows[0]),
      user: {
        id: refreshed.rows[0].id,
        email: refreshed.rows[0].email,
        email_verified: refreshed.rows[0].email_verified,
        created_at: refreshed.rows[0].created_at,
      },
    });
  })
);

// GET /api/auth/me
router.get(
  '/me',
  authMiddleware,
  asyncHandler(async (req, res) => {
    res.json({ user: req.user });
  })
);

// Small helper endpoint for clients that want to validate an email before submit.
router.post(
  '/validate-email',
  asyncHandler(async (req, res) => {
    const parsed = email.safeParse(req.body?.email);
    res.json({ valid: parsed.success });
  })
);

module.exports = router;
