let audioCtx = null;
let droneNodes = null;

function getAudioContext() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Soft wooden/rudraksha bead tap sound for each Jap Mala count
 */
export function playBeadClick() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.045);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.055);
  } catch {
    // ignore
  }
}

/**
 * Rich bronze Temple Bell (Ghanta) harmonic synthesis on completing a Mala
 */
export function playTempleBell() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const partials = [
      { freq: 523.25, amp: 0.24, decay: 2.8 },
      { freq: 1046.5, amp: 0.14, decay: 2.1 },
      { freq: 1567.98, amp: 0.09, decay: 1.5 },
      { freq: 2093.0, amp: 0.06, decay: 1.1 },
      { freq: 2637.02, amp: 0.04, decay: 0.75 }
    ];

    partials.forEach((p) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(p.amp, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + p.decay + 0.05);
    });
  } catch {
    // ignore
  }
}

/**
 * Continuous Soothing Sa–Pa–Sa Tanpura / Om Shruti Drone for Meditation & Jap
 */
export function isDronePlaying() {
  return Boolean(droneNodes);
}

export function stopTanpuraDrone() {
  if (!droneNodes) return;
  try {
    const { ctx, masterGain, oscs, lfo } = droneNodes;
    masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15);
    setTimeout(() => {
      oscs.forEach((o) => {
        try { o.stop(); } catch {}
      });
      try { lfo.stop(); } catch {}
    }, 350);
  } catch {
    // ignore
  }
  droneNodes = null;
}

export function toggleTanpuraDrone() {
  if (droneNodes) {
    stopTanpuraDrone();
    return false;
  }

  try {
    const ctx = getAudioContext();
    if (!ctx) return false;

    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.exponentialRampToValueAtTime(0.085, now + 1.2);

    // Warm low-pass filter for authentic acoustic Tanpura resonance
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(640, now);

    // Gentle breathing LFO modulation
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(0.18, now);
    lfoGain.gain.setValueAtTime(90, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);

    // Sa (C3 = 130.81Hz), Pa (G3 = 196.00Hz), Sa (C4 = 261.63Hz), Low Sa (C2 = 65.41Hz)
    const freqs = [65.41, 130.81, 196.0, 261.63];
    const oscs = freqs.map((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(idx === 0 ? 0.45 : 0.25, now);
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      return osc;
    });

    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    droneNodes = { ctx, masterGain, oscs, lfo };
    return true;
  } catch {
    return false;
  }
}