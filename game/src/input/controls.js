/**
 * Solarina Grand Prix (1966) — Keyboard & Mouse Driver Input Controller
 * Pure ES module with zero external dependencies.
 */

const PREVENT_DEFAULT_CODES = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
]);

export function createInputController(canvas, callbacks = {}) {
  const input = {
    canvas: canvas || null,
    keys: new Set(),
    mouseX: 0,
    mouseY: 0,
    leftDown: false,
    rightDown: false,
    restartPressed: false,
    mutePressed: false,
    startPressed: false,
    onRestart: typeof callbacks.onRestart === 'function' ? callbacks.onRestart : null,
    onMute: typeof callbacks.onMute === 'function' ? callbacks.onMute : null,
    onStart: typeof callbacks.onStart === 'function' ? callbacks.onStart : null,
    _listeners: [],
  };

  if (typeof window === 'undefined') return input;

  const onKeyDown = (e) => {
    if (isEditableTarget(e.target)) return;
    if (PREVENT_DEFAULT_CODES.has(e.code)) {
      e.preventDefault();
    }

    const firstPress = !input.keys.has(e.code);
    input.keys.add(e.code);
    if (!firstPress) return;

    if (e.code === 'KeyR') {
      input.restartPressed = true;
      if (input.onRestart) input.onRestart();
    } else if (e.code === 'KeyM') {
      input.mutePressed = true;
      if (input.onMute) input.onMute();
    } else if (e.code === 'Enter') {
      input.startPressed = true;
      if (input.onStart) input.onStart();
    }
  };

  const onKeyUp = (e) => {
    input.keys.delete(e.code);
  };

  const onBlur = () => {
    input.keys.clear();
    input.leftDown = false;
    input.rightDown = false;
  };

  const updateMousePos = (e) => {
    if (!input.canvas) return;
    const rect = input.canvas.getBoundingClientRect();
    input.mouseX = e.clientX - rect.left;
    input.mouseY = e.clientY - rect.top;
  };

  const onMouseDown = (e) => {
    if (isOverlayEvent(e, input.canvas)) return;
    updateMousePos(e);
    if (e.button === 0) input.leftDown = true;
    if (e.button === 2) input.rightDown = true;
  };

  const onMouseMove = (e) => {
    if (!input.leftDown && !input.rightDown) return;
    updateMousePos(e);
  };

  const onMouseUp = (e) => {
    if (e.button === 0) input.leftDown = false;
    if (e.button === 2) input.rightDown = false;
  };

  const onContextMenu = (e) => {
    if (e.target === input.canvas) {
      e.preventDefault();
    }
  };

  addListener(input, window, 'keydown', onKeyDown);
  addListener(input, window, 'keyup', onKeyUp);
  addListener(input, window, 'blur', onBlur);
  addListener(input, window, 'mouseup', onMouseUp);

  if (input.canvas) {
    addListener(input, input.canvas, 'mousedown', onMouseDown);
    addListener(input, input.canvas, 'mousemove', onMouseMove);
    addListener(input, input.canvas, 'contextmenu', onContextMenu);
  }

  return input;
}

export function sampleDriverControls(input, car, camera, canvas) {
  if (!input) {
    return {
      throttle: 0,
      brake: 0,
      steer: 0,
      restartPressed: false,
      mutePressed: false,
      startPressed: false,
    };
  }

  const keys = input.keys;
  const keyThrottle = (keys.has('KeyW') || keys.has('ArrowUp')) ? 1 : 0;
  const keyBrake = (keys.has('KeyS') || keys.has('ArrowDown') || keys.has('Space')) ? 1 : 0;
  const keyLeft = (keys.has('KeyA') || keys.has('ArrowLeft')) ? 1 : 0;
  const keyRight = (keys.has('KeyD') || keys.has('ArrowRight')) ? 1 : 0;
  const keySteer = keyRight - keyLeft;

  let mouseThrottle = 0;
  let mouseBrake = 0;
  let mouseSteer = 0;

  if (input.leftDown) {
    mouseThrottle = 1;
    mouseSteer = computeMouseSteer(input, car, camera, canvas || input.canvas);
  }
  if (input.rightDown) {
    mouseBrake = 1;
  }

  const throttle = Math.max(keyThrottle, mouseThrottle);
  const brake = Math.max(keyBrake, mouseBrake);
  const steer = keySteer !== 0 ? keySteer : mouseSteer;

  const restartPressed = input.restartPressed;
  const mutePressed = input.mutePressed;
  const startPressed = input.startPressed;
  input.restartPressed = false;
  input.mutePressed = false;
  input.startPressed = false;

  return {
    throttle: clamp(throttle, 0, 1),
    brake: clamp(brake, 0, 1),
    steer: clamp(steer, -1, 1),
    restartPressed,
    mutePressed,
    startPressed,
  };
}

export function destroyInputController(input) {
  if (!input || !Array.isArray(input._listeners)) return;
  for (let i = 0; i < input._listeners.length; i += 1) {
    const { target, type, handler } = input._listeners[i];
    if (target && typeof target.removeEventListener === 'function') {
      target.removeEventListener(type, handler);
    }
  }
  input._listeners.length = 0;
  input.keys.clear();
  input.leftDown = false;
  input.rightDown = false;
}

// --- Low-level input & projection helpers ---

function computeMouseSteer(input, car, camera, canvas) {
  if (!car || !canvas) return 0;
  const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
  const viewW = rect?.width || canvas.clientWidth || canvas.width || 1280;
  const viewH = rect?.height || canvas.clientHeight || canvas.height || 720;
  const camX = camera?.x ?? car.x;
  const camY = camera?.y ?? car.y;
  const zoom = camera?.zoom ?? 1.0;

  const carScreenX = viewW * 0.5 + (car.x - camX) * zoom;
  const carScreenY = viewH * 0.5 + (car.y - camY) * zoom;

  const dx = input.mouseX - carScreenX;
  const dy = input.mouseY - carScreenY;
  if (Math.hypot(dx, dy) < 8) return 0;

  const targetAngle = Math.atan2(dy, dx);
  const delta = normalizeAngle(targetAngle - (car.angle || 0));
  if (Math.abs(delta) < 0.025) return 0;

  return clamp(delta / 0.65, -1, 1);
}

function isOverlayEvent(e, canvas) {
  const target = e?.target;
  if (!target) return true;
  if (typeof target.closest === 'function' && target.closest('#uiOverlay')) {
    return true;
  }
  return Boolean(canvas && target !== canvas);
}

function isEditableTarget(target) {
  if (!target || !target.tagName) return false;
  const tag = target.tagName.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target.isContentEditable);
}

function addListener(input, target, type, handler) {
  target.addEventListener(type, handler);
  input._listeners.push({ target, type, handler });
}

function normalizeAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}
