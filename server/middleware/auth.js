'use strict';

const jwt = require('jsonwebtoken');
const env = require('../lib/env');
const db = require('../db');
const { ApiError } = require('../lib/errors');

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      token_version: Number(user.token_version) || 0,
    },
    env.JWT_SECRET,
    {
      subject: user.id,
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
      expiresIn: env.JWT_EXPIRES_IN,
    }
  );
}

async function authMiddleware(req, res, next) {
  const header = req.get('authorization') || '';
  if (!/^Bearer\s+/i.test(header)) {
    return next(new ApiError(401, 'Unauthorized: Missing or invalid Authorization header'));
  }

  const token = header.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return next(new ApiError(401, 'Unauthorized: Missing or invalid Authorization header'));
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET, {
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    });
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return next(new ApiError(401, 'Unauthorized: Session expired. Please log in again.'));
    }
    return next(new ApiError(401, 'Unauthorized: Invalid token'));
  }

  const userId = decoded.sub || decoded.id;
  if (!userId) {
    return next(new ApiError(401, 'Unauthorized: Invalid token payload'));
  }

  try {
    const result = await db.query(
      `SELECT id, email, email_verified, token_version, created_at
         FROM users
        WHERE id = $1`,
      [userId]
    );

    const user = result.rows[0];
    if (!user) {
      return next(new ApiError(401, 'Unauthorized: Account no longer exists'));
    }

    if (Number(decoded.token_version) !== Number(user.token_version)) {
      return next(new ApiError(401, 'Unauthorized: Session is no longer valid. Please log in again.'));
    }

    if (!user.email_verified) {
      return next(new ApiError(403, 'Email address has not been verified'));
    }

    req.user = {
      id: user.id,
      email: user.email,
      email_verified: user.email_verified,
      created_at: user.created_at,
    };
    req.auth = { token, payload: decoded };
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  authMiddleware,
  signToken,
};
