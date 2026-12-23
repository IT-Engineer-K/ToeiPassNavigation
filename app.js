(function () {
  "use strict";

  const fromInput = document.getElementById("fromInput");
  const toInput = document.getElementById("toInput");
  const fromSuggest = document.getElementById("fromSuggest");
  const toSuggest = document.getElementById("toSuggest");
  const clearFromBtn = document.getElementById("clearFromBtn");
  const clearToBtn = document.getElementById("clearToBtn");
  const homeQuickBtn = document.getElementById("homeQuickBtn");
  const swapBtn = document.getElementById("swapBtn");
  const timeInput = document.getElementById("timeInput");
  const depModeBtn = document.getElementById("depModeBtn");
  const arrModeBtn = document.getElementById("arrModeBtn");
  const nowTimeBtn = document.getElementById("nowTimeBtn");
  const searchBtn = document.getElementById("searchBtn");
  const routeTabsContainer = document.getElementById("routeTabsContainer");
  const resultsContainer = document.getElementById("resultsContainer");
  const presetContainer = document.getElementById("presetContainer");
  const clearHistoryBtn = document.getElementById("clearHistoryBtn");

  const useToeiFreePassEl = document.getElementById("useToeiFreePass");
  const accessibleTransferEl = document.getElementById("accessibleTransfer");
  const includeToeiBusEl = document.getElementById("includeToeiBus");

  const rootScope = typeof globalThis !== "undefined" ? globalThis : window;
  if (!rootScope.OPERATORS) rootScope.OPERATORS = {};
  if (!rootScope.LINES) rootScope.LINES = {};
  if (!Array.isArray(rootScope.STATIONS)) rootScope.STATIONS = [];
  if (!Array.isArray(rootScope.EDGES)) rootScope.EDGES = [];

  const DEFAULT_PRESET_QUERIES = [
    { from: "musashi_koganei", to: "roppongi", label: "武蔵小金井 → 六本木" },
    { from: "musashi_koganei", to: "higashi_ginza", label: "武蔵小金井 → 東銀座" },
    { from: "musashi_koganei", to: "asakusa", label: "武蔵小金井 → 浅草" },
    { from: "musashi_koganei", to: "otemachi", label: "武蔵小金井 → 大手町" },
    { from: "musashi_koganei", to: "daiba", label: "武蔵小金井 → お台場" },
    { from: "musashi_koganei", to: "haneda_airport", label: "武蔵小金井 → 羽田空港" }
  ];

  const INITIAL_STATION_LABELS = {
    musashi_koganei: "武蔵小金井",
    roppongi: "六本木"
  };

  let selectedFromId = "musashi_koganei";
  let selectedToId = "roppongi";
  let timeMode = "departure";
  let currentRoutes = [];
  let currentOptions = null;
  let activeRouteIndex = 0;
  let isDataReady = rootScope.STATIONS.length > 0 && rootScope.EDGES.length > 0;
  let isDataLoading = false;
  let queryStationsApplied = false;
  let stationByIdMap = new Map();
  let stationSearchIndex = [];

  function getInitialQueryParams() {
    const search = rootScope.location && typeof rootScope.location.search === "string" ? rootScope.location.search : "";
    if (!search || typeof URLSearchParams !== "function") return null;
    try { return new URLSearchParams(search); } catch (_err) { return null; }
  }

  function applyInitialToggleQuery(params) {
    if (!params) return;
    const applyFlag = (key, el) => {
      const val = params.get(key);
      if (el && (val === "0" || val === "1")) el.checked = val === "1";
    };
    applyFlag("toei_pass", useToeiFreePassEl);
    applyFlag("toei_bus", includeToeiBusEl);
    applyFlag("easy", accessibleTransferEl);
  }

  function applySavedInitialState(params) {
    const saved = searchStateManager ? searchStateManager.loadState() : {};
    const history = historyManager ? historyManager.loadHistory() : [];
    if (typeof saved.useToeiFreePass === "boolean" && useToeiFreePassEl) useToeiFreePassEl.checked = saved.useToeiFreePass;
    if (typeof saved.accessibleTransfer === "boolean" && accessibleTransferEl) accessibleTransferEl.checked = saved.accessibleTransfer;
    if (typeof saved.includeToeiBus === "boolean" && includeToeiBusEl) includeToeiBusEl.checked = saved.includeToeiBus;
    if (saved.from && saved.to && saved.from !== saved.to) {
      selectedFromId = saved.from;
      selectedToId = saved.to;
      if (saved.fromName) INITIAL_STATION_LABELS[saved.from] = saved.fromName;
      if (saved.toName) INITIAL_STATION_LABELS[saved.to] = saved.toName;
    } else if (history.length > 0 && history[0].from !== history[0].to) {
      selectedFromId = history[0].from;
      selectedToId = history[0].to;
    }
    applyInitialToggleQuery(params);
  }

  function applyInitialStationQuery(params) {
    if (queryStationsApplied) return;
    queryStationsApplied = true;
    if (!getStationById(selectedFromId)) selectedFromId = "musashi_koganei";
    if (!getStationById(selectedToId)) selectedToId = "roppongi";
    if (params) {
      const fromId = params.get("from");
      const toId = params.get("to");
      if (fromId && getStationById(fromId)) selectedFromId = fromId;
      if (toId && getStationById(toId)) selectedToId = toId;
    }
    if (selectedFromId === selectedToId) {
      selectedFromId = "musashi_koganei";
      selectedToId = selectedFromId === "roppongi" ? "asakusa" : "roppongi";
    }
  }

  function rebuildStationIndex() {
    const stations = Array.isArray(rootScope.STATIONS) ? rootScope.STATIONS : [];
    const nextMap = new Map();
    for (let i = 0; i < stations.length; i++) {
      const st = stations[i];
      if (st && st.id) nextMap.set(st.id, st);
    }
    stationByIdMap = nextMap;
    stationSearchIndex = historyApi && typeof historyApi.buildStationSearchIndex === "function"
      ? historyApi.buildStationSearchIndex(stations)
      : [];
  }

  function getPresetQueries() {
    return Array.isArray(rootScope.PRESET_QUERIES) ? rootScope.PRESET_QUERIES : DEFAULT_PRESET_QUERIES;
  }

  const historyApi = window.RouteHistoryManagerFactory || null;
  const historyManager = historyApi
    ? historyApi.createRouteHistoryManager({ isValidStationId: (id) => Boolean(getStationById(id)) })
    : null;
  const searchStateManager = historyApi && typeof historyApi.createSearchStateManager === "function"
    ? historyApi.createSearchStateManager()
    : null;

  function persistCurrentSearchState() {
    if (!searchStateManager) return;
    const payload = {
      useToeiFreePass: Boolean(useToeiFreePassEl && useToeiFreePassEl.checked),
      accessibleTransfer: Boolean(accessibleTransferEl && accessibleTransferEl.checked),
      includeToeiBus: Boolean(includeToeiBusEl && includeToeiBusEl.checked)
    };
    if (selectedFromId && selectedToId && selectedFromId !== selectedToId) {
      payload.from = selectedFromId;
      payload.fromName = getStationName(selectedFromId);
      payload.to = selectedToId;
      payload.toName = getStationName(selectedToId);
    }
    searchStateManager.saveState(payload);
  }

  const SVG_ICONS = {
    history: '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15.5 14"></polyline></svg>',
    elevator: '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"></rect><polyline points="9 10 12 7 15 10"></polyline><polyline points="9 14 12 17 15 14"></polyline></svg>',
    alert: '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>'
  };

  const ROUTE_BADGE_LABELS = {
    "安": "最安",
    "早": "最速",
    "楽": "乗換少",
    "標準": "標準"
  };

  function resolveRouteModeLabel(route) {
    const firstBadge = route && Array.isArray(route.badges) && route.badges[0] ? route.badges[0].text : "";
    return ROUTE_BADGE_LABELS[firstBadge] || "標準";
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getStationById(id) {
    return stationByIdMap.get(id) || null;
  }

  function getStationName(id) {
    const st = getStationById(id);
    if (st) return st.name;
    return INITIAL_STATION_LABELS[id] || id;
  }

  function getStationBarrierFree(id) {
    const st = getStationById(id);
    return st && st.barrierFree ? st.barrierFree : "";
  }

  function buildSearchOptions() {
    return {
      useToeiFreePass: useToeiFreePassEl.checked,
      accessibleTransfer: accessibleTransferEl.checked,
      includeToeiBus: includeToeiBusEl.checked,
      fareType: "ic",
      timeMode,
      baseTimeMinutes: getBaseTimeMinutes()
    };
  }

  function setNowTime() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    timeInput.value = `${hh}:${mm}`;
  }

  function getBaseTimeMinutes() {
    const val = timeInput.value || "09:00";
    const [hh, mm] = val.split(":").map(Number);
    return (isNaN(hh) ? 9 : hh) * 60 + (isNaN(mm) ? 0 : mm);
  }

  function filterStations(query) {
    const stations = Array.isArray(rootScope.STATIONS) ? rootScope.STATIONS : [];
    if (historyApi && typeof historyApi.filterAndRankStations === "function") {
      return historyApi.filterAndRankStations(stationSearchIndex, stations, query);
    }
    const q = (query || "").trim().toLowerCase();
    return q ? stations.filter((st) => st.name.toLowerCase().includes(q)) : stations;
  }

  function resolveTypedStation(inputEl, currentId) {
    const typed = inputEl.value.trim();
    if (!typed) {
      return { ok: false, empty: true, typed: "" };
    }
    const exactExisting = getStationById(currentId);
    if (exactExisting && exactExisting.name === typed) {
      return { ok: true, id: exactExisting.id };
    }
    const matches = filterStations(typed);
    if (matches.length === 0) {
      return { ok: false, typed };
    }
    const picked = matches.find((s) => s.name === typed) || matches[0];
    return { ok: true, id: picked.id };
  }

  function setupAutocomplete(inputEl, suggestEl, clearBtn, getSelectedId, onSelectCallback) {
    let focusedIdx = -1;
    let currentMatches = [];
    let blurTimerId = null;

    function cancelPendingBlur() {
      if (blurTimerId !== null) {
        clearTimeout(blurTimerId);
        blurTimerId = null;
      }
    }

    function updateFocusHighlight() {
      const items = suggestEl.querySelectorAll(".suggest-item[data-id]");
      items.forEach((el, idx) => {
        el.classList.toggle("focused", idx === focusedIdx);
        if (idx === focusedIdx) {
          el.scrollIntoView({ block: "nearest" });
        }
      });
    }

    function selectStation(st) {
      if (!st) return;
      cancelPendingBlur();
      inputEl.value = st.name;
      suggestEl.classList.remove("open");
      focusedIdx = -1;
      onSelectCallback(st.id);
      persistCurrentSearchState();
      runSearch({ recordHistory: false, triggerType: "manual" });
    }

    function renderList(query) {
      if (!isDataReady) {
        currentMatches = [];
        focusedIdx = -1;
        suggestEl.innerHTML = `<div class="suggest-item" style="color:var(--muted); cursor:default;">路線データを読み込み中です...</div>`;
        suggestEl.classList.add("open");
        return;
      }
      currentMatches = filterStations(query);
      focusedIdx = -1;
      if (currentMatches.length === 0) {
        suggestEl.innerHTML = `<div class="suggest-item" style="color:var(--muted); cursor:default;">該当する駅が見つかりません</div>`;
        suggestEl.classList.add("open");
        return;
      }
      const displayMatches = currentMatches.slice(0, 60);
      suggestEl.innerHTML =
        displayMatches
          .map(
            (st) => `
          <div class="suggest-item" role="option" data-id="${escapeHtml(st.id)}">
            <span>${escapeHtml(st.name)}</span>
            <span class="suggest-area">${escapeHtml(st.area || "")}</span>
          </div>
        `
          )
          .join("") +
        (currentMatches.length > 60
          ? `<div class="suggest-item" style="color:var(--muted); cursor:default; font-size:0.76rem;">全${currentMatches.length}件中 上位60件を表示中（駅名入力で絞り込み）</div>`
          : "");
      suggestEl.classList.add("open");

      suggestEl.querySelectorAll(".suggest-item[data-id]").forEach((item) => {
        item.addEventListener("mousedown", (e) => {
          // フォーカス移動による blur 先行を防ぐ
          e.preventDefault();
        });
        item.addEventListener("click", () => {
          const id = item.getAttribute("data-id");
          const st = getStationById(id);
          selectStation(st);
        });
      });
    }

    inputEl.addEventListener("focus", () => {
      cancelPendingBlur();
      renderList(inputEl.value);
    });

    inputEl.addEventListener("input", () => {
      renderList(inputEl.value);
      const exact = currentMatches.find((st) => st.name === inputEl.value.trim());
      if (exact) {
        onSelectCallback(exact.id);
      }
    });

    inputEl.addEventListener("keydown", (e) => {
      const visibleCount = Math.min(currentMatches.length, 60);
      if (e.key === "ArrowDown") {
        if (!suggestEl.classList.contains("open")) renderList(inputEl.value);
        const count = Math.min(currentMatches.length, 60);
        if (count > 0) {
          e.preventDefault();
          focusedIdx = (focusedIdx + 1) % count;
          updateFocusHighlight();
        }
      } else if (e.key === "ArrowUp") {
        if (visibleCount > 0) {
          e.preventDefault();
          focusedIdx = focusedIdx <= 0 ? visibleCount - 1 : focusedIdx - 1;
          updateFocusHighlight();
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        const target = focusedIdx >= 0 ? currentMatches[focusedIdx] : currentMatches[0];
        if (target) {
          selectStation(target);
        }
      } else if (e.key === "Escape") {
        suggestEl.classList.remove("open");
        focusedIdx = -1;
      }
    });

    inputEl.addEventListener("blur", () => {
      cancelPendingBlur();
      const valueAtBlur = inputEl.value;
      blurTimerId = setTimeout(() => {
        blurTimerId = null;
        suggestEl.classList.remove("open");
        focusedIdx = -1;
        if (!isDataReady) return;
        if (inputEl.value !== valueAtBlur) return;
        const typed = inputEl.value.trim();
        if (!typed) {
          return;
        }
        const matches = filterStations(typed);
        if (matches.length > 0) {
          const exact = matches.find((s) => s.name === typed) || matches[0];
          inputEl.value = exact.name;
          onSelectCallback(exact.id);
        }
      }, 160);
    });

    clearBtn.addEventListener("mousedown", (e) => {
      e.preventDefault();
    });

    clearBtn.addEventListener("click", () => {
      cancelPendingBlur();
      inputEl.value = "";
      inputEl.focus();
      renderList("");
    });
  }

  function syncInputsFromState() {
    fromInput.value = getStationName(selectedFromId);
    toInput.value = getStationName(selectedToId);
  }

  function renderPresets() {
    presetContainer.textContent = "";
    const presets = getPresetQueries();
    const items = isDataReady && historyManager
      ? historyManager.buildQuickQueries(presets, getStationName)
      : presets.map((p) => ({ ...p, isHistory: false }));

    const hasHistory = items.some((item) => item.isHistory);
    if (clearHistoryBtn) {
      clearHistoryBtn.hidden = !hasHistory;
    }

    for (const p of items) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = p.isHistory ? "preset-chip is-history" : "preset-chip";
      if (p.isHistory) {
        btn.setAttribute("aria-label", `検索履歴: ${p.label}`);
        const labelSpan = document.createElement("span");
        labelSpan.textContent = p.label;
        btn.insertAdjacentHTML("beforeend", SVG_ICONS.history);
        btn.appendChild(labelSpan);
      } else {
        btn.textContent = p.label;
      }
      btn.addEventListener("click", () => {
        selectedFromId = p.from;
        selectedToId = p.to;
        syncInputsFromState();
        runSearch({ recordHistory: true, triggerType: p.isHistory ? "history" : "preset" });
      });
      presetContainer.appendChild(btn);
    }
  }

  function bindToggleStyle(checkbox, labelId) {
    const label = document.getElementById(labelId);
    const sync = () => {
      if (checkbox.checked) label.classList.add("active");
      else label.classList.remove("active");
    };
    checkbox.addEventListener("change", () => {
      sync();
      persistCurrentSearchState();
      runSearch({ recordHistory: false, triggerType: "option" });
    });
    sync();
  }

  function showValidationMessage(message) {
    routeTabsContainer.textContent = "";
    resultsContainer.textContent = "";
    const card = document.createElement("div");
    card.className = "route-card";
    card.style.padding = "20px";
    card.style.textAlign = "center";
    card.style.color = "var(--muted)";
    card.textContent = message;
    resultsContainer.appendChild(card);
  }

  function showLoadingState() {
    routeTabsContainer.textContent = "";
    resultsContainer.innerHTML = `
      <div class="route-card loading-card" role="status" aria-live="polite">
        <div class="loading-spinner" aria-hidden="true"></div>
        <div class="loading-title">全国路線データを読み込み中...</div>
        <div class="loading-sub">初回のみデータの取得に数秒かかる場合があります</div>
      </div>
    `;
  }

  function showLoadErrorState() {
    routeTabsContainer.textContent = "";
    resultsContainer.innerHTML = `
      <div class="route-card loading-card" role="alert">
        <div class="loading-title">路線データの読み込みに失敗しました</div>
        <div class="loading-sub">通信環境をご確認の上、再読み込みしてください</div>
        <button type="button" id="retryLoadBtn" class="retry-load-btn">再読み込み</button>
      </div>
    `;
    const retryBtn = document.getElementById("retryLoadBtn");
    if (retryBtn) {
      retryBtn.addEventListener("click", () => loadTransitData());
    }
  }

  function runSearch(opts = {}) {
    if (!isDataReady) {
      if (!isDataLoading) {
        loadTransitData();
      } else {
        showLoadingState();
      }
      return;
    }
    const recordHistory = Boolean(opts.recordHistory);
    const fromCheck = resolveTypedStation(fromInput, selectedFromId);
    if (!fromCheck.ok) {
      showValidationMessage(
        fromCheck.empty
          ? "出発駅を入力または候補から選択してください。"
          : `出発駅「${fromCheck.typed}」が見つかりません。候補から駅を選択してください。`
      );
      return;
    }
    const toCheck = resolveTypedStation(toInput, selectedToId);
    if (!toCheck.ok) {
      showValidationMessage(
        toCheck.empty
          ? "到着駅を入力または候補から選択してください。"
          : `到着駅「${toCheck.typed}」が見つかりません。候補から駅を選択してください。`
      );
      return;
    }

    selectedFromId = fromCheck.id;
    selectedToId = toCheck.id;
    syncInputsFromState();

    if (!selectedFromId || !selectedToId || selectedFromId === selectedToId) {
      showValidationMessage("出発駅と到着駅に異なる駅を入力してください。");
      return;
    }

    currentOptions = buildSearchOptions();
    currentRoutes = searchRoutes(selectedFromId, selectedToId, currentOptions);
    activeRouteIndex = 0;

    if (opts.triggerType && window.ToeiAnalytics && typeof window.ToeiAnalytics.trackSearch === "function") {
      window.ToeiAnalytics.trackSearch({
        trigger_type: opts.triggerType,
        use_toei_pass: currentOptions.useToeiFreePass,
        accessible_transfer: currentOptions.accessibleTransfer,
        include_toei_bus: currentOptions.includeToeiBus,
        time_mode: currentOptions.timeMode,
        result_count: currentRoutes.length
      });
    }

    if (recordHistory && historyManager && currentRoutes.length > 0) {
      persistCurrentSearchState();
      historyManager.recordSearch(selectedFromId, selectedToId);
      renderPresets();
    }

    renderRouteTabs();
    renderActiveRoute(currentOptions);
    if (hasSupportedDelayLine(currentRoutes)) {
      refreshDelayStatusAsync();
    }
  }

  function hasSupportedDelayLine(routes) {
    if (!window.DelayVoteManager || typeof DelayVoteManager.isLineSupported !== "function") {
      return true;
    }
    for (const route of routes || []) {
      for (const seg of route.segments || []) {
        if (DelayVoteManager.isLineSupported(seg.lineId)) {
          return true;
        }
      }
    }
    return false;
  }

  function getSegmentFareFlags(seg, options) {
    const lineObj = rootScope.LINES ? rootScope.LINES[seg.lineId] : null;
    const opObj = rootScope.OPERATORS ? rootScope.OPERATORS[seg.operatorId] : null;
    const isToeiFree = Boolean(seg.isToeiFree && options && options.useToeiFreePass);
    const effectiveAccuracy = seg.fareAccuracy || (lineObj && lineObj.fareAccuracy) || (opObj && opObj.fareAccuracy) || "exact";
    const isApproxFare = !isToeiFree && effectiveAccuracy === "estimated";
    const isShinkansen = Boolean(lineObj && (lineObj.isShinkansen || lineObj.requiresExpressSurcharge));
    return { isApproxFare, isShinkansen };
  }

  function getRouteFareNotes(route, options) {
    let hasApproxFare = false;
    let hasShinkansen = false;
    for (const seg of (route && route.segments) || []) {
      const flags = getSegmentFareFlags(seg, options);
      if (flags.isApproxFare) hasApproxFare = true;
      if (flags.isShinkansen) hasShinkansen = true;
    }
    const notices = [];
    if (hasApproxFare) notices.push("「概算運賃」表示の区間は、標準距離制や未対応の加算・特例等に基づく目安運賃です。実際の運賃とは異なる場合があります。");
    if (hasShinkansen) notices.push("新幹線区間の表示金額は乗車券（運賃）のみです。特急料金（指定席・自由席等）は別途必要です。");
    let headlineNote = "";
    if (hasApproxFare && hasShinkansen) headlineNote = "概算運賃含む・新幹線特急料金別";
    else if (hasApproxFare) headlineNote = "概算運賃を含む目安です";
    else if (hasShinkansen) headlineNote = "乗車券のみ（新幹線特急料金別）";
    return { hasApproxFare, hasShinkansen, headlineNote, notices };
  }

  function refreshDelayStatusAsync() {
    if (!window.DelayVoteManager || !DelayVoteManager.isConfigured()) return;
    DelayVoteManager.fetchDelayStatus()
      .then((res) => {
        if (res && res.configured && !res.fromCache && currentRoutes.length > 0) {
          renderActiveRoute(currentOptions || buildSearchOptions());
        }
      })
      .catch(() => {});
  }

  function renderDelaySegmentHtml(seg) {
    if (!window.DelayVoteManager || !DelayVoteManager.isConfigured()) return "";
    if (!seg.lineId || seg.lineId === "TRANSFER_WALK_LINE") return "";
    if (typeof DelayVoteManager.isLineSupported === "function" && !DelayVoteManager.isLineSupported(seg.lineId)) return "";
    const delayInfo = DelayVoteManager.getDelayInfo(seg.lineId);
    const remainingMin = DelayVoteManager.getCooldownRemainingMinutes(seg.lineId);
    const alertHtml = delayInfo
      ? `<div class="delay-alert-badge">${SVG_ICONS.alert}<span>遅延の報告あり（直近30分 ${Number(delayInfo.delay)}件・ユーザー投稿）</span></div>`
      : "";
    const controlsHtml = remainingMin > 0
      ? `<span class="delay-vote-cooldown">投票済み（あと約${Number(remainingMin)}分で再投稿可）</span>`
      : `<button type="button" class="delay-vote-btn delay-vote-btn-delay" data-line-id="${escapeHtml(seg.lineId)}" data-vote-status="delay">遅延を報告</button>` +
        `<button type="button" class="delay-vote-btn delay-vote-btn-normal" data-line-id="${escapeHtml(seg.lineId)}" data-vote-status="normal">通常運行</button>`;
    return `
      <div class="segment-delay-panel">
        ${alertHtml}
        <div class="delay-vote-row">${controlsHtml}</div>
        <div class="delay-vote-error" hidden></div>
        <div class="delay-disclaimer">${escapeHtml(DelayVoteManager.DISCLAIMER_JA)}</div>
      </div>
    `;
  }

  function renderRouteTabs() {
    if (!currentRoutes || currentRoutes.length === 0) {
      routeTabsContainer.textContent = "";
      return;
    }

    routeTabsContainer.innerHTML = currentRoutes
      .map((route, idx) => {
        const badgesHtml = route.badges
          .map((b) => `<span class="badge" style="background:${escapeHtml(b.color)}">${escapeHtml(b.text)}</span>`)
          .join("");
        const isActive = idx === activeRouteIndex;
        const notes = getRouteFareNotes(route, currentOptions || {});
        const approxTag = notes.hasApproxFare ? '<span class="tab-approx-tag">概算</span>' : "";
        const surchargeTag = notes.hasShinkansen ? " ・ 特急別" : "";

        return `
          <button type="button" class="route-tab ${isActive ? "active" : ""}" data-idx="${idx}" aria-pressed="${isActive}">
            <div class="tab-top">
              <span class="tab-num">ルート${idx + 1}</span>
              <span class="tab-badges">${badgesHtml}</span>
            </div>
            <div class="tab-fare">${route.totalFare}円${approxTag}</div>
            <div class="tab-sub">${route.totalMinutes}分 ・ 乗換${route.transferCount}回${surchargeTag}</div>
          </button>
        `;
      })
      .join("");

    routeTabsContainer.querySelectorAll(".route-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeRouteIndex = Number(btn.getAttribute("data-idx"));
        if (window.ToeiAnalytics && typeof window.ToeiAnalytics.trackTabSelect === "function") {
          window.ToeiAnalytics.trackTabSelect({
            route_index: activeRouteIndex,
            mode_label: resolveRouteModeLabel(currentRoutes[activeRouteIndex])
          });
        }
        renderRouteTabs();
        renderActiveRoute(currentOptions || buildSearchOptions());
      });
    });
  }

  function renderActiveRoute(options) {
    if (!currentRoutes || currentRoutes.length === 0) {
      resultsContainer.innerHTML = `
        <div class="route-card" style="padding: 20px; text-align: center; color: var(--muted);">
          条件に合う経路が見つかりませんでした。
        </div>
      `;
      return;
    }

    const route = currentRoutes[activeRouteIndex] || currentRoutes[0];
    const routeNotes = getRouteFareNotes(route, options);
    const badgesHtml = route.badges
      .map((b) => `<span class="badge" style="background:${escapeHtml(b.color)}">${escapeHtml(b.text)}</span>`)
      .join("");

    let timelineHtml = "";
    route.segments.forEach((seg, idx) => {
      const safeLineColor = escapeHtml(seg.lineColor);
      if (idx === 0) {
        const bf = getStationBarrierFree(seg.from);
        timelineHtml += `
          <div class="station-node">
            <span class="node-time">${escapeHtml(seg.depTime)}</span>
            <span class="station-dot" style="background:${safeLineColor}; box-shadow: 0 0 0 2px ${safeLineColor};"></span>
            <div class="node-body">
              <div class="node-name">${escapeHtml(getStationName(seg.from))}</div>
              ${bf ? `<span class="node-barrier-free">${SVG_ICONS.elevator}<span>${escapeHtml(bf)}</span></span>` : ""}
            </div>
          </div>
        `;
      }

      let fareDisplay = "";
      if (seg.isThroughFare) {
        fareDisplay = `<span class="segment-price ${seg.isToeiFree && options.useToeiFreePass ? "toei-free" : ""}">${seg.isToeiFree && options.useToeiFreePass ? "0円" : "乗継通算"}</span>`;
      } else {
        fareDisplay = `<span class="segment-price ${seg.fare === 0 ? "toei-free" : ""}">${seg.fare}円</span>`;
      }

      const isWalk = seg.lineId === "TRANSFER_WALK_LINE";
      const intermediateStops = seg.stops.slice(1, -1);
      const stopsCountText = isWalk
        ? "徒歩連絡"
        : intermediateStops.length > 0
          ? `${seg.stops.length - 1}駅（途中${intermediateStops.length}駅を表示）`
          : "直行（1区間）";

      const stopsListHtml = intermediateStops.length > 0
        ? intermediateStops.map((s) => `・${escapeHtml(getStationName(s.id))}`).join("<br/>")
        : "";

      const toBf = getStationBarrierFree(seg.to);
      const subText = isWalk
        ? `${escapeHtml(seg.dirHint || "徒歩乗換")} ・ 徒歩${seg.minutes}分 (${seg.km}km)`
        : `${escapeHtml(seg.dirHint)} ・ 乗車${seg.minutes}分 (${seg.km}km)`;
      const segFlags = getSegmentFareFlags(seg, options);
      const segBadgesHtml =
        (segFlags.isApproxFare ? '<span class="segment-fare-badge is-approx">概算運賃</span>' : "") +
        (segFlags.isShinkansen ? '<span class="segment-fare-badge is-surcharge">新幹線・特急料金別</span>' : "");

      timelineHtml += `
        <div class="segment-bar" style="border-left-color: ${safeLineColor};">
          <div class="segment-info">
            <div class="line-pill">
              <span class="line-code-badge" style="background:${safeLineColor}">${escapeHtml(seg.lineCode)}</span>
              <span>${escapeHtml(seg.lineName)}</span>
            </div>
            <span class="segment-sub">${subText}</span>
            ${intermediateStops.length > 0 ? `
              <button type="button" class="stops-toggle-btn" aria-expanded="false" data-label="${escapeHtml(stopsCountText)}">
                ▼ ${escapeHtml(stopsCountText)}
              </button>
              <div class="stops-detail-box">${stopsListHtml}</div>
            ` : `<span class="segment-sub">${escapeHtml(stopsCountText)}</span>`}
            ${renderDelaySegmentHtml(seg)}
          </div>
          <div class="segment-fare">
            ${fareDisplay}
            <span class="segment-note">${escapeHtml(seg.fareLabel)}</span>
            ${segBadgesHtml}
          </div>
        </div>
        <div class="station-node">
          <span class="node-time">${escapeHtml(seg.arrTime)}</span>
          <span class="station-dot" style="background:${safeLineColor}; box-shadow: 0 0 0 2px ${safeLineColor};"></span>
          <div class="node-body">
            <div class="node-name">${escapeHtml(getStationName(seg.to))}</div>
            ${toBf ? `<span class="node-barrier-free">${SVG_ICONS.elevator}<span>${escapeHtml(toBf)}</span></span>` : ""}
            ${seg.transferWaitMinutes ? `<div class="segment-sub" style="margin-top:2px;">乗換・移動目安 ${seg.transferWaitMinutes}分</div>` : ""}
          </div>
        </div>
      `;
    });

    resultsContainer.innerHTML = `
      <article class="route-card">
        <div class="route-header">
          <div>
            <div style="display:flex; align-items:center; gap:6px; margin-bottom:4px; flex-wrap:wrap;">
              ${badgesHtml}
              <span style="font-size:0.82rem; font-weight:800; color:var(--muted);">${escapeHtml(route.label)}</span>
            </div>
            <div class="route-time-headline">
              <span>${escapeHtml(route.departTime)}発 → ${escapeHtml(route.arriveTime)}着</span>
              <span class="route-duration-pill">${route.totalMinutes}分</span>
            </div>
          </div>
          <div class="fare-headline">
            <div class="total-fare-value">${routeNotes.hasApproxFare ? "約" : ""}${route.totalFare}円</div>
            ${routeNotes.headlineNote ? `<div class="fare-headline-note">${escapeHtml(routeNotes.headlineNote)}</div>` : ""}
          </div>
        </div>
        <div class="route-meta-bar">
          <span>乗車時間 <strong>${route.rideMinutes}分</strong></span>
          <span>乗換 <strong>${route.transferCount}回</strong>（1回${route.transferMargin}分換算）</span>
          <span>距離 <strong>${route.totalKm}km</strong></span>
        </div>
        <div class="route-time-notice" role="note">発着時刻・所要時間は標準目安であり実ダイヤとは異なります</div>
        ${routeNotes.notices.length > 0 ? `<div class="route-fare-notice" role="note">${routeNotes.notices.map((n) => `<div>${escapeHtml(n)}</div>`).join("")}</div>` : ""}
        <div class="timeline">
          ${timelineHtml}
        </div>
      </article>
    `;

    resultsContainer.querySelectorAll(".stops-toggle-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const detailBox = btn.nextElementSibling;
        const isOpen = detailBox.classList.toggle("open");
        btn.setAttribute("aria-expanded", String(isOpen));
        btn.textContent = `${isOpen ? "▲" : "▼"} ${btn.getAttribute("data-label")}`;
      });
    });

    resultsContainer.querySelectorAll(".delay-vote-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!window.DelayVoteManager || !DelayVoteManager.isConfigured()) return;
        const lineId = btn.getAttribute("data-line-id");
        const status = btn.getAttribute("data-vote-status");
        const panel = btn.closest(".segment-delay-panel");
        const row = btn.closest(".delay-vote-row");
        const errorBox = panel ? panel.querySelector(".delay-vote-error") : null;
        if (errorBox) {
          errorBox.hidden = true;
          errorBox.textContent = "";
        }
        if (row) {
          row.querySelectorAll(".delay-vote-btn").forEach((b) => { b.disabled = true; });
        }
        const result = await DelayVoteManager.submitVote(lineId, status);
        if (window.ToeiAnalytics && typeof window.ToeiAnalytics.trackDelayVote === "function") {
          const resultState = result && result.ok
            ? "ok"
            : (result && result.rateLimited ? "rate_limited" : "error");
          window.ToeiAnalytics.trackDelayVote({
            vote_status: status,
            result_state: resultState
          });
        }
        if (result && (result.ok || result.rateLimited)) {
          renderActiveRoute(currentOptions || buildSearchOptions());
        } else {
          if (row) {
            row.querySelectorAll(".delay-vote-btn").forEach((b) => { b.disabled = false; });
          }
          if (errorBox) {
            errorBox.textContent = "投票の送信に失敗しました。時間をおいて再度お試しください。";
            errorBox.hidden = false;
          }
        }
      });
    });
  }

  // イベント初期化
  setupAutocomplete(fromInput, fromSuggest, clearFromBtn, () => selectedFromId, (id) => { selectedFromId = id; });
  setupAutocomplete(toInput, toSuggest, clearToBtn, () => selectedToId, (id) => { selectedToId = id; });

  homeQuickBtn.addEventListener("mousedown", (e) => {
    e.preventDefault();
  });

  homeQuickBtn.addEventListener("click", () => {
    selectedFromId = "musashi_koganei";
    syncInputsFromState();
    persistCurrentSearchState();
    runSearch({ recordHistory: true, triggerType: "quick" });
  });

  swapBtn.addEventListener("mousedown", (e) => {
    e.preventDefault();
  });

  swapBtn.addEventListener("click", () => {
    const temp = selectedFromId;
    selectedFromId = selectedToId;
    selectedToId = temp;
    syncInputsFromState();
    persistCurrentSearchState();
    runSearch({ recordHistory: true, triggerType: "quick" });
  });

  depModeBtn.addEventListener("click", () => {
    timeMode = "departure";
    depModeBtn.classList.add("active");
    depModeBtn.setAttribute("aria-pressed", "true");
    arrModeBtn.classList.remove("active");
    arrModeBtn.setAttribute("aria-pressed", "false");
    runSearch({ recordHistory: false, triggerType: "option" });
  });

  arrModeBtn.addEventListener("click", () => {
    timeMode = "arrival";
    arrModeBtn.classList.add("active");
    arrModeBtn.setAttribute("aria-pressed", "true");
    depModeBtn.classList.remove("active");
    depModeBtn.setAttribute("aria-pressed", "false");
    runSearch({ recordHistory: false, triggerType: "option" });
  });

  nowTimeBtn.addEventListener("click", () => {
    setNowTime();
    runSearch({ recordHistory: false, triggerType: "option" });
  });

  timeInput.addEventListener("change", () => runSearch({ recordHistory: false, triggerType: "option" }));
  searchBtn.addEventListener("click", () => runSearch({ recordHistory: true, triggerType: "manual" }));

  if (clearHistoryBtn) {
    clearHistoryBtn.addEventListener("click", () => {
      if (historyManager) {
        historyManager.clearHistory();
        renderPresets();
      }
    });
  }

  const initialQueryParams = getInitialQueryParams();
  applySavedInitialState(initialQueryParams);

  bindToggleStyle(useToeiFreePassEl, "labelToeiPass");
  bindToggleStyle(accessibleTransferEl, "labelAccessible");
  bindToggleStyle(includeToeiBusEl, "labelToeiBus");

  function applyTransitBundle(bundle) {
    if (!bundle || !bundle.operators || !bundle.lines || !Array.isArray(bundle.stations) || !Array.isArray(bundle.edges)) {
      return false;
    }
    rootScope.OPERATORS = bundle.operators;
    rootScope.LINES = bundle.lines;
    rootScope.STATIONS = bundle.stations;
    rootScope.EDGES = bundle.edges;
    isDataReady = rootScope.STATIONS.length > 0 && rootScope.EDGES.length > 0;
    rebuildStationIndex();
    applyInitialStationQuery(initialQueryParams);
    return isDataReady;
  }

  function loadTransitData() {
    if (isDataLoading || typeof fetch !== "function") {
      if (!isDataReady) showLoadErrorState();
      return Promise.resolve(false);
    }
    isDataLoading = true;
    if (!isDataReady) {
      if (searchBtn) searchBtn.disabled = true;
      showLoadingState();
    }
    return fetch("./transit-data.json?v=20261221-step1")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((bundle) => {
        if (!applyTransitBundle(bundle)) {
          throw new Error("Invalid transit bundle");
        }
        isDataLoading = false;
        if (searchBtn) searchBtn.disabled = false;
        syncInputsFromState();
        renderPresets();
        runSearch({ recordHistory: false });
        return true;
      })
      .catch(() => {
        isDataLoading = false;
        if (searchBtn) searchBtn.disabled = false;
        if (!isDataReady) {
          showLoadErrorState();
        }
        return false;
      });
  }

  // 初期表示（全国9,043駅データ transit-data.json を非同期読込）
  setNowTime();
  syncInputsFromState();
  renderPresets();
  if (isDataReady) {
    rebuildStationIndex();
    applyInitialStationQuery(initialQueryParams);
    syncInputsFromState();
    runSearch({ recordHistory: false });
    if (window.location.protocol !== "file:") {
      loadTransitData();
    }
  } else {
    loadTransitData();
  }
})();
