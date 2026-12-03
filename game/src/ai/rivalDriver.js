import { isPointInBrakingZone, sampleTrackPoint } from '../tracks/trackGeometry.js';

/**
 * Compute steering, throttle, and real braking inputs for every AI rival car,
 * keeping `car.paceOffset` calibrated via `computePackCohesionFactor`.
 * Returns a `{ [car.id]: controls }` map and attaches `car.aiControls`.
 */
export function stepRivalDrivers(cars, track, raceTime, dt) {
  const controlsById = {};
  if (!Array.isArray(cars) || !track) return controlsById;

  const playerCar = cars.find((c) => c.isPlayer) || null;

  for (let i = 0; i < cars.length; i += 1) {
    const car = cars[i];
    if (car.isPlayer) continue;

    car.paceOffset = computePackCohesionFactor(car, playerCar, track);
    const plan = computeAiTargetLine(car, track, cars);

    const aimX = plan.aimX;
    const aimY = plan.aimY;
    const desiredAngle = Math.atan2(aimY - car.y, aimX - car.x);
    const headingError = normalizeAngle(desiredAngle - car.angle);
    const steer = clamp(headingError * 2.15, -1, 1);

    let throttle = 1.0;
    let brake = 0.0;

    if (car.finished) {
      throttle = car.speed < 250 ? 0.45 : 0.0;
      brake = car.speed > 310 ? 0.25 : 0.0;
    } else {
      const targetCornerSpeed = computeTargetCornerSpeed(plan.cornerSeverity, plan.activeZone, plan.nearZone);

      // Apply real early braking before sharp corners so AI brake lights flare cleanly
      if ((plan.activeZone || plan.nearZone) && car.speed > targetCornerSpeed * 0.94) {
        brake = clamp((car.speed - targetCornerSpeed * 0.9) / 92, 0.3, 0.96);
        throttle = 0.0;
      } else if (plan.cornerSeverity > 0.34 && car.speed > targetCornerSpeed) {
        brake = clamp((car.speed - targetCornerSpeed) / 95, 0.24, 0.9);
        throttle = 0.0;
      } else if (Math.abs(headingError) > 0.42 && car.speed > 265) {
        throttle = 0.35;
        brake = 0.22;
      } else if (raceTime < 0.45) {
        // Organic staggered grid reaction off the line
        const slotJitter = 0.86 + ((hashDriverSeed(car.id) % 14) / 100);
        throttle = clamp(slotJitter, 0.82, 1.0);
      }
    }

    const controls = { throttle, brake, steer };
    car.aiControls = controls;
    controlsById[car.id] = controls;
  }

  return controlsById;
}

/**
 * Look ahead along the track (+0.04 and +0.09 wrapped) to anticipate curvature,
 * seek inside apexes, and dodge slower traffic ahead while drafting.
 */
export function computeAiTargetLine(car, track, allCars) {
  const roadHalf = track.roadHalfWidth || 68;
  const tNow = car.trackT;
  const tNear = wrapT(tNow + 0.04);
  const tFar = wrapT(tNow + 0.09);

  const sNow = sampleTrackPoint(track, tNow);
  const sNear = sampleTrackPoint(track, tNear);
  const sFar = sampleTrackPoint(track, tFar);

  const angNow = sampleTangentAngle(sNow);
  const angNear = sampleTangentAngle(sNear);
  const angFar = sampleTangentAngle(sFar);

  const turnNear = normalizeAngle(angNear - angNow);
  const turnFar = normalizeAngle(angFar - angNear);
  const cornerSeverity = Math.max(Math.abs(turnNear) * 1.15, Math.abs(turnFar) * 0.95);

  const activeZone = isPointInBrakingZone(track, tNow);
  const nearZone = isPointInBrakingZone(track, tNear);
  const farZone = isPointInBrakingZone(track, tFar);

  // Base preferred lane keeps the 6-car pack visually spread on straights
  const seed = hashDriverSeed(car.id);
  const laneBias = ((seed % 5) - 2) * (roadHalf * 0.12);
  let targetOffset = laneBias;

  if (activeZone) {
    const apexDist = wrappedDistance(tNow, activeZone.apexT);
    const blend = clamp(1 - apexDist / 0.08, 0.2, 1);
    const entryOffset = -activeZone.side * roadHalf * 0.34;
    const apexOffset = activeZone.side * roadHalf * 0.62;
    targetOffset = lerp(entryOffset, apexOffset, blend);
  } else if (nearZone) {
    // Set up slightly wide before turning into the inside apex
    targetOffset = -nearZone.side * roadHalf * 0.35;
  } else if (farZone) {
    targetOffset = -farZone.side * roadHalf * 0.22;
  } else if (Math.abs(turnNear) > 0.12) {
    targetOffset = Math.sign(turnNear) * roadHalf * 0.44;
  }

  // Overtake / dodge slower cars ahead when drafting or closing rapidly
  if (Array.isArray(allCars)) {
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    for (let i = 0; i < allCars.length; i += 1) {
      const other = allCars[i];
      if (other === car) continue;
      if (Math.abs((other.layer ?? 0) - (car.layer ?? 0)) >= 2) continue;

      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const ahead = dx * fx + dy * fy;
      if (ahead < 18 || ahead > 145) continue;

      const closing = car.speed - other.speed > -20 || car.draftLevel > 0.25;
      if (!closing) continue;

      const latDiff = Math.abs(other.lateralOffset - targetOffset);
      if (latDiff < 32) {
        const passSide = other.lateralOffset >= 0 ? -1 : 1;
        targetOffset = clamp(other.lateralOffset + passSide * 42, -roadHalf * 0.74, roadHalf * 0.74);
        break;
      }
    }
  }

  targetOffset = clamp(targetOffset, -roadHalf * 0.78, roadHalf * 0.78);

  const aimSample = sampleTrackPoint(track, wrapT(tNow + 0.032)) || sNear || sNow;
  const nx = aimSample?.nx ?? 0;
  const ny = aimSample?.ny ?? 1;

  return {
    targetOffset,
    aimX: (aimSample?.x ?? car.x) + nx * targetOffset,
    aimY: (aimSample?.y ?? car.y) + ny * targetOffset,
    lookaheadT: tNear,
    activeZone,
    nearZone,
    cornerSeverity,
  };
}

/**
 * Keep the 6-car field competitive and wheel-to-wheel across all 3 laps
 * using a tightly clamped multiplier in [0.93, 1.07].
 */
export function computePackCohesionFactor(car, playerCar, track) {
  if (!playerCar || car.isPlayer) return 1.0;

  const gap = (car.raceProgress ?? 0) - (playerCar.raceProgress ?? 0);
  const seed = hashDriverSeed(car.id);
  const driverSpread = (((seed % 7) - 3) / 3) * 0.016;
  const totalLaps = track?.laps || 3;
  const lateRaceFactor = clamp((car.lap || 1) / totalLaps, 0.4, 1.0);

  // Pull ahead cars gently back toward pack and help trailing rivals stay in touch
  const rubberband = -clamp(gap * (1.05 + 0.2 * lateRaceFactor), -0.068, 0.068);
  return clamp(1.0 + rubberband + driverSpread, 0.93, 1.07);
}

// --- Low-level helpers ---

function computeTargetCornerSpeed(cornerSeverity, activeZone, nearZone) {
  const baseCorner = clamp(472 - cornerSeverity * 238, 195, 475);
  if (activeZone) {
    return Math.min(baseCorner, 265);
  }
  if (nearZone) {
    return Math.min(baseCorner, 305);
  }
  return baseCorner;
}

function sampleTangentAngle(sample) {
  if (!sample) return 0;
  return Math.atan2(sample.ty ?? 0, sample.tx ?? 1);
}

function hashDriverSeed(id) {
  const str = String(id ?? 'rival');
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function wrappedDistance(a, b) {
  const diff = Math.abs(wrapT(a) - wrapT(b));
  return Math.min(diff, 1 - diff);
}

function wrapT(t) {
  return ((t % 1) + 1) % 1;
}

function normalizeAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}
