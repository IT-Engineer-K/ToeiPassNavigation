/**
 * analytics.js 単体・非送信検証 & app.js 計測発火統合テスト (test-analytics.js)
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const analyticsApi = require("../analytics.js");
const rootDir = path.join(__dirname, "..");

function testEnvironmentGuards() {
  const calls = [];
  const spyGtag = (...args) => calls.push(args);

  // file:, localhost, 127.0.0.1, [::1], missing location, missing gtag must all block
  const blockedConfigs = [
    { location: { protocol: "file:", hostname: "" }, gtag: spyGtag },
    { location: { protocol: "http:", hostname: "localhost" }, gtag: spyGtag },
    { location: { protocol: "http:", hostname: "127.0.0.1" }, gtag: spyGtag },
    { location: { protocol: "http:", hostname: "::1" }, gtag: spyGtag },
    { location: { protocol: "http:", hostname: "[::1]" }, gtag: spyGtag },
    { location: null, gtag: spyGtag },
    { location: { protocol: "https:", hostname: "toei-pass-navi.web.app" }, gtag: undefined }
  ];

  for (const cfg of blockedConfigs) {
    const client = analyticsApi.createAnalyticsClient(cfg);
    assert.strictEqual(client.isEnabled(), false, `Must disable tracking for ${JSON.stringify(cfg.location)}`);
    assert.strictEqual(client.trackSearch({ trigger_type: "manual" }), false);
    assert.strictEqual(client.trackTabSelect({ route_index: 0, mode_label: "最安" }), false);
    assert.strictEqual(client.trackDelayVote({ vote_status: "delay", result_state: "ok" }), false);
    assert.strictEqual(client.trackGuideCta({ guide_slug: "toei-free-pass", cta_type: "google_play" }), false);
  }
  assert.strictEqual(calls.length, 0, "Blocked environments must never invoke gtag");

  const prodClient = analyticsApi.createAnalyticsClient({
    location: { protocol: "https:", hostname: "toei-pass-navi.web.app" },
    gtag: spyGtag
  });
  assert.strictEqual(prodClient.isEnabled(), true);
  assert.strictEqual(prodClient.trackSearch({ trigger_type: "manual", result_count: 2 }), true);
  assert.strictEqual(calls.length, 1);

  console.log("PASS: analytics.js environment guard tests");
}

function testWhitelistAndPiiBlocking() {
  const calls = [];
  const client = analyticsApi.createAnalyticsClient({
    location: { protocol: "https:", hostname: "toei-pass-navi.web.app" },
    gtag: (...args) => calls.push(args)
  });

  // 1) route_search: strip all PII fields and reject non-whitelisted trigger_type
  assert.strictEqual(
    client.trackSearch({
      trigger_type: "新宿",
      from: "新宿",
      to: "六本木"
    }),
    false,
    "Non-whitelisted trigger_type must be rejected"
  );
  assert.strictEqual(calls.length, 0);

  assert.strictEqual(
    client.trackSearch({
      trigger_type: "manual",
      use_toei_pass: true,
      accessible_transfer: false,
      include_toei_bus: 1,
      time_mode: "09:15",
      result_count: 3,
      from: "新宿",
      to: "六本木",
      fromId: "shinjuku",
      toId: "roppongi",
      selectedFromId: "shinjuku",
      selectedToId: "roppongi",
      time: "09:15",
      commuterPass: "武蔵小金井-新宿",
      ip: "203.0.113.10",
      userId: "user-123"
    }),
    true
  );

  assert.strictEqual(calls.length, 1);
  const [cmd1, ev1, p1] = calls[0];
  assert.strictEqual(cmd1, "event");
  assert.strictEqual(ev1, "route_search");
  assert.deepStrictEqual(Object.keys(p1).sort(), [
    "accessible_transfer",
    "include_toei_bus",
    "result_count",
    "time_mode",
    "trigger_type",
    "use_toei_pass"
  ]);
  assert.deepStrictEqual(p1, {
    trigger_type: "manual",
    use_toei_pass: true,
    accessible_transfer: false,
    include_toei_bus: true,
    time_mode: "departure",
    result_count: 3
  });

  // 2) route_tab_select: strip PII and sanitize invalid mode_label
  assert.strictEqual(
    client.trackTabSelect({
      route_index: 1,
      mode_label: "東京 -> 博多",
      from: "tokyo",
      to: "hakata"
    }),
    true
  );
  const [, ev2, p2] = calls[1];
  assert.strictEqual(ev2, "route_tab_select");
  assert.deepStrictEqual(Object.keys(p2).sort(), ["mode_label", "route_index"]);
  assert.deepStrictEqual(p2, { route_index: 1, mode_label: "標準" });

  // 3) delay_vote_submit: reject invalid vote_status and strip lineId/ip
  assert.strictEqual(
    client.trackDelayVote({ vote_status: "TOEI_OEDO", result_state: "ok" }),
    false
  );
  assert.strictEqual(
    client.trackDelayVote({
      vote_status: "delay",
      result_state: "rate_limited",
      lineId: "TOEI_OEDO",
      ip: "203.0.113.10"
    }),
    true
  );
  const [, ev3, p3] = calls[2];
  assert.strictEqual(ev3, "delay_vote_submit");
  assert.deepStrictEqual(Object.keys(p3).sort(), ["result_state", "vote_status"]);
  assert.deepStrictEqual(p3, { vote_status: "delay", result_state: "rate_limited" });

  // 4) guide_cta_click: enforce guide_slug & cta_type whitelists and strip PII
  assert.strictEqual(client.trackGuideCta({ guide_slug: "shinjuku", cta_type: "web_tool" }), false);
  assert.strictEqual(client.trackGuideCta({ guide_slug: "toei-free-pass", cta_type: "adsense" }), false);
  assert.strictEqual(client.trackGuideCta(null), false);
  assert.strictEqual(calls.length, 3);

  assert.strictEqual(
    client.trackGuideCta({
      guide_slug: "toei-free-pass",
      cta_type: "google_play",
      from: "shinjuku",
      to: "roppongi",
      station: "新宿",
      url: "https://example.com/?from=shinjuku",
      ip: "203.0.113.10",
      userId: "user-123"
    }),
    true
  );
  assert.strictEqual(calls.length, 4);
  const [, ev4, p4] = calls[3];
  assert.strictEqual(ev4, "guide_cta_click");
  assert.deepStrictEqual(Object.keys(p4).sort(), ["cta_type", "guide_slug"]);
  assert.deepStrictEqual(p4, { guide_slug: "toei-free-pass", cta_type: "google_play" });

  const serialized = JSON.stringify(calls);
  for (const forbidden of ["新宿", "六本木", "shinjuku", "roppongi", "09:15", "武蔵小金井", "203.0.113.10", "TOEI_OEDO", "tokyo", "hakata", "user-123", "example.com"]) {
    assert(!serialized.includes(forbidden), `Forbidden PII/ID leaked into gtag payload: ${forbidden}`);
  }

  console.log("PASS: analytics.js whitelist & PII non-transmission tests");
}

function testGuideCtaDomBinding() {
  const calls = [];
  const client = analyticsApi.createAnalyticsClient({
    location: { protocol: "https:", hostname: "toei-pass-navi.web.app" },
    gtag: (...args) => calls.push(args)
  });

  const makeLink = (slug, ctaType) => {
    const el = createInteractiveFakeElement("a");
    el.setAttribute("data-guide-slug", slug);
    el.setAttribute("data-cta-type", ctaType);
    return el;
  };
  const validEl = makeLink("silver-pass", "web_tool");
  const invalidEl = makeLink("shinjuku", "web_tool");
  const fakeDoc = {
    readyState: "complete",
    querySelectorAll: (sel) => (sel === "[data-guide-slug][data-cta-type]" ? [validEl, invalidEl] : [])
  };

  assert.strictEqual(client.bindGuideCtaTracking(fakeDoc), 2);
  assert.strictEqual(client.bindGuideCtaTracking(fakeDoc), 0, "Repeated bind must not duplicate listeners");
  validEl.dispatchEvent("click");
  invalidEl.dispatchEvent("click");

  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0][1], "guide_cta_click");
  assert.deepStrictEqual(calls[0][2], { guide_slug: "silver-pass", cta_type: "web_tool" });

  // DOMContentLoaded deferred binding
  const deferredEl = makeLink("top", "guide_link");
  const docListeners = new Map();
  const loadingDoc = {
    readyState: "loading",
    addEventListener: (type, fn) => {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    querySelectorAll: () => [deferredEl]
  };
  assert.strictEqual(client.bindGuideCtaTracking(loadingDoc), 0);
  for (const fn of docListeners.get("DOMContentLoaded") || []) fn();
  deferredEl.dispatchEvent("click");
  assert.strictEqual(calls.length, 2);
  assert.deepStrictEqual(calls[1][2], { guide_slug: "top", cta_type: "guide_link" });

  console.log("PASS: analytics.js guide CTA DOM binding tests");
}

function createInteractiveFakeElement(tagName, id = "") {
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
    _subElements: new Map(),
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
    dispatchEvent: async (type, eventObj = {}) => {
      const ev = { preventDefault() {}, ...eventObj };
      for (const fn of listeners.get(type) || []) {
        await fn(ev);
      }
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
    querySelectorAll: (selector) => {
      const sub = el._subElements.get(selector);
      if (sub) return sub;
      const found = [];
      for (const ch of el.children || []) {
        if (selector === ".route-list-card" && ch.classList && ch.classList.contains("route-list-card")) found.push(ch);
        if (selector === ".rl-sort-tab" && ch.classList && ch.classList.contains("rl-sort-tab")) found.push(ch);
      }
      return found;
    },
    querySelector: () => null,
    closest: () => null,
    get nextElementSibling() { return createInteractiveFakeElement("div"); }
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
      if (id === "routeTabsContainer") {
        const matches = [...el._innerHTML.matchAll(/data-idx="(\d+)"/g)];
        el._subElements.set(
          ".route-tab",
          matches.map((m) => {
            const tab = createInteractiveFakeElement("button");
            tab.setAttribute("data-idx", m[1]);
            return tab;
          })
        );
      }
      if (id === "resultsContainer") {
        const matches = [...el._innerHTML.matchAll(/data-line-id="([^"]+)"\s+data-vote-status="([^"]+)"/g)];
        el._subElements.set(
          ".delay-vote-btn",
          matches.map((m) => {
            const btn = createInteractiveFakeElement("button");
            btn.setAttribute("data-line-id", m[1]);
            btn.setAttribute("data-vote-status", m[2]);
            return btn;
          })
        );
      }
    }
  });
  return el;
}

async function testAppIntegrationAnalytics() {
  const ids = [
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
  const elements = new Map(ids.map((id) => [id, createInteractiveFakeElement("div", id)]));
  elements.get("timeInput").value = "09:00";

  const storageMap = new Map();
  const localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k)
  };

  const transitJsonText = fs.readFileSync(path.join(rootDir, "transit-data.json"), "utf-8");
  const gtagCalls = [];
  let voteStatusResponse = { ok: true, cooldownSeconds: 1800 };

  const fetchMock = async (url) => {
    if (String(url).startsWith("./transit-data.json")) {
      return { ok: true, status: 200, async json() { return JSON.parse(transitJsonText); } };
    }
    if (String(url).includes("/api/v1/delay-status")) {
      return { ok: true, status: 200, async json() { return { lines: {} }; } };
    }
    if (String(url).includes("/api/v1/delay-vote")) {
      return {
        ok: voteStatusResponse.ok !== false,
        status: voteStatusResponse.status || 200,
        async json() { return voteStatusResponse; }
      };
    }
    return { ok: false, status: 404, async json() { return {}; } };
  };

  const sandbox = {
    console,
    Map,
    Set,
    Uint8Array,
    Int32Array,
    WeakMap,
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
    history: { state: null, pushState() {}, back() {} },
    scrollTo: () => {},
    addEventListener: () => {},
    document: {
      getElementById: (id) => elements.get(id) || null,
      createElement: (tag) => createInteractiveFakeElement(tag),
      querySelector: () => null
    },
    fetch: fetchMock,
    TOEI_DELAY_VOTE_API_URL: "https://toei-navi-delay-vote.mind-map-worker.workers.dev",
    location: { protocol: "https:", hostname: "toei-pass-navi.web.app" },
    gtag: (...args) => gtagCalls.push(args)
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  for (const file of ["router.js", "router-via.js", "router-list.js", "delay-vote.js", "history.js", "via-ui.js", "route-list-ui.js", "analytics.js", "app.js"]) {
    vm.runInContext(fs.readFileSync(path.join(rootDir, file), "utf-8"), sandbox);
  }

  // Wait for async transit-data.json load (Phase 2 must NOT auto-search)
  await new Promise((r) => setTimeout(r, 40));
  assert.strictEqual(gtagCalls.length, 0, "Initial load must NOT fire route_search");

  const fromInput = elements.get("fromInput");
  const toInput = elements.get("toInput");
  const searchBtn = elements.get("searchBtn");
  const swapBtn = elements.get("swapBtn");
  const homeQuickBtn = elements.get("homeQuickBtn");
  const backToInputBtn = elements.get("backToInputBtn");
  const presetContainer = elements.get("presetContainer");
  const useToeiFreePass = elements.get("useToeiFreePass");
  const arrModeBtn = elements.get("arrModeBtn");
  const routeListContainer = elements.get("routeListContainer");
  const resultsContainer = elements.get("resultsContainer");

  // 1) Swap / Home / Option changes on View 1 must NOT auto-search or fire GA4
  await swapBtn.dispatchEvent("click");
  await homeQuickBtn.dispatchEvent("click");
  useToeiFreePass.checked = false;
  await useToeiFreePass.dispatchEvent("change");
  await arrModeBtn.dispatchEvent("click");
  assert.strictEqual(gtagCalls.length, 0, "Input updates on View 1 must NOT auto-search");

  // 2) Manual search -> trigger_type: "manual" (carries updated options)
  fromInput.value = "新宿";
  toInput.value = "神田";
  await searchBtn.dispatchEvent("click");
  assert.strictEqual(gtagCalls.length, 1);
  assert.strictEqual(gtagCalls[0][1], "route_search");
  assert.strictEqual(gtagCalls[0][2].trigger_type, "manual");
  assert.strictEqual(gtagCalls[0][2].use_toei_pass, false);
  assert.strictEqual(gtagCalls[0][2].time_mode, "arrival");
  assert(gtagCalls[0][2].result_count >= 1);

  // 3) History chip -> trigger_type: "history"
  await backToInputBtn.dispatchEvent("click");
  const historyChip = presetContainer.children.find((c) => c.classList.contains("is-history"));
  assert(historyChip, "History chip should exist");
  await historyChip.dispatchEvent("click");
  assert.strictEqual(gtagCalls.length, 2);
  assert.strictEqual(gtagCalls[1][2].trigger_type, "history");

  // 4) Preset chip -> trigger_type: "preset"
  await backToInputBtn.dispatchEvent("click");
  const presetChip = presetContainer.children.find((c) => !c.classList.contains("is-history"));
  assert(presetChip, "Preset chip should exist");
  await presetChip.dispatchEvent("click");
  assert.strictEqual(gtagCalls.length, 3);
  assert.strictEqual(gtagCalls[2][2].trigger_type, "preset");

  // 5) Route list card select -> route_tab_select
  const cards = routeListContainer.querySelectorAll(".route-list-card");
  assert(cards.length > 0, "Route list cards should be rendered");
  const targetCard = cards[cards.length > 1 ? 1 : 0];
  await targetCard.dispatchEvent("click");
  assert.strictEqual(gtagCalls.length, 4);
  assert.strictEqual(gtagCalls[3][1], "route_tab_select");
  assert.strictEqual(gtagCalls[3][2].route_index, Number(targetCard.getAttribute("data-route-idx")));
  assert(analyticsApi.ALLOWED_MODE_LABELS.has(gtagCalls[3][2].mode_label));

  // 6) Delay vote submit -> delay_vote_submit without lineId
  const voteButtons = resultsContainer.querySelectorAll(".delay-vote-btn");
  assert(voteButtons.length > 0, "Delay vote buttons should be rendered on Kanto route");
  await voteButtons[0].dispatchEvent("click");
  assert.strictEqual(gtagCalls.length, 5);
  assert.strictEqual(gtagCalls[4][1], "delay_vote_submit");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(gtagCalls[4][2])), {
    vote_status: "delay",
    result_state: "ok"
  });

  // Verify NO station names, station IDs, line IDs, or times leaked into any gtag call
  const payloadDump = JSON.stringify(gtagCalls);
  for (const leak of ["新宿", "神田", "武蔵小金井", "六本木", "shinjuku", "kanda", "musashi_koganei", "roppongi", "09:00", "TOEI_", "JR_", "METRO_"]) {
    assert(!payloadDump.includes(leak), `App analytics leaked sensitive token: ${leak}`);
  }

  console.log("PASS: app.js GA4 event integration & initial-load suppression tests");
}

function testHtmlMarkupAndNoApiKey() {
  for (const fileName of ["index.html", "privacypolicy.html", "tokushoho.html"]) {
    const html = fs.readFileSync(path.join(rootDir, fileName), "utf-8");
    assert(
      html.includes('https://www.googletagmanager.com/gtag/js?id=G-8CSWRM9EYG'),
      `${fileName} must include GA4 gtag.js script`
    );
    assert(!html.includes("apiKey"), `${fileName} must NOT embed Firebase apiKey`);
  }
  const indexHtml = fs.readFileSync(path.join(rootDir, "index.html"), "utf-8");
  const analyticsPos = indexHtml.indexOf('./analytics.js?v=20261221-step1');
  const appPos = indexHtml.indexOf('./app.js?v=20261225');
  assert(analyticsPos !== -1 && appPos !== -1 && analyticsPos < appPos, "index.html must load analytics.js before app.js");
  assert(indexHtml.includes('data-guide-slug="top"') && indexHtml.includes('data-cta-type="guide_link"'), "index.html must include guide CTA");
  assert(indexHtml.includes('data-cta-type="google_play"') && indexHtml.includes("com.konju.toeipassnavi"), "index.html must include Google Play CTA");

  const guideFiles = [
    "guides/index.html",
    "guides/toei-free-pass.html",
    "guides/silver-pass.html",
    "guides/toei-bus-barrier-free.html",
    "guides/tokyo-subway-ticket-en.html"
  ];
  for (const relPath of guideFiles) {
    const html = fs.readFileSync(path.join(rootDir, relPath), "utf-8");
    assert(html.includes('https://www.googletagmanager.com/gtag/js?id=G-8CSWRM9EYG'), `${relPath} must include GA4`);
    assert(html.includes('localhost') && html.includes('127.0.0.1') && html.includes('file:'), `${relPath} must include local GA4 guard`);
    assert(!html.includes("apiKey"), `${relPath} must NOT embed Firebase apiKey`);
    assert(html.includes('/guides/guides.css?v=20261221-step1'), `${relPath} must load /guides/guides.css`);
    assert(html.includes('/analytics.js?v=20261221-step1'), `${relPath} must load /analytics.js`);
    assert(html.includes('<link rel="canonical"'), `${relPath} must include canonical link`);
    assert(!html.includes('href="./') && !html.includes('href="../'), `${relPath} must use root-relative internal paths`);
    for (const banned of ["絶対", "必ず最安", "No.1"]) {
      assert(!html.includes(banned), `${relPath} must not contain banned exaggeration: ${banned}`);
    }
    const slugMatches = [...html.matchAll(/data-guide-slug="([^"]+)"/g)];
    const ctaMatches = [...html.matchAll(/data-cta-type="([^"]+)"/g)];
    assert(slugMatches.length >= 2 && ctaMatches.length >= 2, `${relPath} must have CTA tracking attributes`);
    for (const m of slugMatches) {
      assert(analyticsApi.ALLOWED_GUIDE_SLUGS.has(m[1]), `${relPath} invalid data-guide-slug: ${m[1]}`);
    }
    for (const m of ctaMatches) {
      assert(analyticsApi.ALLOWED_CTA_TYPES.has(m[1]), `${relPath} invalid data-cta-type: ${m[1]}`);
    }
  }

  const sitemapXml = fs.readFileSync(path.join(rootDir, "sitemap.xml"), "utf-8");
  for (const url of [
    "https://toei-pass-navi.web.app/",
    "https://toei-pass-navi.web.app/guides/",
    "https://toei-pass-navi.web.app/guides/toei-free-pass",
    "https://toei-pass-navi.web.app/guides/silver-pass",
    "https://toei-pass-navi.web.app/guides/toei-bus-barrier-free",
    "https://toei-pass-navi.web.app/guides/tokyo-subway-ticket-en",
    "https://toei-pass-navi.web.app/privacypolicy",
    "https://toei-pass-navi.web.app/tokushoho"
  ]) {
    assert(sitemapXml.includes(`<loc>${url}</loc>`), `sitemap.xml missing ${url}`);
  }
  const robotsTxt = fs.readFileSync(path.join(rootDir, "robots.txt"), "utf-8");
  assert(robotsTxt.includes("Allow: /") && robotsTxt.includes("Sitemap: https://toei-pass-navi.web.app/sitemap.xml"));

  const firebaseJson = JSON.parse(fs.readFileSync(path.join(rootDir, "firebase.json"), "utf-8"));
  const headerSources = new Set((firebaseJson.hosting.headers || []).map((h) => h.source));
  for (const expectedSource of ["/guides", "/guides/", "/guides/*.html", "/privacypolicy", "/tokushoho", "/sitemap.xml", "/robots.txt"]) {
    assert(headerSources.has(expectedSource), `firebase.json missing Cache-Control rule for ${expectedSource}`);
  }

  const ppHtml = fs.readFileSync(path.join(rootDir, "privacypolicy.html"), "utf-8");
  assert(!ppHtml.includes("GitHub Pages"), "privacypolicy.html must not mention unused GitHub Pages");
  assert(ppHtml.includes("Google アナリティクス"), "privacypolicy.html JP must document GA4");
  assert(ppHtml.includes("Google Analytics 4"), "privacypolicy.html EN must document GA4");
  assert(ppHtml.includes("gaoptout"), "privacypolicy.html must include GA opt-out link");

  console.log("PASS: HTML GA4 tag, guides/sitemap/robots & Privacy Policy compliance tests");
}

(async () => {
  testEnvironmentGuards();
  testWhitelistAndPiiBlocking();
  testGuideCtaDomBinding();
  await testAppIntegrationAnalytics();
  testHtmlMarkupAndNoApiKey();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
