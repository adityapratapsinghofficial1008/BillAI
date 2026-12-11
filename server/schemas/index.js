'use strict';

const common = require('./common');
const auth = require('./auth.schema');
const org = require('./org.schema');
const member = require('./member.schema');
const pricing = require('./pricing.schema');
const dashboard = require('./dashboard.schema');

module.exports = {
  ...common,
  ...auth,
  ...org,
  ...member,
  ...pricing,
  ...dashboard,
};
