'use strict';

const env = require('../lib/env');
const {
  buildTargetUrl,
  openAiHeaders,
  extractOpenAiUsage,
  collectOpenAiStreamUsage,
  addStreamUsageOption,
} = require('./common');

const FORWARD_BASE_URL = env.OPENAI_BASE_URL;

module.exports = {
  provider: 'openai',
  forwardBaseUrl: FORWARD_BASE_URL,
  buildTargetUrl: (req) => buildTargetUrl(req, '/v1/openai', FORWARD_BASE_URL),
  buildHeaders: openAiHeaders,
  prepareRequestBody: addStreamUsageOption,
  extractUsage: extractOpenAiUsage,
  collectStreamUsage: collectOpenAiStreamUsage,
};
