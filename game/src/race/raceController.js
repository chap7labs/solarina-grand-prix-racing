/**
 * Solarina Grand Prix (1966) — Race Session Controller
 */

import { CIRCUITS, getCircuitById } from '../tracks/trackRegistry.js';
import { buildTrackGeometry, sampleTrackPoint } from '../tracks/trackGeometry.js';
import { CAR_MODELS, AI_ROSTER, getCarModel, KMH_SCALE } from '../cars/carCatalog.js';
import { createVehicleState, stepVehiclePhysics } from '../physics/vehicleDynamics.js';
import { updateSlipstreamDrafting, resolveVehicleCollisions } from '../physics/slipstream.js';
import { stepRivalDrivers } from '../ai/rivalDriver.js';

const PLAYER_SLOT = 3;
const TOTAL_LAPS = 3;
const ALT_NUMS = [3, 5, 9, 12, 16, 24, 29, 36, 44];
const ALT_COLS = ['#2B7A4B', '#243B5E', '#7A2430', '#B84A2E', '#5C4B8A', '#2F6F7E'];

export function createRaceSession({ circuitId = 'porto-solare', playerCarId = 'aurelia-66', seed = 1 } = {}) {
  const circuit = getCircuitById(circuitId) || CIRCUITS['porto-solare'];
  const tr = buildTrackGeometry(circuit);
  const pMod = getCarModel(playerCarId) || CAR_MODELS[0];
  const rivals = pickRivals(pMod);
  const cars = new Array(6);

  for (let slot = 0, rIdx = 0; slot < 6; slot += 1) {
    const startT = 0.988 - slot * 0.008, lat = slot % 2 === 0 ? -20 : 20, pt = sampleTrackPoint(tr, startT);
    const isP = slot === PLAYER_SLOT, r = isP ? null : rivals[rIdx++];
    const mod = isP ? pMod : getCarModel(r.modelId) || CAR_MODELS[slot % CAR_MODELS.length];
    const src = isP ? pMod : r;
    const c = createVehicleState({
      id: isP ? 'player' : r.id, name: isP ? 'You' : r.name, shortName: isP ? 'YOU' : r.shortName,
      number: src.number, isPlayer: isP, model: mod,
      color: src.color, stripeColor: src.stripeColor || mod.stripeColor,
      x: pt.x + pt.nx * lat, y: pt.y + pt.ny * lat, angle: Math.atan2(pt.ty, pt.tx),
      startT, gridSlot: slot, paceOffset: isP ? 1.0 : r.pace ?? 1.0,
    });
    Object.assign(c, { lateralOffset: lat, layer: pt.layer ?? 0, position: slot + 1 });
    cars[slot] = c;
  }

  const p = cars[PLAYER_SLOT];
  return {
    phase: 'GRID_SELECT', circuitId: circuit.id, playerCarId: pMod.id, seed,
    track: tr, cars, playerCar: p,
    particles: { items: [], max: 450 }, skidmarks: { items: [], max: 900 },
    countdownTimer: 0, litLamps: 0, previewLamps: 0, greenTimer: 0, launchRev: 0.25,
    launchQuality: null, launchBannerTimer: 0, raceTime: 0, totalLaps: TOTAL_LAPS,
    camera: { x: p.x, y: p.y, zoom: 1.0, lookX: 0, lookY: 0 }, audioEvents: [],
  };
}

export function startCountdown(s) {
  if (!s) return s;
  Object.assign(s, { phase: 'COUNTDOWN', countdownTimer: 0, litLamps: 1, greenTimer: 0, launchQuality: null, launchBannerTimer: 0 });
  s.audioEvents.push({ type: 'lamp', index: 1 });
  return s;
}

export function stepRaceSession(s, playerControls, rawDt) {
  const dt = Math.min(Math.max(rawDt || 0, 0), 0.05);
  if (!s || dt <= 0) return s;
  const ctrl = playerControls || { throttle: 0, brake: 0, steer: 0 };

  if (s.phase === 'COUNTDOWN') stepCountdown(s, ctrl, dt);
  else if (s.phase === 'RACING') stepRacing(s, ctrl, dt);
  else if (s.phase === 'FINISHED') {
    stepAll(s, dt, (c, ai) => (c.isPlayer ? { throttle: 0, brake: c.speed > 90 ? 0.3 : 0, steer: 0 } : ai[c.id] || { throttle: 0.15, brake: 0.15, steer: 0 }));
  }

  if (s.phase !== 'GRID_SELECT') stepParticles(s.particles, dt);
  updateCamera(s, dt);
  trim(s.audioEvents, 32);
  return s;
}

export function triggerLaunchBoost(s) {
  if (!s?.playerCar) return null;
  const rev = clamp(s.launchRev ?? 0.25, 0, 1), p = s.playerCar, scale = KMH_SCALE || 0.48;
  const [q, kmh, smoke] = rev >= 0.62 && rev <= 0.86 ? ['PERFECT', 114, 10] : rev > 0.86 ? ['WHEELSPIN', 52, 16] : ['GOOD', 72, 4];

  if (q === 'PERFECT') {
    p.apexSurgeTimer = Math.max(p.apexSurgeTimer || 0, 0.65);
    p.surgeBonusKmh = Math.round((p.model?.maxSpeed || 467) * scale * 0.12);
  } else if (q === 'WHEELSPIN') p.angle += ((s.seed || 1) % 2 === 0 ? 1 : -1) * 0.08;

  setVel(p, kmh, scale);
  p.throttle = 1.0;
  p.topSpeedKmh = Math.max(p.topSpeedKmh || 0, kmh);
  emitLaunch(s, p, smoke, q === 'WHEELSPIN' ? 0.5 : 0.36);

  s.cars.forEach((c, i) => {
    if (!c.isPlayer) setVel(c, 68 + ((hashInt(s.seed + i * 17) % 18) - 8) * 1.4, scale);
  });

  s.launchQuality = q;
  s.launchBannerTimer = 2.0;
  s.audioEvents.push({ type: 'launch', quality: q });
  return q;
}

export function buildClassification(s) {
  if (!s) return { standings: [], playerRow: null, circuitName: '', totalLaps: TOTAL_LAPS };
  const ordered = rankCars(s.cars), lead = ordered[0] || null;
  const estLap = s.cars.find((c) => c.bestLap)?.bestLap || (s.track?.totalLength || 7000) / 380;
  const leadTime = lead?.finished && Number.isFinite(lead.finishTime) ? lead.finishTime : s.raceTime || 0;
  const leadProg = lead?.raceProgress ?? 0;

  const standings = ordered.map((c, idx) => {
    const pos = idx + 1, fin = Boolean(c.finished);
    let totalTime = fin && Number.isFinite(c.finishTime) ? c.finishTime : leadTime + Math.max(0, leadProg - (c.raceProgress ?? 0)) * estLap;
    if (pos === 1 && !fin) totalTime = s.raceTime || 0;
    return {
      pos, id: c.id, name: c.name, shortName: c.shortName, number: c.number,
      carName: c.model?.name || 'Grand Prix', color: c.color, isPlayer: Boolean(c.isPlayer),
      finished: fin, totalTime,
      gapText: pos === 1 ? 'LEADER' : `+${Math.max(0, totalTime - leadTime).toFixed(2)}s`,
      bestLap: c.bestLap ?? null, lapTimes: Array.isArray(c.lapTimes) ? c.lapTimes.slice() : [],
      apexClips: c.apexClips || 0, topSpeedKmh: Math.round(c.topSpeedKmh || 0),
    };
  });

  return {
    standings,
    playerRow: standings.find((r) => r.isPlayer) || standings[0] || null,
    circuitName: s.track?.name || '',
    totalLaps: s.totalLaps || TOTAL_LAPS,
  };
}

// --- Low-level phase steppers & helpers ---

const trim = (arr, max) => { if (arr.length > max) arr.splice(0, arr.length - max); };
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function stepCountdown(s, ctrl, dt) {
  s.countdownTimer += dt;
  const target = Math.min(5, Math.floor(s.countdownTimer / 0.65) + 1);
  while (s.litLamps < target) s.audioEvents.push({ type: 'lamp', index: ++s.litLamps });
  const thr = clamp(ctrl.throttle ?? 0, 0, 1), p = s.playerCar;
  s.launchRev = clamp(s.launchRev + (thr > 0.05 ? 0.9 * thr : -0.68) * dt, 0.18, 1.0);
  p.rpm = s.launchRev;
  p.throttle = thr;
  s.cars.forEach((c, i) => { if (!c.isPlayer) c.rpm = 0.42 + 0.12 * Math.sin(s.countdownTimer * 6 + i * 1.4); });
  if (s.countdownTimer >= 3.25) {
    Object.assign(s, { phase: 'RACING', greenTimer: 1.5 });
    s.audioEvents.push({ type: 'go' });
    triggerLaunchBoost(s);
  }
}

function stepRacing(s, ctrl, dt) {
  s.raceTime += dt;
  s.greenTimer = Math.max(0, s.greenTimer - dt);
  s.launchBannerTimer = Math.max(0, s.launchBannerTimer - dt);
  const p = s.playerCar, prevApex = p.apexClips || 0, prevFin = Boolean(p.finished);

  stepAll(s, dt, (c, ai) => (c.isPlayer ? ctrl : ai[c.id] || c.aiControls || { throttle: 0.7, brake: 0, steer: 0 }));
  if ((p.apexClips || 0) > prevApex) s.audioEvents.push({ type: 'apex' });
  rankCars(s.cars);

  if (!prevFin && p.finished) {
    autoFinishRivals(s);
    s.phase = 'FINISHED';
    s.audioEvents.push({ type: 'finish', pos: p.position });
  }
}

function stepAll(s, dt, getCtrl) {
  const ai = stepRivalDrivers(s.cars, s.track, s.raceTime, dt), racing = s.phase === 'RACING';
  for (const c of s.cars) {
    stepVehiclePhysics(c, getCtrl(c, ai), s.track, dt, s.particles, s.skidmarks);
    if (racing) barrierSpark(c, s.track, s.particles);
  }
  if (racing) updateSlipstreamDrafting(s.cars, s.track, dt, s.particles);
  resolveVehicleCollisions(s.cars, s.particles);
}

function autoFinishRivals(s) {
  const p = s.playerCar, laps = s.totalLaps || TOTAL_LAPS, fin = p.finishTime ?? s.raceTime, avg = p.bestLap || fin / laps;
  for (const c of s.cars) {
    if (c.finished) continue;
    const rem = Math.max(0.01, laps - (c.raceProgress ?? 0));
    const est = fin + Math.max(0.18, (rem * avg) / clamp(c.speed / 380, 0.75, 1.15));
    const last = Math.max(avg * 0.94, est - (c.lapStartTime || 0));
    while ((c.lapTimes?.length || 0) < laps) c.lapTimes.push(c.lapTimes.length === laps - 1 ? last : avg);
    c.bestLap = Math.min(...c.lapTimes);
    c.finishTime = est;
    c.finished = true;
    c.lap = laps;
    c.topSpeedKmh = Math.max(c.topSpeedKmh || 0, 212);
  }
  rankCars(s.cars);
}

function pickRivals(pMod) {
  const nums = new Set([pMod.number]), cols = new Set([String(pMod.color || '').toUpperCase()]);
  return AI_ROSTER.slice(0, 5).map((r, i) => {
    const num = !nums.has(r.number) ? r.number : ALT_NUMS.find((n) => !nums.has(n)) ?? 40 + i;
    const col = !cols.has(String(r.color || '').toUpperCase()) ? r.color : ALT_COLS.find((c) => !cols.has(c.toUpperCase())) ?? '#2B7A4B';
    nums.add(num);
    cols.add(col.toUpperCase());
    return { ...r, number: num, color: col };
  });
}

function setVel(c, kmh, scale) {
  const spd = kmh / scale;
  c.vx = Math.cos(c.angle) * spd;
  c.vy = Math.sin(c.angle) * spd;
  c.speed = spd;
  c.kmh = kmh;
}

function emitLaunch(s, p, smokeCount, skidAlpha) {
  const fx = Math.cos(p.angle), fy = Math.sin(p.angle), rx = -fy, ry = fx;
  const rx0 = p.x - fx * 15, ry0 = p.y - fy * 15, skids = s.skidmarks?.items, layer = p.layer ?? 0;

  if (skids) {
    for (const side of [-7.5, 7.5]) {
      const wx = rx0 + rx * side, wy = ry0 + ry * side;
      skids.push({ x1: wx - fx * 22, y1: wy - fy * 22, x2: wx + fx * 14, y2: wy + fy * 14, alpha: skidAlpha, layer });
    }
    trim(skids, s.skidmarks.max || 900);
  }
  if (s.particles?.items) {
    for (let i = 0; i < smokeCount; i++) {
      const r = 6 + (i % 4) * 2.5, side = i % 2 === 0 ? -7.5 : 7.5, spd = 28 + i * 3, lat = ((i % 5) - 2) * 14;
      pushPt(s.particles, 'smoke', rx0 + rx * side, ry0 + ry * side, -fx * spd + rx * lat, -fy * spd + ry * lat, r, 0.55, 0.78, 0.48, '#faf4e6', layer);
    }
  }
}

function barrierSpark(c, tr, pts) {
  if (!pts?.items || c.speed < 55 || Math.abs(c.lateralOffset || 0) < (tr.roadHalfWidth || 62) + 22) return;
  const sign = c.lateralOffset >= 0 ? 1 : -1;
  c.scrapeTimer = Math.max(c.scrapeTimer || 0, 0.18);
  pushPt(
    pts, 'spark', c.x - Math.sin(c.angle) * sign * 11, c.y + Math.cos(c.angle) * sign * 11,
    -c.vx * 0.25 + (Math.random() - 0.5) * 90, -c.vy * 0.25 + (Math.random() - 0.5) * 90,
    2.5, 0.22, 0.35, 0.95, '#ff9436', c.layer ?? 0
  );
}

function pushPt(pts, type, x, y, vx, vy, r, life, maxLife, alpha, color, layer) {
  pts.items.push({ type, x, y, vx, vy, size: r, radius: r, life, maxLife, alpha, color, layer });
  trim(pts.items, pts.max || 450);
}

function stepParticles(pts, dt) {
  const items = pts?.items;
  if (!items) return;
  let w = 0;
  for (const p of items) {
    p.life -= dt;
    if (p.life <= 0) continue;
    p.x += (p.vx || 0) * dt;
    p.y += (p.vy || 0) * dt;
    if (p.type === 'smoke' || p.type === 'dust' || p.type === 'confetti') {
      const d = Math.exp((p.type === 'confetti' ? -1.5 : -2.8) * dt);
      p.vx *= d;
      p.vy *= d;
      if (p.type !== 'confetti') p.radius = p.size = (p.size || 5) + 7 * dt;
    }
    items[w++] = p;
  }
  items.length = w;
}

function updateCamera(s, dt) {
  const c = s.playerCar, cam = s.camera;
  if (!c || !cam) return;
  const spd = c.speed || 0, cos = Math.cos(c.angle), sin = Math.sin(c.angle), lead = clamp(spd * 0.32, 0, 145) * 0.35;
  const lx = (c.vx || cos * spd) * 0.26 + cos * lead, ly = (c.vy || sin * spd) * 0.26 + sin * lead;
  const b = 1 - Math.exp(-7.2 * dt);
  cam.lookX += (lx - cam.lookX) * b;
  cam.lookY += (ly - cam.lookY) * b;
  cam.x = c.x + cam.lookX;
  cam.y = c.y + cam.lookY;
  cam.zoom += (clamp(1.03 - (c.kmh || 0) / 1450, 0.85, 1.04) - cam.zoom) * (1 - Math.exp(-4.0 * dt));
}

function rankCars(cars) {
  const ord = cars.slice().sort((a, b) => (
    a.finished !== b.finished ? (a.finished ? -1 : 1) : a.finished ? (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity) : (b.raceProgress ?? 0) - (a.raceProgress ?? 0)
  ));
  ord.forEach((c, i) => { c.position = i + 1; });
  return ord;
}

function hashInt(n) {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return Math.abs(x ^ (x >>> 16));
}
