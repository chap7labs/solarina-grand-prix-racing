/**
 * Compute aerodynamic slipstream wake cones across same-deck cars and spawn
 * subtle airflow particles while ramping `car.draftLevel` toward 1.0.
 */
export function updateSlipstreamDrafting(cars, track, dt, particles) {
  const stepDt = Math.min(Math.max(dt || 0, 0), 0.05);
  if (!Array.isArray(cars) || stepDt <= 0) return;

  for (let i = 0; i < cars.length; i += 1) {
    const follower = cars[i];
    if (follower.speed < 105) {
      follower.draftLevel = Math.max(0, follower.draftLevel - 2.0 * stepDt);
      follower.draftTargetId = null;
      follower.draftSourcePos = null;
      follower.draftBonusKmh = follower.draftLevel > 0.15 ? Math.round(follower.draftLevel * 21) : 0;
      continue;
    }

    const fx = Math.cos(follower.angle);
    const fy = Math.sin(follower.angle);
    const rx = -fy;
    const ry = fx;

    let bestCandidate = 0;
    let bestTarget = null;

    for (let j = 0; j < cars.length; j += 1) {
      if (i === j) continue;
      const leader = cars[j];

      // Never draft across Figure-8 overpass (+1) and underpass (-1) decks
      if (Math.abs((follower.layer ?? 0) - (leader.layer ?? 0)) >= 2) {
        continue;
      }
      if (leader.speed < 90) continue;

      const headingDot = fx * Math.cos(leader.angle) + fy * Math.sin(leader.angle);
      if (headingDot < 0.45) continue;

      const dx = leader.x - follower.x;
      const dy = leader.y - follower.y;
      const ahead = dx * fx + dy * fy;
      if (ahead < 24 || ahead > 175) continue;

      const lateral = Math.abs(dx * rx + dy * ry);
      if (lateral > 34) continue;

      const distFactor = clamp(1 - Math.max(0, ahead - 52) / 123, 0.25, 1.0);
      const latFactor = clamp(1 - lateral / 34, 0, 1);
      const strength = distFactor * (0.45 + 0.55 * latFactor);

      if (strength > bestCandidate) {
        bestCandidate = strength;
        bestTarget = leader;
      }
    }

    if (bestCandidate > 0 && bestTarget) {
      const targetLevel = clamp(bestCandidate * 1.15, 0, 1.0);
      follower.draftLevel = Math.min(1.0, follower.draftLevel + 1.2 * Math.max(0.35, targetLevel) * stepDt);
      follower.draftTargetId = bestTarget.id;
      follower.draftSourcePos = follower.draftLevel > 0.15
        ? { x: bestTarget.x, y: bestTarget.y, angle: bestTarget.angle }
        : null;
      follower.draftBonusKmh = follower.draftLevel > 0.15 ? Math.round(follower.draftLevel * 21) : 0;

      if (particles && Math.random() < Math.min(1, stepDt * 22 * follower.draftLevel)) {
        const sideJitter = (Math.random() - 0.5) * 18;
        emitParticle(particles, {
          type: 'draft',
          x: follower.x + fx * 18 + rx * sideJitter,
          y: follower.y + fy * 18 + ry * sideJitter,
          vx: -fx * (140 + Math.random() * 70),
          vy: -fy * (140 + Math.random() * 70),
          size: 2.0 + Math.random() * 1.4,
          radius: 2.0 + Math.random() * 1.4,
          life: 0.22 + Math.random() * 0.14,
          maxLife: 0.36,
          alpha: 0.35 + 0.25 * follower.draftLevel,
          color: '#e6f7fa',
          layer: follower.layer,
        });
      }
    } else {
      follower.draftLevel = Math.max(0, follower.draftLevel - 1.55 * stepDt);
      follower.draftTargetId = null;
      follower.draftSourcePos = null;
      follower.draftBonusKmh = follower.draftLevel > 0.15 ? Math.round(follower.draftLevel * 21) : 0;
    }
  }
}

/**
 * Resolve elastic car-to-car collisions (15 px radius) with layer isolation,
 * subtle lateral bounce, and bright contact sparks on firm rubbing.
 */
export function resolveVehicleCollisions(cars, particles) {
  if (!Array.isArray(cars) || cars.length < 2) return;

  const radius = 15;
  const minDist = radius * 2;
  const minDistSq = minDist * minDist;

  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];

      // Never collide across Figure-8 overpass (+1) and underpass (-1) decks
      if (Math.abs((a.layer ?? 0) - (b.layer ?? 0)) >= 2) {
        continue;
      }

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDistSq) continue;

      const dist = Math.sqrt(distSq);
      const nx = dist > 0.001 ? dx / dist : Math.cos(a.angle);
      const ny = dist > 0.001 ? dy / dist : Math.sin(a.angle);
      const overlap = minDist - dist;

      a.x -= nx * overlap * 0.5;
      a.y -= ny * overlap * 0.5;
      b.x += nx * overlap * 0.5;
      b.y += ny * overlap * 0.5;

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const relNormal = rvx * nx + rvy * ny;

      if (relNormal < 0) {
        const restitution = 0.38;
        const impulse = -(1 + restitution) * relNormal * 0.5;

        a.vx -= nx * impulse;
        a.vy -= ny * impulse;
        b.vx += nx * impulse;
        b.vy += ny * impulse;

        // Subtle scrub on firm contact
        const impactSpeed = -relNormal;
        if (impactSpeed > 38) {
          a.scrapeTimer = Math.max(a.scrapeTimer || 0, 0.16);
          b.scrapeTimer = Math.max(b.scrapeTimer || 0, 0.16);

          if (particles) {
            const cx = (a.x + b.x) * 0.5;
            const cy = (a.y + b.y) * 0.5;
            const sparkCount = Math.min(7, 2 + Math.floor(impactSpeed / 35));
            for (let k = 0; k < sparkCount; k += 1) {
              const ang = Math.random() * Math.PI * 2;
              const spd = 45 + Math.random() * 110;
              emitParticle(particles, {
                type: 'spark',
                x: cx + (Math.random() - 0.5) * 4,
                y: cy + (Math.random() - 0.5) * 4,
                vx: Math.cos(ang) * spd + (a.vx + b.vx) * 0.2,
                vy: Math.sin(ang) * spd + (a.vy + b.vy) * 0.2,
                size: 2.0 + Math.random() * 2.0,
                radius: 2.0 + Math.random() * 2.0,
                life: 0.18 + Math.random() * 0.18,
                maxLife: 0.36,
                alpha: 0.95,
                color: k % 2 === 0 ? '#fff2bd' : '#ff842b',
                layer: a.layer ?? 0,
              });
            }
          }
        }
      }
    }
  }
}

// --- Low-level helpers ---

function emitParticle(particles, particle) {
  if (!particles) return;
  if (typeof particles.spawn === 'function') {
    particles.spawn(particle);
  } else if (typeof particles.emit === 'function') {
    particles.emit(particle);
  } else if (Array.isArray(particles.items)) {
    const cap = particles.max || 500;
    particles.items.push(particle);
    if (particles.items.length > cap) {
      particles.items.splice(0, particles.items.length - cap);
    }
  } else if (Array.isArray(particles)) {
    particles.push(particle);
    if (particles.length > 500) {
      particles.splice(0, particles.length - 500);
    }
  }
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}
