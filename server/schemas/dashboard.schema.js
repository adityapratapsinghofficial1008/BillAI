'use strict';

const { z, uuid } = require('./common');

const dashboardQuerySchema = z
  .object({
    org_id: uuid.optional(),
    project_id: uuid.optional(),
    limit: z.coerce.number().int().min(1).max(1000).optional(),
    offset: z.coerce.number().int().min(0).max(100000).optional(),
  })
  .strict();

module.exports = {
  dashboardQuerySchema,
};
