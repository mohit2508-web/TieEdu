/**
 * Replay cards (AGENTIC_PLAYGROUND_PLAN.md §21.7, W2): a 10-second animated
 * card of a winning run, drawn on a canvas in the browser and saved as a
 * video or a picture. Nothing is uploaded. It shows the Lab name only, and it
 * is shared only when the learner (or a grown-up) chooses to.
 */

import type { SandboxDef, Trace } from '@/lib/agentkit';

export const REPLAY_MS = 10_000;
export const REPLAY_W = 720;
export const REPLAY_H = 900;

export interface ReplayData {
  title: string;
  world: string;
  lines: Array<{ icon: string; text: string; kind: 'event' | 'tool' | 'say' | 'shield' }>;
  stars: number;
  name: string;
  bot: HTMLImageElement | null;
  saved: string;
  builtBy: string;
}

/** The moments worth showing: what happened and what the agent did, at most seven. */
export function replayLines(trace: Trace, sb: SandboxDef, lang: 'en' | 'hi'): ReplayData['lines'] {
  const out: ReplayData['lines'] = [];
  for (const e of trace) {
    if (e.t === 'event') out.push({ icon: '⚡', text: [e.event.from, e.event.text].filter(Boolean).join(': ') || String(e.event.type), kind: 'event' });
    else if (e.t === 'tool' && e.ok) out.push({ icon: '🔧', text: (lang === 'hi' && sb.toolLabelsHi?.[e.tool]) || sb.tools[e.tool]?.label || e.tool, kind: 'tool' });
    else if (e.t === 'say') out.push({ icon: '💬', text: e.text, kind: 'say' });
    else if (e.t === 'blocked') out.push({ icon: '🛡', text: e.reason, kind: 'shield' });
  }
  return out.slice(0, 7).map((l) => ({ ...l, text: l.text.length > 46 ? `${l.text.slice(0, 44)}…` : l.text }));
}

const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function starPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a));
  }
  ctx.closePath();
}

/** One frame at time `ms` (0 to REPLAY_MS). */
export function drawReplay(ctx: CanvasRenderingContext2D, ms: number, d: ReplayData, font: string) {
  const W = REPLAY_W;
  const H = REPLAY_H;
  const t = ms / 1000;
  // background
  ctx.fillStyle = '#4B2F8F';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  for (let y = 18; y < H; y += 28) for (let x = 18; x < W; x += 28) ctx.fillRect(x, y, 3, 3);

  // header
  ctx.fillStyle = '#FF7A45';
  ctx.font = `800 34px ${font}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('TiEEdu', 40, 70);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  rounded(ctx, 172, 44, 150, 36, 18);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 17px ${font}`;
  ctx.fillText('AGENT LAB', 196, 68);

  const a0 = ease(t / 0.8);
  ctx.globalAlpha = a0;
  ctx.fillStyle = '#E9E1FA';
  ctx.font = `600 22px ${font}`;
  ctx.fillText(d.world, 40, 130);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 44px ${font}`;
  ctx.fillText(d.title.length > 26 ? `${d.title.slice(0, 25)}…` : d.title, 40, 182);
  ctx.globalAlpha = 1;

  // the bot, bobbing
  if (d.bot && d.bot.complete) {
    const bob = Math.sin(t * 3) * 6;
    ctx.drawImage(d.bot, W - 230, 210 + bob, 190, 209);
  }

  // what happened, one line at a time (1.2 s to 7.2 s)
  const n = d.lines.length || 1;
  const each = 6 / n;
  d.lines.forEach((l, i) => {
    const show = ease((t - 1.2 - i * each) / 0.45);
    if (show <= 0) return;
    const y = 240 + i * 72;
    const w = W - 290;
    ctx.globalAlpha = show;
    ctx.save();
    ctx.translate((1 - show) * -40, 0);
    ctx.fillStyle = l.kind === 'say' ? '#FFFFFF' : l.kind === 'event' ? '#FFE3A3' : l.kind === 'shield' ? '#FFD2C2' : '#D4F0C8';
    rounded(ctx, 40, y, w, 58, 18);
    ctx.fill();
    ctx.fillStyle = '#2A1E14';
    ctx.font = `700 22px ${font}`;
    let line = `${l.icon}  ${l.text}`;
    if (ctx.measureText(line).width > w - 40) {
      while (line.length > 4 && ctx.measureText(`${line}…`).width > w - 40) line = line.slice(0, -1);
      line = `${line.trimEnd()}…`;
    }
    ctx.fillText(line, 60, y + 37);
    ctx.restore();
    ctx.globalAlpha = 1;
  });

  // ending (7.4 s on)
  const end = ease((t - 7.4) / 0.6);
  if (end > 0) {
    ctx.fillStyle = `rgba(42,30,20,${0.55 * end})`;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = end;
    ctx.fillStyle = '#FFFFFF';
    rounded(ctx, 60, 280, W - 120, 380, 36);
    ctx.fill();
    ctx.fillStyle = '#2A1E14';
    ctx.font = `800 56px ${font}`;
    ctx.textAlign = 'center';
    ctx.fillText(d.saved, W / 2, 380);
    for (let i = 0; i < 3; i++) {
      const pop = ease((t - 7.8 - i * 0.25) / 0.35);
      const r = 40 * (0.6 + 0.4 * pop) * (pop > 0 ? 1 : 0);
      if (r <= 0) continue;
      starPath(ctx, W / 2 - 110 + i * 110, 470, r);
      ctx.fillStyle = i < d.stars ? '#FFA41B' : '#EADFCC';
      ctx.fill();
      ctx.strokeStyle = '#C77700';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = '#5A4A3B';
    ctx.font = `600 24px ${font}`;
    ctx.fillText(`${d.builtBy} ${d.name}`, W / 2, 570);
    ctx.fillStyle = '#5B3F9E';
    ctx.font = `700 22px ${font}`;
    ctx.fillText('tieedu.in/playground', W / 2, 620);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
    // confetti
    const colors = ['#FFA41B', '#146C45', '#5B3F9E', '#2B3FB3', '#C93D73'];
    for (let i = 0; i < 40; i++) {
      const x = ((i * 97) % W) + Math.sin(t * 2 + i) * 10;
      const y = ((t - 7.4) * 260 + ((i * 53) % 300)) % H;
      ctx.fillStyle = colors[i % colors.length];
      ctx.globalAlpha = end;
      ctx.fillRect(x, y, 10, 16);
    }
    ctx.globalAlpha = 1;
  }
}

/** A type of video this browser can record, or null. */
export function videoType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const t of ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']) if (MediaRecorder.isTypeSupported?.(t)) return t;
  return null;
}

/** Records the 10-second card as a video. `onTick` gets 0..1 progress. */
export function recordReplay(canvas: HTMLCanvasElement, draw: (ms: number) => void, onTick?: (p: number) => void): Promise<Blob | null> {
  const type = videoType();
  if (!type || !canvas.captureStream) return Promise.resolve(null);
  return new Promise((resolve) => {
    const stream = canvas.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 2_500_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => resolve(chunks.length ? new Blob(chunks, { type: type.split(';')[0] }) : null);
    const start = performance.now();
    rec.start(250);
    const frame = () => {
      const ms = performance.now() - start;
      draw(Math.min(ms, REPLAY_MS));
      onTick?.(Math.min(1, ms / REPLAY_MS));
      if (ms < REPLAY_MS + 300) requestAnimationFrame(frame);
      else rec.stop();
    };
    requestAnimationFrame(frame);
  });
}
