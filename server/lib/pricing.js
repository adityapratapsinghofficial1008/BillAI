'use strict';

const db = require('../db');

const CACHE_TTL_MS = 60 * 1000;
const cache = new Map();

function normalizeProvider(provider) {
  return String(provider || '').trim().toLowerCase();
}

function normalizeModel(model) {
  return String(model || '').trim();
}

/**
 * Providers often return slightly more specific model names than the pricing
 * table uses (for example `gpt-4o-2024-08-06` -> `gpt-4o`). Try the exact name
 * first, then a small set of safe aliases.
 */
function modelCandidates(model) {
  const normalized = normalizeModel(model);
  if (!normalized) return [];

  const candidates = new Set([normalized]);

  if (normalized.includes('/')) {
    candidates.add(normalized.split('/').pop());
  }

  const withoutDate = normalized.replace(/-\d{4}-\d{2}-\d{2}$/, '');
  if (withoutDate !== normalized) candidates.add(withoutDate);

  const withoutNumericVersion = normalized.replace(/-\d{3}$/, '');
  if (withoutNumericVersion !== normalized) candidates.add(withoutNumericVersion);

  return [...candidates].filter(Boolean);
}

async function findPrice(provider, model) {
  const normalizedProvider = normalizeProvider(provider);
  const normalizedModel = normalizeModel(model);
  if (!normalizedProvider || !normalizedModel) return null;

  const cacheKey = `${normalizedProvider}:${normalizedModel}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const candidates = modelCandidates(normalizedModel);
  const placeholders = candidates.map((_, index) => `$${index + 2}`).join(', ');

  const result = await db.query(
    `SELECT model, input_price_per_1k, output_price_per_1k
       FROM pricing
      WHERE provider = $1
        AND model IN (${placeholders})`,
    [normalizedProvider, ...candidates]
  );

  const exact = result.rows.find((row) => row.model === normalizedModel);
  const row = exact || result.rows[0] || null;

  const value = row
    ? {
        model: row.model,
        inputPricePer1k: Number(row.input_price_per_1k),
        outputPricePer1k: Number(row.output_price_per_1k),
      }
    : null;

  cache.set(cacheKey, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  return value;
}

async function computeCost({ provider, model, inputTokens = 0, outputTokens = 0 }) {
  const price = await findPrice(provider, model);
  if (!price) return null;

  const inputCost = (Number(inputTokens) || 0) / 1000 * price.inputPricePer1k;
  const outputCost = (Number(outputTokens) || 0) / 1000 * price.outputPricePer1k;

  return Number((inputCost + outputCost).toFixed(8));
}

function invalidatePricingCache() {
  cache.clear();
}

module.exports = {
  computeCost,
  findPrice,
  invalidatePricingCache,
  normalizeProvider,
  normalizeModel,
};
