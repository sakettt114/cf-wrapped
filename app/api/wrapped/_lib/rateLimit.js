// ── In-memory rate limiter with periodic cleanup ──
// Best-effort on serverless (works well on warm instances).

const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute
const RATE_LIMIT_MAX = 10;
const CLEANUP_INTERVAL_MS = 60_000; // Purge stale entries every 60s

// Periodic cleanup to prevent memory leaks on long-running instances
let cleanupTimer = null;
function ensureCleanupRunning() {
  if (cleanupTimer) return;
  cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [ip, record] of rateLimitMap) {
      if (now - record.windowStart > RATE_LIMIT_WINDOW_MS) {
        rateLimitMap.delete(ip);
      }
    }
    // Stop the timer if the map is empty (no active users)
    if (rateLimitMap.size === 0) {
      clearInterval(cleanupTimer);
      cleanupTimer = null;
    }
  }, CLEANUP_INTERVAL_MS);
  // Don't let the cleanup timer keep the process alive
  if (cleanupTimer.unref) cleanupTimer.unref();
}

/**
 * Check if an IP is rate limited.
 * Returns an object with:
 * - limited: boolean — whether the request should be rejected
 * - remaining: number — requests remaining in the current window
 * - resetAt: number — Unix timestamp (seconds) when the window resets
 */
export function checkRateLimit(ip) {
  ensureCleanupRunning();

  const now = Date.now();
  let record = rateLimitMap.get(ip);

  // Start a new window if none exists or the old one expired
  if (!record || now - record.windowStart > RATE_LIMIT_WINDOW_MS) {
    record = { windowStart: now, count: 1 };
    rateLimitMap.set(ip, record);
    return {
      limited: false,
      remaining: RATE_LIMIT_MAX - 1,
      resetAt: Math.ceil((now + RATE_LIMIT_WINDOW_MS) / 1000),
    };
  }

  record.count++;
  const remaining = Math.max(0, RATE_LIMIT_MAX - record.count);
  const resetAt = Math.ceil((record.windowStart + RATE_LIMIT_WINDOW_MS) / 1000);

  return {
    limited: record.count > RATE_LIMIT_MAX,
    remaining,
    resetAt,
  };
}

/** The configured max requests per window (for response headers). */
export const RATE_LIMIT_HEADER_MAX = RATE_LIMIT_MAX;
