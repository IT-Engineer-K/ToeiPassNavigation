/**
 * app.js / via-ui.js 2ビュー遷移・途中駅・履歴更新・バリデーション統合テスト (test-app-ui.js)
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const rootDir = path.join(__dirname, "..");

const UI_ELEMENT_IDS = [
  "searchInputView", "searchResultsView", "backToInputBtn", "backToListBtn",
  "resultsConditionSummary", "resultsConditionMeta",
  "routeListSection", "routeListCount", "routeSortTabs", "routeListContainer",
  "fromInput", "toInput", "fromSuggest", "toSuggest",
  "clearFromBtn", "clearToBtn", "homeQuickBtn", "swapBtn",
  "viaRowsContainer", "addViaBtn", "favoriteViaSection", "favoriteViaContainer",
  "formValidationBox", "dataLoadStatus",
  "timeInput", "depModeBtn", "arrModeBtn", "nowTimeBtn",
  "searchBtn", "routeTabsContainer", "resultsContainer",
  "presetContainer", "clearHistoryBtn",
  "useToeiFreePass", "accessibleTransfer", "includeToeiBus",
  "labelToeiPass", "labelAccessible", "labelToeiBus"
];

function createFakeElement(tagName, id = "") {
  const listeners = new Map();
  const children = [];
  const attrs = new Map();
  const classSet = new Set();
  const el = {
    tagName: tagName.toUpperCase(),
    id,
    type: "",
    value: "",
    placeholder: "",
    autocomplete: "",
    title: "",
    checked: true,
    disabled: false,
    hidden: false,
    _innerHTML: "",
    _textContent: "",
    style: {},
    children,
    classList: {
      add: (...cls) => cls.forEach((c) => classSet.add(c)),
      remove: (...cls) => cls.forEach((c) => classSet.delete(c)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (classSet.has(c)) { classSet.delete(c); return false; }
          classSet.add(c); return true;
        }
        if (force) classSet.add(c); else classSet.delete(c);
        return Boolean(force);
      },
      contains: (c) => classSet.has(c)
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    addEventListener: (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent: (type, eventObj = {}) => {
      const ev = { preventDefault() {}, ...eventObj };
      for (const fn of listeners.get(type) || []) fn(ev);
    },
    appendChild: (child) => {
      children.push(child);
      if (child && child.textContent) {
        el._textContent += child.textContent;
      }
      return child;
    },
    insertAdjacentHTML: (_pos, html) => {
      el._innerHTML += String(html || "");
    },
    focus: () => {},
    scrollIntoView: () => {},
    querySelectorAll: (selector) => {
      const found = [];
      const walk = (node) => {
        for (const ch of node.children || []) {
          if (selector === ".via-row" && ch.classList && ch.classList.contains("via-row")) found.push(ch);
          if (selector === ".via-input" && ch.classList && ch.classList.contains("via-input")) found.push(ch);
          if (selector === ".via-fav-btn" && ch.classList && ch.classList.contains("via-fav-btn")) found.push(ch);
          if (selector === ".via-remove-btn" && ch.classList && ch.classList.contains("via-remove-btn")) found.push(ch);
          if (selector === ".fav-via-chip" && ch.classList && ch.classList.contains("fav-via-chip")) found.push(ch);
          if (selector === ".fav-via-remove-btn" && ch.classList && ch.classList.contains("fav-via-remove-btn")) found.push(ch);
          if (selector === ".rl-sort-tab" && ch.classList && ch.classList.contains("rl-sort-tab")) found.push(ch);
          if (selector === ".route-list-card" && ch.classList && ch.classList.contains("route-list-card")) found.push(ch);
          walk(ch);
        }
      };
      walk(el);
      return found;
    },
    querySelector: (selector) => el.querySelectorAll(selector)[0] || null,
    closest: () => null,
    get nextElementSibling() { return createFakeElement("div"); }
  };
  Object.defineProperty(el, "className", {
    get: () => Array.from(classSet).join(" "),
    set: (val) => {
      classSet.clear();
      String(val || "").split(/\s+/).filter(Boolean).forEach((c) => classSet.add(c));
    }
  });
  Object.defineProperty(el, "textContent", {
    get: () => el._textContent,
    set: (val) => {
      el._textContent = String(val);
      if (el._textContent === "") children.length = 0;
    }
  });
  Object.defineProperty(el, "innerHTML", {
    get: () => el._innerHTML,
    set: (val) => {
      el._innerHTML = String(val);
      children.length = 0;
    }
  });
  return el;
}

function createWindowHistoryMock(winListeners) {
  const stack = [null];
  let idx = 0;
  return {
    get state() { return stack[idx]; },
    get length() { return stack.length; },
    pushState(state) {
      stack.splice(idx + 1);
      stack.push(state);
      idx = stack.length - 1;
    },
    back() {
      if (idx > 0) {
        idx--;
        for (const fn of winListeners.get("popstate") || []) {
          fn({ state: stack[idx] });
        }
      }
    }
  };
}

function runUiIntegrationTest() {
  const elements = new Map(UI_ELEMENT_IDS.map((id) => [id, createFakeElement("div", id)]));
  elements.get("timeInput").value = "09:00";
  elements.get("searchResultsView").hidden = true;

  const storageMap = new Map();
  const localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k)
  };
  const winListeners = new Map();
  const historyMock = createWindowHistoryMock(winListeners);

  const sandbox = {
    console, Map, Set, Uint8Array, Int32Array, WeakMap, Array, Object, Math, Infinity,
    Number, String, Boolean, Date, JSON, isNaN, setTimeout, clearTimeout,
    localStorage,
    history: historyMock,
    scrollTo: () => {},
    addEventListener: (type, fn) => {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    document: {
      getElementById: (id) => elements.get(id) || null,
      createElement: (tag) => createFakeElement(tag),
      querySelector: () => null
    },
    location: { protocol: "file:" }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  const files = ["data.js", "router.js", "router-via.js", "router-list.js", "delay-vote.js", "history.js", "via-ui.js", "route-list-ui.js", "analytics.js", "app.js"];
  for (const file of files) {
    vm.runInContext(fs.readFileSync(path.join(rootDir, file), "utf-8"), sandbox);
  }

  const searchInputView = elements.get("searchInputView");
  const searchResultsView = elements.get("searchResultsView");
  const backToInputBtn = elements.get("backToInputBtn");
  const backToListBtn = elements.get("backToListBtn");
  const routeListSection = elements.get("routeListSection");
  const routeListCount = elements.get("routeListCount");
  const routeSortTabs = elements.get("routeSortTabs");
  const routeListContainer = elements.get("routeListContainer");
  const resultsConditionSummary = elements.get("resultsConditionSummary");
  const presetContainer = elements.get("presetContainer");
  const clearHistoryBtn = elements.get("clearHistoryBtn");
  const fromInput = elements.get("fromInput");
  const toInput = elements.get("toInput");
  const searchBtn = elements.get("searchBtn");
  const swapBtn = elements.get("swapBtn");
  const homeQuickBtn = elements.get("homeQuickBtn");
  const resultsContainer = elements.get("resultsContainer");
  const formValidationBox = elements.get("formValidationBox");
  const addViaBtn = elements.get("addViaBtn");
  const viaRowsContainer = elements.get("viaRowsContainer");
  const favoriteViaContainer = elements.get("favoriteViaContainer");

  // 1) Initial load shows View 1 only (View 2 hidden), does NOT auto-search or pollute history
  assert.strictEqual(searchInputView.hidden, false, "View 1 must be visible on initial load");
  assert.strictEqual(searchResultsView.hidden, true, "View 2 must be hidden on initial load");
  assert.strictEqual(resultsContainer.innerHTML, "", "Results must NOT be auto-rendered on initial load");
  assert.strictEqual(presetContainer.children.length, 6);
  assert.strictEqual(clearHistoryBtn.hidden, true);
  assert(presetContainer.children.every((c) => !c.classList.contains("is-history")));

  // 2) Home / Swap / Options do NOT transition to View 2 and do NOT record history
  fromInput.value = "新宿";
  toInput.value = "神田";
  swapBtn.dispatchEvent("click");
  assert.strictEqual(searchInputView.hidden, false);
  assert.strictEqual(searchResultsView.hidden, true);
  assert.strictEqual(clearHistoryBtn.hidden, true);
  homeQuickBtn.dispatchEvent("click");
  assert.strictEqual(fromInput.value, "武蔵小金井");
  assert.strictEqual(searchResultsView.hidden, true);
  assert.strictEqual(clearHistoryBtn.hidden, true);

  // 3) User searches Shinjuku -> Kanda via Search button -> transitions to View 2 (LIST mode) & updates history
  fromInput.value = "新宿";
  toInput.value = "神田";
  searchBtn.dispatchEvent("click");

  assert.strictEqual(searchInputView.hidden, true, "View 1 must hide on Search");
  assert.strictEqual(searchResultsView.hidden, false, "View 2 must show on Search");
  assert.strictEqual(routeListSection.hidden, false, "Route list section must be visible initially");
  assert.strictEqual(resultsContainer.hidden, true, "Route detail container must be hidden in LIST mode");
  assert.strictEqual(backToInputBtn.hidden, false);
  assert.strictEqual(backToListBtn.hidden, true);
  assert(routeListCount.textContent.includes("候補"));
  const listCards = routeListContainer.querySelectorAll(".route-list-card");
  assert(listCards.length >= 1, "Route list cards must be rendered");
  assert(resultsConditionSummary.textContent.includes("新宿 → 神田"));
  assert.strictEqual(historyMock.state && historyMock.state.view, "results");
  assert.strictEqual(clearHistoryBtn.hidden, false);
  assert.strictEqual(presetContainer.children.length, 7);
  assert(presetContainer.children[0].textContent.includes("新宿 → 神田"));

  // Sort tab switch re-renders list
  const sortTabs = routeSortTabs.querySelectorAll(".rl-sort-tab");
  assert.strictEqual(sortTabs.length, 3, "Three sort tabs must be rendered");
  assert.strictEqual(sortTabs[0].getAttribute("aria-selected"), "true");
  sortTabs[1].dispatchEvent("click");
  assert.strictEqual(routeSortTabs.querySelectorAll(".rl-sort-tab")[1].getAttribute("aria-selected"), "true");

  // Clicking a route list card transitions to DETAIL mode, and Back returns DETAIL -> LIST -> INPUT
  routeListContainer.querySelectorAll(".route-list-card")[0].dispatchEvent("click");
  assert.strictEqual(routeListSection.hidden, true);
  assert.strictEqual(resultsContainer.hidden, false);
  assert.strictEqual(backToInputBtn.hidden, true);
  assert.strictEqual(backToListBtn.hidden, false);
  assert(resultsContainer.innerHTML.includes("route-card"));
  assert.strictEqual(historyMock.state && historyMock.state.subView, "detail");

  backToListBtn.dispatchEvent("click");
  assert.strictEqual(routeListSection.hidden, false, "Back from detail returns to LIST");
  assert.strictEqual(resultsContainer.hidden, true);
  assert.strictEqual(backToInputBtn.hidden, false);

  // 4) Back bar button returns to View 1 and pops browser history state
  backToInputBtn.dispatchEvent("click");
  assert.strictEqual(searchInputView.hidden, false);
  assert.strictEqual(searchResultsView.hidden, true);
  assert.strictEqual(historyMock.state, null);

  // 5) Add via stations (max 3), star favorite via, insert from favorite chip, swap reverses vias, search with via
  addViaBtn.dispatchEvent("click");
  addViaBtn.dispatchEvent("click");
  addViaBtn.dispatchEvent("click");
  assert.strictEqual(viaRowsContainer.children.length, 3);
  assert.strictEqual(addViaBtn.disabled, true, "4th via station must be blocked at max 3");

  const viaInputs = viaRowsContainer.querySelectorAll(".via-input");
  viaInputs[0].value = "東京";
  viaInputs[0].dispatchEvent("input");
  viaInputs[0].dispatchEvent("keydown", { key: "Enter" });
  viaInputs[1].value = "上野";
  viaInputs[1].dispatchEvent("input");
  viaInputs[1].dispatchEvent("keydown", { key: "Enter" });

  // Star first via station (東京) to save as favorite via
  const favBtns = viaRowsContainer.querySelectorAll(".via-fav-btn");
  favBtns[0].dispatchEvent("click");
  assert.strictEqual(elements.get("favoriteViaSection").hidden, false);
  assert.strictEqual(favoriteViaContainer.querySelectorAll(".fav-via-chip").length, 1);

  // Remove empty 3rd row, then swap (reverses via list: 東京, 上野 -> 上野, 東京)
  viaRowsContainer.querySelectorAll(".via-remove-btn")[2].dispatchEvent("click");
  assert.strictEqual(viaRowsContainer.children.length, 2);
  swapBtn.dispatchEvent("click");
  assert.strictEqual(fromInput.value, "神田");
  assert.strictEqual(toInput.value, "新宿");
  assert.strictEqual(viaRowsContainer.querySelectorAll(".via-input")[0].value, "上野");
  assert.strictEqual(viaRowsContainer.querySelectorAll(".via-input")[1].value, "東京");

  // Search with via stations -> transitions to View 2 & records via history
  searchBtn.dispatchEvent("click");
  assert.strictEqual(searchResultsView.hidden, false);
  assert(resultsConditionSummary.textContent.includes("神田 → (経由: 上野・東京) → 新宿"));
  assert(presetContainer.children[0].textContent.includes("神田 → (経由: 上野・東京) → 新宿"));

  // Browser popstate back returns to View 1
  historyMock.back();
  assert.strictEqual(searchInputView.hidden, false);
  assert.strictEqual(searchResultsView.hidden, true);

  // Tapping favorite chip toggles off/on
  const favChip = favoriteViaContainer.querySelectorAll(".fav-via-chip")[0];
  favChip.dispatchEvent("click"); // 東京 is already in via -> removes 東京
  assert.strictEqual(viaRowsContainer.querySelectorAll(".via-input").length, 1);
  favChip.dispatchEvent("click"); // re-inserts 東京
  assert.strictEqual(viaRowsContainer.querySelectorAll(".via-input").length, 2);

  // 6) Invalid station input stays on View 1 and shows validation box
  fromInput.value = "存在しないテスト駅";
  searchBtn.dispatchEvent("click");
  assert.strictEqual(searchInputView.hidden, false);
  assert.strictEqual(searchResultsView.hidden, true);
  assert.strictEqual(formValidationBox.hidden, false);
  assert(formValidationBox.textContent.includes("見つかりません"));

  // 7) Tapping preset chip runs search and transitions to View 2
  const presetChip = presetContainer.children.find((c) => !c.classList.contains("is-history"));
  presetChip.dispatchEvent("click");
  assert.strictEqual(searchResultsView.hidden, false);
  assert.strictEqual(viaRowsContainer.children.length, 0);

  // 8) Clear history button removes history and restores 6 presets
  backToInputBtn.dispatchEvent("click");
  clearHistoryBtn.dispatchEvent("click");
  assert.strictEqual(clearHistoryBtn.hidden, true);
  assert.strictEqual(presetContainer.children.length, 6);
  assert(presetContainer.children.every((c) => !c.classList.contains("is-history")));

  console.log("✅ app.js 2ビュー遷移・途中駅・お気に入り途中駅・履歴更新・バリデーション統合テスト PASS");
}

async function runAsyncNationwideUiTest() {
  const elements = new Map(UI_ELEMENT_IDS.map((id) => [id, createFakeElement("div", id)]));
  elements.get("timeInput").value = "09:00";
  elements.get("searchResultsView").hidden = true;

  const storageMap = new Map();
  const localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k)
  };
  const winListeners = new Map();

  const transitJsonText = fs.readFileSync(path.join(rootDir, "transit-data.json"), "utf-8");
  const fetchCalls = [];
  const fetchMock = async (url) => {
    fetchCalls.push(url);
    if (String(url).startsWith("./transit-data.json")) {
      return { ok: true, status: 200, async json() { return JSON.parse(transitJsonText); } };
    }
    if (String(url).includes("/api/v1/delay-status")) {
      return { ok: true, status: 200, async json() { return { lines: {} }; } };
    }
    return { ok: false, status: 404, async json() { return {}; } };
  };

  const sandbox = {
    console, Map, Set, Uint8Array, Int32Array, WeakMap, Array, Object, Math, Infinity,
    Number, String, Boolean, Date, JSON, Promise, Error, isNaN,
    setTimeout, clearTimeout, localStorage,
    history: createWindowHistoryMock(winListeners),
    scrollTo: () => {},
    addEventListener: (type, fn) => {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    document: {
      getElementById: (id) => elements.get(id) || null,
      createElement: (tag) => createFakeElement(tag),
      querySelector: () => null
    },
    fetch: fetchMock,
    TOEI_DELAY_VOTE_API_URL: "https://toei-navi-delay-vote.mind-map-worker.workers.dev",
    location: { protocol: "https:" }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  const files = ["router.js", "router-via.js", "router-list.js", "delay-vote.js", "history.js", "via-ui.js", "route-list-ui.js", "analytics.js", "app.js"];
  for (const file of files) {
    vm.runInContext(fs.readFileSync(path.join(rootDir, file), "utf-8"), sandbox);
  }

  const dataLoadStatus = elements.get("dataLoadStatus");
  const resultsContainer = elements.get("resultsContainer");
  const searchBtn = elements.get("searchBtn");
  const fromInput = elements.get("fromInput");
  const toInput = elements.get("toInput");

  // 1) Loading banner shown in View 1 while fetching transit-data.json
  assert.strictEqual(dataLoadStatus.hidden, false, "Loading status must show while fetching transit-data.json");
  assert(dataLoadStatus.textContent.includes("全国路線データを読み込み中"), "Loading text must be shown");
  assert.strictEqual(searchBtn.disabled, true, "Search button should be disabled while loading");
  assert.strictEqual(elements.get("searchResultsView").hidden, true, "View 2 stays hidden while loading");

  await new Promise((r) => setTimeout(r, 30));

  // 2) After async fetch resolves, stays on View 1 without auto-searching
  assert(fetchCalls.some((u) => String(u).startsWith("./transit-data.json")), "Must fetch ./transit-data.json");
  assert.strictEqual(searchBtn.disabled, false, "Search button re-enabled after load");
  assert.strictEqual(dataLoadStatus.hidden, true, "Loading status hidden after load");
  assert(sandbox.STATIONS.length >= 9000, `Expected >= 9000 stations, got ${sandbox.STATIONS.length}`);
  assert.strictEqual(elements.get("searchResultsView").hidden, true, "Must remain on View 1 after load");

  // Explicit search renders Kanto route list in View 2, then open card 0 to verify detail
  searchBtn.dispatchEvent("click");
  assert.strictEqual(elements.get("searchResultsView").hidden, false);
  const kantoCards = elements.get("routeListContainer").querySelectorAll(".route-list-card");
  assert(kantoCards.length >= 1, "Kanto route list cards must render");
  kantoCards[0].dispatchEvent("click");
  assert(resultsContainer.innerHTML.includes("route-card"));
  assert(resultsContainer.innerHTML.includes("発着時刻・所要時間は標準目安であり実ダイヤとは異なります"));
  assert(!resultsContainer.innerHTML.includes("概算運賃"));
  assert(resultsContainer.innerHTML.includes("delay-vote-btn"));

  // 3) Nationwide route with estimated local private rail + Shinkansen (高田（新潟） -> 東京)
  elements.get("backToListBtn").dispatchEvent("click");
  elements.get("backToInputBtn").dispatchEvent("click");
  fromInput.value = "高田（新潟）";
  toInput.value = "東京";
  searchBtn.dispatchEvent("click");
  elements.get("routeListContainer").querySelectorAll(".route-list-card")[0].dispatchEvent("click");
  assert(resultsContainer.innerHTML.includes("概算運賃"));
  assert(resultsContainer.innerHTML.includes("新幹線・特急料金別"));
  assert(resultsContainer.innerHTML.includes("新幹線区間の表示金額は乗車券（運賃）のみです"));
  assert(!resultsContainer.innerHTML.includes('data-line-id="JR_HOKURIKUSHINKANSEN"'));

  // 4) Non-Kanto route (那覇空港 -> 首里) hides all delay vote UI
  elements.get("backToListBtn").dispatchEvent("click");
  elements.get("backToInputBtn").dispatchEvent("click");
  fromInput.value = "那覇空港";
  toInput.value = "首里";
  searchBtn.dispatchEvent("click");
  elements.get("routeListContainer").querySelectorAll(".route-list-card")[0].dispatchEvent("click");
  assert(resultsContainer.innerHTML.includes("ゆいレール"));
  assert(!resultsContainer.innerHTML.includes("delay-vote-btn"));

  // 5) Failed fetch shows error banner with retry button on View 1
  const failElements = new Map(UI_ELEMENT_IDS.map((id) => [id, createFakeElement("div", id)]));
  failElements.get("timeInput").value = "09:00";
  failElements.get("searchResultsView").hidden = true;
  const failWinListeners = new Map();
  const failSandbox = {
    console, Map, Set, Uint8Array, Array, Object, Math, Infinity,
    Number, String, Boolean, Date, JSON, Promise, Error, isNaN,
    setTimeout, clearTimeout, localStorage,
    history: createWindowHistoryMock(failWinListeners),
    scrollTo: () => {},
    addEventListener: () => {},
    document: {
      getElementById: (id) => failElements.get(id) || null,
      createElement: (tag) => createFakeElement(tag),
      querySelector: () => null
    },
    fetch: async () => ({ ok: false, status: 503, async json() { return {}; } }),
    location: { protocol: "https:" }
  };
  failSandbox.window = failSandbox;
  failSandbox.globalThis = failSandbox;
  vm.createContext(failSandbox);
  for (const file of files) {
    vm.runInContext(fs.readFileSync(path.join(rootDir, file), "utf-8"), failSandbox);
  }
  await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(failElements.get("dataLoadStatus").hidden, false);
  assert(failElements.get("dataLoadStatus").textContent.includes("再読み込み"), "Failed fetch must show retry button");

  console.log("✅ app.js 非同期JSON読込・2ビュー遷移・全国9,043駅UI・遅延投票122路線制限テスト PASS");
}

async function runQueryParamsInitialStateTest() {
  const transitJsonText = fs.readFileSync(path.join(rootDir, "transit-data.json"), "utf-8");
  const files = ["router.js", "router-via.js", "router-list.js", "delay-vote.js", "history.js", "via-ui.js", "route-list-ui.js", "analytics.js", "app.js"];

  const bootWithSearch = async (search, initialStorageEntries = null) => {
    const elements = new Map(UI_ELEMENT_IDS.map((id) => [id, createFakeElement("div", id)]));
    elements.get("timeInput").value = "01:23";
    elements.get("searchResultsView").hidden = true;
    const storageMap = new Map(initialStorageEntries || []);
    const gtagCalls = [];
    const winListeners = new Map();
    const sandbox = {
      console, Map, Set, Uint8Array, Int32Array, WeakMap, Array, Object, Math, Infinity,
      Number, String, Boolean, Date, JSON, Promise, Error, URLSearchParams,
      isNaN, setTimeout, clearTimeout,
      localStorage: {
        getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: (k) => storageMap.delete(k)
      },
      history: createWindowHistoryMock(winListeners),
      scrollTo: () => {},
      addEventListener: (type, fn) => {
        if (!winListeners.has(type)) winListeners.set(type, []);
        winListeners.get(type).push(fn);
      },
      document: {
        getElementById: (id) => elements.get(id) || null,
        createElement: (tag) => createFakeElement(tag),
        querySelector: () => null
      },
      fetch: async (url) => {
        if (String(url).startsWith("./transit-data.json")) {
          return { ok: true, status: 200, async json() { return JSON.parse(transitJsonText); } };
        }
        return { ok: true, status: 200, async json() { return { lines: {} }; } };
      },
      location: { protocol: "https:", hostname: "toei-pass-navi.web.app", search },
      gtag: (...args) => gtagCalls.push(args)
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    for (const file of files) {
      vm.runInContext(fs.readFileSync(path.join(rootDir, file), "utf-8"), sandbox);
    }
    await new Promise((r) => setTimeout(r, 40));
    return { elements, gtagCalls, storageMap };
  };

  // 1) Valid stations + flag overrides stay on View 1 and do NOT fire GA4
  const res1 = await bootWithSearch("?from=shinjuku&to=asakusa&via=roppongi&toei_bus=0&easy=0&toei_pass=1");
  assert.strictEqual(res1.elements.get("searchInputView").hidden, false);
  assert.strictEqual(res1.elements.get("searchResultsView").hidden, true);
  assert.strictEqual(res1.elements.get("fromInput").value, "新宿");
  assert.strictEqual(res1.elements.get("toInput").value, "浅草");
  assert.strictEqual(res1.elements.get("viaRowsContainer").querySelectorAll(".via-input")[0].value, "六本木");
  assert.strictEqual(res1.elements.get("includeToeiBus").checked, false);
  assert.strictEqual(res1.elements.get("accessibleTransfer").checked, false);
  assert.strictEqual(res1.elements.get("useToeiFreePass").checked, true);
  assert.strictEqual(res1.gtagCalls.length, 0, "Initial query load must NOT fire GA4 route_search");

  // 2) Unknown station ID safely falls back to default while applying valid toId
  const res2 = await bootWithSearch("?from=invalid_station_id&to=asakusa");
  assert.strictEqual(res2.elements.get("fromInput").value, "武蔵小金井");
  assert.strictEqual(res2.elements.get("toInput").value, "浅草");
  assert.strictEqual(res2.gtagCalls.length, 0);

  // 3) Selecting stations + via via autocomplete does NOT transition or pollute history until Search click
  const res3 = await bootWithSearch("");
  const fromEl = res3.elements.get("fromInput");
  const toEl = res3.elements.get("toInput");
  const presetsEl = res3.elements.get("presetContainer");
  fromEl.value = "東京";
  fromEl.dispatchEvent("input");
  fromEl.dispatchEvent("keydown", { key: "Enter" });
  toEl.value = "渋谷";
  toEl.dispatchEvent("input");
  toEl.dispatchEvent("keydown", { key: "Enter" });
  res3.elements.get("addViaBtn").dispatchEvent("click");
  const viaInput = res3.elements.get("viaRowsContainer").querySelectorAll(".via-input")[0];
  viaInput.value = "新宿";
  viaInput.dispatchEvent("input");
  viaInput.dispatchEvent("keydown", { key: "Enter" });
  assert.strictEqual(res3.elements.get("searchResultsView").hidden, true);
  assert(presetsEl.children.every((c) => !c.classList.contains("is-history")));

  res3.elements.get("useToeiFreePass").checked = false;
  res3.elements.get("useToeiFreePass").dispatchEvent("change");
  res3.elements.get("accessibleTransfer").checked = false;
  res3.elements.get("accessibleTransfer").dispatchEvent("change");
  res3.elements.get("searchBtn").dispatchEvent("click");
  assert.strictEqual(res3.elements.get("searchResultsView").hidden, false);
  assert.strictEqual(presetsEl.children[0].classList.contains("is-history"), true);
  assert(presetsEl.children[0].textContent.includes("東京 → (経由: 新宿) → 渋谷"));

  // 4) Reload restores saved stations + via + toggles while staying on View 1 and initializing time
  const res4 = await bootWithSearch("", Array.from(res3.storageMap.entries()));
  assert.strictEqual(res4.elements.get("searchInputView").hidden, false);
  assert.strictEqual(res4.elements.get("searchResultsView").hidden, true);
  assert.strictEqual(res4.elements.get("fromInput").value, "東京");
  assert.strictEqual(res4.elements.get("toInput").value, "渋谷");
  assert.strictEqual(res4.elements.get("viaRowsContainer").querySelectorAll(".via-input")[0].value, "新宿");
  assert.strictEqual(res4.elements.get("useToeiFreePass").checked, false);
  assert.strictEqual(res4.elements.get("accessibleTransfer").checked, false);
  const now = new Date();
  const expectedNow = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  assert.strictEqual(res4.elements.get("timeInput").value, expectedNow, "Reload must initialize time to current time");

  console.log("✅ app.js クエリパラメータ初期値・前回状態(via含む)復元・2ビュー非自動検索・GA4非発火テスト PASS");
}

(async () => {
  runUiIntegrationTest();
  await runAsyncNationwideUiTest();
  await runQueryParamsInitialStateTest();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
