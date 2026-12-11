'use strict';

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Build the upstream URL from the incoming gateway path.
 * Example: /v1/openai/models?x=1 -> https://api.openai.com/v1/models?x=1
 */
function buildTargetUrl(req, prefix, baseUrl) {
  const originalUrl = req.originalUrl || req.url || '';
  const queryIndex = originalUrl.indexOf('?');
  const path = queryIndex === -1 ? originalUrl : originalUrl.slice(0, queryIndex);
  const query = queryIndex === -1 ? '' : originalUrl.slice(queryIndex);
  const suffix = path.replace(new RegExp(`^${escapeRegExp(prefix)}`), '');
  return `${baseUrl}${suffix}${query}`;
}

function baseHeaders(req) {
  const headers = {
    accept: req.get('accept') || 'application/json',
  };

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    headers['content-type'] = req.get('content-type') || 'application/json';
  }

  return headers;
}

function openAiHeaders(req) {
  const headers = baseHeaders(req);

  const authorization = req.get('authorization');
  if (authorization) {
    headers.authorization = authorization;
  } else {
    const xApiKey = req.get('x-api-key');
    if (xApiKey) headers.authorization = `Bearer ${xApiKey}`;
  }

  const organization = req.get('openai-organization');
  if (organization) headers['openai-organization'] = organization;

  const project = req.get('openai-project');
  if (project) headers['openai-project'] = project;

  const googleApiKey = req.get('x-goog-api-key');
  if (googleApiKey) headers['x-goog-api-key'] = googleApiKey;

  return headers;
}

function extractOpenAiUsage(responseBody) {
  if (!responseBody) {
    return { promptTokens: 0, completionTokens: 0, model: 'unknown' };
  }

  const usage = responseBody.usage || responseBody.x_groq?.usage || {};
  const nativeUsage = responseBody.usage_metadata || {};

  const promptTokens = Number(
    usage.prompt_tokens ??
      usage.input_tokens ??
      nativeUsage.prompt_token_count ??
      0
  ) || 0;

  const completionTokens = Number(
    usage.completion_tokens ??
      usage.output_tokens ??
      nativeUsage.candidates_token_count ??
      0
  ) || 0;

  const model = responseBody.model || responseBody.x_groq?.model || 'unknown';

  return { promptTokens, completionTokens, model };
}

function collectOpenAiStreamUsage(chunk, state) {
  if (!chunk) return;

  if (chunk.model) state.model = chunk.model;

  const usage = chunk.usage || chunk.x_groq?.usage || chunk.usage_metadata;
  if (!usage) return;

  const promptTokens = Number(
    usage.prompt_tokens ??
      usage.input_tokens ??
      usage.prompt_token_count
  );
  const completionTokens = Number(
    usage.completion_tokens ??
      usage.output_tokens ??
      usage.candidates_token_count
  );

  if (Number.isFinite(promptTokens)) state.promptTokens = promptTokens;
  if (Number.isFinite(completionTokens)) state.completionTokens = completionTokens;
  if (Number.isFinite(promptTokens) || Number.isFinite(completionTokens)) {
    state.usageFound = true;
  }
}

function addStreamUsageOption(body) {
  if (!body || body.stream !== true) return body;

  const existing =
    body.stream_options && typeof body.stream_options === 'object'
      ? body.stream_options
      : {};

  return {
    ...body,
    stream_options: {
      ...existing,
      include_usage: true,
    },
  };
}

function noopPrepareBody(body) {
  return body;
}

module.exports = {
  buildTargetUrl,
  baseHeaders,
  openAiHeaders,
  extractOpenAiUsage,
  collectOpenAiStreamUsage,
  addStreamUsageOption,
  noopPrepareBody,
};
