// Synthesised sound: no audio files, every beep and hum is an oscillator.
// The engine is two detuned sawtooths whose pitch follows the speed; the
// countdown beeps, the lap chime and the finish fanfare are short blips.
export function createAudio() {
  let ctx = null;
  let engineOscA = null;
  let engineOscB = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioContext();
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineGain.connect(ctx.destination);
      engineOscA = ctx.createOscillator();
      engineOscA.type = 'sawtooth';
      engineOscA.frequency.value = 60;
      engineOscB = ctx.createOscillator();
      engineOscB.type = 'square';
      engineOscB.frequency.value = 90;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOscA.connect(filter);
      engineOscB.connect(filter);
      filter.connect(engineGain);
      engineOscA.start();
      engineOscB.start();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function blip(freq, at, dur, vol, type = 'sine') {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, ctx.currentTime + at);
    gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + at);
    osc.stop(ctx.currentTime + at + dur + 0.05);
  }

  return {
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') c.resume();
    },
    engine(speed01) {
      if (!ctx || muted) {
        if (engineGain) engineGain.gain.value = 0;
        return;
      }
      const f = 55 + speed01 * 165;
      engineOscA.frequency.setTargetAtTime(f, ctx.currentTime, 0.05);
      engineOscB.frequency.setTargetAtTime(f * 1.5 + 3, ctx.currentTime, 0.05);
      engineGain.gain.setTargetAtTime(0.045 + speed01 * 0.05, ctx.currentTime, 0.08);
    },
    beep(final) {
      blip(final ? 880 : 440, 0, 0.18, 0.22, 'square');
    },
    lap() {
      blip(660, 0, 0.12, 0.2);
      blip(990, 0.1, 0.2, 0.2);
    },
    fanfare() {
      [523, 659, 784, 1047].forEach((f, i) => blip(f, i * 0.14, 0.3, 0.22, 'triangle'));
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      return muted;
    },
  };
}
