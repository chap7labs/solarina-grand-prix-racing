import { isPointInBrakingZone } from '../tracks/trackGeometry.js';

const HUD = {
  cream: '#FAF4E6',
  creamSoft: 'rgba(250, 244, 230, 0.94)',
  espresso: '#241C16',
  espressoMuted: '#5E4B3C',
  brass: '#9C7A4C',
  vermilion: '#C93424',
  azure: '#22689B',
  ochre: '#D4962A',
  pine: '#2B7A4B',
};

export function renderTelemetryHud(ctx, session, width, height) {
  if (!session) return;
  const player = getPlayerCar(session);
  const track = session.track;

  drawTopRaceChips(ctx, session, width);
  if (track) {
    drawCircuitMinimap(ctx, track, session.cars || [], width - 170, 14, 154, 102);
  }
  if (player) {
    drawSpeedometerDial(ctx, player, session, width - 82, height - 82, 60);
  }
  if (session.phase !== 'GRID_SELECT') {
    drawBottomStatusChip(ctx, session, player, 16, height - 48);
  }
}

export function drawTopRaceChips(ctx, session, width) {
  const player = getPlayerCar(session);
  const totalCars = session.cars?.length || 6;
  const pos = player?.rank ?? player?.position ?? 1;
  const totalLaps = session.totalLaps ?? session.track?.laps ?? 3;
  const lap = Math.min(totalLaps, Math.max(1, player?.lap ?? 1));
  const timeText = formatClock(session.raceTime ?? 0);
  const circuitName = (session.track?.name || session.circuitId || 'PORTO SOLARE').toUpperCase();
  const muted = Boolean(session.muted || session.audioMuted);

  const chipH = 34;
  const x = 16;
  const y = 14;
  const mainText = `POS ${pos}/${totalCars}  ·  LAP ${lap}/${totalLaps}  ·  ${timeText}  ·  ${circuitName}`;
  const audioLabel = muted ? 'AUDIO OFF' : 'AUDIO ON';

  ctx.save();
  ctx.font = 'bold 12px Consolas, "Courier New", monospace';
  const mainW = Math.min(width - 230, Math.ceil(ctx.measureText(mainText).width) + 28);
  const audioW = 84;

  // Primary race telemetry pill
  drawRivieraPill(ctx, x, y, mainW, chipH);
  ctx.fillStyle = HUD.espresso;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(mainText, x + 13, y + chipH / 2 + 0.5, mainW - 22);

  // Compact audio indicator pill beside it (if space allows)
  if (x + mainW + 8 + audioW < width - 180) {
    const ax = x + mainW + 8;
    drawRivieraPill(ctx, ax, y, audioW, chipH);
    ctx.fillStyle = muted ? HUD.espressoMuted : HUD.pine;
    ctx.font = 'bold 11px Consolas, "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(audioLabel, ax + audioW / 2, y + chipH / 2 + 0.5);
  }
  ctx.restore();
}

export function drawCircuitMinimap(ctx, track, cars, x, y, w, h) {
  const samples = track?.samples || track?.points || track?.centerline || [];
  if (samples.length < 3) return;

  ctx.save();
  drawRivieraPill(ctx, x, y, w, h);

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of samples) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const pad = 12;
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
  const ox = x + (w - spanX * scale) * 0.5 - minX * scale;
  const oy = y + (h - spanY * scale) * 0.5 - minY * scale;

  // Full track silhouette
  ctx.beginPath();
  for (let i = 0; i < samples.length; i++) {
    const sx = ox + samples[i].x * scale;
    const sy = oy + samples[i].y * scale;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(156, 122, 76, 0.35)';
  ctx.stroke();
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = HUD.espresso;
  ctx.stroke();

  // Checkered start/finish tick
  const s0 = samples[0];
  const s1 = samples[1];
  const ang = Math.atan2(s1.y - s0.y, s1.x - s0.x);
  ctx.save();
  ctx.translate(ox + s0.x * scale, oy + s0.y * scale);
  ctx.rotate(ang);
  ctx.fillStyle = HUD.vermilion;
  ctx.fillRect(-1.5, -5.5, 3, 11);
  ctx.restore();

  // 6 colored car dots (player drawn last with ring)
  const ordered = [...(cars || [])].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const car of ordered) {
    const cx = ox + (car.x ?? 0) * scale;
    const cy = oy + (car.y ?? 0) * scale;
    const color = car.color || car.primaryColor || car.model?.color || HUD.vermilion;
    if (car.isPlayer) {
      ctx.beginPath();
      ctx.arc(cx, cy, 5.4, 0, Math.PI * 2);
      ctx.fillStyle = HUD.cream;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = HUD.espresso;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, car.isPlayer ? 3.4 : 2.8, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.restore();
}

export function drawSpeedometerDial(ctx, car, session, cx, cy, r) {
  const kmh = Math.max(0, Math.round(car?.kmh ?? 0));
  const countdownLike = session?.phase === 'COUNTDOWN' || (session?.phase === 'GRID_SELECT' && (session?.previewLamps ?? 0) > 0);
  const rawRpm = countdownLike ? (session.launchRev ?? car?.rpm) : car?.rpm;
  const rpm = Math.max(0, Math.min(1, rawRpm ?? kmh / 250));
  const gear = car?.gear ?? computeGear(kmh);
  const startAngle = Math.PI * 0.78;
  const endAngle = Math.PI * 2.22;
  const sweep = endAngle - startAngle;

  ctx.save();
  // Drop shadow + vintage cream face
  ctx.fillStyle = 'rgba(24, 18, 12, 0.28)';
  ctx.beginPath();
  ctx.arc(cx + 2, cy + 4, r + 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = HUD.creamSoft;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = HUD.brass;
  ctx.stroke();

  // APEX SURGE / SLIPSTREAM glow ring
  const apexActive = (car?.apexSurgeTimer ?? 0) > 0 || car?.apexSurgeActive;
  const slipActive = Boolean(car?.slipstreamActive || car?.drafting || (car?.draftLevel ?? 0) > 0.15);
  if (apexActive || slipActive) {
    ctx.beginPath();
    ctx.arc(cx, cy, r - 3.5, startAngle, endAngle);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = apexActive ? 'rgba(212, 150, 42, 0.88)' : 'rgba(34, 104, 155, 0.85)';
    ctx.stroke();
  }

  // RPM track arc + green launch sweet-spot band during COUNTDOWN
  const rpmR = r - 9;
  ctx.beginPath();
  ctx.arc(cx, cy, rpmR, startAngle, endAngle);
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(36, 28, 22, 0.14)';
  ctx.stroke();

  if (countdownLike) {
    const sweetMin = startAngle + sweep * 0.62;
    const sweetMax = startAngle + sweep * 0.86;
    ctx.beginPath();
    ctx.arc(cx, cy, rpmR, sweetMin, sweetMax);
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(43, 122, 75, 0.88)';
    ctx.stroke();
  }

  if (rpm > 0.01) {
    ctx.beginPath();
    ctx.arc(cx, cy, rpmR, startAngle, startAngle + sweep * rpm);
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = rpm > 0.86 ? HUD.vermilion : HUD.ochre;
    ctx.stroke();
  }

  // 0..260 km/h ticks
  for (let v = 0; v <= 260; v += 20) {
    const frac = v / 260;
    const ang = startAngle + sweep * frac;
    const major = v % 40 === 0;
    const r0 = r - (major ? 19 : 16);
    const r1 = r - 12;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
    ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
    ctx.lineWidth = major ? 1.8 : 1;
    ctx.strokeStyle = HUD.espresso;
    ctx.stroke();
  }

  // Sweeping vermilion needle
  const speedFrac = Math.min(1, kmh / 260);
  const needleAng = startAngle + sweep * speedFrac;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(needleAng) * 8, cy - Math.sin(needleAng) * 8);
  ctx.lineTo(cx + Math.cos(needleAng) * (r - 17), cy + Math.sin(needleAng) * (r - 17));
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.strokeStyle = HUD.vermilion;
  ctx.stroke();

  // Center cap + tabular kmh & gear readout
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = HUD.espresso;
  ctx.fill();

  ctx.fillStyle = HUD.espresso;
  ctx.font = 'bold 17px Consolas, "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(kmh), cx, cy + 19);

  ctx.fillStyle = HUD.espressoMuted;
  ctx.font = 'bold 9px Consolas, "Courier New", monospace';
  ctx.fillText(`KM/H · G${gear}`, cx, cy + 33);
  ctx.restore();
}

// ---------------- Low-level HUD helpers ----------------

function drawBottomStatusChip(ctx, session, player, x, y) {
  let label = '';
  let accent = HUD.espresso;
  const inZone = player && session.track ? isPointInBrakingZone(session.track, player.trackT) : null;

  if ((player?.apexSurgeTimer ?? 0) > 0 || player?.apexSurgeActive) {
    label = `EARLY BRAKE → +${player?.surgeBonusKmh || 28} KM/H EXIT`;
    accent = HUD.ochre;
  } else if ((player?.draftLevel ?? 0) > 0.18 || player?.slipstreamActive || player?.drafting) {
    label = `DRAFTING +${player?.draftBonusKmh || 19} KM/H`;
    accent = HUD.azure;
  } else if ((player?.frontGripLoad ?? 0) > 0.25) {
    label = 'BRAKE LOADED → CLIP APEX';
    accent = inZone ? HUD.vermilion : HUD.pine;
  } else if ((session.launchBannerTimer ?? 0) > 0 && session.launchQuality === 'PERFECT') {
    label = 'PERFECT LAUNCH!';
    accent = HUD.pine;
  } else if (inZone || player?.inBrakeZone || player?.brakingZone) {
    label = 'BRAKE ZONE';
    accent = HUD.vermilion;
  } else if (session.phase === 'COUNTDOWN') {
    const rev = session.launchRev ?? 0.25;
    label = rev >= 0.62 && rev <= 0.86 ? 'RPM IN GREEN ZONE' : 'LAUNCH PREP';
    accent = HUD.pine;
  } else {
    const pos = player?.position ?? player?.rank ?? 1;
    const gap = player?.gapText || (pos === 1 ? 'LEADER' : formatGap(player?.gapSec));
    label = `GAP ${gap}`;
    accent = HUD.espressoMuted;
  }

  ctx.save();
  ctx.font = 'bold 12px Consolas, "Courier New", monospace';
  const w = Math.max(152, Math.ceil(ctx.measureText(label).width) + 32);
  drawRivieraPill(ctx, x, y, w, 32);

  ctx.beginPath();
  ctx.arc(x + 14, y + 16, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();

  ctx.fillStyle = HUD.espresso;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 25, y + 16.5);
  ctx.restore();
}

function drawRivieraPill(ctx, x, y, w, h, radius = 9) {
  ctx.save();
  ctx.fillStyle = 'rgba(24, 18, 12, 0.24)';
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 3, w, h, radius);
  ctx.fill();

  ctx.fillStyle = HUD.creamSoft;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();

  ctx.lineWidth = 1.4;
  ctx.strokeStyle = HUD.brass;
  ctx.stroke();
  ctx.restore();
}

function getPlayerCar(session) {
  return session?.cars?.find((c) => c.isPlayer) || session?.playerCar || session?.cars?.[0] || null;
}

function computeGear(kmh) {
  if (kmh < 45) return 1;
  if (kmh < 90) return 2;
  if (kmh < 138) return 3;
  if (kmh < 185) return 4;
  return 5;
}

function formatClock(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${mins}:${rem.toFixed(2).padStart(5, '0')}`;
}

function formatGap(gapSec) {
  if (!Number.isFinite(gapSec) || gapSec <= 0.01) return '+0.00s';
  return `+${gapSec.toFixed(2)}s`;
}
