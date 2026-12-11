'use strict';

const express = require('express');
const crypto = require('crypto');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

const { resolveBillAIKey, checkMonthlyBudget, logUsage } = require('../db/queries');
const asyncHandler = require('../lib/asyncHandler');
const { createSseUsageCollector } = require('../lib/sse');
const { gatewayLimiter } = require('../middleware/rateLimit');

const groqAdapter = require('../adapters/groq');
const openaiAdapter = require('../adapters/openai');
const anthropicAdapter = require('../adapters/anthropic');
const geminiAdapter = require('../adapters/gemini');

const router = express.Router();

const adapters = {
  groq: groqAdapter,
  openai: openaiAdapter,
  anthropic: anthropicAdapter,
  gemini: geminiAdapter,
};

function sendGatewayError(res, statusCode, message, extra = {}) {
  return res.status(statusCode).json({ error: { message, ...extra } });
}

function extractRequestModel(body) {
  if (!body || typeof body !== 'object') return 'unknown';
  return typeof body.model === 'string' && body.model.trim() ? body.model.trim() : 'unknown';
}

/**
 * Records usage metadata without ever throwing. Failures are logged and
 * swallowed so analytics can never break a proxied request.
 */
async function recordUsage({
  adapter,
  member,
  model,
  inputTokens,
  outputTokens,
  latencyMs,
  statusCode,
  streamed,
  requestId,
}) {
  try {
    await logUsage({
      provider: adapter.provider,
      model: model || 'unknown',
      teamId: member.team_id,
      teamMemberId: member.team_member_id,
      inputTokens,
      outputTokens,
      latencyMs,
      statusCode,
      streamed,
      requestId,
    });
  } catch (error) {
    console.error('[gateway] Usage logging failed:', error.message);
  }
}

/**
 * Generic gateway proxy.
 *
 * Supported paths (all methods; the official SDKs mostly use POST):
 *   /v1/groq/*        -> https://api.groq.com/openai/v1/*
 *   /v1/openai/*      -> https://api.openai.com/v1/*
 *   /v1/anthropic/*   -> https://api.anthropic.com/v1/*
 *   /v1/gemini/*      -> https://generativelanguage.googleapis.com/v1beta/openai/*
 *
 * Both regular JSON responses and Server-Sent Event streams are supported.
 * The upstream bytes are forwarded unchanged; usage is observed in parallel.
 */
router.all('/v1/:provider/*', gatewayLimiter, asyncHandler(async (req, res) => {
  const providerName = String(req.params.provider || '').toLowerCase();
  const adapter = adapters[providerName];

  if (!adapter) {
    return sendGatewayError(
      res,
      404,
      `Unknown provider "${providerName}". Use one of: ${Object.keys(adapters).join(', ')}.`
    );
  }

  const billaiKey = String(req.get('x-billai-key') || '').trim();
  if (!billaiKey) {
    return sendGatewayError(res, 401, 'Missing X-BillAI-Key header');
  }

  let member;
  try {
    const resolved = await resolveBillAIKey(billaiKey);
    if (resolved.notFound || !resolved.teamMember) {
      return sendGatewayError(res, 401, 'Invalid X-BillAI-Key');
    }
    member = resolved.teamMember;
  } catch (error) {
    console.error('[gateway] Database error resolving BillAI key:', error.message);
    return sendGatewayError(res, 500, 'Internal server error authenticating key');
  }

  if (member.is_revoked) {
    return sendGatewayError(
      res,
      401,
      'This API key has been revoked by your organization admin.'
    );
  }

  const budgetCheck = await checkMonthlyBudget(member);
  if (budgetCheck.exceeded) {
    return sendGatewayError(res, 403, 'Monthly AI budget exceeded for this employee.', {
      budget_usd: budgetCheck.budgetUsd,
      spent_usd: budgetCheck.spentUsd,
    });
  }

  const requestId = crypto.randomUUID();
  const requestModel = extractRequestModel(req.body);
  const startedAt = Date.now();

  const hasBody = !['GET', 'HEAD'].includes(req.method) && req.body !== undefined;
  const preparedBody = hasBody ? adapter.prepareRequestBody(req.body) : undefined;

  let targetUrl;
  try {
    targetUrl = adapter.buildTargetUrl(req);
  } catch (error) {
    console.error('[gateway] Failed to build upstream URL:', error.message);
    return sendGatewayError(res, 400, 'Unable to build the upstream provider URL');
  }

  const controller = new AbortController();
  const abortUpstream = () => {
    if (!res.writableEnded) controller.abort();
  };
  res.on('close', abortUpstream);

  let upstream;
  try {
    upstream = await fetch(targetUrl, {
      method: req.method,
      headers: adapter.buildHeaders(req),
      body: hasBody ? JSON.stringify(preparedBody) : undefined,
      signal: controller.signal,
      redirect: 'manual',
    });
  } catch (error) {
    res.off('close', abortUpstream);
    if (error.name === 'AbortError') {
      // Client disconnected before the provider answered.
      return undefined;
    }
    console.error(
      `[gateway] Failed to reach ${adapter.provider} upstream: ${error.message}`
    );
    return sendGatewayError(
      res,
      502,
      'Failed to communicate with AI provider',
      { details: error.message }
    );
  }

  const statusCode = upstream.status;
  const contentType = upstream.headers.get('content-type') || 'application/json';
  const isEventStream = contentType.toLowerCase().includes('text/event-stream');

  res.status(statusCode);
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-BillAI-Request-Id', requestId);

  if (isEventStream) {
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
  }

  if (!isEventStream) {
    let responseText = '';
    try {
      responseText = await upstream.text();
    } catch (error) {
      res.off('close', abortUpstream);
      if (error.name === 'AbortError') return undefined;
      console.error(`[gateway] Failed to read ${adapter.provider} response:`, error.message);
      if (!res.headersSent) {
        return sendGatewayError(res, 502, 'Failed to read AI provider response');
      }
      return res.destroy();
    }

    res.send(responseText);

    let usage = { promptTokens: 0, completionTokens: 0, model: requestModel };
    try {
      const parsed = JSON.parse(responseText);
      const extracted = adapter.extractUsage(parsed);
      usage = {
        promptTokens: extracted.promptTokens || 0,
        completionTokens: extracted.completionTokens || 0,
        model:
          extracted.model && extracted.model !== 'unknown'
            ? extracted.model
            : requestModel,
      };
    } catch (_) {
      // Non-JSON provider responses still get a metadata-only log entry.
    }

    res.off('close', abortUpstream);

    await recordUsage({
      adapter,
      member,
      model: usage.model,
      inputTokens: usage.promptTokens,
      outputTokens: usage.completionTokens,
      latencyMs: Date.now() - startedAt,
      statusCode,
      streamed: false,
      requestId,
    });

    return undefined;
  }

  // -------------------------------------------------------------------------
  // Streaming response (Server-Sent Events)
  // -------------------------------------------------------------------------
  if (!upstream.body) {
    res.end();
    res.off('close', abortUpstream);
    await recordUsage({
      adapter,
      member,
      model: requestModel,
      inputTokens: 0,
      outputTokens: 0,
      latencyMs: Date.now() - startedAt,
      statusCode,
      streamed: true,
      requestId,
    });
    return undefined;
  }

  const streamState = {
    promptTokens: 0,
    completionTokens: 0,
    model: requestModel,
    usageFound: false,
  };

  const collector = createSseUsageCollector({
    onData: (chunk) => {
      try {
        adapter.collectStreamUsage(chunk, streamState);
      } catch (error) {
        // A malformed chunk must never interrupt the client stream.
        console.warn(`[gateway] Could not read ${adapter.provider} stream chunk:`, error.message);
      }
    },
  });

  // The adapter has already injected stream_options for OpenAI-compatible
  // providers, so the final SSE chunk should include token usage.

  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  try {
    await pipeline(Readable.fromWeb(upstream.body), collector, res);
  } catch (error) {
    if (error.name !== 'AbortError' && error.code !== 'ERR_STREAM_PREMATURE_CLOSE') {
      console.warn(`[gateway] Stream for ${adapter.provider} ended early: ${error.message}`);
    }
    if (!res.writableEnded) res.destroy();
  } finally {
    res.off('close', abortUpstream);
  }

  await recordUsage({
    adapter,
    member,
    model: streamState.model || requestModel,
    inputTokens: streamState.promptTokens,
    outputTokens: streamState.completionTokens,
    latencyMs: Date.now() - startedAt,
    statusCode,
    streamed: true,
    requestId,
  });

  return undefined;
}));

module.exports = router;
