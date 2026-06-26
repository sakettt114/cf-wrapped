// ── Codeforces API client with retry + exponential backoff ──

const MAX_RETRIES = 3;
const BASE_DELAY_MS = 500; // 500ms → 1s → 2s
const REQUEST_TIMEOUT_MS = 20_000; // 20 seconds

/**
 * Custom error class for Codeforces API errors.
 * Carries an HTTP status code for the route handler to use.
 */
export class CfApiError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = "CfApiError";
    this.statusCode = statusCode;
  }
}

/**
 * Fetch a URL with automatic retry on transient failures.
 * Retries on: HTTP 503, 429, network errors, and timeouts.
 * Uses exponential backoff: 500ms → 1000ms → 2000ms.
 */
async function fetchWithRetry(url, options = {}, attempt = 1) {
  try {
    const response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    // Retry on transient HTTP errors from Codeforces
    if ((response.status === 503 || response.status === 429) && attempt < MAX_RETRIES) {
      const delay = BASE_DELAY_MS * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delay));
      return fetchWithRetry(url, options, attempt + 1);
    }

    return response;
  } catch (error) {
    // Retry on network errors and timeouts
    if (attempt < MAX_RETRIES && (error.name === "TypeError" || error.name === "TimeoutError" || error.name === "AbortError")) {
      const delay = BASE_DELAY_MS * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delay));
      return fetchWithRetry(url, options, attempt + 1);
    }
    throw error;
  }
}

/**
 * Fetch all Codeforces data for a given handle.
 * Returns { user, ratingChanges, submissions } on success.
 * Throws CfApiError with appropriate status codes on failure.
 */
export async function fetchCodeforcesData(handle) {
  let infoRes, ratingRes, statusRes;

  try {
    [infoRes, ratingRes, statusRes] = await Promise.all([
      fetchWithRetry(`https://codeforces.com/api/user.info?handles=${handle}`),
      fetchWithRetry(`https://codeforces.com/api/user.rating?handle=${handle}`),
      fetchWithRetry(`https://codeforces.com/api/user.status?handle=${handle}`),
    ]);
  } catch (error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      throw new CfApiError("Request to Codeforces timed out after retries", 504);
    }
    throw new CfApiError("Failed to connect to Codeforces API", 502);
  }

  // Handle user not found (CF returns 400 for invalid handles)
  if (infoRes.status === 400) {
    throw new CfApiError(`Handle '${handle}' not found on Codeforces`, 404);
  }

  if (!infoRes.ok || !ratingRes.ok || !statusRes.ok) {
    throw new CfApiError("Codeforces API returned an error after retries", 502);
  }

  const [infoData, ratingData, statusData] = await Promise.all([
    infoRes.json(),
    ratingRes.json(),
    statusRes.json(),
  ]);

  if (infoData.status === "FAILED") {
    throw new CfApiError(`Handle '${handle}' not found on Codeforces`, 404);
  }
  if (ratingData.status === "FAILED" || statusData.status === "FAILED") {
    throw new CfApiError("Codeforces API returned failed status", 502);
  }

  return {
    user: infoData.result[0],
    ratingChanges: ratingData.result,
    submissions: statusData.result,
  };
}
