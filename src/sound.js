// Gun, flame and blast sounds, built in the browser so the page needs no audio files.
// The pistol is a short bang. The shotgun is a longer low boom. The flamethrower is a looping hiss.
// A blast is a low boom under a burst of noise.

let ctx;
let flameGain;

function audio() {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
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
  src.connect(filter).connect(amp).connect(c.destination);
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
  osc.connect(amp).connect(c.destination);
  osc.start(t);
  osc.stop(t + seconds);
}

export function unlock() {
  audio();
}

export function play(kind) {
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
  burst({ seconds: 0.7, type: 'lowpass', freq: 380, gain: 0.75, decay: 0.55 });
  tone(46, 0.5, 0.55);
}

export function flame(on) {
  if (!ctx && !on) return;
  const c = audio();
  if (!flameGain) {
    const src = c.createBufferSource();
    src.buffer = noise(1);
    src.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 850;
    filter.Q.value = 0.6;
    flameGain = c.createGain();
    flameGain.gain.value = 0;
    src.connect(filter).connect(flameGain).connect(c.destination);
    src.start();
  }
  flameGain.gain.setTargetAtTime(on ? 0.16 : 0, c.currentTime, 0.05);
}
