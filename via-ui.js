(function (globalScope) {
  "use strict";

  const MAX_VIA_STATIONS = 3;

  const SVG_ICONS = {
    back: '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>',
    plus: '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>',
    starOutline: '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>',
    starFilled: '<svg class="ui-icon" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>',
    close: '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>'
  };

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function createViaUiController(deps) {
    const doc = deps.document;
    const win = deps.window || globalScope;
    const getIsDataReady = deps.isDataReady;
    const filterStations = deps.filterStations;
    const getStationById = deps.getStationById;
    const getStationName = deps.getStationName;
    const getSelectedFromId = deps.getSelectedFromId;
    const getSelectedToId = deps.getSelectedToId;
    const favoriteViaManager = deps.favoriteViaManager;
    const onStateChanged = deps.onStateChanged;

    const searchInputView = doc.getElementById("searchInputView");
    const searchResultsView = doc.getElementById("searchResultsView");
    const backToInputBtn = doc.getElementById("backToInputBtn");
    const resultsConditionSummary = doc.getElementById("resultsConditionSummary");
    const resultsConditionMeta = doc.getElementById("resultsConditionMeta");
    const viaRowsContainer = doc.getElementById("viaRowsContainer");
    const addViaBtn = doc.getElementById("addViaBtn");
    const favoriteViaSection = doc.getElementById("favoriteViaSection");
    const favoriteViaContainer = doc.getElementById("favoriteViaContainer");
    const formValidationBox = doc.getElementById("formValidationBox");
    const dataLoadStatus = doc.getElementById("dataLoadStatus");

    let viaSlots = [];
    let currentView = "input";
    let hasPushedResultsState = false;
    let hasRenderedResults = false;
    let popstateBound = false;

    function resolveTypedStation(inputEl, currentId) {
      const typed = String(inputEl && inputEl.value ? inputEl.value : "").trim();
      if (!typed) {
        return { ok: false, empty: true, typed: "" };
      }
      const exactExisting = getStationById(currentId);
      if (exactExisting && exactExisting.name === typed) {
        return { ok: true, id: exactExisting.id };
      }
      const matches = filterStations(typed);
      if (matches.length === 0) {
        return { ok: false, empty: false, typed };
      }
      const picked = matches.find((s) => s.name === typed) || matches[0];
      return { ok: true, id: picked.id };
    }

    function setupAutocomplete(inputEl, suggestEl, clearBtn, opts = {}) {
      if (!inputEl || !suggestEl) return;
      const onSelect = typeof opts.onSelect === "function" ? opts.onSelect : () => {};
      const onClear = typeof opts.onClear === "function" ? opts.onClear : () => {};
      const onTypedChange = typeof opts.onTypedChange === "function" ? opts.onTypedChange : () => {};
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
          if (idx === focusedIdx && typeof el.scrollIntoView === "function") {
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
        onSelect(st.id);
        onStateChanged();
      }

      function renderList(query) {
        if (!getIsDataReady()) {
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
        const typed = inputEl.value.trim();
        const exact = currentMatches.find((st) => st.name === typed);
        if (exact) {
          onSelect(exact.id);
          onStateChanged();
        } else {
          onTypedChange(inputEl.value);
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
          if (!getIsDataReady()) return;
          if (inputEl.value !== valueAtBlur) return;
          const typed = inputEl.value.trim();
          if (!typed) return;
          const matches = filterStations(typed);
          if (matches.length > 0) {
            const exact = matches.find((s) => s.name === typed) || matches[0];
            inputEl.value = exact.name;
            onSelect(exact.id);
            onStateChanged();
          }
        }, 160);
      });

      if (clearBtn) {
        clearBtn.addEventListener("mousedown", (e) => {
          e.preventDefault();
        });
        clearBtn.addEventListener("click", () => {
          cancelPendingBlur();
          inputEl.value = "";
          onClear();
          inputEl.focus();
          renderList("");
        });
      }
    }

    function getViaIds() {
      const ids = [];
      const seen = new Set();
      for (const slot of viaSlots) {
        const id = typeof slot.id === "string" ? slot.id.trim() : "";
        if (!id || seen.has(id)) continue;
        seen.add(id);
        ids.push(id);
        if (ids.length >= MAX_VIA_STATIONS) break;
      }
      return ids;
    }

    function setViaIds(ids) {
      const list = Array.isArray(ids) ? ids : [];
      const seen = new Set();
      const next = [];
      for (const raw of list) {
        if (typeof raw !== "string") continue;
        const id = raw.trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        next.push({ id, query: getStationName(id) });
        if (next.length >= MAX_VIA_STATIONS) break;
      }
      viaSlots = next;
      renderViaRows();
      renderFavoriteViaChips();
    }

    function addViaSlot(stationId = "") {
      if (viaSlots.length >= MAX_VIA_STATIONS) {
        showValidationMessage(`途中駅は最大${MAX_VIA_STATIONS}駅まで指定できます。`);
        return false;
      }
      clearValidationMessage();
      const cleanId = typeof stationId === "string" ? stationId.trim() : "";
      viaSlots.push({
        id: cleanId,
        query: cleanId ? getStationName(cleanId) : ""
      });
      renderViaRows();
      renderFavoriteViaChips();
      onStateChanged();
      return true;
    }

    function removeViaSlot(index) {
      if (index < 0 || index >= viaSlots.length) return;
      viaSlots.splice(index, 1);
      clearValidationMessage();
      renderViaRows();
      renderFavoriteViaChips();
      onStateChanged();
    }

    function reverseViaSlots() {
      if (viaSlots.length > 1) {
        viaSlots.reverse();
        renderViaRows();
        renderFavoriteViaChips();
      }
    }

    function syncViaInputNames() {
      for (const slot of viaSlots) {
        if (slot.id) {
          slot.query = getStationName(slot.id);
        }
      }
      renderViaRows();
      renderFavoriteViaChips();
    }

    function resolveViaSlots() {
      const resolvedIds = [];
      const seen = new Set();
      const fromId = getSelectedFromId();
      const toId = getSelectedToId();

      for (let i = 0; i < viaSlots.length; i++) {
        const slot = viaSlots[i];
        const typed = String(slot.inputEl ? slot.inputEl.value : slot.query || "").trim();
        if (!typed) continue;
        const check = resolveTypedStation({ value: typed }, slot.id);
        if (!check.ok) {
          return {
            ok: false,
            message: `途中駅「${check.typed}」が見つかりません。候補から駅を選択してください。`
          };
        }
        slot.id = check.id;
        slot.query = getStationName(check.id);
        if (check.id === fromId || check.id === toId || seen.has(check.id)) {
          continue;
        }
        seen.add(check.id);
        resolvedIds.push(check.id);
        if (resolvedIds.length >= MAX_VIA_STATIONS) break;
      }

      viaSlots = resolvedIds.map((id) => ({ id, query: getStationName(id) }));
      renderViaRows();
      renderFavoriteViaChips();
      return { ok: true, ids: resolvedIds };
    }

    function getFavoriteSet() {
      if (!favoriteViaManager) return new Set();
      return new Set(favoriteViaManager.loadFavorites());
    }

    function renderViaRows() {
      if (!viaRowsContainer) return;
      viaRowsContainer.textContent = "";
      const favSet = getFavoriteSet();

      viaSlots.forEach((slot, idx) => {
        const row = doc.createElement("div");
        row.className = "station-row via-row";
        row.setAttribute("data-via-index", String(idx));

        const label = doc.createElement("span");
        label.className = "station-label via-label";
        label.textContent = `経由${idx + 1}`;

        const wrapper = doc.createElement("div");
        wrapper.className = "autocomplete-wrapper";

        const input = doc.createElement("input");
        input.type = "text";
        input.className = "station-input via-input";
        input.placeholder = "途中駅を入力（任意）";
        input.autocomplete = "off";
        input.setAttribute("aria-label", `途中駅 ${idx + 1}`);
        input.value = slot.id ? getStationName(slot.id) : (slot.query || "");
        slot.inputEl = input;

        const clearBtn = doc.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "clear-input-btn via-clear-btn";
        clearBtn.setAttribute("aria-label", `途中駅 ${idx + 1} をクリア`);
        clearBtn.textContent = "×";

        const suggestEl = doc.createElement("div");
        suggestEl.className = "suggest-list";
        suggestEl.setAttribute("role", "listbox");

        wrapper.appendChild(input);
        wrapper.appendChild(clearBtn);
        wrapper.appendChild(suggestEl);

        const isFav = Boolean(slot.id && favSet.has(slot.id));
        const favBtn = doc.createElement("button");
        favBtn.type = "button";
        favBtn.className = isFav ? "via-icon-btn via-fav-btn is-favorite" : "via-icon-btn via-fav-btn";
        const favAria = isFav ? "よく使う途中駅から解除" : "よく使う途中駅に登録";
        favBtn.setAttribute("aria-label", favAria);
        favBtn.setAttribute("aria-pressed", String(isFav));
        favBtn.title = favAria;
        favBtn.disabled = !slot.id;
        favBtn.insertAdjacentHTML("beforeend", isFav ? SVG_ICONS.starFilled : SVG_ICONS.starOutline);

        favBtn.addEventListener("click", () => {
          if (!favoriteViaManager || !slot.id) return;
          favoriteViaManager.toggleFavorite(slot.id);
          renderViaRows();
          renderFavoriteViaChips();
        });

        const removeBtn = doc.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "via-icon-btn via-remove-btn";
        removeBtn.setAttribute("aria-label", `途中駅 ${idx + 1} を削除`);
        removeBtn.title = "途中駅を削除";
        removeBtn.insertAdjacentHTML("beforeend", SVG_ICONS.close);
        removeBtn.addEventListener("click", () => {
          removeViaSlot(idx);
        });

        row.appendChild(label);
        row.appendChild(wrapper);
        row.appendChild(favBtn);
        row.appendChild(removeBtn);
        viaRowsContainer.appendChild(row);

        setupAutocomplete(input, suggestEl, clearBtn, {
          onSelect: (stationId) => {
            slot.id = stationId;
            slot.query = getStationName(stationId);
            const nowFav = getFavoriteSet().has(stationId);
            favBtn.disabled = false;
            favBtn.classList.toggle("is-favorite", nowFav);
            favBtn.setAttribute("aria-pressed", String(nowFav));
            favBtn.setAttribute("aria-label", nowFav ? "よく使う途中駅から解除" : "よく使う途中駅に登録");
            favBtn.innerHTML = nowFav ? SVG_ICONS.starFilled : SVG_ICONS.starOutline;
            clearValidationMessage();
            renderFavoriteViaChips();
          },
          onTypedChange: (text) => {
            slot.query = text;
            if (!text.trim() || text.trim() !== getStationName(slot.id)) {
              slot.id = "";
              favBtn.disabled = true;
              favBtn.classList.remove("is-favorite");
              favBtn.setAttribute("aria-pressed", "false");
              favBtn.innerHTML = SVG_ICONS.starOutline;
            }
          },
          onClear: () => {
            slot.id = "";
            slot.query = "";
            favBtn.disabled = true;
            favBtn.classList.remove("is-favorite");
            favBtn.setAttribute("aria-pressed", "false");
            favBtn.innerHTML = SVG_ICONS.starOutline;
            clearValidationMessage();
            renderFavoriteViaChips();
            onStateChanged();
          }
        });
      });

      if (addViaBtn) {
        const atLimit = viaSlots.length >= MAX_VIA_STATIONS;
        addViaBtn.disabled = atLimit;
        addViaBtn.setAttribute("aria-disabled", String(atLimit));
        addViaBtn.textContent = "";
        addViaBtn.insertAdjacentHTML("beforeend", SVG_ICONS.plus);
        const labelSpan = doc.createElement("span");
        labelSpan.textContent = atLimit ? `途中駅を追加（上限${MAX_VIA_STATIONS}駅）` : "途中駅を追加";
        addViaBtn.appendChild(labelSpan);
      }
    }

    function applyFavoriteViaStation(stationId) {
      clearValidationMessage();
      const existingIdx = viaSlots.findIndex((s) => s.id === stationId);
      if (existingIdx >= 0) {
        removeViaSlot(existingIdx);
        return;
      }
      if (stationId === getSelectedFromId() || stationId === getSelectedToId()) {
        showValidationMessage("出発駅または到着駅と同じ駅は途中駅に追加できません。");
        return;
      }
      const emptyIdx = viaSlots.findIndex((s) => !s.id && !(s.query || "").trim());
      if (emptyIdx >= 0) {
        viaSlots[emptyIdx] = { id: stationId, query: getStationName(stationId) };
        renderViaRows();
        renderFavoriteViaChips();
        onStateChanged();
        return;
      }
      if (viaSlots.length >= MAX_VIA_STATIONS) {
        showValidationMessage(`途中駅は最大${MAX_VIA_STATIONS}駅まで指定できます。`);
        return;
      }
      addViaSlot(stationId);
    }

    function renderFavoriteViaChips() {
      if (!favoriteViaContainer || !favoriteViaSection) return;
      const favorites = favoriteViaManager ? favoriteViaManager.loadFavorites() : [];
      favoriteViaContainer.textContent = "";
      favoriteViaSection.hidden = favorites.length === 0;
      if (favorites.length === 0) return;

      const activeViaSet = new Set(getViaIds());
      for (const stationId of favorites) {
        const stName = getStationName(stationId);
        const isActive = activeViaSet.has(stationId);
        const group = doc.createElement("div");
        group.className = isActive ? "fav-via-chip-group is-selected" : "fav-via-chip-group";

        const chipBtn = doc.createElement("button");
        chipBtn.type = "button";
        chipBtn.className = isActive ? "fav-via-chip is-selected" : "fav-via-chip";
        chipBtn.setAttribute("aria-pressed", String(isActive));
        chipBtn.setAttribute("aria-label", `${stName}を途中駅に${isActive ? "解除" : "追加"}`);
        chipBtn.insertAdjacentHTML("beforeend", SVG_ICONS.starFilled);
        const textSpan = doc.createElement("span");
        textSpan.textContent = stName;
        chipBtn.appendChild(textSpan);
        chipBtn.addEventListener("click", () => {
          applyFavoriteViaStation(stationId);
        });

        const delBtn = doc.createElement("button");
        delBtn.type = "button";
        delBtn.className = "fav-via-remove-btn";
        delBtn.setAttribute("aria-label", `${stName}をよく使う途中駅から登録解除`);
        delBtn.title = "登録解除";
        delBtn.insertAdjacentHTML("beforeend", SVG_ICONS.close);
        delBtn.addEventListener("click", () => {
          if (favoriteViaManager) {
            favoriteViaManager.removeFavorite(stationId);
            renderViaRows();
            renderFavoriteViaChips();
          }
        });

        group.appendChild(chipBtn);
        group.appendChild(delBtn);
        favoriteViaContainer.appendChild(group);
      }
    }

    function showValidationMessage(message) {
      if (!formValidationBox) return;
      formValidationBox.textContent = String(message || "");
      formValidationBox.hidden = !message;
    }

    function clearValidationMessage() {
      if (!formValidationBox) return;
      formValidationBox.textContent = "";
      formValidationBox.hidden = true;
    }

    function setDataLoadStatus({ loading = false, error = false, onRetry = null } = {}) {
      if (!dataLoadStatus) return;
      dataLoadStatus.textContent = "";
      if (loading) {
        dataLoadStatus.hidden = false;
        dataLoadStatus.className = "data-load-status is-loading";
        const spinner = doc.createElement("span");
        spinner.className = "loading-spinner-inline";
        spinner.setAttribute("aria-hidden", "true");
        const msg = doc.createElement("span");
        msg.textContent = "全国路線データを読み込み中...";
        dataLoadStatus.appendChild(spinner);
        dataLoadStatus.appendChild(msg);
      } else if (error) {
        dataLoadStatus.hidden = false;
        dataLoadStatus.className = "data-load-status is-error";
        const msg = doc.createElement("span");
        msg.textContent = "路線データの読み込みに失敗しました。";
        const retryBtn = doc.createElement("button");
        retryBtn.type = "button";
        retryBtn.id = "retryLoadBtn";
        retryBtn.className = "retry-load-btn";
        retryBtn.textContent = "再読み込み";
        if (typeof onRetry === "function") {
          retryBtn.addEventListener("click", onRetry);
        }
        dataLoadStatus.appendChild(msg);
        dataLoadStatus.appendChild(retryBtn);
      } else {
        dataLoadStatus.hidden = true;
        dataLoadStatus.className = "data-load-status";
      }
    }

    function updateResultsHeader(summary) {
      if (!summary) return;
      if (resultsConditionSummary) {
        const fromName = getStationName(summary.fromId);
        const toName = getStationName(summary.toId);
        const viaList = Array.isArray(summary.viaIds) ? summary.viaIds : [];
        resultsConditionSummary.textContent = viaList.length > 0
          ? `${fromName} → (経由: ${viaList.map((id) => getStationName(id)).join("・")}) → ${toName}`
          : `${fromName} → ${toName}`;
      }
      if (resultsConditionMeta) {
        const badges = [];
        if (summary.timeValue) {
          badges.push(`${summary.timeValue}${summary.timeMode === "arrival" ? "着" : "発"}`);
        }
        badges.push(summary.useToeiFreePass ? "都営無料券あり" : "通常運賃");
        if (summary.accessibleTransfer) badges.push("余裕乗換");
        if (summary.includeToeiBus) badges.push("都営バス含む");
        resultsConditionMeta.textContent = badges.join(" ・ ");
      }
    }

    function showResultsView(summary, opts = {}) {
      hasRenderedResults = true;
      updateResultsHeader(summary);
      if (searchInputView) searchInputView.hidden = true;
      if (searchResultsView) searchResultsView.hidden = false;

      const hist = win && win.history;
      if (opts.fromPopstate !== true && currentView !== "results" && hist && typeof hist.pushState === "function") {
        if (!hist.state || hist.state.view !== "results") {
          hist.pushState({ view: "results" }, "");
          hasPushedResultsState = true;
        }
      }
      currentView = "results";
      if (win && typeof win.scrollTo === "function") {
        try {
          win.scrollTo(0, 0);
        } catch (_err) {
          // Ignore scroll errors in headless/fake environments
        }
      }
    }

    function showInputView(opts = {}) {
      if (searchInputView) searchInputView.hidden = false;
      if (searchResultsView) searchResultsView.hidden = true;
      currentView = "input";
      const hist = win && win.history;
      if (opts.fromPopstate) {
        hasPushedResultsState = false;
      } else if (hasPushedResultsState && hist && typeof hist.back === "function") {
        hasPushedResultsState = false;
        hist.back();
      }
    }

    function bindNavigation() {
      if (backToInputBtn) {
        backToInputBtn.addEventListener("click", () => {
          showInputView({ fromPopstate: false });
        });
      }
      if (addViaBtn) {
        addViaBtn.addEventListener("click", () => {
          addViaSlot("");
        });
      }
      if (!popstateBound && win && typeof win.addEventListener === "function") {
        popstateBound = true;
        win.addEventListener("popstate", (e) => {
          const state = e && e.state;
          if (currentView === "results" && (!state || state.view !== "results")) {
            showInputView({ fromPopstate: true });
          } else if (currentView === "input" && state && state.view === "results" && hasRenderedResults) {
            showResultsView(null, { fromPopstate: true });
          }
        });
      }
    }

    return {
      MAX_VIA_STATIONS,
      setupAutocomplete,
      resolveTypedStation,
      getViaIds,
      setViaIds,
      addViaSlot,
      removeViaSlot,
      reverseViaSlots,
      syncViaInputNames,
      resolveViaSlots,
      renderViaRows,
      renderFavoriteViaChips,
      showValidationMessage,
      clearValidationMessage,
      setDataLoadStatus,
      showResultsView,
      showInputView,
      getCurrentView: () => currentView,
      bindNavigation
    };
  }

  const exported = {
    MAX_VIA_STATIONS,
    createViaUiController
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  } else {
    globalScope.ViaUiManagerFactory = exported;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
