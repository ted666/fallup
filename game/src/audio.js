// The game's voice: every sound is synthesized on the fly with the Web Audio API, so FALLUP ships
// with no audio files. The context is created on the first gesture (browsers block it before
// then), and `play` schedules short envelopes for the six moments a run makes: a block broken, a
// block placed, gravity turning over, a sunshard picked up, the Beacon lit, and the last heart
// spent. A short history is kept so a test can see which cues fired.

const NOISE_SECONDS = 1.2;
const VOLUME = 0.32;

export function createAudio() {
  let ctx = null;
  let master = null;
  let noise = null;
  let muted = false;
  const history = [];

  function unlock() {
    if (!ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      ctx = new Ctx();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : VOLUME;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  function noiseBuffer() {
    if (noise) return noise;
    const length = Math.floor(ctx.sampleRate * NOISE_SECONDS);
    noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let seed = 987654321;
    for (let i = 0; i < length; i += 1) {
      seed = (seed * 16807) % 2147483647;
      data[i] = (seed / 2147483647) * 2 - 1;
    }
    return noise;
  }

  /** One enveloped oscillator, optionally gliding from `freq` to `endFreq`. */
  function tone({ freq, endFreq, type = 'sine', at = 0, dur = 0.2, gain = 0.3, attack = 0.006 }) {
    const start = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, freq), start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), start + dur);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(env).connect(master);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  /** A filtered burst of white noise: the grit in a break, the air of a flip. */
  function hiss({ at = 0, dur = 0.18, gain = 0.2, from = 1400, to = 500, q = 0.9 }) {
    const start = ctx.currentTime + at;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), start + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    source.connect(filter).connect(env).connect(master);
    source.start(start, 0);
    source.stop(start + dur + 0.03);
  }

  const CUES = {
    // A block gives way: a gritty crunch over a short falling thump.
    break() {
      hiss({ dur: 0.2, gain: 0.24, from: 1600, to: 380 });
      tone({ freq: 150, endFreq: 62, type: 'triangle', dur: 0.16, gain: 0.22 });
    },
    // Settling a block: a soft wooden tap, with a click of dust.
    place() {
      tone({ freq: 210, endFreq: 128, type: 'triangle', dur: 0.13, gain: 0.24 });
      hiss({ dur: 0.05, gain: 0.07, from: 900, to: 400, q: 1.4 });
    },
    // Gravity turns over: a rising sweep with air under it, so the world audibly flips.
    flip() {
      tone({ freq: 180, endFreq: 760, type: 'sine', dur: 0.5, gain: 0.2, attack: 0.03 });
      tone({ freq: 270, endFreq: 1140, type: 'sine', at: 0.04, dur: 0.46, gain: 0.1, attack: 0.04 });
      hiss({ dur: 0.5, gain: 0.09, from: 300, to: 2400, q: 0.6 });
    },
    // A sunshard comes free: three bright bell notes climbing.
    pickup() {
      tone({ freq: 880, dur: 0.2, gain: 0.16 });
      tone({ freq: 1174.66, at: 0.07, dur: 0.22, gain: 0.14 });
      tone({ freq: 1567.98, at: 0.15, dur: 0.4, gain: 0.13 });
    },
    // The Beacon is lit: a warm major arpeggio that opens up and rings.
    win() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => tone({ freq, type: 'triangle', at: i * 0.12, dur: 0.7, gain: 0.16, attack: 0.012 }));
      tone({ freq: 261.63, type: 'sine', at: 0.24, dur: 1.1, gain: 0.12, attack: 0.05 });
      hiss({ at: 0.36, dur: 0.9, gain: 0.05, from: 3200, to: 1200, q: 0.7 });
    },
    // A heart is spent but the run goes on: a dull, close thud.
    hurt() {
      tone({ freq: 140, endFreq: 52, type: 'triangle', dur: 0.34, gain: 0.3 });
      hiss({ dur: 0.22, gain: 0.12, from: 620, to: 150, q: 1.1 });
    },
    // The last heart is spent: three notes falling away into the dark.
    lose() {
      [392, 311.13, 233.08].forEach((freq, i) => {
        tone({ freq, endFreq: freq * 0.94, type: 'triangle', at: i * 0.19, dur: 0.62, gain: 0.15, attack: 0.02 });
      });
      tone({ freq: 116.54, endFreq: 58, type: 'sine', at: 0.1, dur: 1.2, gain: 0.14, attack: 0.06 });
      hiss({ at: 0.05, dur: 1.1, gain: 0.05, from: 700, to: 120, q: 0.5 });
    },
  };

  function play(name) {
    if (!ctx || !CUES[name]) return false;
    history.push(name);
    if (history.length > 64) history.shift();
    CUES[name]();
    return true;
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : VOLUME, ctx.currentTime, 0.02);
    return muted;
  }

  return {
    unlock,
    play,
    history,
    setMuted,
    toggleMuted() {
      return setMuted(!muted);
    },
    get muted() {
      return muted;
    },
    get running() {
      return ctx !== null && ctx.state === 'running';
    },
  };
}
