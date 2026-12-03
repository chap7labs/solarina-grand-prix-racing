import { CIRCUIT_ORDER } from './tracks/trackRegistry.js';
import { sampleTrackPoint } from './tracks/trackGeometry.js';
import { getCarModel, KMH_SCALE } from './cars/carCatalog.js';
import { createRaceSession, startCountdown, stepRaceSession } from './race/raceController.js';
import { createAudioEngine, updateAudioTelemetry, toggleMute } from './audio/engineAudio.js';
import { createInputController, sampleDriverControls, destroyInputController } from './input/controls.js';
import {
  renderCoastalScenery,
  renderCircuitRoad,
  renderStartFinishGantry,
  renderOverpassDeck,
} from './render/sceneryRenderer.js';
import {
  renderSkidmarks,
  renderAllVehicles,
  renderActionEffects,
} from './render/carRenderer.js';
import { renderTelemetryHud } from './hud/telemetryHud.js';
import { syncOverlayState } from './hud/overlayViews.js';

const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.25;

const rt = {
  canvas: null, ctx: null, overlayEl: null, session: null, audio: null, input: null,
  rafId: 0, acc: 0, lastNow: 0, viewW: 1280, viewH: 720, dpr: 1,
  circuitId: 'porto-solare', playerCarId: 'aurelia-66', seed: 1,
};

export function initSolarinaGame() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  const canvas = document.getElementById('raceCanvas');
  const overlayEl = document.getElementById('uiOverlay');
  if (!canvas || !overlayEl) return null;

  rt.canvas = canvas;
  rt.ctx = canvas.getContext('2d');
  rt.overlayEl = overlayEl;
  rt.audio = createAudioEngine();

  resizeViewport();
  window.addEventListener('resize', () => {
    resizeViewport();
    if (rt.session) renderFrame(rt.session);
  });

  if (rt.input) destroyInputController(rt.input);
  rt.input = createInputController(canvas, {
    onRestart: handleRematch,
    onMute: handleToggleMute,
    onStart: handleStartKey,
  });

  if (!applyHashPreset(window.location.hash)) {
    rt.session = createRaceSession({ circuitId: rt.circuitId, playerCarId: rt.playerCarId, seed: rt.seed });
    paintCurrentState();
    startRaceLoop();
  }
  window.addEventListener('hashchange', () => applyHashPreset(window.location.hash));
  return rt.session;
}

export function startRaceLoop() {
  if (rt.rafId) cancelAnimationFrame(rt.rafId);
  rt.acc = 0;
  rt.lastNow = performance.now();

  const tick = (now) => {
    rt.rafId = requestAnimationFrame(tick);
    rt.acc += Math.min((now - rt.lastNow) / 1000, MAX_FRAME_DT);
    rt.lastNow = now;
    if (!rt.session) return;

    while (rt.acc >= FIXED_DT) {
      const ctrl = sampleDriverControls(rt.input, rt.session.playerCar, rt.session.camera, rt.canvas);
      if (ctrl.restartPressed) handleRematch();
      if (ctrl.mutePressed) handleToggleMute();
      if (ctrl.startPressed) handleStartKey();
      stepRaceSession(rt.session, ctrl, FIXED_DT);
      rt.acc -= FIXED_DT;
    }

    rt.session.muted = Boolean(rt.audio?.muted);
    updateAudioTelemetry(rt.audio, rt.session);
    paintCurrentState();
  };

  rt.rafId = requestAnimationFrame(tick);
}

export function selectCircuit(id) {
  return updateSelection('circuitId', id);
}

export function selectCar(id) {
  return updateSelection('playerCarId', id);
}

// ---------------- Internal orchestration & rendering helpers ----------------

function updateSelection(key, val) {
  if (!val) return rt.session;
  rt[key] = val;
  if (rt.session?.phase === 'GRID_SELECT' || rt.session?.phase === 'FINISHED') resetRace(false);
  return rt.session;
}

function paintCurrentState() {
  syncOverlayState(rt.overlayEl, rt.session, {
    onSelectCircuit: selectCircuit,
    onSelectCar: selectCar,
    onStartRace: launchRaceCountdown,
    onRematch: handleRematch,
    onNextCircuit: handleNextCircuit,
    onGarage: () => resetRace(false),
  });
  renderFrame(rt.session);
  exposeDebugState();
  if (typeof document !== 'undefined' && document.body) document.body.dataset.ready = '1';
}

function renderFrame(session) {
  const ctx = rt.ctx;
  if (!ctx || !session?.track) return;

  const { viewW, viewH, dpr } = rt;
  const track = session.track;
  const cam = session.camera || { x: session.playerCar?.x || 0, y: session.playerCar?.y || 0, zoom: 1 };
  const zoom = cam.zoom || 1;
  const camY = session.phase === 'GRID_SELECT' ? cam.y + 72 : cam.y;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, viewW, viewH);

  ctx.save();
  ctx.translate(viewW * 0.5, viewH * 0.5);
  ctx.scale(zoom, zoom);
  ctx.translate(-cam.x, -camY);

  const timeSec = session.raceTime || session.countdownTimer || 0;
  const atmo = track.atmosphere || 'daylight';
  renderCoastalScenery(ctx, track, timeSec);
  renderCircuitRoad(ctx, track);
  renderSkidmarks(ctx, session.skidmarks, -Infinity, 0);
  renderAllVehicles(ctx, session.cars, -Infinity, 0, atmo);
  renderOverpassDeck(ctx, track, session);
  renderSkidmarks(ctx, session.skidmarks, 1, Infinity);
  renderAllVehicles(ctx, session.cars, 1, Infinity, atmo);
  renderStartFinishGantry(ctx, track, session);
  renderActionEffects(ctx, session.particles, session.cars, session);

  ctx.restore();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderTelemetryHud(ctx, session, viewW, viewH);
  ctx.restore();
}

function launchRaceCountdown() {
  if (rt.session?.phase !== 'GRID_SELECT') return;
  rt.session.previewLamps = 0;
  startCountdown(rt.session);
  updateAudioTelemetry(rt.audio, rt.session);
  paintCurrentState();
  if (!rt.rafId) startRaceLoop();
}

function handleStartKey() {
  if (rt.session?.phase === 'GRID_SELECT') launchRaceCountdown();
  else if (rt.session?.phase === 'FINISHED') handleRematch();
}

function handleRematch() {
  if (rt.session) resetRace(true);
}

function handleNextCircuit() {
  rt.circuitId = CIRCUIT_ORDER[(CIRCUIT_ORDER.indexOf(rt.circuitId) + 1) % CIRCUIT_ORDER.length];
  resetRace(true);
}

function resetRace(withCountdown) {
  rt.session = createRaceSession({ circuitId: rt.circuitId, playerCarId: rt.playerCarId, seed: rt.seed });
  if (withCountdown) startCountdown(rt.session);
  paintCurrentState();
  if (!rt.rafId) startRaceLoop();
}

function handleToggleMute() {
  if (!rt.audio) return;
  const muted = toggleMute(rt.audio);
  if (rt.session) rt.session.muted = muted;
}

function resizeViewport() {
  if (!rt.canvas) return;
  const rect = rt.canvas.getBoundingClientRect();
  const w = Math.max(320, Math.round(rect.width || window.innerWidth || 1280));
  const h = Math.max(240, Math.round(rect.height || window.innerHeight || 720));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  rt.viewW = w;
  rt.viewH = h;
  rt.dpr = dpr;
  rt.canvas.width = Math.round(w * dpr);
  rt.canvas.height = Math.round(h * dpr);
}

function exposeDebugState() {
  if (typeof window === 'undefined' || !rt.session) return;
  const s = rt.session, p = s.playerCar;
  window.__SOLARINA_STATE = {
    phase: s.phase, circuitId: s.circuitId, playerCarId: s.playerCarId, raceTime: s.raceTime,
    litLamps: s.litLamps || s.previewLamps || 0, playerPos: p?.position ?? 1,
    playerLap: p?.lap ?? 1, playerKmh: Math.round(p?.kmh ?? 0), muted: Boolean(s.muted),
  };
}

// ---------------- Hash preset views (#1..#4) ----------------

function applyHashPreset(hash) {
  const fn = PRESETS[String(hash || '').trim()];
  if (!fn) return false;
  if (rt.rafId) {
    cancelAnimationFrame(rt.rafId);
    rt.rafId = 0;
  }
  const s = fn();
  rt.session = s;
  rt.circuitId = s.circuitId;
  rt.playerCarId = s.playerCarId;
  paintCurrentState();
  return true;
}

const PRESETS = { '#1': buildCoverPreset, '#2': buildGridPreset, '#3': buildTwilightPreset, '#4': buildDebriefPreset };

function buildCoverPreset() {
  const s = initPreset('porto-solare', 'aurelia-66', 'RACING', 51.64), { track: tr, playerCar: p, cars } = s;
  const side = sampleTrackPoint(tr, 0.146).curvature >= 0 ? 1 : -1, rh = tr.roadHalfWidth || 62;
  const riv = cars.filter((c) => !c.isPlayer), scraper = riv.find((r) => r.number === 18) || riv[0], others = riv.filter((r) => r !== scraper);
  placeCar(p, tr, 0.146, side * (rh - 16), 176, 3, 0.84, 2, 2, {
    yawOffset: side * 0.26, lapTimes: [37.42], topSpeedKmh: 218, apexClips: 4,
    apexSurgeTimer: 1.25, surgeBonusKmh: 28, frontGripLoad: 0.78, slipAngle: side * 0.26,
    steerAngle: -side * 0.34, throttle: 0.92, surface: 'curb',
  });
  if (others[0]) placeCar(others[0], tr, 0.16, side * 12, 184, 4, 0.82, 2, 1, { yawOffset: side * 0.08 });
  placeCar(scraper, tr, 0.139, -side * (rh + 11), 168, 3, 0.81, 2, 3, { yawOffset: -side * 0.14, scrapeTimer: 0.28 });
  [[0.128, side * 18, 172, 4], [0.119, -side * 18, 175, 5], [0.108, side * 8, 178, 6]].forEach((r, i) => {
    if (others[i + 1]) placeCar(others[i + 1], tr, r[0], r[1], r[2], 3, 0.79, 2, r[3], { yawOffset: side * 0.1 });
  });
  addSkids(s.skidmarks, tr, 0.118, 0.146, side * (rh - 16), 28, 0.48);
  const pFx = Math.cos(p.angle), pFy = Math.sin(p.angle);
  for (let i = 0; i < 24; i += 1) {
    const sh = (i % 2 === 0 ? -7.5 : 7.5) + ((i % 5) - 2) * 3.2, d = 12 + i * 5.2;
    pushPt(s.particles, 'smoke', p.x - pFx * d - pFy * sh, p.y - pFy * d + pFx * sh, -pFx * 22, -pFy * 22, 6.5 + (i % 5) * 2.2, Math.max(0.18, 0.54 - i * 0.018), '#faf4e6', p.layer);
  }
  const sFx = Math.cos(scraper.angle), sFy = Math.sin(scraper.angle);
  for (let i = 0; i < 20; i += 1) {
    const sp = ((i % 7) - 3) * 6, lat = -side * 12 + sp * 0.4;
    pushPt(s.particles, 'spark', scraper.x - sFy * lat - sFx * i * 2.5, scraper.y + sFx * lat - sFy * i * 2.5, -sFx * 110 - sFy * sp * 8, -sFy * 110 + sFx * sp * 8, 2.6 + (i % 3) * 0.9, 0.95, i % 2 === 0 ? '#fff3c4' : '#ff7b29', scraper.layer);
  }
  return setCam(s, tr, 0.132, -55, -35, 0.94);
}

function buildGridPreset() {
  const s = initPreset('porto-solare', 'aurelia-66', 'GRID_SELECT', 0);
  s.previewLamps = 4;
  s.launchRev = 0.74;
  Object.assign(s.playerCar, { rpm: 0.74, throttle: 0.76, gear: 1, kmh: 0 });
  const pt = sampleTrackPoint(s.track, 0.976);
  s.camera = { x: pt.x + pt.tx * 24, y: pt.y + pt.ty * 24, zoom: 0.96, lookX: 24, lookY: 0 };
  return s;
}

function buildTwilightPreset() {
  const s = initPreset('faro-doppio', 'veloce-275', 'RACING', 56.42), { track: tr, playerCar: p, cars } = s;
  const riv = cars.filter((c) => !c.isPlayer), mistral = getCarModel('mistral-v12'), lead = riv[0];
  if (lead && mistral) {
    Object.assign(lead, { model: mistral, number: mistral.number, color: mistral.color, stripeColor: mistral.stripeColor, name: 'G. Mistral', shortName: 'MIS' });
    placeCar(lead, tr, 0.254, 16, 221, 5, 0.87, 2, 1, { yawOffset: 0.02, throttle: 0.98 });
  }
  placeCar(p, tr, 0.236, -18, 234, 5, 0.91, 2, 2, {
    yawOffset: -0.04, draftLevel: 0.92, draftBonusKmh: 19, draftTargetId: lead?.id || null,
    draftSourcePos: lead ? { x: lead.x, y: lead.y, angle: lead.angle } : null,
    lapTimes: [39.18], topSpeedKmh: 238, apexClips: 5, throttle: 1.0,
  });
  for (let i = 0; lead && i < 16; i += 1) {
    const u = (i + 0.5) / 16, lane = ((i % 3) - 1) * 9, fx = Math.cos(p.angle), fy = Math.sin(p.angle);
    pushPt(s.particles, 'draft', p.x + (lead.x - p.x) * u - fy * lane, p.y + (lead.y - p.y) * u + fx * lane, -fx * 140, -fy * 140, 2.8, 0.52, '#e6f7fa', p.layer);
  }
  [[0.341, -16, 164, 3, 0.68, 1, 5, { brakingActive: true, brake: 0.9 }], [0.348, 14, 158, 3, 0.64, 1, 6, { brakingActive: true, brake: 0.86 }], [0.214, 14, 215, 5, 0.85, 2, 3], [0.785, 0, 216, 4, 0.85, 1, 4]].forEach((row, i) => {
    if (riv[i + 1]) placeCar(riv[i + 1], tr, ...row);
  });
  return setCam(s, tr, 0.25, -190, -10, 0.8);
}

function buildDebriefPreset() {
  const s = initPreset('capo-vento', 'mistral-v12', 'FINISHED', 111.45), { track: tr, playerCar: p, cars } = s;
  const riv = cars.filter((c) => !c.isPlayer);
  placeCar(p, tr, 0.008, -8, 242, 5, 0.88, 3, 1, {
    lapTimes: [38.42, 36.84, 36.19], apexClips: 9, finished: true, finishTime: 111.45, raceProgress: 3.008, topSpeedKmh: 252,
  });
  [[0.996, 18, 112.29], [0.985, -20, 113.37], [0.973, 16, 114.6], [0.959, -14, 116.23], [0.944, 20, 117.86]].forEach(([t, lat, ft], i) => {
    if (riv[i]) placeCar(riv[i], tr, t, lat, 226 - i * 4, 5, 0.84, 3, i + 2, { finished: true, finishTime: ft, raceProgress: 2 + t });
  });
  addSkids(s.skidmarks, tr, 0.986, 1.008, -8, 22, 0.42);
  const pal = ['#C93424', '#22689B', '#D4962A', '#FAF4E6', '#2B7A4B'], cp = sampleTrackPoint(tr, 0.004);
  for (let i = 0; i < 48; i += 1) {
    const al = (((i * 29) % 100) - 50) * 2.1, ac = (((i * 47) % 100) - 50) * 1.45;
    pushPt(s.particles, 'confetti', cp.x + cp.tx * al + cp.nx * ac, cp.y + cp.ty * al + cp.ny * ac, 0, 0, 3.4 + (i % 3) * 1.1, 0.92, pal[i % pal.length], cp.layer ?? 0);
  }
  s.camera = { x: p.x + 260, y: sampleTrackPoint(tr, 0.002).y, zoom: 0.88, lookX: 260, lookY: 0 };
  return s;
}

function initPreset(circuitId, playerCarId, phase, raceTime) {
  return Object.assign(createRaceSession({ circuitId, playerCarId, seed: 1 }), { phase, raceTime });
}

function setCam(s, tr, t, dx, dy, zoom) {
  const pt = sampleTrackPoint(tr, t);
  s.camera = { x: pt.x + dx, y: pt.y + dy, zoom, lookX: dx, lookY: dy };
  return s;
}

function placeCar(c, tr, t, lat, kmh, gear, rpm, lap, pos, extra = {}) {
  const { yawOffset = 0, lapTimes, ...rest } = extra, tw = ((t % 1) + 1) % 1, pt = sampleTrackPoint(tr, tw);
  const ang = Math.atan2(pt.ty, pt.tx), spd = kmh / (KMH_SCALE || 0.48), laps = lapTimes ? lapTimes.slice() : [];
  Object.assign(c, {
    x: pt.x + pt.nx * lat, y: pt.y + pt.ny * lat, angle: ang + yawOffset, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
    speed: spd, kmh, gear, rpm, lap, position: pos, trackT: tw, lateralOffset: lat, layer: pt.layer ?? 0,
    maxCheckpoint: Math.min(3, Math.floor(tw * 4)), lapTimes: laps, bestLap: laps.length ? Math.min(...laps) : null,
    topSpeedKmh: kmh, throttle: 0.85, raceProgress: lap - 1 + tw, ...rest,
  });
}

function addSkids(sk, tr, t0, t1, lat, steps, alpha) {
  let prevL = null, prevR = null;
  for (let i = 0; i <= steps && sk?.items; i += 1) {
    const pt = sampleTrackPoint(tr, t0 + ((t1 - t0) * i) / steps), cx = pt.x + pt.nx * lat, cy = pt.y + pt.ny * lat;
    const l = { x: cx - pt.nx * 7.5, y: cy - pt.ny * 7.5 }, r = { x: cx + pt.nx * 7.5, y: cy + pt.ny * 7.5 };
    if (prevL) sk.items.push({ x1: prevL.x, y1: prevL.y, x2: l.x, y2: l.y, alpha, layer: pt.layer ?? 0 }, { x1: prevR.x, y1: prevR.y, x2: r.x, y2: r.y, alpha, layer: pt.layer ?? 0 });
    prevL = l;
    prevR = r;
  }
}

function pushPt(pts, type, x, y, vx, vy, r, alpha, color, layer = 0) {
  pts?.items?.push({ type, x, y, vx, vy, size: r, radius: r, life: 1.4, maxLife: 1.8, alpha, color, layer });
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => initSolarinaGame());
  else initSolarinaGame();
}
