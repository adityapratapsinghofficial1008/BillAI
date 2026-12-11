'use strict';

const express = require('express');

const db = require('../db');
const asyncHandler = require('../lib/asyncHandler');
const { ApiError } = require('../lib/errors');
const { invalidatePricingCache } = require('../lib/pricing');
const { authMiddleware } = require('../middleware/auth');
const { validateBody } = require('../middleware/validate');
const { pricingSchema } = require('../schemas');

const router = express.Router();

router.use(authMiddleware);

// GET /api/pricing
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const result = await db.query(
      `SELECT provider, model, input_price_per_1k, output_price_per_1k, updated_at
         FROM pricing
        ORDER BY provider ASC, model ASC`
    );

    res.json(result.rows);
  })
);

// POST /api/pricing
router.post(
  '/',
  validateBody(pricingSchema),
  asyncHandler(async (req, res) => {
    const { provider, model, input_price_per_1k, output_price_per_1k } = req.body;

    const result = await db.query(
      `INSERT INTO pricing
         (provider, model, input_price_per_1k, output_price_per_1k, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (provider, model) DO UPDATE
         SET input_price_per_1k = EXCLUDED.input_price_per_1k,
             output_price_per_1k = EXCLUDED.output_price_per_1k,
             updated_at = NOW()
       RETURNING *`,
      [provider, model, input_price_per_1k, output_price_per_1k]
    );

    invalidatePricingCache();
    res.json(result.rows[0]);
  })
);

// POST /api/pricing/backfill
router.post(
  '/backfill',
  asyncHandler(async (req, res) => {
    const result = await db.query(
      `UPDATE usage_logs u
          SET cost_usd = ROUND(
                ((u.input_tokens::numeric / 1000) * p.input_price_per_1k) +
                ((u.output_tokens::numeric / 1000) * p.output_price_per_1k),
                8
              )
         FROM pricing p
        WHERE u.provider = p.provider
          AND u.model = p.model
          AND u.cost_usd IS NULL
          AND u.team_id IN (
                SELECT t.id
                  FROM teams t
                  JOIN projects pr ON t.project_id = pr.id
                  JOIN organizations o ON pr.org_id = o.id
                 WHERE o.owner_user_id = $1
              )
        RETURNING u.id`,
      [req.user.id]
    );

    res.json({
      updated: result.rowCount,
      message: `Backfilled cost for ${result.rowCount} log(s)`,
    });
  })
);

// DELETE /api/pricing/:provider/:model
// Uses a wildcard so model names containing "/" work without URL-encoding surprises.
router.delete(
  '/:provider/*',
  asyncHandler(async (req, res) => {
    const provider = String(req.params.provider || '').trim().toLowerCase();
    const model = String(req.params[0] || '').trim();

    if (!provider || !model) {
      throw new ApiError(400, 'Provider and model are required');
    }

    const result = await db.query(
      `DELETE FROM pricing
        WHERE provider = $1
          AND model = $2
        RETURNING *`,
      [provider, model]
    );

    if (result.rows.length === 0) {
      throw new ApiError(404, 'Pricing entry not found');
    }

    invalidatePricingCache();
    res.json({ message: 'Pricing entry deleted successfully' });
  })
);

module.exports = router;
