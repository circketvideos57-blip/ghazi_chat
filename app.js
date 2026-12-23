/* ==========================================================================
   ghazi.ai — Interactive World General Knowledge Application
   11,012+ Offline MCQs · 196 Countries · 12 Categories · EN & اردو (RTL)
   ========================================================================== */

(function () {
  const STORE_KEY = "ghazi_ai_state_v2";
  const DEFAULT_STATE = {
    lang: "en",
    theme: "light",
    studentName: "You (Student)",
    attempted: 0,
    correct: 0,
    currentStreak: 0,
    bestStreak: 0,
    xp: 0,
    dailyDoneSeed: 0,
    catStats: {},          // { [catId]: { attempted, correct } }
    savedQuestions: [],    // array of q ids
    savedCountries: [],    // array of ISO codes
    masteredCards: [],     // array of q ids
    history: []            // [{ date, mode, category, score, total, pct, durationSec }]
  };

  let state = loadState();
  let activeView = "home";
  let randomQ = null;
  let randomAnswered = false;
  let atlasContinent = "All";
  let refTab = "orgs";
  let flashDeck = [];
  let flashIdx = 0;
  let flashFlipped = false;

  // Quiz / Exam session state
  let quizSetup = {
    mode: "practice",      // practice | exam | daily | random
    category: "all",
    level: "all",
    count: 10,
    examMins: 10
  };
  let session = null;      // null | { phase: 'run'|'result', mode, qs, idx, answers, revealed, startedAt, endAt, timerId, saved }

  const SEED_BOARD = [
    { name: "Ayesha Khan (CSS Prep)", xp: 1420, pct: 94, solved: 185 },
    { name: "Hamza Tariq (Islamabad)", xp: 1180, pct: 91, solved: 152 },
    { name: "Zainab Ali (Lahore)", xp: 940, pct: 88, solved: 124 },
    { name: "Omar Farooq (Karachi)", xp: 710, pct: 84, solved: 98 },
    { name: "Fatima Noor (Peshawar)", xp: 520, pct: 81, solved: 72 },
    { name: "Bilal Ahmed (Quetta)", xp: 340, pct: 76, solved: 48 }
  ];

  // Helpers
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (m) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
  const t = (key) => (GHAZI_I18N[state.lang] && GHAZI_I18N[state.lang][key]) || GHAZI_I18N.en[key] || key;
  const catObj = (id) => GHAZI_CATEGORIES.find((c) => c.id === id) || GHAZI_CATEGORIES[0];
  const catLabel = (id) => {
    const c = catObj(id);
    return state.lang === "ur" ? c.ur : c.en;
  };
  const qText = (q) => (state.lang === "ur" && q.q_ur) ? q.q_ur : q.q;
  const qExp = (q) => (state.lang === "ur" && q.exp_ur) ? q.exp_ur : q.exp;
  const levelLabel = (lv) => lv === "beginner" ? t("levelBeginner") : lv === "intermediate" ? t("levelIntermediate") : t("levelAdvanced");
  const formatArea = (n) => n >= 1e6 ? (n / 1e6).toFixed(2) + "M km²" : n.toLocaleString("en-US") + " km²";

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) return { ...DEFAULT_STATE, ...JSON.parse(raw) };
    } catch (_) {}
    return { ...DEFAULT_STATE };
  }
  function saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (_) {}
  }

  function getRank(xp) {
    if (xp >= 2000) return state.lang === "ur" ? "عالمی استاد" : "Grandmaster";
    if (xp >= 1000) return state.lang === "ur" ? "ماہر" : "Master";
    if (xp >= 500) return state.lang === "ur" ? "محقق" : "Researcher";
    if (xp >= 200) return state.lang === "ur" ? "طالب علم" : "Explorer";
    return state.lang === "ur" ? "مبتدی" : "Scholar";
  }

  function applyThemeAndLang() {
    document.documentElement.setAttribute("data-theme", state.theme);
    document.documentElement.setAttribute("lang", state.lang);
    document.documentElement.setAttribute("dir", state.lang === "ur" ? "rtl" : "ltr");
    $("lang-toggle").textContent = state.lang === "ur" ? "EN" : "اردو";
    $("theme-icon").innerHTML = state.theme === "dark"
      ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'
      : '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>';

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const k = el.getAttribute("data-i18n");
      el.textContent = t(k);
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      el.setAttribute("placeholder", t(el.getAttribute("data-i18n-placeholder")));
    });
  }

  function switchView(view) {
    activeView = view;
    document.querySelectorAll(".view-panel").forEach((p) => p.classList.remove("active"));
    const target = $(`view-${view}`);
    if (target) target.classList.add("active");
    document.querySelectorAll(".nav-btn").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-view") === view);
    });
    if (view === "home") renderHome();
    if (view === "quiz") renderQuizView();
    if (view === "atlas") renderAtlas();
    if (view === "reference") renderReference();
    if (view === "cards") renderFlashcard();
    if (view === "progress") renderProgress();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function recordAnswer(q, isCorrect) {
    state.attempted += 1;
    if (isCorrect) {
      state.correct += 1;
      state.currentStreak += 1;
      if (state.currentStreak > state.bestStreak) state.bestStreak = state.currentStreak;
      state.xp += q.level === "advanced" ? 20 : (q.level === "intermediate" ? 15 : 10);
    } else {
      state.currentStreak = 0;
    }
    const cs = state.catStats[q.category] || { attempted: 0, correct: 0 };
    cs.attempted += 1;
    if (isCorrect) cs.correct += 1;
    state.catStats[q.category] = cs;
    saveState();
    updateHeaderKPIs();
  }

  function updateHeaderKPIs() {
    $("header-streak").textContent = state.bestStreak;
    $("kpi-total").textContent = GHAZI_ENGINE.totalQuestions.toLocaleString("en-US");
    $("kpi-countries").textContent = GHAZI_COUNTRIES.length;
    $("kpi-attempted").textContent = state.attempted.toLocaleString("en-US");
    const acc = state.attempted ? Math.round((state.correct / state.attempted) * 100) : 0;
    $("kpi-accuracy").textContent = `${acc}%`;
    $("kpi-streak").textContent = state.bestStreak;
    $("kpi-rank").textContent = getRank(state.xp);
  }

  // ==================== HOME ====================
  function renderHome() {
    updateHeaderKPIs();
    const todaySeed = GHAZI_ENGINE.getDailySeed();
    const d = new Date();
    $("daily-date-tag").textContent = d.toLocaleDateString(state.lang === "ur" ? "ur-PK" : "en-US", {
      month: "short", day: "numeric", year: "numeric"
    });
    const dailyBtn = $("home-daily-btn");
    if (state.dailyDoneSeed === todaySeed) {
      dailyBtn.textContent = "✓ " + t("dailyDone");
      dailyBtn.className = "btn btn-secondary";
    } else {
      dailyBtn.textContent = t("dailyStart");
      dailyBtn.className = "btn btn-primary";
    }

    if (!randomQ) pickNewRandom();
    renderRandomBox();
    renderCategoryGrid();
  }

  function pickNewRandom() {
    randomQ = GHAZI_ENGINE.getRandomQuestion("all", "all");
    randomAnswered = false;
  }

  function renderRandomBox() {
    if (!randomQ) return;
    const c = catObj(randomQ.category);
    const box = $("random-q-box");
    box.innerHTML = `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
        <span class="tag tag-accent">${c.icon} ${esc(catLabel(randomQ.category))}</span>
        <span class="tag">${esc(levelLabel(randomQ.level))}</span>
      </div>
      <div class="mini-q-text">${esc(qText(randomQ))}</div>
      <div class="mini-choices">
        ${randomQ.options.map((opt, idx) => `<button type="button" class="mini-opt" data-ropt="${idx}">${esc(opt)}</button>`).join("")}
      </div>
      <div id="random-exp" style="margin-top:10px;font-size:0.84rem;color:var(--text-secondary)"></div>
    `;
    box.querySelectorAll("[data-ropt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (randomAnswered) return;
        randomAnswered = true;
        const chosen = Number(btn.getAttribute("data-ropt"));
        const isCorrect = chosen === randomQ.answer;
        recordAnswer(randomQ, isCorrect);
        box.querySelectorAll("[data-ropt]").forEach((b, i) => {
          b.disabled = true;
          if (i === randomQ.answer) b.classList.add("correct");
          else if (i === chosen) b.classList.add("wrong");
        });
        $("random-exp").innerHTML = `<strong>${isCorrect ? "✓ Correct!" : "✗ Answer: " + esc(randomQ.options[randomQ.answer])}</strong> — ${esc(qExp(randomQ))}`;
      });
    });
  }

  function renderCategoryGrid() {
    const grid = $("category-grid");
    grid.innerHTML = GHAZI_CATEGORIES.map((c) => {
      const total = GHAZI_ENGINE.categoryCounts[c.id] || 0;
      const st = state.catStats[c.id] || { attempted: 0, correct: 0 };
      const acc = st.attempted ? Math.round((st.correct / st.attempted) * 100) : 0;
      return `
        <button type="button" class="cat-card" data-launch-cat="${c.id}">
          <div class="cat-top">
            <span class="cat-icon">${c.icon}</span>
            <span class="cat-count">${total.toLocaleString()} MCQs</span>
          </div>
          <div class="cat-name">${esc(state.lang === "ur" ? c.ur : c.en)}</div>
          <div class="cat-desc">${esc(c.desc)}</div>
          <div class="progress-track"><div class="progress-fill" style="width:${Math.min(100, acc)}%"></div></div>
          <div style="display:flex;justify-content:space-between;font-size:0.74rem;color:var(--text-muted)">
            <span>${st.attempted} ${esc(t("statsAttempted"))}</span>
            <span class="mono">${acc}%</span>
          </div>
        </button>
      `;
    }).join("");
    grid.querySelectorAll("[data-launch-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        quizSetup.mode = "practice";
        quizSetup.category = btn.getAttribute("data-launch-cat");
        session = null;
        switchView("quiz");
      });
    });
  }

  // Ask ghazi.ai handler
  function handleAsk(query) {
    const res = GHAZI_ENGINE.ask(query);
    if (!res) return;
    const container = $("ask-results");
    const card = document.createElement("div");
    card.className = "answer-card";
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <span class="tag tag-accent">${esc(res.type)}</span>
        <span style="font-size:0.76rem;color:var(--text-muted)">“${esc(query)}”</span>
      </div>
      <div class="answer-title" dir="auto">${esc(res.title)}</div>
      <p class="answer-body" dir="auto">${esc(res.body)}</p>
      ${res.meta ? `<div class="kv-grid">${res.meta.map(([k, v]) => `<div><div class="kv-k">${esc(k)}</div><div class="kv-v">${esc(v)}</div></div>`).join("")}</div>` : ""}
    `;
    container.prepend(card);
    while (container.children.length > 3) container.lastChild.remove();
  }

  // ==================== QUIZ & TIMED EXAM ====================
  function stopSessionTimer() {
    if (session && session.timerId) {
      clearInterval(session.timerId);
      session.timerId = null;
    }
  }

  function startSession(overrides = {}) {
    stopSessionTimer();
    const cfg = { ...quizSetup, ...overrides };
    quizSetup = cfg;
    let qs;
    if (cfg.mode === "daily") {
      qs = GHAZI_ENGINE.getDailyQuestions();
    } else if (cfg.mode === "random") {
      qs = GHAZI_ENGINE.getQuizQuestions({ category: "all", level: cfg.level, count: cfg.count });
    } else {
      qs = GHAZI_ENGINE.getQuizQuestions({ category: cfg.category, level: cfg.level, count: cfg.count });
    }
    const now = Date.now();
    session = {
      phase: "run",
      mode: cfg.mode,
      category: cfg.mode === "daily" ? "daily" : (cfg.mode === "random" ? "all" : cfg.category),
      qs,
      idx: 0,
      answers: new Array(qs.length).fill(null),
      revealed: new Array(qs.length).fill(false),
      startedAt: now,
      endAt: cfg.mode === "exam" ? now + cfg.examMins * 60 * 1000 : null,
      timerId: null,
      saved: false
    };
    if (session.endAt) {
      session.timerId = setInterval(() => {
        if (!session || session.phase !== "run") return stopSessionTimer();
        const rem = Math.max(0, Math.ceil((session.endAt - Date.now()) / 1000));
        const el = $("exam-timer");
        if (el) {
          const mm = String(Math.floor(rem / 60)).padStart(2, "0");
          const ss = String(rem % 60).padStart(2, "0");
          el.textContent = `${mm}:${ss}`;
          el.classList.toggle("urgent", rem <= 60);
        }
        if (rem <= 0) finishSession();
      }, 1000);
    }
    renderQuizView();
  }

  function finishSession() {
    if (!session || session.phase === "result") return;
    stopSessionTimer();
    session.phase = "result";
    const total = session.qs.length;
    let score = 0;
    const durationSec = Math.max(1, Math.round((Date.now() - session.startedAt) / 1000));

    session.qs.forEach((q, i) => {
      const correct = session.answers[i] === q.answer;
      if (correct) score++;
      // In exam mode, stats weren't recorded during selection — record now
      if (session.mode === "exam" && session.answers[i] !== null) {
        recordAnswer(q, correct);
      }
    });

    const pct = Math.round((score / total) * 100);
    if (session.mode === "daily") {
      state.dailyDoneSeed = GHAZI_ENGINE.getDailySeed();
    }
    state.history.unshift({
      date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      mode: session.mode,
      category: session.category,
      score, total, pct, durationSec
    });
    state.history = state.history.slice(0, 20);
    saveState();
    renderQuizView();
  }

  function renderQuizView() {
    const wrap = $("quiz-container");
    if (!session) {
      wrap.innerHTML = `
        <div class="quiz-setup">
          <div class="field-group">
            <span class="field-label">${esc(t("modeLabel"))}</span>
            <div class="mode-tabs">
              ${[["practice", t("modePractice")], ["exam", t("modeExam")], ["daily", t("modeDaily")], ["random", t("modeRandom")]].map(([id, lbl]) =>
                `<button type="button" class="mode-btn ${quizSetup.mode === id ? "active" : ""}" data-qmode="${id}">${esc(lbl)}</button>`
              ).join("")}
            </div>
          </div>

          <div class="form-grid">
            ${quizSetup.mode === "practice" || quizSetup.mode === "exam" ? `
              <div class="field-group">
                <label class="field-label" for="qs-cat">${esc(t("categoryLabel"))}</label>
                <select id="qs-cat" class="select-input">
                  <option value="all">${esc(t("allCategories"))} (${GHAZI_ENGINE.totalQuestions.toLocaleString()})</option>
                  ${GHAZI_CATEGORIES.map(c => `<option value="${c.id}" ${quizSetup.category === c.id ? "selected" : ""}>${c.icon} ${esc(state.lang === "ur" ? c.ur : c.en)} (${GHAZI_ENGINE.categoryCounts[c.id] || 0})</option>`).join("")}
                </select>
              </div>
            ` : ""}

            ${quizSetup.mode !== "daily" ? `
              <div class="field-group">
                <label class="field-label" for="qs-lvl">${esc(t("levelLabel"))}</label>
                <select id="qs-lvl" class="select-input">
                  <option value="all" ${quizSetup.level === "all" ? "selected" : ""}>${esc(t("allLevels"))}</option>
                  <option value="beginner" ${quizSetup.level === "beginner" ? "selected" : ""}>${esc(t("levelBeginner"))}</option>
                  <option value="intermediate" ${quizSetup.level === "intermediate" ? "selected" : ""}>${esc(t("levelIntermediate"))}</option>
                  <option value="advanced" ${quizSetup.level === "advanced" ? "selected" : ""}>${esc(t("levelAdvanced"))}</option>
                </select>
              </div>
              <div class="field-group">
                <label class="field-label" for="qs-cnt">${esc(t("countLabel"))}</label>
                <select id="qs-cnt" class="select-input">
                  ${[5, 10, 20, 30, 50].map(n => `<option value="${n}" ${quizSetup.count === n ? "selected" : ""}>${n}</option>`).join("")}
                </select>
              </div>
            ` : ""}

            ${quizSetup.mode === "exam" ? `
              <div class="field-group">
                <label class="field-label" for="qs-time">${esc(t("timeLabel"))}</label>
                <select id="qs-time" class="select-input">
                  ${[5, 10, 15, 20, 30].map(m => `<option value="${m}" ${quizSetup.examMins === m ? "selected" : ""}>${m} min</option>`).join("")}
                </select>
              </div>
            ` : ""}
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between">
            <span style="font-size:0.84rem;color:var(--text-muted)">
              ${quizSetup.mode === "exam"
                ? "Strict timer · Answer navigator palette · Graded on submit (CSS/NTS/PPSC style)"
                : "Instant feedback with simple explanation · Keyboard shortcuts 1–4 & Enter"}
            </span>
            <button id="qs-start-btn" type="button" class="btn btn-primary">${esc(t("startQuiz"))}</button>
          </div>
        </div>
      `;
      wrap.querySelectorAll("[data-qmode]").forEach((b) => {
        b.addEventListener("click", () => {
          quizSetup.mode = b.getAttribute("data-qmode");
          renderQuizView();
        });
      });
      if ($("qs-cat")) $("qs-cat").addEventListener("change", (e) => quizSetup.category = e.target.value);
      if ($("qs-lvl")) $("qs-lvl").addEventListener("change", (e) => quizSetup.level = e.target.value);
      if ($("qs-cnt")) $("qs-cnt").addEventListener("change", (e) => quizSetup.count = Number(e.target.value));
      if ($("qs-time")) $("qs-time").addEventListener("change", (e) => quizSetup.examMins = Number(e.target.value));
      $("qs-start-btn").addEventListener("click", () => startSession());
      return;
    }

    if (session.phase === "result") {
      const total = session.qs.length;
      const score = session.qs.reduce((acc, q, i) => acc + (session.answers[i] === q.answer ? 1 : 0), 0);
      const pct = Math.round((score / total) * 100);
      const grade = pct >= 90 ? "A+ Distinction" : pct >= 80 ? "A Excellent" : pct >= 70 ? "B+ Strong" : pct >= 55 ? "C Passing" : "Needs Practice";
      const wrongQs = session.qs.filter((q, i) => session.answers[i] !== q.answer);

      wrap.innerHTML = `
        <div class="quiz-card">
          <div class="result-hero">
            <span class="tag tag-accent">${esc(grade)}</span>
            <div class="result-score" style="margin-top:12px">${pct}%</div>
            <p style="margin-top:8px;color:var(--text-secondary)">${score} / ${total} correct · XP: ${state.xp.toLocaleString()}</p>
          </div>

          <h3 style="font-size:1rem;margin-bottom:10px">Answer Review (${wrongQs.length} missed)</h3>
          <div class="review-list">
            ${session.qs.map((q, i) => {
              const ok = session.answers[i] === q.answer;
              return `
                <div class="review-item" style="border-inline-start:3px solid ${ok ? "var(--success)" : "var(--danger)"}">
                  <div style="font-weight:600">${i + 1}. ${esc(qText(q))}</div>
                  <div style="margin-top:4px;font-size:0.82rem;color:${ok ? "var(--success)" : "var(--danger)"}">
                    ${ok ? "✓ " : "✗ "} Your answer: ${session.answers[i] !== null ? esc(q.options[session.answers[i]]) : "Skipped"}
                    ${!ok ? ` · <strong>Correct: ${esc(q.options[q.answer])}</strong>` : ""}
                  </div>
                  <div style="margin-top:3px;font-size:0.8rem;color:var(--text-muted)">${esc(qExp(q))}</div>
                </div>
              `;
            }).join("")}
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between">
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button id="res-new-btn" class="btn btn-primary" type="button">${esc(t("startQuiz"))}</button>
              <button id="res-board-btn" class="btn btn-secondary" type="button">${esc(t("navBoard"))}</button>
            </div>
            <button id="res-setup-btn" class="btn btn-ghost" type="button">${esc(t("quitBtn"))}</button>
          </div>
        </div>
      `;
      $("res-new-btn").addEventListener("click", () => startSession());
      $("res-board-btn").addEventListener("click", () => switchView("progress"));
      $("res-setup-btn").addEventListener("click", () => { session = null; renderQuizView(); });
      return;
    }

    // Active Question View
    const q = session.qs[session.idx];
    const isExam = session.mode === "exam";
    const answered = session.answers[session.idx];
    const isRevealed = !isExam && session.revealed[session.idx];
    const isSaved = state.savedQuestions.includes(q.id);
    const pct = Math.round(((session.idx + 1) / session.qs.length) * 100);
    const keys = ["A", "B", "C", "D"];

    let timerHtml = "";
    if (isExam && session.endAt) {
      const rem = Math.max(0, Math.ceil((session.endAt - Date.now()) / 1000));
      timerHtml = `<span id="exam-timer" class="timer-pill ${rem <= 60 ? "urgent" : ""}">${String(Math.floor(rem / 60)).padStart(2, "0")}:${String(rem % 60).padStart(2, "0")}</span>`;
    }

    wrap.innerHTML = `
      <div class="quiz-card">
        <div class="quiz-top">
          <div style="display:flex;gap:7px;flex-wrap:wrap;align-items:center">
            <span class="tag tag-accent">${catObj(q.category).icon} ${esc(catLabel(q.category))}</span>
            <span class="tag">${esc(levelLabel(q.level))}</span>
            <span class="mono" style="font-weight:600">${session.idx + 1} / ${session.qs.length}</span>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            ${timerHtml}
            <button id="q-bookmark-btn" type="button" class="btn btn-sm ${isSaved ? "btn-amber" : "btn-secondary"}">${isSaved ? "★ " + esc(t("flaggedBtn")) : "☆ " + esc(t("flagBtn"))}</button>
          </div>
        </div>

        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        <h3 class="quiz-question">${esc(qText(q))}</h3>

        <div class="choices-list">
          ${q.options.map((opt, i) => {
            let cls = "choice-btn";
            if (isExam && answered === i) cls += " selected";
            if (isRevealed) {
              if (i === q.answer) cls += " correct";
              else if (i === answered) cls += " wrong";
            }
            return `
              <button type="button" class="${cls}" data-opt="${i}" ${isRevealed ? "disabled" : ""}>
                <span class="choice-key">${keys[i]}</span>
                <span>${esc(opt)}</span>
              </button>
            `;
          }).join("")}
        </div>

        ${isRevealed ? `<div class="explanation-box"><strong>${answered === q.answer ? "✓ " : "✗ "}${esc(t("explanationLabel"))}:</strong> ${esc(qExp(q))}</div>` : ""}

        ${isExam ? `
          <div class="exam-palette">
            ${session.qs.map((_, i) => `<button type="button" class="pal-btn ${i === session.idx ? "current" : (session.answers[i] !== null ? "answered" : "")}" data-jump="${i}">${i + 1}</button>`).join("")}
          </div>
        ` : ""}

        <div class="quiz-footer">
          <div style="display:flex;gap:8px">
            <button id="q-quit-btn" type="button" class="btn btn-ghost">${esc(t("quitBtn"))}</button>
            ${session.idx > 0 ? `<button id="q-prev-btn" type="button" class="btn btn-secondary">${esc(t("prevBtn"))}</button>` : ""}
          </div>
          <div style="display:flex;gap:8px">
            ${isExam ? `<button id="q-submit-exam" type="button" class="btn btn-amber">${esc(t("submitExam"))}</button>` : ""}
            ${session.idx < session.qs.length - 1
              ? `<button id="q-next-btn" type="button" class="btn btn-primary">${esc(t("nextBtn"))}</button>`
              : `<button id="q-finish-btn" type="button" class="btn btn-primary">${esc(t("finishBtn"))}</button>`}
          </div>
        </div>
      </div>
    `;

    wrap.querySelectorAll("[data-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = Number(btn.getAttribute("data-opt"));
        session.answers[session.idx] = chosen;
        if (!isExam && !session.revealed[session.idx]) {
          session.revealed[session.idx] = true;
          recordAnswer(q, chosen === q.answer);
        }
        renderQuizView();
      });
    });

    wrap.querySelectorAll("[data-jump]").forEach((b) => {
      b.addEventListener("click", () => {
        session.idx = Number(b.getAttribute("data-jump"));
        renderQuizView();
      });
    });

    $("q-bookmark-btn").addEventListener("click", () => {
      const idx = state.savedQuestions.indexOf(q.id);
      if (idx >= 0) state.savedQuestions.splice(idx, 1);
      else state.savedQuestions.push(q.id);
      saveState();
      renderQuizView();
    });
    $("q-quit-btn").addEventListener("click", () => { stopSessionTimer(); session = null; renderQuizView(); });
    if ($("q-prev-btn")) $("q-prev-btn").addEventListener("click", () => { session.idx--; renderQuizView(); });
    if ($("q-next-btn")) $("q-next-btn").addEventListener("click", () => { session.idx++; renderQuizView(); });
    if ($("q-finish-btn")) $("q-finish-btn").addEventListener("click", finishSession);
    if ($("q-submit-exam")) $("q-submit-exam").addEventListener("click", finishSession);
  }

  // ==================== WORLD ATLAS (ALL 196 COUNTRIES) ====================
  function renderAtlas() {
    const continents = ["All", "Asia", "Europe", "Africa", "North America", "South America", "Oceania"];
    $("atlas-continents").innerHTML = continents.map((cont) =>
      `<button type="button" class="pill-btn ${atlasContinent === cont ? "active" : ""}" data-cont="${cont}">${cont === "All" ? esc(t("allContinents")) : esc(GHAZI_I18N[state.lang].continents[cont] || cont)}</button>`
    ).join("");
    $("atlas-continents").querySelectorAll("[data-cont]").forEach((b) => {
      b.addEventListener("click", () => { atlasContinent = b.getAttribute("data-cont"); renderAtlas(); });
    });

    const term = ($("atlas-search").value || "").trim().toLowerCase();
    const sortBy = $("atlas-sort").value;
    let list = GHAZI_COUNTRIES.filter((c) => {
      if (atlasContinent !== "All" && c.continent !== atlasContinent) return false;
      if (!term) return true;
      return (c.name + " " + c.capital + " " + c.currency + " " + c.currencyCode + " " + c.code + " " + c.language).toLowerCase().includes(term);
    });
    if (sortBy === "pop") list.sort((a, b) => b.popM - a.popM);
    else if (sortBy === "area") list.sort((a, b) => b.area - a.area);
    else list.sort((a, b) => a.name.localeCompare(b.name));

    $("atlas-count").textContent = `${list.length} countries`;
    $("atlas-grid").innerHTML = list.length ? list.map((c) => `
      <button type="button" class="country-card" data-country="${c.code}">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="country-flag">${c.flag}</span>
          <span class="tag mono">${c.currencyCode}</span>
        </div>
        <div class="country-name">${esc(c.name)} ${state.savedCountries.includes(c.code) ? "★" : ""}</div>
        <div class="country-cap">${esc(c.capital)}</div>
        <div class="country-meta">
          <span>${esc(c.continent)}</span>
          <span class="mono">${c.popM >= 1 ? c.popM.toFixed(1) + "M" : Math.round(c.popM * 1000) + "K"}</span>
        </div>
      </button>
    `).join("") : `<div class="empty-state" style="grid-column:1/-1">No countries match "${esc(term)}".</div>`;

    $("atlas-grid").querySelectorAll("[data-country]").forEach((btn) => {
      btn.addEventListener("click", () => openCountryModal(btn.getAttribute("data-country")));
    });
  }

  function openCountryModal(code) {
    const c = GHAZI_COUNTRIES.find((x) => x.code === code);
    if (!c) return;
    const saved = state.savedCountries.includes(code);
    $("modal-flag").textContent = c.flag;
    $("modal-title").textContent = `${c.name} (${c.code})`;
    $("modal-body").innerHTML = `
      <div class="kv-grid" style="margin-top:0;padding-top:0;border-top:none">
        <div><div class="kv-k">Capital</div><div class="kv-v">${esc(c.capital)}</div></div>
        <div><div class="kv-k">Continent</div><div class="kv-v">${esc(c.continent)}</div></div>
        <div><div class="kv-k">Currency</div><div class="kv-v">${esc(c.currency)} (${c.currencyCode})</div></div>
        <div><div class="kv-k">Languages</div><div class="kv-v">${esc(c.language)}</div></div>
        <div><div class="kv-k">Population</div><div class="kv-v mono">~${c.popM >= 1 ? c.popM + "M" : Math.round(c.popM * 1000) + "K"}</div></div>
        <div><div class="kv-k">Land Area</div><div class="kv-v mono">${formatArea(c.area)}</div></div>
        <div style="grid-column:1/-1"><div class="kv-k">System of Government</div><div class="kv-v">${esc(c.gov)}</div></div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:20px">
        <button id="modal-save-btn" class="btn ${saved ? "btn-amber" : "btn-secondary"}" type="button">${saved ? "★ Saved" : "☆ Bookmark"}</button>
        <button id="modal-quiz-btn" class="btn btn-primary" type="button">Practice Capitals &amp; Currencies</button>
      </div>
    `;
    $("country-modal").classList.add("open");
    $("modal-save-btn").addEventListener("click", () => {
      const i = state.savedCountries.indexOf(code);
      if (i >= 0) state.savedCountries.splice(i, 1);
      else state.savedCountries.push(code);
      saveState();
      openCountryModal(code);
      if (activeView === "atlas") renderAtlas();
    });
    $("modal-quiz-btn").addEventListener("click", () => {
      $("country-modal").classList.remove("open");
      quizSetup.mode = "practice";
      quizSetup.category = "capitals_currencies";
      session = null;
      switchView("quiz");
    });
  }

  // ==================== REFERENCE TABLES ====================
  function renderReference() {
    document.querySelectorAll("[data-reftab]").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-reftab") === refTab);
    });
    const term = ($("ref-search").value || "").trim().toLowerCase();
    const wrap = $("ref-table-wrap");

    if (refTab === "orgs") {
      const rows = GHAZI_ORGS.filter((o) => !term || (o.abbr + " " + o.name + " " + o.hq + " " + o.focus).toLowerCase().includes(term));
      wrap.innerHTML = `<table class="data-table"><thead><tr><th>Acronym</th><th>Organization</th><th>Headquarters</th><th>Founded</th><th>Members</th><th>Mission</th></tr></thead><tbody>
        ${rows.map(o => `<tr><td><span class="tag tag-accent mono">${esc(o.abbr)}</span></td><td><strong>${esc(o.name)}</strong></td><td>${esc(o.hq)}</td><td class="mono">${o.founded}</td><td>${esc(o.members)}</td><td>${esc(o.focus)}</td></tr>`).join("")}
      </tbody></table>`;
    } else if (refTab === "records") {
      const rows = GHAZI_RECORDS.filter((r) => !term || (r.group + " " + r.title + " " + r.value + " " + r.location).toLowerCase().includes(term));
      wrap.innerHTML = `<table class="data-table"><thead><tr><th>Category</th><th>World Record</th><th>Record Holder / Value</th><th>Location / Note</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td><span class="tag tag-amber">${esc(r.group)}</span></td><td><strong>${esc(r.title)}</strong></td><td class="mono">${esc(r.value)}</td><td>${esc(r.location)}</td></tr>`).join("")}
      </tbody></table>`;
    } else {
      const rows = GHAZI_ELEMENTS.filter((e) => !term || (e[0] + " " + e[1] + " " + e[2] + " " + e[3]).toLowerCase().includes(term));
      wrap.innerHTML = `<table class="data-table"><thead><tr><th>#</th><th>Symbol</th><th>Element</th><th>Periodic Family</th></tr></thead><tbody>
        ${rows.map(e => `<tr><td class="mono">${e[0]}</td><td><span class="tag tag-accent mono">${esc(e[1])}</span></td><td><strong>${esc(e[2])}</strong></td><td>${esc(e[3])}</td></tr>`).join("")}
      </tbody></table>`;
    }
  }

  // ==================== FLASHCARDS ====================
  function initCardSelects() {
    const sel = $("card-cat-select");
    sel.innerHTML = `<option value="all">${esc(t("allCategories"))}</option>` +
      GHAZI_CATEGORIES.map(c => `<option value="${c.id}">${c.icon} ${esc(state.lang === "ur" ? c.ur : c.en)}</option>`).join("");
  }

  function rebuildFlashDeck() {
    const cat = $("card-cat-select").value || "all";
    const lvl = $("card-lvl-select").value || "all";
    flashDeck = GHAZI_ENGINE.getQuizQuestions({ category: cat, level: lvl, count: 40 });
    flashIdx = 0;
    flashFlipped = false;
  }

  function renderFlashcard() {
    if (!flashDeck.length) rebuildFlashDeck();
    const q = flashDeck[flashIdx];
    $("flashcard-el").classList.toggle("flipped", flashFlipped);
    $("card-progress").textContent = `${flashIdx + 1} / ${flashDeck.length} · ${state.masteredCards.length} mastered`;
    $("card-cat-tag").textContent = `${catObj(q.category).icon} ${catLabel(q.category)}`;
    $("card-lvl-tag").textContent = levelLabel(q.level);
    $("card-front-text").textContent = qText(q);
    $("card-back-ans").textContent = q.options[q.answer];
    $("card-back-exp").textContent = qExp(q);
  }

  // ==================== PROGRESS & LEADERBOARD ====================
  function renderProgress() {
    $("student-name-input").value = state.studentName === "You (Student)" ? "" : state.studentName;
    const myAcc = state.attempted ? Math.round((state.correct / state.attempted) * 100) : 0;
    const board = [
      ...SEED_BOARD,
      { name: state.studentName, xp: state.xp, pct: myAcc, solved: state.attempted, me: true }
    ].sort((a, b) => b.xp - a.xp || b.pct - a.pct);

    $("leaderboard-wrap").innerHTML = `<table class="data-table"><thead><tr><th>#</th><th>Student</th><th>XP</th><th>Accuracy</th><th>Solved</th></tr></thead><tbody>
      ${board.map((r, i) => `<tr class="${r.me ? "me-row" : ""}"><td class="mono">${i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1}</td><td>${esc(r.name)}</td><td class="mono">${r.xp.toLocaleString()}</td><td class="mono">${r.pct}%</td><td class="mono">${r.solved}</td></tr>`).join("")}
    </tbody></table>`;

    $("mastery-list").innerHTML = GHAZI_CATEGORIES.map((c) => {
      const st = state.catStats[c.id] || { attempted: 0, correct: 0 };
      const acc = st.attempted ? Math.round((st.correct / st.attempted) * 100) : 0;
      return `
        <div class="mastery-row">
          <div style="display:flex;justify-content:space-between;font-size:0.86rem">
            <span>${c.icon} ${esc(state.lang === "ur" ? c.ur : c.en)}</span>
            <span class="mono">${st.correct}/${st.attempted} (${acc}%)</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${acc}%"></div></div>
        </div>
      `;
    }).join("");

    $("history-list").innerHTML = state.history.length
      ? state.history.map((h) => `
          <div class="mastery-row" style="display:flex;justify-content:space-between;align-items:center;font-size:0.86rem">
            <div><strong>${esc(h.mode.toUpperCase())}</strong> · <span style="color:var(--text-muted)">${esc(h.date)} (${h.durationSec}s)</span></div>
            <span class="tag ${h.pct >= 70 ? "tag-success" : "tag-amber"} mono">${h.score}/${h.total} (${h.pct}%)</span>
          </div>
        `).join("")
      : `<div class="empty-state">No quizzes completed yet. Launch your first session!</div>`;

    const savedQs = state.savedQuestions.map(id => GHAZI_ENGINE.bank.find(q => q.id === id)).filter(Boolean);
    const savedCs = state.savedCountries.map(code => GHAZI_COUNTRIES.find(c => c.code === code)).filter(Boolean);
    $("saved-list").innerHTML = (savedQs.length || savedCs.length)
      ? `
        ${savedCs.map(c => `<div class="mastery-row" style="font-size:0.86rem">${c.flag} <strong>${esc(c.name)}</strong> — ${esc(c.capital)} (${esc(c.currencyCode)})</div>`).join("")}
        ${savedQs.map(q => `<div class="mastery-row" style="font-size:0.84rem"><strong>${esc(qText(q))}</strong><div style="color:var(--accent)">Ans: ${esc(q.options[q.answer])}</div></div>`).join("")}
      `
      : `<div class="empty-state">Bookmark questions during quizzes or countries in the Atlas to review them offline.</div>`;
  }

  // ==================== EVENT WIRING ====================
  function bindEvents() {
    document.querySelectorAll(".nav-btn").forEach((b) => {
      b.addEventListener("click", () => switchView(b.getAttribute("data-view")));
    });
    $("brand-home-btn").addEventListener("click", () => switchView("home"));

    $("lang-toggle").addEventListener("click", () => {
      state.lang = state.lang === "en" ? "ur" : "en";
      saveState();
      applyThemeAndLang();
      initCardSelects();
      switchView(activeView);
    });

    $("theme-toggle").addEventListener("click", () => {
      state.theme = state.theme === "light" ? "dark" : "light";
      saveState();
      applyThemeAndLang();
    });

    $("ask-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const val = $("ask-input").value.trim();
      if (!val) return;
      handleAsk(val);
      $("ask-input").value = "";
    });
    document.querySelectorAll("[data-prompt]").forEach((b) => {
      b.addEventListener("click", () => handleAsk(b.getAttribute("data-prompt")));
    });

    $("home-daily-btn").addEventListener("click", () => { startSession({ mode: "daily" }); switchView("quiz"); });
    $("home-exam-btn").addEventListener("click", () => { quizSetup.mode = "exam"; session = null; switchView("quiz"); });
    $("random-next-btn").addEventListener("click", () => { pickNewRandom(); renderRandomBox(); });

    $("atlas-search").addEventListener("input", renderAtlas);
    $("atlas-sort").addEventListener("change", renderAtlas);
    $("modal-close").addEventListener("click", () => $("country-modal").classList.remove("open"));
    $("country-modal").addEventListener("click", (e) => {
      if (e.target === $("country-modal")) $("country-modal").classList.remove("open");
    });

    document.querySelectorAll("[data-reftab]").forEach((b) => {
      b.addEventListener("click", () => { refTab = b.getAttribute("data-reftab"); renderReference(); });
    });
    $("ref-search").addEventListener("input", renderReference);

    $("card-cat-select").addEventListener("change", () => { rebuildFlashDeck(); renderFlashcard(); });
    $("card-lvl-select").addEventListener("change", () => { rebuildFlashDeck(); renderFlashcard(); });
    $("flashcard-stage").addEventListener("click", () => { flashFlipped = !flashFlipped; renderFlashcard(); });
    $("card-prev-btn").addEventListener("click", () => { flashIdx = (flashIdx - 1 + flashDeck.length) % flashDeck.length; flashFlipped = false; renderFlashcard(); });
    $("card-next-btn").addEventListener("click", () => { flashIdx = (flashIdx + 1) % flashDeck.length; flashFlipped = false; renderFlashcard(); });
    $("card-shuffle-btn").addEventListener("click", () => { rebuildFlashDeck(); renderFlashcard(); });
    $("card-review-btn").addEventListener("click", () => { flashIdx = (flashIdx + 1) % flashDeck.length; flashFlipped = false; renderFlashcard(); });
    $("card-know-btn").addEventListener("click", () => {
      const q = flashDeck[flashIdx];
      if (q && !state.masteredCards.includes(q.id)) {
        state.masteredCards.push(q.id);
        state.xp += 5;
        saveState();
      }
      flashIdx = (flashIdx + 1) % flashDeck.length;
      flashFlipped = false;
      renderFlashcard();
      updateHeaderKPIs();
    });

    $("name-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const val = $("student-name-input").value.trim();
      if (val) { state.studentName = val; saveState(); renderProgress(); }
    });

    $("export-btn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ghazi-ai-progress.json";
      a.click();
      URL.revokeObjectURL(url);
    });

    $("reset-btn").addEventListener("click", () => {
      if (confirm("Reset all ghazi.ai progress, bookmarks, and quiz history?")) {
        state = { ...DEFAULT_STATE, theme: state.theme, lang: state.lang };
        saveState();
        updateHeaderKPIs();
        renderProgress();
      }
    });

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) return;
      if (activeView === "quiz" && session && session.phase === "run") {
        const k = e.key.toLowerCase();
        const map = { "1": 0, "a": 0, "2": 1, "b": 1, "3": 2, "c": 2, "4": 3, "d": 3 };
        if (k in map && (session.mode === "exam" || !session.revealed[session.idx])) {
          const btn = document.querySelector(`[data-opt="${map[k]}"]`);
          if (btn) btn.click();
        } else if (e.key === "Enter") {
          const next = $("q-next-btn") || $("q-finish-btn");
          if (next) next.click();
        }
      } else if (activeView === "cards") {
        if (e.code === "Space") { e.preventDefault(); flashFlipped = !flashFlipped; renderFlashcard(); }
        if (e.key === "ArrowRight") $("card-next-btn").click();
        if (e.key === "ArrowLeft") $("card-prev-btn").click();
      } else if (e.key === "Escape") {
        $("country-modal").classList.remove("open");
      }
    });
  }

  // Register offline Service Worker (gracefully skipped on file://)
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  // Initialize
  applyThemeAndLang();
  initCardSelects();
  bindEvents();
  renderHome();
})();
