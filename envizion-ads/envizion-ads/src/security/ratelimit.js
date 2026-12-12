import { HttpError } from "../util/http.js";
import { sha256Hex } from "./crypto.js";

/** Fixed-window counter in D1. Throws 429 when the limit is exceeded. */
export async function rateLimit(env, key, limit, windowSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - (now % windowSeconds);
  // D1 stores only a one-way digest, never raw IP addresses or email addresses.
  const storageKey = await sha256Hex(String(key));
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN window_start = excluded.window_start THEN count + 1 ELSE 1 END,
       window_start = excluded.window_start
     RETURNING count`
  )
    .bind(storageKey, windowStart)
    .first();
  if (Math.random() < 0.01) {
    await env.DB.prepare("DELETE FROM rate_limits WHERE window_start < ?1").bind(now - 86400).run();
  }
  if (row && row.count > limit) {
    const err = new HttpError(429, "rate_limited", "Too many requests. Please try again later.");
    err.retryAfter = windowStart + windowSeconds - now;
    throw err;
  }
}
