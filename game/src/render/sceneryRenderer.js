import { sampleTrackPoint } from '../tracks/trackGeometry.js';

const S = sampleTrackPoint;
const P = {
  sea0: '#1A6A7C', sea1: '#248998', sea2: '#46AEB6',
  stone: '#E6DAC3', stoneD: '#D6C3A1', cliff: '#B59E78',
  turf: '#9EA874', turfS: '#ACB582', gravel: '#D8B67A',
  tarmac: '#383A3F', groove: '#2D2F34', red: '#C93424',
  cream: '#FAF4E6', ink: '#241C16', brass: '#9C7A4C',
  terra: '#C4573A', terraD: '#A84228', green: '#2EE67A',
};

export function renderCoastalScenery(c, tr, t = 0) {
  const samples = tr?.samples || [];
  const b = bounds(tr, samples);
  const pad = 2200;
  const g = c.createLinearGradient(b.minX - 400, b.maxY + 400, b.maxX + 400, b.minY - 400);
  g.addColorStop(0, P.sea0);
  g.addColorStop(0.52, P.sea1);
  g.addColorStop(1, P.sea2);
  rect(c, b.minX - pad, b.minY - pad, b.maxX - b.minX + pad * 2, b.maxY - b.minY + pad * 2, g);
  drawZones(c, tr, samples, b, t);
  drawGlints(c, b, t);
  for (const p of tr?.props || []) PROPS[p.kind]?.(c, p, t);
}

export function renderCircuitRoad(c, tr) {
  const s = tr?.samples || [], n = s.length;
  if (n < 3) return;
  const at = (i) => s[(i + n) % n];
  drawGravel(c, tr);
  drawRails(c, s, tr, true, P.stoneD, 9, 8, (p) => (p.layer ?? 0) === 0 && inViaduct(tr, p.t));
  for (const sp of layerSpans(s, (l) => l <= 0)) {
    const pts = sp.closed ? sp.points : [at(sp.start - 2), at(sp.start - 1), ...sp.points, at(sp.end + 1), at(sp.end + 2)];
    drawRoad(c, pts, sp.closed, tr);
  }
  drawCurbs(c, tr);
  drawBoards(c, tr);
  drawStart(c, tr);
}

export function renderOverpassDeck(c, tr) {
  const s = tr?.samples || [];
  if (s.length < 3) return;
  for (const sp of layerSpans(s, (l) => l === 1)) {
    pose(c, 16, 20, 0, 1, () => strokeSpan(c, sp.points, sp.closed, halfW(sp.points[0], tr) * 2 + 22, 'rgba(24,18,12,0.38)'));
    drawRoad(c, sp.points, sp.closed, tr);
    drawRails(c, sp.points, tr, sp.closed, P.brass, 5, 6);
  }
}

export function renderStartFinishGantry(c, tr, ses) {
  const o = S(tr, 0) || tr?.samples?.[0];
  if (!o) return;
  const sh = halfW(o, tr) + 22, t = ses?.raceTime ?? 0;
  const { lit, out } = lampState(ses);

  pose(c, o.x, o.y, Math.atan2(o.ty, o.tx), 1, () => {
    rect(c, -5, -sh - 10, 28, (sh + 10) * 2, 'rgba(36,28,22,0.28)');
    for (const s of [-1, 1]) {
      rect(c, -11, s * sh - 12, 22, 24, P.ink);
      rect(c, -9, s * sh - 10, 18, 20, P.cream, P.brass, 1.6);
    }
    rect(c, -15, -sh, 30, sh * 2, P.ink);
    for (let i = 0, rows = Math.floor((sh * 2) / 8); i < rows; i += 1) {
      const col = i % 2 === 0 ? P.cream : P.ink;
      for (const x of [-13, 7.5]) rect(c, x, -sh + i * 8, 5.5, 8, col);
    }
    rect(c, -7.5, -72, 15, 144, P.ink, P.brass, 1.3);
    pose(c, 0, 0, -Math.PI / 2, 1, () => text(c, 'SOLARINA GP', 0, 0, 'bold 11px Georgia, serif', P.cream));
    for (let i = 0; i < 5; i += 1) {
      const ly = (i - 2) * 22;
      circle(c, 15, ly, 7.2, P.ink, P.brass, 1.5);
      if (out || i < lit) {
        const [gCol, cCol, hCol] = out
          ? ['rgba(46,230,122,0.65)', P.green, '#C7FFE0']
          : ['rgba(255,43,26,0.68)', '#FF2B1A', '#FFB3A7'];
        const bm = c.createRadialGradient(15, ly, 1, 15, ly, 18);
        bm.addColorStop(0, gCol);
        bm.addColorStop(1, 'rgba(0,0,0,0)');
        circle(c, 15, ly, 18, bm);
        circle(c, 15, ly, 5.1, cCol);
        circle(c, 13.8, ly - 1.2, 2.0, hCol);
      } else {
        circle(c, 15, ly, 4.4, '#3B2C22');
      }
    }
    for (let i = 0; i < 4; i += 1) {
      const py = (i < 2 ? -1 : 1) * (sh + 4) + (i % 2 === 0 ? -5 : 5);
      poly(c, [[-11, py], [-27, py - 3 + Math.sin(t * 5.2 + i * 1.4) * 3.5], [-11, py - 6]], FLAGS[i]);
    }
  });
}

// --- Prop & geometry helpers ---

const FLAGS = [P.red, '#22689B', P.cream, '#D4962A'];
const PROPS = {
  grandstand: drawGrandstand, villa: drawVilla, yacht: drawBoat, boat: drawBoat,
  cypress: drawTree, pine: drawTree, lighthouse: drawLighthouse,
  arch: (c, a) => pose(c, a.x, a.y, a.angle, a.scale, () => rects(c, [[-10, -24, 24, 52, 'rgba(36,28,22,0.25)'], [-12, -26, 24, 52, P.stoneD, P.brass, 1.8]])),
};

const save = (c, fn) => { c.save(); fn(); c.restore(); };
const circle = (c, x, y, r, f, s, lw) => oval(c, x, y, r, r, 0, f, s, lw);
const poly = (c, pts, f) => { trace(c, pts, true); paint(c, f); };
const halfW = (s, tr) => (Number.isFinite(s?.width) ? s.width : Number.isFinite(tr?.roadHalfWidth) ? tr.roadHalfWidth : 60);
const inViaduct = (tr, t) => Boolean(tr?.viaductRange && t >= tr.viaductRange.tStart && t <= tr.viaductRange.tEnd);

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
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of samples) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

function lampState(ses) {
  if (!ses) return { lit: 0, out: false };
  if (ses.phase === 'COUNTDOWN') return { lit: Math.max(0, Math.min(5, ses.litLamps ?? 1)), out: false };
  if (ses.phase === 'RACING' && ((ses.greenTimer ?? 0) > 0 || (ses.raceTime ?? 99) < 1.3)) return { lit: 0, out: true };
  return { lit: 0, out: false };
}

function trace(c, pts, closed = true) {
  c.beginPath();
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i], x = p.x ?? p[0], y = p.y ?? p[1];
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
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

function drawZones(c, tr, samples, b, t) {
  const pulse = Math.sin(t * 1.7) * 3;
  const land = tr?.landZones || tr?.landPolygons || [];
  if (land.length) {
    doublePoly(c, land, 'rgba(238,247,243,0.72)', 34 + pulse, P.cliff, 18, P.stone, (lp) => {
      save(c, () => { c.clip(); c.translate(-12, -14); poly(c, lp, P.turf); });
    });
  } else if (samples.length > 2) {
    oval(c, (b.minX + b.maxX) * 0.5, (b.minY + b.maxY) * 0.5, (b.maxX - b.minX) * 0.55 + 160, (b.maxY - b.minY) * 0.55 + 160, 0, P.turf);
  }
  doublePoly(c, tr?.waterPolygons || [], P.stoneD, 22, 'rgba(238,247,243,0.85)', 10 + pulse * 0.5, P.sea1);
}

function drawGlints(c, b, t) {
  c.save();
  c.lineWidth = 2.2;
  for (let i = 0; i < 36; i++) {
    const x = b.minX - 400 + ((i * 257) % (b.maxX - b.minX + 900));
    const y = b.minY - 350 + ((i * 193) % (b.maxY - b.minY + 950));
    seg(c, x - 14, y, x + 14, y, `rgba(238,247,243,${(0.16 + 0.18 * Math.sin(t * 2.1 + i * 0.9)).toFixed(2)})`, 2.2);
  }
  c.restore();
}

function drawVilla(c, v) {
  pose(c, v.x, v.y, v.angle, v.scale, () => {
    rects(c, [[-26, -15, 62, 42, 'rgba(36,28,22,0.24)'], [-30, -20, 60, 40, v.color || P.cream], [-27, -17, 54, 34, P.terra]]);
    seg(c, -27, 0, 27, 0, P.terraD, 2);
  });
}

function drawGrandstand(c, g) {
  pose(c, g.x, g.y, g.angle, g.scale, () => {
    rects(c, [[-76, -16, 160, 42, 'rgba(36,28,22,0.26)'], [-80, -20, 160, 38, P.stoneD, P.brass, 1.8]]);
    for (let i = 0; i < 8; i += 1) rect(c, -78 + i * 19.5, -18, 19.5, 11, i % 2 === 0 ? P.red : P.cream);
    for (let i = 0; i < 28; i += 1) circle(c, -70 + (i % 14) * 11, -1 + Math.floor(i / 14) * 9, 2.7, FLAGS[i % 4]);
  });
}

function drawTree(c, t) {
  const r = 17 * (t.scale || 1);
  pose(c, t.x, t.y, 0, 1, () => {
    oval(c, 8, 10, r * 0.95, r * 0.72, 0.4, 'rgba(36,28,22,0.24)');
    if (t.kind === 'cypress') {
      oval(c, 0, 0, r * 0.56, r * 1.15, 0.25, '#335938');
      oval(c, -2, -3, r * 0.34, r * 0.7, 0.25, '#4B7449');
    } else {
      for (const [o, sc, col] of [[0, 1, '#4A7344'], [-3, 0.7, '#6D9354'], [-5, 0.36, P.turfS]]) circle(c, o, o, r * sc, col);
    }
  });
}

function drawBoat(c, b, t) {
  pose(c, b.x, b.y + Math.sin(t * 1.6 + b.x * 0.01) * 3, b.angle, b.scale, () => {
    seg(c, -22, 0, -46, -10, 'rgba(238,247,243,0.58)', 2);
    seg(c, -22, 0, -46, 10);
    c.fillStyle = '#825232';
    c.beginPath();
    c.moveTo(26, 0);
    c.quadraticCurveTo(6, 10, -22, 6);
    c.lineTo(-22, -6);
    c.quadraticCurveTo(6, -10, 26, 0);
    c.fill();
    poly(c, [[4, -1], [-16, -22], [-12, 2]], P.cream);
  });
}

function drawLighthouse(c, lh, t) {
  pose(c, lh.x, lh.y, 0, lh.scale, () => {
    pose(c, 0, 0, t * 0.85, 1, () => {
      const bm = c.createLinearGradient(0, 0, 280, 0);
      bm.addColorStop(0, 'rgba(250,244,230,0.42)');
      bm.addColorStop(1, 'rgba(250,244,230,0)');
      poly(c, [[0, 0], [280, -48], [280, 48]], bm);
    });
    oval(c, 22, 26, 36, 24, 0.4, 'rgba(36,28,22,0.28)');
    for (const ring of [[32, P.stone, P.brass, 2.2], [23, P.red], [17, P.cream], [11.5, P.red], [7, P.ink], [4.2, '#FFE39A']]) {
      circle(c, 0, 0, ...ring);
    }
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

function drawRoad(c, pts, closed, tr) {
  if (pts.length < 2) return;
  const w = halfW(pts[0], tr) * 2;
  strokeSpan(c, pts, closed, w + 14, P.stoneD);
  strokeSpan(c, pts, closed, w, P.tarmac);
  const groove = pts.map((p) => {
    const sh = Math.max(-w * 0.25, Math.min(w * 0.25, (p.curvature ?? 0) * 14000));
    return { x: p.x + p.nx * sh, y: p.y + p.ny * sh };
  });
  strokeSpan(c, groove, closed, w * 0.42, P.groove);
}

function drawGravel(c, tr) {
  for (const z of tr?.gravelZones || []) {
    const pts = [];
    for (let i = 0; i <= 16; i += 1) {
      const pt = S(tr, z.tStart + ((z.tEnd - z.tStart) * i) / 16);
      const hw = halfW(pt, tr) + (z.width || 60) * 0.55;
      pts.push({ x: pt.x + pt.nx * (z.side || 1) * hw, y: pt.y + pt.ny * (z.side || 1) * hw });
    }
    strokeSpan(c, pts, false, z.width || 60, P.gravel);
  }
}

function drawRails(c, pts, tr, closed, color, lw, offset, filterFn) {
  save(c, () => {
    c.strokeStyle = color;
    c.lineWidth = lw;
    for (let i = 0, lim = closed ? pts.length : pts.length - 1; i < lim; i += 1) {
      const p = pts[i], nx = pts[(i + 1) % pts.length];
      if (filterFn && !filterFn(p)) continue;
      const hw = halfW(p, tr) + offset;
      for (const s of [-1, 1]) seg(c, p.x + p.nx * s * hw, p.y + p.ny * s * hw, nx.x + nx.nx * s * hw, nx.y + nx.ny * s * hw);
    }
  });
}

function drawCurbs(c, tr) {
  save(c, () => {
    c.lineCap = 'butt';
    for (const segList of tr?.curbSegments || []) {
      const pts = segList.points || [];
      for (let i = 0; i < pts.length - 1; i++) seg(c, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, i % 2 === 0 ? P.red : P.cream, 9);
    }
  });
}

function drawBoards(c, tr) {
  save(c, () => {
    const hw = tr.roadHalfWidth || 60;
    for (const z of tr?.brakingZones || []) {
      const zPt = (f) => S(tr, z.tStart + (z.tEnd - z.tStart) * f);
      for (const f of [0.25, 0.55, 0.82]) {
        const pt = zPt(f);
        pose(c, pt.x, pt.y, Math.atan2(pt.ty, pt.tx), 1, () => {
          trace(c, [[-10, -hw * 0.42], [6, 0], [-10, hw * 0.42]], false);
          paint(c, null, 'rgba(250,244,230,0.62)', 3);
        });
      }
      const side = z.side || 1;
      (z.boardMeters || [100, 50]).forEach((m, i) => {
        const pt = zPt(i === 0 ? 0.08 : 0.52);
        const bx = pt.x + pt.nx * side * (hw + 20), by = pt.y + pt.ny * side * (hw + 20);
        rect(c, bx - 12, by - 7, 24, 14, P.cream, P.ink, 1.2);
        text(c, String(m), bx, by + 0.5, 'bold 9px Consolas, monospace', P.ink);
      });
    }
  });
}

function drawStart(c, tr) {
  const o = S(tr, 0);
  if (!o) return;
  const rows = Math.floor((halfW(o, tr) * 2) / 8), y0 = -(rows * 8) / 2;
  pose(c, o.x, o.y, Math.atan2(o.ty, o.tx), 1, () => {
    for (let col = 0; col < 2; col += 1) {
      for (let r = 0; r < rows; r += 1) rect(c, -8 + col * 8, y0 + r * 8, 8, 8, (col + r) % 2 === 0 ? P.cream : P.ink);
    }
  });
}
