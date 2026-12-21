/**
 * N02-25 路線トポロジー抽出・徒歩乗換空間インデックス・ODPT補完ヘルパー (n02-topology.js)
 */

const fs = require("fs");
const path = require("path");

const ODPT_6_OPS = ["Toei", "TokyoMetro", "Yurikamome", "TWR", "MIR", "TamaMonorail"];

function normName(s) {
  return String(s || "")
    .replace(/（.*?）/g, "")
    .replace(/\uFA10/g, "塚")
    .replace(/ケ/g, "ヶ")
    .trim();
}

function haversineKm(c1, c2) {
  const R = 6371;
  const dLat = ((c2[1] - c1[1]) * Math.PI) / 180;
  const dLon = ((c2[0] - c1[0]) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((c1[1] * Math.PI) / 180) *
      Math.cos((c2[1] * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function coordKey(pt) {
  return `${pt[0].toFixed(5)},${pt[1].toFixed(5)}`;
}

function normalizeN02Props(props) {
  let op = props.N02_004;
  let line = props.N02_003;
  // N02-25 RailroadSection で1件のみ N02_003/N02_004 が逆転している既知データの正規化
  if (op === "三国芦原線" && line === "えちぜん鉄道") {
    op = "えちぜん鉄道";
    line = "三国芦原線";
  }
  return {
    cat1: props.N02_001,
    cat2: props.N02_002,
    lineName: line,
    opName: op,
    stationName: props.N02_005,
    stationGroup: props.N02_005g
  };
}

function findN02Files(cacheDir, customDir) {
  const candidates = [
    customDir,
    path.join(cacheDir, "n02", "N02-25_GML", "UTF-8"),
    path.join(cacheDir, "n02", "UTF-8")
  ].filter(Boolean);
  for (const dir of candidates) {
    const st = path.join(dir, "N02-25_Station.geojson");
    const rs = path.join(dir, "N02-25_RailroadSection.geojson");
    if (fs.existsSync(st) && fs.existsSync(rs)) return { stPath: st, rsPath: rs };
  }
  throw new Error("N02-25 GeoJSON files not found in .cache/n02");
}

function loadCachedOdpt6(cacheDir) {
  const cachePath = path.join(cacheDir, "odpt-6ops.json");
  if (fs.existsSync(cachePath)) {
    return JSON.parse(fs.readFileSync(cachePath, "utf-8"));
  }
  return {};
}

class N02MinHeap {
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
      if (items[parent].d <= items[idx].d) break;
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
        if (left < len && items[left].d < items[smallest].d) smallest = left;
        if (right < len && items[right].d < items[smallest].d) smallest = right;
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

function computePolylineMidOffsets(coords) {
  const cum = new Array(coords.length);
  cum[0] = 0;
  for (let i = 1; i < coords.length; i++) {
    cum[i] = cum[i - 1] + haversineKm(coords[i - 1], coords[i]);
  }
  const mid = cum[coords.length - 1] / 2;
  return cum.map((c) => Math.abs(c - mid));
}

function extractLineEdgesFromN02(stFeats, rsFeats, groupResolve, maxSearchKm = 150) {
  const adj = new Map();
  const addCoordEdge = (a, b, len) => {
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push({ to: b, len });
    adj.get(b).push({ to: a, len });
  };

  const ptToGroups = new Map();
  const ptToGroupMidDist = new Map();
  const featMidOffsets = new Map();

  for (const f of stFeats) {
    const g = groupResolve(f.properties.N02_005g);
    const coords = f.geometry.coordinates;
    const midOffsets = computePolylineMidOffsets(coords);
    featMidOffsets.set(f, midOffsets);

    for (let i = 0; i < coords.length; i++) {
      const k = coordKey(coords[i]);
      if (!ptToGroups.has(k)) ptToGroups.set(k, new Set());
      ptToGroups.get(k).add(g);
      if (!ptToGroupMidDist.has(k)) ptToGroupMidDist.set(k, new Map());
      const gMap = ptToGroupMidDist.get(k);
      const prev = gMap.get(g);
      if (prev === undefined || midOffsets[i] < prev) {
        gMap.set(g, midOffsets[i]);
      }
    }
    for (let i = 1; i < coords.length; i++) {
      addCoordEdge(coordKey(coords[i - 1]), coordKey(coords[i]), haversineKm(coords[i - 1], coords[i]));
    }
  }
  for (const f of rsFeats) {
    const coords = f.geometry.coordinates;
    for (let i = 1; i < coords.length; i++) {
      addCoordEdge(coordKey(coords[i - 1]), coordKey(coords[i]), haversineKm(coords[i - 1], coords[i]));
    }
  }

  const edges = new Map();
  for (const f of stFeats) {
    const startG = groupResolve(f.properties.N02_005g);
    const coords = f.geometry.coordinates;
    const midOffsets = featMidOffsets.get(f);
    const heap = new N02MinHeap();
    const dist = new Map();
    for (let i = 0; i < coords.length; i++) {
      const k = coordKey(coords[i]);
      const dMid = midOffsets[i];
      if (!dist.has(k) || dMid < dist.get(k)) {
        dist.set(k, dMid);
        heap.push({ node: k, d: dMid });
      }
    }
    while (heap.length > 0) {
      const { node: u, d } = heap.pop();
      if (d > dist.get(u)) continue;
      if (d > maxSearchKm) break;

      const gs = ptToGroups.get(u);
      if (gs) {
        let hitOther = false;
        const gMidMap = ptToGroupMidDist.get(u);
        for (const targetG of gs) {
          if (targetG === startG) continue;
          hitOther = true;
          const targetMid = gMidMap ? (gMidMap.get(targetG) || 0) : 0;
          const totalD = d + targetMid;
          const [a, b] = startG < targetG ? [startG, targetG] : [targetG, startG];
          const ek = `${a}|${b}`;
          if (!edges.has(ek) || totalD < edges.get(ek)) edges.set(ek, totalD);
        }
        if (hitOther && !gs.has(startG)) continue;
      }
      for (const nb of adj.get(u) || []) {
        const nd = d + nb.len;
        if (!dist.has(nb.to) || nd < dist.get(nb.to)) {
          dist.set(nb.to, nd);
          heap.push({ node: nb.to, d: nd });
        }
      }
    }
  }
  return edges;
}

function buildProximityWalkEdges(coordsByStationId, railPairExists, addUndirectedEdge, maxKm = 0.35) {
  const cellSize = 0.005;
  const grid = new Map();
  const entries = [...coordsByStationId.entries()];
  for (const [id, c] of entries) {
    const gx = Math.floor(c[0] / cellSize);
    const gy = Math.floor(c[1] / cellSize);
    const key = `${gx},${gy}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push([id, c]);
  }

  for (const [idA, cA] of entries) {
    const gx = Math.floor(cA[0] / cellSize);
    const gy = Math.floor(cA[1] / cellSize);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = grid.get(`${gx + dx},${gy + dy}`);
        if (!bucket) continue;
        for (const [idB, cB] of bucket) {
          if (idA >= idB) continue;
          if (Math.abs(cA[1] - cB[1]) > 0.004 || Math.abs(cA[0] - cB[0]) > 0.006) continue;
          const d = haversineKm(cA, cB);
          if (d > maxKm) continue;
          if (railPairExists.has(`${idA}|${idB}`)) continue;
          addUndirectedEdge(
            idA,
            idB,
            "TRANSFER_WALK_LINE",
            Math.max(2, Math.round(d * 12)),
            Math.max(0.1, d)
          );
        }
      }
    }
  }
}

module.exports = {
  ODPT_6_OPS,
  normName,
  haversineKm,
  normalizeN02Props,
  findN02Files,
  loadCachedOdpt6,
  extractLineEdgesFromN02,
  buildProximityWalkEdges
};
