import { CIRCUIT_ORDER } from './tracks/trackRegistry.js';
import { createRaceSession, startCountdown, stepRaceSession } from './race/raceController.js';
import { parseShotParams, buildShotScenario } from './race/shotScenarios.js';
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

const runtime = {
  canvas: null,
  ctx: null,
  overlayEl: null,
  session: null,
  audio: null,
  input: null,
  rafId: 0,
  accumulator: 0,
  lastNow: 0,
  viewW: 1280,
  viewH: 720,
  dpr: 1,
  circuitId: 'porto-solare',
  playerCarId: 'aurelia-66',
  seed: 1,
};

export function initSolarinaGame() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;

  const canvas = document.getElementById('raceCanvas');
  const overlayEl = document.getElementById('uiOverlay');
  if (!canvas || !overlayEl) return null;

  runtime.canvas = canvas;
  runtime.ctx = canvas.getContext('2d');
  runtime.overlayEl = overlayEl;
  runtime.audio = createAudioEngine();

  const shotParams = parseShotParams(window.location.search);
  runtime.seed = shotParams.seed;

  if (shotParams.isShotMode) {
    renderDeterministicShot(shotParams.shotName, shotParams.seed);
    return runtime.session;
  }

  resizeCanvasToViewport(false);
  window.addEventListener('resize', () => resizeCanvasToViewport(false));

  runtime.session = createRaceSession({
    circuitId: runtime.circuitId,
    playerCarId: runtime.playerCarId,
    seed: runtime.seed,
  });

  if (runtime.input) destroyInputController(runtime.input);
  runtime.input = createInputController(canvas, {
    onRestart: handleRematch,
    onMute: handleToggleMute,
    onStart: handleStartKey,
  });

  syncOverlay();
  startRaceLoop();
  exposeDebugState();
  return runtime.session;
}

export function startRaceLoop() {
  if (runtime.rafId) cancelAnimationFrame(runtime.rafId);
  runtime.accumulator = 0;
  runtime.lastNow = performance.now();

  const tick = (now) => {
    runtime.rafId = requestAnimationFrame(tick);
    const elapsed = Math.min((now - runtime.lastNow) / 1000, MAX_FRAME_DT);
    runtime.lastNow = now;
    runtime.accumulator += elapsed;

    const session = runtime.session;
    if (!session) return;

    while (runtime.accumulator >= FIXED_DT) {
      const controls = sampleDriverControls(runtime.input, session.playerCar, session.camera, runtime.canvas);
      if (controls.restartPressed) handleRematch();
      if (controls.mutePressed) handleToggleMute();
      if (controls.startPressed) handleStartKey();

      stepRaceSession(runtime.session, controls, FIXED_DT);
      runtime.accumulator -= FIXED_DT;
    }

    runtime.session.muted = Boolean(runtime.audio?.muted);
    updateAudioTelemetry(runtime.audio, runtime.session);
    syncOverlay();
    renderFrame(runtime.session);
    exposeDebugState();
  };

  runtime.rafId = requestAnimationFrame(tick);
}

export function selectCircuit(id) {
  if (!id) return runtime.session;
  runtime.circuitId = id;
  if (runtime.session?.phase === 'GRID_SELECT' || runtime.session?.phase === 'FINISHED') {
    resetSessionToGrid();
  }
  return runtime.session;
}

export function selectCar(id) {
  if (!id) return runtime.session;
  runtime.playerCarId = id;
  if (runtime.session?.phase === 'GRID_SELECT' || runtime.session?.phase === 'FINISHED') {
    resetSessionToGrid();
  }
  return runtime.session;
}

// ---------------- Internal orchestration & rendering helpers ----------------

function renderDeterministicShot(shotName, seed) {
  runtime.viewW = 1280;
  runtime.viewH = 720;
  runtime.dpr = 1;
  runtime.canvas.width = 1280;
  runtime.canvas.height = 720;

  const session = buildShotScenario(shotName, seed);
  session.muted = false;
  runtime.session = session;
  runtime.circuitId = session.circuitId;
  runtime.playerCarId = session.playerCarId;

  const paintShot = () => {
    syncOverlay();
    renderFrame(session);
    exposeDebugState();
    window.__SOLARINA_READY = true;
    window.__shotReady = true;
  };

  paintShot();
  requestAnimationFrame(paintShot);
}

function renderFrame(session) {
  const ctx = runtime.ctx;
  if (!ctx || !session || !session.track) return;

  const { viewW, viewH, dpr } = runtime;
  const track = session.track;
  const cam = session.camera || { x: session.playerCar?.x || 0, y: session.playerCar?.y || 0, zoom: 1 };
  const zoom = cam.zoom || 1;
  const camY = session.phase === 'GRID_SELECT' ? cam.y + 72 : cam.y;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, viewW, viewH);

  // World-space camera transform
  ctx.save();
  ctx.translate(viewW * 0.5, viewH * 0.5);
  ctx.scale(zoom, zoom);
  ctx.translate(-cam.x, -camY);

  const timeSec = session.raceTime || session.countdownTimer || 0;
  renderCoastalScenery(ctx, track, timeSec);
  renderCircuitRoad(ctx, track);
  renderSkidmarks(ctx, session.skidmarks, -Infinity, 0);
  renderAllVehicles(ctx, session.cars, -Infinity, 0);
  renderOverpassDeck(ctx, track, session);
  renderSkidmarks(ctx, session.skidmarks, 1, Infinity);
  renderAllVehicles(ctx, session.cars, 1, Infinity);
  renderStartFinishGantry(ctx, track, session);
  renderActionEffects(ctx, session.particles, session.cars, session);

  ctx.restore();

  // Screen-space telemetry HUD
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderTelemetryHud(ctx, session, viewW, viewH);
  ctx.restore();
}

function getOverlayCallbacks() {
  return {
    onSelectCircuit: (id) => selectCircuit(id),
    onSelectCar: (id) => selectCar(id),
    onStartRace: () => launchRaceCountdown(),
    onRematch: () => handleRematch(),
    onNextCircuit: () => handleNextCircuit(),
    onGarage: () => resetSessionToGrid(),
  };
}

function syncOverlay() {
  syncOverlayState(runtime.overlayEl, runtime.session, getOverlayCallbacks());
}

function launchRaceCountdown() {
  if (!runtime.session || runtime.session.phase !== 'GRID_SELECT') return;
  startCountdown(runtime.session);
  updateAudioTelemetry(runtime.audio, runtime.session);
  syncOverlay();
}

function handleStartKey() {
  const phase = runtime.session?.phase;
  if (phase === 'GRID_SELECT') launchRaceCountdown();
  else if (phase === 'FINISHED') handleRematch();
}

function handleRematch() {
  if (!runtime.session || runtime.session.isShotMode) return;
  runtime.session = createRaceSession({
    circuitId: runtime.circuitId,
    playerCarId: runtime.playerCarId,
    seed: runtime.seed,
  });
  startCountdown(runtime.session);
  syncOverlay();
}

function handleNextCircuit() {
  const idx = CIRCUIT_ORDER.indexOf(runtime.circuitId);
  const nextId = CIRCUIT_ORDER[(idx + 1) % CIRCUIT_ORDER.length];
  runtime.circuitId = nextId;
  runtime.session = createRaceSession({
    circuitId: runtime.circuitId,
    playerCarId: runtime.playerCarId,
    seed: runtime.seed,
  });
  startCountdown(runtime.session);
  syncOverlay();
}

function resetSessionToGrid() {
  if (runtime.session?.isShotMode) return;
  runtime.session = createRaceSession({
    circuitId: runtime.circuitId,
    playerCarId: runtime.playerCarId,
    seed: runtime.seed,
  });
  syncOverlay();
}

function handleToggleMute() {
  if (!runtime.audio) return;
  const muted = toggleMute(runtime.audio);
  if (runtime.session) runtime.session.muted = muted;
}

function resizeCanvasToViewport(fixedShot) {
  if (!runtime.canvas) return;
  if (fixedShot) {
    runtime.viewW = 1280;
    runtime.viewH = 720;
    runtime.dpr = 1;
    runtime.canvas.width = 1280;
    runtime.canvas.height = 720;
    return;
  }
  const rect = runtime.canvas.getBoundingClientRect();
  const w = Math.max(320, Math.round(rect.width || window.innerWidth || 1280));
  const h = Math.max(240, Math.round(rect.height || window.innerHeight || 720));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  runtime.viewW = w;
  runtime.viewH = h;
  runtime.dpr = dpr;
  runtime.canvas.width = Math.round(w * dpr);
  runtime.canvas.height = Math.round(h * dpr);
}

function exposeDebugState() {
  if (typeof window === 'undefined' || !runtime.session) return;
  const s = runtime.session;
  const p = s.playerCar;
  window.__SOLARINA_STATE = {
    phase: s.phase,
    circuitId: s.circuitId,
    playerCarId: s.playerCarId,
    raceTime: s.raceTime,
    litLamps: s.litLamps,
    playerPos: p?.position ?? 1,
    playerLap: p?.lap ?? 1,
    playerKmh: Math.round(p?.kmh ?? 0),
    shotName: s.shotName,
    muted: Boolean(s.muted),
  };
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initSolarinaGame());
  } else {
    initSolarinaGame();
  }
}
