// ============================================================================
// 都営交通無料乗車券（乗車証）専用 ルート検索・運賃・時刻・バリアフリー計算エンジン
// ============================================================================

function round1(x) {
  return Math.round((x + Number.EPSILON) * 10) / 10;
}

function getFareGroupId(operatorId, lineId) {
  if (operatorId === "TOEI") {
    if (lineId === "TOEI_ARAKAWA") return "TOEI_ARAKAWA";
    if (lineId === "TOEI_TONERI") return "TOEI_TONERI";
  }
  if (typeof LINES !== "undefined" && LINES[lineId] && LINES[lineId].separateFareGroup) {
    return lineId;
  }
  return operatorId;
}

function isFlatFareGroup(fareGroupId) {
  return fareGroupId === "TOEI_BUS" || fareGroupId === "KEIO_BUS" || fareGroupId === "TOEI_ARAKAWA";
}

function resolveLineFareAccuracy(opObj, lineObj) {
  if (lineObj && lineObj.fareAccuracy) return lineObj.fareAccuracy;
  if (opObj && opObj.fareAccuracy) return opObj.fareAccuracy;
  return "exact";
}

function lookupFareTable(table, roundedKm, isTicket) {
  const key = isTicket ? "ticket" : "ic";
  const len = table.length;
  for (let i = 0; i < len; i++) {
    if (roundedKm <= table[i].maxKm) return table[i][key];
  }
  return table[len - 1][key];
}

/**
 * 事業者と乗車距離(km)から支払運賃を計算する（余計な「おトク額」比較は出さない）
 */
function calculateOperatorFareFromRoundedKm(op, operatorId, roundedKm, isTicket, useToeiFreePass, lineId = null, fareClass = undefined) {
  if (!op) return 0;

  if (op.isFreeWithToeiPass && useToeiFreePass) {
    return 0;
  }

  if (operatorId === "TOEI_BUS" || operatorId === "KEIO_BUS") {
    return op.flatFare || 210;
  }
  if (operatorId === "TOEI") {
    if (lineId === "TOEI_ARAKAWA") {
      return isTicket ? 170 : 168;
    }
    if (lineId === "TOEI_TONERI") {
      if (roundedKm <= 2) return isTicket ? 170 : 168;
      if (roundedKm <= 4) return isTicket ? 240 : 231;
      if (roundedKm <= 7) return isTicket ? 290 : 283;
      return isTicket ? 340 : 335;
    }
    if (roundedKm <= 4) return isTicket ? 180 : 178;
    if (roundedKm <= 9) return 220;
    if (roundedKm <= 15) return isTicket ? 280 : 272;
    if (roundedKm <= 21) return isTicket ? 330 : 325;
    if (roundedKm <= 27) return isTicket ? 380 : 377;
    return 430;
  }
  const lineObj = lineId && typeof LINES !== "undefined" ? LINES[lineId] : null;
  if (lineObj && lineObj.fareTable && lineObj.fareTable.length > 0) {
    return lookupFareTable(lineObj.fareTable, roundedKm, isTicket);
  }
  const effectiveClass = fareClass !== undefined ? fareClass : (lineObj ? lineObj.fareClass : null);
  if (effectiveClass === "local" && op.localFareTable && op.localFareTable.length > 0) {
    return lookupFareTable(op.localFareTable, roundedKm, isTicket);
  }
  if (effectiveClass === "urban" && op.urbanFareTable && op.urbanFareTable.length > 0) {
    return lookupFareTable(op.urbanFareTable, roundedKm, isTicket);
  }
  if (op.fareTable && op.fareTable.length > 0) {
    return lookupFareTable(op.fareTable, roundedKm, isTicket);
  }
  return 0;
}

function calculateOperatorFareFromObj(op, operatorId, km, options, lineId = null, fareClass = undefined) {
  if (!op) return 0;
  const useToeiFreePass = Boolean(options && options.useToeiFreePass);
  if (op.isFreeWithToeiPass && useToeiFreePass) {
    return 0;
  }
  const isTicket = Boolean(options && options.fareType === "ticket");
  const roundedKm = round1(km);
  return calculateOperatorFareFromRoundedKm(op, operatorId, roundedKm, isTicket, useToeiFreePass, lineId, fareClass);
}

function calculateOperatorFare(operatorId, km, options, lineId = null, fareClass = undefined) {
  return calculateOperatorFareFromObj(OPERATORS[operatorId], operatorId, km, options, lineId, fareClass);
}

let cachedEdgeMetaRef = null;
let cachedEdgeMetaMap = null;
function getEdgeMetaMap() {
  if (typeof EDGES === "undefined") return null;
  if (cachedEdgeMetaRef === EDGES && cachedEdgeMetaMap) return cachedEdgeMetaMap;
  const map = new Map();
  for (let i = 0; i < EDGES.length; i++) {
    const e = EDGES[i];
    if (e.addOnIc || e.addOnTicket) {
      const a = e.from < e.to ? e.from : e.to;
      const b = e.from < e.to ? e.to : e.from;
      map.set(`${a}|${b}|${e.line}`, e);
    }
  }
  cachedEdgeMetaRef = EDGES;
  cachedEdgeMetaMap = map;
  return map;
}

let cachedBfZoneOpMap = null;
let cachedBfZoneOpsRef = null;
function getOpBfZoneSet(opObj) {
  if (!opObj || !opObj.bfZoneAddOn || !Array.isArray(opObj.bfZoneAddOn.stations)) return null;
  if (cachedBfZoneOpsRef !== OPERATORS || !cachedBfZoneOpMap) {
    cachedBfZoneOpsRef = OPERATORS;
    cachedBfZoneOpMap = new Map();
  }
  let set = cachedBfZoneOpMap.get(opObj);
  if (!set) {
    set = new Set(opObj.bfZoneAddOn.stations);
    cachedBfZoneOpMap.set(opObj, set);
  }
  return set;
}

function findSpecialFare(op, fromId, toId, singleLineId) {
  if (!op || !Array.isArray(op.specialFares) || op.specialFares.length === 0) return null;
  for (let i = 0; i < op.specialFares.length; i++) {
    const sf = op.specialFares[i];
    if ((sf.from === fromId && sf.to === toId) || (sf.from === toId && sf.to === fromId)) {
      if (!sf.lines || (singleLineId && sf.lines.includes(singleLineId))) {
        return sf;
      }
    }
  }
  return null;
}

/**
 * 分単位の時刻を "HH:MM" 形式にフォーマット
 */
function formatMinutesToTime(totalMins) {
  const normalized = ((totalMins % 1440) + 1440) % 1440;
  const hh = String(Math.floor(normalized / 60)).padStart(2, "0");
  const mm = String(normalized % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

/**
 * 経路のステップ配列から、連続する同一事業者の距離通算・発着時刻・経過駅一覧を算出する
 */
function evaluatePath(steps, options) {
  if (!steps || steps.length === 0) return null;

  const segments = [];
  const edgeMetaMap = getEdgeMetaMap();
  const isTicketEval = Boolean(options && options.fareType === "ticket");
  for (const step of steps) {
    const lineObj = LINES[step.line];
    if (!lineObj) return null;
    const opObj = OPERATORS[lineObj.operator];
    if (!opObj) return null;

    let stepAddOn = 0;
    let stepAddOnGroup = "";
    let stepAddOnMax = 0;
    if (edgeMetaMap && edgeMetaMap.size > 0) {
      const a = step.from < step.to ? step.from : step.to;
      const b = step.from < step.to ? step.to : step.from;
      const meta = edgeMetaMap.get(`${a}|${b}|${step.line}`);
      if (meta) {
        stepAddOn = isTicketEval ? (meta.addOnTicket || 0) : (meta.addOnIc || 0);
        stepAddOnGroup = meta.addOnGroup || "";
        stepAddOnMax = meta.addOnMax || 0;
      }
    }

    const lastSeg = segments[segments.length - 1];
    if (lastSeg && lastSeg.lineId === step.line) {
      lastSeg.to = step.to;
      lastSeg.minutes += step.minutes;
      lastSeg.rawKm = Math.round((lastSeg.rawKm + step.km) * 100) / 100;
      lastSeg.km = round1(lastSeg.rawKm);
      if (stepAddOn > 0) {
        lastSeg.addOnSteps.push({ fare: stepAddOn, group: stepAddOnGroup, max: stepAddOnMax });
      }
      lastSeg.stops.push({ id: step.to, minutesFromStart: lastSeg.minutes });
    } else {
      const rawKm = Math.round(step.km * 100) / 100;
      segments.push({
        lineId: step.line,
        lineName: lineObj.name,
        lineColor: lineObj.color,
        lineCode: lineObj.code,
        fareClass: lineObj.fareClass || null,
        fareAccuracy: resolveLineFareAccuracy(opObj, lineObj),
        dirHint: lineObj.dirHint || "",
        operatorId: lineObj.operator,
        operatorName: opObj.name,
        isToeiFree: Boolean(opObj.isFreeWithToeiPass),
        from: step.from,
        to: step.to,
        minutes: step.minutes,
        rawKm,
        km: round1(rawKm),
        addOnSteps: stepAddOn > 0 ? [{ fare: stepAddOn, group: stepAddOnGroup, max: stepAddOnMax }] : [],
        stops: [
          { id: step.from, minutesFromStart: 0 },
          { id: step.to, minutesFromStart: step.minutes }
        ]
      });
    }
  }

  let totalFare = 0;
  let i = 0;
  while (i < segments.length) {
    const currentOp = segments[i].operatorId;
    const currentFareGroup = getFareGroupId(currentOp, segments[i].lineId);
    const opObj = OPERATORS[currentOp];
    if (isFlatFareGroup(currentFareGroup)) {
      const fare = calculateOperatorFare(currentOp, segments[i].km, options, segments[i].lineId);
      segments[i].fare = fare;
      segments[i].fareLabel = (opObj.isFreeWithToeiPass && options.useToeiFreePass)
        ? "都営無料乗車券"
        : (currentFareGroup === "TOEI_ARAKAWA" ? segments[i].lineName : `${opObj.name}`);
      totalFare += fare;
      i++;
    } else {
      let combinedKm = segments[i].rawKm;
      let uniformClass = segments[i].fareClass || null;
      let hasLocalClass = segments[i].fareClass === "local";
      let hasNonLocalClass = segments[i].fareClass !== "local";
      let j = i + 1;
      while (j < segments.length && getFareGroupId(segments[j].operatorId, segments[j].lineId) === currentFareGroup) {
        combinedKm = Math.round((combinedKm + segments[j].rawKm) * 100) / 100;
        if ((segments[j].fareClass || null) !== uniformClass) uniformClass = null;
        if (segments[j].fareClass === "local") hasLocalClass = true;
        else hasNonLocalClass = true;
        j++;
      }
      const roundedCombinedKm = round1(combinedKm);
      const singleLineId = j === i + 1 ? segments[i].lineId : null;
      const isFreePass = Boolean(opObj.isFreeWithToeiPass && options.useToeiFreePass);
      const sf = isFreePass ? null : findSpecialFare(opObj, segments[i].from, segments[j - 1].to, singleLineId);
      let fare;
      if (sf) {
        fare = isTicketEval ? sf.ticket : sf.ic;
      } else {
        fare = calculateOperatorFare(currentOp, combinedKm, options, segments[i].lineId, uniformClass);
        if (!isFreePass) {
          let addOnTotal = 0;
          const groupSums = new Map();
          const groupMaxes = new Map();
          const lineAddOnKms = new Map();
          for (let k = i; k < j; k++) {
            const segLine = typeof LINES !== "undefined" ? LINES[segments[k].lineId] : null;
            if (segLine && Array.isArray(segLine.addOnTable) && segLine.addOnTable.length > 0) {
              lineAddOnKms.set(
                segments[k].lineId,
                Math.round(((lineAddOnKms.get(segments[k].lineId) || 0) + segments[k].rawKm) * 100) / 100
              );
            }
            for (const ao of segments[k].addOnSteps) {
              if (ao.group) {
                groupSums.set(ao.group, (groupSums.get(ao.group) || 0) + ao.fare);
                if (ao.max) groupMaxes.set(ao.group, ao.max);
              } else {
                addOnTotal += ao.fare;
              }
            }
          }
          for (const [grp, gSum] of groupSums) {
            const gMax = groupMaxes.get(grp);
            addOnTotal += gMax ? Math.min(gMax, gSum) : gSum;
          }
          for (const [lid, lKm] of lineAddOnKms) {
            addOnTotal += lookupFareTable(LINES[lid].addOnTable, round1(lKm), isTicketEval);
          }
          const bfSet = getOpBfZoneSet(opObj);
          if (bfSet && opObj.bfZoneAddOn && opObj.bfZoneAddOn.fare && bfSet.has(segments[i].from) && bfSet.has(segments[j - 1].to)) {
            addOnTotal += opObj.bfZoneAddOn.fare;
          }
          fare += addOnTotal;
        }
      }
      segments[i].fare = fare;
      segments[i].fareLabel = isFreePass
        ? "都営無料乗車券"
        : `${opObj.name} (${roundedCombinedKm.toFixed(1)}km)`;

      for (let k = i + 1; k < j; k++) {
        segments[k].fare = 0;
        segments[k].isThroughFare = true;
        segments[k].fareLabel = isFreePass
          ? "都営無料乗車券"
          : `${opObj.name} 乗継通算`;
      }
      if (!isFreePass && !sf && currentOp === "JR" && hasLocalClass && hasNonLocalClass) {
        for (let k = i; k < j; k++) {
          segments[k].fareAccuracy = "estimated";
        }
      }
      totalFare += fare;
      i = j;
    }
  }
  for (const seg of segments) delete seg.addOnSteps;

  // バリアフリー余裕乗換（エレベーター移動を考慮して通常5分、ゆっくり乗換モード時は9分）
  const transferMargin = options.accessibleTransfer ? 9 : 5;
  const rideMinutes = segments.reduce((acc, s) => acc + s.minutes, 0);
  const transferCount = Math.max(0, segments.length - 1);
  const totalMinutes = rideMinutes + transferCount * transferMargin;

  // 時刻計算（出発時刻指定 or 到着時刻指定）
  const baseMins = options.baseTimeMinutes !== undefined ? options.baseTimeMinutes : (9 * 60);
  const isArrivalMode = options.timeMode === "arrival";
  const departTotalMins = isArrivalMode ? (baseMins - totalMinutes) : baseMins;
  const arriveTotalMins = isArrivalMode ? baseMins : (baseMins + totalMinutes);

  let cursorMins = departTotalMins;
  for (let idx = 0; idx < segments.length; idx++) {
    const seg = segments[idx];
    seg.depTime = formatMinutesToTime(cursorMins);
    cursorMins += seg.minutes;
    seg.arrTime = formatMinutesToTime(cursorMins);
    if (idx < segments.length - 1) {
      seg.transferWaitMinutes = transferMargin;
      cursorMins += transferMargin;
    }
  }

  return {
    segments,
    steps: steps.slice(),
    totalFare,
    rideMinutes,
    transferCount,
    transferMargin,
    totalMinutes,
    departTime: formatMinutesToTime(departTotalMins),
    arriveTime: formatMinutesToTime(arriveTotalMins),
    totalKm: round1(Math.round(segments.reduce((acc, s) => acc + s.rawKm, 0) * 100) / 100)
  };
}

function buildAdjacencyList(includeToeiBus = true) {
  const adj = {};
  for (const st of STATIONS) {
    adj[st.id] = [];
  }
  for (const edge of EDGES) {
    const lineObj = LINES[edge.line];
    if (!lineObj) continue;
    if (!includeToeiBus && lineObj.operator === "TOEI_BUS") {
      continue;
    }
    if (adj[edge.from] && adj[edge.to]) {
      adj[edge.from].push({ to: edge.to, line: edge.line, minutes: edge.minutes, km: edge.km });
      adj[edge.to].push({ to: edge.from, line: edge.line, minutes: edge.minutes, km: edge.km });
    }
  }
  return adj;
}

/**
 * 探索高速化用の軽量二分ヒープ（最小スコア優先）
 */
class MinHeap {
  constructor() {
    this.items = [];
  }
  get length() {
    return this.items.length;
  }
  push(item) {
    const items = this.items;
    items.push(item);
    let idx = items.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (items[parent].score <= items[idx].score) break;
      const tmp = items[parent];
      items[parent] = items[idx];
      items[idx] = tmp;
      idx = parent;
    }
  }
  pop() {
    const items = this.items;
    if (items.length === 0) return null;
    const top = items[0];
    const last = items.pop();
    if (items.length > 0) {
      items[0] = last;
      let idx = 0;
      const len = items.length;
      while (true) {
        const left = (idx << 1) + 1;
        const right = left + 1;
        let smallest = idx;
        if (left < len && items[left].score < items[smallest].score) smallest = left;
        if (right < len && items[right].score < items[smallest].score) smallest = right;
        if (smallest === idx) break;
        const tmp = items[idx];
        items[idx] = items[smallest];
        items[smallest] = tmp;
        idx = smallest;
      }
    }
    return top;
  }
}

let cachedGraphWithBus = null;
let cachedGraphWithoutBus = null;

function buildCompiledGraph(includeToeiBus = true) {
  const cached = includeToeiBus ? cachedGraphWithBus : cachedGraphWithoutBus;
  if (
    cached &&
    cached.stationsRef === STATIONS &&
    cached.edgesRef === EDGES &&
    cached.linesRef === LINES &&
    cached.operatorsRef === OPERATORS
  ) {
    return cached;
  }

  const stationCount = STATIONS.length;
  const stationIdToIdx = new Map();
  const stationIds = new Array(stationCount);
  for (let i = 0; i < stationCount; i++) {
    const id = STATIONS[i].id;
    stationIdToIdx.set(id, i);
    stationIds[i] = id;
  }

  const opKeys = Object.keys(OPERATORS);
  const opIdToIdx = new Map();
  const opObjs = new Array(opKeys.length);
  const opSpecialFares = new Array(opKeys.length);
  const opBfZoneSets = new Array(opKeys.length);
  for (let i = 0; i < opKeys.length; i++) {
    const id = opKeys[i];
    opIdToIdx.set(id, i);
    opObjs[i] = OPERATORS[id];
    const sfList = OPERATORS[id]?.specialFares;
    if (Array.isArray(sfList) && sfList.length > 0) {
      const sfMap = new Map();
      for (const sf of sfList) {
        const idxA = stationIdToIdx.get(sf.from);
        const idxB = stationIdToIdx.get(sf.to);
        if (idxA === undefined || idxB === undefined) continue;
        const [a, b] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
        const key = `${a}|${b}`;
        if (!sfMap.has(key)) sfMap.set(key, []);
        sfMap.get(key).push(sf);
      }
      opSpecialFares[i] = sfMap;
    } else {
      opSpecialFares[i] = null;
    }
    const bfStations = OPERATORS[id]?.bfZoneAddOn?.stations;
    if (Array.isArray(bfStations) && bfStations.length > 0 && OPERATORS[id]?.bfZoneAddOn?.fare) {
      const bfSet = new Set();
      for (const sid of bfStations) {
        const idx = stationIdToIdx.get(sid);
        if (idx !== undefined) bfSet.add(idx);
      }
      opBfZoneSets[i] = bfSet;
    } else {
      opBfZoneSets[i] = null;
    }
  }

  const fareGroupIdToIdx = new Map();
  function getFareGroupIndex(groupId) {
    let idx = fareGroupIdToIdx.get(groupId);
    if (idx === undefined) {
      idx = fareGroupIdToIdx.size;
      fareGroupIdToIdx.set(groupId, idx);
    }
    return idx;
  }

  const lineKeys = Object.keys(LINES);
  const lineIdToIdx = new Map();
  const lineIds = new Array(lineKeys.length);
  for (let i = 0; i < lineKeys.length; i++) {
    lineIdToIdx.set(lineKeys[i], i);
    lineIds[i] = lineKeys[i];
  }

  const adj = Array.from({ length: stationCount }, () => []);
  for (const edge of EDGES) {
    const lineObj = LINES[edge.line];
    if (!lineObj) continue;
    if (!includeToeiBus && lineObj.operator === "TOEI_BUS") {
      continue;
    }
    const fromIdx = stationIdToIdx.get(edge.from);
    const toIdx = stationIdToIdx.get(edge.to);
    const lineIdx = lineIdToIdx.get(edge.line);
    const opIdx = opIdToIdx.get(lineObj.operator);
    if (
      fromIdx === undefined ||
      toIdx === undefined ||
      lineIdx === undefined ||
      opIdx === undefined
    ) {
      continue;
    }
    const fareGroupId = getFareGroupId(lineObj.operator, edge.line);
    const fareGroupIdx = getFareGroupIndex(fareGroupId);
    const isBus = isFlatFareGroup(fareGroupId);
    const km100 = Math.round((edge.km + Number.EPSILON) * 100);
    const fareClassCode = lineObj.fareClass === "local" ? 1 : lineObj.fareClass === "urban" ? 2 : 0;
    const addOnIc = edge.addOnIc || 0;
    const addOnTicket = edge.addOnTicket || 0;
    const addOnGroup = edge.addOnGroup || "";
    const addOnMax = edge.addOnMax || 0;
    const addOnTable = Array.isArray(lineObj.addOnTable) && lineObj.addOnTable.length > 0 ? lineObj.addOnTable : null;
    adj[fromIdx].push({
      toIdx,
      toId: edge.to,
      lineIdx,
      lineId: edge.line,
      opIdx,
      fareGroupIdx,
      fareClassCode,
      addOnIc,
      addOnTicket,
      addOnGroup,
      addOnMax,
      addOnTable,
      isBus,
      minutes: edge.minutes,
      km: edge.km,
      km100
    });
    adj[toIdx].push({
      toIdx: fromIdx,
      toId: edge.from,
      lineIdx,
      lineId: edge.line,
      opIdx,
      fareGroupIdx,
      fareClassCode,
      addOnIc,
      addOnTicket,
      addOnGroup,
      addOnMax,
      addOnTable,
      isBus,
      minutes: edge.minutes,
      km: edge.km,
      km100
    });
  }

  const built = {
    stationsRef: STATIONS,
    edgesRef: EDGES,
    linesRef: LINES,
    operatorsRef: OPERATORS,
    stationIdToIdx,
    stationIds,
    opKeys,
    opObjs,
    opSpecialFares,
    opBfZoneSets,
    lineIds,
    lineCount: lineKeys.length,
    adj
  };
  if (includeToeiBus) {
    cachedGraphWithBus = built;
  } else {
    cachedGraphWithoutBus = built;
  }
  return built;
}

function computeModeScore(mode, totalFare, totalMinutes, transferCount) {
  if (mode === "cheapest") {
    return totalFare * 1000 + totalMinutes * 10 + transferCount * 20;
  }
  if (mode === "fastest") {
    return totalMinutes * 1000 + totalFare * 2 + transferCount * 40;
  }
  if (mode === "easiest") {
    return transferCount * 15000 + totalMinutes * 80 + totalFare * 5;
  }
  if (mode === "balanced") {
    return totalFare + totalMinutes * 10 + transferCount * 45;
  }
  return 0;
}

function reconstructSteps(node) {
  const steps = [];
  let cursor = node;
  while (cursor !== null) {
    if (cursor.step !== null) {
      steps.push(cursor.step);
    }
    cursor = cursor.parent;
  }
  steps.reverse();
  return steps;
}

/**
 * モード別の増分ダイクストラ探索（ステップ数上限撤廃・多駅グラフ対応）
 * - "cheapest" (安): 支払額最小
 * - "fastest" (早): 所要時間最短
 * - "easiest" (楽): 乗換回数最小・バリアフリー優先
 * - "balanced": 時間と料金のバランス
 */
function findBestRouteByMode(fromId, toId, options, mode, graph) {
  const fromIdx = graph.stationIdToIdx.get(fromId);
  const toIdx = graph.stationIdToIdx.get(toId);
  if (fromIdx === undefined || toIdx === undefined) return null;

  const transferMargin = options.accessibleTransfer ? 9 : 5;
  const useToeiFreePass = Boolean(options && options.useToeiFreePass);
  const isTicket = Boolean(options && options.fareType === "ticket");
  const lineCount = graph.lineCount || 1;
  const heap = new MinHeap();
  heap.push({
    parent: null,
    step: null,
    stationIdx: fromIdx,
    lastLineIdx: -1,
    currentFareGroupIdx: -1,
    committedFare: 0,
    currentOpFare: 0,
    priorOpSegsKm100: 0,
    currSegKm100: 0,
    opStartStationIdx: fromIdx,
    opSingleLineIdx: -1,
    opClassCode: 0,
    opAddOnFare: 0,
    lastAddOnGroup: "",
    groupAddOnFare: 0,
    addOnTableRef: null,
    addOnTableKm100: 0,
    addOnTableFare: 0,
    rideMinutes: 0,
    transferCount: 0,
    score: 0
  });

  const bestScoreAtState = new Map();
  let bestResult = null;
  let bestFinalScore = Infinity;

  while (heap.length > 0) {
    const current = heap.pop();

    if (current.score >= bestFinalScore) break;

    if (current.lastLineIdx !== -1) {
      const currentKey = current.stationIdx * lineCount + current.lastLineIdx;
      const recorded = bestScoreAtState.get(currentKey);
      if (recorded !== undefined && current.score > recorded) {
        continue;
      }
    }

    if (current.stationIdx === toIdx) {
      const evaluated = evaluatePath(reconstructSteps(current), options);
      if (evaluated) {
        bestFinalScore = current.score;
        bestResult = evaluated;
      }
      continue;
    }

    const parentStationIdx = current.parent !== null ? current.parent.stationIdx : -1;
    const fromStationId = graph.stationIds[current.stationIdx];
    const neighbors = graph.adj[current.stationIdx];

    for (let i = 0; i < neighbors.length; i++) {
      const edge = neighbors[i];
      if (edge.toIdx === parentStationIdx) continue;

      const sameLine = current.lastLineIdx === edge.lineIdx;
      const nextTransferCount =
        current.lastLineIdx !== -1 && !sameLine
          ? current.transferCount + 1
          : current.transferCount;
      const nextRideMinutes = current.rideMinutes + edge.minutes;
      const nextTotalMinutes = nextRideMinutes + nextTransferCount * transferMargin;

      let nextCommittedFare = current.committedFare;
      let nextCurrentOpFare = 0;
      let nextPriorOpSegsKm100 = 0;
      let nextCurrSegKm100 = 0;
      let nextOpStartStationIdx = current.opStartStationIdx;
      let nextOpSingleLineIdx = current.opSingleLineIdx;
      let nextOpClassCode = current.opClassCode;
      let nextOpAddOnFare = 0;
      let nextLastAddOnGroup = "";
      let nextGroupAddOnFare = 0;
      let nextAddOnTableRef = null;
      let nextAddOnTableKm100 = 0;
      let nextAddOnTableFare = 0;

      if (edge.isBus) {
        if (!sameLine) {
          nextCommittedFare += current.currentOpFare;
          nextOpStartStationIdx = current.stationIdx;
        }
        nextOpSingleLineIdx = edge.lineIdx;
        nextOpClassCode = 0;
        nextCurrSegKm100 = sameLine
          ? current.currSegKm100 + edge.km100
          : edge.km100;
        nextCurrentOpFare = sameLine
          ? current.currentOpFare
          : calculateOperatorFareFromRoundedKm(
              graph.opObjs[edge.opIdx],
              graph.opKeys[edge.opIdx],
              round1(nextCurrSegKm100 / 100),
              isTicket,
              useToeiFreePass,
              edge.lineId,
              null
            );
      } else {
        const sameOp = current.currentFareGroupIdx === edge.fareGroupIdx;
        const edgeAddOn = isTicket ? edge.addOnTicket : edge.addOnIc;
        if (!sameOp) {
          nextCommittedFare += current.currentOpFare;
          nextPriorOpSegsKm100 = 0;
          nextCurrSegKm100 = edge.km100;
          nextOpStartStationIdx = current.stationIdx;
          nextOpSingleLineIdx = edge.lineIdx;
          nextOpClassCode = edge.fareClassCode;
          nextOpAddOnFare = edgeAddOn;
          nextLastAddOnGroup = edge.addOnGroup;
          nextGroupAddOnFare = edge.addOnGroup ? edgeAddOn : 0;
          nextAddOnTableRef = edge.addOnTable;
          nextAddOnTableKm100 = edge.addOnTable ? edge.km100 : 0;
          nextAddOnTableFare = edge.addOnTable ? lookupFareTable(edge.addOnTable, round1(edge.km100 / 100), isTicket) : 0;
        } else {
          if (sameLine) {
            nextPriorOpSegsKm100 = current.priorOpSegsKm100;
            nextCurrSegKm100 = current.currSegKm100 + edge.km100;
          } else {
            nextPriorOpSegsKm100 = current.priorOpSegsKm100 + current.currSegKm100;
            nextCurrSegKm100 = edge.km100;
          }
          nextOpSingleLineIdx = current.opSingleLineIdx === edge.lineIdx ? edge.lineIdx : -1;
          nextOpClassCode = current.opClassCode === edge.fareClassCode ? current.opClassCode : 0;
          if (edgeAddOn > 0) {
            if (edge.addOnGroup && current.lastAddOnGroup === edge.addOnGroup) {
              const rawGroup = current.groupAddOnFare + edgeAddOn;
              const cappedGroup = edge.addOnMax ? Math.min(edge.addOnMax, rawGroup) : rawGroup;
              nextOpAddOnFare = current.opAddOnFare - current.groupAddOnFare + cappedGroup;
              nextLastAddOnGroup = edge.addOnGroup;
              nextGroupAddOnFare = cappedGroup;
            } else {
              nextOpAddOnFare = current.opAddOnFare + edgeAddOn;
              nextLastAddOnGroup = edge.addOnGroup;
              nextGroupAddOnFare = edge.addOnGroup ? edgeAddOn : 0;
            }
          } else {
            nextOpAddOnFare = current.opAddOnFare;
            nextLastAddOnGroup = current.lastAddOnGroup;
            nextGroupAddOnFare = current.groupAddOnFare;
          }
          if (edge.addOnTable) {
            nextAddOnTableRef = edge.addOnTable;
            nextAddOnTableKm100 = (current.addOnTableRef === edge.addOnTable ? current.addOnTableKm100 : 0) + edge.km100;
            nextAddOnTableFare = lookupFareTable(edge.addOnTable, round1(nextAddOnTableKm100 / 100), isTicket);
          } else {
            nextAddOnTableRef = current.addOnTableRef;
            nextAddOnTableKm100 = current.addOnTableKm100;
            nextAddOnTableFare = current.addOnTableFare;
          }
        }

        const opObj = graph.opObjs[edge.opIdx];
        const isFreePass = Boolean(opObj && opObj.isFreeWithToeiPass && useToeiFreePass);
        let matchedSpecialFare = null;
        const sfMap = !isFreePass ? graph.opSpecialFares[edge.opIdx] : null;
        if (sfMap) {
          const sa = nextOpStartStationIdx < edge.toIdx ? nextOpStartStationIdx : edge.toIdx;
          const sb = nextOpStartStationIdx < edge.toIdx ? edge.toIdx : nextOpStartStationIdx;
          const candidates = sfMap.get(`${sa}|${sb}`);
          if (candidates) {
            const singleLineId = nextOpSingleLineIdx >= 0 ? graph.lineIds[nextOpSingleLineIdx] : null;
            for (let sfi = 0; sfi < candidates.length; sfi++) {
              const sf = candidates[sfi];
              if (!sf.lines || (singleLineId && sf.lines.includes(singleLineId))) {
                matchedSpecialFare = sf;
                break;
              }
            }
          }
        }

        if (matchedSpecialFare) {
          nextCurrentOpFare = isTicket ? matchedSpecialFare.ticket : matchedSpecialFare.ic;
        } else {
          const combinedKm100 = nextPriorOpSegsKm100 + nextCurrSegKm100;
          const fareClassArg = nextOpClassCode === 1 ? "local" : nextOpClassCode === 2 ? "urban" : null;
          const bfSet = !isFreePass ? graph.opBfZoneSets[edge.opIdx] : null;
          const bfAddOn = bfSet && bfSet.has(nextOpStartStationIdx) && bfSet.has(edge.toIdx) ? (opObj.bfZoneAddOn.fare || 0) : 0;
          nextCurrentOpFare =
            calculateOperatorFareFromRoundedKm(
              opObj,
              graph.opKeys[edge.opIdx],
              round1(combinedKm100 / 100),
              isTicket,
              useToeiFreePass,
              edge.lineId,
              fareClassArg
            ) + (isFreePass ? 0 : nextOpAddOnFare + nextAddOnTableFare + bfAddOn);
        }
      }

      const nextTotalFare = nextCommittedFare + nextCurrentOpFare;
      const score = computeModeScore(mode, nextTotalFare, nextTotalMinutes, nextTransferCount);

      if (score >= bestFinalScore) continue;

      const stateKey = edge.toIdx * lineCount + edge.lineIdx;
      const prevBest = bestScoreAtState.get(stateKey);
      if (prevBest !== undefined && prevBest <= score) {
        continue;
      }

      let visited = false;
      let p = current.parent;
      while (p !== null) {
        if (p.stationIdx === edge.toIdx) {
          visited = true;
          break;
        }
        p = p.parent;
      }
      if (visited) continue;

      bestScoreAtState.set(stateKey, score);

      heap.push({
        parent: current,
        step: {
          from: fromStationId,
          to: edge.toId,
          line: edge.lineId,
          minutes: edge.minutes,
          km: edge.km
        },
        stationIdx: edge.toIdx,
        lastLineIdx: edge.lineIdx,
        currentFareGroupIdx: edge.fareGroupIdx,
        committedFare: nextCommittedFare,
        currentOpFare: nextCurrentOpFare,
        priorOpSegsKm100: nextPriorOpSegsKm100,
        currSegKm100: nextCurrSegKm100,
        opStartStationIdx: nextOpStartStationIdx,
        opSingleLineIdx: nextOpSingleLineIdx,
        opClassCode: nextOpClassCode,
        opAddOnFare: nextOpAddOnFare,
        lastAddOnGroup: nextLastAddOnGroup,
        groupAddOnFare: nextGroupAddOnFare,
        addOnTableRef: nextAddOnTableRef,
        addOnTableKm100: nextAddOnTableKm100,
        addOnTableFare: nextAddOnTableFare,
        rideMinutes: nextRideMinutes,
        transferCount: nextTransferCount,
        score
      });
    }
  }

  return bestResult;
}

function pickBestRouteForMode(modeKey, candidates, fallbackRoute) {
  if (candidates.length === 0) return fallbackRoute;
  if (modeKey === "balanced") return fallbackRoute;
  let best = fallbackRoute || candidates[0];
  for (const c of candidates) {
    if (!best) {
      best = c;
      continue;
    }
    if (modeKey === "cheapest") {
      if (
        c.totalFare < best.totalFare ||
        (c.totalFare === best.totalFare &&
          (c.totalMinutes < best.totalMinutes ||
            (c.totalMinutes === best.totalMinutes && c.transferCount < best.transferCount)))
      ) {
        best = c;
      }
    } else if (modeKey === "fastest") {
      if (
        c.totalMinutes < best.totalMinutes ||
        (c.totalMinutes === best.totalMinutes &&
          (c.totalFare < best.totalFare ||
            (c.totalFare === best.totalFare && c.transferCount < best.transferCount)))
      ) {
        best = c;
      }
    } else if (modeKey === "easiest") {
      if (
        c.transferCount < best.transferCount ||
        (c.transferCount === best.transferCount &&
          (c.totalMinutes < best.totalMinutes ||
            (c.totalMinutes === best.totalMinutes && c.totalFare < best.totalFare)))
      ) {
        best = c;
      }
    }
  }
  return best;
}

function searchRoutes(fromId, toId, options = {}) {
  if (!fromId || !toId || fromId === toId) return [];

  const includeToeiBus = options.includeToeiBus !== false;
  const graph = buildCompiledGraph(includeToeiBus);

  const modes = [
    { key: "cheapest", badge: "安", badgeBg: "#15803d", label: "最安（都営無料区間を優先）" },
    { key: "fastest", badge: "早", badgeBg: "#c2410c", label: "最速（所要時間を優先）" },
    { key: "easiest", badge: "楽", badgeBg: "#0369a1", label: "乗換少（移動負担を軽減）" },
    { key: "balanced", badge: "標準", badgeBg: "#475569", label: "時間・運賃バランス" }
  ];

  const rawByMode = new Map();
  const candidates = [];
  for (const m of modes) {
    const route = findBestRouteByMode(fromId, toId, options, m.key, graph);
    if (route) {
      const signature = route.segments.map(s => `${s.lineId}:${s.from}->${s.to}`).join("|");
      const tagged = { ...route, signature };
      rawByMode.set(m.key, tagged);
      candidates.push(tagged);
    }
  }

  const results = [];

  for (const m of modes) {
    const route = pickBestRouteForMode(m.key, candidates, rawByMode.get(m.key) || null);
    if (!route) continue;

    const existing = results.find(r => r.signature === route.signature);
    if (existing) {
      if (!existing.badges.some(b => b.text === m.badge)) {
        existing.badges.push({ text: m.badge, color: m.badgeBg });
      }
    } else {
      results.push({
        ...route,
        label: m.label,
        badges: [{ text: m.badge, color: m.badgeBg }]
      });
    }
  }

  return results;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    round1, lookupFareTable, calculateOperatorFareFromRoundedKm, MinHeap,
    calculateOperatorFare, resolveLineFareAccuracy, formatMinutesToTime,
    evaluatePath, buildAdjacencyList, buildCompiledGraph,
    findBestRouteByMode, pickBestRouteForMode, searchRoutes
  };
}
