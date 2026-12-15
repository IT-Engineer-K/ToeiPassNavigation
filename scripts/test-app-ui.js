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

  const files = ["data.js", "router.js", "delay-vote.js", "history.js", "app.js"];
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

runUiIntegrationTest();
