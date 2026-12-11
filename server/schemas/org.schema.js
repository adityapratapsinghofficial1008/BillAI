'use strict';

const { z, displayName } = require('./common');

const orgSchema = z
  .object({
    name: displayName('Organization name'),
  })
  .strict();

const projectSchema = z
  .object({
    name: displayName('Project name'),
  })
  .strict();

const teamSchema = z
  .object({
    name: displayName('Team name'),
  })
  .strict();

module.exports = {
  orgSchema,
  projectSchema,
  teamSchema,
};
