'use strict';

const db = require('./index');
const { computeCost } = require('../lib/pricing');

function toInt(value, fallback = 0) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Resolve an employee gateway key to its member + team + project + organization.
 * Returns `{ teamMember }` or `{ teamMember: null, notFound: true }`.
 */
async function resolveBillAIKey(billaiKey) {
  const result = await db.query(
    `SELECT
       tm.id AS team_member_id,
       tm.team_id,
       tm.email,
       tm.invite_status,
       tm.is_revoked,
       tm.revoked_at,
       tm.monthly_budget_usd,
       t.name AS team_name,
       t.project_id,
       p.name AS project_name,
       p.org_id,
       o.name AS org_name,
       o.owner_user_id
     FROM team_members tm
     JOIN teams t ON tm.team_id = t.id
     JOIN projects p ON t.project_id = p.id
     JOIN organizations o ON p.org_id = o.id
     WHERE tm.billai_key = $1
     LIMIT 1`,
    [billaiKey]
  );

  if (result.rows.length === 0) {
    return { teamMember: null, notFound: true };
  }

  return { teamMember: result.rows[0] };
}

/**
 * Checks a member's monthly budget. Database errors fail open so an outage in
 * the analytics path never takes down the gateway.
 */
async function checkMonthlyBudget(teamMember) {
  if (!teamMember || teamMember.monthly_budget_usd === null || teamMember.monthly_budget_usd === undefined) {
    return { exceeded: false };
  }

  const budgetUsd = Number.parseFloat(teamMember.monthly_budget_usd);
  if (!Number.isFinite(budgetUsd)) return { exceeded: false };

  try {
    const result = await db.query(
      `SELECT COALESCE(SUM(COALESCE(cost_usd, 0)), 0) AS monthly_spend
         FROM usage_logs
        WHERE team_member_id = $1
          AND created_at >= date_trunc('month', NOW())`,
      [teamMember.team_member_id]
    );

    const spentUsd = Number.parseFloat(result.rows[0]?.monthly_spend) || 0;

    if (spentUsd >= budgetUsd) {
      return { exceeded: true, budgetUsd, spentUsd };
    }

    return { exceeded: false, budgetUsd, spentUsd };
  } catch (error) {
    console.warn(
      `[budget] Failed to check spend for member ${teamMember.team_member_id}: ${error.message}`
    );
    return { exceeded: false, queryFailed: true };
  }
}

/**
 * Fail-open metadata logging. This function never throws.
 */
async function logUsage({
  provider,
  model,
  teamId,
  teamMemberId,
  inputTokens = 0,
  outputTokens = 0,
  latencyMs = 0,
  statusCode,
  streamed = false,
  requestId = null,
}) {
  const safeModel = String(model || 'unknown').trim() || 'unknown';
  const safeInputTokens = Math.max(0, toInt(inputTokens, 0));
  const safeOutputTokens = Math.max(0, toInt(outputTokens, 0));
  const safeLatency = Math.max(0, toInt(latencyMs, 0));

  let costUsd = null;
  try {
    costUsd = await computeCost({
      provider,
      model: safeModel,
      inputTokens: safeInputTokens,
      outputTokens: safeOutputTokens,
    });
  } catch (error) {
    console.warn(`[usage] Price lookup failed for ${provider}/${safeModel}: ${error.message}`);
  }

  try {
    const result = await db.query(
      `INSERT INTO usage_logs
         (team_id, team_member_id, provider, model, input_tokens, output_tokens,
          cost_usd, latency_ms, status_code, streamed, request_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id`,
      [
        teamId,
        teamMemberId || null,
        provider,
        safeModel,
        safeInputTokens,
        safeOutputTokens,
        costUsd,
        safeLatency,
        toInt(statusCode, 500),
        Boolean(streamed),
        requestId || null,
      ]
    );

    if (teamMemberId && statusCode >= 200 && statusCode < 300) {
      await db.query(
        `UPDATE team_members
            SET invite_status = 'active'
          WHERE id = $1
            AND invite_status = 'pending'`,
        [teamMemberId]
      );
    }

    return { id: result.rows[0]?.id, costUsd };
  } catch (error) {
    // Fail-open guarantee: usage analytics must not break the proxied request.
    console.error('[usage] Failed to persist usage metadata:', error.message);
    return null;
  }
}

async function getOwnedOrg(orgId, userId) {
  const result = await db.query(
    `SELECT *
       FROM organizations
      WHERE id = $1
        AND owner_user_id = $2`,
    [orgId, userId]
  );
  return result.rows[0] || null;
}

async function getOwnedProject(projectId, userId) {
  const result = await db.query(
    `SELECT p.*, o.name AS organization_name
       FROM projects p
       JOIN organizations o ON p.org_id = o.id
      WHERE p.id = $1
        AND o.owner_user_id = $2`,
    [projectId, userId]
  );
  return result.rows[0] || null;
}

async function getOwnedTeam(teamId, userId) {
  const result = await db.query(
    `SELECT t.*, p.name AS project_name, p.org_id, o.name AS organization_name
       FROM teams t
       JOIN projects p ON t.project_id = p.id
       JOIN organizations o ON p.org_id = o.id
      WHERE t.id = $1
        AND o.owner_user_id = $2`,
    [teamId, userId]
  );
  return result.rows[0] || null;
}

async function getOwnedTeamMember(memberId, userId) {
  const result = await db.query(
    `SELECT tm.*, t.name AS team_name, p.name AS project_name, p.org_id,
            o.name AS organization_name
       FROM team_members tm
       JOIN teams t ON tm.team_id = t.id
       JOIN projects p ON t.project_id = p.id
       JOIN organizations o ON p.org_id = o.id
      WHERE tm.id = $1
        AND o.owner_user_id = $2`,
    [memberId, userId]
  );
  return result.rows[0] || null;
}

async function verifyMemberOwnership(memberId, userId) {
  return Boolean(await getOwnedTeamMember(memberId, userId));
}

module.exports = {
  resolveBillAIKey,
  checkMonthlyBudget,
  logUsage,
  getOwnedOrg,
  getOwnedProject,
  getOwnedTeam,
  getOwnedTeamMember,
  verifyMemberOwnership,
};
