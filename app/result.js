// ── Global state ──────────────────────────────────────────────
let allSubmissions  = [];
let allRatingChanges = [];
let yearlyStats     = {};

// ── Toast notification ────────────────────────────────────────
function showToast(msg, duration = 4000) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), duration);
}

// ── Loading state ─────────────────────────────────────────────
function setLoading(on) {
  document.getElementById("loading-overlay").classList.toggle("visible", on);
}

// ── Animated number counter ───────────────────────────────────
function animateCounter(el, target, prefix = "", suffix = "") {
  if (isNaN(target)) { el.textContent = prefix + target + suffix; return; }
  const duration = 800;
  const start    = performance.now();
  const from     = 0;
  function step(now) {
    const progress = Math.min((now - start) / duration, 1);
    const eased    = 1 - Math.pow(1 - progress, 3); // ease-out cubic
    el.textContent = prefix + Math.round(from + (target - from) * eased) + suffix;
    if (progress < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

// ── Canvas sparkline ──────────────────────────────────────────
function drawSparkline(data) {
  const canvas = document.getElementById("rating-chart");
  const empty  = document.getElementById("sparkline-empty");

  if (!data || data.length < 2) {
    canvas.style.display = "none";
    empty.style.display  = "flex";
    return;
  }

  canvas.style.display = "block";
  empty.style.display  = "none";

  // Size canvas to its CSS layout dimensions
  canvas.width  = canvas.offsetWidth  || 600;
  canvas.height = canvas.offsetHeight || 120;

  const ctx  = canvas.getContext("2d");
  const W    = canvas.width;
  const H    = canvas.height;
  const PAD  = { top: 10, bottom: 10, left: 6, right: 6 };

  const min  = Math.min(...data);
  const max  = Math.max(...data);
  const range = max - min || 1;

  // Map data → pixel coords
  const pts = data.map((v, i) => ({
    x: PAD.left  + (i / (data.length - 1)) * (W - PAD.left - PAD.right),
    y: PAD.top   + (1 - (v - min) / range)  * (H - PAD.top  - PAD.bottom),
  }));

  ctx.clearRect(0, 0, W, H);

  // Gradient fill
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0,   "rgba(255,255,255,0.2)");
  grad.addColorStop(1,   "rgba(255,255,255,0)");

  ctx.beginPath();
  ctx.moveTo(pts[0].x, H);
  ctx.lineTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    const cp = { x: (pts[i - 1].x + pts[i].x) / 2, y: pts[i - 1].y };
    ctx.bezierCurveTo(cp.x, cp.y, cp.x, pts[i].y, pts[i].x, pts[i].y);
  }
  ctx.lineTo(pts[pts.length - 1].x, H);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Line
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    const cp = { x: (pts[i - 1].x + pts[i].x) / 2, y: pts[i - 1].y };
    ctx.bezierCurveTo(cp.x, cp.y, cp.x, pts[i].y, pts[i].x, pts[i].y);
  }
  const lineGrad = ctx.createLinearGradient(0, 0, W, 0);
  lineGrad.addColorStop(0, "#ffffff");
  lineGrad.addColorStop(1, "#a3a3a3");
  ctx.strokeStyle = lineGrad;
  ctx.lineWidth   = 2.5;
  ctx.lineJoin    = "round";
  ctx.stroke();

  // Dots
  pts.forEach((p, i) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle   = i === pts.length - 1 ? "#ffffff" : "rgba(255,255,255,0.6)";
    ctx.strokeStyle = "#000000";
    ctx.lineWidth   = 1.5;
    ctx.fill();
    ctx.stroke();
  });
}

// ── Heatmap logic ──────────────────────────────────────────────
function drawHeatmap(submissions) {
  const container = document.getElementById("heatmap");
  if (!container) return;
  container.innerHTML = "";

  const today = new Date();
  today.setHours(23, 59, 59, 999);
  
  const days = 365;
  const startDate = new Date(today);
  startDate.setDate(today.getDate() - days + 1);

  const counts = {};
  let totalSubsInYear = 0;
  for (const s of submissions) {
    const d = new Date(s.creationTimeSeconds * 1000);
    if (d >= startDate) {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      counts[key] = (counts[key] || 0) + 1;
      totalSubsInYear++;
    }
  }

  const totalEl = document.getElementById("heatmap-total-subs");
  if (totalEl) {
    totalEl.textContent = `${totalSubsInYear} submissions`;
  }

  const startDayOfWeek = startDate.getDay(); // 0 = Sunday
  
  for (let i = 0; i < startDayOfWeek; i++) {
    const emptyCell = document.createElement("div");
    emptyCell.style.visibility = "hidden";
    container.appendChild(emptyCell);
  }

  const curr = new Date(startDate);
  for (let i = 0; i < days; i++) {
    const key = `${curr.getFullYear()}-${String(curr.getMonth() + 1).padStart(2, '0')}-${String(curr.getDate()).padStart(2, '0')}`;
    const count = counts[key] || 0;
    
    let level = 0;
    if (count > 0 && count <= 2) level = 1;
    else if (count >= 3 && count <= 5) level = 2;
    else if (count >= 6 && count <= 9) level = 3;
    else if (count >= 10) level = 4;

    const cell = document.createElement("div");
    cell.className = "heatmap-cell";
    cell.dataset.level = level;
    cell.title = `${count} submissions on ${key}`;

    container.appendChild(cell);

    curr.setDate(curr.getDate() + 1);
  }
}

// ── Rank → CSS class ──────────────────────────────────────────
function rankClass(rank = "") {
  return "rank-" + rank.toLowerCase().replace(/\s+/g, "-");
}

// ── Populate year tab strip ───────────────────────────────────
function buildYearTabs(earliest, current) {
  const container = document.getElementById("year-tabs");
  container.innerHTML = "";
  for (let y = current; y >= earliest; y--) {
    const btn = document.createElement("button");
    btn.className   = "year-tab" + (y === current ? " active" : "");
    btn.textContent = y;
    btn.dataset.year = y;
    btn.addEventListener("click", () => {
      document.querySelectorAll(".year-tab").forEach(t => t.classList.remove("active"));
      btn.classList.add("active");
      displayYearStats(y);
    });
    container.appendChild(btn);
  }
}

// ── Display year stats ────────────────────────────────────────
function displayYearStats(year) {
  const stats = yearlyStats[year];
  if (!stats) return;

  // Re-trigger card animations
  document.querySelectorAll("#year-stats-grid .stat-card").forEach(c => {
    c.style.animation = "none";
    c.offsetHeight;    // reflow
    c.style.animation = "";
  });

  const subs = document.getElementById("year-num-submissions");
  const acc  = document.getElementById("year-num-accepted");
  const peak = document.getElementById("year-highest-rating");
  const diff = document.getElementById("year-peak-change");

  animateCounter(subs, stats.numSubmissions);
  animateCounter(acc,  stats.numAccepted);

  if (stats.highestRating !== null) {
    animateCounter(peak, stats.highestRating);
  } else {
    peak.textContent = "—";
  }

  if (stats.peakRatingChange !== null) {
    const sign = stats.peakRatingChange >= 0 ? "+" : "";
    diff.textContent  = sign + stats.peakRatingChange;
    diff.className    = "card-value " + (stats.peakRatingChange >= 0 ? "positive" : "negative");
  } else {
    diff.textContent = "N/A";
    diff.className   = "card-value";
  }

  // Redraw sparkline after a small delay so canvas has layout dimensions
  setTimeout(() => drawSparkline(stats.ratingTimeline), 50);
}

// ── Per-year stats ────────────────────────────────────────────
function getYearStats(year) {
  const contestsInYear = allRatingChanges
    .filter(c => new Date(c.ratingUpdateTimeSeconds * 1000).getFullYear() === year)
    .sort((a, b) => a.ratingUpdateTimeSeconds - b.ratingUpdateTimeSeconds);

  const subsInYear = allSubmissions.filter(s =>
    new Date(s.creationTimeSeconds * 1000).getFullYear() === year
  );

  let ratingTimeline = [];
  if (contestsInYear.length > 0) {
    ratingTimeline.push(contestsInYear[0].oldRating);
    for (const c of contestsInYear) ratingTimeline.push(c.newRating);
  }

  const numSubmissions = subsInYear.length;

  const acceptedKeys = new Set();
  for (const s of subsInYear) {
    if (s.verdict === "OK") {
      acceptedKeys.add(`${s.problem.contestId}-${s.problem.index}`);
    }
  }
  const numAccepted = acceptedKeys.size;

  const highestRating = contestsInYear.length > 0
    ? Math.max(...contestsInYear.map(c => c.newRating))
    : null;

  const contestsLastYear = allRatingChanges.filter(c =>
    new Date(c.ratingUpdateTimeSeconds * 1000).getFullYear() === year - 1
  );
  const lastYearPeak = contestsLastYear.length > 0
    ? Math.max(...contestsLastYear.map(c => c.newRating))
    : 0;
  const peakRatingChange = highestRating !== null ? highestRating - lastYearPeak : null;

  return { year, ratingTimeline, numSubmissions, numAccepted, highestRating, peakRatingChange };
}

// ── Main fetch & render ───────────────────────────────────────
document.addEventListener("DOMContentLoaded", async () => {
  const urlParams = new URLSearchParams(window.location.search);
  const handle = urlParams.get('handle');
  
  if (!handle) {
    window.location.href = "index.html";
    return;
  }

  // Set page title for sharing
  document.title = `${handle}'s CF Wrapped`;

  // Hide old results
  document.getElementById("results").classList.remove("visible");
  setLoading(true);

  try {
    const [info_temp, rating_temp, submissions_temp] = await Promise.all([
      fetch(`https://codeforces.com/api/user.info?handles=${handle}`),
      fetch(`https://codeforces.com/api/user.rating?handle=${handle}`),
      fetch(`https://codeforces.com/api/user.status?handle=${handle}`),
    ]);

    const [data, rating, submissions_data] = await Promise.all([
      info_temp.json(),
      rating_temp.json(),
      submissions_temp.json(),
    ]);

    if (data.status === "FAILED") {
      showToast(`❌ Handle "${handle}" not found on Codeforces.`);
      return;
    }
    if (rating.status === "FAILED" || submissions_data.status === "FAILED") {
      showToast("⚠️ Codeforces API error. Try again shortly.");
      return;
    }

    const user = data.result[0];

    // ── User profile strip ─────────────────────────────────────
    document.getElementById("user-avatar").src = user.titlePhoto || user.avatar || "";
    document.getElementById("user-handle").textContent = user.handle;
    
    const currPill = document.getElementById("user-curr-rating-pill");
    currPill.textContent = user.rating ? `⭐ ${user.rating}` : "";
    currPill.style.display = user.rating ? "inline-block" : "none";

    const age = ((Date.now() / 1000 - user.registrationTimeSeconds) / (60 * 60 * 24 * 365.25)).toFixed(1);
    document.getElementById("user-meta").textContent = `Member for ${age} years`;
    
    const rankBadge = document.getElementById("user-rank-badge");
    rankBadge.textContent = user.rank || "Unrated";
    rankBadge.className   = "user-rank-badge " + rankClass(user.rank || "unrated");

    const peakPill = document.getElementById("user-peak-rating-pill");
    peakPill.textContent = user.maxRating ? `Peak: ${user.maxRating}` : "";
    peakPill.style.display = user.maxRating ? "inline-block" : "none";

    // ── Rating / contest stats ─────────────────────────────────
    allRatingChanges = rating.result;
    allSubmissions   = submissions_data.result;
    
    // Draw heatmap
    drawHeatmap(allSubmissions);

    const len        = allRatingChanges.length;

    let best_rank = Infinity;
    let bestGain  = 0;
    let worstFall = 0;
    let wins      = 0;

    for (const c of allRatingChanges) {
      best_rank = Math.min(best_rank, c.rank);
      const delta = c.newRating - c.oldRating;
      if (delta > bestGain)  bestGain  = delta;
      if (delta < worstFall) worstFall = delta;
      if (delta > 0)         wins++;
    }

    let avg_rank = len > 0 ? allRatingChanges[len - 1].rank : 0;
    let avg_rc   = len > 0 ? allRatingChanges[len - 1].newRating - allRatingChanges[len - 1].oldRating : 0;
    if (len > 0) {
      for (let i = len - 2; i >= Math.max(len - 5, 0); i--) {
        avg_rank += allRatingChanges[i].rank;
        avg_rc   += allRatingChanges[i].newRating - allRatingChanges[i].oldRating;
      }
      avg_rank = Math.round(avg_rank / Math.min(len, 5));
      avg_rc   = Math.round(avg_rc   / Math.min(len, 5));
    } else {
      avg_rank = "N/A";
      avg_rc = 0;
    }

    const contestWinRate = len > 0 ? ((wins / len) * 100).toFixed(1) : 0;

    // ── Submission stats (single pass) ────────────────────────
    const tagCount     = {};
    const verdictCount = {};
    const hourCount    = new Array(24).fill(0);
    const acKeys       = new Set();
    let hardestRating  = 0;
    let hardestName    = "";
    let ratingSum      = 0;
    let ratingCount    = 0;

    for (const s of allSubmissions) {
      const v = s.verdict;
      if (v) verdictCount[v] = (verdictCount[v] || 0) + 1;
      hourCount[new Date(s.creationTimeSeconds * 1000).getHours()]++;
      if (v === "OK") {
        const key = `${s.problem.contestId}-${s.problem.index}`;
        if (!acKeys.has(key)) {
          acKeys.add(key);
          for (const tag of (s.problem.tags || [])) {
            tagCount[tag] = (tagCount[tag] || 0) + 1;
          }
          const r = s.problem.rating || 0;
          if (r > hardestRating) { hardestRating = r; hardestName = s.problem.name; }
          if (r > 0) { ratingSum += r; ratingCount++; }
        }
      }
    }

    const totalSubs        = allSubmissions.length;
    const acceptanceRate   = totalSubs > 0 ? ((verdictCount["OK"] || 0) / totalSubs * 100).toFixed(1) : 0;
    const avgProblemRating = ratingCount > 0 ? Math.round(ratingSum / ratingCount) : "N/A";
    const favoriteTag      = Object.keys(tagCount).length
      ? Object.keys(tagCount).reduce((a, b) => tagCount[a] >= tagCount[b] ? a : b)
      : "N/A";
    const mostActiveHour = hourCount.indexOf(Math.max(...hourCount));
    const hourLabel = (() => {
      if (totalSubs === 0) return "N/A";
      if (mostActiveHour >= 0  && mostActiveHour < 6)  return `${mostActiveHour}:00 🦉 Night owl`;
      if (mostActiveHour >= 6  && mostActiveHour < 12) return `${mostActiveHour}:00 ☀️ Morning`;
      if (mostActiveHour >= 12 && mostActiveHour < 18) return `${mostActiveHour}:00 ⚡ Afternoon`;
      return `${mostActiveHour}:00 🌙 Evening`;
    })();

    // ── Render all-time cards ──────────────────────────────────
    animateCounter(document.getElementById("curr-rating"),       user.rating      || 0);
    animateCounter(document.getElementById("best-rating"),       user.maxRating   || 0);
    animateCounter(document.getElementById("best-rank"),         best_rank === Infinity ? 0 : best_rank);
    animateCounter(document.getElementById("no-of-contests"),    len);
    document.getElementById("best-gain").textContent        = `+${bestGain}`;
    document.getElementById("worst-fall").textContent       = `${worstFall}`;
    document.getElementById("acceptance-rate").textContent  = `${acceptanceRate}%`;
    document.getElementById("contest-win-rate").textContent = `${contestWinRate}%`;
    document.getElementById("avg-problem-rating").textContent = avgProblemRating;
    document.getElementById("most-active-hour").textContent = hourLabel;
    document.getElementById("favorite-tag").textContent     = favoriteTag;
    document.getElementById("hardest-solved").textContent   = hardestName ? `${hardestName} (${hardestRating})` : "N/A";
    document.getElementById("avg-rank").textContent         = avg_rank;
    document.getElementById("avg-rating-change").textContent = `Avg Δ rating: ${avg_rc >= 0 ? "+" : ""}${avg_rc} per contest`;

    // Verdict chips
    const vd = document.getElementById("verdict-counts");
    vd.innerHTML = `
      <span class="chip chip-ac">✅ AC ${verdictCount["OK"] || 0}</span>
      <span class="chip chip-wa">❌ WA ${verdictCount["WRONG_ANSWER"] || 0}</span>
      <span class="chip chip-tle">⏱ TLE ${verdictCount["TIME_LIMIT_EXCEEDED"] || 0}</span>
      <span class="chip chip-re">💥 RE ${verdictCount["RUNTIME_ERROR"] || 0}</span>
    `;

    // ── Build year tabs & precompute yearly stats ──────────────
    if (allSubmissions.length > 0) {
      const earliestYear = new Date(allSubmissions[allSubmissions.length - 1].creationTimeSeconds * 1000).getFullYear();
      const currentYear  = new Date().getFullYear();

      yearlyStats = {};
      for (let y = earliestYear; y <= currentYear; y++) {
        yearlyStats[y] = getYearStats(y);
      }

      buildYearTabs(earliestYear, currentYear);
      displayYearStats(currentYear);
    } else {
      document.getElementById("year-tabs").innerHTML = "<span>No submissions</span>";
    }

    // ── Show results ───────────────────────────────────────────
    document.getElementById("results").classList.add("visible");

  } catch (err) {
    console.error(err);
    showToast("🔌 Network error. Check your connection and try again.");
  } finally {
    setLoading(false);
  }
});
