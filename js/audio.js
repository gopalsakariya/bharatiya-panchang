let audioCtx = null;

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
    // ignore if browser blocks audio before gesture
  }
}

/**
 * Rich bronze Temple Bell (Ghanta) harmonic synthesis on completing 108 beads
 */
export function playTempleBell() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Authentic bronze bell partial frequencies (Hz) and decay times (s)
    const partials = [
      { freq: 523.25, amp: 0.24, decay: 2.8 },  // C5 fundamental
      { freq: 1046.5, amp: 0.14, decay: 2.1 },  // C6 octave
      { freq: 1567.98, amp: 0.09, decay: 1.5 }, // G6 fifth
      { freq: 2093.0, amp: 0.06, decay: 1.1 },  // C7
      { freq: 2637.02, amp: 0.04, decay: 0.75 } // E7 shimmer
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
    // ignore audio errors
  }
}