'use strict';

const express = require('express');

const db = require('../db');
const asyncHandler = require('../lib/asyncHandler');
const { ApiError } = require('../lib/errors');
const { authMiddleware } = require('../middleware/auth');
const { validateBody, validateUuidParams } = require('../middleware/validate');
const { getOwnedOrg, getOwnedProject, getOwnedTeam } = require('../db/queries');
const { orgSchema, projectSchema, teamSchema } = require('../schemas');

const router = express.Router();

router.use(authMiddleware);

// ---------------------------------------------------------------------------
// Organizations
// ---------------------------------------------------------------------------

// POST /api/organizations
router.post(
  '/organizations',
  validateBody(orgSchema),
  asyncHandler(async (req, res) => {
    const result = await db.query(
      `INSERT INTO organizations (name, owner_user_id)
       VALUES ($1, $2)
       RETURNING *`,
      [req.body.name, req.user.id]
    );

    res.status(201).json(result.rows[0]);
  })
);

// GET /api/organizations
router.get(
  '/organizations',
  asyncHandler(async (req, res) => {
    const result = await db.query(
      `SELECT o.*,
              (SELECT COUNT(*)::int FROM projects p WHERE p.org_id = o.id) AS project_count,
              (SELECT COUNT(*)::int
                 FROM teams t
                 JOIN projects p ON t.project_id = p.id
                WHERE p.org_id = o.id) AS team_count
         FROM organizations o
        WHERE o.owner_user_id = $1
        ORDER BY o.created_at DESC`,
      [req.user.id]
    );

    res.json(result.rows);
  })
);

// PATCH /api/organizations/:orgId
router.patch(
  '/organizations/:orgId',
  validateUuidParams('orgId'),
  validateBody(orgSchema),
  asyncHandler(async (req, res) => {
    const org = await getOwnedOrg(req.params.orgId, req.user.id);
    if (!org) throw new ApiError(404, 'Organization not found or access denied');

    const result = await db.query(
      `UPDATE organizations
          SET name = $1
        WHERE id = $2
        RETURNING *`,
      [req.body.name, org.id]
    );

    res.json(result.rows[0]);
  })
);

// DELETE /api/organizations/:orgId
router.delete(
  '/organizations/:orgId',
  validateUuidParams('orgId'),
  asyncHandler(async (req, res) => {
    const org = await getOwnedOrg(req.params.orgId, req.user.id);
    if (!org) throw new ApiError(404, 'Organization not found or access denied');

    await db.query('DELETE FROM organizations WHERE id = $1', [org.id]);
    res.json({ message: 'Organization deleted successfully' });
  })
);

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

// POST /api/organizations/:orgId/projects
router.post(
  '/organizations/:orgId/projects',
  validateUuidParams('orgId'),
  validateBody(projectSchema),
  asyncHandler(async (req, res) => {
    const org = await getOwnedOrg(req.params.orgId, req.user.id);
    if (!org) throw new ApiError(404, 'Organization not found or access denied');

    const result = await db.query(
      `INSERT INTO projects (org_id, name)
       VALUES ($1, $2)
       RETURNING *`,
      [org.id, req.body.name]
    );

    res.status(201).json(result.rows[0]);
  })
);

// GET /api/organizations/:orgId/projects
router.get(
  '/organizations/:orgId/projects',
  validateUuidParams('orgId'),
  asyncHandler(async (req, res) => {
    const org = await getOwnedOrg(req.params.orgId, req.user.id);
    if (!org) throw new ApiError(404, 'Organization not found or access denied');

    const result = await db.query(
      `SELECT p.*,
              (SELECT COUNT(*)::int FROM teams t WHERE t.project_id = p.id) AS team_count
         FROM projects p
        WHERE p.org_id = $1
        ORDER BY p.created_at DESC`,
      [org.id]
    );

    res.json(result.rows);
  })
);

// PATCH /api/projects/:projectId
router.patch(
  '/projects/:projectId',
  validateUuidParams('projectId'),
  validateBody(projectSchema),
  asyncHandler(async (req, res) => {
    const project = await getOwnedProject(req.params.projectId, req.user.id);
    if (!project) throw new ApiError(404, 'Project not found or access denied');

    const result = await db.query(
      `UPDATE projects
          SET name = $1
        WHERE id = $2
        RETURNING *`,
      [req.body.name, project.id]
    );

    res.json(result.rows[0]);
  })
);

// DELETE /api/projects/:projectId
router.delete(
  '/projects/:projectId',
  validateUuidParams('projectId'),
  asyncHandler(async (req, res) => {
    const project = await getOwnedProject(req.params.projectId, req.user.id);
    if (!project) throw new ApiError(404, 'Project not found or access denied');

    await db.query('DELETE FROM projects WHERE id = $1', [project.id]);
    res.json({ message: 'Project deleted successfully' });
  })
);

// ---------------------------------------------------------------------------
// Teams
// ---------------------------------------------------------------------------

// POST /api/projects/:projectId/teams
router.post(
  '/projects/:projectId/teams',
  validateUuidParams('projectId'),
  validateBody(teamSchema),
  asyncHandler(async (req, res) => {
    const project = await getOwnedProject(req.params.projectId, req.user.id);
    if (!project) throw new ApiError(404, 'Project not found or access denied');

    const result = await db.query(
      `INSERT INTO teams (project_id, name)
       VALUES ($1, $2)
       RETURNING *`,
      [project.id, req.body.name]
    );

    res.status(201).json(result.rows[0]);
  })
);

// GET /api/projects/:projectId/teams
router.get(
  '/projects/:projectId/teams',
  validateUuidParams('projectId'),
  asyncHandler(async (req, res) => {
    const project = await getOwnedProject(req.params.projectId, req.user.id);
    if (!project) throw new ApiError(404, 'Project not found or access denied');

    const result = await db.query(
      `SELECT t.*,
              (SELECT COUNT(*)::int FROM team_members tm WHERE tm.team_id = t.id) AS member_count
         FROM teams t
        WHERE t.project_id = $1
        ORDER BY t.created_at DESC`,
      [project.id]
    );

    res.json(result.rows);
  })
);

// PATCH /api/teams/:teamId
router.patch(
  '/teams/:teamId',
  validateUuidParams('teamId'),
  validateBody(teamSchema),
  asyncHandler(async (req, res) => {
    const team = await getOwnedTeam(req.params.teamId, req.user.id);
    if (!team) throw new ApiError(404, 'Team not found or access denied');

    const result = await db.query(
      `UPDATE teams
          SET name = $1
        WHERE id = $2
        RETURNING *`,
      [req.body.name, team.id]
    );

    res.json(result.rows[0]);
  })
);

// DELETE /api/teams/:teamId
router.delete(
  '/teams/:teamId',
  validateUuidParams('teamId'),
  asyncHandler(async (req, res) => {
    const team = await getOwnedTeam(req.params.teamId, req.user.id);
    if (!team) throw new ApiError(404, 'Team not found or access denied');

    await db.query('DELETE FROM teams WHERE id = $1', [team.id]);
    res.json({ message: 'Team deleted successfully' });
  })
);

module.exports = router;
