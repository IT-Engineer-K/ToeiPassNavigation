(function (globalScope) {
  "use strict";

  const DEFAULT_MAX_RESULTS = 8;
  const HARD_CAP_RESULTS = 10;
  const MAX_VIA_STATIONS = 3;
  const TIME_BUDGET_MS = 450;
  const MAX_PENALTY_ROUNDS = 6;
  const DEFAULT_SORT_BY = "cheapest";

  const ANCHOR_MODES = [
    { key: "cheapest", badge: "安", badgeBg: "#15803d", label: "最安（都営無料区間を優先）" },
    { key: "fastest", badge: "早", badgeBg: "#c2410c", label: "最速（所要時間を優先）" },
    { key: "easiest", badge: "楽", badgeBg: "#0369a1", label: "乗換少（移動負担を軽減）" },
    { key: "balanced", badge: "標準", badgeBg: "#475569", label: "時間・運賃バランス" }
  ];

  const PARETO_PROFILES = [
    { key: "time_lean", fareW: 1, timeW: 35, transferW: 80 },
    { key: "fare_lean", fareW: 5, timeW: 12, transferW: 30 },
    { key: "smooth_transfer", fareW: 1, timeW: 25, transferW: 600 }
  ];

  const PENALTY_BASE_PROFILES = [
    { fareW: 1, timeW: 10, transferW: 45 },
    { fareW: 1, timeW: 35, transferW: 80 },
    { fareW: 5, timeW: 12, transferW: 30 },
    { fareW: 1, timeW: 20, transferW: 120 },
    { fareW: 2, timeW: 15, transferW: 45 },
    { fareW: 1, timeW: 10, transferW: 300 }
  ];

  const graphLineIndexCache = new WeakMap();

  function nowMs() {
    if (typeof globalScope.performance === "object" && typeof globalScope.performance.now === "function") {
      return globalScope.performance.now();
    }
    return Date.now();
  }

  class ListMinHeap {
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

  function resolveDeps() {
    if (
      typeof globalScope.buildCompiledGraph === "function" &&
      typeof globalScope.findBestRouteByMode === "function" &&
      typeof globalScope.pickBestRouteForMode === "function" &&
      typeof globalScope.evaluatePath === "function" &&
      typeof globalScope.round1 === "function" &&
      typeof globalScope.lookupFareTable === "function" &&
      typeof globalScope.calculateOperatorFareFromRoundedKm === "function"
    ) {
      return {
        buildCompiledGraph: globalScope.buildCompiledGraph,
        findBestRouteByMode: globalScope.findBestRouteByMode,
        pickBestRouteForMode: globalScope.pickBestRouteForMode,
        evaluatePath: globalScope.evaluatePath,
        round1: globalScope.round1,
        lookupFareTable: globalScope.lookupFareTable,
        calculateOperatorFareFromRoundedKm: globalScope.calculateOperatorFareFromRoundedKm,
        isShortUrbanExpressRoute: globalScope.isShortUrbanExpressRoute,
        TRANSFER_WALK_LINE_ID: globalScope.TRANSFER_WALK_LINE_ID || "TRANSFER_WALK_LINE",
        SHINKANSEN_PENALTY_YEN: globalScope.SHINKANSEN_PENALTY_YEN || 870,
        SHINKANSEN_PENALTY_MINUTES: globalScope.SHINKANSEN_PENALTY_MINUTES || 10,
        SHINKANSEN_PENALTY_TRANSFERS: globalScope.SHINKANSEN_PENALTY_TRANSFERS || 1
      };
    }
    if (typeof require === "function") {
      return require("./router.js");
    }
    return null;
  }

  function getLineIdToIdx(graph) {
    let map = graphLineIndexCache.get(graph);
    if (!map) {
      map = new Map();
      const ids = graph.lineIds || [];
      for (let i = 0; i < ids.length; i++) {
        map.set(ids[i], i);
      }
      graphLineIndexCache.set(graph, map);
    }
    return map;
  }

  function cleanViaStationIds(fromId, toId, viaStationIds, graph) {
    if (!Array.isArray(viaStationIds)) return [];
    const seen = new Set();
    const cleaned = [];
    for (let i = 0; i < viaStationIds.length; i++) {
      const raw = viaStationIds[i];
      if (typeof raw !== "string") continue;
      const id = raw.trim();
      if (!id || id === fromId || id === toId) continue;
      if (!graph.stationIdToIdx.has(id)) continue;
      if (seen.has(id)) continue;
      seen.add(id);
      cleaned.push(id);
      if (cleaned.length >= MAX_VIA_STATIONS) break;
    }
    return cleaned;
  }

  function extractSteps(route) {
    if (!route) return [];
    if (Array.isArray(route.steps) && route.steps.length > 0) return route.steps;
    const steps = [];
    const segs = Array.isArray(route.segments) ? route.segments : [];
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      const stops = Array.isArray(seg.stops) ? seg.stops : [];
      if (stops.length < 2) continue;
      const count = stops.length - 1;
      const rawKm = seg.rawKm !== undefined ? seg.rawKm : seg.km;
      const perStepKm = count > 0 ? rawKm / count : 0;
      for (let j = 0; j < count; j++) {
        steps.push({
          from: stops[j].id,
          to: stops[j + 1].id,
          line: seg.lineId,
          minutes: stops[j + 1].minutesFromStart - stops[j].minutesFromStart,
          km: perStepKm
        });
      }
    }
    return steps;
  }

  function buildSignature(segments) {
    return segments.map((s) => `${s.lineId}:${s.from}->${s.to}`).join("|");
  }

  function buildCollapsedSignature(segments) {
    if (!Array.isArray(segments) || segments.length === 0) return "";
    const parts = [];
    let curLine = segments[0].lineId;
    let curFrom = segments[0].from;
    let curTo = segments[0].to;
    for (let i = 1; i < segments.length; i++) {
      const seg = segments[i];
      if (seg.lineId === curLine) {
        curTo = seg.to;
      } else {
        parts.push(`${curLine}:${curFrom}->${curTo}`);
        curLine = seg.lineId;
        curFrom = seg.from;
        curTo = seg.to;
      }
    }
    parts.push(`${curLine}:${curFrom}->${curTo}`);
    return parts.join("|");
  }

  function routeHasExpressSurcharge(route, graph) {
    const linesRef = (graph && graph.linesRef) || globalScope.LINES || {};
    const segs = Array.isArray(route && route.segments) ? route.segments : [];
    for (let i = 0; i < segs.length; i++) {
      const lineObj = linesRef[segs[i].lineId];
      if (lineObj && (lineObj.isShinkansen || lineObj.requiresExpressSurcharge)) {
        return true;
      }
    }
    return false;
  }

  function reconstructStepsFromNode(node) {
    const steps = [];
    let cursor = node;
    while (cursor !== null) {
      if (cursor.step !== null) steps.push(cursor.step);
      cursor = cursor.parent;
    }
    steps.reverse();
    return steps;
  }

  function findWeightedSteps(fromId, toId, options, profile, linePenalties, graph, deadlineMs, legContext = null) {
    const fromIdx = graph.stationIdToIdx.get(fromId);
    const toIdx = graph.stationIdToIdx.get(toId);
    if (fromIdx === undefined || toIdx === undefined) return null;
    if (fromIdx === toIdx) return [];

    const deps = resolveDeps();
    if (!deps) return null;
    const transferMargin = options.accessibleTransfer ? 9 : 5;
    const useToeiFreePass = Boolean(options && options.useToeiFreePass);
    const isTicket = Boolean(options && options.fareType === "ticket");
    const lineCount = graph.lineCount || 1;
    const walkLineId = deps.TRANSFER_WALK_LINE_ID || "TRANSFER_WALK_LINE";
    const expressEntryPenalty =
      (deps.SHINKANSEN_PENALTY_YEN || 870) * profile.fareW +
      (deps.SHINKANSEN_PENALTY_MINUTES || 10) * profile.timeW +
      (deps.SHINKANSEN_PENALTY_TRANSFERS || 1) * profile.transferW;
    const lineIdToIdx = getLineIdToIdx(graph);
    const initialLineIdx =
      legContext && legContext.lastLineId && lineIdToIdx.has(legContext.lastLineId)
        ? lineIdToIdx.get(legContext.lastLineId)
        : -1;
    const initialPrevStationIdx =
      legContext && legContext.prevStationId && graph.stationIdToIdx.has(legContext.prevStationId)
        ? graph.stationIdToIdx.get(legContext.prevStationId)
        : -1;
    const initialIsWalk = Boolean(legContext && legContext.lastLineId === walkLineId);
    const initialHasUsedTransit = Boolean(legContext && legContext.hasUsedTransit);

    const heap = new ListMinHeap();
    heap.push({
      parent: null,
      step: null,
      stationIdx: fromIdx,
      lastLineIdx: initialLineIdx,
      lastIsWalk: initialIsWalk,
      hasUsedTransit: initialHasUsedTransit,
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
      marginWaitCount: 0,
      cumPenalty: 0,
      score: 0
    });

    const bestScoreAtState = new Map();
    let bestSteps = null;
    let bestFinalScore = Infinity;
    let popCount = 0;

    while (heap.length > 0) {
      if ((++popCount & 511) === 0 && deadlineMs && nowMs() >= deadlineMs) break;
      const current = heap.pop();
      if (current.score >= bestFinalScore) break;

      if (current.parent !== null && current.lastLineIdx !== -1) {
        const currentKey = (current.stationIdx * lineCount + current.lastLineIdx) * 2 + (current.hasUsedTransit ? 1 : 0);
        const recorded = bestScoreAtState.get(currentKey);
        if (recorded !== undefined && current.score > recorded) continue;
      }

      if (current.stationIdx === toIdx) {
        const steps = reconstructStepsFromNode(current);
        if (steps.length > 0) {
          bestFinalScore = current.score;
          bestSteps = steps;
        }
        continue;
      }

      const parentStationIdx = current.parent !== null ? current.parent.stationIdx : -1;
      const fromStationId = graph.stationIds[current.stationIdx];
      const neighbors = graph.adj[current.stationIdx];

      for (let i = 0; i < neighbors.length; i++) {
        const edge = neighbors[i];
        if (edge.toIdx === parentStationIdx) continue;
        if (current.lastIsWalk && edge.isWalk) continue;

        const isInitialUTurn =
          current.parent === null &&
          initialPrevStationIdx >= 0 &&
          edge.toIdx === initialPrevStationIdx &&
          current.lastLineIdx === edge.lineIdx;
        const sameLine =
          current.lastLineIdx === edge.lineIdx &&
          !edge.isNonMergeable &&
          !isInitialUTurn;

        let nextTransferCount = current.transferCount;
        let nextMarginWaitCount = current.marginWaitCount;
        let nextHasUsedTransit = current.hasUsedTransit;
        if (!edge.isWalk) {
          if (current.hasUsedTransit && !sameLine) {
            nextTransferCount += 1;
            if (!current.lastIsWalk) {
              nextMarginWaitCount += 1;
            }
          }
          nextHasUsedTransit = true;
        }
        const nextRideMinutes = current.rideMinutes + edge.minutes;
        const nextTotalMinutes = nextRideMinutes + nextMarginWaitCount * transferMargin;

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
          nextCurrSegKm100 = sameLine ? current.currSegKm100 + edge.km100 : edge.km100;
          nextCurrentOpFare = sameLine
            ? current.currentOpFare
            : deps.calculateOperatorFareFromRoundedKm(
                graph.opObjs[edge.opIdx],
                graph.opKeys[edge.opIdx],
                deps.round1(nextCurrSegKm100 / 100),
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
            nextAddOnTableFare = edge.addOnTable
              ? deps.lookupFareTable(edge.addOnTable, deps.round1(edge.km100 / 100), isTicket)
              : 0;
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
              nextAddOnTableKm100 =
                (current.addOnTableRef === edge.addOnTable ? current.addOnTableKm100 : 0) + edge.km100;
              nextAddOnTableFare = deps.lookupFareTable(
                edge.addOnTable,
                deps.round1(nextAddOnTableKm100 / 100),
                isTicket
              );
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
            const bfAddOn =
              bfSet && bfSet.has(nextOpStartStationIdx) && bfSet.has(edge.toIdx)
                ? opObj.bfZoneAddOn.fare || 0
                : 0;
            nextCurrentOpFare =
              deps.calculateOperatorFareFromRoundedKm(
                opObj,
                graph.opKeys[edge.opIdx],
                deps.round1(combinedKm100 / 100),
                isTicket,
                useToeiFreePass,
                edge.lineId,
                fareClassArg
              ) + (isFreePass ? 0 : nextOpAddOnFare + nextAddOnTableFare + bfAddOn);
          }
        }

        const nextTotalFare = nextCommittedFare + nextCurrentOpFare;
        const routeLinePenalty = !sameLine && linePenalties ? linePenalties[edge.lineIdx] || 0 : 0;
        const expressPenalty = !edge.isWalk && !sameLine && edge.isExpressSurcharge ? expressEntryPenalty : 0;
        const nextCumPenalty = current.cumPenalty + routeLinePenalty + expressPenalty;
        const score =
          nextTotalFare * profile.fareW +
          nextTotalMinutes * profile.timeW +
          nextTransferCount * profile.transferW +
          nextCumPenalty;

        if (score >= bestFinalScore) continue;

        const stateKey = (edge.toIdx * lineCount + edge.lineIdx) * 2 + (nextHasUsedTransit ? 1 : 0);
        const prevBest = bestScoreAtState.get(stateKey);
        if (prevBest !== undefined && prevBest <= score) continue;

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
          lastIsWalk: edge.isWalk,
          hasUsedTransit: nextHasUsedTransit,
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
          marginWaitCount: nextMarginWaitCount,
          cumPenalty: nextCumPenalty,
          score
        });
      }
    }

    return bestSteps;
  }

  function evaluateWaypointsRoute(waypoints, options, stepFinder, graph, deps, cleanVias) {
    const combinedSteps = [];
    let legContext = null;
    const walkLineId = deps.TRANSFER_WALK_LINE_ID || "TRANSFER_WALK_LINE";
    for (let wi = 0; wi < waypoints.length - 1; wi++) {
      const legSteps = stepFinder(waypoints[wi], waypoints[wi + 1], legContext);
      if (!legSteps || legSteps.length === 0) return null;
      for (let si = 0; si < legSteps.length; si++) {
        combinedSteps.push(legSteps[si]);
      }
      const lastStep = combinedSteps[combinedSteps.length - 1];
      legContext = {
        lastLineId: lastStep.line,
        prevStationId: lastStep.from,
        hasUsedTransit: combinedSteps.some((s) => s.line !== walkLineId)
      };
    }
    if (combinedSteps.length === 0) return null;
    const evaluated = deps.evaluatePath(combinedSteps, options);
    if (!evaluated) return null;
    const signature = buildSignature(evaluated.segments);
    const collapsedSignature = buildCollapsedSignature(evaluated.segments);
    const hasExpressSurcharge = routeHasExpressSurcharge(evaluated, graph);
    const isShortExpress = typeof deps.isShortUrbanExpressRoute === "function"
      ? deps.isShortUrbanExpressRoute(evaluated)
      : false;
    const tagged = {
      ...evaluated,
      signature,
      collapsedSignature,
      hasExpressSurcharge,
      isShortExpress
    };
    if (cleanVias.length > 0) {
      tagged.viaStationIds = cleanVias.slice();
    }
    return tagged;
  }

  function computeLinePenalties(routes, graph) {
    const penalties = new Int32Array(graph.lineCount || 0);
    const lineIdToIdx = getLineIdToIdx(graph);
    for (let ri = 0; ri < routes.length; ri++) {
      const segs = routes[ri].segments || [];
      const len = segs.length;
      for (let si = 0; si < len; si++) {
        const lineIdx = lineIdToIdx.get(segs[si].lineId);
        if (lineIdx === undefined) continue;
        if (len === 1) {
          penalties[lineIdx] += 1500;
        } else if (si === 0 || si === len - 1) {
          penalties[lineIdx] += 700;
        } else {
          penalties[lineIdx] += 3000;
        }
      }
    }
    return penalties;
  }

  function filterSanityCandidates(pool, maxResults) {
    if (!Array.isArray(pool) || pool.length === 0) return [];

    let minFare = Infinity;
    let fastestMinutes = Infinity;
    let nonExpressFastestMinutes = Infinity;
    let hasNonShortExpress = false;
    for (let i = 0; i < pool.length; i++) {
      const r = pool[i];
      if (r.totalFare < minFare) minFare = r.totalFare;
      if (r.totalMinutes < fastestMinutes) fastestMinutes = r.totalMinutes;
      if (!r.hasExpressSurcharge && r.totalMinutes < nonExpressFastestMinutes) {
        nonExpressFastestMinutes = r.totalMinutes;
      }
      if (!r.isShortExpress) {
        hasNonShortExpress = true;
      }
    }

    const anchors = [];
    const extras = [];
    const seenSig = new Set();
    const seenCollapsed = new Set();

    for (let i = 0; i < pool.length; i++) {
      const r = pool[i];
      if (!r.isAnchor) continue;
      if (seenSig.has(r.signature)) continue;
      seenSig.add(r.signature);
      seenCollapsed.add(r.collapsedSignature);
      anchors.push(r);
    }

    for (let i = 0; i < pool.length; i++) {
      const r = pool[i];
      if (r.isAnchor) continue;
      if (seenSig.has(r.signature) || seenCollapsed.has(r.collapsedSignature)) continue;
      if (r.isShortExpress && hasNonShortExpress) continue;
      if (r.hasExpressSurcharge && r.totalMinutes >= nonExpressFastestMinutes) continue;
      if (r.totalFare > minFare * 2.2 + 200 && r.totalMinutes > fastestMinutes * 1.5 + 10) continue;
      if (r.totalMinutes > fastestMinutes * 1.9 + 20 && r.totalFare >= minFare) continue;
      seenSig.add(r.signature);
      seenCollapsed.add(r.collapsedSignature);
      extras.push(r);
    }

    extras.sort((a, b) => {
      const scoreA = a.totalFare + a.totalMinutes * 15 + a.transferCount * 60;
      const scoreB = b.totalFare + b.totalMinutes * 15 + b.transferCount * 60;
      if (scoreA !== scoreB) return scoreA - scoreB;
      if (a.totalMinutes !== b.totalMinutes) return a.totalMinutes - b.totalMinutes;
      return a.totalFare - b.totalFare;
    });

    const combined = anchors.slice(0, maxResults);
    for (let i = 0; i < extras.length && combined.length < maxResults; i++) {
      combined.push(extras[i]);
    }
    return combined;
  }

  function sortRoutesList(routes, sortBy = DEFAULT_SORT_BY) {
    if (!Array.isArray(routes)) return [];
    const key = sortBy === "fastest" || sortBy === "easiest" ? sortBy : "cheapest";
    return routes.slice().sort((a, b) => {
      if (key === "fastest") {
        if (a.totalMinutes !== b.totalMinutes) return a.totalMinutes - b.totalMinutes;
        if (a.totalFare !== b.totalFare) return a.totalFare - b.totalFare;
        return a.transferCount - b.transferCount;
      }
      if (key === "easiest") {
        if (a.transferCount !== b.transferCount) return a.transferCount - b.transferCount;
        if (a.totalMinutes !== b.totalMinutes) return a.totalMinutes - b.totalMinutes;
        return a.totalFare - b.totalFare;
      }
      if (a.totalFare !== b.totalFare) return a.totalFare - b.totalFare;
      if (a.totalMinutes !== b.totalMinutes) return a.totalMinutes - b.totalMinutes;
      return a.transferCount - b.transferCount;
    });
  }

  function searchRoutesList(fromId, toId, viaStationIds = [], options = {}) {
    const from = typeof fromId === "string" ? fromId.trim() : "";
    const to = typeof toId === "string" ? toId.trim() : "";
    if (!from || !to || from === to) return [];

    const deps = resolveDeps();
    if (!deps) return [];

    const includeToeiBus = options.includeToeiBus !== false;
    const graph = deps.buildCompiledGraph(includeToeiBus);
    if (!graph || !graph.stationIdToIdx.has(from) || !graph.stationIdToIdx.has(to)) {
      return [];
    }

    const cleanVias = cleanViaStationIds(from, to, viaStationIds, graph);
    const waypoints = [from, ...cleanVias, to];
    const requestedMax = Number(options.maxResults);
    const maxResults = Math.min(
      HARD_CAP_RESULTS,
      Math.max(4, Number.isFinite(requestedMax) && requestedMax > 0 ? Math.floor(requestedMax) : DEFAULT_MAX_RESULTS)
    );
    const sortBy = options.sortBy || DEFAULT_SORT_BY;

    const pool = [];
    const poolSignatures = new Set();

    function addToPool(candidate, extraMeta) {
      if (!candidate) return false;
      const existing = poolSignatures.has(candidate.signature);
      if (existing) {
        if (extraMeta && extraMeta.isAnchor) {
          const prev = pool.find((r) => r.signature === candidate.signature);
          if (prev) {
            prev.isAnchor = true;
            if (extraMeta.badge && !prev.badges.some((b) => b.text === extraMeta.badge.text)) {
              prev.badges.push(extraMeta.badge);
            }
          }
        }
        return false;
      }
      poolSignatures.add(candidate.signature);
      pool.push({
        ...candidate,
        label: (extraMeta && extraMeta.label) || "候補ルート",
        badges: extraMeta && extraMeta.badge ? [extraMeta.badge] : [],
        isAnchor: Boolean(extraMeta && extraMeta.isAnchor)
      });
      return true;
    }

    // Phase A: 4 anchor modes
    const rawByMode = new Map();
    const anchorCandidates = [];
    for (let mi = 0; mi < ANCHOR_MODES.length; mi++) {
      const m = ANCHOR_MODES[mi];
      const evaluated = evaluateWaypointsRoute(
        waypoints,
        options,
        (a, b, legCtx) => {
          const route = deps.findBestRouteByMode(a, b, options, m.key, graph, legCtx);
          return route ? extractSteps(route) : null;
        },
        graph,
        deps,
        cleanVias
      );
      if (evaluated) {
        rawByMode.set(m.key, evaluated);
        anchorCandidates.push(evaluated);
      }
    }

    for (let mi = 0; mi < ANCHOR_MODES.length; mi++) {
      const m = ANCHOR_MODES[mi];
      const picked = deps.pickBestRouteForMode(m.key, anchorCandidates, rawByMode.get(m.key) || null);
      if (!picked) continue;
      addToPool(picked, {
        isAnchor: true,
        label: m.label,
        badge: { text: m.badge, color: m.badgeBg }
      });
    }

    if (pool.length === 0) return [];

    // Start diversification budget after Phase A so cold startup in Phase A never skips Phase B/C.
    const deadlineMs = nowMs() + TIME_BUDGET_MS;

    // Phase B: Pareto trade-off weight sweep
    for (let pi = 0; pi < PARETO_PROFILES.length; pi++) {
      const profile = PARETO_PROFILES[pi];
      const candidate = evaluateWaypointsRoute(
        waypoints,
        options,
        (a, b, legCtx) => findWeightedSteps(a, b, options, profile, null, graph, 0, legCtx),
        graph,
        deps,
        cleanVias
      );
      addToPool(candidate, { isAnchor: false, label: "候補ルート" });
    }

    // Phase C: Intermediate-line soft penalty rounds
    let consecutiveNoNew = 0;
    for (let round = 0; round < MAX_PENALTY_ROUNDS; round++) {
      if (nowMs() >= deadlineMs) break;
      if (filterSanityCandidates(pool, HARD_CAP_RESULTS).length >= HARD_CAP_RESULTS) break;
      if (consecutiveNoNew >= 2) break;

      const penalties = computeLinePenalties(pool, graph);
      const profile = PENALTY_BASE_PROFILES[round % PENALTY_BASE_PROFILES.length];
      const candidate = evaluateWaypointsRoute(
        waypoints,
        options,
        (a, b, legCtx) => findWeightedSteps(a, b, options, profile, penalties, graph, deadlineMs, legCtx),
        graph,
        deps,
        cleanVias
      );
      const added = addToPool(candidate, { isAnchor: false, label: "候補ルート" });
      consecutiveNoNew = added ? 0 : consecutiveNoNew + 1;
    }

    // Phase D: Bounded sanity filter + requested sort
    const filtered = filterSanityCandidates(pool, maxResults).map((r) => {
      const cleaned = { ...r };
      delete cleaned.isAnchor;
      delete cleaned.collapsedSignature;
      delete cleaned.isShortExpress;
      return cleaned;
    });

    return sortRoutesList(filtered, sortBy);
  }

  globalScope.DEFAULT_ROUTE_SORT = DEFAULT_SORT_BY;
  globalScope.sortRoutesList = sortRoutesList;
  globalScope.searchRoutesList = searchRoutesList;
  globalScope.filterSanityCandidates = filterSanityCandidates;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      DEFAULT_MAX_RESULTS,
      HARD_CAP_RESULTS,
      DEFAULT_SORT_BY,
      sortRoutesList,
      searchRoutesList,
      filterSanityCandidates
    };
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
