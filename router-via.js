(function (globalScope) {
  "use strict";

  const MAX_VIA_STATIONS = 3;
  const ROUTE_MODES = [
    { key: "cheapest", badge: "安", badgeBg: "#15803d", label: "最安（都営無料区間を優先）" },
    { key: "fastest", badge: "早", badgeBg: "#c2410c", label: "最速（所要時間を優先）" },
    { key: "easiest", badge: "楽", badgeBg: "#0369a1", label: "乗換少（移動負担を軽減）" },
    { key: "balanced", badge: "標準", badgeBg: "#475569", label: "時間・運賃バランス" }
  ];

  function resolveRouterDeps() {
    if (
      typeof globalScope.searchRoutes === "function" &&
      typeof globalScope.buildCompiledGraph === "function" &&
      typeof globalScope.findBestRouteByMode === "function" &&
      typeof globalScope.pickBestRouteForMode === "function" &&
      typeof globalScope.evaluatePath === "function"
    ) {
      return {
        searchRoutes: globalScope.searchRoutes,
        buildCompiledGraph: globalScope.buildCompiledGraph,
        findBestRouteByMode: globalScope.findBestRouteByMode,
        pickBestRouteForMode: globalScope.pickBestRouteForMode,
        evaluatePath: globalScope.evaluatePath
      };
    }
    if (typeof require === "function") {
      return require("./router.js");
    }
    return null;
  }

  function normalizeViaStationIds(fromId, toId, viaStationIds, isValidStationId) {
    if (!Array.isArray(viaStationIds)) return [];
    const from = typeof fromId === "string" ? fromId.trim() : "";
    const to = typeof toId === "string" ? toId.trim() : "";
    const checkValid = typeof isValidStationId === "function" ? isValidStationId : () => true;
    const seen = new Set();
    const cleaned = [];
    for (let i = 0; i < viaStationIds.length; i++) {
      const raw = viaStationIds[i];
      if (typeof raw !== "string") continue;
      const id = raw.trim();
      if (!id || id === from || id === to) continue;
      if (!checkValid(id)) continue;
      if (seen.has(id)) continue;
      seen.add(id);
      cleaned.push(id);
      if (cleaned.length >= MAX_VIA_STATIONS) break;
    }
    return cleaned;
  }

  function extractStepsFromRoute(route) {
    if (!route) return [];
    if (Array.isArray(route.steps) && route.steps.length > 0) {
      return route.steps;
    }
    const steps = [];
    const segments = Array.isArray(route.segments) ? route.segments : [];
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const stops = Array.isArray(seg.stops) ? seg.stops : [];
      if (stops.length < 2) continue;
      const stepCount = stops.length - 1;
      const perStepKm = stepCount > 0 ? (seg.rawKm !== undefined ? seg.rawKm : seg.km) / stepCount : 0;
      for (let j = 0; j < stepCount; j++) {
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

  function searchRoutesThrough(fromId, toId, viaStationIds = [], options = {}) {
    const from = typeof fromId === "string" ? fromId.trim() : "";
    const to = typeof toId === "string" ? toId.trim() : "";
    if (!from || !to || from === to) return [];

    const deps = resolveRouterDeps();
    if (!deps) return [];

    const includeToeiBus = options.includeToeiBus !== false;
    const graph = deps.buildCompiledGraph(includeToeiBus);
    if (!graph || !graph.stationIdToIdx.has(from) || !graph.stationIdToIdx.has(to)) {
      return [];
    }

    const cleanVias = normalizeViaStationIds(
      from,
      to,
      viaStationIds,
      (id) => graph.stationIdToIdx.has(id)
    );

    if (cleanVias.length === 0) {
      return deps.searchRoutes(from, to, options);
    }

    const waypoints = [from, ...cleanVias, to];
    const rawByMode = new Map();
    const candidates = [];

    for (let mi = 0; mi < ROUTE_MODES.length; mi++) {
      const m = ROUTE_MODES[mi];
      const combinedSteps = [];
      let legContext = null;
      let failed = false;
      for (let wi = 0; wi < waypoints.length - 1; wi++) {
        const legRoute = deps.findBestRouteByMode(waypoints[wi], waypoints[wi + 1], options, m.key, graph, legContext);
        if (!legRoute) {
          failed = true;
          break;
        }
        const legSteps = extractStepsFromRoute(legRoute);
        if (legSteps.length === 0) {
          failed = true;
          break;
        }
        for (let si = 0; si < legSteps.length; si++) {
          combinedSteps.push(legSteps[si]);
        }
        const lastStep = combinedSteps[combinedSteps.length - 1];
        legContext = {
          lastLineId: lastStep.line,
          prevStationId: lastStep.from,
          hasUsedTransit: combinedSteps.some((s) => s.line !== "TRANSFER_WALK_LINE")
        };
      }
      if (failed || combinedSteps.length === 0) continue;

      const evaluated = deps.evaluatePath(combinedSteps, options);
      if (!evaluated) continue;

      const signature = evaluated.segments.map((s) => `${s.lineId}:${s.from}->${s.to}`).join("|");
      const tagged = { ...evaluated, signature, viaStationIds: cleanVias.slice() };
      rawByMode.set(m.key, tagged);
      candidates.push(tagged);
    }

    const results = [];
    for (let mi = 0; mi < ROUTE_MODES.length; mi++) {
      const m = ROUTE_MODES[mi];
      const route = deps.pickBestRouteForMode(m.key, candidates, rawByMode.get(m.key) || null);
      if (!route) continue;
      const existing = results.find((r) => r.signature === route.signature);
      if (existing) {
        if (!existing.badges.some((b) => b.text === m.badge)) {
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

  globalScope.MAX_VIA_STATIONS = MAX_VIA_STATIONS;
  globalScope.normalizeViaStationIds = normalizeViaStationIds;
  globalScope.searchRoutesThrough = searchRoutesThrough;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      MAX_VIA_STATIONS,
      normalizeViaStationIds,
      searchRoutesThrough
    };
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
