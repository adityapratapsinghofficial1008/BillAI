'use strict';

const { Transform } = require('stream');

/**
 * Pass-through Transform that observes Server-Sent Events without altering bytes.
 *
 * LLM providers send one JSON object per `data:` line. This collector parses
 * those objects and ignores keep-alives, `[DONE]`, and non-JSON lines.
 */
function createSseUsageCollector({ onData }) {
  let buffer = '';

  const processLine = (line) => {
    const normalized = line.replace(/\r$/, '').trim();
    if (!normalized.startsWith('data:')) return;

    const payload = normalized.slice(5).trim();
    if (!payload || payload === '[DONE]') return;

    try {
      const parsed = JSON.parse(payload);
      if (parsed && typeof parsed === 'object') onData(parsed);
    } catch (_) {
      // Ignore comments, keep-alives, and malformed provider chunks.
    }
  };

  return new Transform({
    transform(chunk, encoding, callback) {
      buffer += chunk.toString('utf8');

      let newlineIndex;
      while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, newlineIndex);
        buffer = buffer.slice(newlineIndex + 1);
        processLine(line);
      }

      // Preserve every byte for the downstream client.
      this.push(chunk);
      callback();
    },

    flush(callback) {
      if (buffer.trim()) processLine(buffer);
      callback();
    },
  });
}

module.exports = {
  createSseUsageCollector,
};
