"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useEffect, useState, useRef, useCallback, Suspense } from "react";
import Link from "next/link";
import { toPng } from "html-to-image";

const TOTAL_SLIDES = 9;

// ── Helper: Animated number counter component ──
function AnimatedCounter({ value, duration = 800, prefix = "", suffix = "" }) {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    if (isNaN(value)) {
      setDisplayValue(value);
      return;
    }
    
    let start = null;
    const target = Number(value);
    const from = 0;
    
    let animationFrameId;
    
    const step = (timestamp) => {
      if (!start) start = timestamp;
      const progress = Math.min((timestamp - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      setDisplayValue(Math.round(from + (target - from) * eased));
      
      if (progress < 1) {
        animationFrameId = requestAnimationFrame(step);
      }
    };
    
    animationFrameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animationFrameId);
  }, [value, duration]);

  if (isNaN(value)) return <>{prefix}{value}{suffix}</>;
  return <>{prefix}{displayValue}{suffix}</>;
}

// ── Helper: Sparkline Canvas Component ──
function Sparkline({ data }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !data || data.length < 2) return;

    // Size canvas dynamically to layout
    canvas.width = canvas.offsetWidth || 600;
    canvas.height = canvas.offsetHeight || 120;

    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    const PAD = { top: 10, bottom: 10, left: 6, right: 6 };

    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;

    const pts = data.map((v, i) => ({
      x: PAD.left + (i / (data.length - 1)) * (W - PAD.left - PAD.right),
      y: PAD.top + (1 - (v - min) / range) * (H - PAD.top - PAD.bottom),
    }));

    ctx.clearRect(0, 0, W, H);

    // Gradient fill
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "rgba(255,255,255,0.2)");
    grad.addColorStop(1, "rgba(255,255,255,0)");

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
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.stroke();

    // Dots
    pts.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = i === pts.length - 1 ? "#ffffff" : "rgba(255,255,255,0.6)";
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
    });
  }, [data]);

  if (!data || data.length < 2) {
    return (
      <div className="sparkline-empty" id="sparkline-empty">
        No contests this year
      </div>
    );
  }

  return (
    <canvas ref={canvasRef} id="rating-chart" style={{ width: "100%", height: "120px" }} />
  );
}

// ── Helper: Heatmap Component ──
function Heatmap({ counts = {}, totalSubsInYear = 0 }) {
  const cells = [];
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  
  const startDate = new Date(today);
  startDate.setDate(today.getDate() - 364);
  const startDayOfWeek = startDate.getDay(); // 0 = Sunday

  // Add hidden empty cells
  for (let i = 0; i < startDayOfWeek; i++) {
    cells.push({ key: `empty-${i}`, hidden: true });
  }

  const curr = new Date(startDate);
  for (let i = 0; i < 365; i++) {
    const year = curr.getFullYear();
    const month = String(curr.getMonth() + 1).padStart(2, '0');
    const day = String(curr.getDate()).padStart(2, '0');
    const key = `${year}-${month}-${day}`;
    const count = counts[key] || 0;

    let level = 0;
    if (count > 0 && count <= 2) level = 1;
    else if (count >= 3 && count <= 5) level = 2;
    else if (count >= 6 && count <= 9) level = 3;
    else if (count >= 10) level = 4;

    cells.push({ key, count, level, hidden: false, date: key });
    curr.setDate(curr.getDate() + 1);
  }

  return (
    <div className="stat-card" style={{ marginBottom: "24px", padding: "20px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyBetween: "space-between", marginBottom: "12px", width: "100%", justifyContent: "space-between" }}>
        <span className="card-label" style={{ marginBottom: 0 }}>Submission Activity (Last 365 Days)</span>
        <span id="heatmap-total-subs" style={{ color: "var(--text-secondary)", fontFamily: "'JetBrains Mono', monospace", fontSize: "0.75rem", fontWeight: 700 }}>
          {totalSubsInYear} submissions
        </span>
      </div>
      <div className="heatmap-wrapper">
        <div className="heatmap-grid">
          {cells.map((c) => {
            if (c.hidden) {
              return <div key={c.key} style={{ visibility: "hidden" }} />;
            }
            return (
              <div
                key={c.key}
                className="heatmap-cell"
                data-level={c.level}
                title={`${c.count} submissions on ${c.date}`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── Main Page Content Component ──
function ResultContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const handle = searchParams.get("handle");

  // App State
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [toastMsg, setToastMsg] = useState("");
  const [toastShow, setToastShow] = useState(false);

  // Year Breakdown State
  const [selectedYear, setSelectedYear] = useState("");

  // Stories State
  const [storiesActive, setStoriesActive] = useState(false);
  const [currentSlide, setCurrentSlide] = useState(0);

  // Ref for download screenshot
  const resultsRef = useRef(null);

  // Download as PNG handler (must be before early returns per Rules of Hooks)
  const handleDownload = useCallback(async () => {
    const el = resultsRef.current;
    if (!el) return;
    try {
      // Add .capturing class to hide back nav & download card
      el.classList.add("capturing");
      await new Promise((r) => setTimeout(r, 100));

      // html-to-image uses SVG foreignObject — renders CSS Grid, rgba, blur correctly
      const dataUrl = await toPng(el, {
        pixelRatio: 2,
        backgroundColor: "#0a0a0a",
        cacheBust: true,
      });

      el.classList.remove("capturing");

      const link = document.createElement("a");
      link.download = `${data?.user?.handle || "user"}-cf-wrapped.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      el.classList.remove("capturing");
      console.error("Download failed:", err);
      showToast("❌ Failed to generate image. Try again.");
    }
  }, [data?.user?.handle]);

  const showToast = (msg, duration = 4000) => {
    setToastMsg(msg);
    setToastShow(true);
    setTimeout(() => setToastShow(false), duration);
  };

  // Helper for rank conversion to class
  const rankClass = (rank = "") => {
    return "rank-" + rank.toLowerCase().replace(/\s+/g, "-");
  };

  // Fetch wrapped data
  useEffect(() => {
    if (!handle) {
      router.push("/");
      return;
    }

    // Set browser document title
    document.title = `${handle}'s CF Wrapped`;

    const fetchData = async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/wrapped/${encodeURIComponent(handle)}`);
        const result = await response.json();

        if (result.status === "FAILED") {
          showToast(`❌ ${result.comment || "API Error"}`);
          return;
        }

        setData(result);
        if (result.latestYear) {
          setSelectedYear(String(result.latestYear));
        }
        
        // Automatically open the stories experience when loaded
        setStoriesActive(true);
        setCurrentSlide(0);

      } catch (err) {
        console.error(err);
        showToast("🔌 Network error. Check your connection and try again.");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [handle]);

  // Story slider key handlers
  useEffect(() => {
    if (!storiesActive) return;

    const handleKeyDown = (e) => {
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        if (currentSlide < TOTAL_SLIDES - 1) {
          setCurrentSlide((prev) => prev + 1);
        } else {
          setStoriesActive(false);
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (currentSlide > 0) {
          setCurrentSlide((prev) => prev - 1);
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        setStoriesActive(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [storiesActive, currentSlide]);

  if (loading) {
    return (
      <div className="container">
        <div className="back-nav">
          <Link href="/" className="back-btn">← Search another handle</Link>
        </div>
        <div id="loading-overlay" className="visible">
          <div className="loader-spinner"></div>
          Fetching your stats…
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="container">
        <div className="back-nav">
          <Link href="/" className="back-btn">← Search another handle</Link>
        </div>
        <div style={{ textAlign: "center", padding: "40px 0", color: "var(--text-secondary)" }}>
          No data loaded.
        </div>
        <div id="toast" className={toastShow ? "show" : ""}>
          {toastMsg}
        </div>
      </div>
    );
  }

  const { user, dashboard, stories, heatmap, yearlyStats, earliestYear, latestYear, languageStats = [] } = data;
  const activeYearStats = yearlyStats[selectedYear];

  // Dynamic user age calculation
  const registrationAge = ((Date.now() / 1000 - user.registrationTimeSeconds) / (60 * 60 * 24 * 365.25)).toFixed(1);

  // Dynamic tags array for slide 3
  const maxTagVal = stories.tagChart.length > 0 ? stories.tagChart[0][1] : 1;
  const maxLangVal = languageStats.length > 0 ? languageStats[0][1] : 1;

  return (
    <>
      {/* ══════════════ STORIES OVERLAY ══════════════ */}
      {storiesActive && (
        <div id="stories-overlay" className="stories-overlay">
          {/* Progress bar */}
          <div className="stories-progress">
            {Array.from({ length: TOTAL_SLIDES }).map((_, i) => (
              <div
                key={i}
                className={`stories-progress-segment ${i < currentSlide ? "done" : ""} ${i === currentSlide ? "active" : ""}`}
              >
                <div className="stories-progress-fill" />
              </div>
            ))}
          </div>

          {/* Header */}
          <div className="stories-header">
            <span className="stories-counter" id="stories-counter">
              {currentSlide + 1} / {TOTAL_SLIDES}
            </span>
            <div className="stories-header-actions">
              <button
                className="stories-btn-icon"
                id="stories-close-btn"
                title="Skip to dashboard"
                onClick={() => setStoriesActive(false)}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          </div>

          {/* Navigation arrows */}
          <button
            className="stories-nav stories-nav-prev"
            id="stories-prev"
            title="Previous"
            disabled={currentSlide === 0}
            onClick={() => setCurrentSlide((prev) => prev - 1)}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <button
            className="stories-nav stories-nav-next"
            id="stories-next"
            title="Next"
            onClick={() => {
              if (currentSlide < TOTAL_SLIDES - 1) {
                setCurrentSlide((prev) => prev + 1);
              } else {
                setStoriesActive(false);
              }
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 6 15 12 9 18" />
            </svg>
          </button>

          {/* ── Slide 1: Intro ── */}
          <div className={`stories-slide ${currentSlide === 0 ? "active" : ""}`}>
            <div className="stories-slide-inner">
              <div className="stories-badge">✨ Year in Review</div>
              <h2 className="stories-title">
                Your<br />
                <span className="stories-gradient-text gradient-warm">CF Wrapped</span>
              </h2>
              <p className="stories-subtitle">Let's explore your competitive programming journey</p>
              <div className="stories-avatar-ring" id="stories-avatar-ring">
                <img
                  id="stories-avatar"
                  src={user.titlePhoto || user.avatar || ""}
                  alt="avatar"
                  onError={(e) => { e.target.style.display = "none"; }}
                />
              </div>
              <div className="stories-handle" id="stories-handle">@{user.handle}</div>
              <div className="stories-rank-label" id="stories-rank-label">{user.rank || "Unrated"}</div>
            </div>
            {/* Floating particles */}
            <div className="stories-particles">
              <span className="particle" style={{ top: "15%", left: "20%", animationDelay: "0s" }}></span>
              <span className="particle" style={{ top: "30%", left: "75%", animationDelay: "1s" }}></span>
              <span className="particle" style={{ top: "60%", left: "10%", animationDelay: "2s" }}></span>
              <span className="particle" style={{ top: "70%", left: "85%", animationDelay: "0.5s" }}></span>
              <span className="particle" style={{ top: "45%", left: "50%", animationDelay: "1.5s" }}></span>
              <span className="particle" style={{ top: "80%", left: "35%", animationDelay: "3s" }}></span>
            </div>
          </div>

          {/* ── Slide 2: Submission Statistics ── */}
          <div className={`stories-slide ${currentSlide === 1 ? "active" : ""}`}>
            <div className="stories-slide-inner">
              <div className="stories-badge">⚡ Problem Solving</div>
              <h2 className="stories-title">
                Your Submission<br />
                <span className="stories-gradient-text gradient-coral">Statistics</span>
              </h2>
              <div className="stories-cards-row">
                <div className="stories-stat-card">
                  <div className="stories-card-icon">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                    </svg>
                  </div>
                  <span className="stories-card-label">Total Submissions</span>
                  <span className="stories-card-value" id="stories-total-subs">
                    <AnimatedCounter value={stories.totalSubs} />
                  </span>
                </div>
                <div className="stories-stat-card">
                  <div className="stories-card-icon">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                      <polyline points="22 4 12 14.01 9 11.01" />
                    </svg>
                  </div>
                  <span className="stories-card-label">Accepted</span>
                  <span className="stories-card-value" id="stories-accepted">
                    <AnimatedCounter value={stories.accepted} />
                  </span>
                </div>
              </div>
              <div className="stories-accent-card">
                <span className="stories-card-label">Acceptance Rate</span>
                <div className="stories-rate-row">
                  <span className="stories-card-value stories-rate-value" id="stories-acc-rate">
                    <AnimatedCounter value={stories.accRate} />
                  </span>
                  <span className="stories-rate-pct">%</span>
                </div>
                <div className="stories-rate-bar">
                  <div
                    className="stories-rate-bar-fill"
                    id="stories-acc-bar"
                    style={{ width: currentSlide === 1 ? `${stories.accRate}%` : "0%" }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ── Slide 3: Favorite Topics ── */}
          <div className={`stories-slide ${currentSlide === 2 ? "active" : ""}`}>
            <div className="stories-slide-inner">
              <div className="stories-badge">💎 Problem Categories</div>
              <h2 className="stories-title">
                Your Favorite<br />
                <span className="stories-gradient-text gradient-emerald">Topics</span>
              </h2>
              <div className="stories-featured-card">
                <div className="stories-featured-icon">#</div>
                <span className="stories-card-label">Most Solved Category</span>
                <span className="stories-featured-value" id="stories-top-tag">{stories.topTag}</span>
                <span className="stories-featured-sub" id="stories-top-tag-count">{stories.topTagCount}</span>
              </div>
              <div className="stories-bar-chart" id="stories-tag-chart">
                {stories.tagChart.map(([name, count], i) => {
                  const pct = Math.round((count / maxTagVal) * 100);
                  return (
                    <div key={name} className="stories-bar-row">
                      <div
                        className="stories-bar-bg"
                        style={{ width: currentSlide === 2 ? `${pct}%` : "0%" }}
                      />
                      <span className="stories-bar-rank">{i + 1}</span>
                      <span className="stories-bar-name">{name}</span>
                      <span className="stories-bar-count">{count}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ── Slide 3: Topic Personality ── */}
          <div className={`stories-slide ${currentSlide === 3 ? "active" : ""}`}>
            <div className="stories-slide-inner">
              <div className="stories-badge">🧬 Your DNA</div>
              <h2 className="stories-title">
                Topic<br />
                <span className="stories-gradient-text gradient-emerald">Personality</span>
              </h2>
              <p className="stories-subtitle" style={{ marginBottom: "20px" }}>What defines your problem-solving style</p>
              <div className="stories-personality-chart">
                {(stories.topTagsPct || []).map(([tag, count, pct], i) => (
                  <div key={tag} className="stories-pct-row">
                    <div className="stories-pct-info">
                      <span className="stories-pct-name">{tag}</span>
                      <span className="stories-pct-value">{pct}%</span>
                    </div>
                    <div className="stories-pct-bar">
                      <div
                        className="stories-pct-bar-fill"
                        style={{ width: currentSlide === 3 ? `${pct}%` : "0%" }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ── Slide 4: Rival Topics ── */}
          <div className={`stories-slide ${currentSlide === 4 ? "active" : ""}`}>
            <div className="stories-slide-inner">
              <div className="stories-badge">⚔️ Nemesis Tags</div>
              <h2 className="stories-title">
                Your Rival<br />
                <span className="stories-gradient-text gradient-coral">Topics</span>
              </h2>
              <p className="stories-subtitle" style={{ marginBottom: "20px" }}>Categories causing the most Wrong Answers</p>
              {(stories.rivalTags || []).length > 0 ? (
                <div className="stories-rival-list">
                  {stories.rivalTags.map(([tag, waCount], i) => {
                    const maxWa = stories.rivalTags[0][1];
                    const pct = Math.round((waCount / maxWa) * 100);
                    const emojis = ["💀", "☠️", "👊", "😤", "😬"];
                    return (
                      <div key={tag} className="stories-rival-row">
                        <div className="stories-rival-bg" style={{ width: currentSlide === 4 ? `${pct}%` : "0%" }} />
                        <span className="stories-rival-emoji">{emojis[i] || "❌"}</span>
                        <span className="stories-rival-name">{tag}</span>
                        <span className="stories-rival-count">{waCount} WA</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="stories-accent-card"><span className="stories-card-label">No wrong answers — impressive!</span></div>
              )}
            </div>
          </div>

          {/* ── Slide 5: Coding Streaks ── */}
          <div className={`stories-slide ${currentSlide === 5 ? "active" : ""}`}>
            <div className="stories-slide-inner">
              <div className="stories-badge">🔥 Consistency Stats</div>
              <h2 className="stories-title">
                Your Coding<br />
                <span className="stories-gradient-text gradient-fire">Streaks</span>
              </h2>
              <div className="stories-fire-icon">🔥</div>
              <div className="stories-streak-number" id="stories-streak-num">
                <AnimatedCounter value={stories.streak} />
              </div>
              <div className="stories-streak-label">Day Streak</div>
              <p className="stories-subtitle" style={{ marginTop: "4px" }}>Your longest coding streak</p>
              <div className="stories-cards-row" style={{ marginTop: "28px" }}>
                <div className="stories-stat-card">
                  <div className="stories-card-icon">📅</div>
                  <span className="stories-card-label">Most Active Month</span>
                  <span className="stories-card-value" id="stories-active-month" style={{ fontSize: "1.1rem" }}>
                    {stories.activeMonth}
                  </span>
                </div>
                <div className="stories-stat-card">
                  <div className="stories-card-icon">📆</div>
                  <span className="stories-card-label">Most Active Day</span>
                  <span className="stories-card-value" id="stories-active-day" style={{ fontSize: "1.1rem" }}>
                    {stories.activeDay}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* ── Slide 6: Biggest Contest Win ── */}
          <div className={`stories-slide ${currentSlide === 6 ? "active" : ""}`}>
            <div className="stories-slide-inner">
              <div className="stories-badge">🏆 Breakthrough</div>
              <h2 className="stories-title">
                Your Biggest<br />
                <span className="stories-gradient-text gradient-warm">Contest Win</span>
              </h2>
              <p className="stories-subtitle">"Your breakthrough moment."</p>
              {stories.biggestWin ? (
                <>
                  <div className="stories-featured-card" style={{ marginTop: "16px" }}>
                    <div className="stories-featured-icon">🏆</div>
                    <span className="stories-card-label">Contest</span>
                    <span className="stories-featured-value" style={{ fontSize: "0.95rem" }}>
                      {stories.biggestWin.contestName}
                    </span>
                  </div>
                  <div className="stories-cards-row" style={{ marginTop: "16px" }}>
                    <div className="stories-stat-card">
                      <div className="stories-card-icon">📈</div>
                      <span className="stories-card-label">Rating Change</span>
                      <span className="stories-card-value" style={{ color: "#34d399" }}>
                        +<AnimatedCounter value={stories.biggestWin.ratingChange} />
                      </span>
                      <span className="stories-card-sub">
                        {stories.biggestWin.oldRating} → {stories.biggestWin.newRating}
                      </span>
                    </div>
                    <div className="stories-stat-card">
                      <div className="stories-card-icon">🥇</div>
                      <span className="stories-card-label">Rank</span>
                      <span className="stories-card-value">
                        #<AnimatedCounter value={stories.biggestWin.rank} />
                      </span>
                      <span className="stories-card-sub">
                        {stories.biggestWin.problemsSolved} problems solved
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="stories-accent-card" style={{ marginTop: "16px" }}>
                  <span className="stories-card-label">No rated contests yet</span>
                </div>
              )}
            </div>
          </div>

          {/* ── Slide 7: Rating Achievements (Enhanced) ── */}
          <div className={`stories-slide ${currentSlide === 7 ? "active" : ""}`}>
            <div className="stories-slide-inner">
              <div className="stories-badge">📈 Rating Journey</div>
              <h2 className="stories-title">
                Your Competitive<br />
                <span className="stories-gradient-text gradient-rainbow">Achievements</span>
              </h2>
              <div className="stories-cards-row">
                <div className="stories-stat-card">
                  <div className="stories-card-icon">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                    </svg>
                  </div>
                  <span className="stories-card-label">Current Rating</span>
                  <span className="stories-card-value" id="stories-curr-rating">
                    <AnimatedCounter value={stories.currRating} />
                  </span>
                  <span className="stories-card-sub" id="stories-curr-rank">{stories.currRank}</span>
                </div>
                <div className="stories-stat-card">
                  <div className="stories-card-icon">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                    </svg>
                  </div>
                  <span className="stories-card-label">Peak Rating</span>
                  <span className="stories-card-value" id="stories-peak-rating">
                    <AnimatedCounter value={stories.peakRating} />
                  </span>
                  <span className="stories-card-sub" id="stories-peak-rank">{stories.peakRank}</span>
                </div>
              </div>
              {/* Enhanced achievement stats */}
              <div className="stories-cards-row" style={{ marginTop: "12px" }}>
                <div className="stories-stat-card">
                  <div className="stories-card-icon">⭐</div>
                  <span className="stories-card-label">Contests</span>
                  <span className="stories-card-value" id="stories-total-contests" style={{ fontSize: "1.3rem" }}>
                    <AnimatedCounter value={stories.totalContests} />
                  </span>
                </div>
                <div className="stories-stat-card">
                  <div className="stories-card-icon">🧩</div>
                  <span className="stories-card-label">Unique Solved</span>
                  <span className="stories-card-value" style={{ fontSize: "1.3rem" }}>
                    <AnimatedCounter value={stories.uniqueSolved || 0} />
                  </span>
                </div>
              </div>
              <div className="stories-cards-row" style={{ marginTop: "12px" }}>
                <div className="stories-stat-card">
                  <div className="stories-card-icon">🥇</div>
                  <span className="stories-card-label">Best Rank</span>
                  <span className="stories-card-value" style={{ fontSize: "1.3rem" }}>
                    #<AnimatedCounter value={stories.bestRankValue || 0} />
                  </span>
                  {stories.bestRankContest && (
                    <span className="stories-card-sub" style={{ fontSize: "0.6rem", marginTop: "4px" }}>
                      {stories.bestRankContest.length > 30 ? stories.bestRankContest.slice(0, 30) + "…" : stories.bestRankContest}
                    </span>
                  )}
                </div>
                {stories.hardestSolved && (
                  <div className="stories-stat-card">
                    <div className="stories-card-icon">🔥</div>
                    <span className="stories-card-label">Hardest Solved</span>
                    <span className="stories-card-value" style={{ fontSize: "0.85rem", lineHeight: 1.3 }}>
                      {stories.hardestSolved}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ── Slide 8: Final CTA ── */}
          <div className={`stories-slide ${currentSlide === 8 ? "active" : ""}`}>
            <div className="stories-slide-inner">
              <div className="stories-badge">🎉 All Done</div>
              <h2 className="stories-title">
                Your CF Wrapped<br />
                <span className="stories-gradient-text gradient-warm">is Ready!</span>
              </h2>
              <p className="stories-subtitle">
                Dive into the full dashboard for detailed stats, heatmaps, year-by-year breakdowns, and more.
              </p>
              <button className="stories-cta-btn" id="stories-view-btn" onClick={() => setStoriesActive(false)}>
                View Full Stats →
              </button>
            </div>
            <div className="stories-particles">
              <span className="particle" style={{ top: "10%", left: "15%", animationDelay: "0s" }}></span>
              <span className="particle" style={{ top: "25%", left: "80%", animationDelay: "0.8s" }}></span>
              <span className="particle" style={{ top: "55%", left: "8%", animationDelay: "1.6s" }}></span>
              <span className="particle" style={{ top: "65%", left: "90%", animationDelay: "0.3s" }}></span>
              <span className="particle" style={{ top: "40%", left: "45%", animationDelay: "2s" }}></span>
              <span className="particle" style={{ top: "85%", left: "60%", animationDelay: "1.2s" }}></span>
            </div>
          </div>
        </div>
      )}
      {/* ══════════════ END STORIES OVERLAY ══════════════ */}

      <div className="container">
        <div className="back-nav">
          <Link href="/" className="back-btn">← Search another handle</Link>
        </div>

        {/* Results Page */}
        <section id="results" className="visible" ref={resultsRef}>
          {/* User profile strip */}
          <div className="user-profile">
            <img
              className="user-avatar"
              id="user-avatar"
              src={user.titlePhoto || user.avatar || ""}
              alt="avatar"
              onError={(e) => { e.target.style.display = "none"; }}
            />
            <div className="user-info">
              <div className="user-handle-wrapper">
                <span className="user-handle" id="user-handle">{user.handle}</span>
                {user.rating && (
                  <span className="user-rating-pill" id="user-curr-rating-pill">
                    ⭐ {user.rating}
                  </span>
                )}
              </div>
              <div className="user-meta" id="user-meta">Member for {registrationAge} years</div>
            </div>
            <div className="user-rank-wrapper">
              <span className={`user-rank-badge ${rankClass(user.rank || "unrated")}`} id="user-rank-badge">
                {user.rank || "Unrated"}
              </span>
              {user.maxRating && (
                <span className="user-peak-pill" id="user-peak-rating-pill">
                  Peak: {user.maxRating}
                </span>
              )}
            </div>
          </div>

          {/* Submission heatmap */}
          <Heatmap counts={heatmap.counts} totalSubsInYear={heatmap.totalSubsInYear} />

          {/* All-time stats grid */}
          <p className="section-title">All-time stats</p>
          <div className="stats-grid">
            <div className="stat-card">
              <span className="card-icon">⭐</span>
              <span className="card-label">Current Rating</span>
              <span className="card-value highlight" id="curr-rating">
                <AnimatedCounter value={user.rating || 0} />
              </span>
            </div>

            <div className="stat-card">
              <span className="card-icon">🏆</span>
              <span className="card-label">Best Rating</span>
              <span className="card-value" id="best-rating">
                <AnimatedCounter value={user.maxRating || 0} />
              </span>
            </div>

            <div className="stat-card">
              <span className="card-icon">🥇</span>
              <span className="card-label">Best Rank</span>
              <span className="card-value" id="best-rank">
                <AnimatedCounter value={dashboard.bestRank} />
              </span>
            </div>

            <div className="stat-card">
              <span className="card-icon">📅</span>
              <span className="card-label">Total Contests</span>
              <span className="card-value" id="no-of-contests">
                <AnimatedCounter value={dashboard.noOfContests} />
              </span>
            </div>

            <div className="stat-card">
              <span className="card-icon">📈</span>
              <span className="card-label">Biggest Jump</span>
              <span className="card-value positive" id="best-gain">
                +{dashboard.bestGain}
              </span>
            </div>

            <div className="stat-card">
              <span className="card-icon">📉</span>
              <span className="card-label">Biggest Fall</span>
              <span className="card-value negative" id="worst-fall">
                {dashboard.worstFall}
              </span>
            </div>

            <div className="stat-card">
              <span className="card-icon">🎯</span>
              <span className="card-label">Accuracy</span>
              <span className="card-value" id="acceptance-rate">
                {dashboard.acceptanceRate}%
              </span>
            </div>

            <div className="stat-card">
              <span className="card-icon">🏅</span>
              <span className="card-label">Win Rate</span>
              <span className="card-value" id="contest-win-rate">
                {dashboard.contestWinRate}%
              </span>
            </div>

            <div className="stat-card">
              <span className="card-icon">🧩</span>
              <span className="card-label">Avg Difficulty</span>
              <span className="card-value" id="avg-problem-rating">
                {dashboard.avgProblemRating}
              </span>
            </div>

            <div className="stat-card">
              <span className="card-icon">🕐</span>
              <span className="card-label">Most Active</span>
              <span className="card-value" id="most-active-hour" style={{ fontSize: "1rem" }}>
                {dashboard.mostActiveHour}
              </span>
            </div>

            <div className="stat-card">
              <span className="card-icon">🏷️</span>
              <span className="card-label">Favourite Tag</span>
              <span className="card-value" id="favorite-tag" style={{ fontSize: "1rem" }}>
                {dashboard.favoriteTag}
              </span>
            </div>

            <div className="stat-card">
              <span className="card-icon">🔥</span>
              <span className="card-label">Hardest Solved</span>
              <span className="card-value" id="hardest-solved" style={{ fontSize: "0.85rem", lineHeight: 1.4 }}>
                {dashboard.hardestSolved}
              </span>
            </div>

            <div className="stat-card wide">
              <span className="card-icon">📊</span>
              <span className="card-label">Verdict Breakdown</span>
              <div className="verdict-chips" id="verdict-counts">
                <span className="chip chip-ac">✅ AC {dashboard.verdictCounts["OK"] || 0}</span>
                <span className="chip chip-wa">❌ WA {dashboard.verdictCounts["WRONG_ANSWER"] || 0}</span>
                <span className="chip chip-tle">⏱ TLE {dashboard.verdictCounts["TIME_LIMIT_EXCEEDED"] || 0}</span>
                <span className="chip chip-re">💥 RE {dashboard.verdictCounts["RUNTIME_ERROR"] || 0}</span>
              </div>
            </div>

            <div className="stat-card wide">
              <span className="card-icon">📡</span>
              <span className="card-label">Last 5 Contests — Avg Rank</span>
              <span className="card-value" id="avg-rank">{dashboard.avgRank}</span>
              <span className="card-sub" id="avg-rating-change">{dashboard.avgRatingChange}</span>
            </div>
          </div>

          {/* Year breakdown section */}
          <p className="section-title">Year breakdown</p>
          <div className="year-section">
            <div className="year-tabs-wrapper">
              <div className="year-tabs" id="year-tabs">
                {Object.keys(yearlyStats).length > 0 ? (
                  Object.keys(yearlyStats)
                    .sort((a, b) => Number(b) - Number(a))
                    .map((y) => (
                      <button
                        key={y}
                        className={`year-tab ${selectedYear === y ? "active" : ""}`}
                        onClick={() => setSelectedYear(y)}
                      >
                        {y}
                      </button>
                    ))
                ) : (
                  <span>No submissions</span>
                )}
              </div>
            </div>

            {activeYearStats ? (
              <div className="year-stats-grid" id="year-stats-grid">
                <div className="stat-card">
                  <span className="card-icon">📤</span>
                  <span className="card-label">Submissions</span>
                  <span className="card-value" id="year-num-submissions">
                    <AnimatedCounter value={activeYearStats.numSubmissions} />
                  </span>
                </div>

                <div className="stat-card">
                  <span className="card-icon">✅</span>
                  <span className="card-label">Unique Accepted</span>
                  <span className="card-value positive" id="year-num-accepted">
                    <AnimatedCounter value={activeYearStats.numAccepted} />
                  </span>
                </div>

                <div className="stat-card">
                  <span className="card-icon">🚀</span>
                  <span className="card-label">Peak Rating</span>
                  <span className="card-value" id="year-highest-rating">
                    {activeYearStats.highestRating !== null ? (
                      <AnimatedCounter value={activeYearStats.highestRating} />
                    ) : (
                      "—"
                    )}
                  </span>
                </div>

                <div className="stat-card">
                  <span className="card-icon">↕️</span>
                  <span className="card-label">Peak vs Last Year</span>
                  {activeYearStats.peakRatingChange !== null ? (
                    <span
                      className={`card-value ${activeYearStats.peakRatingChange >= 0 ? "positive" : "negative"}`}
                      id="year-peak-change"
                    >
                      {activeYearStats.peakRatingChange >= 0 ? "+" : ""}
                      {activeYearStats.peakRatingChange}
                    </span>
                  ) : (
                    <span className="card-value" id="year-peak-change">N/A</span>
                  )}
                </div>

                <div className="sparkline-wrapper">
                  <div className="sparkline-title">📈 Rating Timeline</div>
                  <Sparkline data={activeYearStats.ratingTimeline} />
                </div>
              </div>
            ) : (
              <div style={{ padding: "20px", color: "var(--text-secondary)" }}>
                No stats available for this year.
              </div>
            )}
          </div>

          {/* Language stats section */}
          <p className="section-title">Top Languages</p>
          <div className="lang-stats-section" id="lang-stats-section">
            {languageStats.length > 0 ? (
              <div className="lang-chart">
                {languageStats.map(([lang, count], i) => {
                  const pct = Math.round((count / maxLangVal) * 100);
                  // Language icon mapping
                  const langIcons = {
                    'C++': '⚙️', 'GNU C++': '⚙️', 'GNU C++17': '⚙️', 'GNU C++20': '⚙️', 'GNU C++14': '⚙️', 'GNU C++11': '⚙️',
                    'Python': '🐍', 'Python 3': '🐍', 'PyPy 3': '🐍', 'PyPy 3-64': '🐍', 'PyPy 2': '🐍',
                    'Java': '☕', 'Java 8': '☕', 'Java 11': '☕', 'Java 17': '☕',
                    'Kotlin': '🟣', 'Kotlin 1.6': '🟣', 'Kotlin 1.7': '🟣',
                    'C': '🔧', 'GNU C': '🔧', 'GNU C11': '🔧',
                    'JavaScript': '🟨', 'Node.js': '🟨',
                    'Rust': '🦀', 'Go': '🐹', 'Ruby': '💎', 'C#': '🟦', 'Haskell': '🟪', 'Scala': '🔴',
                  };
                  const icon = Object.keys(langIcons).find(k => lang.includes(k) || lang.startsWith(k));
                  const emoji = icon ? langIcons[icon] : '💻';

                  return (
                    <div key={lang} className="lang-bar-row" style={{ animationDelay: `${i * 0.08}s` }}>
                      <div className="lang-bar-fill" style={{ width: `${pct}%` }} />
                      <span className="lang-bar-rank">{i + 1}</span>
                      <span className="lang-bar-icon">{emoji}</span>
                      <span className="lang-bar-name">{lang}</span>
                      <span className="lang-bar-count">{count}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ padding: "20px", color: "var(--text-secondary)" }}>
                No language data available.
              </div>
            )}
          </div>

          {/* Download section */}
          <div className="download-section" id="download-section">
            <div className="download-card">
              <div className="download-card-inner">
                <div className="download-icon-wrapper">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                </div>
                <div className="download-text">
                  <h3>Save Your Wrapped</h3>
                  <p>Download your CF Wrapped stats as a high-quality PNG image to share with friends</p>
                </div>
                <button className="download-btn" id="download-btn" onClick={handleDownload}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  Download PNG
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Toast notifications */}
      <div id="toast" className={toastShow ? "show" : ""}>
        {toastMsg}
      </div>
    </>
  );
}

export default function ResultPage() {
  return (
    <Suspense fallback={
      <div className="container" style={{ padding: "40px" }}>
        <div id="loading-overlay" className="visible">
          <div className="loader-spinner"></div>
          Loading results...
        </div>
      </div>
    }>
      <ResultContent />
    </Suspense>
  );
}
