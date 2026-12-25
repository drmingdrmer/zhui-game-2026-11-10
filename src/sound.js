// Recorded gun, pump, blast and flame sounds. If a clip has not loaded, the old synthesized bang still plays.
// Pistol and shotgun clips are shots cut from The Free Firearm Sound Library, CC0.
// The pump is zer0_sol's shotgun rack, the blast is a BigSoundBank firecracker, and the flame is a blowtorch roar.

const CLIPS = {
  pistol: ['assets/sfx/pistol-1.ogg', 'assets/sfx/pistol-2.ogg', 'assets/sfx/pistol-3.ogg'],
  shotgun: ['assets/sfx/shotgun-1.ogg', 'assets/sfx/shotgun-2.ogg', 'assets/sfx/shotgun-3.ogg'],
  pump: ['assets/sfx/pump.ogg'],
  blast: ['assets/sfx/blast.ogg'],
  flame: ['assets/sfx/flame.ogg'],
};
const GAIN = { pistol: 0.9, shotgun: 1, pump: 0.55, blast: 1, flame: 0.42 };

const pending = Object.fromEntries(Object.values(CLIPS).flat().map((url) => [url, fetch(url).then((r) => r.arrayBuffer())]));
const buffers = {};
const last = {};
let ctx;
let master;
let flameGain;
let flameSrc;
let loading;

function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createDynamicsCompressor();
    master.threshold.value = -10;
    master.ratio.value = 3;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function load() {
  loading ??= Promise.all(Object.entries(CLIPS).map(async ([kind, urls]) => {
    buffers[kind] = await Promise.all(urls.map(async (url) => audio().decodeAudioData((await pending[url]).slice(0))));
  })).catch(() => {});
  return loading;
}

function noise(seconds) {
  const buffer = audio().createBuffer(1, Math.ceil(audio().sampleRate * seconds), audio().sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function burst({ seconds, type, freq, gain, decay, q = 1 }) {
  const c = audio();
  const src = c.createBufferSource();
  src.buffer = noise(seconds);
  const filter = c.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const amp = c.createGain();
  const t = c.currentTime;
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.001, t + decay);
  src.connect(filter).connect(amp).connect(master);
  src.start(t);
  src.stop(t + seconds);
}

function tone(freq, seconds, gain, end = freq) {
  const c = audio();
  const osc = c.createOscillator();
  const amp = c.createGain();
  const t = c.currentTime;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(end, t + seconds);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  osc.connect(amp).connect(master);
  osc.start(t);
  osc.stop(t + seconds);
}

function synth(kind) {
  if (kind === 'pistol') {
    burst({ seconds: 0.14, type: 'bandpass', freq: 540, gain: 0.46, decay: 0.12, q: 0.5 });
    burst({ seconds: 0.025, type: 'highpass', freq: 2400, gain: 0.12, decay: 0.016 });
    tone(160, 0.1, 0.16, 80);
    return;
  }
  if (kind === 'shotgun') {
    burst({ seconds: 0.34, type: 'lowpass', freq: 650, gain: 0.6, decay: 0.28 });
    tone(70, 0.24, 0.45);
    return;
  }
  if (kind === 'blast') {
    burst({ seconds: 0.7, type: 'lowpass', freq: 380, gain: 0.75, decay: 0.55 });
    tone(46, 0.5, 0.55);
  }
}

function clip(kind, when = 0) {
  const list = buffers[kind];
  if (!list?.length) return false;
  let i = Math.floor(Math.random() * list.length);
  if (list.length > 1 && i === last[kind]) i = (i + 1) % list.length;
  last[kind] = i;
  const c = audio();
  const src = c.createBufferSource();
  src.buffer = list[i];
  src.playbackRate.value = 0.97 + Math.random() * 0.06;
  const amp = c.createGain();
  amp.gain.value = GAIN[kind];
  src.connect(amp).connect(master);
  src.start(c.currentTime + when);
  return true;
}

export function unlock() {
  audio();
  load();
}

export function play(kind) {
  audio();
  load();
  if (!clip(kind)) synth(kind);
  if (kind === 'shotgun' && buffers.pump) clip('pump', 0.12);
}

export function flame(on) {
  if (!ctx && !on) return;
  const c = audio();
  load();
  if (!flameGain) {
    flameGain = c.createGain();
    flameGain.gain.value = 0;
    flameGain.connect(master);
  }
  if (buffers.flame && flameSrc?.buffer !== buffers.flame[0]) {
    flameSrc?.stop();
    flameSrc = c.createBufferSource();
    flameSrc.buffer = buffers.flame[0];
    flameSrc.loop = true;
    flameSrc.connect(flameGain);
    flameSrc.start();
  } else if (!flameSrc) {
    const src = c.createBufferSource();
    src.buffer = noise(1);
    src.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 850;
    filter.Q.value = 0.6;
    src.connect(filter).connect(flameGain);
    src.start();
    flameSrc = src;
  }
  flameGain.gain.setTargetAtTime(on ? GAIN.flame : 0, c.currentTime, 0.05);
  if (on && !buffers.flame) load().then(() => buffers.flame && flame(true));
}
