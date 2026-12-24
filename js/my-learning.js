/**
 * my-learning.js
 * Controller for /htmls/my-learning.html — the personal study workspace.
 *
 * Responsibilities:
 *  - Auth gate (redirect unauthenticated visitors)
 *  - Tab navigation
 *  - Overview: hero stats, "what to study next", recent activity
 *  - Weak Topics: weakness analysis rendering
 *  - Study Roadmap: CRUD UI
 *  - Revision Library: saved questions from localStorage + search/filter
 *  - Analytics: subject performance charts
 *  - Achievements: earned badges
 *
 * Security:
 *  - All Firestore reads use auth.currentUser.uid (server-enforced).
 *  - No client-supplied UIDs trusted.
 */

import { auth, db } from "./auth.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.9.1/firebase-auth.js";
import {
  collection, getDocs, limit, query, orderBy
} from "https://www.gstatic.com/firebasejs/11.9.1/firebase-firestore.js";

import { buildWeaknessReport } from "./weakness-analysis.js";
import { ACHIEVEMENTS, evaluateAchievements, buildAchievementStats } from "./achievements.js";
import { getRoadmapGoals, renderRoadmap } from "./study-roadmap.js";
import { calculateStreak, dateKey } from "./learning-context.js";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
}

function safeQuizUrl(url) {
  if (typeof url === "string" && /^\/htmls\/quiz_htmls\/[a-zA-Z0-9_\-]+\.html$/.test(url)) {
    return esc(url);
  }
  return "/htmls/quiz_htmls/class10-physics-chapter-1.html";
}

function parseScore(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") {
    if (raw <= 10) return { correct: raw, total: 10, pct: Math.round(raw * 10) };
    return { correct: raw, total: 100, pct: Math.min(100, Math.round(raw)) };
  }
  if (typeof raw === "object") {
    const c = Number(raw.correct ?? raw.score ?? 0);
    const t = Number(raw.total ?? raw.totalQuestions ?? 10);
    if (isFinite(c) && isFinite(t) && t > 0) {
      return { correct: c, total: t, pct: Math.round((c / t) * 100) };
    }
  }
  const m = String(raw).match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
  if (m) {
    const correct = Number(m[1]), total = Number(m[2]);
    if (isFinite(correct) && isFinite(total) && total > 0) {
      return { correct, total, pct: Math.round((correct / total) * 100) };
    }
  }
  const num = parseFloat(String(raw).replace(/%/g, "").trim());
  if (!isNaN(num) && isFinite(num)) {
    if (num <= 10) return { correct: num, total: 10, pct: Math.round(num * 10) };
    return { correct: num, total: 100, pct: Math.min(100, Math.round(num)) };
  }
  return null;
}

function detectSubject(quiz) {
  if (quiz.subject) return quiz.subject;
  const id = `${quiz.quizId || ""} ${quiz.title || ""}`.toLowerCase();
  if (/math/.test(id)) return "Mathematics";
  if (/biology|life processes|tissues|heredity|food resources|fall ill|organisms|environment/.test(id)) return "Biology";
  if (/chemistry|matter|atom|reaction|acid|metal|carbon/.test(id)) return "Chemistry";
  if (/physics|motion|force|gravitation|work.*energy|electricity|magnetic|light/.test(id)) return "Physics";
  return "General";
}

function detectChapter(quiz) {
  if (quiz.chapter) return quiz.chapter;
  const t = String(quiz.title || "");
  return t.replace(/\s+Quiz\b.*$/i, "").replace(/\s*\(Class\s*\d+\).*$/i, "").trim()
    || String(quiz.quizId || "").replace(/[-_]/g, " ");
}

// ─── State ────────────────────────────────────────────────────────────────────

let _user = null;
let _quizRecords = [];
let _streak = 0;
let _activeDays = 0;
let _taskCount = 0;
let _loaded = false;
let _neoExamLoaded = false;
let _neoExamOverview = null;
let _neoExamMistakesPage = 1;
let _neoExamMistakesLimit = 20;
let _neoExamMistakesResponse = null;

// ─── Auth gate ────────────────────────────────────────────────────────────────

onAuthStateChanged(auth, async (user) => {
  const loadingEl = document.getElementById("mlLoadingState");
  const authWall = document.getElementById("mlAuthWall");
  const mlMain = document.getElementById("mlMain");

  if (!user) {
    if (loadingEl) loadingEl.classList.add("d-none");
    if (authWall) authWall.classList.remove("d-none");
    return;
  }

  _user = user;
  if (loadingEl) loadingEl.classList.add("d-none");

  // Update header avatar
  const avatarEl = document.getElementById("mlAvatarBtn");
  const usernameEl = document.getElementById("mlUsernameDisplay");
  if (avatarEl) {
    avatarEl.textContent = (user.displayName || user.email || "?")[0].toUpperCase();
    avatarEl.style.cursor = "pointer";
    avatarEl.addEventListener("click", () => window.location.href = "/htmls/profile.html");
  }
  if (usernameEl) {
    usernameEl.textContent = user.displayName || user.email?.split("@")[0] || "";
  }

  // Load all data once, then render active tab
  await _loadAllData();
  _renderActiveTab();
  _loaded = true;
});

// ─── Data loading ─────────────────────────────────────────────────────────────

async function _loadAllData() {
  if (!_user) return;

  try {
    // 1. Fetch full calendar days directly without restrictive date cutoffs
    const [calSnap, taskSnap] = await Promise.all([
      getDocs(collection(db, "mentor_calendar", _user.uid, "days")),
      getDocs(query(
        collection(db, "mentor_goals", _user.uid, "items"),
        limit(50)
      ))
    ]);

    _quizRecords = [];
    const recordsMap = new Map();
    const activeSet = new Set();

    calSnap.forEach(dayDoc => {
      const day = dayDoc.data();
      const verifiedQuizzes = (Array.isArray(day.quizDetails) ? day.quizDetails : [])
        .filter(quiz => quiz && typeof quiz === "object" &&
          (quiz.serverVerified === true || quiz.verified === true));
      recordsMap.set(dayDoc.id, { ...day, visited: false, quizCompleted: verifiedQuizzes.length > 0 });
      if (verifiedQuizzes.length > 0) activeSet.add(dayDoc.id);

      verifiedQuizzes.forEach((quiz, i) => {
        const scoreParsed = parseScore(quiz.score);
        _quizRecords.push({
          id: `${dayDoc.id}-${i}`,
          date: day.date || dayDoc.id,
          quizId: quiz.quizId || "",
          title: quiz.title || "",
          subject: detectSubject(quiz),
          chapter: detectChapter(quiz),
          scoreParsed,
          rawScore: quiz.score,
          completedAt: quiz.completedAt,
          verified: true
        });
      });
    });

    _quizRecords.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    _streak = calculateStreak(recordsMap);
    _activeDays = activeSet.size;
    _taskCount = taskSnap.size;
  } catch (err) {
    console.error("my-learning: data load error", err);
  }
}

// ─── Tab navigation ───────────────────────────────────────────────────────────

document.querySelectorAll(".nb-ml-tab").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nb-ml-tab").forEach(b => {
      b.classList.remove("active");
      b.setAttribute("aria-selected", "false");
    });
    document.querySelectorAll(".nb-ml-section").forEach(s => s.classList.add("d-none"));

    btn.classList.add("active");
    btn.setAttribute("aria-selected", "true");
    const tabId = btn.dataset.tab;
    const panel = document.getElementById(`tab-${tabId}`);
    if (panel) panel.classList.remove("d-none");

    if (_loaded) _renderTab(tabId);
  });
});

// ─── Top-level performance navigation ───────────────────────────────────────

document.querySelectorAll(".nb-ml-performance-tab").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nb-ml-performance-tab").forEach(tab => {
      tab.classList.remove("active");
      tab.setAttribute("aria-selected", "false");
    });
    btn.classList.add("active");
    btn.setAttribute("aria-selected", "true");

    const performance = btn.dataset.performance;
    const neoExamSection = document.getElementById("tab-neoexam");
    const quizTabs = document.querySelector(".nb-ml-tabs");
    if (performance === "neoexam") {
      quizTabs?.classList.add("d-none");
      document.querySelectorAll(".nb-ml-section:not(#tab-neoexam)").forEach(section => section.classList.add("d-none"));
      neoExamSection?.classList.remove("d-none");
      if (_loaded) void _loadNeoExamData();
    } else {
      quizTabs?.classList.remove("d-none");
      neoExamSection?.classList.add("d-none");
      const activeQuizTab = document.querySelector(".nb-ml-tab.active");
      if (activeQuizTab) {
        document.querySelectorAll(".nb-ml-section").forEach(section => section.classList.add("d-none"));
        document.getElementById(`tab-${activeQuizTab.dataset.tab}`)?.classList.remove("d-none");
      }
    }
  });
});

function _renderActiveTab() {
  const activeBtn = document.querySelector(".nb-ml-tab.active");
  if (activeBtn) _renderTab(activeBtn.dataset.tab);
}

const _renderedTabs = new Set();

function _renderTab(tabId) {
  if (_renderedTabs.has(tabId) && tabId !== "roadmap") return; // roadmap can refresh
  _renderedTabs.add(tabId);

  switch (tabId) {
    case "overview":     _renderOverview(); break;
    case "weaknesses":   _renderWeaknesses(); break;
    case "roadmap":      _renderRoadmapTab(); break;
    case "revision":     _renderRevision(); break;
    case "analytics":    _renderAnalytics(); break;
    case "achievements": _renderAchievements(); break;
  }
}

// ─── OVERVIEW ─────────────────────────────────────────────────────────────────

function _renderOverview() {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const name = (_user.displayName || _user.email?.split("@")[0] || "Learner").split(" ")[0];
  document.getElementById("mlHeroGreeting").textContent = `${greeting}, ${name}!`;
  document.getElementById("mlHeroSub").textContent =
    _quizRecords.length > 0
      ? "Here's your learning at a glance."
      : "Start a quiz to populate your learning workspace.";

  // Stats
  const bookmarks = _getBookmarks();
  document.getElementById("mlStatQuizzesVal").textContent = _quizRecords.length;
  document.getElementById("mlStatStreakVal").textContent = _streak;
  document.getElementById("mlStatBookmarksVal").textContent = bookmarks.length;

  const scored = _quizRecords.filter(r => r.scoreParsed);
  const avg = scored.length
    ? Math.round(scored.reduce((s, r) => s + r.scoreParsed.pct, 0) / scored.length)
    : null;
  document.getElementById("mlStatScoreVal").textContent = avg !== null ? `${avg}%` : "–";

  // What to study next
  _renderNextStudy();

  // Recent activity (last 5 quiz records)
  _renderRecentActivity();
}

function _renderNextStudy() {
  const el = document.getElementById("mlNextContent");
  if (!el) return;

  if (_quizRecords.length === 0) {
    el.innerHTML = `
      <div class="nb-ml-next-suggestion">
        <i class="bi bi-play-circle-fill" style="color:#6d28d9"></i>
        <div>
          <strong>Start your first quiz</strong>
          <p>Take a Class 10 quiz to unlock personalised recommendations.</p>
          <a href="/htmls/quiz_htmls/class10-physics-chapter-1.html" class="nb-ml-next-link">Start Now →</a>
        </div>
      </div>`;
    return;
  }

  // Find weakest topic with < 60% and suggest it
  const subjectCounts = {};
  let lowestAvg = null, lowestSubject = "", lowestChapter = "";

  const grouped = {};
  _quizRecords.forEach(r => {
    if (!r.scoreParsed) return;
    const key = `${r.subject}||${r.chapter}`;
    if (!grouped[key]) grouped[key] = { subject: r.subject, chapter: r.chapter, scores: [] };
    grouped[key].scores.push(r.scoreParsed.pct);
  });

  Object.values(grouped).forEach(g => {
    if (g.scores.length < 2) return;
    const avg = g.scores.reduce((s, v) => s + v, 0) / g.scores.length;
    if (lowestAvg === null || avg < lowestAvg) {
      lowestAvg = avg;
      lowestSubject = g.subject;
      lowestChapter = g.chapter;
    }
  });

  const suggestions = [];

  if (lowestAvg !== null && lowestAvg < 60) {
    const notesUrl = lowestSubject === "Mathematics"
      ? "/Notes/notes-math-class10.html"
      : lowestSubject === "Physics" ? "/Notes/class10-science-dir.html"
      : lowestSubject === "Chemistry" ? "/Notes/class10-science-dir.html"
      : lowestSubject === "Biology" ? "/Notes/class10-science-dir.html"
      : "/htmls/notes.html";
    suggestions.push({
      icon: "bi-book-half", color: "#f59e0b",
      title: `Revise ${esc(lowestChapter)}`,
      desc: `Your average score is ${Math.round(lowestAvg)}% — review the chapter notes.`,
      url: notesUrl
    });
  }

  const lastQuiz = _quizRecords[_quizRecords.length - 1];
  if (lastQuiz) {
    suggestions.push({
      icon: "bi-play-circle-fill", color: "#6d28d9",
      title: `Continue: ${esc(lastQuiz.chapter)}`,
      desc: `Last practised on ${lastQuiz.date} · ${lastQuiz.rawScore || "score unavailable"}`,
      url: "/htmls/quiz_htmls/class9-10science.html"
    });
  }

  if (suggestions.length === 0) {
    suggestions.push({
      icon: "bi-trophy-fill", color: "#059669",
      title: "Excellent progress!",
      desc: "Keep practising to build on your strong foundation.",
      url: "/htmls/dashboard.html"
    });
  }

  el.innerHTML = suggestions.map(s => `
    <div class="nb-ml-next-suggestion">
      <i class="bi ${esc(s.icon)}" style="color:${esc(s.color)}"></i>
      <div>
        <strong>${s.title}</strong>
        <p>${esc(s.desc)}</p>
        <a href="${esc(s.url)}" class="nb-ml-next-link">Go →</a>
      </div>
    </div>`).join("");
}

function _renderRecentActivity() {
  const el = document.getElementById("mlRecentActivity");
  if (!el) return;

  const recent = _quizRecords.slice().reverse().slice(0, 8);
  if (recent.length === 0) {
    el.innerHTML = `<p class="nb-ml-empty-text">No quiz activity yet. <a href="/htmls/quiz_htmls/class9-10maths.html">Try a quiz</a> to get started.</p>`;
    return;
  }

  el.innerHTML = recent.map(r => `
    <div class="nb-ml-recent-item">
      <div class="nb-ml-recent-icon">
        <i class="bi bi-check2-circle"></i>
      </div>
      <div class="nb-ml-recent-info">
        <strong>${esc(r.chapter || r.title)}</strong>
        <span class="nb-ml-recent-sub">${esc(r.subject)} · ${esc(r.date)}</span>
      </div>
      <div class="nb-ml-recent-score ${r.scoreParsed ? (r.scoreParsed.pct >= 70 ? "nb-ml-score--good" : "nb-ml-score--low") : ""}">
        ${r.scoreParsed ? `${r.scoreParsed.pct}%` : "–"}
      </div>
    </div>`).join("");
}

// ─── WEAK TOPICS ──────────────────────────────────────────────────────────────

async function _renderWeaknesses() {
  const el = document.getElementById("mlWeaknessContent");
  if (!el) return;

  el.innerHTML = `<p class="nb-ml-loading-text"><span class="nb-ml-spinner-sm"></span> Analysing your quiz data…</p>`;

  try {
    const { report, recordCount } = await buildWeaknessReport(_user, _quizRecords);
    let studyRecommendations = [];
    try {
      const backendUrl = document.querySelector('meta[name="backend-url"]')?.content?.trim() ||
        (['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)
          ? 'http://localhost:3000'
          : 'https://neobranium.onrender.com');
      const response = await fetch(`${backendUrl}/api/learning/recommendations`, {
        headers: { Authorization: `Bearer ${await _user.getIdToken()}` }
      });
      if (!response.ok) throw new Error(`Recommendations request failed (${response.status}).`);
      const result = await response.json();
      studyRecommendations = Array.isArray(result.recommendations) ? result.recommendations : [];
    } catch (recommendationError) {
      console.error('my-learning: learning recommendations unavailable', recommendationError);
    }

    if (recordCount === 0 && studyRecommendations.length === 0) {
      el.innerHTML = `
        <div class="nb-ml-empty-block">
          <i class="bi bi-compass"></i>
          <h4>No quiz data yet</h4>
          <p>Complete a practice quiz to view personalized weakness analysis and study recommendations.</p>
          <a href="/htmls/quiz_htmls/class9-10science.html" class="nb-ml-cta-btn">Take a Quiz</a>
        </div>`;
      return;
    }

    let html = "";

    if (studyRecommendations.length > 0) {
      html += `<h3 class="nb-ml-sub-heading"><i class="bi bi-lightbulb-fill" style="color:#f59e0b"></i> Recommended next steps</h3>
        <div class="nb-ml-weakness-grid">
          ${studyRecommendations.map(item => `
            <div class="nb-ml-weak-card">
              <div class="nb-ml-weak-head">
                <span class="nb-ml-weak-subject">${esc(item.subject || "Study goal")}</span>
                <span class="nb-ml-recent-score">${item.attempts ? `${esc(item.attempts)} verified attempts` : ""}</span>
              </div>
              <strong>${esc(item.topic)}</strong>
              <p>${esc(item.action)}</p>
            </div>
          `).join("")}
        </div>`;
    }

    if (report.weakTopics.length > 0) {
      html += `<h3 class="nb-ml-sub-heading"><i class="bi bi-exclamation-triangle-fill" style="color:#f59e0b"></i> Topics Needing Attention (${report.weakTopics.length})</h3>
        <div class="nb-ml-weakness-grid">
          ${report.weakTopics.map(t => _weakCard(t, "weak")).join("")}
        </div>`;
    }

    if (report.improvingTopics.length > 0) {
      html += `<h3 class="nb-ml-sub-heading mt-4"><i class="bi bi-arrow-up-circle-fill" style="color:#10b981"></i> Improving (${report.improvingTopics.length})</h3>
        <div class="nb-ml-weakness-grid">
          ${report.improvingTopics.map(t => _weakCard(t, "improving")).join("")}
        </div>`;
    }

    if (report.strongTopics.length > 0) {
      html += `<h3 class="nb-ml-sub-heading mt-4"><i class="bi bi-check-circle-fill" style="color:#6d28d9"></i> Consistent quiz performance (${report.strongTopics.length})</h3>
        <div class="nb-ml-weakness-grid">
          ${report.strongTopics.map(t => _weakCard(t, "strong")).join("")}
        </div>`;
    }

    if (report.insufficientTopics?.length > 0) {
        html += `<h3 class="nb-ml-sub-heading mt-4"><i class="bi bi-info-circle-fill" style="color:#64748b"></i> More evidence needed (${report.insufficientTopics.length})</h3>
          <div class="nb-ml-weakness-grid">
            ${report.insufficientTopics.map(t => _weakCard(t, "insufficient")).join("")}
          </div>`;
    }

    el.innerHTML = html;
  } catch (err) {
    console.error("my-learning: weakness render error", err);
    el.innerHTML = `<p class="nb-ml-error-text">Could not load weakness analysis. Please try again later.</p>`;
  }
}

function _weakCard(topic, type) {
  const colorMap = {
    weak:      { border: "rgba(239,68,68,.3)",  bg: "rgba(239,68,68,.07)",   icon: "#ef4444" },
    improving: { border: "rgba(16,185,129,.3)", bg: "rgba(16,185,129,.07)",  icon: "#10b981" },
    strong:    { border: "rgba(99,102,241,.3)", bg: "rgba(99,102,241,.07)",  icon: "#6366f1" },
    insufficient: { border: "rgba(100,116,139,.3)", bg: "rgba(100,116,139,.07)", icon: "#64748b" }
  };
  const c = colorMap[type];
  const trendIcon = topic.improvingTrend ? "bi-arrow-up-short" : topic.decliningTrend ? "bi-arrow-down-short" : "bi-dash";

  return `
    <div class="nb-ml-weak-card" style="border-color:${c.border};background:${c.bg}">
      <div class="nb-ml-weak-head">
        <span class="nb-ml-weak-subject" style="color:${c.icon}">${esc(topic.subject)}</span>
        <span class="nb-ml-weak-trend"><i class="bi ${trendIcon}"></i> ${topic.avgScore}%</span>
      </div>
      <p class="nb-ml-weak-chapter">${esc(topic.chapter)}</p>
      <p class="nb-ml-weak-reason">${esc(topic.reason)}</p>
      <div class="nb-ml-weak-foot">
        <span class="nb-ml-weak-attempts">${topic.attempts} attempt${topic.attempts > 1 ? "s" : ""}</span>
        ${type === "weak" ? `<a href="/htmls/notes.html" class="nb-ml-weak-link">Review Notes →</a>` : ""}
      </div>
    </div>`;
}

// ─── NEOEXAM PERFORMANCE ─────────────────────────────────────────────────────

function _neoExamApiBase() {
  return document.querySelector('meta[name="backend-url"]')?.content?.trim()
    || (['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)
      ? 'http://localhost:3000'
      : 'https://neobranium.onrender.com');
}

async function _neoExamRequest(path) {
  if (!_user) throw new Error('Sign in to view NeoExam performance.');
  const token = await _user.getIdToken();
  const response = await fetch(`${_neoExamApiBase()}${path}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Unable to load NeoExam data.');
  return data;
}

async function _neoExamUpdateReview(mistakeId, reviewed) {
  if (!_user) throw new Error('Sign in to update mistake review status.');
  const token = await _user.getIdToken();
  const response = await fetch(`${_neoExamApiBase()}/api/learning/neoexam/mistakes/${encodeURIComponent(mistakeId)}/review`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ reviewed })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Unable to update mistake review status.');
  return data;
}

function _neoExamFilters(extra = {}) {
  const subject = document.getElementById("neoExamSubjectFilter")?.value || "all";
  const dateFrom = document.getElementById("neoExamDateFrom")?.value || "";
  const dateTo = document.getElementById("neoExamDateTo")?.value || "";
  const params = new URLSearchParams({ subject, ...extra });
  if (dateFrom) params.set("dateFrom", dateFrom);
  if (dateTo) params.set("dateTo", dateTo);
  return params;
}

async function _loadNeoExamData() {
  if (!_neoExamLoaded) {
    const el = document.getElementById("neoExamOverviewContent");
    if (el) el.innerHTML = `<p class="nb-ml-loading-text"><span class="nb-ml-spinner-sm"></span> Loading NeoExam performance…</p>`;
  }
  try {
    _neoExamOverview = await _neoExamRequest(`/api/learning/neoexam/overview?${_neoExamFilters()}`);
    _neoExamLoaded = true;
    const subjectFilter = document.getElementById("neoExamSubjectFilter");
    if (subjectFilter) {
      const current = subjectFilter.value;
      subjectFilter.innerHTML = `<option value="all">All Subjects</option>` +
        (_neoExamOverview.subjects || []).map(subject => `<option value="${esc(subject)}">${esc(subject)}</option>`).join("");
      if ([...subjectFilter.options].some(option => option.value === current)) subjectFilter.value = current;
    }
    _renderNeoExamActiveSection();
  } catch (error) {
    console.error("my-learning: NeoExam overview load error", error);
    document.querySelectorAll("#neoExamOverviewContent, #neoExamSubjectsContent, #neoExamAnalyticsContent, #neoExamImprovementContent")
      .forEach(el => el.innerHTML = `<div class="nb-ml-empty-block"><i class="bi bi-exclamation-triangle"></i><h4>NeoExam data unavailable</h4><p>${esc(error.message)}</p><button type="button" class="nb-ml-cta-btn" data-neoexam-retry>Retry</button></div>`);
  }
}

function _renderNeoExamActiveSection() {
  const active = document.querySelector(".nb-neoexam-subtabs button.active")?.dataset.neoexamSection || "overview";
  if (active === "overview") _renderNeoExamOverview();
  if (active === "subjects") void _renderNeoExamSubjects();
  if (active === "common") void _renderNeoExamCommon();
  if (active === "analytics") _renderNeoExamAnalytics();
  if (active === "improvement") void _renderNeoExamImprovement();
}

function _renderNeoExamOverview() {
  const el = document.getElementById("neoExamOverviewContent");
  if (!el || !_neoExamOverview) return;
  const overview = _neoExamOverview.overview;
  if (!overview || (!overview.generatedPapers && !overview.evaluatedPapers)) {
    el.innerHTML = `
      <div class="nb-ml-empty-block">
        <i class="bi bi-file-earmark-text"></i>
        <h4>No evaluated examinations yet</h4>
        <p>Generate and evaluate a NeoExam paper to populate this performance section.</p>
        <a href="/htmls/question-paper_generator-ai/ai-generate.html" class="nb-ml-cta-btn">Open NeoExam</a>
      </div>`;
    return;
  }

  const subjectRows = overview.subjectPerformance.map(item => `
    <div class="nb-ml-analytics-row">
      <div class="nb-ml-analytics-label"><strong>${esc(item.subject)}</strong><span>${item.evaluatedPapers} evaluated paper${item.evaluatedPapers === 1 ? "" : "s"}</span></div>
      <div class="nb-ml-analytics-bar-wrap"><div class="nb-ml-analytics-bar" style="width:${item.averagePercentage ?? 0}%;background:${(item.averagePercentage ?? 0) >= 75 ? "#10b981" : (item.averagePercentage ?? 0) >= 55 ? "#d97706" : "#ef4444"}"></div></div>
      <span class="nb-ml-analytics-pct">${item.averagePercentage === null ? "–" : `${item.averagePercentage}%`}</span>
    </div>`).join("");

  el.innerHTML = `
    <div class="nb-neoexam-summary-grid">
      <div class="nb-ml-analytics-stat"><strong>${overview.evaluatedPapers}</strong><span>Evaluated Papers</span></div>
      <div class="nb-ml-analytics-stat"><strong>${overview.averagePercentage === null ? "–" : `${overview.averagePercentage}%`}</strong><span>Average Percentage</span></div>
      <div class="nb-ml-analytics-stat"><strong>${overview.totalQuestions}</strong><span>Questions Evaluated</span></div>
      <div class="nb-ml-analytics-stat"><strong>${overview.identifiedMistakes}</strong><span>Identified Mistakes</span></div>
    </div>
    <div class="nb-neoexam-status-grid">
      <div><strong>${overview.correctAnswers}</strong><span>Correct</span></div>
      <div><strong>${overview.partiallyCorrectAnswers}</strong><span>Partial</span></div>
      <div><strong>${overview.incorrectAnswers}</strong><span>Incorrect</span></div>
      <div><strong>${overview.unansweredQuestions}</strong><span>Unanswered</span></div>
      <div><strong>${overview.reviewRequiredAnswers}</strong><span>Review Required</span></div>
      <div><strong>${overview.generatedPapers}</strong><span>Generated Only</span></div>
    </div>
    <h3 class="nb-ml-sub-heading mt-4">Subject Performance</h3>
    <div class="nb-ml-analytics-bars">${subjectRows || "<p class='nb-ml-empty-text'>No subject data for this filter.</p>"}</div>
    <h3 class="nb-ml-sub-heading mt-4">Recent Examination History</h3>
    <div class="nb-neoexam-history">
      ${overview.recentPapers.map(paper => `
        <a class="nb-neoexam-history-row" href="/htmls/question-paper_generator-ai/ai-generate.html?paperId=${encodeURIComponent(paper.paperId)}">
          <div><strong>${esc(paper.title || paper.subject)}</strong><span>${esc(paper.subject)} · ${esc(paper.chapter)} · ${esc(paper.date || "Date unavailable")}</span></div>
          <b>${paper.percentage}%</b>
        </a>`).join("")}
    </div>`;
}

async function _renderNeoExamSubjects() {
  const el = document.getElementById("neoExamSubjectsContent");
  if (!el) return;
  el.innerHTML = `<p class="nb-ml-loading-text"><span class="nb-ml-spinner-sm"></span> Loading mistake books…</p>`;
  try {
    const subject = document.getElementById("neoExamSubjectFilter")?.value || "all";
    const params = _neoExamFilters({ limit: "100", sort: "recent" });
    if (subject !== "all") params.set("subject", subject);
    const data = await _neoExamRequest(`/api/learning/neoexam/mistakes?${params}`);
    if (!data.mistakes.length) {
      el.innerHTML = `<div class="nb-ml-empty-block"><i class="bi bi-check2-circle"></i><h4>No MistakeBook entries found</h4><p>No identifiable mistakes matched the current filters.</p></div>`;
      return;
    }
    const subjects = [...new Set(data.mistakes.map(mistake => mistake.subject))].sort();
    el.innerHTML = subjects.map(subjectName => {
      const entries = data.mistakes.filter(mistake => mistake.subject === subjectName);
      const chapters = [...new Set(entries.map(entry => entry.chapter))].sort();
      return `
        <article class="nb-neoexam-mistakebook">
          <header><div><h3>${esc(subjectName)} MistakeBook</h3><span>${entries.length} identified mistake${entries.length === 1 ? "" : "s"}</span></div></header>
          ${chapters.map(chapter => {
            const chapterEntries = entries.filter(entry => entry.chapter === chapter);
            const categories = [...new Set(chapterEntries.map(entry => entry.category))].sort();
            return `<div class="nb-neoexam-chapter-group">
              <h4>${esc(chapter)} <span>${chapterEntries.length}</span></h4>
              ${categories.map(category => `<span class="nb-neoexam-category-tag">${esc(category)} · ${chapterEntries.filter(entry => entry.category === category).length}</span>`).join("")}
              ${chapterEntries.slice(0, 6).map(entry => _neoExamMistakeCard(entry)).join("")}
            </div>`;
          }).join("")}
        </article>`;
    }).join("");
  } catch (error) {
    el.innerHTML = `<p class="nb-ml-error-text">${esc(error.message)}</p>`;
  }
}

function _neoExamMistakeCard(entry) {
  return `
    <article class="nb-neoexam-mistake-card">
      <header>
        <span class="nb-neoexam-mistake-status">${esc(entry.category)}</span>
        ${entry.repeated ? '<span class="nb-neoexam-repeat-badge">Repeated occurrence</span>' : '<span class="nb-neoexam-repeat-badge">First/ungrouped occurrence</span>'}
      </header>
      <h4>Q${entry.questionNumber || "?"} · ${esc(entry.title || entry.subject)}</h4>
      ${entry.question ? `<p class="nb-neoexam-question">${esc(entry.question)}</p>` : ""}
      ${entry.detectedAnswer ? `<p><strong>Detected answer:</strong> ${esc(entry.detectedAnswer)}</p>` : ""}
      ${entry.whatWasCorrect ? `<p><strong>What was correct:</strong> ${esc(entry.whatWasCorrect)}</p>` : ""}
      ${entry.whatWasMissing ? `<p><strong>What was missing:</strong> ${esc(entry.whatWasMissing)}</p>` : ""}
      ${entry.rationale ? `<p><strong>Evaluation:</strong> ${esc(entry.rationale)}</p>` : ""}
      ${entry.modelAnswer ? `<div class="nb-neoexam-model-answer"><strong>Model answer:</strong> ${esc(entry.modelAnswer)}</div>` : ""}
      <footer>
        <span>${entry.marksAwarded}/${entry.maxMarks} marks · ${esc(entry.date || "Date unavailable")}</span>
        <div>
          ${entry.reviewRequired ? '<span class="nb-neoexam-review">Needs manual review</span>' : ""}
          <button type="button" class="nb-neoexam-review-btn" data-mistake-review="${entry.mistakeId}" data-reviewed="${entry.personallyReviewed ? "true" : "false"}">
            ${entry.personallyReviewed ? "Reviewed" : "Mark reviewed"}
          </button>
          <a href="/htmls/question-paper_generator-ai/ai-generate.html?paperId=${encodeURIComponent(entry.paperId)}">Open result</a>
        </div>
      </footer>
    </article>`;
}

async function _renderNeoExamCommon(page = _neoExamMistakesPage) {
  const el = document.getElementById("neoExamCommonContent");
  if (!el) return;
  el.innerHTML = `<p class="nb-ml-loading-text"><span class="nb-ml-spinner-sm"></span> Loading common mistake book…</p>`;
  try {
    const params = _neoExamFilters({
      page: String(page),
      limit: String(_neoExamMistakesLimit),
      sort: "recent"
    });
    const search = document.getElementById("neoExamMistakeSearch")?.value.trim();
    const chapter = document.getElementById("neoExamChapterFilter")?.value || "all";
    const category = document.getElementById("neoExamCategoryFilter")?.value || "all";
    if (search) params.set("search", search);
    if (chapter !== "all") params.set("chapter", chapter);
    if (category !== "all") params.set("category", category);
    _neoExamMistakesResponse = await _neoExamRequest(`/api/learning/neoexam/mistakes?${params}`);
    _neoExamMistakesPage = page;

    const chapterFilter = document.getElementById("neoExamChapterFilter");
    if (chapterFilter) {
      const current = chapterFilter.value;
      chapterFilter.innerHTML = `<option value="all">All Chapters</option>` +
        (_neoExamMistakesResponse.chapters || []).map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join("");
      if ([...chapterFilter.options].some(option => option.value === current)) chapterFilter.value = current;
    }
    const categoryFilter = document.getElementById("neoExamCategoryFilter");
    if (categoryFilter) {
      const current = categoryFilter.value;
      categoryFilter.innerHTML = `<option value="all">All Categories</option>` +
        (_neoExamMistakesResponse.categories || []).map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join("");
      if ([...categoryFilter.options].some(option => option.value === current)) categoryFilter.value = current;
    }

    if (!_neoExamMistakesResponse.mistakes.length) {
      el.innerHTML = `<div class="nb-ml-empty-block"><i class="bi bi-bookmark"></i><h4>No matching mistakes</h4><p>Try changing the subject, date or mistake filters.</p></div>`;
    } else {
      el.innerHTML = _neoExamMistakesResponse.mistakes.map(_neoExamMistakeCard).join("");
    }
    const pagination = _neoExamMistakesResponse.pagination;
    document.getElementById("neoExamMistakesPage").textContent =
      pagination.total ? `Page ${pagination.page} · ${pagination.total} entries` : "";
    document.getElementById("neoExamMistakesPrev").classList.toggle("d-none", pagination.page <= 1);
    document.getElementById("neoExamMistakesNext").classList.toggle("d-none", !pagination.hasMore);
  } catch (error) {
    el.innerHTML = `<p class="nb-ml-error-text">${esc(error.message)}</p>`;
  }
}

function _renderNeoExamAnalytics() {
  const el = document.getElementById("neoExamAnalyticsContent");
  if (!el || !_neoExamOverview) return;
  const overview = _neoExamOverview.overview;
  if (!overview?.evaluatedPapers) {
    el.innerHTML = `<div class="nb-ml-empty-block"><i class="bi bi-bar-chart"></i><h4>No examination analytics yet</h4><p>Evaluated papers are required to calculate trends and improvement comparisons.</p></div>`;
    return;
  }
  const trend = overview.trend || [];
  const width = 640;
  const height = 220;
  const left = 42;
  const right = 16;
  const top = 16;
  const bottom = 42;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const points = trend.map((item, index) => ({
    ...item,
    x: trend.length === 1 ? left + plotWidth / 2 : left + (index / (trend.length - 1)) * plotWidth,
    y: top + plotHeight - ((item.percentage || 0) / 100) * plotHeight
  }));
  const polyline = points.map(point => `${point.x},${point.y}`).join(" ");
  const circles = points.map(point => `<circle cx="${point.x}" cy="${point.y}" r="5"><title>${esc(point.date || "Date unavailable")}: ${point.percentage}%</title></circle>`).join("");
  const labels = points.filter((_, index) => index === 0 || index === points.length - 1).map(point =>
    `<text x="${point.x}" y="${height - 14}" text-anchor="middle">${esc((point.date || "").slice(5))}</text>`).join("");

  const chapterRows = (overview.chapterPerformance || []).slice(0, 12).map(item => `
    <div class="nb-neoexam-chapter-row">
      <div><strong>${esc(item.chapter)}</strong><span>${esc(item.subject)} · ${item.evaluatedPapers} paper${item.evaluatedPapers === 1 ? "" : "s"}</span></div>
      <b>${item.averagePercentage === null ? "–" : `${item.averagePercentage}%`}</b>
    </div>`).join("");

  el.innerHTML = `
    <div class="nb-neoexam-chart-card">
      <h3>Examination Percentage Trend</h3>
      <p>Chronological evaluated-paper percentages. Scores are not treated as proof of conceptual mastery.</p>
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Examination percentage trend">
        <line x1="${left}" y1="${top + plotHeight}" x2="${width - right}" y2="${top + plotHeight}"></line>
        ${[0, 25, 50, 75, 100].map(value => {
          const y = top + plotHeight - (value / 100) * plotHeight;
          return `<line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" class="nb-neoexam-grid"></line><text x="${left - 8}" y="${y + 4}" text-anchor="end">${value}%</text>`;
        }).join("")}
        ${points.length ? `<polyline points="${polyline}" fill="none"></polyline>${circles}${labels}` : ""}
      </svg>
    </div>
    <h3 class="nb-ml-sub-heading mt-4">Chapter Performance</h3>
    <div class="nb-neoexam-chapter-list">${chapterRows || "<p class='nb-ml-empty-text'>No chapter data available.</p>"}</div>`;
}

async function _renderNeoExamImprovement() {
  const el = document.getElementById("neoExamImprovementContent");
  if (!el) return;
  el.innerHTML = `<p class="nb-ml-loading-text"><span class="nb-ml-spinner-sm"></span> Calculating NeoImprovement…</p>`;
  try {
    const [recommendations, repeated] = await Promise.all([
      _neoExamRequest("/api/learning/neoexam/recommendations"),
      _neoExamRequest("/api/learning/neoexam/mistakes/repeated")
    ]);
    const cards = (recommendations.recommendations || []).map(item => `
      <article class="nb-neoexam-recommendation">
        <span>${esc(item.priority)} priority</span>
        <h3>${esc(item.subject ? `${item.subject}${item.chapter ? ` · ${item.chapter}` : ""}` : "Mistake category")}</h3>
        <p>${esc(item.evidence)}</p>
        <strong>${esc(item.action)}</strong>
      </article>`).join("");
    const repeatedCards = (repeated.groups || []).map(group => `
      <article class="nb-neoexam-recommendation">
        <span>Repeated evidence</span>
        <h3>${esc(group.subject)} · ${esc(group.chapter)}</h3>
        <p>${group.occurrenceCount} occurrences across ${group.distinctPapers} papers. Category: ${esc(group.category)}.</p>
        ${group.missingConcept ? `<strong>${esc(group.missingConcept)}</strong>` : ""}
      </article>`).join("");
    if (!cards && !repeatedCards) {
      el.innerHTML = `<div class="nb-ml-empty-block"><i class="bi bi-arrow-up-right-circle"></i><h4>Not enough evidence yet</h4><p>Complete comparable examinations to receive evidence-based improvement priorities.</p></div>`;
      return;
    }
    el.innerHTML = `${cards ? `<h3 class="nb-ml-sub-heading">Recommended revision priorities</h3><div class="nb-neoexam-recommendation-grid">${cards}</div>` : ""}
      ${repeatedCards ? `<h3 class="nb-ml-sub-heading mt-4">Repeated mistake insights</h3><div class="nb-neoexam-recommendation-grid">${repeatedCards}</div>` : ""}`;
  } catch (error) {
    el.innerHTML = `<p class="nb-ml-error-text">${esc(error.message)}</p>`;
  }
}

document.querySelectorAll(".nb-neoexam-subtabs button").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".nb-neoexam-subtabs button").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    document.querySelectorAll(".nb-neoexam-section").forEach(section => section.classList.add("d-none"));
    document.getElementById(`neoexam-${button.dataset.neoexamSection}`)?.classList.remove("d-none");
    _renderNeoExamActiveSection();
  });
});

for (const id of ["neoExamSubjectFilter", "neoExamDateFrom", "neoExamDateTo"]) {
  document.getElementById(id)?.addEventListener("change", () => {
    _neoExamLoaded = false;
    void _loadNeoExamData();
  });
}
document.getElementById("neoExamMistakeSearch")?.addEventListener("input", () => {
  clearTimeout(window.__neoExamSearchTimer);
  window.__neoExamSearchTimer = setTimeout(() => void _renderNeoExamCommon(1), 250);
});
document.getElementById("neoExamChapterFilter")?.addEventListener("change", () => void _renderNeoExamCommon(1));
document.getElementById("neoExamCategoryFilter")?.addEventListener("change", () => void _renderNeoExamCommon(1));
document.getElementById("neoExamMistakesPrev")?.addEventListener("click", () => void _renderNeoExamCommon(Math.max(1, _neoExamMistakesPage - 1)));
document.getElementById("neoExamMistakesNext")?.addEventListener("click", () => void _renderNeoExamCommon(_neoExamMistakesPage + 1));
document.addEventListener("click", async event => {
  const retry = event.target.closest("[data-neoexam-retry]");
  if (retry) {
    _neoExamLoaded = false;
    await _loadNeoExamData();
  }
  const reviewButton = event.target.closest("[data-mistake-review]");
  if (reviewButton) {
    const mistakeId = reviewButton.dataset.mistakeReview;
    const reviewed = reviewButton.dataset.reviewed !== "true";
    reviewButton.disabled = true;
    try {
      await _neoExamUpdateReview(mistakeId, reviewed);
      reviewButton.dataset.reviewed = reviewed ? "true" : "false";
      reviewButton.textContent = reviewed ? "Reviewed" : "Mark reviewed";
      reviewButton.disabled = false;
    } catch (error) {
      console.error("my-learning: mistake review update failed", error);
      reviewButton.disabled = false;
    }
  }
});

// ─── STUDY ROADMAP ─────────────────────────────────────────────────────────────

async function _renderRoadmapTab() {
  const el = document.getElementById("mlRoadmapContent");
  if (!el) return;
  el.innerHTML = `<p class="nb-ml-loading-text"><span class="nb-ml-spinner-sm"></span> Loading roadmap…</p>`;

  try {
    const goals = await getRoadmapGoals(_user);
    renderRoadmap(goals, el, _user, () => {
      _renderedTabs.delete("roadmap");
      _renderRoadmapTab();
    });
  } catch (err) {
    el.innerHTML = `<p class="nb-ml-error-text">Could not load your study roadmap.</p>`;
  }
}

// ─── REVISION LIBRARY ─────────────────────────────────────────────────────────

function _getBookmarks() {
  try {
    const raw = localStorage.getItem("neobranium_quiz_bookmarks");
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}

function _inferSubjectFromBookmark(b) {
  const id = `${b.quizPage || ""} ${b.quizTitle || ""} ${b.question || ""}`.toLowerCase();
  if (/math/.test(id)) return "Mathematics";
  if (/physics|motion|force|gravitation|work.*energy|electricity|light/.test(id)) return "Physics";
  if (/chemistry|matter|atom|reaction|acid|metal|carbon/.test(id)) return "Chemistry";
  if (/biology|life processes|tissues|heredity|food|organisms/.test(id)) return "Biology";
  return "";
}

function _renderRevision() {
  const el = document.getElementById("mlRevisionContent");
  const searchInput = document.getElementById("mlRevSearch");
  const filterSelect = document.getElementById("mlRevFilter");
  if (!el) return;

  function render() {
    const bookmarks = _getBookmarks();
    const query = (searchInput?.value || "").toLowerCase().trim();
    const subject = filterSelect?.value || "all";

    let filtered = bookmarks;
    if (subject !== "all") {
      filtered = filtered.filter(b => _inferSubjectFromBookmark(b) === subject);
    }
    if (query) {
      filtered = filtered.filter(b =>
        (b.question || "").toLowerCase().includes(query) ||
        (b.quizTitle || "").toLowerCase().includes(query)
      );
    }

    if (bookmarks.length === 0) {
      el.innerHTML = `
        <div class="nb-ml-empty-block">
          <i class="bi bi-bookmark"></i>
          <h4>No saved questions yet</h4>
          <p>During any quiz, click the bookmark icon on a question to save it here for revision.</p>
          <a href="/htmls/quiz_htmls/class10-physics-chapter-1.html" class="nb-ml-cta-btn">Try a Quiz</a>
        </div>`;
      return;
    }

    if (filtered.length === 0) {
      el.innerHTML = `<p class="nb-ml-empty-text">No questions match your filter.</p>`;
      return;
    }

    el.innerHTML = filtered.map((b, idx) => {
      const subj = _inferSubjectFromBookmark(b);
      return `
        <div class="nb-ml-rev-card" data-bm-id="${esc(b.id)}">
          <div class="nb-ml-rev-card-head">
            <div class="nb-ml-rev-tags">
              ${b.quizTitle ? `<span class="nb-ml-rev-tag">${esc(b.quizTitle)}</span>` : ""}
              ${subj ? `<span class="nb-ml-rev-tag nb-ml-rev-tag--subject">${esc(subj)}</span>` : ""}
            </div>
            <div class="nb-ml-rev-card-actions">
              <button class="nb-ml-rev-btn nb-ml-rev-btn--reveal" data-ans-id="rev-ans-${idx}" aria-expanded="false">
                <i class="bi bi-eye"></i> Answer
              </button>
              <button class="nb-ml-rev-btn nb-ml-rev-btn--delete" data-bm-id="${esc(b.id)}" title="Remove from revision library">
                <i class="bi bi-trash"></i>
              </button>
            </div>
          </div>
          <p class="nb-ml-rev-question">${esc(b.question)}</p>
          <div class="nb-ml-rev-answer d-none" id="rev-ans-${idx}">
            <strong>Correct Answer:</strong> ${esc(b.answer)}
          </div>
          <div class="nb-ml-rev-foot">
            ${b.savedAt ? `<small class="nb-ml-rev-date">Saved ${new Date(b.savedAt).toLocaleDateString()}</small>` : ""}
            ${b.quizPage ? `<a href="${safeQuizUrl(b.quizPage)}" class="nb-ml-rev-link">Retry Quiz →</a>` : ""}
          </div>
        </div>`;
    }).join("");

    // Wire reveal buttons
    el.querySelectorAll(".nb-ml-rev-btn--reveal").forEach(btn => {
      btn.addEventListener("click", () => {
        const ansEl = document.getElementById(btn.dataset.ansId);
        if (!ansEl) return;
        const hidden = ansEl.classList.contains("d-none");
        ansEl.classList.toggle("d-none", !hidden);
        btn.setAttribute("aria-expanded", String(hidden));
        btn.innerHTML = hidden
          ? `<i class="bi bi-eye-slash"></i> Hide`
          : `<i class="bi bi-eye"></i> Answer`;
      });
    });

    // Wire delete buttons
    el.querySelectorAll(".nb-ml-rev-btn--delete").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.bmId;
        let list = _getBookmarks();
        list = list.filter(b => b.id !== id);
        try { localStorage.setItem("neobranium_quiz_bookmarks", JSON.stringify(list)); } catch {}
        render();
      });
    });
  }

  render();
  searchInput?.addEventListener("input", render);
  filterSelect?.addEventListener("change", render);
}

// ─── ANALYTICS ────────────────────────────────────────────────────────────────

function _renderAnalytics() {
  const el = document.getElementById("mlAnalyticsContent");
  if (!el) return;

  if (_quizRecords.length === 0) {
    el.innerHTML = `
      <div class="nb-ml-empty-block">
        <i class="bi bi-bar-chart"></i>
        <h4>No quiz data yet</h4>
        <p>Complete quizzes to see your performance analytics here.</p>
        <a href="/htmls/quiz_htmls/class9-10maths.html" class="nb-ml-cta-btn">Start a Quiz</a>
      </div>`;
    return;
  }

  // Subject breakdown
  const subjectMap = {};
  _quizRecords.forEach(r => {
    if (!r.subject) return;
    if (!subjectMap[r.subject]) subjectMap[r.subject] = { count: 0, scores: [], chapters: new Set() };
    subjectMap[r.subject].count++;
    if (r.scoreParsed) subjectMap[r.subject].scores.push(r.scoreParsed.pct);
    if (r.chapter) subjectMap[r.subject].chapters.add(r.chapter);
  });

  const subjectRows = Object.entries(subjectMap).map(([subject, data]) => {
    const avg = data.scores.length ? Math.round(data.scores.reduce((s,v) => s+v, 0) / data.scores.length) : null;
    const barColor = avg === null ? "#6d28d9"
      : avg >= 75 ? "#10b981"
      : avg >= 55 ? "#d97706"
      : "#ef4444";
    return `
      <div class="nb-ml-analytics-row">
        <div class="nb-ml-analytics-label">
          <strong>${esc(subject)}</strong>
          <span>${data.count} quiz${data.count > 1 ? "zes" : ""} · ${data.chapters.size} chapter${data.chapters.size > 1 ? "s" : ""}</span>
        </div>
        <div class="nb-ml-analytics-bar-wrap">
          <div class="nb-ml-analytics-bar" style="width:${avg ?? 0}%;background:${barColor}" role="progressbar" aria-valuenow="${avg ?? 0}" aria-valuemin="0" aria-valuemax="100"></div>
        </div>
        <span class="nb-ml-analytics-pct" style="color:${barColor}">${avg !== null ? avg + "%" : "–"}</span>
      </div>`;
  }).join("");

  // Summary stats
  const allScored = _quizRecords.filter(r => r.scoreParsed);
  const overallAvg = allScored.length
    ? Math.round(allScored.reduce((s, r) => s + r.scoreParsed.pct, 0) / allScored.length) : null;
  const bestScore = allScored.length
    ? Math.max(...allScored.map(r => r.scoreParsed.pct)) : null;
  const chapters = new Set(_quizRecords.map(r => r.chapter).filter(Boolean));

  el.innerHTML = `
    <div class="nb-ml-analytics-summary">
      <div class="nb-ml-analytics-stat">
        <strong>${_quizRecords.length}</strong><span>Total Quizzes</span>
      </div>
      <div class="nb-ml-analytics-stat">
        <strong>${overallAvg !== null ? overallAvg + "%" : "–"}</strong><span>Average Score</span>
      </div>
      <div class="nb-ml-analytics-stat">
        <strong>${bestScore !== null ? bestScore + "%" : "–"}</strong><span>Best Score</span>
      </div>
      <div class="nb-ml-analytics-stat">
        <strong>${chapters.size}</strong><span>Chapters Covered</span>
      </div>
      <div class="nb-ml-analytics-stat">
        <strong>${_activeDays}</strong><span>Active Days</span>
      </div>
      <div class="nb-ml-analytics-stat">
        <strong>${_streak}</strong><span>Day Streak</span>
      </div>
    </div>
    <h3 class="nb-ml-sub-heading mt-4">Performance by Subject</h3>
    <div class="nb-ml-analytics-bars">
      ${subjectRows || "<p class='nb-ml-empty-text'>No scored quizzes yet.</p>"}
    </div>`;
}

// ─── ACHIEVEMENTS ─────────────────────────────────────────────────────────────

function _renderAchievements() {
  const el = document.getElementById("mlAchievementsContent");
  if (!el) return;

  const stats = buildAchievementStats({
    quizRecords: _quizRecords,
    streak: _streak,
    activeDays: _activeDays,
    taskCount: _taskCount
  });

  const evaluated = evaluateAchievements(stats);
  const earned = evaluated.filter(a => a.earned);
  const pending = evaluated.filter(a => !a.earned);

  const badgeHtml = (list, isEarned) => list.map(a => `
    <div class="nb-ml-badge ${isEarned ? "nb-ml-badge--earned" : "nb-ml-badge--locked"}">
      <div class="nb-ml-badge-icon" style="${isEarned ? `color:${a.color}` : ""}">
        <i class="bi ${a.icon}"></i>
      </div>
      <div class="nb-ml-badge-info">
        <strong>${esc(a.title)}</strong>
        <p>${esc(a.description)}</p>
      </div>
      ${isEarned ? `<i class="bi bi-check-circle-fill nb-ml-badge-check"></i>` : `<i class="bi bi-lock nb-ml-badge-lock"></i>`}
    </div>`).join("");

  el.innerHTML = `
    <div class="nb-ml-ach-summary">
      <span class="nb-ml-ach-count">${earned.length} / ${evaluated.length} achievements earned</span>
      <div class="nb-ml-ach-progress-bar">
        <div style="width:${Math.round((earned.length / evaluated.length) * 100)}%"></div>
      </div>
    </div>

    ${earned.length > 0 ? `
      <h3 class="nb-ml-sub-heading mt-4">
        <i class="bi bi-trophy-fill" style="color:#d97706"></i> Earned (${earned.length})
      </h3>
      <div class="nb-ml-badges">${badgeHtml(earned, true)}</div>` : ""}

    <h3 class="nb-ml-sub-heading mt-4">
      <i class="bi bi-lock" style="color:#6b7280"></i> Locked (${pending.length})
    </h3>
    <div class="nb-ml-badges">${badgeHtml(pending, false)}</div>`;
}
