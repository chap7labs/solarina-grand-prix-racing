import {
  getTrackElevationLayer,
  isPointInBrakingZone,
  projectPointToTrack,
  sampleTrackPoint,
} from '../tracks/trackGeometry.js';
import { KMH_SCALE } from '../cars/carCatalog.js';

const ZERO_KEYS = 'vx vy angularVel steerAngle speed kmh throttle brake steerInput frontGripLoad apexSurgeTimer apexSurgeCooldown draftLevel surgeBonusKmh draftBonusKmh slipAngle layer lateralOffset maxCheckpoint lapStartTime apexClips topSpeedKmh scrapeTimer offTrackTimer totalTime'.split(' ');

export function createVehicleState({
  id, name, shortName, number, isPlayer, model, color, stripeColor,
  x, y, angle, startT, gridSlot, paceOffset,
}) {
  const st = {
    id, name, shortName, number, isPlayer: Boolean(isPlayer),
    model, color, stripeColor, gridSlot: gridSlot ?? 0, paceOffset: paceOffset ?? 1,
    x, y, angle, rpm: 0.2, gear: 1, brakingActive: false, draftTargetId: null, draftSourcePos: null,
    surface: 'tarmac', trackT: startT, lap: 1, lapTimes: [], bestLap: null,
    finishTime: null, finished: false, raceProgress: startT - 1,
    lastBrakingZoneId: null, prevRearLeft: null, prevRearRight: null,
  };
  for (const k of ZERO_KEYS) st[k] = 0;
  return st;
}

export function stepVehiclePhysics(c, ctrl, tr, rawDt, pts, skids) {
  const dt = clamp(rawDt || 0, 0, 0.05);
  if (dt <= 0) return c;
  c.totalTime = (c.totalTime || 0) + dt;

  const thr = clamp(ctrl?.throttle ?? 0, 0, 1), brk = clamp(ctrl?.brake ?? 0, 0, 1), str = clamp(ctrl?.steer ?? 0, -1, 1);
  c.throttle = thr;
  c.brake = brk;
  c.steerInput = str;
  c.brakingActive = brk > 0.12;
  c.apexSurgeTimer = Math.max(0, c.apexSurgeTimer - dt);
  c.apexSurgeCooldown = Math.max(0, c.apexSurgeCooldown - dt);
  c.scrapeTimer = Math.max(0, c.scrapeTimer - dt);

  const prevT = c.trackT, spec = resolveSpec(c.model);
  const pace = clamp(c.paceOffset ?? 1, 0.88, 1.12), surge = c.apexSurgeTimer > 0, draft = clamp(c.draftLevel || 0, 0, 1);
  const accelMult = (surge ? 1.18 : 1) * (1 + 0.10 * draft) * pace;
  const topSpd = spec.topSpeed * (surge ? 1.07 : 1) * (1 + 0.11 * draft) * pace;

  const zone = isPointInBrakingZone(tr, prevT);
  if (zone) c.lastBrakingZoneId = zone.id;
  if (c.brakingActive && c.speed > 55) {
    const cap = zone ? 1.0 : Math.max(c.frontGripLoad, 0.45);
    c.frontGripLoad = clamp(c.frontGripLoad + (zone ? 1.85 * brk + 0.35 : 0.72 * brk) * dt, 0, cap);
  } else {
    c.frontGripLoad = Math.max(0, c.frontGripLoad - 0.55 * dt);
  }

  const surf = SURFACES[c.surface] || SURFACES.tarmac;
  const [fx0, fy0, rx0, ry0] = basis(c.angle);
  let vFwd = dot(c.vx, c.vy, fx0, fy0), vLat = dot(c.vx, c.vy, rx0, ry0);

  if (thr > 0.01) vFwd += thr * spec.accel * accelMult * Math.max(0, 1 - Math.pow(clamp(vFwd / topSpd, 0, 1.15) / 1.04, 2)) * dt;
  if (c.brakingActive) {
    if (vFwd > 8) vFwd = Math.max(0, vFwd - brk * spec.brakePower * surf.grip * dt);
    else if (thr < 0.1) vFwd = Math.max(-105, vFwd - brk * 170 * dt);
  }
  vFwd *= Math.exp(-(surf.drag + (thr < 0.05 ? 0.52 : 0.12)) * dt);
  if (vFwd > topSpd) vFwd -= (vFwd - topSpd) * Math.min(1, 2.4 * dt);

  const curv = clamp(estCurv(tr, prevT) * 135, 0, 1);
  let bite = 1.0;
  if (curv > 0.22 && vFwd > 245 && c.frontGripLoad < 0.22 && !c.brakingActive) {
    bite = 1 - 0.36 * curv * clamp((vFwd - 245) / 210, 0, 1) * (1 - c.frontGripLoad / 0.22);
  }

  c.steerAngle = lerp(c.steerAngle, str * 0.56, Math.min(1, 16 * dt));
  const spdScale = clamp(Math.abs(vFwd) / 85, 0, 1) * (1 - 0.16 * clamp(vFwd / spec.topSpeed, 0, 1));
  const tgtYaw = str * spec.turnRate * spdScale * (1 + 0.38 * c.frontGripLoad) * bite * (vFwd >= -5 ? 1 : -0.7);
  c.angularVel = lerp(c.angularVel, tgtYaw, Math.min(1, 14 * dt));
  c.angle = normAng(c.angle + c.angularVel * dt);

  vLat *= Math.exp(-7.8 * spec.grip * surf.grip * (1 + 0.32 * c.frontGripLoad) * bite * dt);
  if (bite < 0.98 && Math.abs(str) > 0.15) vLat -= Math.sign(str) * (1 - bite) * 145 * dt;

  const [fx, fy, rx, ry] = basis(c.angle);
  c.vx = fx * vFwd + rx * vLat;
  c.vy = fy * vFwd + ry * vLat;
  c.x += c.vx * dt;
  c.y += c.vy * dt;

  const proj = projectPointToTrack(tr, c.x, c.y, prevT);
  c.trackT = proj.t;
  c.lateralOffset = proj.lateralOffset;
  c.layer = proj.layer ?? getTrackElevationLayer(tr, proj.t);

  const halfW = tr.roadHalfWidth || 68, absLat = Math.abs(c.lateralOffset), wallLat = halfW + 28;
  if (absLat <= halfW - 4) c.surface = 'tarmac';
  else if (absLat <= halfW + 8) c.surface = 'curb';
  else {
    c.surface = 'gravel';
    c.offTrackTimer += dt;
  }
  if (absLat > wallLat && proj.sample) barrierSlide(c, proj.sample, wallLat, dt, rx, ry, pts);

  c.speed = Math.hypot(c.vx, c.vy);
  c.kmh = c.speed * KMH_SCALE;
  if (c.kmh > c.topSpeedKmh) c.topSpeedKmh = c.kmh;
  c.slipAngle = c.speed > 28 ? Math.atan2(dot(c.vx, c.vy, rx, ry), Math.max(24, Math.abs(dot(c.vx, c.vy, fx, fy)))) : 0;

  updateGearRpm(c, spec.topSpeed);
  updateLaps(c, tr, prevT);
  evaluateApexBonus(c, tr, pts);
  c.surgeBonusKmh = c.apexSurgeTimer > 0
    ? Math.round((c.model?.maxSpeed || spec.topSpeed) * KMH_SCALE * 0.12)
    : 0;
  c.draftBonusKmh = (c.draftLevel || 0) > 0.15
    ? Math.round(c.draftLevel * 21)
    : 0;
  emitSurfaceParticles(c, tr, dt, pts, skids);
  return c;
}

export function evaluateApexBonus(c, tr, pts) {
  if (c.frontGripLoad < 0.28 || c.apexSurgeCooldown > 0) return false;
  const zones = tr?.brakingZones;
  if (!Array.isArray(zones) || !zones.length) return false;

  const thresh = (tr.roadHalfWidth || 68) * 0.25;
  for (const z of zones) {
    if (wrappedDist(c.trackT, z.apexT) <= 0.032 && c.lateralOffset * z.side > thresh) {
      c.apexSurgeTimer = 1.6;
      c.apexSurgeCooldown = 3.0;
      c.surgeBonusKmh = Math.round((c.model?.maxSpeed || 467) * KMH_SCALE * 0.12);
      c.apexClips += 1;
      const [fx, fy] = basis(c.angle);
      sparks(pts, c.x - fx * 17, c.y - fy * 17, -fx * 110, -fy * 110, 10, c.layer, '#ffe37a', '#f2a922');
      return true;
    }
  }
  return false;
}

export function emitSurfaceParticles(c, tr, dt, pts, skids) {
  const [fx, fy, rx, ry] = basis(c.angle);
  const rearX = c.x - fx * 14, rearY = c.y - fy * 14;
  const rL = { x: rearX - rx * 7.5, y: rearY - ry * 7.5 };
  const rR = { x: rearX + rx * 7.5, y: rearY + ry * 7.5 };

  const drift = Math.abs(c.slipAngle) > 0.18 && c.speed > 75;
  const heavy = c.brakingActive && c.speed > 145;
  const launch = c.throttle > 0.85 && c.speed > 18 && c.speed < 110;
  const laying = (drift || heavy || launch) && c.surface !== 'gravel';

  if (laying && skids && Array.isArray(skids.items)) {
    const maxM = skids.max || 900;
    const alpha = clamp(0.18 + Math.abs(c.slipAngle) * 0.55 + (heavy ? 0.2 : 0), 0.18, 0.52);
    if (c.prevRearLeft && c.prevRearRight && Math.hypot(rL.x - c.prevRearLeft.x, rL.y - c.prevRearLeft.y) < 48) {
      for (const [p, cur] of [[c.prevRearLeft, rL], [c.prevRearRight, rR]]) {
        skids.items.push({ x1: p.x, y1: p.y, x2: cur.x, y2: cur.y, alpha, layer: c.layer });
      }
      if (skids.items.length > maxM) skids.items.splice(0, skids.items.length - maxM);
    }
    c.prevRearLeft = rL;
    c.prevRearRight = rR;
    if (pts && (drift || launch || (heavy && Math.random() < 0.55))) {
      plume(pts, c, Math.random() < 0.5 ? rL : rR, 'smoke', '#faf4e6', 5, 26, 0.42, 0.42);
    }
  } else {
    c.prevRearLeft = null;
    c.prevRearRight = null;
  }

  if (c.surface === 'gravel' && c.speed > 45 && pts) {
    const n = dt > 0.01 ? 2 : 1;
    for (let i = 0; i < n; i += 1) {
      plume(pts, c, i % 2 === 0 ? rL : rR, 'dust', Math.random() < 0.5 ? '#d4962a' : '#b87d28', 4, 42, 0.45, 0.62);
    }
  }
}

// --- Low-level helpers ---

const SURFACES = {
  tarmac: { grip: 1.0, drag: 0.16 },
  curb: { grip: 0.94, drag: 0.34 },
  gravel: { grip: 0.58, drag: 2.15 },
};

const rnd = Math.random;
const dot = (ax, ay, bx, by) => ax * bx + ay * by;
const basis = (a) => { const fx = Math.cos(a), fy = Math.sin(a); return [fx, fy, -fy, fx]; };
const jitter = (s) => (rnd() - 0.5) * s;
const wrapT = (t) => ((t % 1) + 1) % 1;
const normAng = (r) => Math.atan2(Math.sin(r), Math.cos(r));
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const wrappedDist = (a, b) => { const d = Math.abs(wrapT(a) - wrapT(b)); return Math.min(d, 1 - d); };

function resolveSpec(model) {
  const m = model || {};
  const stat = (v, b, t) => (v < t ? b * v : v);
  const top = m.topSpeed ?? m.maxSpeed ?? (m.topSpeedKmh ? m.topSpeedKmh / KMH_SCALE : 465);
  return {
    topSpeed: stat(top, 465, 10),
    accel: stat(m.accel ?? m.acceleration ?? 315, 315, 10),
    brakePower: stat(m.brakePower ?? m.braking ?? 520, 520, 10),
    turnRate: stat(m.turnRate ?? m.handling ?? 2.85, 2.85, 1.5),
    grip: m.grip ?? m.lateralGrip ?? 1.0,
  };
}

function barrierSlide(c, s, wallLat, dt, rx, ry, pts) {
  const sign = c.lateralOffset >= 0 ? 1 : -1;
  const nx = s.nx ?? 0, ny = s.ny ?? 1, tx = s.tx ?? -ny, ty = s.ty ?? nx;
  const excess = Math.abs(c.lateralOffset) - wallLat;
  c.x -= nx * sign * excess;
  c.y -= ny * sign * excess;
  c.lateralOffset = sign * wallLat;
  if (dot(c.vx, c.vy, nx, ny) * sign > 0) {
    const vt = dot(c.vx, c.vy, tx, ty) * 0.89;
    c.vx = tx * vt - nx * sign * 18;
    c.vy = ty * vt - ny * sign * 18;
  }
  c.angle = normAng(c.angle + normAng(Math.atan2(ty, tx) - c.angle) * Math.min(1, 5.5 * dt));
  c.scrapeTimer = 0.22;
  if (c.speed > 55) {
    sparks(pts, c.x + rx * sign * 11, c.y + ry * sign * 11, -c.vx * 0.25, -c.vy * 0.25, 3, c.layer, '#fff3c4', '#ff7b29');
  }
}

function estCurv(tr, t) {
  const s0 = sampleTrackPoint(tr, t);
  if (s0 && typeof s0.curvature === 'number') return Math.abs(s0.curvature);
  const s1 = sampleTrackPoint(tr, wrapT(t + 0.015));
  if (!s0 || !s1) return 0;
  return Math.abs(normAng(Math.atan2(s1.ty ?? 0, s1.tx ?? 1) - Math.atan2(s0.ty ?? 0, s0.tx ?? 1))) * 0.25;
}

function updateGearRpm(c, baseTop) {
  const ratio = clamp(c.speed / Math.max(100, baseTop), 0, 1.2), bands = [0, 0.21, 0.42, 0.64, 0.85, 1.25];
  let g = 1;
  for (let i = 1; i < 5; i++) if (ratio >= bands[i]) g = i + 1;
  const inBand = clamp((ratio - bands[g - 1]) / Math.max(0.05, bands[g] - bands[g - 1]), 0, 1);
  c.gear = g;
  c.rpm = clamp(0.24 + inBand * 0.72 + (c.throttle > 0.6 && c.speed < 45 ? 0.18 : 0), 0.2, 0.99);
}

function updateLaps(c, tr, prevT) {
  const t = c.trackT, cp = c.maxCheckpoint;
  if (cp < 3 && t >= 0.25 * (cp + 1) && (cp === 2 || t < 0.55 + cp * 0.25)) {
    c.maxCheckpoint = cp + 1;
  } else if (cp === 3 && prevT > 0.75 && t < 0.25) {
    const now = c.totalTime || 0, lapT = Math.max(0.1, now - (c.lapStartTime || 0));
    c.lapTimes.push(lapT);
    c.bestLap = c.bestLap === null ? lapT : Math.min(c.bestLap, lapT);
    c.lapStartTime = now;
    c.maxCheckpoint = 0;
    if (c.lap >= (tr.laps || 3) && !c.finished) {
      c.finished = true;
      c.finishTime = now;
    }
    c.lap += 1;
  }
  c.raceProgress = (c.lap === 1 && c.maxCheckpoint === 0 && t > 0.75) ? t - 1 : (c.lap - 1) + t;
}

function plume(pts, c, w, type, col, sz, spr, life, alpha) {
  pushPt(
    pts, type, w.x + jitter(5), w.y + jitter(5),
    -c.vx * 0.15 + jitter(spr), -c.vy * 0.15 + jitter(spr),
    sz + rnd() * 5, life + rnd() * 0.28, life + 0.3, alpha, col, c.layer
  );
}

function sparks(pts, x, y, bvx, bvy, count, layer, colA, colB) {
  if (!pts) return;
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2, spd = 45 + rnd() * 115;
    pushPt(
      pts, 'spark', x + jitter(4), y + jitter(4),
      bvx + Math.cos(a) * spd, bvy + Math.sin(a) * spd,
      2.2 + rnd() * 2.2, 0.18 + rnd() * 0.22, 0.4, 0.95, i % 2 === 0 ? colA : colB, layer
    );
  }
}

function pushPt(pts, type, x, y, vx, vy, r, life, maxLife, alpha, color, layer) {
  const p = { type, x, y, vx, vy, size: r, radius: r, life, maxLife, alpha, color, layer };
  if (typeof pts.spawn === 'function') return pts.spawn(p);
  if (typeof pts.emit === 'function') return pts.emit(p);
  const list = Array.isArray(pts.items) ? pts.items : Array.isArray(pts) ? pts : null;
  if (!list) return;
  list.push(p);
  const cap = pts.max || 500;
  if (list.length > cap) list.splice(0, list.length - cap);
}
