/**
 * 首都圏（1都6県）統合データビルドスクリプト (build-nationwide-data.js)
 *
 * 使い方:
 *   node scripts/build-nationwide-data.js [--n02-dir <path>] [--cache-dir <path>]
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { execFileSync } = require("child_process");
const {
  normName,
  haversineKm,
  normalizeN02Props,
  findN02Files,
  loadCachedOdpt6,
  extractLineEdgesFromN02,
  buildProximityWalkEdges
} = require("./n02-topology");
const { getPrefAreasMap, classifyPrefectureFallback } = require("./nationwide-prefectures");
const { buildDisambiguatedNames, buildNationwideStationI18n } = require("./nationwide-i18n");
const { makeOperatorRegistry, shortOpTag } = require("./nationwide-operators");
const { makeLineRegistry } = require("./nationwide-lines");
const {
  TOEI_PRESERVED_LINE_IDS,
  EXPLICIT_TRANSFER_PAIRS,
  SUPPLEMENTAL_RAIL_EDGES,
  ODPT_LINE_ID_MAP
} = require("./kanto-transfers");

const ROOT_DIR = path.join(__dirname, "..");
const OVERRIDES_PATH = path.join(__dirname, "official-fare-overrides.json");
const SUPPORTED_LOCALES = ["ja", "en", "zh-Hans", "zh-Hant", "ko"];
const TARGET_KANTO_PREFECTURES = new Set([
  "東京都",
  "神奈川県",
  "埼玉県",
  "千葉県",
  "茨城県",
  "栃木県",
  "群馬県"
]);

function resolveCacheDir(customCacheDir) {
  if (customCacheDir && fs.existsSync(customCacheDir)) return customCacheDir;
  const localCache = path.join(ROOT_DIR, ".cache");
  if (fs.existsSync(localCache)) return localCache;
  try {
    const gitCommonDir = execFileSync("git", ["-C", ROOT_DIR, "rev-parse", "--git-common-dir"], {
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "ignore"]
    }).trim();
    if (gitCommonDir) {
      const commonCache = path.join(path.resolve(ROOT_DIR, gitCommonDir), "..", ".cache");
      if (fs.existsSync(commonCache)) return commonCache;
    }
  } catch (_err) {
    // ignore git lookup errors
  }
  return localCache;
}

function loadOfficialOverrides() {
  if (!fs.existsSync(OVERRIDES_PATH)) return {};
  return JSON.parse(fs.readFileSync(OVERRIDES_PATH, "utf-8"));
}

/**
 * ODPT odpt:RailwayFare 検算（dc:date が operator.fareUpdatedAt 以降の場合のみ採用し、旧データはスキップする）
 */
function verifyOdptRailwayFares(odpt6, operators) {
  const opMap = {
    Toei: "TOEI",
    TokyoMetro: "METRO",
    Yurikamome: "YURIKAMOME",
    TWR: "TWR",
    MIR: "MIR",
    TamaMonorail: "TAMA_MONORAIL"
  };
  let verifiedOps = 0;
  let skippedOps = 0;
  for (const [odptKey, opId] of Object.entries(opMap)) {
    const opData = odpt6[odptKey];
    const opObj = operators[opId];
    if (!opData || !opObj) continue;
    const fares = Array.isArray(opData.fares) ? opData.fares : [];
    if (fares.length === 0) {
      const sampleDate = opData.railways?.[0]?.["dc:date"] || "unknown";
      console.log(`ℹ️ ODPT 運賃検算スキップ (${odptKey}): odpt:RailwayFare 未収録 (railways dc:date=${sampleDate})`);
      skippedOps++;
      continue;
    }
    const minValidDate = opObj.fareUpdatedAt || "1970-01-01";
    const freshFares = fares.filter((f) => {
      const d = String(f["dc:date"] || "").slice(0, 10);
      return d && d >= minValidDate;
    });
    if (freshFares.length === 0) {
      const latestDate = fares.map((f) => String(f["dc:date"] || "").slice(0, 10)).sort().pop() || "unknown";
      console.log(`ℹ️ ODPT 運賃検算スキップ (${odptKey}): dc:date=${latestDate} < fareUpdatedAt=${minValidDate}`);
      skippedOps++;
      continue;
    }
    verifiedOps++;
    console.log(`✅ ODPT 運賃検算対象 (${odptKey}): 最新 ${freshFares.length}/${fares.length} 件 (dc:date >= ${minValidDate})`);
  }
  return { verifiedOps, skippedOps };
}

function makeSlug(str) {
  return (
    String(str || "station")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "station"
  );
}

function loadLegacyEdges() {
  const code = fs.readFileSync(path.join(ROOT_DIR, "data.js"), "utf-8");
  const sb = {};
  vm.createContext(sb);
  vm.runInContext(code + "\nthis.EDGES = EDGES;", sb);
  return sb.EDGES;
}

function applyOdptSupplements(odpt6, stationById, coordsByStationId, addUndirectedEdge) {
  const stationIdsByNormName = new Map();
  for (const st of stationById.values()) {
    const n = normName(st.name);
    if (!stationIdsByNormName.has(n)) stationIdsByNormName.set(n, []);
    stationIdsByNormName.get(n).push(st.id);
  }

  const resolveOdptStationId = (opData, orderItem) => {
    const rawTitle = String(orderItem?.["odpt:stationTitle"]?.ja || "")
      .replace(/〈.*?〉/g, "")
      .replace(/\u9EB9/g, "麹");
    const n = normName(rawTitle);
    const ids = stationIdsByNormName.get(n) || [];
    if (ids.length === 1) return ids[0];
    if (ids.length > 1) {
      const stObj = (opData.stations || []).find((s) => s["owl:sameAs"] === orderItem["odpt:station"]);
      const geo =
        stObj && typeof stObj["geo:long"] === "number" && typeof stObj["geo:lat"] === "number"
          ? [stObj["geo:long"], stObj["geo:lat"]]
          : null;
      if (geo) {
        let bestId = null;
        let bestDist = Infinity;
        for (const id of ids) {
          const c = coordsByStationId.get(id);
          if (!c) continue;
          const d = haversineKm(geo, c);
          if (d < bestDist) {
            bestDist = d;
            bestId = id;
          }
        }
        if (bestId && bestDist <= 1.0) return bestId;
      }
    }
    return null;
  };

  for (const opKey of ["TokyoMetro", "Yurikamome", "TWR", "MIR", "TamaMonorail"]) {
    const opData = odpt6[opKey];
    if (!opData) continue;
    for (const r of opData.railways || []) {
      const lineId = ODPT_LINE_ID_MAP[r["owl:sameAs"]];
      if (!lineId) continue;
      const order = (r["odpt:stationOrder"] || []).slice().sort((a, b) => a["odpt:index"] - b["odpt:index"]);
      for (let i = 1; i < order.length; i++) {
        const idA = resolveOdptStationId(opData, order[i - 1]);
        const idB = resolveOdptStationId(opData, order[i]);
        if (!idA || !idB || idA === idB) continue;
        const cA = coordsByStationId.get(idA);
        const cB = coordsByStationId.get(idB);
        const km = cA && cB ? Math.max(0.3, haversineKm(cA, cB) * 1.15) : 1.2;
        addUndirectedEdge(idA, idB, lineId, Math.max(1, Math.round(km / 0.58 + 0.35)), km, true);
      }
    }
  }
}

function main() {
  const args = process.argv.slice(2);
  const n02Idx = args.indexOf("--n02-dir");
  const customN02Dir = n02Idx >= 0 ? args[n02Idx + 1] : null;
  const cacheIdx = args.indexOf("--cache-dir");
  const cacheDir = resolveCacheDir(cacheIdx >= 0 ? args[cacheIdx + 1] : null);

  const pinsBundle = JSON.parse(fs.readFileSync(path.join(__dirname, "kanto-station-pins.json"), "utf-8"));
  const seedBundle = JSON.parse(fs.readFileSync(path.join(__dirname, "nationwide-i18n-seed.json"), "utf-8"));
  const linesMetaBundle = JSON.parse(fs.readFileSync(path.join(__dirname, "kanto-lines-meta.json"), "utf-8"));
  const odpt6 = loadCachedOdpt6(cacheDir);
  const legacyEdges = loadLegacyEdges();
  const n02Paths = findN02Files(cacheDir, customN02Dir);

  const operatorRegistry = makeOperatorRegistry(seedBundle.operators || {});
  const lineRegistry = makeLineRegistry(linesMetaBundle, operatorRegistry, seedBundle.lines || {});

  const stGeo = JSON.parse(fs.readFileSync(n02Paths.stPath, "utf-8"));
  const rsGeo = JSON.parse(fs.readFileSync(n02Paths.rsPath, "utf-8"));
  const groupMergeMap = pinsBundle.groupMergeMap || {};
  const groupResolve = (g) => groupMergeMap[g] || g;

  const groupMap = new Map();
  const stFeatsByLine = new Map();
  const lineInfoMap = new Map();

  for (const f of stGeo.features) {
    const p = normalizeN02Props(f.properties);
    const lineKey = `${p.opName}::${p.lineName}`;
    lineInfoMap.set(lineKey, { opName: p.opName, lineName: p.lineName, cat1: p.cat1, cat2: p.cat2 });
    const coords = f.geometry.coordinates;
    const pt = Array.isArray(coords[0]) ? coords[0] : coords;
    const g = groupResolve(p.stationGroup);

    if (!groupMap.has(g)) {
      groupMap.set(g, {
        g,
        rawName: normName(p.stationName),
        latSum: 0,
        lngSum: 0,
        n: 0,
        opNames: new Set(),
        lineNames: new Set()
      });
    }
    const entry = groupMap.get(g);
    entry.latSum += pt[1];
    entry.lngSum += pt[0];
    entry.n += 1;
    entry.opNames.add(p.opName);
    entry.lineNames.add(p.lineName);

    if (!stFeatsByLine.has(lineKey)) stFeatsByLine.set(lineKey, []);
    stFeatsByLine.get(lineKey).push(f);
  }

  const resolveGroupPref = (g, info) => {
    const seed = seedBundle.stations[g];
    if (seed?.pref) return seed.pref;
    if (info && info.n > 0) {
      return classifyPrefectureFallback(info.latSum / info.n, info.lngSum / info.n);
    }
    return null;
  };

  // Filter pinned stations and N02 groups strictly to 1都6県 (Tokyo, Kanagawa, Saitama, Chiba, Ibaraki, Tochigi, Gunma)
  const targetPinnedGroups = new Set();
  for (const [g] of Object.entries(pinsBundle.groupPins)) {
    const pref = resolveGroupPref(g, groupMap.get(g));
    if (pref && TARGET_KANTO_PREFECTURES.has(pref)) {
      targetPinnedGroups.add(g);
    }
  }

  // Count duplicate base names across 1都6県 groups + pinned names
  const baseNameGroupCount = new Map();
  const pinnedExactNames = new Set();
  for (const [g, st] of Object.entries(pinsBundle.groupPins)) {
    if (!targetPinnedGroups.has(g)) continue;
    pinnedExactNames.add(st.name);
    const bn = normName(st.name);
    baseNameGroupCount.set(bn, (baseNameGroupCount.get(bn) || 0) + 1);
  }
  for (const [g, info] of groupMap) {
    if (pinsBundle.groupPins[g]) continue;
    const pref = resolveGroupPref(g, info);
    if (!pref || !TARGET_KANTO_PREFECTURES.has(pref)) continue;
    baseNameGroupCount.set(info.rawName, (baseNameGroupCount.get(info.rawName) || 0) + 1);
  }

  // Count (baseName, pref) collisions among non-pinned 1都6県 stations
  const namePrefGroups = new Map();
  for (const [g, info] of groupMap) {
    if (pinsBundle.groupPins[g]) continue;
    const lat = info.latSum / info.n;
    const lng = info.lngSum / info.n;
    const seed = seedBundle.stations[g];
    const pref = seed?.pref || classifyPrefectureFallback(lat, lng);
    if (!TARGET_KANTO_PREFECTURES.has(pref)) continue;
    info.lat = lat;
    info.lng = lng;
    info.pref = pref;
    info.seed = seed;
    const pk = `${info.rawName}|${pref}`;
    if (!namePrefGroups.has(pk)) namePrefGroups.set(pk, []);
    namePrefGroups.get(pk).push(g);
  }

  const stationById = new Map();
  const groupToStationId = new Map();
  const usedIds = new Set();
  const usedExactNames = new Set();
  const coordsByStationId = new Map();

  // Pass 1: Pin 1都6県 Kanto stations first for 100% compatibility
  for (const [g, st] of Object.entries(pinsBundle.groupPins)) {
    if (!targetPinnedGroups.has(g)) continue;
    stationById.set(st.id, st);
    groupToStationId.set(g, st.id);
    usedIds.add(st.id);
    usedExactNames.add(st.name);
    const info = groupMap.get(g);
    if (info) {
      coordsByStationId.set(st.id, [info.lngSum / info.n, info.latSum / info.n]);
    }
  }
  for (const st of pinsBundle.extraStations || []) {
    if (!stationById.has(st.id)) {
      stationById.set(st.id, st);
      usedIds.add(st.id);
      usedExactNames.add(st.name);
    }
  }

  // Pass 2: Build remaining 1都6県 stations
  let disambiguatedCount = 0;
  for (const [g, info] of groupMap) {
    if (pinsBundle.groupPins[g] || groupToStationId.has(g)) continue;
    if (!info.pref || !TARGET_KANTO_PREFECTURES.has(info.pref)) continue;

    const i18n = buildNationwideStationI18n(info.rawName, info.seed);
    const isDupName = (baseNameGroupCount.get(info.rawName) || 0) > 1 || pinnedExactNames.has(info.rawName);
    let finalNames = i18n.baseNames;
    let displayName = info.rawName;

    if (isDupName) {
      disambiguatedCount++;
      const samePrefList = namePrefGroups.get(`${info.rawName}|${info.pref}`) || [];
      let extraTag = null;
      if (samePrefList.length > 1) {
        const opName = [...info.opNames][0] || "";
        const opObj = operatorRegistry.resolveOperator(opName, "12", "4");
        const opTag = shortOpTag(opName);
        extraTag = {
          ja: opTag,
          en: opObj.names?.en || opTag,
          "zh-Hans": opObj.names?.["zh-Hans"] || opTag,
          "zh-Hant": opObj.names?.["zh-Hant"] || opTag,
          ko: opObj.names?.ko || opTag
        };
      }
      finalNames = buildDisambiguatedNames(i18n.baseNames, info.pref, extraTag);
      displayName = finalNames.ja;

      // Guarantee 100% unique exact name even if same operator has two stations in one prefecture
      if (usedExactNames.has(displayName)) {
        const lineName = ([...info.lineNames][0] || "").replace(/線$/, "");
        extraTag = {
          ja: `${extraTag ? extraTag.ja + "・" : ""}${lineName}`,
          en: `${extraTag ? extraTag.en + " " : ""}${lineName}`,
          "zh-Hans": `${extraTag ? extraTag["zh-Hans"] + "·" : ""}${lineName}`,
          "zh-Hant": `${extraTag ? extraTag["zh-Hant"] + "·" : ""}${lineName}`,
          ko: `${extraTag ? extraTag.ko + "·" : ""}${lineName}`
        };
        finalNames = buildDisambiguatedNames(i18n.baseNames, info.pref, extraTag);
        displayName = finalNames.ja;
      }
    }
    while (usedExactNames.has(displayName)) {
      displayName = `${displayName}_${g.slice(-3)}`;
      finalNames = { ...finalNames, ja: displayName };
    }
    usedExactNames.add(displayName);

    const baseSlug = makeSlug(i18n.baseNames.en);
    let stId = baseSlug;
    let suffix = 2;
    while (usedIds.has(stId)) {
      stId = `${baseSlug}_${suffix++}`;
    }
    usedIds.add(stId);
    groupToStationId.set(g, stId);

    stationById.set(stId, {
      id: stId,
      name: displayName,
      kana: i18n.kana,
      area: info.pref,
      barrierFree: "",
      names: finalNames,
      areas: getPrefAreasMap(info.pref)
    });
    coordsByStationId.set(stId, [info.lng, info.lat]);
  }

  // Group RailroadSection by normalized lineKey
  const rsFeatsByLine = new Map();
  for (const f of rsGeo.features) {
    const p = normalizeN02Props(f.properties);
    const lineKey = `${p.opName}::${p.lineName}`;
    if (!rsFeatsByLine.has(lineKey)) rsFeatsByLine.set(lineKey, []);
    rsFeatsByLine.get(lineKey).push(f);
  }

  const edgeMap = new Map();
  const addUndirectedEdge = (fromId, toId, lineId, minutes, km, onlyIfMissing = false) => {
    if (!fromId || !toId || fromId === toId) return;
    if (!stationById.has(fromId) || !stationById.has(toId)) return;
    const [a, b] = fromId < toId ? [fromId, toId] : [toId, fromId];
    const key = `${a}|${b}|${lineId}`;
    if (onlyIfMissing && edgeMap.has(key)) return;
    const cleanKm = Math.max(0.1, Math.round(km * 100) / 100);
    const cleanMin = Math.max(1, Math.round(minutes));
    const prev = edgeMap.get(key);
    if (!prev || cleanKm < prev.km) {
      edgeMap.set(key, { from: a, to: b, line: lineId, minutes: cleanMin, km: cleanKm });
    }
  };

  // 1. Preserve Toei 6 lines + TOEI_BUS_MAIN + KEIO_BUS_LINE
  for (const e of legacyEdges) {
    if (TOEI_PRESERVED_LINE_IDS.has(e.line)) {
      addUndirectedEdge(e.from, e.to, e.line, e.minutes, e.km);
    }
  }

  // 2. Build edges for all 596 N02 lines
  const resolvedLinesById = new Map();
  for (const [lineKey, stFeats] of stFeatsByLine) {
    const info = lineInfoMap.get(lineKey);
    const meta = lineRegistry.resolveLine(info.opName, info.lineName, info.cat1, info.cat2);
    resolvedLinesById.set(meta.id, meta);
    if (TOEI_PRESERVED_LINE_IDS.has(meta.id)) continue;

    const rsFeats = rsFeatsByLine.get(lineKey) || [];
    const n02Edges = extractLineEdgesFromN02(stFeats, rsFeats, groupResolve, 150);
    for (const [pairKey, distKm] of n02Edges) {
      const [gA, gB] = pairKey.split("|");
      const idA = groupToStationId.get(gA);
      const idB = groupToStationId.get(gB);
      if (!idA || !idB) continue;
      const km = Math.max(0.2, distKm);
      const minutes = Math.max(1, Math.round(km / (meta.speed || 0.65) + 0.35));
      addUndirectedEdge(idA, idB, meta.id, minutes, km);
    }
  }

  // 3. ODPT 5 operators & Kanto JR supplemental segments
  applyOdptSupplements(odpt6, stationById, coordsByStationId, addUndirectedEdge);
  for (const e of SUPPLEMENTAL_RAIL_EDGES) {
    addUndirectedEdge(e.from, e.to, e.line, e.minutes, e.km);
  }

  // 3.5 Official operating-km & add-on fare overrides
  const overrides = loadOfficialOverrides();
  let kmOverrideCount = 0;
  for (const ov of overrides.edgeKmOverrides || []) {
    if (!stationById.has(ov.from) || !stationById.has(ov.to)) continue;
    const [a, b] = ov.from < ov.to ? [ov.from, ov.to] : [ov.to, ov.from];
    const key = `${a}|${b}|${ov.line}`;
    const existing = edgeMap.get(key);
    if (existing) {
      existing.km = Math.max(0.1, Math.round(ov.km * 100) / 100);
      kmOverrideCount++;
    }
  }
  let addOnOverrideCount = 0;
  for (const ao of overrides.edgeAddOnFares || []) {
    if (!stationById.has(ao.from) || !stationById.has(ao.to)) continue;
    const [a, b] = ao.from < ao.to ? [ao.from, ao.to] : [ao.to, ao.from];
    const key = `${a}|${b}|${ao.line}`;
    const existing = edgeMap.get(key);
    if (existing) {
      existing.addOnIc = ao.ic;
      existing.addOnTicket = ao.ticket;
      if (ao.addOnGroup) existing.addOnGroup = ao.addOnGroup;
      if (ao.addOnMax) existing.addOnMax = ao.addOnMax;
      addOnOverrideCount++;
    }
  }

  // 4. Walking transfers: explicit Kanto pairs + nationwide <= 0.35km proximity
  const railPairExists = new Set();
  for (const e of edgeMap.values()) {
    railPairExists.add(`${e.from}|${e.to}`);
  }
  const stationIdByExactName = new Map();
  const stationIdsByNormName = new Map();
  for (const st of stationById.values()) {
    stationIdByExactName.set(st.name, st.id);
    const n = normName(st.name);
    if (!stationIdsByNormName.has(n)) stationIdsByNormName.set(n, []);
    stationIdsByNormName.get(n).push(st.id);
  }
  const findIdByNameOrNorm = (label) => {
    if (stationIdByExactName.has(label)) return stationIdByExactName.get(label);
    const ids = stationIdsByNormName.get(normName(label));
    return ids && ids.length === 1 ? ids[0] : null;
  };
  for (const [nameA, nameB] of EXPLICIT_TRANSFER_PAIRS) {
    const idA = findIdByNameOrNorm(nameA);
    const idB = findIdByNameOrNorm(nameB);
    if (!idA || !idB || idA === idB) continue;
    const cA = coordsByStationId.get(idA);
    const cB = coordsByStationId.get(idB);
    const km = cA && cB ? Math.max(0.1, haversineKm(cA, cB)) : 0.3;
    addUndirectedEdge(idA, idB, "TRANSFER_WALK_LINE", Math.max(2, Math.round(km * 12)), km);
  }
  buildProximityWalkEdges(coordsByStationId, railPairExists, addUndirectedEdge, 0.35);

  // 5. Assemble active lines, stations, operators & prune disconnected islands
  const rawEdges = [...edgeMap.values()];
  const adjCheck = new Map();
  for (const e of rawEdges) {
    if (!adjCheck.has(e.from)) adjCheck.set(e.from, []);
    if (!adjCheck.has(e.to)) adjCheck.set(e.to, []);
    adjCheck.get(e.from).push(e.to);
    adjCheck.get(e.to).push(e.from);
  }
  const visitedComp = new Set();
  let mainComponent = new Set();
  for (const sid of adjCheck.keys()) {
    if (visitedComp.has(sid)) continue;
    const comp = new Set([sid]);
    const queue = [sid];
    visitedComp.add(sid);
    while (queue.length > 0) {
      const u = queue.shift();
      for (const v of adjCheck.get(u) || []) {
        if (!visitedComp.has(v)) {
          visitedComp.add(v);
          comp.add(v);
          queue.push(v);
        }
      }
    }
    if (comp.size > mainComponent.size) {
      mainComponent = comp;
    }
  }
  const finalEdges = rawEdges.filter((e) => mainComponent.has(e.from) && mainComponent.has(e.to));
  const usedLineIds = new Set(finalEdges.map((e) => e.line));
  const usedStationIds = new Set();
  for (const e of finalEdges) {
    usedStationIds.add(e.from);
    usedStationIds.add(e.to);
  }

  const finalLines = {};
  for (const line of Object.values(lineRegistry.staticLines)) {
    if (usedLineIds.has(line.id)) finalLines[line.id] = { ...line };
  }
  for (const [lineId, line] of resolvedLinesById) {
    if (usedLineIds.has(lineId) && !finalLines[lineId]) {
      const { speed, ...rest } = line;
      finalLines[lineId] = rest;
    }
  }
  for (const [fareClass, lineIds] of Object.entries(overrides.lineFareClasses || {})) {
    for (const lid of lineIds) {
      if (finalLines[lid]) finalLines[lid].fareClass = fareClass;
    }
  }
  for (const [lid, cfg] of Object.entries(overrides.lineFareTables || {})) {
    if (finalLines[lid]) {
      finalLines[lid].fareTable = cfg.fareTable;
      if (cfg.separateFareGroup) finalLines[lid].separateFareGroup = true;
      if (cfg.fareUpdatedAt) finalLines[lid].fareUpdatedAt = cfg.fareUpdatedAt;
      if (cfg.fareAccuracy) finalLines[lid].fareAccuracy = cfg.fareAccuracy;
    }
  }
  for (const [lid, accuracy] of Object.entries(overrides.lineFareAccuracy || {})) {
    if (finalLines[lid]) {
      finalLines[lid].fareAccuracy = accuracy;
    }
  }
  for (const [lid, addOnTable] of Object.entries(overrides.lineAddOnTables || {})) {
    if (finalLines[lid] && Array.isArray(addOnTable) && addOnTable.length > 0) {
      finalLines[lid].addOnTable = addOnTable;
    }
  }

  const finalStations = [...stationById.values()].filter((s) => usedStationIds.has(s.id));
  const usedOpIds = new Set(Object.values(finalLines).map((l) => l.operator));
  const finalOperators = {};
  for (const [opId, op] of Object.entries(operatorRegistry.operators)) {
    if (usedOpIds.has(opId)) {
      const copy = { ...op };
      const sfList = overrides.specialFares?.[opId];
      if (Array.isArray(sfList) && sfList.length > 0) {
        copy.specialFares = sfList
          .filter((sf) => usedStationIds.has(sf.from) && usedStationIds.has(sf.to))
          .map(({ from, to, ic, ticket, lines }) => ({
            from,
            to,
            ic,
            ticket,
            ...(Array.isArray(lines) && lines.length > 0 ? { lines } : {})
          }));
      }
      const bfCfg = overrides.bfZoneAddOn?.[opId];
      if (bfCfg && bfCfg.fare && Array.isArray(bfCfg.stations) && bfCfg.stations.length > 0) {
        copy.bfZoneAddOn = {
          fare: bfCfg.fare,
          stations: bfCfg.stations.filter((sid) => usedStationIds.has(sid))
        };
      }
      finalOperators[opId] = copy;
    }
  }

  verifyOdptRailwayFares(odpt6, finalOperators);

  // Assertions: 1都6県 Kanto pins intact, 5-lang complete, unique names
  for (const [g, st] of Object.entries(pinsBundle.groupPins)) {
    if (!targetPinnedGroups.has(g)) continue;
    if (!usedStationIds.has(st.id)) {
      throw new Error(`Pinned Kanto station missing or disconnected: ${st.id}`);
    }
  }
  for (const s of finalStations) {
    if (!s.kana) throw new Error(`Station ${s.id} missing kana`);
    for (const l of SUPPORTED_LOCALES) {
      if (!s.names?.[l]) throw new Error(`Station ${s.id} missing names.${l}`);
      if (s.area && !s.areas?.[l]) throw new Error(`Station ${s.id} missing areas.${l}`);
    }
  }
  for (const [id, line] of Object.entries(finalLines)) {
    for (const l of SUPPORTED_LOCALES) {
      if (!line.names?.[l]) throw new Error(`Line ${id} missing names.${l}`);
    }
  }
  for (const [id, op] of Object.entries(finalOperators)) {
    for (const l of SUPPORTED_LOCALES) {
      if (!op.names?.[l]) throw new Error(`Operator ${id} missing names.${l}`);
    }
  }

  const outPath = path.join(ROOT_DIR, "transit-data.json");
  const payload = {
    updatedAt: new Date().toISOString(),
    operators: finalOperators,
    lines: finalLines,
    stations: finalStations,
    edges: finalEdges
  };
  fs.writeFileSync(outPath, JSON.stringify(payload) + "\n", "utf-8");

  const sizeMb = (fs.statSync(outPath).size / (1024 * 1024)).toFixed(2);
  console.log(
    `✅ 首都圏（1都6県）データ生成完了: 事業者 ${Object.keys(finalOperators).length}社 / 路線 ${Object.keys(finalLines).length}路線 / 駅 ${finalStations.length}駅 / 区間 ${finalEdges.length}区間 (同名異駅補記 ${disambiguatedCount}件, 営業キロ補正 ${kmOverrideCount}件, 加算運賃 ${addOnOverrideCount}件, ${sizeMb} MB)`
  );
}

main();
