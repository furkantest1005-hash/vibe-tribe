// In-memory token bucket. One bucket per principal (API key, OAuth client or IP).
import { HttpError } from './http.mjs';

const buckets = new Map();

export function rateLimit(key, { capacity = 60, refillPerSec = 1 } = {}) {
  const t = Date.now() / 1000;
  let b = buckets.get(key);
  if (!b) { b = { tokens: capacity, at: t }; buckets.set(key, b); }
  b.tokens = Math.min(capacity, b.tokens + (t - b.at) * refillPerSec);
  b.at = t;
  if (b.tokens < 1) {
    const retry = Math.ceil((1 - b.tokens) / refillPerSec);
    throw new HttpError(429, 'rate_limited', `Too many requests. Retry in ${retry}s.`, { retry_after: retry });
  }
  b.tokens -= 1;
  return Math.floor(b.tokens);
}

export function _resetRateLimits() { buckets.clear(); }
