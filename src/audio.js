// Ripple Rogue — procedural audio engine.
//
// Every sound is synthesised at runtime from oscillators and from cached
// noise / plucked-string / taiko buffers. No samples, no network, no deps.
//
// Signal flow:
//   sfx bus ──────────────────────────────┐
//   music bus ── duck (sidechain) ────────┤── master ── compressor ── out
//   drone ── music bus                    │
//
// The music is a slow drone, a sparse taiko pattern and a hirajoshi koto
// melody. Impacts duck the whole music bus so the play sounds punch through.

const MIN_GAIN = 0.0001;
const MAX_VOICES = 56;
const TAU = Math.PI * 2;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Music level per scene (before the master bus).
const SCENE_GAIN = { hub: 0.24, run: 0.34, boss: 0.38, none: MIN_GAIN };

// Hirajoshi on D — the dark, open Japanese pentatonic.
const KOTO = [146.83, 155.56, 196.0, 220.0, 233.08, 293.66, 311.13, 392.0, 440.0, 466.16, 587.33];
const KOTO_BASE = 293.66; // mid pluck buffer is tuned to D4

// Melodies are [step within a 16-step bar, scale index] pairs. Sparse on purpose.
const RUN_PHRASES = [
  [[0, 5], [4, 7], [8, 4], [12, 2]],
  [[0, 9], [6, 7], [10, 4]],
  [[2, 4], [7, 2], [11, 5], [14, 4]],
  [[0, 7], [8, 9], [12, 10]],
];
const HUB_PHRASES = [
  [[2, 3], [10, 5]],
  [[0, 4]],
  [[6, 2], [12, 3]],
  [[4, 5], [13, 1]],
];
const BOSS_PHRASES = [
  [[0, 7], [4, 9], [6, 10], [10, 7], [14, 6]],
  [[0, 10], [3, 9], [8, 6], [12, 9]],
  [[2, 6], [6, 4], [10, 7], [13, 9]],
];

// 0 = rest, 1 = mid skin, 2 = low + mid (the "don").
const TAIKO_RUN = [2, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 2, 0, 1, 0];
const TAIKO_BOSS = [2, 0, 1, 0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 1, 0, 1];

// ---------------------------------------------------------------------------
// Buffer synthesis (plain JS, runs once)
// ---------------------------------------------------------------------------

function normalise(data, peak) {
  let max = 0;
  for (let i = 0; i < data.length; i++) {
    const v = Math.abs(data[i]);
    if (v > max) max = v;
  }
  if (max > 0.0001) {
    const k = peak / max;
    for (let i = 0; i < data.length; i++) data[i] *= k;
  }
  return data;
}

function makeNoiseData(n, kind) {
  const out = new Float32Array(n);
  if (kind === 'pink') {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    return normalise(out, 0.85);
  }
  if (kind === 'brown') {
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      out[i] = last * 3.5;
    }
    return normalise(out, 0.9);
  }
  for (let i = 0; i < n; i++) out[i] = Math.random() * 2 - 1;
  return out;
}

// Karplus-Strong plucked string. A noise-filled delay line is fed back through
// a two-point averaging filter; the period is tuned to the note, the feedback
// to a natural decay.
function makePluckData(sr, freq, seconds) {
  const n = Math.max(64, Math.floor(sr * seconds));
  const out = new Float32Array(n);
  const period = Math.max(2.1, sr / freq - 0.5);
  const size = Math.ceil(period) + 16;
  const line = new Float32Array(size);
  let lp = 0;
  for (let i = 0; i < size; i++) {
    const w = Math.random() * 2 - 1;
    lp = lp * 0.45 + w * 0.55;
    line[i] = lp * (0.75 + 0.25 * Math.sin((i / period) * Math.PI));
  }
  // Feedback loss per round trip, aimed at about 4% amplitude after `seconds`.
  const damp = Math.pow(0.04, 1 / Math.max(1, freq * seconds));
  let w = 0;
  let last = 0;
  for (let i = 0; i < n; i++) {
    let r = w - period;
    if (r < 0) r += size;
    const r0 = Math.floor(r);
    const r1 = r0 + 1 >= size ? 0 : r0 + 1;
    const frac = r - r0;
    const s = line[r0] + (line[r1] - line[r0]) * frac;
    out[i] = s;
    line[w] = (s + last) * 0.5 * damp;
    last = s;
    w++;
    if (w >= size) w = 0;
  }
  const attack = Math.min(n, Math.floor(sr * 0.003));
  for (let i = 0; i < attack; i++) out[i] *= i / attack;
  const fade = Math.min(n, Math.floor(sr * 0.22));
  for (let i = 0; i < fade; i++) out[n - 1 - i] *= i / fade;
  return normalise(out, 0.88);
}

// Taiko skin: a pitch-dropping body plus a noise slap and a skin overtone.
function makeTaikoData(sr, kind) {
  const seconds = kind === 2 ? 1.05 : kind === 0 ? 0.24 : 0.7;
  const n = Math.floor(sr * seconds);
  const out = new Float32Array(n);
  const f0 = kind === 2 ? 96 : kind === 0 ? 880 : 168;
  const f1 = kind === 2 ? 42 : kind === 0 ? 620 : 82;
  const pitchDecay = kind === 2 ? 7 : 14;
  let phase = 0;
  let phase2 = 0;
  let nz = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const f = f1 + (f0 - f1) * Math.exp(-t * pitchDecay);
    phase += (TAU * f) / sr;
    phase2 += (TAU * f * 1.63) / sr;
    const env = Math.exp(-t * (kind === 2 ? 4.6 : 9));
    nz = nz * 0.9 + (Math.random() * 2 - 1) * 0.1;
    let s;
    if (kind === 0) {
      s = Math.sin(phase) * env * 0.45 + nz * Math.exp(-t * 90) * 0.55;
    } else {
      s = Math.sin(phase) * env * 0.85;
      s += Math.sin(phase2) * Math.exp(-t * 16) * 0.18;
      s += nz * Math.exp(-t * (kind === 2 ? 26 : 45)) * 0.5;
    }
    out[i] = s;
  }
  const fade = Math.min(n, Math.floor(sr * 0.08));
  for (let i = 0; i < fade; i++) out[n - 1 - i] *= i / fade;
  return normalise(out, 0.9);
}

// Inharmonic metal for wave clears and deaths.
function makeGongData(sr, base) {
  const seconds = 2.6;
  const n = Math.floor(sr * seconds);
  const out = new Float32Array(n);
  const partials = [1, 1.47, 2.13, 2.71, 3.58, 4.9];
  const decays = [1.9, 1.6, 1.35, 1.2, 0.95, 0.75];
  const amps = [0.55, 0.4, 0.3, 0.22, 0.14, 0.1];
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let s = 0;
    for (let p = 0; p < partials.length; p++) {
      const f = base * partials[p];
      const e = Math.exp(-t / decays[p]) * (1 - Math.exp(-t * 60));
      s += amps[p] * e * (Math.sin(TAU * f * t + p * 2.399) + 0.6 * Math.sin(TAU * f * 1.0031 * t));
    }
    out[i] = s;
  }
  return normalise(out, 0.8);
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this._ready = false;
    this._musicOn = true;
    this._sfxOn = true;
    this._musicVol = 1;
    this._sfxVol = 1;
    this._scene = 'none';

    this.master = null;
    this.musicGain = null;
    this.duckNode = null;
    this.sfxGain = null;

    this._voices = 0;
    this._buf = Object.create(null);
    this._drone = null;

    this._step = 0;
    this._nextStepTime = 0;
  }

  get ready() {
    return this._ready;
  }

  // Safe to call on every pointerdown: it only does real work once.
  init() {
    const AC = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
    if (!AC) return;

    if (!this.ctx) {
      try {
        this.ctx = new AC({ latencyHint: 'interactive' });
      } catch (e) {
        try {
          this.ctx = new AC();
        } catch (e2) {
          this.ctx = null;
          return;
        }
      }
      this._buildGraph();
      this._buildBuffers();
      this._startDrone();
      this._ready = true;
      this._applyMusicLevel(true);

      // The gong is expensive to render; build it when the thread is quiet.
      // Keep the receiver: detached window methods throw "Illegal invocation".
      try {
        const build = () => {
          try {
            this._gongBuffer();
          } catch (e) {
            /* non-critical */
          }
        };
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(build, { timeout: 2000 });
        } else {
          setTimeout(build, 300);
        }
      } catch (e) {
        /* non-critical */
      }
    }

    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      this._safeResume();
    }
  }

  _safeResume() {
    try {
      const p = this.ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) {
      /* ignore */
    }
  }

  _buildGraph() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.86;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = MIN_GAIN;
    this.duckNode = ctx.createGain();
    this.duckNode.gain.value = 1;
    this.musicGain.connect(this.duckNode);
    this.duckNode.connect(this.master);

    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = 0.72;
    this.sfxGain.connect(this.master);
  }

  _makeBuffer(data, rate) {
    const sr = rate || this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, data.length, sr);
    try {
      buf.copyToChannel(data, 0);
    } catch (e) {
      buf.getChannelData(0).set(data);
    }
    return buf;
  }

  _buildBuffers() {
    const sr = this.ctx.sampleRate;
    this._buf.white = this._makeBuffer(makeNoiseData(Math.floor(sr * 2), 'white'));
    this._buf.pink = this._makeBuffer(makeNoiseData(Math.floor(sr * 2), 'pink'));
    this._buf.brown = this._makeBuffer(makeNoiseData(Math.floor(sr * 1.5), 'brown'));
    this._buf.pluckLow = this._makeBuffer(makePluckData(sr, 146.83, 2.0));
    this._buf.pluckMid = this._makeBuffer(makePluckData(sr, 293.66, 2.0));
    this._buf.pluckHigh = this._makeBuffer(makePluckData(sr, 587.33, 1.8));
    this._buf.taikoLow = this._makeBuffer(makeTaikoData(sr, 2));
    this._buf.taikoMid = this._makeBuffer(makeTaikoData(sr, 1));
    this._buf.rim = this._makeBuffer(makeTaikoData(sr, 0));
  }

  _gongBuffer() {
    if (!this._buf.gong) this._buf.gong = this._makeBuffer(makeGongData(22050, 92), 22050);
    return this._buf.gong;
  }

  _startDrone() {
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const sum = this._gain(0.9);
    const lp = this._filter('lowpass', 420, 0.5);
    const trem = this._gain(0.8);
    const level = this._gain(MIN_GAIN);
    sum.connect(lp);
    lp.connect(trem);
    trem.connect(level);
    level.connect(this.musicGain);

    const oscs = [];
    const roots = [
      [73.42, 0.5, 'sine'],
      [110.0, 0.22, 'triangle'],
      [36.71, 0.26, 'sine'],
      [146.83, 0.05, 'sawtooth'],
    ];
    for (let i = 0; i < roots.length; i++) {
      const [f, a, type] = roots[i];
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const g = this._gain(a);
      o.connect(g);
      g.connect(sum);
      o.start(t0);
      oscs.push(o);
    }

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.063;
    const lfoAmt = this._gain(0.22);
    lfo.connect(lfoAmt);
    lfoAmt.connect(trem.gain);
    lfo.start(t0);

    const drift = ctx.createOscillator();
    drift.frequency.value = 0.021;
    const driftAmt = this._gain(140);
    drift.connect(driftAmt);
    driftAmt.connect(lp.frequency);
    drift.start(t0);

    this._drone = { level, lp, oscs };
  }

  // ----- transport -------------------------------------------------------

  setScene(scene) {
    if (!scene || !(scene in SCENE_GAIN)) return;
    const changed = scene !== this._scene;
    this._scene = scene;
    if (!this._ready) return;
    this._applyMusicLevel(false);
    if (changed && this._musicOn && scene !== 'none') {
      this._nextStepTime = this.ctx.currentTime + 0.06;
    }
    if (scene === 'none') this._nextStepTime = 0;
  }

  setEnabled(flags) {
    if (!flags) return;
    if (typeof flags.music === 'boolean') this._musicOn = flags.music;
    if (typeof flags.sfx === 'boolean') this._sfxOn = flags.sfx;
    if (typeof flags.musicVol === 'number' && Number.isFinite(flags.musicVol)) {
      this._musicVol = clamp(flags.musicVol, 0, 1);
    }
    if (typeof flags.sfxVol === 'number' && Number.isFinite(flags.sfxVol)) {
      this._sfxVol = clamp(flags.sfxVol, 0, 1);
    }
    if (!this._ready) return;
    this._applyMusicLevel(false);
    if (this.sfxGain) {
      const target = 0.72 * this._sfxVol;
      try {
        this.sfxGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
      } catch (e) {
        this.sfxGain.gain.value = target;
      }
    }
    if (this._musicOn && this._scene !== 'none') {
      this._nextStepTime = Math.max(this._nextStepTime, this.ctx.currentTime + 0.06);
    }
  }

  _applyMusicLevel(instant) {
    if (!this._ready) return;
    const t = this.ctx.currentTime;
    const base = SCENE_GAIN[this._scene] || MIN_GAIN;
    const target = this._musicOn ? Math.max(MIN_GAIN, base * this._musicVol) : MIN_GAIN;
    const mg = this.musicGain.gain;
    try {
      mg.cancelScheduledValues(t);
    } catch (e) {
      /* older browsers */
    }
    if (instant) mg.setValueAtTime(target, t);
    else mg.setTargetAtTime(target, t, 0.35);

    if (this._drone) {
      const droneBase = !this._musicOn
        ? MIN_GAIN
        : this._scene === 'hub'
          ? 0.1
          : this._scene === 'run'
            ? 0.13
            : this._scene === 'boss'
              ? 0.155
              : MIN_GAIN;
      const droneTarget = Math.max(MIN_GAIN, droneBase * this._musicVol);
      this._drone.level.gain.setTargetAtTime(droneTarget, t, 0.5);
      const fifth = this._scene === 'boss' ? 116.54 : 110;
      this._drone.oscs[1].frequency.setTargetAtTime(fifth, t, 0.8);
    }
  }

  duck(strength = 1) {
    if (!this._ready || !this.duckNode) return;
    const s = clamp(strength, 0, 1);
    if (s <= 0.001) return;
    const t = this.ctx.currentTime;
    const g = this.duckNode.gain;
    try {
      if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(t);
      else g.cancelScheduledValues(t);
    } catch (e) {
      /* ignore */
    }
    g.setTargetAtTime(1 - 0.72 * s, t, 0.022);
    g.setTargetAtTime(1, t + 0.1, 0.16);
  }

  suspend() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    try {
      const p = this.ctx.suspend();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) {
      /* ignore */
    }
  }

  resume() {
    if (this.ctx && this.ctx.state !== 'running') this._safeResume();
  }

  // ----- music scheduler -------------------------------------------------

  update() {
    if (!this._ready) return;
    const ctx = this.ctx;
    if (ctx.state !== 'running') return;
    if (!this._musicOn || this._scene === 'none') {
      this._nextStepTime = 0;
      return;
    }
    const now = ctx.currentTime;
    if (!this._nextStepTime || this._nextStepTime < now - 0.4) {
      this._nextStepTime = now + 0.06;
    }
    const horizon = now + 0.25;
    let guard = 0;
    while (this._nextStepTime < horizon && guard++ < 24) {
      const t = this._nextStepTime;
      if (t > now + 0.01) this._scheduleStep(this._step, t);
      this._step = (this._step + 1) % 64;
      this._nextStepTime += this._stepDuration();
    }
  }

  _stepDuration() {
    const bpm = this._scene === 'boss' ? 68 : this._scene === 'hub' ? 50 : 58;
    return 60 / bpm / 4;
  }

  _scheduleStep(step, t) {
    const scene = this._scene;
    const s = step % 16;
    const bar = Math.floor(step / 16) % 4;
    if (scene !== 'hub') this._taikoStep(s, t, scene);

    const phrases = scene === 'hub' ? HUB_PHRASES : scene === 'boss' ? BOSS_PHRASES : RUN_PHRASES;
    const phrase = phrases[bar % phrases.length];
    for (let i = 0; i < phrase.length; i++) {
      if (phrase[i][0] !== s) continue;
      this._koto(t, phrase[i][1], scene);
      if (scene === 'boss' && Math.random() < 0.16) {
        this._koto(t + this._stepDuration() * 0.5, phrase[i][1] + 2, scene);
      }
    }
  }

  _koto(t, index, scene) {
    const idx = clamp(index, 0, KOTO.length - 1);
    const freq = KOTO[idx];
    const which = freq < 210 ? 'low' : freq > 430 ? 'high' : 'mid';
    const base = which === 'low' ? 146.83 : which === 'high' ? 587.33 : KOTO_BASE;
    const rate = clamp(freq / base, 0.6, 2.2);
    const gain =
      (scene === 'hub' ? 0.3 : scene === 'boss' ? 0.3 : 0.36) * (0.85 + Math.random() * 0.3);
    const pan = (Math.random() * 2 - 1) * 0.35;
    this._pluck(t, rate, gain, which, this.musicGain, pan);
  }

  _taikoStep(s, t, scene) {
    const value = (scene === 'boss' ? TAIKO_BOSS : TAIKO_RUN)[s];
    if (!value) return;
    if (value === 2) {
      this._taikoHit(t, 'low', 0.55, 0.72 + Math.random() * 0.06);
      this._taikoHit(t, 'mid', 0.26, 1.0);
    } else {
      this._taikoHit(t, 'mid', 0.3, 0.97 + Math.random() * 0.08);
      if (scene === 'boss' && Math.random() < 0.3) this._taikoHit(t + 0.02, 'rim', 0.1, 1.04);
    }
  }

  _taikoHit(t, which, gain, rate = 1, dest) {
    const buf = which === 'low' ? this._buf.taikoLow : which === 'rim' ? this._buf.rim : this._buf.taikoMid;
    if (!buf) return;
    const src = this._src(buf, rate);
    const g = this._gain(MIN_GAIN);
    const dur = buf.duration / rate;
    g.gain.setValueAtTime(MIN_GAIN, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.003);
    g.gain.setValueAtTime(gain, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(MIN_GAIN, t + dur);
    src.connect(g);
    g.connect(dest || this.musicGain);
    src.start(t);
    src.stop(t + dur + 0.01);
  }

  // ----- sfx -------------------------------------------------------------

  sfx(name, opts) {
    if (!this._ready || !this._sfxOn || this._sfxVol <= 0.001 || !this.ctx) return;
    if (this.ctx.state === 'closed') return;
    if (this._voices > MAX_VOICES) return;
    const o = opts || {};
    const gain = clamp(o.gain == null ? 1 : o.gain, 0, 1);
    const pitch = clamp(o.pitch == null ? 1 : o.pitch, 0.4, 4);
    const t = this.ctx.currentTime + 0.002;
    try {
      switch (name) {
        case 'launch':
          this._launch(t, gain, pitch);
          break;
        case 'tick':
          this._tick(t, gain, pitch);
          break;
        case 'skip':
          this._skip(t, gain, pitch);
          break;
        case 'perfect':
          this._perfect(t, gain, pitch);
          break;
        case 'splat':
          this._splat(t, gain, pitch);
          break;
        case 'tear':
          this._tear(t, gain, pitch);
          break;
        case 'kill':
          this._kill(t, gain, pitch);
          break;
        case 'shock':
          this._shock(t, gain, pitch);
          break;
        case 'breach':
          this._breach(t, gain, pitch);
          break;
        case 'shoot':
          this._shoot(t, gain, pitch);
          break;
        case 'hit':
          this._hit(t, gain, pitch);
          break;
        case 'pickup':
          this._pickup(t, gain, pitch);
          break;
        case 'sink':
          this._sink(t, gain, pitch);
          break;
        case 'death':
          this._death(t, gain, pitch);
          break;
        case 'wave':
          this._wave(t, gain, pitch);
          break;
        case 'upgrade':
          this._upgrade(t, gain, pitch);
          break;
        case 'ui':
          this._ui(t, gain, pitch);
          break;
        case 'tsunami':
          this._tsunami(t, gain, pitch);
          break;
        case 'ghost':
          this._ghost(t, gain, pitch);
          break;
        case 'boss':
          this._boss(t, gain, pitch);
          break;
        default:
          break;
      }
    } catch (e) {
      // Audio must never break the game.
    }
  }

  _launch(t, gain, pitch) {
    this._noiseBurst(t, {
      which: 'white',
      dur: 0.34,
      f0: 420 * pitch,
      f1: 2400 * pitch,
      q: 0.9,
      gain: 0.26 * gain,
      attack: 0.07,
    });
    this._noiseBurst(t, {
      which: 'pink',
      dur: 0.26,
      f0: 700,
      f1: 200,
      type: 'lowpass',
      q: 0.5,
      gain: 0.16 * gain,
      attack: 0.02,
    });
  }

  _tick(t, gain, pitch) {
    this._noiseBurst(t, {
      which: 'white',
      dur: 0.02,
      f0: 3100 * pitch,
      q: 2.2,
      gain: 0.055 * gain,
      attack: 0.001,
    });
    this._tone(t, 1750 * pitch, 1550 * pitch, 0.018, 0.025 * gain, 'sine', 0.001);
  }

  _skip(t, gain, pitch) {
    const p = pitch * (0.96 + Math.random() * 0.08);
    this._noiseBurst(t, {
      which: 'pink',
      dur: 0.13,
      f0: 2300 * p,
      q: 0.9,
      gain: 0.46 * gain,
      attack: 0.003,
    });
    this._tone(t, 92 * p, 44 * p, 0.16, 0.5 * gain, 'sine', 0.004);
    this._noiseBurst(t, {
      which: 'white',
      dur: 0.045,
      f0: 5400 * p,
      q: 0.7,
      gain: 0.08 * gain,
      attack: 0.001,
    });
  }

  _perfect(t, gain, pitch) {
    this._skip(t, gain * 0.85, pitch);
    const rate = clamp(1.5 * pitch, 0.6, 3.2);
    this._pluck(t + 0.004, rate, 0.5 * gain, 'mid', this.sfxGain, 0);
    this._tone(t + 0.014, 2637 * pitch, 2600 * pitch, 0.3, 0.05 * gain, 'sine', 0.002);
    this._tone(t + 0.024, 3520 * pitch, 3480 * pitch, 0.22, 0.03 * gain, 'sine', 0.002);
  }

  _splat(t, gain, pitch) {
    this._noiseBurst(t, {
      which: 'pink',
      dur: 0.24,
      f0: 950 * pitch,
      f1: 260,
      type: 'lowpass',
      q: 0.6,
      gain: 0.36 * gain,
      attack: 0.004,
    });
    this._tone(t + 0.004, 330 * pitch, 70, 0.2, 0.24 * gain, 'sine', 0.003);
    this._tone(t + 0.01, 520 * pitch, 180, 0.06, 0.08 * gain, 'triangle', 0.002);
  }

  _tear(t, gain, pitch) {
    const src = this._src(this._buf.white);
    const f = this._filter('bandpass', 2800 * pitch, 1.4);
    const g = this._gain(MIN_GAIN);
    const peak = 0.26 * gain;
    g.gain.setValueAtTime(MIN_GAIN, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.004);
    g.gain.linearRampToValueAtTime(peak * 0.12, t + 0.032);
    g.gain.linearRampToValueAtTime(peak * 0.8, t + 0.052);
    g.gain.linearRampToValueAtTime(peak * 0.25, t + 0.09);
    g.gain.linearRampToValueAtTime(MIN_GAIN, t + 0.15);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random() * 1.4);
    src.stop(t + 0.17);
  }

  _kill(t, gain, pitch) {
    this._splat(t, gain * 0.9, pitch);
    this._tear(t + 0.008, gain, pitch * 1.05);
    this._tone(t + 0.01, 120, 42, 0.24, 0.26 * gain, 'sine', 0.004);
    if (gain > 0.7) this._taikoHit(t, 'mid', 0.16 * gain, 0.9, this.sfxGain);
  }

  _shock(t, gain, pitch) {
    this._noiseBurst(t, {
      which: 'pink',
      dur: 0.6,
      f0: 1300 * pitch,
      f1: 140,
      type: 'lowpass',
      q: 0.7,
      gain: 0.32 * gain,
      attack: 0.02,
    });
    this._tone(t, 64 * pitch, 29, 0.55, 0.5 * gain, 'sine', 0.01);
    this._noiseBurst(t + 0.02, {
      which: 'white',
      dur: 0.3,
      f0: 240,
      f1: 900,
      q: 1.1,
      gain: 0.06 * gain,
      attack: 0.03,
    });
  }

  _breach(t, gain, pitch) {
    this._noiseBurst(t, {
      which: 'white',
      dur: 0.4,
      f0: 340 * pitch,
      f1: 2600 * pitch,
      q: 1.2,
      gain: 0.3 * gain,
      attack: 0.06,
    });
    this._tone(t, 160, 460, 0.36, 0.12 * gain, 'sine', 0.05);
    this._noiseBurst(t + 0.3, {
      which: 'pink',
      dur: 0.26,
      f0: 1500,
      f1: 420,
      type: 'lowpass',
      q: 0.6,
      gain: 0.24 * gain,
      attack: 0.004,
    });
  }

  _shoot(t, gain, pitch) {
    this._tone(t, 720 * pitch, 280 * pitch, 0.12, 0.14 * gain, 'sine', 0.003);
    this._noiseBurst(t, {
      which: 'white',
      dur: 0.03,
      f0: 2600,
      q: 1.5,
      gain: 0.035 * gain,
      attack: 0.001,
    });
  }

  _hit(t, gain, pitch) {
    this._noiseBurst(t, {
      which: 'pink',
      dur: 0.2,
      f0: 520 * pitch,
      f1: 170,
      type: 'lowpass',
      q: 0.6,
      gain: 0.4 * gain,
      attack: 0.004,
    });
    this._tone(t, 150 * pitch, 52, 0.3, 0.36 * gain, 'sine', 0.004);
    this._noiseBurst(t + 0.02, {
      which: 'brown',
      dur: 0.35,
      f0: 300,
      f1: 120,
      type: 'lowpass',
      q: 0.8,
      gain: 0.2 * gain,
      attack: 0.02,
    });
  }

  _pickup(t, gain, pitch) {
    this._tone(t, 1318.5 * pitch, 1318.5 * pitch, 0.3, 0.09 * gain, 'sine', 0.002);
    this._tone(t + 0.006, 1975.5 * pitch, 1975.5 * pitch, 0.24, 0.055 * gain, 'sine', 0.002);
    this._tone(t + 0.01, 3951 * pitch, 3951 * pitch, 0.1, 0.014 * gain, 'sine', 0.001);
  }

  _sink(t, gain, pitch) {
    this._tone(t, 190 * pitch, 48, 1.0, 0.32 * gain, 'sine', 0.02);
    this._noiseBurst(t, {
      which: 'brown',
      dur: 1.1,
      f0: 600,
      f1: 200,
      type: 'lowpass',
      q: 0.7,
      gain: 0.18 * gain,
      attack: 0.05,
    });
    const bubbles = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < bubbles; i++) {
      const bt = t + 0.14 + Math.random() * 0.65;
      const bf = 420 + Math.random() * 520;
      this._tone(bt, bf, bf * 1.5, 0.07, 0.045 * gain, 'sine', 0.004);
    }
  }

  _death(t, gain, pitch) {
    this._taikoHit(t, 'low', 0.62 * gain, 0.7 * pitch, this.sfxGain);
    this._tone(t, 60, 32, 1.3, 0.3 * gain, 'sine', 0.02);
    const gong = this._gongBuffer();
    if (gong) {
      const src = this._src(gong, 0.8);
      const g = this._gain(MIN_GAIN);
      g.gain.setValueAtTime(MIN_GAIN, t);
      g.gain.linearRampToValueAtTime(0.34 * gain, t + 0.02);
      g.gain.linearRampToValueAtTime(MIN_GAIN, t + 2.2);
      src.connect(g);
      g.connect(this.sfxGain);
      src.start(t);
      src.stop(t + 2.3);
    }
    this._noiseBurst(t, {
      which: 'brown',
      dur: 1.2,
      f0: 400,
      f1: 80,
      type: 'lowpass',
      q: 0.6,
      gain: 0.2 * gain,
      attack: 0.03,
    });
  }

  _wave(t, gain, pitch) {
    const gong = this._gongBuffer();
    if (gong) {
      const src = this._src(gong, 1.0 * pitch);
      const g = this._gain(MIN_GAIN);
      const dur = gong.duration / (1.0 * pitch);
      g.gain.setValueAtTime(MIN_GAIN, t);
      g.gain.linearRampToValueAtTime(0.38 * gain, t + 0.015);
      g.gain.exponentialRampToValueAtTime(MIN_GAIN, t + dur);
      src.connect(g);
      g.connect(this.sfxGain);
      src.start(t);
      src.stop(t + dur + 0.02);
    }
    this._pluck(t + 0.03, 0.9, 0.3 * gain, 'mid', this.sfxGain, 0.1);
    this._pluck(t + 0.2, 1.35, 0.24 * gain, 'high', this.sfxGain, -0.15);
    this._tone(t + 0.24, 2637, 2637, 0.4, 0.04 * gain, 'sine', 0.02);
  }

  _upgrade(t, gain, pitch) {
    this._pluck(t, 1.1 * pitch, 0.3 * gain, 'mid', this.sfxGain, -0.2);
    this._pluck(t + 0.16, 1.65 * pitch, 0.28 * gain, 'high', this.sfxGain, 0.2);
    this._tone(t + 0.2, 2637, 2600, 0.35, 0.04 * gain, 'sine', 0.01);
  }

  _ui(t, gain, pitch) {
    this._noiseBurst(t, {
      which: 'white',
      dur: 0.018,
      f0: 1900 * pitch,
      q: 1.4,
      gain: 0.06 * gain,
      attack: 0.001,
    });
    this._tone(t, 620 * pitch, 560, 0.06, 0.06 * gain, 'sine', 0.002);
  }

  _tsunami(t, gain, pitch) {
    this._noiseBurst(t, {
      which: 'pink',
      dur: 1.8,
      f0: 280,
      f1: 1600,
      type: 'lowpass',
      q: 0.7,
      gain: 0.42 * gain,
      attack: 0.25,
    });
    this._noiseBurst(t + 0.5, {
      which: 'brown',
      dur: 1.3,
      f0: 700,
      f1: 120,
      type: 'lowpass',
      q: 0.6,
      gain: 0.3 * gain,
      attack: 0.1,
    });
    this._tone(t, 68, 36, 1.5, 0.3 * gain, 'sine', 0.2);
  }

  _ghost(t, gain, pitch) {
    const src = this._src(this._buf.pink);
    const f = this._filter('bandpass', 500, 1.0);
    f.frequency.exponentialRampToValueAtTime(3200 * pitch, t + 0.75);
    const g = this._gain(MIN_GAIN);
    g.gain.setValueAtTime(MIN_GAIN, t);
    g.gain.linearRampToValueAtTime(0.24 * gain, t + 0.6);
    g.gain.exponentialRampToValueAtTime(MIN_GAIN, t + 1.1);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random());
    src.stop(t + 1.15);
    this._tone(t + 0.1, 440, 880, 0.8, 0.06 * gain, 'sine', 0.3);
    this._pluck(t + 0.7, 1.8, 0.16 * gain, 'high', this.sfxGain, 0);
  }

  _boss(t, gain, pitch) {
    const lp = this._filter('lowpass', 200 * pitch, 0.9);
    const g = this._gain(MIN_GAIN);
    g.gain.setValueAtTime(MIN_GAIN, t);
    g.gain.linearRampToValueAtTime(0.22 * gain, t + 0.3);
    g.gain.exponentialRampToValueAtTime(MIN_GAIN, t + 1.5);
    lp.connect(g);
    g.connect(this.sfxGain);
    for (let i = 0; i < 2; i++) {
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime((46 + i * 1.7) * pitch, t);
      o.frequency.exponentialRampToValueAtTime((32 + i * 1.4) * pitch, t + 1.4);
      const og = this._gain(i === 0 ? 1 : 0.7);
      o.connect(og);
      og.connect(lp);
      o.start(t);
      o.stop(t + 1.55);
      this._trackOsc(o);
    }
    this._noiseBurst(t + 0.05, {
      which: 'brown',
      dur: 1.3,
      f0: 260 * pitch,
      f1: 90,
      type: 'lowpass',
      q: 0.8,
      gain: 0.24 * gain,
      attack: 0.15,
    });
    this._taikoHit(t + 1.0, 'low', 0.3 * gain, 0.6, this.sfxGain);
  }

  // ----- small synthesis helpers ----------------------------------------

  _gain(value) {
    const g = this.ctx.createGain();
    g.gain.value = value;
    return g;
  }

  _filter(type, freq, q) {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  _src(buffer, rate) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate || 1;
    this._voices++;
    src.onended = () => {
      this._voices = Math.max(0, this._voices - 1);
      try {
        src.disconnect();
      } catch (e) {
        /* ignore */
      }
    };
    return src;
  }

  _trackOsc(osc) {
    this._voices++;
    osc.onended = () => {
      this._voices = Math.max(0, this._voices - 1);
      try {
        osc.disconnect();
      } catch (e) {
        /* ignore */
      }
    };
  }

  _tone(t, f0, f1, dur, gain, type, attack) {
    const o = this.ctx.createOscillator();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(Math.max(18, f0), t);
    if (f1 && Math.abs(f1 - f0) > 0.5) {
      o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + dur);
    }
    const g = this._gain(MIN_GAIN);
    const a = Math.min(attack == null ? 0.004 : attack, dur * 0.4);
    g.gain.setValueAtTime(MIN_GAIN, t);
    g.gain.exponentialRampToValueAtTime(Math.max(MIN_GAIN, gain), t + Math.max(0.001, a));
    g.gain.exponentialRampToValueAtTime(MIN_GAIN, t + dur);
    o.connect(g);
    g.connect(this.sfxGain);
    o.start(t);
    o.stop(t + dur + 0.03);
    this._trackOsc(o);
    return o;
  }

  // One-shot filtered noise. The filter can sweep from f0 to f1.
  _noiseBurst(t, cfg) {
    const c = cfg || {};
    const dur = c.dur || 0.15;
    const attack = Math.min(c.attack == null ? 0.004 : c.attack, dur * 0.5);
    const src = this._src(this._buf[c.which || 'white']);
    const f = this._filter(c.type || 'bandpass', c.f0 || 1200, c.q == null ? 0.8 : c.q);
    if (c.f1 != null && c.f1 !== c.f0) {
      f.frequency.exponentialRampToValueAtTime(Math.max(30, c.f1), t + dur);
    }
    const g = this._gain(MIN_GAIN);
    const peak = Math.max(MIN_GAIN, c.gain == null ? 0.2 : c.gain);
    g.gain.setValueAtTime(MIN_GAIN, t);
    g.gain.exponentialRampToValueAtTime(peak, t + Math.max(0.001, attack));
    g.gain.exponentialRampToValueAtTime(MIN_GAIN, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random() * 1.4);
    src.stop(t + dur + 0.03);
    return src;
  }

  // Pluck a cached string buffer. Returns the source so callers can automate.
  _pluck(t, rate, gain, which, dest, pan) {
    const buffer = this._buf[which] || this._buf.pluckMid;
    if (!buffer) return null;
    const dur = Math.min(3.0, buffer.duration / rate);
    const src = this._src(buffer, rate);
    const g = this._gain(MIN_GAIN);
    g.gain.setValueAtTime(MIN_GAIN, t);
    g.gain.exponentialRampToValueAtTime(Math.max(MIN_GAIN, gain), t + 0.004);
    g.gain.exponentialRampToValueAtTime(MIN_GAIN, t + dur);
    const lp = this._filter('lowpass', 6000, 0.4);
    let node = src;
    if (pan && typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      src.connect(p);
      node = p;
    }
    node.connect(lp);
    lp.connect(g);
    g.connect(dest || this.sfxGain);
    src.start(t);
    src.stop(t + dur + 0.01);
    return src;
  }
}

export const audio = new AudioEngine();
