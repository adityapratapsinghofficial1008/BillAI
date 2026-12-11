'use strict';

const env = require('../lib/env');
const { buildTargetUrl, baseHeaders, noopPrepareBody } = require('./common');

const FORWARD_BASE_URL = env.ANTHROPIC_BASE_URL;
const DEFAULT_ANTHROPIC_VERSION = env.ANTHROPIC_VERSION;

function buildHeaders(req) {
  const headers = baseHeaders(req);

  const rawAuthorization = req.get('authorization') || '';
  const apiKey =
    req.get('x-api-key') ||
    rawAuthorization.replace(/^Bearer\s+/i, '').trim();

  if (apiKey) headers['x-api-key'] = apiKey;

  headers['anthropic-version'] = req.get('anthropic-version') || DEFAULT_ANTHROPIC_VERSION;

  const beta = req.get('anthropic-beta');
  if (beta) headers['anthropic-beta'] = beta;

  return headers;
}

function extractUsage(responseBody) {
  if (!responseBody) {
    return { promptTokens: 0, completionTokens: 0, model: 'unknown' };
  }

  const usage = responseBody.usage || {};

  return {
    promptTokens: Number(usage.input_tokens) || 0,
    completionTokens: Number(usage.output_tokens) || 0,
    model: responseBody.model || 'unknown',
  };
}

function collectStreamUsage(chunk, state) {
  if (!chunk) return;

  if (chunk.type === 'message_start' && chunk.message) {
    if (chunk.message.model) state.model = chunk.message.model;

    const usage = chunk.message.usage || {};
    if (Number.isFinite(Number(usage.input_tokens))) {
      state.promptTokens = Number(usage.input_tokens);
      state.usageFound = true;
    }
    if (Number.isFinite(Number(usage.output_tokens))) {
      state.completionTokens = Number(usage.output_tokens);
      state.usageFound = true;
    }
    return;
  }

  if (chunk.type === 'message_delta' && chunk.usage) {
    if (Number.isFinite(Number(chunk.usage.output_tokens))) {
      state.completionTokens = Number(chunk.usage.output_tokens);
      state.usageFound = true;
    }
    if (Number.isFinite(Number(chunk.usage.input_tokens))) {
      state.promptTokens = Number(chunk.usage.input_tokens);
      state.usageFound = true;
    }
    return;
  }

  if (chunk.type === 'message' && chunk.usage) {
    const usage = chunk.usage;
    if (Number.isFinite(Number(usage.input_tokens))) {
      state.promptTokens = Number(usage.input_tokens);
      state.usageFound = true;
    }
    if (Number.isFinite(Number(usage.output_tokens))) {
      state.completionTokens = Number(usage.output_tokens);
      state.usageFound = true;
    }
    if (chunk.model) state.model = chunk.model;
  }
}

module.exports = {
  provider: 'anthropic',
  forwardBaseUrl: FORWARD_BASE_URL,
  anthropicVersion: DEFAULT_ANTHROPIC_VERSION,
  buildTargetUrl: (req) => buildTargetUrl(req, '/v1/anthropic', FORWARD_BASE_URL),
  buildHeaders,
  prepareRequestBody: noopPrepareBody,
  extractUsage,
  collectStreamUsage,
};
