/**
 * Page-turn sound for flipbooks, synthesised with WebAudio, so no audio
 * files ship. A real page turn has three parts, and so does this one:
 *
 *   1. lift    a short dry crinkle as the corner leaves the stack
 *   2. sweep   soft paper air that travels right to left with the page
 *              (stereo pan), with a few tiny crackles of paper fibre
 *   3. land    a muffled "flap" as the page settles on the other side
 *
 * The hard cover is heavier: lower sweep and a soft woody knock. Every turn
 * is slightly different (timing, pitch, crackles) so it never sounds looped.
 * Browsers allow sound only after a user gesture; a page turn is one.
 * Never throws: sound is decoration.
 */

const PREF_KEY = 'tieedu_flipbook_sound';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;

const audio = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    // a gentle compressor keeps quick page flips from getting harsh
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(comp).connect(ctx.destination);
  }
  return ctx;
};

/** Soft "brown-ish" noise: paper hiss without the harsh top end of white noise. */
const noiseBuffer = (c: AudioContext): AudioBuffer => {
  if (noise) return noise;
  const len = Math.floor(c.sampleRate * 1.2);
  noise = c.createBuffer(1, len, c.sampleRate);
  const d = noise.getChannelData(0);
  let a = 0;
  let b = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    a = 0.97 * a + 0.03 * w; // low body
    b = 0.6 * b + 0.4 * w; // mid grain
    d[i] = a * 2.2 + b * 0.55;
  }
  return noise;
};

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

/** A burst of filtered noise with an envelope; returns nothing, schedules everything. */
function burst(
  c: AudioContext,
  out: AudioNode,
  o: { at: number; dur: number; peak: number; type: BiquadFilterType; f0: number; f1: number; q: number; attack?: number; panFrom?: number; panTo?: number; offset?: number }
) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  src.playbackRate.value = rand(0.92, 1.08);
  const f = c.createBiquadFilter();
  f.type = o.type;
  f.Q.value = o.q;
  f.frequency.setValueAtTime(o.f0, o.at);
  f.frequency.exponentialRampToValueAtTime(Math.max(40, o.f1), o.at + o.dur);
  const g = c.createGain();
  const atk = o.attack ?? 0.012;
  g.gain.setValueAtTime(0.0001, o.at);
  g.gain.exponentialRampToValueAtTime(o.peak, o.at + atk);
  g.gain.exponentialRampToValueAtTime(o.peak * 0.45, o.at + o.dur * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, o.at + o.dur);
  let node: AudioNode = src.connect(f).connect(g);
  if (o.panFrom !== undefined && typeof c.createStereoPanner === 'function') {
    const p = c.createStereoPanner();
    p.pan.setValueAtTime(o.panFrom, o.at);
    p.pan.linearRampToValueAtTime(o.panTo ?? o.panFrom, o.at + o.dur);
    node = node.connect(p);
  }
  node.connect(out);
  src.start(o.at, o.offset ?? rand(0, 0.5));
  src.stop(o.at + o.dur + 0.05);
}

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

/**
 * One page turn. `heavy` is for the hard cover. `direction` 1 turns forward
 * (the sound moves right to left), -1 turns back.
 */
export function playPageTurn(heavy = false, direction: 1 | -1 = 1): void {
  try {
    const c = audio();
    if (!c || !master) return;
    if (c.state === 'suspended') void c.resume();
    const t = c.currentTime + 0.01;
    const from = 0.55 * direction;
    const to = -0.5 * direction;
    const sweep = heavy ? rand(0.5, 0.58) : rand(0.34, 0.42);

    // 1. lift: a dry crinkle as the corner leaves the stack
    burst(c, master, { at: t, dur: heavy ? 0.09 : 0.06, peak: heavy ? 0.16 : 0.12, type: 'highpass', f0: 2600, f1: 1800, q: 0.7, attack: 0.004, panFrom: from });

    // 2. sweep: soft paper air travelling across, with a few fibre crackles
    burst(c, master, { at: t + 0.03, dur: sweep, peak: heavy ? 0.42 : 0.3, type: 'bandpass', f0: heavy ? 1500 : rand(2300, 2900), f1: heavy ? 380 : 620, q: 0.85, attack: 0.05, panFrom: from, panTo: to });
    burst(c, master, { at: t + 0.05, dur: sweep * 0.9, peak: heavy ? 0.2 : 0.1, type: 'lowpass', f0: heavy ? 700 : 1100, f1: 260, q: 0.4, attack: 0.06, panFrom: from * 0.6, panTo: to * 0.6 });
    const crackles = heavy ? 2 : 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < crackles; i++) {
      const at = t + 0.06 + Math.random() * sweep * 0.7;
      const pan = from + (to - from) * ((at - t) / sweep);
      burst(c, master, { at, dur: rand(0.012, 0.025), peak: rand(0.04, 0.08), type: 'highpass', f0: rand(3500, 5000), f1: 3000, q: 1, attack: 0.002, panFrom: pan });
    }

    // 3. land: a muffled flap as the page settles
    const land = t + sweep * 0.82;
    burst(c, master, { at: land, dur: heavy ? 0.2 : 0.13, peak: heavy ? 0.5 : 0.26, type: 'lowpass', f0: heavy ? 520 : 900, f1: 120, q: 0.6, attack: 0.006, panFrom: to });
    if (heavy) {
      // the board of a hard cover: a short soft knock
      const o = c.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(118, land);
      o.frequency.exponentialRampToValueAtTime(70, land + 0.16);
      const og = c.createGain();
      og.gain.setValueAtTime(0.0001, land);
      og.gain.exponentialRampToValueAtTime(0.22, land + 0.008);
      og.gain.exponentialRampToValueAtTime(0.0001, land + 0.18);
      o.connect(og).connect(master);
      o.start(land);
      o.stop(land + 0.2);
    }
  } catch {
    /* silent */
  }
}

/** A quick riffle for jumping many pages at once (contents, slider). */
export function playRiffle(pages: number): void {
  const n = Math.min(Math.max(pages, 2), 8);
  try {
    const c = audio();
    if (!c || !master) return;
    if (c.state === 'suspended') void c.resume();
    const t = c.currentTime + 0.01;
    for (let i = 0; i < n; i++) {
      const at = t + i * rand(0.045, 0.06);
      burst(c, master, { at, dur: 0.09, peak: 0.12, type: 'bandpass', f0: rand(2200, 3000), f1: 900, q: 0.9, attack: 0.006, panFrom: 0.4 - (0.8 * i) / n });
    }
    burst(c, master, { at: t + n * 0.055, dur: 0.12, peak: 0.2, type: 'lowpass', f0: 800, f1: 140, q: 0.6, attack: 0.006 });
  } catch {
    /* silent */
  }
}
