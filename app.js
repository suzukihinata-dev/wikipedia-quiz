(() => {
  "use strict";

  const WIKI_HOST = "ja.wikipedia.org";
  const API_BASE = `https://${WIKI_HOST}/w/api.php`;
  const REST_HTML_BASE = `https://${WIKI_HOST}/api/rest_v1/page/html`;
  const REST_SUMMARY_BASE = `https://${WIKI_HOST}/api/rest_v1/page/summary`;

  const setupScreen = document.getElementById("setup-screen");
  const gameScreen = document.getElementById("game-screen");
  const targetInput = document.getElementById("target-input");
  const startBtn = document.getElementById("start-btn");
  const giveupBtn = document.getElementById("giveup-btn");
  const restartBtn = document.getElementById("restart-btn");
  const targetDisplay = document.getElementById("target-display");
  const clickCountEl = document.getElementById("click-count");
  const timerEl = document.getElementById("timer");
  const pathTrailEl = document.getElementById("path-trail");
  const articleEl = document.getElementById("article");
  const loadingEl = document.getElementById("loading");
  const errorBoxEl = document.getElementById("error-box");
  const winModal = document.getElementById("win-modal");
  const winSummaryEl = document.getElementById("win-summary");
  const winPathEl = document.getElementById("win-path");

  const state = {
    target: null,
    current: null,
    path: [],
    clicks: 0,
    startTime: null,
    timerId: null,
  };

  function setLoading(isLoading) {
    loadingEl.classList.toggle("hidden", !isLoading);
    if (isLoading) errorBoxEl.classList.add("hidden");
  }

  function showError(message) {
    errorBoxEl.textContent = message;
    errorBoxEl.classList.remove("hidden");
  }

  async function fetchRandomTitle() {
    const url = `${API_BASE}?action=query&list=random&rnnamespace=0&rnlimit=1&rnfilterredir=nonredirects&format=json&origin=*`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("ランダムページの取得に失敗しました");
    const data = await res.json();
    const item = data?.query?.random?.[0];
    if (!item) throw new Error("ランダムページの取得に失敗しました");
    return item.title;
  }

  async function fetchRandomTitleExcluding(excludeTitle) {
    for (let i = 0; i < 5; i++) {
      const title = await fetchRandomTitle();
      if (title !== excludeTitle) return title;
    }
    return fetchRandomTitle();
  }

  async function resolveTitle(rawTitle) {
    const res = await fetch(`${REST_SUMMARY_BASE}/${encodeURIComponent(rawTitle)}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.title || null;
  }

  function formatTime(ms) {
    const totalSec = Math.floor(ms / 1000);
    const min = String(Math.floor(totalSec / 60)).padStart(2, "0");
    const sec = String(totalSec % 60).padStart(2, "0");
    return `${min}:${sec}`;
  }

  function startTimer() {
    state.startTime = Date.now();
    stopTimer();
    state.timerId = setInterval(() => {
      timerEl.textContent = formatTime(Date.now() - state.startTime);
    }, 1000);
  }

  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function updateClickCount() {
    clickCountEl.textContent = String(state.clicks);
  }

  function renderTrail() {
    pathTrailEl.innerHTML = "";
    state.path.forEach((title, idx) => {
      if (idx > 0) {
        const sep = document.createElement("span");
        sep.className = "trail-sep";
        sep.textContent = "→";
        pathTrailEl.appendChild(sep);
      }
      const span = document.createElement("span");
      span.className = "trail-item";
      span.textContent = title;
      pathTrailEl.appendChild(span);
    });
    pathTrailEl.scrollLeft = pathTrailEl.scrollWidth;
  }

  function prepareLinks() {
    articleEl.querySelectorAll("a").forEach((a) => {
      const href = a.getAttribute("href") || "";
      const rel = a.getAttribute("rel") || "";
      const titleAttr = a.getAttribute("title");
      const isArticleLink =
        rel.includes("mw:WikiLink") &&
        href.startsWith("./") &&
        !href.includes("#") &&
        !!titleAttr &&
        !titleAttr.includes(":");
      a.removeAttribute("href");
      if (isArticleLink) {
        a.dataset.navTitle = titleAttr;
        a.classList.add("wiki-link");
      } else {
        a.classList.add("disabled-link");
      }
    });
  }

  function onArticleClick(e) {
    const a = e.target.closest("a");
    if (!a) return;
    e.preventDefault();
    const navTitle = a.dataset.navTitle;
    if (!navTitle) return;
    state.clicks += 1;
    updateClickCount();
    loadPage(navTitle);
  }

  async function loadPage(title) {
    setLoading(true);
    try {
      const res = await fetch(`${REST_HTML_BASE}/${encodeURIComponent(title)}`);
      if (!res.ok) throw new Error("not found");
      const htmlText = await res.text();
      const doc = new DOMParser().parseFromString(htmlText, "text/html");
      const resolvedTitle = doc.title || title;

      articleEl.replaceChildren(...Array.from(doc.body.childNodes));
      prepareLinks();

      state.current = resolvedTitle;
      state.path.push(resolvedTitle);
      renderTrail();
      setLoading(false);

      if (resolvedTitle === state.target) {
        winGame();
      }
    } catch (err) {
      setLoading(false);
      showError(`「${title}」のページを読み込めませんでした。前のページに留まっています。`);
    }
  }

  function winGame() {
    stopTimer();
    winSummaryEl.textContent = `クリック数 ${state.clicks} 回 / 時間 ${formatTime(Date.now() - state.startTime)}`;
    winPathEl.textContent = state.path.join(" → ");
    winModal.classList.remove("hidden");
  }

  function resetToSetup() {
    stopTimer();
    winModal.classList.add("hidden");
    gameScreen.classList.add("hidden");
    setupScreen.classList.remove("hidden");
    targetInput.value = "";
    articleEl.innerHTML = "";
    errorBoxEl.classList.add("hidden");
  }

  async function startGame() {
    startBtn.disabled = true;
    startBtn.textContent = "準備中...";
    try {
      let target;
      const rawInput = targetInput.value.trim();
      if (rawInput) {
        target = await resolveTitle(rawInput);
        if (!target) {
          alert(`「${rawInput}」というページは見つかりませんでした。`);
          return;
        }
      } else {
        target = await fetchRandomTitle();
      }

      const start = await fetchRandomTitleExcluding(target);

      state.target = target;
      state.current = null;
      state.path = [];
      state.clicks = 0;

      targetDisplay.textContent = target;
      updateClickCount();
      timerEl.textContent = "00:00";
      pathTrailEl.innerHTML = "";
      winModal.classList.add("hidden");

      setupScreen.classList.add("hidden");
      gameScreen.classList.remove("hidden");

      startTimer();
      await loadPage(start);
    } catch (err) {
      alert("ゲームの開始に失敗しました。もう一度お試しください。");
    } finally {
      startBtn.disabled = false;
      startBtn.textContent = "スタート";
    }
  }

  function giveUp() {
    if (confirm(`あきらめますか？目標のページは「${state.target}」でした。`)) {
      resetToSetup();
    }
  }

  startBtn.addEventListener("click", startGame);
  giveupBtn.addEventListener("click", giveUp);
  restartBtn.addEventListener("click", resetToSetup);
  articleEl.addEventListener("click", onArticleClick);
  targetInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") startGame();
  });
})();
