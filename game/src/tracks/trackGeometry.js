/**
 * Solarina Grand Prix (1966) — Closed Catmull-Rom Track Geometry & Spatial Projection
 * Pure ES module with zero external dependencies.
 */

const SAMPLE_COUNT = 360;
const DENSE_SUBDIVISIONS = 14;
const LOCAL_HINT_WINDOW = 0.08;
const CURB_CURVATURE_THRESHOLD = 0.00145;

export function buildTrackGeometry(circuitDef) {
  const pts = circuitDef.controlPoints;
  const dense = buildDenseCatmullRom(pts, DENSE_SUBDIVISIONS);
  const { points: uniformPts, totalLength } = resampleUniformArcLength(dense, SAMPLE_COUNT);
  const width = circuitDef.roadHalfWidth;
  const bridgeSpan = circuitDef.bridgeSpan || null;

  const samples = new Array(SAMPLE_COUNT);
  const ds = totalLength / SAMPLE_COUNT;

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = uniformPts[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const curr = uniformPts[i];
    const next = uniformPts[(i + 1) % SAMPLE_COUNT];

    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const nx = -ty;
    const ny = tx;
    const t = i / SAMPLE_COUNT;

    samples[i] = {
      x: curr.x,
      y: curr.y,
      tx,
      ty,
      nx,
      ny,
      s: t * totalLength,
      t,
      curvature: 0,
      width,
      layer: computeLayerForSpan(bridgeSpan, t),
    };
  }

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = samples[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const curr = samples[i];
    const next = samples[(i + 1) % SAMPLE_COUNT];
    const dtx = (next.tx - prev.tx) / (2 * ds);
    const dty = (next.ty - prev.ty) / (2 * ds);
    curr.curvature = dtx * curr.nx + dty * curr.ny;
  }

  const bounds = computeBounds(samples, width);
  const curbSegments = buildCurbSegments(samples);
  const minimapPoints = buildMinimapPoints(samples, bounds);

  return {
    id: circuitDef.id,
    name: circuitDef.name,
    subtitle: circuitDef.subtitle,
    atmosphere: circuitDef.atmosphere ?? 'daylight',
    laps: circuitDef.laps,
    roadHalfWidth: width,
    totalLength,
    sampleCount: SAMPLE_COUNT,
    samples,
    curbSegments,
    minimapPoints,
    bounds,
    brakingZones: circuitDef.brakingZones || [],
    gravelZones: circuitDef.gravelZones || [],
    viaductRange: circuitDef.viaductRange || null,
    bridgeSpan,
    waterPolygons: circuitDef.waterPolygons || [],
    landZones: circuitDef.landZones || [],
    props: circuitDef.props || [],
  };
}

export function sampleTrackPoint(track, t) {
  const samples = track.samples;
  const n = samples.length;
  const tw = wrap01(t);
  const idxF = tw * n;
  const i0 = Math.floor(idxF) % n;
  const i1 = (i0 + 1) % n;
  const frac = idxF - Math.floor(idxF);

  const a = samples[i0];
  const b = samples[i1];
  const txRaw = a.tx + (b.tx - a.tx) * frac;
  const tyRaw = a.ty + (b.ty - a.ty) * frac;
  const tLen = Math.hypot(txRaw, tyRaw) || 1;
  const tx = txRaw / tLen;
  const ty = tyRaw / tLen;

  return {
    x: a.x + (b.x - a.x) * frac,
    y: a.y + (b.y - a.y) * frac,
    tx,
    ty,
    nx: -ty,
    ny: tx,
    s: tw * track.totalLength,
    t: tw,
    curvature: a.curvature + (b.curvature - a.curvature) * frac,
    width: a.width + (b.width - a.width) * frac,
    layer: getTrackElevationLayer(track, tw),
  };
}

export function projectPointToTrack(track, x, y, hintT = null) {
  const samples = track.samples;
  const n = samples.length;

  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintT !== null && Number.isFinite(hintT)) {
    const centerIdx = Math.round(wrap01(hintT) * n) % n;
    const halfWin = Math.ceil(LOCAL_HINT_WINDOW * n);
    for (let offset = -halfWin; offset <= halfWin; offset++) {
      const idx = (centerIdx + offset + n) % n;
      const dx = x - samples[idx].x;
      const dy = y - samples[idx].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = idx;
      }
    }

    const fallbackLimit = track.roadHalfWidth * 3.5;
    if (bestDistSq > fallbackLimit * fallbackLimit) {
      ({ idx: bestIdx, distSq: bestDistSq } = findClosestSampleFull(samples, x, y));
    }
  } else {
    ({ idx: bestIdx, distSq: bestDistSq } = findClosestSampleFull(samples, x, y));
  }

  const prevIdx = (bestIdx - 1 + n) % n;
  const nextIdx = (bestIdx + 1) % n;
  const segA = projectOntoSegment(samples[prevIdx], samples[bestIdx], x, y);
  const segB = projectOntoSegment(samples[bestIdx], samples[nextIdx], x, y);

  let interpT;
  if (segA.distSq < segB.distSq) {
    interpT = (prevIdx + segA.u) / n;
  } else {
    interpT = (bestIdx + segB.u) / n;
  }

  const tw = wrap01(interpT);
  const point = sampleTrackPoint(track, tw);
  const dx = x - point.x;
  const dy = y - point.y;
  const lateralOffset = dx * point.nx + dy * point.ny;
  const dist = Math.hypot(dx, dy);

  return {
    t: tw,
    s: point.s,
    dist,
    lateralOffset,
    point,
    index: bestIdx,
    layer: point.layer,
  };
}

export function isPointInBrakingZone(track, t) {
  const zones = track.brakingZones;
  if (!zones || zones.length === 0) return null;
  const tw = wrap01(t);
  for (let i = 0; i < zones.length; i++) {
    if (isTInRange(tw, zones[i].tStart, zones[i].tEnd)) {
      return zones[i];
    }
  }
  return null;
}

export function getTrackElevationLayer(track, t) {
  return computeLayerForSpan(track.bridgeSpan, wrap01(t));
}

// --- Low-level spline, arc-length, and curb helpers ---

function wrap01(t) {
  const v = t % 1;
  return v < 0 ? v + 1 : v;
}

function isTInRange(t, tStart, tEnd) {
  const s = wrap01(tStart);
  const e = wrap01(tEnd);
  if (s <= e) return t >= s && t <= e;
  return t >= s || t <= e;
}

function computeLayerForSpan(bridgeSpan, t) {
  if (!bridgeSpan) return 0;
  if (isTInRange(t, bridgeSpan.overTStart, bridgeSpan.overTEnd)) return 1;
  if (isTInRange(t, bridgeSpan.underTStart, bridgeSpan.underTEnd)) return -1;
  return 0;
}

function buildDenseCatmullRom(controlPoints, subdivisions) {
  const m = controlPoints.length;
  const dense = [];
  for (let i = 0; i < m; i++) {
    const p0 = controlPoints[(i - 1 + m) % m];
    const p1 = controlPoints[i];
    const p2 = controlPoints[(i + 1) % m];
    const p3 = controlPoints[(i + 2) % m];

    for (let step = 0; step < subdivisions; step++) {
      const u = step / subdivisions;
      dense.push(evalCatmullRom(p0, p1, p2, p3, u));
    }
  }
  return dense;
}

function evalCatmullRom(p0, p1, p2, p3, u) {
  const u2 = u * u;
  const u3 = u2 * u;
  const x =
    0.5 *
    (2 * p1.x +
      (-p0.x + p2.x) * u +
      (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 +
      (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3);
  const y =
    0.5 *
    (2 * p1.y +
      (-p0.y + p2.y) * u +
      (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 +
      (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3);
  return { x, y };
}

function resampleUniformArcLength(dense, targetCount) {
  const k = dense.length;
  const cumLen = new Float64Array(k + 1);
  for (let i = 0; i < k; i++) {
    const a = dense[i];
    const b = dense[(i + 1) % k];
    cumLen[i + 1] = cumLen[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const totalLength = cumLen[k];
  const points = new Array(targetCount);

  let seg = 0;
  for (let i = 0; i < targetCount; i++) {
    const targetS = (i / targetCount) * totalLength;
    while (seg < k - 1 && cumLen[seg + 1] < targetS) {
      seg++;
    }
    const segLen = cumLen[seg + 1] - cumLen[seg] || 1;
    const frac = (targetS - cumLen[seg]) / segLen;
    const a = dense[seg];
    const b = dense[(seg + 1) % k];
    points[i] = {
      x: a.x + (b.x - a.x) * frac,
      y: a.y + (b.y - a.y) * frac,
    };
  }
  return { points, totalLength };
}

function findClosestSampleFull(samples, x, y) {
  let idx = 0;
  let distSq = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const dx = x - samples[i].x;
    const dy = y - samples[i].y;
    const d2 = dx * dx + dy * dy;
    if (d2 < distSq) {
      distSq = d2;
      idx = i;
    }
  }
  return { idx, distSq };
}

function projectOntoSegment(a, b, px, py) {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy || 1;
  const u = Math.max(0, Math.min(1, ((px - a.x) * vx + (py - a.y) * vy) / lenSq));
  const cx = a.x + vx * u;
  const cy = a.y + vy * u;
  const dx = px - cx;
  const dy = py - cy;
  return { u, distSq: dx * dx + dy * dy };
}

function computeBounds(samples, padding) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.y < minY) minY = s.y;
    if (s.y > maxY) maxY = s.y;
  }
  minX -= padding;
  maxX += padding;
  minY -= padding;
  maxY += padding;
  return {
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    centerX: (minX + maxX) * 0.5,
    centerY: (minY + maxY) * 0.5,
  };
}

function buildCurbSegments(samples) {
  const inside = collectCurbs(samples, CURB_CURVATURE_THRESHOLD, 1, 'inside');
  const outside = collectCurbs(samples, CURB_CURVATURE_THRESHOLD * 1.35, -1, 'outside');
  return inside.concat(outside);
}

function collectCurbs(samples, threshold, sideSign, placement) {
  const n = samples.length;
  const segments = [];
  let active = null;

  for (let i = 0; i < n; i++) {
    const s = samples[i];
    const isCorner = Math.abs(s.curvature) >= threshold;
    const curbSide = (s.curvature >= 0 ? 1 : -1) * sideSign;

    if (isCorner) {
      if (!active || active.side !== curbSide) {
        if (active && active.points.length >= 3) {
          segments.push(finalizeCurb(active));
        }
        active = { side: curbSide, placement, startIndex: i, endIndex: i, points: [] };
      }
      active.endIndex = i;
      active.points.push({
        x: s.x + s.nx * curbSide * s.width,
        y: s.y + s.ny * curbSide * s.width,
        nx: s.nx * curbSide,
        ny: s.ny * curbSide,
        t: s.t,
      });
    } else if (active) {
      if (active.points.length >= 3) {
        segments.push(finalizeCurb(active));
      }
      active = null;
    }
  }
  if (active && active.points.length >= 3) {
    segments.push(finalizeCurb(active));
  }
  return segments;
}

function finalizeCurb(raw) {
  return {
    side: raw.side,
    placement: raw.placement,
    tStart: raw.points[0].t,
    tEnd: raw.points[raw.points.length - 1].t,
    startIndex: raw.startIndex,
    endIndex: raw.endIndex,
    points: raw.points,
  };
}

function buildMinimapPoints(samples, bounds) {
  const scale = Math.max(bounds.width, bounds.height) || 1;
  const offsetX = (scale - bounds.width) * 0.5;
  const offsetY = (scale - bounds.height) * 0.5;
  const pts = [];
  for (let i = 0; i < samples.length; i += 2) {
    const s = samples[i];
    pts.push({
      x: (s.x - bounds.minX + offsetX) / scale,
      y: (s.y - bounds.minY + offsetY) / scale,
      layer: s.layer,
    });
  }
  return pts;
}
