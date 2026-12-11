'use strict';

const express = require('express');

const db = require('../db');
const asyncHandler = require('../lib/asyncHandler');
const { ApiError } = require('../lib/errors');
const { authMiddleware } = require('../middleware/auth');
const { validateQuery } = require('../middleware/validate');
const { dashboardQuerySchema } = require('../schemas');

const router = express.Router();

router.use(authMiddleware);

async function buildScope(req) {
  const query = req.validatedQuery || {};
  const orgId = query.org_id;
  const projectId = query.project_id;

  if (projectId) {
    const result = await db.query(
      `SELECT p.id, p.org_id
         FROM projects p
         JOIN organizations o ON p.org_id = o.id
        WHERE p.id = $1
          AND o.owner_user_id = $2`,
      [projectId, req.user.id]
    );

    const project = result.rows[0];
    if (!project) throw new ApiError(403, 'Project not found or access denied');

    if (orgId && project.org_id !== orgId) {
      throw new ApiError(403, 'Project does not belong to the specified organization');
    }

    return { type: 'project', params: [project.id] };
  }

  if (orgId) {
    const result = await db.query(
      `SELECT id
         FROM organizations
        WHERE id = $1
          AND owner_user_id = $2`,
      [orgId, req.user.id]
    );

    if (result.rows.length === 0) {
      throw new ApiError(403, 'Organization not found or access denied');
    }

    return { type: 'org', params: [orgId] };
  }

  return { type: 'user', params: [req.user.id] };
}

function usageWhere(scope) {
  if (scope.type === 'project') {
    return 'u.team_id IN (SELECT id FROM teams WHERE project_id = $1)';
  }

  if (scope.type === 'org') {
    return `u.team_id IN (
      SELECT t.id
        FROM teams t
        JOIN projects p ON t.project_id = p.id
       WHERE p.org_id = $1
    )`;
  }

  return `u.team_id IN (
    SELECT t.id
      FROM teams t
      JOIN projects p ON t.project_id = p.id
      JOIN organizations o ON p.org_id = o.id
     WHERE o.owner_user_id = $1
  )`;
}

function teamWhere(scope) {
  if (scope.type === 'project') {
    return 't.project_id = $1';
  }

  if (scope.type === 'org') {
    return 't.project_id IN (SELECT id FROM projects WHERE org_id = $1)';
  }

  return `t.project_id IN (
    SELECT p.id
      FROM projects p
      JOIN organizations o ON p.org_id = o.id
     WHERE o.owner_user_id = $1
  )`;
}

function memberWhere(scope) {
  if (scope.type === 'project') {
    return 'tm.team_id IN (SELECT id FROM teams WHERE project_id = $1)';
  }

  if (scope.type === 'org') {
    return `tm.team_id IN (
      SELECT t.id
        FROM teams t
        JOIN projects p ON t.project_id = p.id
       WHERE p.org_id = $1
    )`;
  }

  return `tm.team_id IN (
    SELECT t.id
      FROM teams t
      JOIN projects p ON t.project_id = p.id
      JOIN organizations o ON p.org_id = o.id
     WHERE o.owner_user_id = $1
  )`;
}

// GET /api/dashboard/summary
router.get(
  '/summary',
  validateQuery(dashboardQuerySchema),
  asyncHandler(async (req, res) => {
    const scope = await buildScope(req);

    const result = await db.query(
      `SELECT
         COALESCE(SUM(
           CASE
             WHEN u.created_at >= date_trunc('month', NOW())
             THEN COALESCE(u.cost_usd, 0)
             ELSE 0
           END
         ), 0) AS total_spend_this_month,
         COALESCE(SUM(u.input_tokens), 0) AS total_input_tokens,
         COALESCE(SUM(u.output_tokens), 0) AS total_output_tokens,
         COUNT(CASE WHEN u.cost_usd IS NULL AND (u.input_tokens > 0 OR u.output_tokens > 0) THEN 1 END) AS missing_pricing_count,
         COUNT(*) AS total_requests
       FROM usage_logs u
       WHERE ${usageWhere(scope)}`,
      scope.params
    );

    const row = result.rows[0] || {};
    const inputTokens = Number.parseInt(row.total_input_tokens, 10) || 0;
    const outputTokens = Number.parseInt(row.total_output_tokens, 10) || 0;

    res.json({
      total_spend_this_month: Number.parseFloat(row.total_spend_this_month) || 0,
      total_input_tokens: inputTokens,
      total_output_tokens: outputTokens,
      total_tokens: inputTokens + outputTokens,
      missing_pricing_count: Number.parseInt(row.missing_pricing_count, 10) || 0,
      total_requests: Number.parseInt(row.total_requests, 10) || 0,
    });
  })
);

// GET /api/dashboard/by-team
router.get(
  '/by-team',
  validateQuery(dashboardQuerySchema),
  asyncHandler(async (req, res) => {
    const scope = await buildScope(req);

    const result = await db.query(
      `SELECT
         t.id AS team_id,
         t.name AS team_name,
         COALESCE(SUM(u.cost_usd), 0) AS total_spend,
         COALESCE(SUM(u.input_tokens), 0) AS total_input_tokens,
         COALESCE(SUM(u.output_tokens), 0) AS total_output_tokens,
         COUNT(u.id)::int AS request_count
       FROM teams t
       LEFT JOIN usage_logs u ON t.id = u.team_id
       WHERE ${teamWhere(scope)}
       GROUP BY t.id, t.name
       ORDER BY total_spend DESC`,
      scope.params
    );

    res.json(
      result.rows.map((row) => {
        const inputTokens = Number.parseInt(row.total_input_tokens, 10) || 0;
        const outputTokens = Number.parseInt(row.total_output_tokens, 10) || 0;

        return {
          team_id: row.team_id,
          team_name: row.team_name,
          total_spend: Number.parseFloat(row.total_spend) || 0,
          total_input_tokens: inputTokens,
          total_output_tokens: outputTokens,
          total_tokens: inputTokens + outputTokens,
          request_count: Number.parseInt(row.request_count, 10) || 0,
        };
      })
    );
  })
);

// GET /api/dashboard/by-member
router.get(
  '/by-member',
  validateQuery(dashboardQuerySchema),
  asyncHandler(async (req, res) => {
    const scope = await buildScope(req);

    const result = await db.query(
      `SELECT
         tm.id AS member_id,
         tm.email AS member_email,
         tm.invite_status,
         t.name AS team_name,
         COALESCE(SUM(u.cost_usd), 0) AS total_spend,
         COALESCE(SUM(u.input_tokens), 0) AS total_input_tokens,
         COALESCE(SUM(u.output_tokens), 0) AS total_output_tokens,
         COUNT(u.id)::int AS request_count
       FROM team_members tm
       JOIN teams t ON tm.team_id = t.id
       LEFT JOIN usage_logs u ON tm.id = u.team_member_id
       WHERE ${memberWhere(scope)}
       GROUP BY tm.id, tm.email, tm.invite_status, t.name
       ORDER BY total_spend DESC`,
      scope.params
    );

    res.json(
      result.rows.map((row) => {
        const inputTokens = Number.parseInt(row.total_input_tokens, 10) || 0;
        const outputTokens = Number.parseInt(row.total_output_tokens, 10) || 0;

        return {
          member_id: row.member_id,
          member_email: row.member_email,
          invite_status: row.invite_status,
          team_name: row.team_name,
          total_spend: Number.parseFloat(row.total_spend) || 0,
          total_input_tokens: inputTokens,
          total_output_tokens: outputTokens,
          total_tokens: inputTokens + outputTokens,
          request_count: Number.parseInt(row.request_count, 10) || 0,
        };
      })
    );
  })
);

// GET /api/dashboard/logs
router.get(
  '/logs',
  validateQuery(dashboardQuerySchema),
  asyncHandler(async (req, res) => {
    const scope = await buildScope(req);
    const limit = req.validatedQuery.limit || 500;
    const offset = req.validatedQuery.offset || 0;

    const result = await db.query(
      `SELECT
         u.id,
         u.created_at,
         t.name AS team_name,
         tm.email AS member_email,
         u.provider,
         u.model,
         u.input_tokens,
         u.output_tokens,
         u.cost_usd,
         u.latency_ms,
         u.status_code,
         u.streamed,
         u.request_id
       FROM usage_logs u
       LEFT JOIN teams t ON u.team_id = t.id
       LEFT JOIN team_members tm ON u.team_member_id = tm.id
       WHERE ${usageWhere(scope)}
       ORDER BY u.created_at DESC
       LIMIT $2 OFFSET $3`,
      [...scope.params, limit, offset]
    );

    res.json(
      result.rows.map((row) => ({
        ...row,
        team_name: row.team_name || 'Unassigned',
        member_email: row.member_email || 'System / Legacy',
        cost_usd: row.cost_usd === null ? null : Number.parseFloat(row.cost_usd),
      }))
    );
  })
);

// GET /api/dashboard/by-provider
router.get(
  '/by-provider',
  validateQuery(dashboardQuerySchema),
  asyncHandler(async (req, res) => {
    const scope = await buildScope(req);

    const result = await db.query(
      `SELECT
         u.provider,
         COALESCE(SUM(u.cost_usd), 0) AS total_spend,
         COALESCE(SUM(u.input_tokens), 0) AS total_input_tokens,
         COALESCE(SUM(u.output_tokens), 0) AS total_output_tokens,
         COUNT(u.id)::int AS request_count
       FROM usage_logs u
       WHERE ${usageWhere(scope)}
       GROUP BY u.provider
       ORDER BY total_spend DESC`,
      scope.params
    );

    res.json(
      result.rows.map((row) => ({
        provider: row.provider,
        total_spend: Number.parseFloat(row.total_spend) || 0,
        total_input_tokens: Number.parseInt(row.total_input_tokens, 10) || 0,
        total_output_tokens: Number.parseInt(row.total_output_tokens, 10) || 0,
        request_count: Number.parseInt(row.request_count, 10) || 0,
      }))
    );
  })
);

module.exports = router;
