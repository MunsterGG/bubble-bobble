// Drive the real AudioEngine with a fake Web Audio context and count how many
// notes it schedules per second at 1x, 1.2x, 1.5x and 2x.
// Run: node scripts/tempo.mjs  (bundle src/audio.ts to /tmp/audio.mjs first)

const starts = [];
let clock = 0;

const allParams = [];
const param = () => {
  const p = {
    value: 0,
    events: [],
    setValueAtTime(v, t) {
      this.events.push(t);
    },
    exponentialRampToValueAtTime(v, t) {
      this.events.push(t);
    },
    linearRampToValueAtTime(v, t) {
      this.events.push(t);
    },
    cancelScheduledValues() {},
  };
  allParams.push(p);
  return p;
};

class FakeCtx {
  constructor() {
    this.sampleRate = 48000;
    this.destination = { connect() {} };
  }
  get currentTime() {
    return clock;
  }
  get state() {
    return "running";
  }
  createGain() {
    return { gain: param(), connect() {}, disconnect() {} };
  }
  createOscillator() {
    useState: 0;
    return {
      type: "sine",
      frequency: param(),
      connect() {},
      disconnect() {},
      setPeriodicWave() {},
      start(t) {
        starts.push(t);
      },
      stop() {},
    };
  }
  createBufferSource() {
    return { buffer: null, playbackRate: param(), connect() {}, start(t) { starts.push(t); }, stop() {} };
  }
  createBiquadFilter() {
    return { type: "lowpass", frequency: param(), Q: param(), connect() {} };
  }
  createDynamicsCompressor() {
    return { threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect() {} };
  }
  createPeriodicWave() {
    return {};
  }
  createBuffer(ch, len) {
    return { getChannelData: () => new Float32Array(len) };
  }
}

globalThis.window = { AudioContext: FakeCtx, setTimeout };
globalThis.AudioContext = FakeCtx;

const { AudioEngine } = await import("file:///tmp/audio.mjs");
const engine = new AudioEngine();
engine.unlock();
engine.music("game");

const rate = (r, seconds) => {
  engine.setRate(r);
  const from = starts.length;
  const until = clock + seconds;
  while (clock < until) {
    clock += 1 / 60;
    engine.update();
  }
  return (starts.length - from) / seconds;
};

const a = rate(1, 4);
const b = rate(1.2, 4);
const c = rate(1.5, 4);
const d = rate(2, 4);
const round = (v) => Math.round(v * 10) / 10;
console.log(`notes per second: 1x ${round(a)}, 1.2x ${round(b)}, 1.5x ${round(c)}, 2x ${round(d)}`);
console.log(`ratios: ${(b / a).toFixed(2)}, ${(c / a).toFixed(2)}, ${(d / a).toFixed(2)}`);

let fail = 0;
const near = (got, want, label) => {
  const ok = Math.abs(got - want) <= 0.12;
  console.log(`${ok ? "ok" : "FAIL"}: ${label} ${got.toFixed(2)} (want ${want})`);
  if (!ok) fail++;
};
near(b / a, 1.2, "tempo ratio at 1.2x");
near(c / a, 1.5, "tempo ratio at 1.5x");
near(d / a, 2, "tempo ratio at 2x");

// Every envelope must run forward in time. A late decay event would make a
// note drop out and pop back, which sounds wrong at fast tempo.
let outOfOrder = 0;
for (const p of allParams) {
  for (let i = 1; i < p.events.length; i++) {
    if (p.events[i] < p.events[i - 1] - 1e-9) outOfOrder++;
  }
}
console.log(`${outOfOrder === 0 ? "ok" : "FAIL"}: envelope events run in time order (${outOfOrder} bad)`);
if (outOfOrder) fail++;
process.exit(fail === 0 ? 0 : 1);
