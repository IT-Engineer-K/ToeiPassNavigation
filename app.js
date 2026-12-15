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

  let selectedFromId = "musashi_koganei";
  let selectedToId = "roppongi";
  let timeMode = "departure";
  let currentRoutes = [];
  let currentOptions = null;
  let activeRouteIndex = 0;

  const historyManager = window.RouteHistoryManagerFactory
    ? window.RouteHistoryManagerFactory.createRouteHistoryManager({
        isValidStationId: (id) => Boolean(getStationById(id))
      })
    : null;

  const SVG_ICONS = {
    history: '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15.5 14"></polyline></svg>',
    elevator: '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"></rect><polyline points="9 10 12 7 15 10"></polyline><polyline points="9 14 12 17 15 14"></polyline></svg>',
    alert: '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>'
  };

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getStationById(id) {
    return STATIONS.find((s) => s.id === id) || null;
  }

  function getStationName(id) {
    const st = getStationById(id);
    return st ? st.name : id;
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
    const q = (query || "").trim().toLowerCase();
    if (!q) return STATIONS;
    return STATIONS.filter((st) =>
      st.name.toLowerCase().includes(q) ||
      (st.kana && st.kana.toLowerCase().includes(q)) ||
      (st.area && st.area.toLowerCase().includes(q))
    );
  }

  function resolveTypedStation(inputEl, currentId) {
    const typed = inputEl.value.trim();
    if (!typed) {
      return { ok: true, id: currentId };
    }
    const exactExisting = STATIONS.find((s) => s.id === currentId && s.name === typed);
    if (exactExisting) {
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
      inputEl.value = st.name;
      suggestEl.classList.remove("open");
      focusedIdx = -1;
      onSelectCallback(st.id);
      runSearch({ recordHistory: true });
    }

    function renderList(query) {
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

    inputEl.addEventListener("focus", () => renderList(inputEl.value));

    inputEl.addEventListener("input", () => {
      renderList(inputEl.value);
      const exact = currentMatches.find((st) => st.name === inputEl.value.trim());
      if (exact) {
        onSelectCallback(exact.id);
      }
    });

    inputEl.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        if (!suggestEl.classList.contains("open")) renderList(inputEl.value);
        if (currentMatches.length > 0) {
          e.preventDefault();
          focusedIdx = (focusedIdx + 1) % currentMatches.length;
          updateFocusHighlight();
        }
      } else if (e.key === "ArrowUp") {
        if (currentMatches.length > 0) {
          e.preventDefault();
          focusedIdx = focusedIdx <= 0 ? currentMatches.length - 1 : focusedIdx - 1;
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
      setTimeout(() => {
        suggestEl.classList.remove("open");
        focusedIdx = -1;
        const typed = inputEl.value.trim();
        if (!typed) {
          inputEl.value = getStationName(getSelectedId());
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

    clearBtn.addEventListener("click", () => {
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
    const items = historyManager
      ? historyManager.buildQuickQueries(PRESET_QUERIES, getStationName)
      : PRESET_QUERIES.map((p) => ({ ...p, isHistory: false }));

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
        runSearch({ recordHistory: true });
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
      runSearch({ recordHistory: false });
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

  function runSearch(opts = {}) {
    const recordHistory = Boolean(opts.recordHistory);
    const fromCheck = resolveTypedStation(fromInput, selectedFromId);
    if (!fromCheck.ok) {
      showValidationMessage(`出発駅「${fromCheck.typed}」が見つかりません。候補から駅を選択してください。`);
      return;
    }
    const toCheck = resolveTypedStation(toInput, selectedToId);
    if (!toCheck.ok) {
      showValidationMessage(`到着駅「${toCheck.typed}」が見つかりません。候補から駅を選択してください。`);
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

    if (recordHistory && historyManager && currentRoutes.length > 0) {
      historyManager.recordSearch(selectedFromId, selectedToId);
      renderPresets();
    }

    renderRouteTabs();
    renderActiveRoute(currentOptions);
    refreshDelayStatusAsync();
  }

  function refreshDelayStatusAsync() {
    if (!window.DelayVoteManager || !DelayVoteManager.isConfigured()) {
      return;
    }
    DelayVoteManager.fetchDelayStatus()
      .then((res) => {
        if (res && res.configured && !res.fromCache && currentRoutes.length > 0) {
          renderActiveRoute(currentOptions || buildSearchOptions());
        }
      })
      .catch(() => {});
  }

  function renderDelaySegmentHtml(seg) {
    if (!window.DelayVoteManager || !DelayVoteManager.isConfigured()) {
      return "";
    }
    if (!seg.lineId || seg.lineId === "TRANSFER_WALK_LINE") {
      return "";
    }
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

        return `
          <button type="button" class="route-tab ${isActive ? "active" : ""}" data-idx="${idx}" aria-pressed="${isActive}">
            <div class="tab-top">
              <span class="tab-num">ルート${idx + 1}</span>
              <span class="tab-badges">${badgesHtml}</span>
            </div>
            <div class="tab-fare">${route.totalFare}円</div>
            <div class="tab-sub">${route.totalMinutes}分 ・ 乗換${route.transferCount}回</div>
          </button>
        `;
      })
      .join("");

    routeTabsContainer.querySelectorAll(".route-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeRouteIndex = Number(btn.getAttribute("data-idx"));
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
            <div class="total-fare-value">${route.totalFare}円</div>
          </div>
        </div>
        <div class="route-meta-bar">
          <span>乗車時間 <strong>${route.rideMinutes}分</strong></span>
          <span>乗換 <strong>${route.transferCount}回</strong>（1回${route.transferMargin}分換算）</span>
          <span>距離 <strong>${route.totalKm}km</strong></span>
        </div>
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

  homeQuickBtn.addEventListener("click", () => {
    selectedFromId = "musashi_koganei";
    syncInputsFromState();
    runSearch({ recordHistory: true });
  });

  swapBtn.addEventListener("click", () => {
    const temp = selectedFromId;
    selectedFromId = selectedToId;
    selectedToId = temp;
    syncInputsFromState();
    runSearch({ recordHistory: true });
  });

  depModeBtn.addEventListener("click", () => {
    timeMode = "departure";
    depModeBtn.classList.add("active");
    depModeBtn.setAttribute("aria-pressed", "true");
    arrModeBtn.classList.remove("active");
    arrModeBtn.setAttribute("aria-pressed", "false");
    runSearch({ recordHistory: false });
  });

  arrModeBtn.addEventListener("click", () => {
    timeMode = "arrival";
    arrModeBtn.classList.add("active");
    arrModeBtn.setAttribute("aria-pressed", "true");
    depModeBtn.classList.remove("active");
    depModeBtn.setAttribute("aria-pressed", "false");
    runSearch({ recordHistory: false });
  });

  nowTimeBtn.addEventListener("click", () => {
    setNowTime();
    runSearch({ recordHistory: false });
  });

  timeInput.addEventListener("change", () => runSearch({ recordHistory: false }));
  searchBtn.addEventListener("click", () => runSearch({ recordHistory: true }));

  if (clearHistoryBtn) {
    clearHistoryBtn.addEventListener("click", () => {
      if (historyManager) {
        historyManager.clearHistory();
        renderPresets();
      }
    });
  }

  bindToggleStyle(useToeiFreePassEl, "labelToeiPass");
  bindToggleStyle(accessibleTransferEl, "labelAccessible");
  bindToggleStyle(includeToeiBusEl, "labelToeiBus");

  // 初期表示（Web配信時は首都圏全駅データ transit-data.json を非同期読込して差し替え）
  setNowTime();
  syncInputsFromState();
  renderPresets();
  runSearch({ recordHistory: false });

  if (window.location.protocol !== "file:") {
    fetch("./transit-data.json")
      .then((res) => (res.ok ? res.json() : null))
      .then((bundle) => {
        if (bundle && bundle.operators && bundle.lines && Array.isArray(bundle.stations) && Array.isArray(bundle.edges)) {
          OPERATORS = bundle.operators;
          LINES = bundle.lines;
          STATIONS = bundle.stations;
          EDGES = bundle.edges;
          syncInputsFromState();
          renderPresets();
          runSearch({ recordHistory: false });
        }
      })
      .catch(() => {});
  }
})();
