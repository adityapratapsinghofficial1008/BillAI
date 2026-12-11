'use strict';

const { z } = require('./common');

const price = z.preprocess(
  (value) => {
    if (value === null || value === undefined || value === '') return undefined;
    if (typeof value === 'string') return Number(value);
    return value;
  },
  z
    .number({ error: 'Prices must be valid numbers' })
    .finite('Prices must be valid numbers')
    .min(0, 'Prices must be zero or greater')
    .max(10_000, 'Price is unreasonably high')
);

const pricingSchema = z
  .object({
    provider: z
      .string()
      .trim()
      .toLowerCase()
      .min(1, 'Provider is required')
      .max(50, 'Provider is too long')
      .regex(/^[a-z0-9][a-z0-9_-]*$/, 'Provider may only contain letters, numbers, hyphens, and underscores'),
    model: z
      .string()
      .trim()
      .min(1, 'Model is required')
      .max(200, 'Model name is too long'),
    input_price_per_1k: price,
    output_price_per_1k: price,
  })
  .strict();

module.exports = {
  pricingSchema,
};
