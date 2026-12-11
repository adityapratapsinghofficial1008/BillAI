const configuredApiBase = (import.meta.env.VITE_API_BASE_URL || '').trim();

/**
 * Backend origin configured through VITE_API_BASE_URL.
 * Empty string keeps requests relative (useful when Vite proxies /api to the
 * backend in local development).
 */
export const API_BASE_URL = configuredApiBase.replace(/\/+$/, '');

const configuredGatewayBase = (import.meta.env.VITE_GATEWAY_URL || '').trim();

/**
 * Gateway base. Defaults to `${API_BASE_URL}/v1`, which exposes:
 * /groq/chat/completions, /openai/chat/completions, /anthropic/messages, ...
 */
export const GATEWAY_BASE_URL = (
  configuredGatewayBase || `${API_BASE_URL}/v1`
).replace(/\/+$/, '');

export function apiUrl(path = '') {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

export function apiFetch(path, options) {
  return fetch(apiUrl(path), options);
}

export function gatewayUrl(path) {
  if (!path) {
    throw new Error('gatewayUrl(path) requires an explicit gateway path.');
  }
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const base = /^https?:\/\//i.test(GATEWAY_BASE_URL)
    ? GATEWAY_BASE_URL
    : `${window.location.origin}${GATEWAY_BASE_URL}`;
  return `${base}${normalized}`;
}
