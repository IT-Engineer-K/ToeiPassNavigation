/**
 * app.js DOM・よく使う区間/履歴更新・検索バリデーション統合テスト (test-app-ui.js)
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const rootDir = path.join(__dirname, "..");

function createFakeElement(tagName, id = "") {
  const listeners = new Map();
  const children = [];
  const attrs = new Map();
  const classSet = new Set();
  const el = {
    tagName: tagName.toUpperCase(),
    id,
    value: "",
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
        el.textContent += child.textContent;
      }
      return child;
    },
    insertAdjacentHTML: (_pos, html) => {
      el._innerHTML += String(html || "");
    },
    focus: () => {},
    scrollIntoView: () => {},
    querySelectorAll: () => [],
    querySelector: () => null,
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

function runUiIntegrationTest() {
  const ids = [
    "fromInput", "toInput", "fromSuggest", "toSuggest",
    "clearFromBtn", "clearToBtn", "homeQuickBtn", "swapBtn",
    "timeInput", "depModeBtn", "arrModeBtn", "nowTimeBtn",
    "searchBtn", "routeTabsContainer", "resultsContainer",
    "presetContainer", "clearHistoryBtn",
    "useToeiFreePass", "accessibleTransfer", "includeToeiBus",
    "labelToeiPass", "labelAccessible", "labelToeiBus"
  ];
  const elements = new Map(ids.map((id) => [id, createFakeElement("div", id)]));
  elements.get("timeInput").value = "09:00";

  const storageMap = new Map();
  const localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k)
  };

  const document = {
    getElementById: (id) => elements.get(id) || null,
    createElement: (tag) => createFakeElement(tag),
    querySelector: () => null
  };

  const sandbox = {
    console,
    Map,
    Set,
    Uint8Array,
    Array,
    Object,
    Math,
    Infinity,
    Number,
    String,
    Boolean,
    Date,
    JSON,
    isNaN,
    setTimeout,
    clearTimeout,
    localStorage,
    document,
    location: { protocol: "file:" }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  const files = ["data.js", "router.js", "delay-vote.js", "history.js", "analytics.js", "app.js"];
  for (const file of files) {
    vm.runInContext(fs.readFileSync(path.join(rootDir, file), "utf-8"), sandbox);
  }

  const presetContainer = elements.get("presetContainer");
  const clearHistoryBtn = elements.get("clearHistoryBtn");
  const fromInput = elements.get("fromInput");
  const toInput = elements.get("toInput");
  const searchBtn = elements.get("searchBtn");
  const swapBtn = elements.get("swapBtn");
  const resultsContainer = elements.get("resultsContainer");

  // 1) Initial automatic load must NOT pollute history; shows 6 default presets, clear button hidden
  assert.strictEqual(presetContainer.children.length, 6);
  assert.strictEqual(clearHistoryBtn.hidden, true);
  assert(presetContainer.children.every((c) => !c.classList.contains("is-history")));
  assert(resultsContainer.innerHTML.includes("route-card"));

  // 2) User searches Shinjuku -> Kanda via Search button -> history updates at front!
  fromInput.value = "新宿";
  toInput.value = "神田";
  searchBtn.dispatchEvent("click");

  assert.strictEqual(clearHistoryBtn.hidden, false);
  assert.strictEqual(presetContainer.children.length, 7);
  assert.strictEqual(presetContainer.children[0].classList.contains("is-history"), true);
  assert(presetContainer.children[0].textContent.includes("新宿 → 神田"));

  // 3) Swap button reverses and updates history top item
  swapBtn.dispatchEvent("click");
  assert.strictEqual(fromInput.value, "神田");
  assert.strictEqual(toInput.value, "新宿");
  assert.strictEqual(presetContainer.children.length, 8);
  assert.strictEqual(presetContainer.children[0].classList.contains("is-history"), true);
  assert(presetContainer.children[0].textContent.includes("神田 → 新宿"));

  // 4) Tapping a preset/history chip runs search and promotes it to top without duplicating
  const presetChip = presetContainer.children[2]; // 武蔵小金井 → 六本木
  presetChip.dispatchEvent("click");
  assert.strictEqual(fromInput.value, "武蔵小金井");
  assert.strictEqual(toInput.value, "六本木");
  assert.strictEqual(presetContainer.children.length, 8); // promoted from preset to history, total unchanged
  assert.strictEqual(presetContainer.children[0].classList.contains("is-history"), true);
  assert(presetContainer.children[0].textContent.includes("武蔵小金井 → 六本木"));

  // 5) Invalid station input shows validation message instead of silently searching old station
  fromInput.value = "存在しないテスト駅";
  searchBtn.dispatchEvent("click");
  assert(resultsContainer.textContent.includes("見つかりません"));

  // 6) Clear history button removes history and restores 6 presets
  clearHistoryBtn.dispatchEvent("click");
  assert.strictEqual(clearHistoryBtn.hidden, true);
  assert.strictEqual(presetContainer.children.length, 6);
  assert(presetContainer.children.every((c) => !c.classList.contains("is-history")));

  console.log("✅ app.js UI統合・履歴更新・バリデーションテスト PASS");
}

async function runAsyncNationwideUiTest() {
  const ids = [
    "fromInput", "toInput", "fromSuggest", "toSuggest",
    "clearFromBtn", "clearToBtn", "homeQuickBtn", "swapBtn",
    "timeInput", "depModeBtn", "arrModeBtn", "nowTimeBtn",
    "searchBtn", "routeTabsContainer", "resultsContainer",
    "presetContainer", "clearHistoryBtn",
    "useToeiFreePass", "accessibleTransfer", "includeToeiBus",
    "labelToeiPass", "labelAccessible", "labelToeiBus"
  ];
  const elements = new Map(ids.map((id) => [id, createFakeElement("div", id)]));
  elements.get("timeInput").value = "09:00";

  const storageMap = new Map();
  const localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k)
  };

  const document = {
    getElementById: (id) => elements.get(id) || null,
    createElement: (tag) => createFakeElement(tag),
    querySelector: () => null
  };

  const transitJsonText = fs.readFileSync(path.join(rootDir, "transit-data.json"), "utf-8");
  const fetchCalls = [];
  const fetchMock = async (url) => {
    fetchCalls.push(url);
    if (String(url).startsWith("./transit-data.json")) {
      return {
        ok: true,
        status: 200,
        async json() {
          return JSON.parse(transitJsonText);
        }
      };
    }
    if (String(url).includes("/api/v1/delay-status")) {
      return {
        ok: true,
        status: 200,
        async json() {
          return { lines: {} };
        }
      };
    }
    return { ok: false, status: 404, async json() { return {}; } };
  };

  const sandbox = {
    console,
    Map,
    Set,
    Uint8Array,
    Array,
    Object,
    Math,
    Infinity,
    Number,
    String,
    Boolean,
    Date,
    JSON,
    Promise,
    Error,
    isNaN,
    setTimeout,
    clearTimeout,
    localStorage,
    document,
    fetch: fetchMock,
    TOEI_DELAY_VOTE_API_URL: "https://toei-navi-delay-vote.mind-map-worker.workers.dev",
    location: { protocol: "https:" }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  // Load WITHOUT data.js (mirrors index.html)
  const files = ["router.js", "delay-vote.js", "history.js", "analytics.js", "app.js"];
  for (const file of files) {
    vm.runInContext(fs.readFileSync(path.join(rootDir, file), "utf-8"), sandbox);
  }

  const resultsContainer = elements.get("resultsContainer");
  const searchBtn = elements.get("searchBtn");
  const fromInput = elements.get("fromInput");
  const toInput = elements.get("toInput");

  // 1) Loading state displayed before transit-data.json resolves
  assert(resultsContainer.innerHTML.includes("loading-card"), "Loading card must render while fetching transit-data.json");
  assert(resultsContainer.innerHTML.includes("全国路線データを読み込み中"), "Loading text must be shown");
  assert.strictEqual(searchBtn.disabled, true, "Search button should be disabled while loading");

  await new Promise((r) => setTimeout(r, 30));

  // 2) After async fetch resolves, 9,043 stations loaded and default Kanto route rendered
  assert(fetchCalls.some((u) => String(u).startsWith("./transit-data.json")), "Must fetch ./transit-data.json");
  assert.strictEqual(searchBtn.disabled, false, "Search button re-enabled after load");
  assert(sandbox.STATIONS.length >= 9000, `Expected >= 9000 stations, got ${sandbox.STATIONS.length}`);
  assert(resultsContainer.innerHTML.includes("route-card"), "Default route should render after async load");
  assert(resultsContainer.innerHTML.includes("発着時刻・所要時間は標準目安であり実ダイヤとは異なります"), "Timetable disclaimer must appear on search result");
  assert(!resultsContainer.innerHTML.includes("概算運賃"), "Default Kanto route should not show estimated fare warning");
  assert(!resultsContainer.innerHTML.includes("新幹線特急料金別"), "Default Kanto route should not show Shinkansen note");
  assert(resultsContainer.innerHTML.includes("delay-vote-btn"), "Kanto 122 lines should show delay vote buttons");

  // 3) Nationwide route with estimated local private rail + Shinkansen (高田（新潟） -> 東京)
  fromInput.value = "高田（新潟）";
  toInput.value = "東京";
  searchBtn.dispatchEvent("click");
  assert(resultsContainer.innerHTML.includes("概算運賃"), "Estimated operator should render 概算運賃 badge/note");
  assert(resultsContainer.innerHTML.includes("新幹線・特急料金別"), "Shinkansen segment should render 特急料金別 badge");
  assert(resultsContainer.innerHTML.includes("新幹線区間の表示金額は乗車券（運賃）のみです"), "Shinkansen route notice must appear");
  assert(!resultsContainer.innerHTML.includes('data-line-id="JR_HOKURIKUSHINKANSEN"'), "Non-122 line must hide delay vote button");
  assert(!resultsContainer.innerHTML.includes('data-line-id="OP_ECHIGOTOKIMEKITETSUDOU_MYOUDAKAHANEUMARAIN"'), "Estimated regional line must hide delay vote button");

  // 4) Non-Kanto route (那覇空港 -> 首里) hides all delay vote UI
  fromInput.value = "那覇空港";
  toInput.value = "首里";
  searchBtn.dispatchEvent("click");
  assert(resultsContainer.innerHTML.includes("ゆいレール"), "Okinawa route should render");
  assert(!resultsContainer.innerHTML.includes("delay-vote-btn"), "Non-Kanto route must not render delay vote buttons");

  // 5) Failed fetch shows error card with retry button
  const failElements = new Map(ids.map((id) => [id, createFakeElement("div", id)]));
  failElements.get("timeInput").value = "09:00";
  const failSandbox = {
    console,
    Map,
    Set,
    Uint8Array,
    Array,
    Object,
    Math,
    Infinity,
    Number,
    String,
    Boolean,
    Date,
    JSON,
    Promise,
    Error,
    isNaN,
    setTimeout,
    clearTimeout,
    localStorage,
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
  assert(failElements.get("resultsContainer").innerHTML.includes("retryLoadBtn"), "Failed fetch must show retry button");

  console.log("✅ app.js 非同期JSON読込・全国9,043駅UI・概算/新幹線注記・遅延投票122路線制限テスト PASS");
}

async function runQueryParamsInitialStateTest() {
  const ids = [
    "fromInput", "toInput", "fromSuggest", "toSuggest",
    "clearFromBtn", "clearToBtn", "homeQuickBtn", "swapBtn",
    "timeInput", "depModeBtn", "arrModeBtn", "nowTimeBtn",
    "searchBtn", "routeTabsContainer", "resultsContainer",
    "presetContainer", "clearHistoryBtn",
    "useToeiFreePass", "accessibleTransfer", "includeToeiBus",
    "labelToeiPass", "labelAccessible", "labelToeiBus"
  ];
  const transitJsonText = fs.readFileSync(path.join(rootDir, "transit-data.json"), "utf-8");
  const files = ["router.js", "delay-vote.js", "history.js", "analytics.js", "app.js"];

  const bootWithSearch = async (search, initialStorageEntries = null) => {
    const elements = new Map(ids.map((id) => [id, createFakeElement("div", id)]));
    elements.get("timeInput").value = "01:23";
    const storageMap = new Map(initialStorageEntries || []);
    const gtagCalls = [];
    const sandbox = {
      console, Map, Set, Uint8Array, Array, Object, Math, Infinity,
      Number, String, Boolean, Date, JSON, Promise, Error, URLSearchParams,
      isNaN, setTimeout, clearTimeout,
      localStorage: {
        getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
        setItem: (k, v) => storageMap.set(k, String(v)),
        removeItem: (k) => storageMap.delete(k)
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

  // 1) Valid stations + flag overrides
  const res1 = await bootWithSearch("?from=shinjuku&to=asakusa&toei_bus=0&easy=0&toei_pass=1");
  assert.strictEqual(res1.elements.get("fromInput").value, "新宿");
  assert.strictEqual(res1.elements.get("toInput").value, "浅草");
  assert.strictEqual(res1.elements.get("includeToeiBus").checked, false);
  assert.strictEqual(res1.elements.get("labelToeiBus").classList.contains("active"), false);
  assert.strictEqual(res1.elements.get("accessibleTransfer").checked, false);
  assert.strictEqual(res1.elements.get("labelAccessible").classList.contains("active"), false);
  assert.strictEqual(res1.elements.get("useToeiFreePass").checked, true);
  assert.strictEqual(res1.elements.get("labelToeiPass").classList.contains("active"), true);
  assert(res1.elements.get("resultsContainer").innerHTML.includes("route-card"));
  assert.strictEqual(res1.gtagCalls.length, 0, "Initial query load must NOT fire GA4 route_search");

  // 2) Unknown station ID safely falls back to default while applying valid toId
  const res2 = await bootWithSearch("?from=invalid_station_id&to=asakusa");
  assert.strictEqual(res2.elements.get("fromInput").value, "武蔵小金井");
  assert.strictEqual(res2.elements.get("toInput").value, "浅草");
  assert.strictEqual(res2.gtagCalls.length, 0);

  // 3) Selecting stations via autocomplete (東京 / トウキョウ) picks Tokyo within top-60 and does NOT pollute history before Search click
  const res3 = await bootWithSearch("");
  const fromEl = res3.elements.get("fromInput");
  const toEl = res3.elements.get("toInput");
  const fromSuggest = res3.elements.get("fromSuggest");
  const presetsEl = res3.elements.get("presetContainer");
  fromEl.value = "東京";
  fromEl.dispatchEvent("input");
  assert(fromSuggest.innerHTML.includes('data-id="tokyo"'), "東京 must appear in top 60 suggestions");
  fromEl.dispatchEvent("keydown", { key: "Enter" });
  assert.strictEqual(fromEl.value, "東京");
  assert(presetsEl.children.every((c) => !c.classList.contains("is-history")), "Selecting from-station alone must not pollute history");

  toEl.value = "トウキョウ";
  toEl.dispatchEvent("input");
  assert(res3.elements.get("toSuggest").innerHTML.includes('data-id="tokyo"'), "トウキョウ must match Tokyo");
  toEl.value = "渋谷";
  toEl.dispatchEvent("input");
  toEl.dispatchEvent("keydown", { key: "Enter" });
  assert(presetsEl.children.every((c) => !c.classList.contains("is-history")), "Selecting to-station must not pollute history until explicit search");

  res3.elements.get("useToeiFreePass").checked = false;
  res3.elements.get("useToeiFreePass").dispatchEvent("change");
  res3.elements.get("accessibleTransfer").checked = false;
  res3.elements.get("accessibleTransfer").dispatchEvent("change");
  res3.elements.get("searchBtn").dispatchEvent("click");
  assert.strictEqual(presetsEl.children[0].classList.contains("is-history"), true);
  assert(presetsEl.children[0].textContent.includes("東京 → 渋谷"));

  // 4) Reload restores saved stations & toggles while keeping current time, and URL query still takes precedence
  const res4 = await bootWithSearch("", Array.from(res3.storageMap.entries()));
  assert.strictEqual(res4.elements.get("fromInput").value, "東京");
  assert.strictEqual(res4.elements.get("toInput").value, "渋谷");
  assert.strictEqual(res4.elements.get("useToeiFreePass").checked, false);
  assert.strictEqual(res4.elements.get("accessibleTransfer").checked, false);
  assert.strictEqual(res4.elements.get("includeToeiBus").checked, true);
  const now = new Date();
  const expectedNow = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  assert.strictEqual(res4.elements.get("timeInput").value, expectedNow, "Reload must initialize time to current time");

  const res5 = await bootWithSearch("?from=ueno&to=asakusa&toei_pass=1", Array.from(res3.storageMap.entries()));
  assert.strictEqual(res5.elements.get("fromInput").value, "上野");
  assert.strictEqual(res5.elements.get("toInput").value, "浅草");
  assert.strictEqual(res5.elements.get("useToeiFreePass").checked, true);

  console.log("✅ app.js クエリパラメータ初期値・前回状態復元・駅ランキング・履歴非汚染・GA4非発火テスト PASS");
}

(async () => {
  runUiIntegrationTest();
  await runAsyncNationwideUiTest();
  await runQueryParamsInitialStateTest();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
