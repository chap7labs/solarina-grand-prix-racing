export function renderSkidmarks(ctx, skidmarks, minLayer = -Infinity, maxLayer = Infinity) {
  const list = Array.isArray(skidmarks) ? skidmarks : skidmarks?.items;
  if (!list || !list.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (const m of list) {
    const l = m.layer ?? 0;
    if (l < minLayer || l > maxLayer) continue;
    const x1 = m.x1 ?? m.px ?? m.a?.x, y1 = m.y1 ?? m.py ?? m.a?.y;
    const x2 = m.x2 ?? m.x ?? m.b?.x, y2 = m.y2 ?? m.y ?? m.b?.y;
    if (Number.isFinite(x1) && Number.isFinite(x2)) {
      segs(ctx, [[x1, y1, x2, y2]], `rgba(26, 22, 20, ${Math.max(0.05, Math.min(0.55, m.alpha ?? 0.34)).toFixed(2)})`, m.width ?? 3.2);
    }
  }
  ctx.restore();
}

export function renderAllVehicles(ctx, cars, minLayer = -Infinity, maxLayer = Infinity) {
  if (!cars || !cars.length) return;
  const vis = cars.filter((c) => (c.layer ?? 0) >= minLayer && (c.layer ?? 0) <= maxLayer);
  vis.sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const c of vis) drawCarSilhouette(ctx, c);
}

export function drawCarSilhouette(ctx, c) {
  const x = c.x ?? 0, y = c.y ?? 0, h = c.angle ?? c.heading ?? 0;
  const steer = Math.max(-0.55, Math.min(0.55, c.steerAngle ?? c.steer ?? 0));
  const pri = c.color || c.primaryColor || c.model?.color || '#C93424';
  const acc = c.accentColor || c.stripeColor || c.model?.accentColor || CREAM;
  const num = c.number ?? c.racingNumber ?? c.model?.number ?? (c.isPlayer ? 7 : 12);
  const st = STYLES[c.silhouette || c.model?.silhouette || 'fastback'] || STYLES.fastback;
  const [fx, fy, fw, fh, rx, ry, rw, rh] = st.wheels;

  pose(ctx, x + 4.5, y + 5.5, h, () => oval(ctx, 0, 0, 21, 10.5, 'rgba(24, 18, 12, 0.32)'));
  pose(ctx, x, y, h, () => {
    if (c.isPlayer) oval(ctx, 0, 0, 24, 13.5, null, 'rgba(250, 244, 230, 0.55)', 1.4);
    st.pre?.(ctx);
    for (const w of [[fx, -fy, fw, fh, steer], [fx, fy, fw, fh, steer], [rx, -ry, rw, rh, 0], [rx, ry, rw, rh, 0]]) wheel(ctx, ...w);
    st.mid?.(ctx);
    contour(ctx, st.body, pri, INK, 1.1);
    st.detail(ctx, acc);
    roundel(ctx, st.roundelX, 0, num, 4.1);
    if (c.brakingActive || c.braking) brakes(ctx, ...st.brake);
  });
}

export function renderActionEffects(ctx, particles, cars, session) {
  ribbons(ctx, cars, session);
  drawParticles(ctx, particles);
  if (session?.phase === 'FINISHED') confetti(ctx, cars, session);
  streaks(ctx, cars);
}

// ---------------- Silhouette & effect helpers ----------------

const INK = '#241C16';
const CREAM = '#FAF4E6';
const STYLES = {
  'open-wheel': {
    wheels: [10.5, 9, 7.2, 3.6, -11.5, 9.5, 8.2, 4.2],
    body: [[20, 0], [15, 5.2, 0, 5.8], [-13, 5.4, -18, 2.6], [-18, -2.6], [-13, -5.4, 0, -5.8], [15, -5.2, 20, 0]],
    roundelX: 7.5, brake: [-17.5, 2.8],
    pre: (c) => segs(c, [[10, -8.5, 10, 8.5], [-11, -9, -11, 9]], '#B8B0A2', 1.6),
    mid: (c) => segs(c, [[-13, -3.5, -19.5, -3.5], [-13, 3.5, -19.5, 3.5]], '#DCD6CA', 1.8),
    detail: (c, acc) => {
      oval(c, 17.5, 0, 2.1, 3.2, INK, acc, 1.2);
      oval(c, -2.5, 0, 5.2, 3.2, INK);
      helmet(c, -2, 0, acc);
    },
  },
  fastback: {
    wheels: [10, 8.5, 6.4, 2.8, -10.5, 8.5, 6.8, 2.8],
    body: [[19, -5.5], [21, 0, 19, 5.5], [12, 9.2, 6, 8.8], [-6, 8.8], [-14, 9.4, -18.5, 6.2], [-19.5, 0], [-18.5, -6.2], [-14, -9.4, -6, -8.8], [6, -8.8], [12, -9.2, 19, -5.5]],
    roundelX: 12.2, brake: [-18.2, 4.8],
    detail: (c, acc) => {
      fRect(c, acc, -18.5, -2.9, 38, 1.9);
      fRect(c, acc, -18.5, 1.0, 38, 1.9);
      contour(c, [[6.5, -5.4], [9, 0, 6.5, 5.4], [-8, 4.8], [-11, 0, -8, -4.8]], '#263B47', '#D9D0BE', 0.8);
      segs(c, [-11, -13.2, -15.4].map((x) => [x, -3.5, x, 3.5]), 'rgba(36, 28, 22, 0.55)', 1);
    },
  },
  roadster: {
    wheels: [10.5, 8.8, 6.4, 2.8, -10.5, 8.8, 6.8, 2.8],
    body: [[18.5, -6.5], [21, 0, 18.5, 6.5], [8, 9.8, 0, 8.6], [-10, 9.8, -18.5, 7.6], [-17, 0], [-18.5, -7.6], [-10, -9.8, 0, -8.6], [8, -9.8, 18.5, -6.5]],
    roundelX: 11, brake: [-18.5, 5.8],
    detail: (c, acc) => {
      for (const s of [-1, 1]) contour(c, [[-7, s * 5.8], [-20.5, s * 7.8], [-18.5, s * 4.5], [-7, s * 4.2]], acc);
      segs(c, [6, 8.5, 11].flatMap((x) => [[x, -3.5, x, -1.2], [x, 1.2, x, 3.5]]), 'rgba(36, 28, 22, 0.45)', 1);
      c.fillStyle = '#382518';
      c.beginPath();
      c.roundRect(-6.5, -5.4, 9.5, 10.8, 3);
      c.fill();
      contour(c, [[3.5, -5.5], [6, 0, 3.5, 5.5]], null, '#CBE7EC', 1.6, false);
      helmet(c, -2, -2.1, acc);
    },
  },
};

function pose(c, x, y, a, fn) {
  c.save();
  c.translate(x, y);
  if (a) c.rotate(a);
  fn();
  c.restore();
}

function paint(c, fill, stroke, lw = 1.1) {
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}

function oval(c, x, y, rx, ry, fill, stroke, lw = 1.5) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  paint(c, fill, stroke, lw);
}

function segs(c, list, stroke, lw) {
  c.beginPath();
  for (let i = 0; i < list.length; i++) {
    const [x1, y1, x2, y2] = list[i];
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
  }
  paint(c, null, stroke, lw);
}

function contour(c, list, fill, stroke, lw = 1.1, closed = true) {
  c.beginPath();
  c.moveTo(list[0][0], list[0][1]);
  for (let i = 1; i < list.length; i++) {
    const s = list[i];
    if (s.length === 4) c.quadraticCurveTo(s[0], s[1], s[2], s[3]);
    else c.lineTo(s[0], s[1]);
  }
  if (closed) c.closePath();
  paint(c, fill, stroke, lw);
}

function fRect(c, col, x, y, w, h) {
  c.fillStyle = col;
  c.fillRect(x, y, w, h);
}

function wheel(c, wx, wy, w, h, a = 0) {
  pose(c, wx, wy, a, () => {
    fRect(c, '#1D1A18', -w / 2, -h / 2, w, h);
    fRect(c, '#57524C', -w * 0.28, -h * 0.32, w * 0.56, h * 0.64);
  });
}

function helmet(c, hx, hy, col = CREAM) {
  oval(c, hx, hy, 3.6, 3.6, col, INK, 1);
  fRect(c, INK, hx + 1.2, hy - 2.1, 2.1, 4.2);
}

function roundel(c, rx, ry, num, r = 4.5) {
  oval(c, rx, ry, r, r, CREAM, INK, 0.9);
  c.fillStyle = INK;
  c.font = 'bold 6.5px Consolas, monospace';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(String(num), rx, ry + 0.5);
}

function brakes(c, bx, spreadY) {
  for (const s of [-1, 1]) {
    const ly = s * spreadY;
    const bm = c.createRadialGradient(bx, ly, 0.5, bx, ly, 7.5);
    bm.addColorStop(0, 'rgba(255, 50, 32, 0.95)');
    bm.addColorStop(1, 'rgba(255, 50, 32, 0)');
    oval(c, bx, ly, 7.5, 7.5, bm);
    oval(c, bx, ly, 2.2, 2.2, '#FF4D3A');
  }
}

function ribbons(c, cars, ses) {
  if (!cars || !cars.length) return;
  const t = ses?.raceTime ?? 0;
  for (const car of cars) {
    const on = Boolean(car.slipstreamActive || car.drafting || (car.draftLevel ?? 0) > 0.15);
    if (!on && (car.kmh ?? 0) < 165) continue;
    pose(c, car.x, car.y, car.angle ?? car.heading ?? 0, () => {
      const col = on ? 'rgba(238, 247, 243, 0.62)' : 'rgba(238, 247, 243, 0.22)';
      const lw = on ? 2.4 : 1.2;
      for (const s of [-1, 1]) contour(c, [[-14, s * 9], [-28, s * 11 + Math.sin(t * 12 + s) * 1.5, -46, s * 7]], null, col, lw, false);
    });
  }
}

function drawParticles(c, particles) {
  const list = Array.isArray(particles) ? particles : particles?.items;
  if (!list || !list.length) return;
  c.save();
  for (const p of list) {
    const a = Math.max(0, Math.min(1, p.alpha ?? p.life ?? 0.6));
    const sz = p.size ?? p.radius ?? 4, k = p.kind || p.type || 'smoke';
    const isSpark = k === 'spark' || k === 'sparks', isDraft = k === 'draft' || k === 'slipstream';
    if (isSpark || isDraft) {
      const dx = isSpark ? -(p.vx ?? 4) * 0.05 : (p.vx ?? -60) * 0.08;
      const dy = isSpark ? -(p.vy ?? 4) * 0.05 : (p.vy ?? 0) * 0.08;
      segs(c, [[p.x, p.y, p.x + dx, p.y + dy]], `rgba(${isSpark ? '255, 196, 86' : '230, 247, 250'}, ${a.toFixed(2)})`, isSpark ? 2.0 : 2.2);
    } else if (k === 'confetti') {
      fRect(c, p.color || '#C93424', p.x - sz * 0.5, p.y - sz * 0.3, sz, sz * 0.6);
    } else {
      const dust = k === 'dust' || k === 'gravel';
      oval(c, p.x, p.y, sz, sz, `rgba(${dust ? '216, 182, 122' : '250, 244, 230'}, ${(a * (dust ? 0.65 : 0.54)).toFixed(2)})`);
    }
  }
  c.restore();
}

function confetti(c, cars, ses) {
  const lead = cars?.[0];
  if (!lead) return;
  const t = ses?.raceTime ?? 1, cols = ['#C93424', CREAM, '#22689B', '#D4962A', '#2EE67A'];
  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * Math.PI * 2 + t * 0.8, rad = 28 + ((i * 19 + t * 40) % 90);
    pose(c, lead.x + Math.cos(ang) * rad, lead.y + Math.sin(ang) * rad, ang + t * 3, () => fRect(c, cols[i % cols.length], -3.5, -1.8, 7, 3.6));
  }
}

function streaks(c, cars) {
  const kmh = (cars?.find((v) => v.isPlayer) || cars?.[0])?.kmh ?? 0;
  if (kmh <= 185) return;
  const w = c.canvas?.width || 1280, h = c.canvas?.height || 720;
  const cx = w * 0.5, cy = h * 0.5, r0 = Math.min(w, h) * 0.44, r1 = Math.max(w, h) * 0.62, list = [];
  for (let i = 0; i < 18; i += 1) {
    const ang = (i / 18) * Math.PI * 2 + 0.15;
    list.push([cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0, cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1]);
  }
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  segs(c, list, `rgba(250, 244, 230, ${(0.18 * Math.min(1, (kmh - 185) / 70)).toFixed(2)})`, 1.6);
  c.restore();
}
