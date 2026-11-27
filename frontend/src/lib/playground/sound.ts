/**
 * Tiny playground sounds made with WebAudio (no files to load): a soft tick
 * when Run starts, a happy chime for stars and a gentle low note for "try
 * again". Off when the child mutes it (remembered on this device).
 */

const KEY = 'tieedu.pg.sound';
let ctx: AudioContext | null = null;

export function soundOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* storage off: the choice lasts for this page */
  }
}

function tone(freq: number, at: number, dur: number, type: OscillatorType = 'sine', gain = 0.08) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, ctx.currentTime + at);
  g.gain.linearRampToValueAtTime(gain, ctx.currentTime + at + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + at);
  o.stop(ctx.currentTime + at + dur + 0.05);
}

export function play(kind: 'run' | 'win' | 'good' | 'oops' | 'snap') {
  if (typeof window === 'undefined' || !soundOn()) return;
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    if (kind === 'run') tone(660, 0, 0.12, 'triangle');
    else if (kind === 'snap') tone(880, 0, 0.06, 'square', 0.03);
    else if (kind === 'good') [523, 659].forEach((f, i) => tone(f, i * 0.12, 0.25, 'triangle'));
    else if (kind === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.35, 'triangle'));
    else tone(220, 0, 0.35, 'sine', 0.06);
  } catch {
    /* audio blocked: stay silent */
  }
}
