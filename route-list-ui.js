(function (globalScope) {
  "use strict";

  const SORT_TABS = [
    { key: "cheapest", label: "料金順", ariaLabel: "料金順で並び替え" },
    { key: "fastest", label: "時間順", ariaLabel: "時間順で並び替え" },
    { key: "easiest", label: "乗換順", ariaLabel: "乗換順で並び替え" }
  ];

  const SVG_ICONS = {
    chevronRight:
      '<svg class="rl-chevron-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>',
    stepSep:
      '<svg class="rl-step-sep-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>',
    alert:
      '<svg class="rl-delay-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>',
    walk:
      '<svg class="rl-walk-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="5" r="2"></circle><path d="M9 20l2-6 3 2v4"></path><path d="M14 14l-2-4-3 2"></path></svg>'
  };

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function createRouteListUiController(deps) {
    const doc = deps.document;
    const win = deps.window || globalScope;
    const getStationName = deps.getStationName;
    const getRouteFareNotes = deps.getRouteFareNotes;
    const onSelectSort = typeof deps.onSelectSort === "function" ? deps.onSelectSort : () => {};
    const onOpenDetail = typeof deps.onOpenDetail === "function" ? deps.onOpenDetail : () => {};
    const onReturnToList = typeof deps.onReturnToList === "function" ? deps.onReturnToList : () => {};

    const routeListSection = doc.getElementById("routeListSection");
    const routeListCount = doc.getElementById("routeListCount");
    const routeSortTabs = doc.getElementById("routeSortTabs");
    const routeListContainer = doc.getElementById("routeListContainer");
    const resultsContainer = doc.getElementById("resultsContainer");
    const backToInputBtn = doc.getElementById("backToInputBtn");
    const backToListBtn = doc.getElementById("backToListBtn");

    let subView = "list";
    let hasPushedDetailState = false;
    let bound = false;

    function syncHeaderButtons() {
      const isDetail = subView === "detail";
      if (backToInputBtn) backToInputBtn.hidden = isDetail;
      if (backToListBtn) backToListBtn.hidden = !isDetail;
      if (routeListSection) routeListSection.hidden = isDetail;
      if (resultsContainer) resultsContainer.hidden = !isDetail;
    }

    function hasDelayOnRoute(route) {
      const dvm = win && win.DelayVoteManager;
      if (!dvm || !dvm.isConfigured() || typeof dvm.getDelayInfo !== "function") return false;
      const segs = Array.isArray(route && route.segments) ? route.segments : [];
      for (let i = 0; i < segs.length; i++) {
        const lid = segs[i].lineId;
        if (!lid || lid === "TRANSFER_WALK_LINE") continue;
        if (typeof dvm.isLineSupported === "function" && !dvm.isLineSupported(lid)) continue;
        if (dvm.getDelayInfo(lid)) return true;
      }
      return false;
    }

    function renderLineSummaryHtml(route) {
      const segs = Array.isArray(route && route.segments) ? route.segments : [];
      const parts = [];
      for (let i = 0; i < segs.length; i++) {
        const seg = segs[i];
        const safeColor = escapeHtml(seg.lineColor || "#64748b");
        const isWalk = seg.lineId === "TRANSFER_WALK_LINE";
        if (isWalk) {
          parts.push(
            `<span class="rl-line-chip is-walk" style="--line-color:${safeColor}">${SVG_ICONS.walk}<span class="rl-line-name">徒歩</span></span>`
          );
        } else {
          const codeHtml = seg.lineCode
            ? `<span class="rl-line-code" style="background:${safeColor}">${escapeHtml(seg.lineCode)}</span>`
            : "";
          parts.push(
            `<span class="rl-line-chip" style="--line-color:${safeColor}">${codeHtml}<span class="rl-line-name">${escapeHtml(seg.lineName)}</span></span>`
          );
        }
        if (i < segs.length - 1) {
          parts.push(
            `<span class="rl-step-sep">${SVG_ICONS.stepSep}</span>` +
              `<span class="rl-transfer-station">${escapeHtml(getStationName(seg.to))}</span>` +
              `<span class="rl-step-sep">${SVG_ICONS.stepSep}</span>`
          );
        }
      }
      return parts.join("");
    }

    function buildCardAriaLabel(route, rank, notes) {
      const fareText = `${notes.hasApproxFare ? "約" : ""}${route.totalFare}円`;
      const lines = (route.segments || [])
        .map((s) => (s.lineId === "TRANSFER_WALK_LINE" ? "徒歩" : s.lineName))
        .join("、");
      return `候補${rank}、${route.departTime}発から${route.arriveTime}着、${route.totalMinutes}分、${fareText}、乗換${route.transferCount}回、${lines}、詳細を表示`;
    }

    function renderSortTabs(activeSort) {
      if (!routeSortTabs) return;
      routeSortTabs.textContent = "";
      for (let i = 0; i < SORT_TABS.length; i++) {
        const tab = SORT_TABS[i];
        const isSelected = tab.key === activeSort;
        const btn = doc.createElement("button");
        btn.type = "button";
        btn.className = isSelected ? "rl-sort-tab is-selected" : "rl-sort-tab";
        btn.setAttribute("role", "tab");
        btn.setAttribute("aria-selected", String(isSelected));
        btn.setAttribute("aria-label", tab.ariaLabel);
        btn.setAttribute("data-sort", tab.key);
        btn.textContent = tab.label;
        btn.addEventListener("click", () => {
          onSelectSort(tab.key);
        });
        routeSortTabs.appendChild(btn);
      }
    }

    function renderList(routes, options, activeSort) {
      if (!routeListContainer) return;
      const list = Array.isArray(routes) ? routes : [];

      if (list.length === 0) {
        if (routeListCount) routeListCount.textContent = "候補 0件";
        if (routeSortTabs) routeSortTabs.textContent = "";
        routeListContainer.innerHTML = `
          <div class="route-card rl-empty-card">
            条件に合う経路が見つかりませんでした。
          </div>
        `;
        return;
      }

      if (routeListCount) {
        routeListCount.textContent = `候補 ${list.length}件`;
      }
      renderSortTabs(activeSort || "cheapest");

      routeListContainer.textContent = "";
      for (let idx = 0; idx < list.length; idx++) {
        const route = list[idx];
        const rank = idx + 1;
        const notes = getRouteFareNotes(route, options || {});
        const badgesHtml = (route.badges || [])
          .map((b) => `<span class="badge" style="background:${escapeHtml(b.color)}">${escapeHtml(b.text)}</span>`)
          .join("");
        const delayHtml = hasDelayOnRoute(route)
          ? `<span class="rl-delay-pill">${SVG_ICONS.alert}<span>遅延報告</span></span>`
          : "";
        const fareClass = route.totalFare === 0 ? "rl-fare is-free" : "rl-fare";
        const approxTag = notes.hasApproxFare ? '<span class="rl-tag-approx">概算</span>' : "";
        const surchargeTag = notes.hasShinkansen ? '<span class="rl-tag-surcharge">特急別</span>' : "";
        const ariaLabel = buildCardAriaLabel(route, rank, notes);

        const card = doc.createElement("button");
        card.type = "button";
        card.className = "route-list-card";
        card.setAttribute("data-route-idx", String(idx));
        card.setAttribute("aria-label", ariaLabel);
        card.innerHTML = `
          <div class="rl-card-main">
            <div class="rl-row-top">
              <span class="rl-rank${rank === 1 ? " is-top" : ""}">${rank}</span>
              <span class="rl-time-range">${escapeHtml(route.departTime)} → ${escapeHtml(route.arriveTime)}</span>
              <span class="rl-duration">${route.totalMinutes}分</span>
              ${delayHtml}
            </div>
            <div class="rl-row-mid">
              <span class="${fareClass}">${notes.hasApproxFare ? "約" : ""}${route.totalFare}円</span>
              ${approxTag}
              ${surchargeTag}
              <span class="rl-transfers">乗換${route.transferCount}回</span>
              ${badgesHtml ? `<span class="rl-badges">${badgesHtml}</span>` : ""}
            </div>
            <div class="rl-row-lines">
              ${renderLineSummaryHtml(route)}
            </div>
          </div>
          <span class="rl-chevron" aria-hidden="true">${SVG_ICONS.chevronRight}</span>
        `;
        card.addEventListener("click", () => {
          openDetail(idx, { fromPopstate: false });
        });
        routeListContainer.appendChild(card);
      }
    }

    function showListView(opts = {}) {
      subView = "list";
      if (opts.fromPopstate) {
        hasPushedDetailState = false;
      }
      syncHeaderButtons();
    }

    function openDetail(routeIdx, opts = {}) {
      subView = "detail";
      onOpenDetail(routeIdx);
      syncHeaderButtons();

      const hist = win && win.history;
      if (opts.fromPopstate !== true && hist && typeof hist.pushState === "function") {
        if (!hist.state || hist.state.subView !== "detail") {
          hist.pushState({ view: "results", subView: "detail", routeIndex: routeIdx }, "");
          hasPushedDetailState = true;
        }
      }
      if (win && typeof win.scrollTo === "function") {
        try {
          win.scrollTo(0, 0);
        } catch (_err) {
          // Ignore scroll errors in non-DOM test environments
        }
      }
    }

    function returnToList() {
      if (subView !== "detail") return;
      const hist = win && win.history;
      if (hasPushedDetailState && hist && typeof hist.back === "function") {
        hasPushedDetailState = false;
        hist.back();
        return;
      }
      showListView({ fromPopstate: true });
      onReturnToList();
    }

    function bindNavigation() {
      if (bound) return;
      bound = true;
      if (backToListBtn) {
        backToListBtn.addEventListener("click", () => {
          returnToList();
        });
      }
      if (win && typeof win.addEventListener === "function") {
        win.addEventListener("popstate", (e) => {
          const state = e && e.state;
          if (subView === "detail" && state && state.view === "results" && state.subView !== "detail") {
            showListView({ fromPopstate: true });
            onReturnToList();
          } else if (subView === "list" && state && state.view === "results" && state.subView === "detail") {
            const idx = typeof state.routeIndex === "number" ? state.routeIndex : 0;
            openDetail(idx, { fromPopstate: true });
          } else if (!state || state.view !== "results") {
            subView = "list";
            hasPushedDetailState = false;
            syncHeaderButtons();
          }
        });
      }
    }

    return {
      renderList,
      showListView,
      openDetail,
      returnToList,
      getSubView: () => subView,
      bindNavigation
    };
  }

  const exported = {
    SORT_TABS,
    createRouteListUiController
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  } else {
    globalScope.RouteListUiFactory = exported;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
