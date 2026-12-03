import { CIRCUIT_ORDER, CIRCUITS } from '../tracks/trackRegistry.js';
import { CAR_MODELS } from '../cars/carCatalog.js';
import { buildClassification } from '../race/raceController.js';

export function syncOverlayState(overlayEl, session, callbacks = {}) {
  if (!overlayEl || !session) return;
  bindOverlayControls(overlayEl, callbacks);

  const signature = `${session.phase}|${session.circuitId}|${session.playerCarId}|${Boolean(session.showSelectorInShot)}`;
  if (overlayEl.dataset.sig === signature) return;
  overlayEl.dataset.sig = signature;

  if (session.phase === 'GRID_SELECT' || session.showSelectorInShot) {
    overlayEl.innerHTML = renderGridBar(session);
  } else if (session.phase === 'COUNTDOWN') {
    overlayEl.innerHTML = '<div class="riviera-panel countdown-hint">HOLD THROTTLE [W / LMB] IN GREEN RPM ZONE</div>';
  } else if (session.phase === 'FINISHED') {
    overlayEl.innerHTML = renderDebriefPanel(session);
  } else {
    overlayEl.innerHTML = '';
  }
}

export function renderGridBar(session) {
  const circuitChips = CIRCUIT_ORDER.map((id) => {
    const c = CIRCUITS[id];
    const active = session.circuitId === id ? ' active' : '';
    return `<button type="button" class="choice-chip${active}" data-circuit="${escapeHtml(id)}">
      <span class="choice-name">${escapeHtml(c?.name || id)}</span>
      <span class="choice-meta">${escapeHtml(c?.subtitle || '3 Laps')}</span>
    </button>`;
  }).join('');

  const carChips = CAR_MODELS.map((car) => {
    const active = session.playerCarId === car.id ? ' active' : '';
    const spd = car.stats?.speed ?? 80;
    const grp = car.stats?.grip ?? 80;
    return `<button type="button" class="choice-chip${active}" data-car="${escapeHtml(car.id)}">
      <span class="choice-name"><span class="car-dot" style="background:${escapeHtml(car.color)}"></span>${escapeHtml(car.shortName || car.name)}</span>
      <span class="choice-meta">SPD ${spd} · GRP ${grp}</span>
    </button>`;
  }).join('');

  return `<section class="riviera-panel grid-dock" aria-label="Race Grid Setup">
    <div class="grid-dock-header">
      <div class="title-lockup">
        <h1>Solarina Grand Prix</h1>
        <span class="edition-tag">1966 Riviera</span>
      </div>
      <span class="rule-hint">Brake before corners to bite the apex</span>
    </div>
    <div class="selector-row">
      <div class="selector-group">
        <span class="selector-label">Circuit</span>
        <div class="chip-strip">${circuitChips}</div>
      </div>
      <div class="selector-group">
        <span class="selector-label">1966 Chassis</span>
        <div class="chip-strip">${carChips}</div>
      </div>
      <div class="action-stack">
        <button type="button" class="btn-primary" data-action="start">Start Grand Prix</button>
      </div>
    </div>
    <div class="controls-strip">
      <span>W / ↑ / LMB Throttle · S / ↓ / RMB Brake · A/D / ←/→ / Mouse Steer</span>
      <span>R Rematch · M Audio · Enter Start</span>
    </div>
  </section>`;
}

export function renderDebriefPanel(session) {
  const cls = buildClassification(session);
  const playerRow = cls.playerRow || cls.standings[0];
  const pos = playerRow?.pos ?? 1;
  const podiumLabel = formatOrdinal(pos);
  const laps = playerRow?.lapTimes || [];
  const bestLap = playerRow?.bestLap;
  const topSpeed = playerRow?.topSpeedKmh ?? Math.round(session.playerCar?.topSpeedKmh || 0);

  const splitCards = [
    { label: 'Lap 1', val: formatRaceTime(laps[0]) },
    { label: 'Lap 2', val: formatRaceTime(laps[1]) },
    { label: 'Lap 3', val: formatRaceTime(laps[2]) },
    { label: 'Best Lap', val: formatRaceTime(bestLap) },
    { label: 'Top Speed', val: `${topSpeed} km/h` },
  ].map((s) => `<div class="split-card"><span class="label">${s.label}</span><span class="val">${s.val}</span></div>`).join('');

  const rowsHtml = cls.standings.map((row) => {
    const clsName = row.isPlayer ? ' class="is-player"' : '';
    return `<tr${clsName}>
      <td>P${row.pos}</td>
      <td><span class="car-dot" style="background:${escapeHtml(row.color)}"></span>#${row.number} ${escapeHtml(row.name)}</td>
      <td>${escapeHtml(row.carName)}</td>
      <td>${formatRaceTime(row.totalTime)}</td>
      <td>${escapeHtml(row.gapText)}</td>
    </tr>`;
  }).join('');

  return `<section class="riviera-panel debrief-wrap" aria-label="Official Timing Debrief">
    <div class="debrief-head">
      <h2>Official Timing Debrief</h2>
      <span class="podium-pill">${podiumLabel} PLACE · ${escapeHtml((cls.circuitName || 'RIVIERA').toUpperCase())}</span>
    </div>
    <div class="splits-grid">${splitCards}</div>
    <table class="standings-table">
      <thead>
        <tr><th>Pos</th><th>Driver</th><th>Chassis</th><th>Time</th><th>Gap</th></tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="debrief-actions">
      <button type="button" class="btn-secondary" data-action="garage">Garage</button>
      <button type="button" class="btn-secondary" data-action="next">Next Circuit</button>
      <button type="button" class="btn-primary" data-action="rematch">Rematch</button>
    </div>
  </section>`;
}

export function bindOverlayControls(overlayEl, callbacks = {}) {
  if (!overlayEl) return;
  overlayEl._solarinaCallbacks = callbacks;
  if (overlayEl.dataset.bound === '1') return;
  overlayEl.dataset.bound = '1';

  overlayEl.addEventListener('click', (event) => {
    const target = event.target.closest('button');
    if (!target || !overlayEl.contains(target)) return;
    const cb = overlayEl._solarinaCallbacks || {};

    if (target.dataset.circuit) {
      cb.onSelectCircuit?.(target.dataset.circuit);
      return;
    }
    if (target.dataset.car) {
      cb.onSelectCar?.(target.dataset.car);
      return;
    }
    const action = target.dataset.action;
    if (action === 'start') cb.onStartRace?.();
    else if (action === 'rematch') cb.onRematch?.();
    else if (action === 'next') cb.onNextCircuit?.();
    else if (action === 'garage') cb.onGarage?.();
  });
}

// ---------------- Formatting & sanitization helpers ----------------

function formatRaceTime(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '--:--.--';
  const mins = Math.floor(sec / 60);
  const rem = sec - mins * 60;
  return `${mins}:${rem.toFixed(2).padStart(5, '0')}`;
}

function formatOrdinal(n) {
  if (n === 1) return '1ST';
  if (n === 2) return '2ND';
  if (n === 3) return '3RD';
  return `${n}TH`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
