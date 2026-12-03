/**
 * Solarina Grand Prix (1966) — Deterministic Freeze-Frame Shot Scenarios
 */

import { sampleTrackPoint } from '../tracks/trackGeometry.js';
import { getCarModel, KMH_SCALE } from '../cars/carCatalog.js';
import { createRaceSession } from './raceController.js';

export const SHOT_NAMES = ['apex-drift', 'grid-start', 'cliff-overtake', 'finish-debrief'];

export function parseShotParams(search) {
  const p = new URLSearchParams(search || '');
  const raw = p.get('shot');
  const shotName = SHOT_NAMES.includes(raw) ? raw : null;
  const n = Number.parseInt(p.get('seed') || '1', 10);
  return { shotName, seed: Number.isFinite(n) && n > 0 ? n : 1, isShotMode: Boolean(shotName) };
}

export function buildShotScenario(shotName, seed = 1) {
  return (BUILDERS[shotName] || buildApexDrift)(seed);
}

// --- Deterministic scenario builders ---

const S = sampleTrackPoint;
const BUILDERS = {
  'grid-start': buildGridStart,
  'cliff-overtake': buildCliffOvertake,
  'finish-debrief': buildFinishDebrief,
  'apex-drift': buildApexDrift,
};

function buildApexDrift(seed) {
  const s = initShot('porto-solare', 'aurelia-66', seed, 'RACING', 'apex-drift', 51.64);
  const { track: tr, playerCar: p, cars } = s;
  const side = S(tr, 0.146).curvature >= 0 ? 1 : -1;
  const rh = tr.roadHalfWidth || 62;
  const riv = cars.filter((c) => !c.isPlayer);
  const scraper = riv.find((r) => r.number === 18) || riv[0];
  const others = riv.filter((r) => r !== scraper);

  place(p, tr, 0.146, side * (rh - 16), 176, 3, 0.84, 2, 2, {
    yawOffset: side * 0.26, lapTimes: [37.42], topSpeedKmh: 218, apexClips: 4,
    apexSurgeTimer: 1.25, frontGripLoad: 0.78, slipAngle: side * 0.26,
    steerAngle: -side * 0.34, throttle: 0.92, surface: 'curb',
  });
  if (others[0]) {
    place(others[0], tr, 0.160, side * 12, 184, 4, 0.82, 2, 1, {
      yawOffset: side * 0.08, lapTimes: [37.18], topSpeedKmh: 221,
    });
  }
  place(scraper, tr, 0.139, -side * (rh + 11), 168, 3, 0.81, 2, 3, {
    yawOffset: -side * 0.14, lapTimes: [37.65], topSpeedKmh: 215, scrapeTimer: 0.28,
  });
  const pack = [[0.128, side * 18, 172, 4], [0.119, -side * 18, 175, 5], [0.108, side * 8, 178, 6]];
  for (let i = 0; i < pack.length && i + 1 < others.length; i += 1) {
    const [t, lat, kmh, pos] = pack[i];
    place(others[i + 1], tr, t, lat, kmh, 3, 0.79, 2, pos, {
      yawOffset: side * 0.1, lapTimes: [37.9 + i * 0.25], topSpeedKmh: 212,
    });
  }

  skids(s.skidmarks, tr, 0.118, 0.146, side * (rh - 16), 28, 0.48);
  smoke(s.particles, p, 24);
  sparks(s.particles, scraper, -side, 20);
  setCam(s, tr, 0.132, -55, -35, 0.94);
  return s;
}

function buildGridStart(seed) {
  const s = initShot('porto-solare', 'aurelia-66', seed, 'COUNTDOWN', 'grid-start', 0, {
    showSelectorInShot: true, litLamps: 4, countdownTimer: 2.35, launchRev: 0.74,
  });
  Object.assign(s.playerCar, { rpm: 0.74, throttle: 0.76, gear: 1, kmh: 0 });
  const pt = S(s.track, 0.976);
  s.camera = { x: pt.x + pt.tx * 24, y: pt.y + pt.ty * 24, zoom: 0.96, lookX: 24, lookY: 0 };
  return s;
}

function buildCliffOvertake(seed) {
  const s = initShot('faro-doppio', 'veloce-275', seed, 'RACING', 'cliff-overtake', 56.42);
  const { track: tr, playerCar: p, cars } = s;
  const riv = cars.filter((c) => !c.isPlayer);
  const mistral = getCarModel('mistral-v12');
  const lead = riv[0];

  if (lead && mistral) {
    Object.assign(lead, {
      model: mistral, number: mistral.number, color: mistral.color,
      stripeColor: mistral.stripeColor, name: 'G. Mistral', shortName: 'MIS',
    });
  }
  place(p, tr, 0.236, -20, 234, 5, 0.91, 2, 2, {
    yawOffset: -0.04, draftLevel: 0.92, draftTargetId: lead?.id || null,
    lapTimes: [39.18], topSpeedKmh: 238, apexClips: 5, throttle: 1.0,
  });
  if (lead) {
    place(lead, tr, 0.252, 18, 221, 5, 0.87, 2, 1, {
      yawOffset: 0.02, lapTimes: [39.32], topSpeedKmh: 235, throttle: 0.98,
    });
    draft(s.particles, p, lead, 16);
  }
  const extraSpecs = [
    [0.341, -16, 164, 3, 0.68, 1, 5, { brakingActive: true, brake: 0.9, frontGripLoad: 0.82 }],
    [0.348, 14, 158, 3, 0.64, 1, 6, { brakingActive: true, brake: 0.86, frontGripLoad: 0.76 }],
    [0.214, 14, 215, 5, 0.85, 2, 3, { lapTimes: [39.75] }],
    [0.775, 0, 216, 4, 0.85, 1, 4],
  ];
  for (let i = 0; i < extraSpecs.length && i + 1 < riv.length; i += 1) {
    place(riv[i + 1], tr, ...extraSpecs[i]);
  }
  setCam(s, tr, 0.250, -190, -10, 0.80);
  return s;
}

function buildFinishDebrief(seed) {
  const s = initShot('capo-vento', 'mistral-v12', seed, 'FINISHED', 'finish-debrief', 111.45);
  const { track: tr, playerCar: p, cars } = s;
  const riv = cars.filter((c) => !c.isPlayer);

  place(p, tr, 0.008, -8, 242, 5, 0.88, 3, 1, {
    lapTimes: [38.42, 36.84, 36.19], topSpeedKmh: 252, apexClips: 9,
    finished: true, finishTime: 111.45, raceProgress: 3.008, throttle: 1.0,
  });
  const finishes = [
    [0.996, 18, 112.29, [38.65, 37.12, 36.52], 246, 8, 2],
    [0.985, -20, 113.37, [38.94, 37.45, 36.98], 243, 7, 3],
    [0.973, 16, 114.60, [39.35, 37.88, 37.37], 239, 6, 4],
    [0.959, -14, 116.23, [39.88, 38.41, 37.94], 234, 5, 5],
    [0.944, 20, 117.86, [40.42, 38.92, 38.52], 229, 4, 6],
  ];
  for (let i = 0; i < riv.length && i < finishes.length; i += 1) {
    const [t, lat, finishTime, lapTimes, topSpeedKmh, apexClips, pos] = finishes[i];
    place(riv[i], tr, t, lat, 226 - i * 4, 5, 0.84, 3, pos, {
      lapTimes, topSpeedKmh, apexClips, finished: true, finishTime, raceProgress: 2 + t,
    });
  }

  skids(s.skidmarks, tr, 0.986, 1.008, -8, 22, 0.42);
  confetti(s.particles, tr, 0.004, 48);
  const finishPt = S(tr, 0.002);
  s.camera = { x: p.x + 260, y: finishPt.y, zoom: 0.88, lookX: 260, lookY: 0 };
  return s;
}

// --- Low-level placement & freeze-frame particle helpers ---

function initShot(circuitId, playerCarId, seed, phase, shotName, raceTime = 0, extra = {}) {
  return Object.assign(createRaceSession({ circuitId, playerCarId, seed }), {
    phase, isShotMode: true, shotName, raceTime, ...extra,
  });
}

function setCam(s, tr, t, dx, dy, zoom) {
  const pt = S(tr, t);
  s.camera = { x: pt.x + dx, y: pt.y + dy, zoom, lookX: dx, lookY: dy };
}

function place(c, tr, t, lat, kmh, gear, rpm, lap, pos, extra = {}) {
  const { yawOffset = 0, lapTimes, ...rest } = extra;
  const tw = ((t % 1) + 1) % 1, pt = S(tr, tw), ang = Math.atan2(pt.ty, pt.tx);
  const spd = kmh / (KMH_SCALE || 0.48), laps = lapTimes ? lapTimes.slice() : [];
  Object.assign(c, {
    x: pt.x + pt.nx * lat, y: pt.y + pt.ny * lat, angle: ang + yawOffset,
    vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, speed: spd, kmh,
    gear, rpm, lap, position: pos, trackT: tw, lateralOffset: lat, layer: pt.layer ?? 0,
    maxCheckpoint: tw >= 0.75 ? 3 : tw >= 0.5 ? 2 : tw >= 0.25 ? 1 : 0,
    lapTimes: laps, bestLap: rest.bestLap ?? (laps.length ? Math.min(...laps) : null),
    topSpeedKmh: kmh, throttle: 0.85, raceProgress: lap - 1 + tw, ...rest,
  });
}

function skids(sk, tr, t0, t1, lat, steps, alpha) {
  if (!sk?.items) return;
  let prevL = null, prevR = null;
  for (let i = 0; i <= steps; i += 1) {
    const pt = S(tr, t0 + ((t1 - t0) * i) / steps), cx = pt.x + pt.nx * lat, cy = pt.y + pt.ny * lat;
    const l = { x: cx - pt.nx * 7.5, y: cy - pt.ny * 7.5 }, r = { x: cx + pt.nx * 7.5, y: cy + pt.ny * 7.5 };
    if (prevL && prevR) {
      const layer = pt.layer ?? 0;
      sk.items.push(
        { x1: prevL.x, y1: prevL.y, x2: l.x, y2: l.y, alpha, layer },
        { x1: prevR.x, y1: prevR.y, x2: r.x, y2: r.y, alpha, layer }
      );
    }
    prevL = l;
    prevR = r;
  }
}

function smoke(pts, c, count) {
  carPts(pts, c, count, (i, fx, fy, rx, ry) => {
    const sh = (i % 2 === 0 ? -7.5 : 7.5) + ((i % 5) - 2) * 3.2, d = 12 + i * 5.2;
    return [
      'smoke', c.x - fx * d + rx * sh, c.y - fy * d + ry * sh,
      -fx * 22, -fy * 22, 6.5 + (i % 5) * 2.2, 0.45, 0.7, Math.max(0.18, 0.54 - i * 0.018), '#faf4e6',
    ];
  });
}

function sparks(pts, c, side, count) {
  carPts(pts, c, count, (i, fx, fy, rx, ry) => {
    const sp = ((i % 7) - 3) * 6;
    return [
      'spark', c.x + rx * (side * 12 + sp * 0.4) - fx * i * 2.5, c.y + ry * (side * 12 + sp * 0.4) - fy * i * 2.5,
      -fx * 110 + rx * sp * 8, -fy * 110 + ry * sp * 8,
      2.6 + (i % 3) * 0.9, 0.28, 0.36, 0.95, i % 2 === 0 ? '#fff3c4' : '#ff7b29',
    ];
  });
}

function draft(pts, fol, lead, count) {
  carPts(pts, fol, count, (i, fx, fy, rx, ry) => {
    const u = (i + 0.5) / count, lane = ((i % 3) - 1) * 9;
    return [
      'draft', fol.x + (lead.x - fol.x) * u + rx * lane, fol.y + (lead.y - fol.y) * u + ry * lane,
      -fx * 140, -fy * 140, 2.8, 0.28, 0.36, 0.52, '#e6f7fa',
    ];
  });
}

function confetti(pts, tr, centerT, count) {
  const pal = ['#C93424', '#22689B', '#D4962A', '#FAF4E6', '#2B7A4B'], pt = S(tr, centerT);
  pushPts(pts, count, pt.layer ?? 0, (i) => {
    const along = (((i * 29) % 100) - 50) * 2.1, across = (((i * 47) % 100) - 50) * 1.45;
    return [
      'confetti', pt.x + pt.tx * along + pt.nx * across, pt.y + pt.ty * along + pt.ny * across,
      pt.nx * (((i % 5) - 2) * 18), pt.ny * (((i % 7) - 3) * 12),
      3.4 + (i % 3) * 1.1, 1.4, 1.8, 0.92, pal[i % pal.length],
    ];
  });
}

function carPts(pts, c, count, buildFn) {
  const fx = Math.cos(c.angle), fy = Math.sin(c.angle);
  pushPts(pts, count, c.layer ?? 0, (i) => buildFn(i, fx, fy, -fy, fx));
}

function pushPts(pts, count, layer, buildFn) {
  if (!pts?.items) return;
  for (let i = 0; i < count; i += 1) {
    const [type, x, y, vx, vy, radius, life, maxLife, alpha, color] = buildFn(i);
    pts.items.push({ type, x, y, vx, vy, size: radius, radius, life, maxLife, alpha, color, layer });
  }
}
