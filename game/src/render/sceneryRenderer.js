import { sampleTrackPoint } from '../tracks/trackGeometry.js';

const S = sampleTrackPoint;
const CREAM = '#FAF4E6';
const INK = '#241C16';
const BRASS = '#9C7A4C';
const RED = '#C93424';
const GREEN = '#2EE67A';

const PALETTES = {
  daylight: {
    s0: '#1A6A7C', s1: '#248998', s2: '#46AEB6', fm: 'rgba(238,247,243,0.78)', gl: '238,247,243',
    st: '#E6DAC3', stD: '#D6C3A1', cl: '#B59E78', tf: '#9EA874', tfS: '#ACB582', gr: '#D8B67A',
    tm: '#383A3F', gv: '#2D2F34', cr: RED, vr: '#C4573A', vt: '#A84228',
    tA: '#335938', tB: '#4B7449', pA: '#4A7344', pB: '#6D9354', tw: false,
  },
  twilight: {
    s0: '#0D293B', s1: '#154057', s2: '#1C536B', fm: 'rgba(130,185,205,0.34)', gl: '255,218,128',
    st: '#525C58', stD: '#45504C', cl: '#3B4A41', tf: '#2D3C34', tfS: '#3D4F45', gr: '#7A6B52',
    tm: '#222630', gv: '#181B24', cr: '#EA3B2B', vr: '#6B3429', vt: '#4F241C',
    tA: '#1F3A28', tB: '#2E5239', pA: '#24402C', pB: '#385C42', tw: true,
  },
};

const pal = (tr) => (tr?.atmosphere === 'twilight' ? PALETTES.twilight : PALETTES.daylight);

export function renderCoastalScenery(c, tr, t = 0) {
  const samples = tr?.samples || [], b = bounds(tr, samples), p = pal(tr), pad = 2200;
  const g = c.createLinearGradient(b.minX - 400, b.maxY + 400, b.maxX + 400, b.minY - 400);
  g.addColorStop(0, p.s0);
  g.addColorStop(0.52, p.s1);
  g.addColorStop(1, p.s2);
  rect(c, b.minX - pad, b.minY - pad, b.maxX - b.minX + pad * 2, b.maxY - b.minY + pad * 2, g);
  drawZones(c, tr, samples, b, t, p);
  drawGlints(c, b, t, p);
  for (const prop of tr?.props || []) PROPS[prop.kind]?.(c, prop, t, p);
}

export function renderCircuitRoad(c, tr) {
  const s = tr?.samples || [], n = s.length;
  if (n < 3) return;
  const p = pal(tr), at = (i) => s[(i + n) % n];
  drawGravel(c, tr, p);
  drawRails(c, s, tr, true, p.stD, 9, 8, (pt) => (pt.layer ?? 0) === 0 && tr?.viaductRange && pt.t >= tr.viaductRange.tStart && pt.t <= tr.viaductRange.tEnd);
  for (const sp of layerSpans(s, (l) => l <= 0)) {
    const pts = sp.closed ? sp.points : [at(sp.start - 2), at(sp.start - 1), ...sp.points, at(sp.end + 1), at(sp.end + 2)];
    drawRoad(c, pts, sp.closed, tr, p);
  }
  drawCurbs(c, tr, p);
  drawBoards(c, tr);
  drawStart(c, tr);
}

export function renderOverpassDeck(c, tr) {
  const s = tr?.samples || [], p = pal(tr);
  if (s.length < 3) return;
  for (const sp of layerSpans(s, (l) => l === 1)) {
    pose(c, 16, 20, 0, 1, () => strokeSpan(c, sp.points, sp.closed, halfW(sp.points[0], tr) * 2 + 22, 'rgba(24,18,12,0.38)'));
    drawRoad(c, sp.points, sp.closed, tr, p);
    drawRails(c, sp.points, tr, sp.closed, BRASS, 5, 6);
  }
}

function renderGantryFlags(c, sh, t) {
  for (let i = 0; i < 4; i += 1) {
    const py = (i < 2 ? -1 : 1) * (sh + 4) + (i % 2 === 0 ? -5 : 5);
    poly(c, [[-11, py], [-27, py - 3 + Math.sin(t * 5.2 + i * 1.4) * 3.5], [-11, py - 6]], FLAGS[i]);
  }
}

export function renderStartFinishGantry(c, tr, ses) {
  const o = S(tr, 0) || tr?.samples?.[0];
  if (!o) return;
  const sh = halfW(o, tr) + 22, { lit, out } = lampState(ses);

  pose(c, o.x, o.y, Math.atan2(o.ty, o.tx), 1, () => {
    rect(c, -5, -sh - 10, 28, (sh + 10) * 2, 'rgba(36,28,22,0.28)');
    for (const s of [-1, 1]) {
      rect(c, -11, s * sh - 12, 22, 24, INK);
      rect(c, -9, s * sh - 10, 18, 20, CREAM, BRASS, 1.6);
    }
    rect(c, -15, -sh, 30, sh * 2, INK);
    for (let i = 0, rows = Math.floor((sh * 2) / 8); i < rows; i += 1) {
      for (const x of [-13, 7.5]) rect(c, x, -sh + i * 8, 5.5, 8, i % 2 === 0 ? CREAM : INK);
    }
    rect(c, -7.5, -72, 15, 144, INK, BRASS, 1.3);
    pose(c, 0, 0, -Math.PI / 2, 1, () => text(c, 'SOLARINA GP', 0, 0, 'bold 11px Georgia, serif', CREAM));
    for (let i = 0; i < 5; i += 1) {
      const ly = (i - 2) * 22;
      circle(c, 15, ly, 7.2, INK, BRASS, 1.5);
      if (out || i < lit) {
        const bm = c.createRadialGradient(15, ly, 1, 15, ly, 18);
        bm.addColorStop(0, out ? 'rgba(46,230,122,0.65)' : 'rgba(255,43,26,0.68)');
        bm.addColorStop(1, 'rgba(0,0,0,0)');
        circle(c, 15, ly, 18, bm);
        circle(c, 15, ly, 5.1, out ? GREEN : '#FF2B1A');
        circle(c, 13.8, ly - 1.2, 2.0, out ? '#C7FFE0' : '#FFB3A7');
      } else {
        circle(c, 15, ly, 4.4, '#3B2C22');
      }
    }
    renderGantryFlags(c, sh, ses?.raceTime ?? 0);
  });
}

// --- Prop & geometry helpers ---

const FLAGS = [RED, '#22689B', CREAM, '#D4962A'];
const PROPS = {
  grandstand: drawGrandstand, villa: drawVilla, yacht: drawBoat, boat: drawBoat,
  cypress: drawTree, pine: drawTree, lighthouse: drawLighthouse,
  arch: (c, a, _t, p) => pose(c, a.x, a.y, a.angle, a.scale, () => rects(c, [[-10, -24, 24, 52, 'rgba(36,28,22,0.25)'], [-12, -26, 24, 52, p.stD, BRASS, 1.8]])),
};

const save = (c, fn) => { c.save(); fn(); c.restore(); };
const circle = (c, x, y, r, f, s, lw) => oval(c, x, y, r, r, 0, f, s, lw);
const poly = (c, pts, f) => { trace(c, pts, true); paint(c, f); };
const halfW = (s, tr) => (Number.isFinite(s?.width) ? s.width : Number.isFinite(tr?.roadHalfWidth) ? tr.roadHalfWidth : 60);

function pose(c, x, y, a, s, fn) {
  save(c, () => {
    if (x || y) c.translate(x, y);
    if (a) c.rotate(a);
    if (s && s !== 1) c.scale(s, s);
    fn();
  });
}

function paint(c, f, s, lw = 1.5) {
  if (f) { c.fillStyle = f; c.fill(); }
  if (s) { c.strokeStyle = s; c.lineWidth = lw; c.stroke(); }
}

function oval(c, x, y, rx, ry, rot, f, s, lw) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  paint(c, f, s, lw);
}

function rect(c, x, y, w, h, f, s, lw = 1.5) {
  if (f) { c.fillStyle = f; c.fillRect(x, y, w, h); }
  if (s) { c.strokeStyle = s; c.lineWidth = lw; c.strokeRect(x, y, w, h); }
}

function rects(c, list) {
  for (const r of list) rect(c, ...r);
}

function seg(c, x1, y1, x2, y2, s, lw) {
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  if (s) paint(c, null, s, lw);
  else c.stroke();
}

function text(c, str, x, y, font, fill) {
  c.fillStyle = fill;
  c.font = font;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(str, x, y);
}

function bounds(tr, samples) {
  if (tr?.bounds) return tr.bounds;
  if (!samples.length) return { minX: -1500, minY: -1200, maxX: 1500, maxY: 900 };
  return samples.reduce((b, pt) => ({
    minX: Math.min(b.minX, pt.x), minY: Math.min(b.minY, pt.y),
    maxX: Math.max(b.maxX, pt.x), maxY: Math.max(b.maxY, pt.y),
  }), { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });
}

function lampState(ses) {
  if (!ses) return { lit: 0, out: false };
  const lamps = ses.litLamps || ses.previewLamps || 0;
  if (ses.phase === 'COUNTDOWN' || (ses.phase === 'GRID_SELECT' && lamps > 0)) return { lit: Math.min(5, lamps || 1), out: false };
  if (ses.phase === 'RACING' && ((ses.greenTimer ?? 0) > 0 || (ses.raceTime ?? 99) < 1.3)) return { lit: 0, out: true };
  return { lit: 0, out: false };
}

function trace(c, pts, closed = true) {
  c.beginPath();
  pts.forEach((pt, i) => (i ? c.lineTo(pt.x ?? pt[0], pt.y ?? pt[1]) : c.moveTo(pt.x ?? pt[0], pt.y ?? pt[1])));
  if (closed) c.closePath();
}

function strokePoly(c, pts, sc, lw, fc) {
  trace(c, pts);
  c.lineJoin = 'round';
  paint(c, fc, sc, lw);
}

function doublePoly(c, polys, s1, w1, s2, w2, fill, afterFn) {
  for (const pts of polys) {
    if (pts.length < 3) continue;
    strokePoly(c, pts, s1, w1);
    strokePoly(c, pts, s2, w2, fill);
    if (afterFn) afterFn(pts);
  }
}

function drawZones(c, tr, samples, b, t, p) {
  const pulse = Math.sin(t * 1.7) * 3, land = tr?.landZones || tr?.landPolygons || [];
  if (land.length) {
    doublePoly(c, land, p.fm, 34 + pulse, p.cl, 18, p.st, (lp) => {
      save(c, () => { c.clip(); c.translate(-12, -14); poly(c, lp, p.tf); });
    });
  } else if (samples.length > 2) {
    oval(c, (b.minX + b.maxX) * 0.5, (b.minY + b.maxY) * 0.5, (b.maxX - b.minX) * 0.55 + 160, (b.maxY - b.minY) * 0.55 + 160, 0, p.tf);
  }
  doublePoly(c, tr?.waterPolygons || [], p.stD, 22, p.fm, 10 + pulse * 0.5, p.s1);
}

function drawGlints(c, b, t, p) {
  const baseA = p.tw ? 0.24 : 0.16;
  for (let i = 0; i < 36; i++) {
    const x = b.minX - 400 + ((i * 257) % (b.maxX - b.minX + 900));
    const y = b.minY - 350 + ((i * 193) % (b.maxY - b.minY + 950));
    seg(c, x - 14, y, x + 14, y, `rgba(${p.gl},${(baseA + 0.18 * Math.sin(t * 2.1 + i * 0.9)).toFixed(2)})`, 2.2);
  }
}

function drawVilla(c, v, _t, p) {
  pose(c, v.x, v.y, v.angle, v.scale, () => {
    rects(c, [[-26, -15, 62, 42, 'rgba(36,28,22,0.28)'], [-30, -20, 60, 40, p.tw ? '#4D4740' : (v.color || CREAM)], [-27, -17, 54, 34, p.vr]]);
    seg(c, -27, 0, 27, 0, p.vt, 2);
    if (p.tw) rects(c, [[-20, -11, 8, 5, '#FFC55E'], [11, -11, 8, 5, '#FFE39A'], [-20, 6, 8, 5, '#FFE39A'], [11, 6, 8, 5, '#FFC55E']]);
  });
}

function drawGrandstand(c, g, _t, p) {
  pose(c, g.x, g.y, g.angle, g.scale, () => {
    rects(c, [[-76, -16, 160, 42, 'rgba(36,28,22,0.26)'], [-80, -20, 160, 38, p.stD, BRASS, 1.8]]);
    for (let i = 0; i < 8; i += 1) rect(c, -78 + i * 19.5, -18, 19.5, 11, i % 2 === 0 ? p.cr : CREAM);
    for (let i = 0; i < 28; i += 1) circle(c, -70 + (i % 14) * 11, -1 + Math.floor(i / 14) * 9, 2.7, FLAGS[i % 4]);
  });
}

function drawTree(c, tr, _t, p) {
  const r = 17 * (tr.scale || 1);
  pose(c, tr.x, tr.y, 0, 1, () => {
    oval(c, 8, 10, r * 0.95, r * 0.72, 0.4, 'rgba(36,28,22,0.24)');
    if (tr.kind === 'cypress') {
      oval(c, 0, 0, r * 0.56, r * 1.15, 0.25, p.tA);
      oval(c, -2, -3, r * 0.34, r * 0.7, 0.25, p.tB);
    } else {
      for (const [o, sc, col] of [[0, 1, p.pA], [-3, 0.7, p.pB], [-5, 0.36, p.tfS]]) circle(c, o, o, r * sc, col);
    }
  });
}

function drawBoat(c, b, t, p) {
  pose(c, b.x, b.y + Math.sin(t * 1.6 + b.x * 0.01) * 3, b.angle, b.scale, () => {
    seg(c, -22, 0, -46, -10, p.fm, 2);
    seg(c, -22, 0, -46, 10);
    trace(c, [[26, 0], [-22, 6], [-22, -6]], true);
    paint(c, p.tw ? '#573924' : '#825232');
    poly(c, [[4, -1], [-16, -22], [-12, 2]], p.tw ? '#C9C2B2' : CREAM);
  });
}

function drawLighthouse(c, lh, t, p) {
  pose(c, lh.x, lh.y, 0, lh.scale, () => {
    const ang = p.tw ? 0.30 + Math.sin(t * 0.52) * 0.22 : t * 0.85, len = p.tw ? 640 : 280, tip = p.tw ? 118 : 48;
    pose(c, 0, 0, ang, 1, () => {
      const bm = c.createLinearGradient(0, 0, len, 0);
      bm.addColorStop(0, p.tw ? 'rgba(255,222,128,0.52)' : 'rgba(250,244,230,0.42)');
      if (p.tw) bm.addColorStop(0.45, 'rgba(255,198,84,0.22)');
      bm.addColorStop(1, 'rgba(255,196,82,0)');
      poly(c, [[0, 0], [len, -tip], [len, tip]], bm);
    });
    if (p.tw) {
      const halo = c.createRadialGradient(0, 0, 4, 0, 0, 68);
      halo.addColorStop(0, 'rgba(255,224,128,0.46)');
      halo.addColorStop(1, 'rgba(255,224,128,0)');
      circle(c, 0, 0, 68, halo);
    }
    oval(c, 22, 26, 36, 24, 0.4, 'rgba(36,28,22,0.28)');
    for (const ring of [[32, p.st, BRASS, 2.2], [23, p.cr], [17, CREAM], [11.5, p.cr], [7, INK], [4.2, '#FFE39A']]) circle(c, 0, 0, ...ring);
  });
}

function layerSpans(s, pred) {
  const spans = [];
  let cur = null;
  for (let i = 0; i < s.length; i += 1) {
    if (pred(s[i].layer ?? 0)) {
      if (!cur) cur = { points: [], closed: false, start: i, end: i };
      cur.points.push(s[i]);
      cur.end = i;
    } else if (cur) {
      spans.push(cur);
      cur = null;
    }
  }
  if (cur) spans.push(cur);
  if (spans.length === 1 && spans[0].points.length === s.length) spans[0].closed = true;
  else if (spans.length > 1 && pred(s[0].layer ?? 0) && pred(s[s.length - 1].layer ?? 0)) {
    const f = spans.shift(), l = spans[spans.length - 1];
    l.points.push(...f.points);
    l.end = f.end;
  }
  return spans;
}

function strokeSpan(c, pts, closed, lw, color) {
  if (pts.length < 2) return;
  save(c, () => {
    trace(c, pts, closed);
    c.lineJoin = 'round';
    c.lineCap = closed ? 'round' : 'butt';
    paint(c, null, color, lw);
  });
}

function drawRoad(c, pts, closed, tr, p) {
  if (pts.length < 2) return;
  const w = halfW(pts[0], tr) * 2;
  strokeSpan(c, pts, closed, w + 14, p.stD);
  strokeSpan(c, pts, closed, w, p.tm);
  strokeSpan(c, pts.map((pt) => {
    const sh = Math.max(-w * 0.25, Math.min(w * 0.25, (pt.curvature ?? 0) * 14000));
    return { x: pt.x + pt.nx * sh, y: pt.y + pt.ny * sh };
  }), closed, w * 0.42, p.gv);
}

function drawGravel(c, tr, p) {
  for (const z of tr?.gravelZones || []) {
    const pts = [];
    for (let i = 0; i <= 16; i += 1) {
      const pt = S(tr, z.tStart + ((z.tEnd - z.tStart) * i) / 16), hw = halfW(pt, tr) + (z.width || 60) * 0.55;
      pts.push({ x: pt.x + pt.nx * (z.side || 1) * hw, y: pt.y + pt.ny * (z.side || 1) * hw });
    }
    strokeSpan(c, pts, false, z.width || 60, p.gr);
  }
}

function drawRails(c, pts, tr, closed, color, lw, offset, filterFn) {
  save(c, () => {
    c.strokeStyle = color;
    c.lineWidth = lw;
    for (let i = 0, lim = closed ? pts.length : pts.length - 1; i < lim; i += 1) {
      const pt = pts[i], nx = pts[(i + 1) % pts.length];
      if (filterFn && !filterFn(pt)) continue;
      const hw = halfW(pt, tr) + offset;
      for (const s of [-1, 1]) seg(c, pt.x + pt.nx * s * hw, pt.y + pt.ny * s * hw, nx.x + nx.nx * s * hw, nx.y + nx.ny * s * hw);
    }
  });
}

function drawCurbs(c, tr, p) {
  save(c, () => {
    c.lineCap = 'butt';
    for (const segList of tr?.curbSegments || []) {
      const pts = segList.points || [];
      for (let i = 0; i < pts.length - 1; i++) seg(c, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, i % 2 === 0 ? p.cr : CREAM, 9);
    }
  });
}

function drawBoards(c, tr) {
  const hw = tr.roadHalfWidth || 60;
  for (const z of tr?.brakingZones || []) {
    const zPt = (f) => S(tr, z.tStart + (z.tEnd - z.tStart) * f), side = z.side || 1;
    for (const f of [0.25, 0.55, 0.82]) {
      const pt = zPt(f);
      pose(c, pt.x, pt.y, Math.atan2(pt.ty, pt.tx), 1, () => {
        trace(c, [[-10, -hw * 0.42], [6, 0], [-10, hw * 0.42]], false);
        paint(c, null, 'rgba(250,244,230,0.62)', 3);
      });
    }
    (z.boardMeters || [100, 50]).forEach((m, i) => {
      const pt = zPt(i === 0 ? 0.08 : 0.52), bx = pt.x + pt.nx * side * (hw + 20), by = pt.y + pt.ny * side * (hw + 20);
      rect(c, bx - 12, by - 7, 24, 14, CREAM, INK, 1.2);
      text(c, String(m), bx, by + 0.5, 'bold 9px Consolas, monospace', INK);
    });
  }
}

function drawStart(c, tr) {
  const o = S(tr, 0);
  if (!o) return;
  const hw = halfW(o, tr), rows = Math.max(10, Math.round((hw * 2) / 10)), sqH = (hw * 2) / rows, sqW = 8.5, x0 = -(sqW * 3) / 2;
  pose(c, o.x, o.y, Math.atan2(o.ty, o.tx), 1, () => {
    for (let col = 0; col < 3; col += 1) {
      for (let r = 0; r < rows; r += 1) rect(c, x0 + col * sqW, -hw + r * sqH, sqW, sqH, (col + r) % 2 === 0 ? CREAM : '#181412');
    }
    seg(c, x0 - 1.5, -hw, x0 - 1.5, hw, CREAM, 2.5);
    seg(c, -x0 + 1.5, -hw, -x0 + 1.5, hw, CREAM, 2.5);
  });
}
