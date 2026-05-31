import { NextResponse } from 'next/server';

// ── In-memory cache (TTL = 5 minutes) ──
const cache = new Map();
const CACHE_TTL = 300_000; // 5 minutes in ms

function cacheGet(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiry) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function cacheSet(key, value) {
  cache.set(key, { value, expiry: Date.now() + CACHE_TTL });
}

// ── Simple per-IP rate limiter (10 req/min) ──
const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW = 60_000; // 1 minute
const RATE_LIMIT_MAX = 10;

function isRateLimited(ip) {
  const now = Date.now();
  let record = rateLimitMap.get(ip);

  if (!record || now - record.windowStart > RATE_LIMIT_WINDOW) {
    rateLimitMap.set(ip, { windowStart: now, count: 1 });
    return false;
  }

  record.count++;
  if (record.count > RATE_LIMIT_MAX) return true;
  return false;
}

// ── Helper: compute streak data ──
function computeStreakData(submissions) {
  const daySet = new Set();
  const monthCount = {};
  const dayCount = {};

  for (const s of submissions) {
    const t = s.creationTimeSeconds;
    if (!t) continue;
    const dt = new Date(t * 1000);
    const dayKey = dt.toISOString().slice(0, 10); // "YYYY-MM-DD"
    const monthKey = dayKey.slice(0, 7); // "YYYY-MM"

    daySet.add(dayKey);
    monthCount[monthKey] = (monthCount[monthKey] || 0) + 1;
    dayCount[dayKey] = (dayCount[dayKey] || 0) + 1;
  }

  const sortedDays = [...daySet].sort();
  let maxStreak = 0;
  let streak = 1;

  for (let i = 1; i < sortedDays.length; i++) {
    const prev = new Date(sortedDays[i - 1]);
    const curr = new Date(sortedDays[i]);
    const diffDays = Math.round((curr - prev) / 86_400_000);
    if (diffDays === 1) {
      streak++;
    } else {
      if (streak > maxStreak) maxStreak = streak;
      streak = 1;
    }
  }
  if (streak > maxStreak) maxStreak = streak;
  if (sortedDays.length === 0) maxStreak = 0;

  let bestMonth = "—";
  let bestMonthVal = 0;
  for (const [m, c] of Object.entries(monthCount)) {
    if (c > bestMonthVal) { bestMonthVal = c; bestMonth = m; }
  }

  let bestDay = "—";
  let bestDayVal = 0;
  for (const [d, c] of Object.entries(dayCount)) {
    if (c > bestDayVal) { bestDayVal = c; bestDay = d; }
  }

  return { maxStreak, bestMonth, bestDay };
}

// ── Helper: year stats ──
function getYearStats(year, allRatingChanges, allSubmissions) {
  const contestsInYear = allRatingChanges
    .filter(c => new Date((c.ratingUpdateTimeSeconds || 0) * 1000).getFullYear() === year)
    .sort((a, b) => (a.ratingUpdateTimeSeconds || 0) - (b.ratingUpdateTimeSeconds || 0));

  const subsInYear = allSubmissions
    .filter(s => new Date((s.creationTimeSeconds || 0) * 1000).getFullYear() === year);

  // Rating timeline
  const ratingTimeline = [];
  if (contestsInYear.length > 0) {
    ratingTimeline.push(contestsInYear[0].oldRating || 0);
    for (const c of contestsInYear) {
      ratingTimeline.push(c.newRating || 0);
    }
  }

  const numSubmissions = subsInYear.length;

  // Unique accepted problems
  const acceptedKeys = new Set();
  for (const s of subsInYear) {
    if (s.verdict === "OK" && s.problem) {
      const p = s.problem;
      if (p.contestId != null && p.index != null) {
        acceptedKeys.add(`${p.contestId}-${p.index}`);
      }
    }
  }
  const numAccepted = acceptedKeys.size;

  // Highest rating this year
  let highestRating = null;
  if (contestsInYear.length > 0) {
    highestRating = Math.max(...contestsInYear.map(c => c.newRating || 0));
  }

  // Previous year peak for comparison
  const contestsLastYear = allRatingChanges
    .filter(c => new Date((c.ratingUpdateTimeSeconds || 0) * 1000).getFullYear() === year - 1);
  const lastYearPeak = contestsLastYear.length > 0
    ? Math.max(...contestsLastYear.map(c => c.newRating || 0))
    : 0;

  const peakRatingChange = highestRating !== null ? highestRating - lastYearPeak : null;

  return { year, ratingTimeline, numSubmissions, numAccepted, highestRating, peakRatingChange };
}

// ── Main: compute all wrapped data ──
function computeWrappedData(user, ratingChanges, submissions) {
  const streakData = computeStreakData(submissions);

  const totalSubs = submissions.length;
  const verdictCount = {};
  const hourCount = new Array(24).fill(0);
  const acKeys = new Set();
  const tagCount = {};
  const waTagCount = {};
  let hardestRating = 0;
  let hardestName = "";
  let ratingSum = 0;
  let ratingCount = 0;
  const langCount = {};
  const contestProblemsSolved = {};

  for (const s of submissions) {
    const v = s.verdict;
    if (v) verdictCount[v] = (verdictCount[v] || 0) + 1;

    const t = s.creationTimeSeconds;
    if (t) {
      const dt = new Date(t * 1000);
      hourCount[dt.getHours()]++;
    }

    // Count programming language usage
    const lang = s.programmingLanguage;
    if (lang) {
      langCount[lang] = (langCount[lang] || 0) + 1;
    }

    // Track WA per tag
    if (v === "WRONG_ANSWER" && s.problem) {
      for (const tag of (s.problem.tags || [])) {
        waTagCount[tag] = (waTagCount[tag] || 0) + 1;
      }
    }

    if (v === "OK" && s.problem) {
      const p = s.problem;
      if (p.contestId != null && p.index != null) {
        const key = `${p.contestId}-${p.index}`;
        if (!acKeys.has(key)) {
          acKeys.add(key);
          // Track problems solved per contest
          contestProblemsSolved[p.contestId] = (contestProblemsSolved[p.contestId] || 0) + 1;
          for (const tag of (p.tags || [])) {
            tagCount[tag] = (tagCount[tag] || 0) + 1;
          }
          const r = p.rating || 0;
          if (r > hardestRating) {
            hardestRating = r;
            hardestName = p.name || "";
          }
          if (r > 0) {
            ratingSum += r;
            ratingCount++;
          }
        }
      }
    }
  }

  const acceptedCount = acKeys.size;
  const okCount = verdictCount["OK"] || 0;
  const accRate = totalSubs > 0 ? Math.round((okCount / totalSubs * 100) * 10) / 10 : 0;

  const sortedTags = Object.entries(tagCount).sort((a, b) => b[1] - a[1]);
  const sortedLangs = Object.entries(langCount).sort((a, b) => b[1] - a[1]);
  const sortedWaTags = Object.entries(waTagCount).sort((a, b) => b[1] - a[1]);
  const topTag = sortedTags.length > 0 ? sortedTags[0][0] : "N/A";
  const topTagCount = sortedTags.length > 0 ? `${sortedTags[0][1]} problems` : "0 problems";

  const numContests = ratingChanges.length;
  let bestRank = Infinity;
  let bestGain = 0;
  let worstFall = 0;
  let wins = 0;

  let biggestWinContest = null;
  let bestRankContest = null;

  for (const c of ratingChanges) {
    const rank = c.rank ?? Infinity;
    if (rank < bestRank) {
      bestRank = rank;
      bestRankContest = c;
    }
    const delta = (c.newRating || 0) - (c.oldRating || 0);
    if (delta > bestGain) {
      bestGain = delta;
      biggestWinContest = c;
    }
    if (delta < worstFall) worstFall = delta;
    if (delta > 0) wins++;
  }
  if (bestRank === Infinity) bestRank = 0;

  let avgRank = "N/A";
  let avgRc = 0;
  if (numContests > 0) {
    const limit = Math.min(numContests, 5);
    let rankAccum = 0;
    let rcAccum = 0;
    for (let i = numContests - 1; i >= numContests - limit; i--) {
      rankAccum += ratingChanges[i].rank || 0;
      rcAccum += (ratingChanges[i].newRating || 0) - (ratingChanges[i].oldRating || 0);
    }
    avgRank = Math.round(rankAccum / limit);
    avgRc = Math.round(rcAccum / limit);
  }

  const contestWinRate = numContests > 0 ? Math.round((wins / numContests * 100) * 10) / 10 : 0;
  const avgProblemRating = ratingCount > 0 ? Math.round(ratingSum / ratingCount) : "N/A";

  // Most active hour
  let mostActiveHour = -1;
  let maxHourCount = -1;
  for (let h = 0; h < 24; h++) {
    if (hourCount[h] > maxHourCount) {
      maxHourCount = hourCount[h];
      mostActiveHour = h;
    }
  }

  let hourLabel = "N/A";
  if (totalSubs > 0 && mostActiveHour !== -1) {
    if (mostActiveHour < 6)       hourLabel = `${mostActiveHour}:00 🦉 Night owl`;
    else if (mostActiveHour < 12) hourLabel = `${mostActiveHour}:00 ☀️ Morning`;
    else if (mostActiveHour < 18) hourLabel = `${mostActiveHour}:00 ⚡ Afternoon`;
    else                          hourLabel = `${mostActiveHour}:00 🌙 Evening`;
  }

  // Heatmap: last 365 days
  const today = new Date();
  const startDate = new Date(today);
  startDate.setHours(0, 0, 0, 0);
  startDate.setDate(startDate.getDate() - 364);

  const counts = {};
  let totalSubsInYear = 0;
  for (const s of submissions) {
    const t = s.creationTimeSeconds;
    if (t) {
      const d = new Date(t * 1000);
      if (d >= startDate) {
        const key = d.toISOString().slice(0, 10);
        counts[key] = (counts[key] || 0) + 1;
        totalSubsInYear++;
      }
    }
  }

  // Yearly stats
  const yearlyStats = {};
  const currentYear = today.getFullYear();
  let earliestYear = currentYear;
  let latestYear = currentYear;

  if (submissions.length > 0) {
    const lastSubTime = submissions[submissions.length - 1].creationTimeSeconds;
    if (lastSubTime) {
      earliestYear = new Date(lastSubTime * 1000).getFullYear();
    }
    for (let y = earliestYear; y <= latestYear; y++) {
      yearlyStats[String(y)] = getYearStats(y, ratingChanges, submissions);
    }
  }

  return {
    status: "OK",
    user: {
      handle: user.handle || "",
      avatar: user.avatar || "",
      titlePhoto: user.titlePhoto || "",
      rank: user.rank || "",
      maxRank: user.maxRank || "",
      rating: user.rating || 0,
      maxRating: user.maxRating || 0,
      registrationTimeSeconds: user.registrationTimeSeconds || 0,
    },
    stories: {
      totalSubs,
      accepted: acceptedCount,
      accRate,
      topTag,
      topTagCount,
      tagChart: sortedTags.slice(0, 5),
      // Topic personality: top tags with percentages
      topTagsPct: sortedTags.slice(0, 6).map(([tag, count]) => [
        tag,
        count,
        acceptedCount > 0 ? Math.round((count / acceptedCount) * 100) : 0,
      ]),
      // Rival topics: tags causing most WA
      rivalTags: sortedWaTags.slice(0, 5),
      // Biggest contest win
      biggestWin: biggestWinContest ? {
        contestName: biggestWinContest.contestName || "Unknown Contest",
        rank: biggestWinContest.rank || 0,
        ratingChange: bestGain,
        oldRating: biggestWinContest.oldRating || 0,
        newRating: biggestWinContest.newRating || 0,
        problemsSolved: contestProblemsSolved[biggestWinContest.contestId] || 0,
      } : null,
      streak: streakData.maxStreak,
      activeMonth: streakData.bestMonth,
      activeDay: streakData.bestDay,
      currRating: user.rating || 0,
      peakRating: user.maxRating || 0,
      currRank: user.rank || "Unrated",
      peakRank: user.maxRank || "Unrated",
      totalContests: numContests,
      uniqueSolved: acceptedCount,
      bestRankValue: bestRank,
      bestRankContest: bestRankContest ? bestRankContest.contestName || "" : "",
      hardestSolved: hardestName ? `${hardestName} (${hardestRating})` : null,
    },
    dashboard: {
      bestRank,
      bestGain,
      worstFall,
      noOfContests: numContests,
      acceptanceRate: accRate,
      contestWinRate,
      avgProblemRating,
      mostActiveHour: hourLabel,
      favoriteTag: topTag,
      hardestSolved: hardestName ? `${hardestName} (${hardestRating})` : "N/A",
      avgRank,
      avgRatingChange: `Avg Δ rating: ${avgRc >= 0 ? "+" : ""}${avgRc} per contest`,
      verdictCounts: {
        OK: verdictCount["OK"] || 0,
        WRONG_ANSWER: verdictCount["WRONG_ANSWER"] || 0,
        TIME_LIMIT_EXCEEDED: verdictCount["TIME_LIMIT_EXCEEDED"] || 0,
        RUNTIME_ERROR: verdictCount["RUNTIME_ERROR"] || 0,
      },
    },
    heatmap: { counts, totalSubsInYear },
    yearlyStats,
    earliestYear,
    latestYear,
    languageStats: sortedLangs.slice(0, 8),
  };
}

// ── Route handler ──
export async function GET(request, { params }) {
  const { handle: rawHandle } = await params;
  const handle = (rawHandle || "").trim().toLowerCase();

  if (!handle) {
    return NextResponse.json({ status: "FAILED", comment: "Empty handle" }, { status: 400 });
  }

  // Rate limiting
  const ip = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown";
  if (isRateLimited(ip)) {
    return NextResponse.json(
      { status: "FAILED", comment: "Too many requests. Please wait a minute." },
      { status: 429 }
    );
  }

  // Check cache
  const cached = cacheGet(handle);
  if (cached) {
    return NextResponse.json(cached);
  }

  try {
    // Fetch all three endpoints from Codeforces in parallel
    const [infoRes, ratingRes, statusRes] = await Promise.all([
      fetch(`https://codeforces.com/api/user.info?handles=${handle}`, { signal: AbortSignal.timeout(20_000) }),
      fetch(`https://codeforces.com/api/user.rating?handle=${handle}`, { signal: AbortSignal.timeout(20_000) }),
      fetch(`https://codeforces.com/api/user.status?handle=${handle}`, { signal: AbortSignal.timeout(20_000) }),
    ]);

    // Handle user not found
    if (infoRes.status === 400) {
      return NextResponse.json(
        { status: "FAILED", comment: `Handle '${handle}' not found on Codeforces` },
        { status: 404 }
      );
    }

    if (!infoRes.ok || !ratingRes.ok || !statusRes.ok) {
      return NextResponse.json(
        { status: "FAILED", comment: "Failed to fetch from Codeforces API" },
        { status: 502 }
      );
    }

    const [infoData, ratingData, statusData] = await Promise.all([
      infoRes.json(),
      ratingRes.json(),
      statusRes.json(),
    ]);

    if (infoData.status === "FAILED") {
      return NextResponse.json(
        { status: "FAILED", comment: `Handle '${handle}' not found on Codeforces` },
        { status: 404 }
      );
    }
    if (ratingData.status === "FAILED" || statusData.status === "FAILED") {
      return NextResponse.json(
        { status: "FAILED", comment: "Codeforces API returned failed status" },
        { status: 502 }
      );
    }

    const user = infoData.result[0];
    const ratingChanges = ratingData.result;
    const submissions = statusData.result;

    const result = computeWrappedData(user, ratingChanges, submissions);
    cacheSet(handle, result);

    return NextResponse.json(result);

  } catch (error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      return NextResponse.json(
        { status: "FAILED", comment: "Request to Codeforces timed out" },
        { status: 504 }
      );
    }
    console.error("API error:", error);
    return NextResponse.json(
      { status: "FAILED", comment: "Internal server error" },
      { status: 500 }
    );
  }
}
