'use strict';

const { z } = require('./common');

const nullableBudget = z.preprocess(
  (value) => {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value === 'string') return Number(value);
    return value;
  },
  z
    .number()
    .finite('Monthly budget must be a valid number')
    .min(0, 'Monthly budget must be zero or greater')
    .max(1_000_000, 'Monthly budget is too large')
    .nullable()
);

const budgetSchema = z
  .object({
    monthly_budget_usd: nullableBudget,
  })
  .strict();

const bulkInviteSchema = z
  .object({
    emails: z.union([
      z.array(z.string()),
      z.string(),
    ]),
  })
  .strict()
  .transform(({ emails }) => {
    const list = Array.isArray(emails) ? emails : emails.split(/[\n,;]+/);
    const normalized = list.map((value) => value.trim().toLowerCase()).filter(Boolean);
    return { emails: [...new Set(normalized)] };
  })
  .refine(({ emails }) => emails.length > 0, {
    message: 'At least one employee email is required',
  });

module.exports = {
  budgetSchema,
  bulkInviteSchema,
};
