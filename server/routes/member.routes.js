'use strict';

const express = require('express');

const db = require('../db');
const env = require('../lib/env');
const asyncHandler = require('../lib/asyncHandler');
const { ApiError } = require('../lib/errors');
const { generateToken, hashToken, generateBillAIKey } = require('../lib/tokens');
const { sendInviteEmail } = require('../lib/mailer');
const { authMiddleware } = require('../middleware/auth');
const { validateBody, validateUuidParams } = require('../middleware/validate');
const { getOwnedTeam, getOwnedTeamMember } = require('../db/queries');
const { budgetSchema, bulkInviteSchema, email } = require('../schemas');

const router = express.Router();
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Public: employee accepts an invitation
// ---------------------------------------------------------------------------

// GET /api/team-members/accept?token=...
router.get(
  '/team-members/accept',
  asyncHandler(async (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!token) throw new ApiError(400, 'Invite token is required');

    const result = await db.query(
      `SELECT
         tm.id,
         tm.email,
         tm.billai_key,
         tm.invite_status,
         tm.is_revoked,
         tm.invite_token_expires,
         t.name AS team_name,
         p.name AS project_name,
         o.name AS org_name
       FROM team_members tm
       JOIN teams t ON tm.team_id = t.id
       JOIN projects p ON t.project_id = p.id
       JOIN organizations o ON p.org_id = o.id
       WHERE tm.invite_token_hash = $1
       LIMIT 1`,
      [hashToken(token)]
    );

    const member = result.rows[0];
    if (!member) throw new ApiError(400, 'Invalid or expired invite token');

    if (!member.invite_token_expires || new Date(member.invite_token_expires).getTime() < Date.now()) {
      throw new ApiError(400, 'Invalid or expired invite token');
    }

    if (member.is_revoked) {
      throw new ApiError(403, 'This invitation has been revoked. Contact your administrator.');
    }

    if (member.invite_status !== 'active') {
      await db.query(
        `UPDATE team_members
            SET invite_status = 'active'
          WHERE id = $1`,
        [member.id]
      );
    }

    res.json({
      message: 'Invitation accepted successfully. Your account is now active.',
      email: member.email,
      team_name: member.team_name,
      project_name: member.project_name,
      org_name: member.org_name,
      billai_key: member.billai_key,
    });
  })
);

// Everything below is admin-only.
router.use(authMiddleware);

// ---------------------------------------------------------------------------
// Team member administration
// ---------------------------------------------------------------------------

// DELETE /api/team-members/:memberId
router.delete(
  '/team-members/:memberId',
  validateUuidParams('memberId'),
  asyncHandler(async (req, res) => {
    const member = await getOwnedTeamMember(req.params.memberId, req.user.id);
    if (!member) throw new ApiError(404, 'Team member not found or access denied');

    await db.query('DELETE FROM team_members WHERE id = $1', [member.id]);
    res.json({ message: 'Team member removed successfully' });
  })
);

// PUT /api/team-members/:memberId/revoke
router.put(
  '/team-members/:memberId/revoke',
  validateUuidParams('memberId'),
  asyncHandler(async (req, res) => {
    const member = await getOwnedTeamMember(req.params.memberId, req.user.id);
    if (!member) throw new ApiError(404, 'Team member not found or access denied');

    const result = await db.query(
      `UPDATE team_members
          SET is_revoked = TRUE,
              revoked_at = NOW()
        WHERE id = $1
        RETURNING id, email, invite_status, is_revoked, revoked_at, monthly_budget_usd, created_at`,
      [member.id]
    );

    res.json({ message: 'API key revoked successfully', member: result.rows[0] });
  })
);

// PUT /api/team-members/:memberId/unrevoke
router.put(
  '/team-members/:memberId/unrevoke',
  validateUuidParams('memberId'),
  asyncHandler(async (req, res) => {
    const member = await getOwnedTeamMember(req.params.memberId, req.user.id);
    if (!member) throw new ApiError(404, 'Team member not found or access denied');

    const result = await db.query(
      `UPDATE team_members
          SET is_revoked = FALSE,
              revoked_at = NULL
        WHERE id = $1
        RETURNING id, email, invite_status, is_revoked, revoked_at, monthly_budget_usd, created_at`,
      [member.id]
    );

    res.json({ message: 'API key reinstated successfully', member: result.rows[0] });
  })
);

// PUT /api/team-members/:memberId/budget
router.put(
  '/team-members/:memberId/budget',
  validateUuidParams('memberId'),
  validateBody(budgetSchema),
  asyncHandler(async (req, res) => {
    const member = await getOwnedTeamMember(req.params.memberId, req.user.id);
    if (!member) throw new ApiError(404, 'Team member not found or access denied');

    const budgetValue = req.body.monthly_budget_usd;

    const result = await db.query(
      `UPDATE team_members
          SET monthly_budget_usd = $1
        WHERE id = $2
        RETURNING id, email, invite_status, is_revoked, revoked_at, monthly_budget_usd, created_at`,
      [budgetValue, member.id]
    );

    const action =
      budgetValue === null ? 'cleared' : `set to $${Number(budgetValue).toFixed(2)}`;

    res.json({ message: `Monthly budget ${action} successfully`, member: result.rows[0] });
  })
);

// POST /api/team-members/:memberId/regenerate-key
router.post(
  '/team-members/:memberId/regenerate-key',
  validateUuidParams('memberId'),
  asyncHandler(async (req, res) => {
    const member = await getOwnedTeamMember(req.params.memberId, req.user.id);
    if (!member) throw new ApiError(404, 'Team member not found or access denied');

    const result = await db.query(
      `UPDATE team_members
          SET billai_key = $1
        WHERE id = $2
        RETURNING id, team_id, email, billai_key, invite_status, is_revoked,
                  revoked_at, monthly_budget_usd, created_at`,
      [generateBillAIKey(), member.id]
    );

    res.json({ message: 'API key regenerated successfully', member: result.rows[0] });
  })
);

// ---------------------------------------------------------------------------
// Bulk invitations
// ---------------------------------------------------------------------------

// POST /api/teams/:teamId/members/bulk
router.post(
  '/teams/:teamId/members/bulk',
  validateUuidParams('teamId'),
  validateBody(bulkInviteSchema),
  asyncHandler(async (req, res) => {
    const team = await getOwnedTeam(req.params.teamId, req.user.id);
    if (!team) throw new ApiError(404, 'Team not found or access denied');

    const existingResult = await db.query(
      'SELECT lower(email) AS email FROM team_members WHERE team_id = $1',
      [team.id]
    );
    const existingEmails = new Set(existingResult.rows.map((row) => row.email));

    const results = [];
    let succeeded = 0;
    let failed = 0;

    for (const candidate of req.body.emails) {
      const parsed = email.safeParse(candidate);
      if (!parsed.success) {
        failed += 1;
        results.push({
          email: candidate,
          status: 'failed',
          reason: parsed.error.issues[0]?.message || 'Invalid email format',
        });
        continue;
      }

      const cleanEmail = parsed.data;

      if (existingEmails.has(cleanEmail)) {
        failed += 1;
        results.push({
          email: cleanEmail,
          status: 'failed',
          reason: 'Already invited to this team',
        });
        continue;
      }

      const billaiKey = generateBillAIKey();
      const inviteToken = generateToken();
      const inviteExpires = new Date(Date.now() + INVITE_TTL_MS);

      try {
        const memberResult = await db.query(
          `INSERT INTO team_members
             (team_id, email, billai_key, invite_status, invite_token_hash, invite_token_expires)
           VALUES ($1, $2, $3, 'pending', $4, $5)
           RETURNING id, team_id, email, billai_key, invite_status, created_at`,
          [team.id, cleanEmail, billaiKey, hashToken(inviteToken), inviteExpires]
        );

        existingEmails.add(cleanEmail);
        succeeded += 1;

        const mail = await sendInviteEmail({
          to: cleanEmail,
          billaiKey,
          inviteToken,
          teamName: team.name,
          projectName: team.project_name,
          orgName: team.organization_name,
        });

        const result = {
          email: cleanEmail,
          status: 'invited',
          inviteUrl: mail.inviteUrl,
          emailSent: mail.success,
          member: memberResult.rows[0],
        };

        if (!env.isProduction && !mail.success) {
          result.emailError = mail.error;
        }

        results.push(result);
      } catch (error) {
        if (error.code === '23505') {
          failed += 1;
          results.push({
            email: cleanEmail,
            status: 'failed',
            reason: 'Already invited to this team',
          });
          continue;
        }

        console.error('[members] Failed to create invitation:', error.message);
        failed += 1;
        results.push({
          email: cleanEmail,
          status: 'failed',
          reason: 'Failed to create invitation',
        });
      }
    }

    res.json({
      total: req.body.emails.length,
      succeeded,
      failed,
      results,
    });
  })
);

// ---------------------------------------------------------------------------
// List members
// ---------------------------------------------------------------------------

// GET /api/teams/:teamId/members
router.get(
  '/teams/:teamId/members',
  validateUuidParams('teamId'),
  asyncHandler(async (req, res) => {
    const team = await getOwnedTeam(req.params.teamId, req.user.id);
    if (!team) throw new ApiError(404, 'Team not found or access denied');

    const result = await db.query(
      `SELECT
         tm.id,
         tm.team_id,
         tm.email,
         tm.billai_key,
         tm.invite_status,
         tm.created_at,
         tm.is_revoked,
         tm.revoked_at,
         tm.monthly_budget_usd,
         COALESCE(
           (SELECT SUM(COALESCE(ul.cost_usd, 0))
              FROM usage_logs ul
             WHERE ul.team_member_id = tm.id
               AND ul.created_at >= date_trunc('month', NOW())),
           0
         ) AS current_month_spend
       FROM team_members tm
       WHERE tm.team_id = $1
       ORDER BY tm.created_at DESC`,
      [team.id]
    );

    res.json(result.rows);
  })
);

module.exports = router;
