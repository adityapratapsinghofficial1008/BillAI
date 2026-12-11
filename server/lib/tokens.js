'use strict';

const crypto = require('crypto');

function generateToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function generateBillAIKey() {
  return `bk_emp_${crypto.randomBytes(32).toString('hex')}`;
}

module.exports = {
  generateToken,
  hashToken,
  safeEqual,
  generateBillAIKey,
};
