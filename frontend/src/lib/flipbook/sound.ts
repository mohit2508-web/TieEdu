/**
 * Page-turn sound for flipbooks, synthesised with WebAudio: a short burst of
 * filtered noise that sweeps down like paper sliding, then a soft low thump
 * as the page lands. No audio files ship, and every turn sounds a little
 * different. Browsers allow sound only after a user gesture; a page turn is
 * one. Never throws: sound is decoration.
 */

const PREF_KEY = 'tieedu_flipbook_sound';

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;

const audio = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  return ctx;
};

const noiseBuffer = (c: AudioContext): AudioBuffer => {
  if (noise) return noise;
  const len = Math.floor(c.sampleRate * 0.6);
  noise = c.createBuffer(1, len, c.sampleRate);
  const d = noise.getChannelData(0);
  // pinkish noise: a running average keeps the hiss soft, like paper
  let last = 0;
  for (let i = 0; i < len; i++) {
    last = 0.86 * last + 0.14 * (Math.random() * 2 - 1);
    d[i] = last * 3;
  }
  return noise;
};

export const flipSoundOn = (): boolean => {
  try {
    return window.localStorage.getItem(PREF_KEY) !== 'off';
  } catch {
    return true;
  }
};

export const setFlipSound = (on: boolean): void => {
  try {
    window.localStorage.setItem(PREF_KEY, on ? 'on' : 'off');
  } catch {
    /* private mode: the choice lasts for this visit */
  }
};

/** One page turn. `heavy` is for the hard cover. */
export function playPageTurn(heavy = false): void {
  try {
    const c = audio();
    if (!c) return;
    if (c.state === 'suspended') void c.resume();
    const t = c.currentTime + 0.01;
    const dur = heavy ? 0.5 : 0.36 + Math.random() * 0.08;

    const src = c.createBufferSource();
    src.buffer = noiseBuffer(c);
    src.playbackRate.value = 0.9 + Math.random() * 0.25;

    const band = c.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.9;
    band.frequency.setValueAtTime(heavy ? 1800 : 3200 + Math.random() * 600, t);
    band.frequency.exponentialRampToValueAtTime(heavy ? 420 : 700, t + dur);

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(heavy ? 0.5 : 0.32, t + 0.03);
    g.gain.exponentialRampToValueAtTime(heavy ? 0.22 : 0.12, t + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(band).connect(g).connect(c.destination);
    src.start(t);
    src.stop(t + dur + 0.05);

    // the page lands
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(heavy ? 110 : 150, t + dur * 0.8);
    o.frequency.exponentialRampToValueAtTime(60, t + dur + 0.12);
    const og = c.createGain();
    og.gain.setValueAtTime(0.0001, t + dur * 0.8);
    og.gain.exponentialRampToValueAtTime(heavy ? 0.35 : 0.12, t + dur * 0.85);
    og.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.14);
    o.connect(og).connect(c.destination);
    o.start(t + dur * 0.8);
    o.stop(t + dur + 0.16);
  } catch {
    /* silent */
  }
}
