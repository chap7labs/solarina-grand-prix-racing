/**
 * Solarina Grand Prix (1966) — Procedural Web Audio Engine & Telemetry Synth
 * Pure Web Audio API with zero external audio assets and headless-safe guards.
 */

const DEFAULT_MASTER_GAIN = 0.24;

export function createAudioEngine() {
  return {
    ctx: null,
    masterGain: null,
    engineOscMain: null,
    engineOscSub: null,
    engineFilter: null,
    engineGain: null,
    scrubGain: null,
    scrubFilter: null,
    muted: false,
    started: false,
    unavailable: false,
  };
}

export function updateAudioTelemetry(audio, session) {
  if (!audio || !session || audio.unavailable) return;

  // Always drain queued audio events so they do not accumulate in headless runs
  const events = Array.isArray(session.audioEvents) && session.audioEvents.length > 0
    ? session.audioEvents.splice(0, session.audioEvents.length)
    : [];

  if (session.isShotMode) return;

  for (let i = 0; i < events.length; i += 1) {
    dispatchAudioEvent(audio, events[i]);
  }

  if (!audio.started || !audio.ctx) return;

  if (audio.ctx.state === 'suspended') {
    safeResume(audio.ctx);
  }

  updateContinuousEngineNodes(audio, session);
}

export function playLampTone(audio, isGo = false) {
  const ctx = ensureAudioGraph(audio);
  if (!ctx || audio.muted) return;

  const now = ctx.currentTime;
  const freq = isGo ? 880 : 440;
  const dur = isGo ? 0.34 : 0.14;

  playToneBurst(ctx, audio.masterGain, {
    type: isGo ? 'triangle' : 'sine',
    freqStart: freq,
    freqEnd: isGo ? 990 : freq,
    gainPeak: isGo ? 0.38 : 0.28,
    startTime: now,
    duration: dur,
  });

  if (isGo) {
    playToneBurst(ctx, audio.masterGain, {
      type: 'sine',
      freqStart: 1320,
      freqEnd: 1320,
      gainPeak: 0.22,
      startTime: now + 0.02,
      duration: 0.30,
    });
  }
}

export function playApexChime(audio) {
  const ctx = ensureAudioGraph(audio);
  if (!ctx || audio.muted) return;

  const now = ctx.currentTime;
  playToneBurst(ctx, audio.masterGain, {
    type: 'triangle',
    freqStart: 587.33,
    freqEnd: 587.33,
    gainPeak: 0.24,
    startTime: now,
    duration: 0.14,
  });
  playToneBurst(ctx, audio.masterGain, {
    type: 'sine',
    freqStart: 880,
    freqEnd: 987.77,
    gainPeak: 0.22,
    startTime: now + 0.06,
    duration: 0.22,
  });
}

export function playFinishFanfare(audio) {
  const ctx = ensureAudioGraph(audio);
  if (!ctx || audio.muted) return;

  const now = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  for (let i = 0; i < notes.length; i += 1) {
    const isLast = i === notes.length - 1;
    playToneBurst(ctx, audio.masterGain, {
      type: 'triangle',
      freqStart: notes[i],
      freqEnd: notes[i],
      gainPeak: isLast ? 0.32 : 0.22,
      startTime: now + i * 0.10,
      duration: isLast ? 0.48 : 0.18,
    });
  }
}

export function toggleMute(audio) {
  if (!audio) return false;
  audio.muted = !audio.muted;

  if (audio.ctx && audio.masterGain) {
    try {
      const target = audio.muted ? 0 : DEFAULT_MASTER_GAIN;
      audio.masterGain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.03);
    } catch {
      // Ignore Web Audio parameter errors on restricted contexts
    }
  }
  return audio.muted;
}

// --- Low-level Web Audio graph & synthesis helpers ---

function ensureAudioGraph(audio) {
  if (!audio || audio.unavailable) return null;
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') {
      safeResume(audio.ctx);
    }
    return audio.ctx;
  }

  const AudioCtx = typeof globalThis !== 'undefined'
    ? (globalThis.AudioContext || globalThis.webkitAudioContext)
    : null;
  if (!AudioCtx) {
    audio.unavailable = true;
    return null;
  }

  try {
    const ctx = new AudioCtx();
    const masterGain = ctx.createGain();
    masterGain.gain.value = audio.muted ? 0 : DEFAULT_MASTER_GAIN;
    masterGain.connect(ctx.destination);

    // Vintage 1966 DOHC/V12 engine synth
    const engineOscMain = ctx.createOscillator();
    engineOscMain.type = 'sawtooth';
    engineOscMain.frequency.value = 68;

    const engineOscSub = ctx.createOscillator();
    engineOscSub.type = 'triangle';
    engineOscSub.frequency.value = 102;

    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineFilter.Q.value = 2.4;

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;

    engineOscMain.connect(engineFilter);
    engineOscSub.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(masterGain);

    engineOscMain.start();
    engineOscSub.start();

    // Filtered noise loop for tire scrub on apex drifts
    const noiseBuffer = createWhiteNoiseBuffer(ctx, 1.5);
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;

    const scrubFilter = ctx.createBiquadFilter();
    scrubFilter.type = 'bandpass';
    scrubFilter.frequency.value = 920;
    scrubFilter.Q.value = 1.6;

    const scrubGain = ctx.createGain();
    scrubGain.gain.value = 0.0;

    noiseSource.connect(scrubFilter);
    scrubFilter.connect(scrubGain);
    scrubGain.connect(masterGain);
    noiseSource.start();

    audio.ctx = ctx;
    audio.masterGain = masterGain;
    audio.engineOscMain = engineOscMain;
    audio.engineOscSub = engineOscSub;
    audio.engineFilter = engineFilter;
    audio.engineGain = engineGain;
    audio.scrubFilter = scrubFilter;
    audio.scrubGain = scrubGain;
    audio.started = true;

    if (ctx.state === 'suspended') {
      safeResume(ctx);
    }
    return ctx;
  } catch {
    audio.unavailable = true;
    return null;
  }
}

function dispatchAudioEvent(audio, ev) {
  if (!ev || !ev.type) return;
  if (ev.type === 'lamp') {
    playLampTone(audio, false);
  } else if (ev.type === 'go') {
    playLampTone(audio, true);
  } else if (ev.type === 'apex') {
    playApexChime(audio);
  } else if (ev.type === 'finish') {
    playFinishFanfare(audio);
  }
}

function updateContinuousEngineNodes(audio, session) {
  const ctx = audio.ctx;
  const car = session.playerCar;
  if (!ctx || !car || !audio.engineGain) return;

  const now = ctx.currentTime;
  const phase = session.phase;
  const rpm = phase === 'COUNTDOWN' ? (session.launchRev ?? 0.25) : (car.rpm ?? 0.22);

  let targetGain = 0.0;
  if (phase === 'COUNTDOWN') {
    targetGain = 0.14 + rpm * 0.12;
  } else if (phase === 'RACING') {
    targetGain = 0.16 + (car.throttle ?? 0) * 0.10 + rpm * 0.08;
  } else if (phase === 'FINISHED') {
    targetGain = 0.07;
  }

  const baseFreq = 56 + rpm * 138 + ((car.gear || 1) - 1) * 11;
  const cutoff = 300 + rpm * 1950 + ((car.apexSurgeTimer || 0) > 0 ? 450 : 0);

  const slip = Math.abs(car.slipAngle || 0);
  const scrubbing = phase === 'RACING' && (car.speed || 0) > 85 && (slip > 0.17 || car.surface === 'gravel');
  const targetScrubGain = scrubbing ? Math.min(0.16, slip * 0.36 + (car.surface === 'gravel' ? 0.08 : 0)) : 0.0;

  try {
    audio.engineOscMain.frequency.setTargetAtTime(baseFreq, now, 0.035);
    audio.engineOscSub.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.035);
    audio.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.045);
    audio.engineGain.gain.setTargetAtTime(targetGain, now, 0.05);
    audio.scrubGain.gain.setTargetAtTime(targetScrubGain, now, 0.05);
  } catch {
    // Ignore parameter scheduling errors when context closes
  }
}

function playToneBurst(ctx, dest, opts) {
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freqStart, opts.startTime);
    if (opts.freqEnd !== opts.freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), opts.startTime + opts.duration);
    }

    gain.gain.setValueAtTime(0.0001, opts.startTime);
    gain.gain.linearRampToValueAtTime(opts.gainPeak, opts.startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(opts.startTime);
    osc.stop(opts.startTime + opts.duration + 0.02);
  } catch {
    // Ignore transient scheduling failures
  }
}

function createWhiteNoiseBuffer(ctx, seconds) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function safeResume(ctx) {
  try {
    const p = ctx.resume();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {});
    }
  } catch {
    // Blocked autoplay until user gesture
  }
}
