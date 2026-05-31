"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function Home() {
  const [handle, setHandle] = useState("");
  const [toastMsg, setToastMsg] = useState("");
  const [toastShow, setToastShow] = useState(false);
  const router = useRouter();

  const showToast = (msg, duration = 4000) => {
    setToastMsg(msg);
    setToastShow(true);
    setTimeout(() => setToastShow(false), duration);
  };

  const handleAnalyse = () => {
    const trimmed = handle.trim();
    if (!trimmed) {
      showToast("Please enter a Codeforces handle.");
      return;
    }
    router.push(`/result?handle=${encodeURIComponent(trimmed)}`);
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter") {
      handleAnalyse();
    }
  };

  return (
    <div className="container">
      {/* ── Hero ── */}
      <header className="hero" style={{ paddingTop: "15vh" }}>
        <div className="hero-badge">
          <span className="dot"></span>Codeforces Stats
        </div>
        <h1 style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "20px" }}>
          <svg viewBox="0 0 24 24" width="60" height="60" style={{ flexShrink: 0 }}>
            <rect x="2" y="10" width="5" height="10" rx="1" fill="#FFC107" />
            <rect x="9" y="4" width="5" height="16" rx="1" fill="#2196F3" />
            <rect x="16" y="14" width="5" height="6" rx="1" fill="#F44336" />
          </svg>
          <div style={{ textAlign: "left" }}>
            Your CF<br />Wrapped
          </div>
        </h1>
        <p className="hero-sub">
          Enter your Codeforces handle to get a full breakdown of your competitive programming journey.
        </p>

        <div className="search-bar">
          <input
            type="text"
            placeholder="tourist"
            autoComplete="off"
            spellCheck="false"
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            onKeyPress={handleKeyPress}
          />
          <button onClick={handleAnalyse}>Analyse →</button>
        </div>
      </header>

      {/* Toast Notification */}
      <div id="toast" className={toastShow ? "show" : ""}>
        {toastMsg}
      </div>
    </div>
  );
}
