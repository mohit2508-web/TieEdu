/**
 * AIQ India 2027 rank card — drawn in the browser on a canvas (story 1080×1920
 * and square 1080×1080), so result day costs the server nothing. Same look as
 * the design kit: ink ground, dot grid, brand orange, gold for awards.
 */

export interface RankCardData {
  name: string;
  institution: string;
  track: string;
  score: number;
  maxScore: number;
  rankNational: number | null;
  rankState: number | null;
  rankInstitution: number | null;
  stateName: string;
  badge: string;
  gold: boolean;
  /** AIQ Scale band name, e.g. "AI Thinker". */
  band: string;
}

export type CardFormat = 'story' | 'square';

// AIQ India 2027 look: electric blue ground, white type, soft gold for awards.
const INK = '#305EFF';
const PANEL = 'rgba(255,255,255,0.14)';
const TEXT = '#FFFFFF';
const MUTED = 'rgba(255,255,255,0.78)';
const ORANGE = '#FFFFFF';
const GOLD = '#FFD166';

function family(): string {
  // The AIQ display face (TASA Orbiter) is defined on the AIQ page wrapper; fall back to the site's.
  const scope = document.querySelector('.aiq-scope');
  const v = (scope && getComputedStyle(scope).getPropertyValue('--aiq-display').trim()) || getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim();
  return v ? `${v}, system-ui, sans-serif` : 'system-ui, sans-serif';
}

let logoPromise: Promise<HTMLImageElement | null> | null = null;
function logo(): Promise<HTMLImageElement | null> {
  if (!logoPromise) {
    logoPromise = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = '/logo.svg';
    });
  }
  return logoPromise;
}

/** Largest size ≤ max at which `text` fits in `width`. */
function fit(ctx: CanvasRenderingContext2D, text: string, weight: number, max: number, width: number, fam: string): number {
  let size = max;
  ctx.font = `${weight} ${size}px ${fam}`;
  while (size > 18 && ctx.measureText(text).width > width) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${fam}`;
  }
  return size;
}

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function background(ctx: CanvasRenderingContext2D, W: number, H: number) {
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  for (let y = 14; y < H; y += 28) for (let x = 14; x < W; x += 28) {
    ctx.beginPath();
    ctx.arc(x, y, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function neural(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  const pts = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 + 0.35;
    const rr = r * (i % 2 ? 0.92 : 1);
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
  });
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  pts.forEach(([x, y], i) => { ctx.moveTo(cx, cy); ctx.lineTo(x, y); const [nx, ny] = pts[(i + 1) % 8]; ctx.moveTo(x, y); ctx.lineTo(nx, ny); });
  ctx.stroke();
  pts.forEach(([x, y]) => {
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();
  });
}

function ring(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, frac: number, color: string, width: number) {
  ctx.lineCap = 'round';
  ctx.lineWidth = width;
  ctx.strokeStyle = 'rgba(245,243,238,0.1)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.max(0.001, Math.min(1, frac)) * Math.PI * 2);
  ctx.stroke();
}

function centerText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, font: string, color: string, spacing = 0) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if ('letterSpacing' in ctx) (ctx as any).letterSpacing = `${spacing}px`;
  ctx.fillText(text, x, y);
  if ('letterSpacing' in ctx) (ctx as any).letterSpacing = '0px';
}

const fmtRank = (n: number | null) => (n ? `#${n.toLocaleString('en-IN')}` : '—');

export async function drawRankCard(canvas: HTMLCanvasElement, d: RankCardData, format: CardFormat): Promise<void> {
  const W = 1080;
  const H = format === 'story' ? 1920 : 1080;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const fam = family();
  try { await Promise.all([document.fonts.load(`700 60px ${fam}`), document.fonts.load(`600 30px ${fam}`)]); } catch { /* fall back */ }
  const img = await logo();
  const accent = d.gold ? GOLD : ORANGE;
  const story = format === 'story';
  const pad = story ? 80 : 64;

  background(ctx, W, H);
  neural(ctx, W - 120, story ? 640 : 380, story ? 330 : 220);

  // Header
  if (img) {
    const h = story ? 76 : 62;
    ctx.drawImage(img, pad, story ? 110 : 56, (img.width / img.height) * h, h);
  }
  ctx.textAlign = 'right';
  ctx.font = `600 ${story ? 22 : 20}px ${fam}`;
  ctx.fillStyle = MUTED;
  if ('letterSpacing' in ctx) (ctx as any).letterSpacing = '4px';
  ctx.fillText('AIQ INDIA 2027', W - pad, story ? 160 : 98);
  if ('letterSpacing' in ctx) (ctx as any).letterSpacing = '0px';

  // Score ring
  const cx = W / 2;
  const cy = story ? 690 : 400;
  const r = story ? 280 : 200;
  // "I'M AN AI THINKER": every band name starts with "AI", so "an" always fits.
  const bandLine = `I'M AN ${d.band.toUpperCase()}`;
  const bs = fit(ctx, bandLine, 800, story ? 44 : 32, W - 2 * pad, fam);
  centerText(ctx, bandLine, cx, story ? 336 : 174, `800 ${bs}px ${fam}`, ORANGE, 4);
  ring(ctx, cx, cy, r, d.score / d.maxScore, accent, story ? 24 : 18);
  centerText(ctx, String(d.score), cx, cy + (story ? 70 : 50), `800 ${story ? 220 : 160}px ${fam}`, TEXT, -6);
  centerText(ctx, `out of ${d.maxScore}`, cx, cy + (story ? 130 : 96), `500 ${story ? 30 : 24}px ${fam}`, MUTED);

  // Name and institution
  const nameY = story ? 1100 : 0;
  if (story) {
    const ns = fit(ctx, d.name, 800, 68, W - 2 * pad, fam);
    centerText(ctx, d.name, cx, nameY, `800 ${ns}px ${fam}`, TEXT);
    const is = fit(ctx, `${d.institution} · ${d.track}`, 500, 30, W - 2 * pad, fam);
    centerText(ctx, `${d.institution} · ${d.track}`, cx, nameY + 56, `500 ${is}px ${fam}`, MUTED);
  }

  // Rank tiles
  const tiles: [string, string][] = [[fmtRank(d.rankNational), 'INDIA'], [fmtRank(d.rankState), d.stateName.toUpperCase()], [fmtRank(d.rankInstitution), 'MY CAMPUS']];
  const tileY = story ? 1230 : 650;
  const gap = 18;
  const tw = (W - 2 * pad - 2 * gap) / 3;
  const th = story ? 170 : 140;
  tiles.forEach(([v, l], i) => {
    const x = pad + i * (tw + gap);
    rounded(ctx, x, tileY, tw, th, 24);
    ctx.fillStyle = PANEL;
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,243,238,0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();
    const vs = fit(ctx, v, 800, story ? 60 : 52, tw - 30, fam);
    centerText(ctx, v, x + tw / 2, tileY + (story ? 92 : 78), `800 ${vs}px ${fam}`, TEXT);
    const ls = fit(ctx, l, 600, 20, tw - 30, fam);
    centerText(ctx, l, x + tw / 2, tileY + (story ? 132 : 112), `600 ${ls}px ${fam}`, MUTED, 3);
  });

  // Badge pill
  const by = story ? 1480 : 838;
  ctx.font = `800 ${story ? 30 : 26}px ${fam}`;
  const label = `★  ${d.badge.toUpperCase()}`;
  const bw = ctx.measureText(label).width + 80;
  rounded(ctx, cx - bw / 2, by, bw, story ? 72 : 62, 36);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.stroke();
  centerText(ctx, label, cx, by + (story ? 47 : 41), `800 ${story ? 30 : 26}px ${fam}`, accent, 2);

  // Footer
  if (story) {
    centerText(ctx, "What's your AIQ?", cx, H - 200, `800 64px ${fam}`, TEXT);
    centerText(ctx, 'tieedu.in/aiq  ·  #WhatsYourAIQ', cx, H - 135, `500 30px ${fam}`, MUTED);
  } else {
    const ns = fit(ctx, d.name, 800, 40, W - 2 * pad, fam);
    centerText(ctx, d.name, cx, H - 112, `800 ${ns}px ${fam}`, TEXT);
    centerText(ctx, "What's your AIQ?  tieedu.in/aiq", cx, H - 62, `600 26px ${fam}`, ORANGE);
  }
}

export function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

/**
 * Partner kit square post (AIQ_NEXT_LEVEL_PLAN.md §1.6): 1080×1080, the
 * institution's name, the event facts and its QR code, for Instagram and
 * WhatsApp status.
 */
export async function drawPartnerPost(canvas: HTMLCanvasElement, d: { name: string; link: string; qr: CanvasImageSource | null }): Promise<void> {
  const W = 1080;
  const H = 1080;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const fam = family();
  try { await Promise.all([document.fonts.load(`800 60px ${fam}`), document.fonts.load(`600 30px ${fam}`)]); } catch { /* fall back */ }
  const img = await logo();
  const pad = 72;

  background(ctx, W, H);
  neural(ctx, W - 90, 250, 200);
  if (img) ctx.drawImage(img, pad, 64, (img.width / img.height) * 70, 70);

  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = `700 24px ${fam}`;
  if ('letterSpacing' in ctx) (ctx as any).letterSpacing = '4px';
  ctx.fillText("INDIA'S NATIONAL AI QUIZ · 2027", pad, 200);
  if ('letterSpacing' in ctx) (ctx as any).letterSpacing = '0px';

  const inviter = `${d.name} invites you`;
  ctx.fillStyle = TEXT;
  ctx.font = `700 ${fit(ctx, inviter, 700, 40, W - 2 * pad, fam)}px ${fam}`;
  ctx.fillText(inviter, pad, 262);
  ctx.font = `800 84px ${fam}`;
  ctx.fillText("What's your", pad, 370);
  ctx.fillStyle = ORANGE;
  ctx.font = `800 210px ${fam}`;
  ctx.fillText('AIQ?', pad - 6, 560);

  const facts = ['FRI 1 JAN', '25 MIN', 'FREE'];
  let y = 640;
  ctx.font = `800 34px ${fam}`;
  for (const f of facts) {
    const w = ctx.measureText(f).width + 48;
    rounded(ctx, pad, y, w, 66, 18);
    ctx.fillStyle = PANEL;
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,243,238,0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = TEXT;
    ctx.textAlign = 'left';
    ctx.fillText(f, pad + 24, y + 45);
    y += 84;
  }

  // QR on a white tile, bottom right.
  const q = 330;
  const qx = W - pad - q;
  const qy = 620;
  rounded(ctx, qx - 18, qy - 18, q + 36, q + 36, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  if (d.qr) ctx.drawImage(d.qr, qx, qy, q, q);
  centerText(ctx, 'SCAN TO REGISTER', qx + q / 2, qy - 36, `700 22px ${fam}`, GOLD, 3);

  const shown = d.link.replace(/^https?:\/\//, '');
  ctx.textAlign = 'left';
  ctx.fillStyle = MUTED;
  ctx.font = `600 ${fit(ctx, shown, 600, 30, qx - pad - 40, fam)}px ${fam}`;
  ctx.fillText(shown, pad, H - 70);
}
