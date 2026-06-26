import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { fetchCodeforcesData, CfApiError } from "../_lib/cfApi.js";
import { computeWrappedData } from "../_lib/computeStats.js";
import { checkRateLimit, RATE_LIMIT_HEADER_MAX } from "../_lib/rateLimit.js";

// ── Validate handle format ──
const HANDLE_REGEX = /^[a-zA-Z0-9._-]{1,24}$/;

// ── CORS headers applied to every response ──
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

// ── Handle preflight requests ──
export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * Fetch + compute wrapped data for a handle.
 * This function is wrapped by unstable_cache to persist results
 * across serverless invocations with a 5-minute TTL.
 */
async function getWrappedForHandle(handle) {
  const { user, ratingChanges, submissions } = await fetchCodeforcesData(handle);
  return computeWrappedData(user, ratingChanges, submissions);
}

// ── Helper: build a JSON response with standard headers ──
function jsonResponse(body, status, rateLimitInfo) {
  const headers = {
    ...CORS_HEADERS,
    "Content-Type": "application/json",
    "X-RateLimit-Limit": String(RATE_LIMIT_HEADER_MAX),
    "X-RateLimit-Remaining": String(rateLimitInfo.remaining),
    "X-RateLimit-Reset": String(rateLimitInfo.resetAt),
  };

  // Add Cache-Control for successful responses
  if (status === 200) {
    headers["Cache-Control"] = "public, s-maxage=300, stale-while-revalidate=60";
  }

  return new Response(JSON.stringify(body), { status, headers });
}

// ── Route handler ──
export async function GET(request, { params }) {
  const { handle: rawHandle } = await params;
  const handle = (rawHandle || "").trim().toLowerCase();

  // Validate: empty handle
  if (!handle) {
    return NextResponse.json(
      { status: "FAILED", comment: "Empty handle" },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  // Validate: handle format
  if (!HANDLE_REGEX.test(handle)) {
    return NextResponse.json(
      { status: "FAILED", comment: "Invalid handle format. Use only letters, numbers, dots, hyphens, and underscores (max 24 chars)." },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  // Rate limiting
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")
    || "unknown";
  const rateLimitInfo = checkRateLimit(ip);

  if (rateLimitInfo.limited) {
    return jsonResponse(
      { status: "FAILED", comment: "Too many requests. Please wait a minute." },
      429,
      rateLimitInfo
    );
  }

  try {
    // Use unstable_cache for persistent caching across serverless invocations.
    // Keyed by handle, revalidates every 300 seconds (5 minutes).
    const getCachedWrapped = unstable_cache(
      () => getWrappedForHandle(handle),
      [`cf-wrapped-${handle}`],
      { revalidate: 300 }
    );

    const result = await getCachedWrapped();
    return jsonResponse(result, 200, rateLimitInfo);

  } catch (error) {
    // Handle typed CfApiError from our API client
    if (error instanceof CfApiError) {
      return jsonResponse(
        { status: "FAILED", comment: error.message },
        error.statusCode,
        rateLimitInfo
      );
    }

    // Unexpected errors
    console.error("API error:", error);
    return jsonResponse(
      { status: "FAILED", comment: "Internal server error" },
      500,
      rateLimitInfo
    );
  }
}
