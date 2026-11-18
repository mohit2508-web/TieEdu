import { Router, Request, Response } from 'express';
import { loadDb } from '../data/db';
import { dropArtSvg } from '../lib/dropArt';
import { dropSnapshot } from '../lib/dropStore';

/**
 * Generated course covers (1280×720 SVG) from the course's own title,
 * category and level, so every course has a cover without an upload and a
 * renamed course gets a new one automatically. Public, cacheable.
 *
 *   GET /api/covers/course/:slug.svg
 */
export const coversRouter = Router();

const PALETTE: Array<[RegExp, string, string, string]> = [
  [/ai|data science|artificial|machine|deep|llm|prompt|genai/i, '#2E1F6B', '#7044C7', 'AI'],
  [/career|placement|aptitude|resume|excel/i, '#8A3B07', '#F59E0B', '↗'],
  [/electronic|signal/i, '#0B3A6B', '#2A7FD4', '∿'],
  [/electrical/i, '#6B3A0B', '#D49A1E', '⚡'],
  [/mechanical|thermo|fluid/i, '#2B3442', '#64748B', '⚙'],
  [/math/i, '#7C2D12', '#E0582A', '∑'],
  [/database|sql|dbms/i, '#0F4A2B', '#1F9D57', '▤'],
  [/web/i, '#0B5E57', '#17B3A0', '◎'],
  [/design|cad/i, '#7A1745', '#E0457F', '◇'],
  [/tool|git|linux/i, '#1F2937', '#556070', '$_'],
  [/computer|programming|coding|python|c-|dsa|operating|network/i, '#0B4A43', '#14806F', '</>'],
];

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Greedy word wrap into at most `max` lines of about `width` characters. */
function wrap(text: string, width: number, max: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > width && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  if (lines.length > max) { lines.length = max; lines[max - 1] = lines[max - 1].replace(/\s*\S*$/, '') + '…'; }
  return lines;
}

/**
 * The AI.FIRST flagship cover — hand-designed rather than generated, because
 * its title is a wordmark and its five F.I.R.S.T. pillars are the product.
 */
function aiFirstCoverSvg(): string {
  const F = "Poppins, 'Segoe UI', Arial, sans-serif";
  // A small neural-network motif: three layers of nodes, every edge drawn.
  const layers = [[150, 290, 430], [110, 230, 350, 470], [170, 290, 410]];
  const xs = [930, 1060, 1190];
  const nodes = layers.flatMap((ys, li) => ys.map((y) => [xs[li], y] as const));
  const edges: string[] = [];
  for (let li = 0; li < layers.length - 1; li++)
    for (const y1 of layers[li]) for (const y2 of layers[li + 1])
      edges.push(`<line x1="${xs[li]}" y1="${y1}" x2="${xs[li + 1]}" y2="${y2}" stroke="#A78BFA" stroke-opacity=".35" stroke-width="2"/>`);
  const pillars = ['F · FOUNDATIONS', 'I · INTERACT', 'R · RELIABLE', 'S · SYSTEMS', 'T · TRANSFORM'];
  let px = 80;
  const chips = pillars.map((p) => {
    const w = 28 + p.length * 12.4;
    const out = `<rect x="${px}" y="514" rx="20" height="42" width="${w}" fill="#fff" fill-opacity=".12" stroke="#fff" stroke-opacity=".25"/><text x="${px + w / 2}" y="541" text-anchor="middle" font-family="${F}" font-size="17" font-weight="700" fill="#fff" letter-spacing="1">${p}</text>`;
    px += w + 10;
    return out;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0E0A2A"/><stop offset=".55" stop-color="#2E1F6B"/><stop offset="1" stop-color="#5B2DB8"/></linearGradient>
    <radialGradient id="glow" cx=".78" cy=".4" r=".45"><stop offset="0" stop-color="#8B5CF6" stop-opacity=".55"/><stop offset="1" stop-color="#8B5CF6" stop-opacity="0"/></radialGradient>
    <pattern id="p" width="40" height="40" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.6" fill="#fff" fill-opacity=".08"/></pattern>
  </defs>
  <rect width="1280" height="720" fill="url(#g)"/>
  <rect width="1280" height="720" fill="url(#p)"/>
  <rect width="1280" height="720" fill="url(#glow)"/>
  ${edges.join('')}
  ${nodes.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="15" fill="#1B1340" stroke="#C4B5FD" stroke-width="3"/><circle cx="${x}" cy="${y}" r="5" fill="#FDB022"/>`).join('')}
  <rect x="80" y="84" rx="22" height="44" width="300" fill="#FDB022"/>
  <text x="230" y="114" text-anchor="middle" font-family="${F}" font-size="21" font-weight="800" fill="#2A1E14" letter-spacing="1">FLAGSHIP COURSE</text>
  <text x="76" y="290" font-family="${F}" font-size="150" font-weight="800" fill="#fff" letter-spacing="-5">AI<tspan fill="#FDB022">.</tspan>FIRST</text>
  <text x="82" y="350" font-family="${F}" font-size="34" font-weight="600" fill="#fff" fill-opacity=".92">Future-Ready Intelligence, Skills &amp; Technology</text>
  <text x="82" y="412" font-family="${F}" font-size="24" font-weight="500" fill="#DDD6FE">Understand it · verify it · build with it · answer for it</text>
  ${chips}
  <text x="82" y="620" font-family="${F}" font-size="24" font-weight="700" fill="#fff" fill-opacity=".9">12 modules  ·  48 lessons  ·  ~34 hours  ·  12 proofs of work  ·  3 pathways</text>
  <text x="1200" y="636" text-anchor="end" font-family="${F}" font-size="30" font-weight="800" fill="#fff" fill-opacity=".9">TiEEdu</text>
</svg>`;
}

/**
 * Cryptography and Network Security — hand-designed exam-prep cover.
 * Navy field, a faint diagonal stream of real Radix-64 text (a syllabus topic,
 * not decoration), and a hexagonal padlock with a key in the keyhole.
 */
function cnsCoverSvg(): string {
  const F = "Poppins, 'Segoe UI', Arial, sans-serif";
  const M = "'JetBrains Mono', Consolas, monospace";
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const rows = Array.from({ length: 16 }, (_, i) => {
    const line = (alphabet.slice(i * 7 % 64) + alphabet + alphabet).slice(0, 70);
    return `<text x="-120" y="${i * 52}" font-family="${M}" font-size="26" fill="#7DD3FC" fill-opacity=".07" letter-spacing="6">${line}</text>`;
  }).join('');
  // Hexagon padlock centred at (1040, 330).
  const cx = 1040, cy = 350, r = 150;
  const hex = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
  const chipsText = ['2 · 5 · 10 MARKS', 'PYQs', 'GUESS PAPERS', 'FREE'];
  let px = 80;
  const chips = chipsText.map((t) => {
    const w = 30 + t.length * 12.6;
    const amber = t === 'FREE';
    const out = `<rect x="${px}" y="520" rx="20" height="42" width="${w}" fill="${amber ? '#F5B642' : '#fff'}" fill-opacity="${amber ? 1 : 0.12}" stroke="#fff" stroke-opacity="${amber ? 0 : 0.25}"/><text x="${px + w / 2}" y="547" text-anchor="middle" font-family="${F}" font-size="17" font-weight="700" fill="${amber ? '#2A1E14' : '#fff'}" letter-spacing="1">${t}</text>`;
    px += w + 10;
    return out;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#070F24"/><stop offset=".6" stop-color="#0E1D45"/><stop offset="1" stop-color="#14306B"/></linearGradient>
    <radialGradient id="glow" cx=".81" cy=".48" r=".4"><stop offset="0" stop-color="#38BDF8" stop-opacity=".35"/><stop offset="1" stop-color="#38BDF8" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1280" height="720" fill="url(#g)"/>
  <g transform="rotate(-14 640 360)">${rows}</g>
  <rect width="1280" height="720" fill="url(#glow)"/>
  <path d="M ${cx - 70} ${cy - 120} v -60 a 70 70 0 0 1 140 0 v 60" fill="none" stroke="#BAE6FD" stroke-width="22" stroke-linecap="round"/>
  <polygon points="${hex}" fill="#0B1733" stroke="#7DD3FC" stroke-width="6"/>
  <polygon points="${hex}" fill="none" stroke="#F5B642" stroke-opacity=".35" stroke-width="2" transform="translate(${cx} ${cy}) scale(.82) translate(${-cx} ${-cy})"/>
  <circle cx="${cx}" cy="${cy - 20}" r="30" fill="#F5B642"/>
  <rect x="${cx - 11}" y="${cy - 2}" width="22" height="70" rx="6" fill="#F5B642"/>
  <text x="${cx}" y="${cy + 104}" text-anchor="middle" font-family="${M}" font-size="18" font-weight="700" fill="#BAE6FD" fill-opacity=".85">e·d ≡ 1 (mod φ)</text>
  <rect x="80" y="84" rx="22" height="44" width="250" fill="#F5B642"/>
  <text x="205" y="114" text-anchor="middle" font-family="${F}" font-size="21" font-weight="800" fill="#2A1E14" letter-spacing="2">EXAM READY</text>
  <text x="76" y="250" font-family="${F}" font-size="92" font-weight="800" fill="#fff" letter-spacing="-3">Cryptography</text>
  <text x="76" y="352" font-family="${F}" font-size="68" font-weight="800" fill="#fff" letter-spacing="-2">&amp; Network Security</text>
  <text x="80" y="420" font-family="${F}" font-size="27" font-weight="500" fill="#BAE6FD">Complete exam preparation · Term 1 · Term 2 · Term 3</text>
  <text x="80" y="470" font-family="${F}" font-size="22" font-weight="500" fill="#fff" fill-opacity=".75">RSA · DES · AES · SHA-512 · Kerberos · PKI · PGP · SSL · IPSec</text>
  ${chips}
  <text x="82" y="632" font-family="${F}" font-size="24" font-weight="700" fill="#fff" fill-opacity=".9">20 modules  ·  74 lessons  ·  guess papers  ·  certificate</text>
  <text x="1200" y="640" text-anchor="end" font-family="${F}" font-size="30" font-weight="800" fill="#fff" fill-opacity=".9">TiEEdu</text>
</svg>`;
}

export function courseCoverSvg(course: { title: string; category?: string; level?: string; slug: string }): string {
  if (course.slug === 'ai-first') return aiFirstCoverSvg();
  if (course.slug === 'cryptography-network-security') return cnsCoverSvg();
  const hay = `${course.category || ''} ${course.slug}`;
  const [, from, to, glyph] = PALETTE.find(([re]) => re.test(hay)) || ['', '#0B4A43', '#14806F', '◆'];
  // Split "Title: subtitle" so the main name gets the big type.
  const [main, sub] = course.title.split(/:\s+/, 2);
  const lines = wrap(main, 20, 3);
  const size = lines.length > 2 ? 76 : 88;
  const startY = 330 - ((lines.length - 1) * size * 1.08) / 2;
  const level = course.level ? course.level.charAt(0).toUpperCase() + course.level.slice(1) : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>
    <pattern id="p" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M48 0H0V48" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width="2"/></pattern>
  </defs>
  <rect width="1280" height="720" fill="url(#g)"/>
  <rect width="1280" height="720" fill="url(#p)"/>
  <circle cx="1090" cy="160" r="260" fill="#fff" fill-opacity=".06"/>
  <text x="1110" y="430" text-anchor="middle" font-family="Poppins, 'Segoe UI', Arial, sans-serif" font-size="300" font-weight="800" fill="#fff" fill-opacity=".12">${esc(glyph)}</text>
  <rect x="80" y="84" rx="22" height="44" width="${Math.min(520, 34 + (course.category || 'Course').length * 15)}" fill="#fff" fill-opacity=".16"/>
  <text x="102" y="114" font-family="Poppins, 'Segoe UI', Arial, sans-serif" font-size="22" font-weight="600" fill="#fff">${esc(course.category || 'Course')}</text>
  ${lines.map((l, i) => `<text x="80" y="${startY + i * size * 1.08}" font-family="Poppins, 'Segoe UI', Arial, sans-serif" font-size="${size}" font-weight="800" fill="#fff" letter-spacing="-2">${esc(l)}</text>`).join('\n  ')}
  ${sub ? `<text x="82" y="${startY + lines.length * size * 1.08 + 10}" font-family="Poppins, 'Segoe UI', Arial, sans-serif" font-size="30" font-weight="500" fill="#fff" fill-opacity=".85">${esc(wrap(sub, 52, 1)[0])}</text>` : ''}
  ${level ? `<rect x="80" y="604" rx="20" height="40" width="${34 + level.length * 14}" fill="#FDB022"/><text x="97" y="631" font-family="Poppins, 'Segoe UI', Arial, sans-serif" font-size="20" font-weight="700" fill="#2A1E14">${esc(level)}</text>` : ''}
  <text x="1200" y="636" text-anchor="end" font-family="Poppins, 'Segoe UI', Arial, sans-serif" font-size="30" font-weight="800" fill="#fff" fill-opacity=".9">TiEEdu</text>
</svg>`;
}

coversRouter.get('/course/:file', (req: Request, res: Response) => {
  const slug = String(req.params.file || '').replace(/\.svg$/, '');
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return res.status(404).end();
  const course = (loadDb().courses || []).find((c: any) => c.slug === slug);
  if (!course) return res.status(404).end();
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
  res.send(courseCoverSvg(course));
});

/* ---- Drop creatives (feed): animated 1080x1920 posters, lib/dropArt.ts ---- */
const sendSvg = (res: Response, svg: string, maxAge: number) => {
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', `public, max-age=${maxAge}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
  res.send(svg);
};

/** Rendered posters, keyed by id + edit stamp + mode. Small: one entry per drop. */
const artCache = new Map<string, string>();

coversRouter.get('/drop/:file', (req: Request, res: Response) => {
  const id = String(req.params.file || '').replace(/\.svg$/, '');
  if (!/^[a-zA-Z0-9-]{1,80}$/.test(id)) return res.status(404).end();
  // Served from the in-memory drop snapshot — not a 14 MB file parse per image.
  const drop: any = dropSnapshot().byId.get(id);
  if (!drop) return res.status(404).end();
  const still = req.query.static === '1';
  const key = `${id}|${drop.updated_at || drop.created_at}|${still ? 's' : 'a'}`;
  let svg = artCache.get(key);
  if (!svg) {
    svg = dropArtSvg(drop, { still });
    if (artCache.size > 400) artCache.clear();
    artCache.set(key, svg);
  }
  // The feed URL carries ?v=<updated_at>, so an edit gets a new URL: cache hard.
  sendSvg(res, svg, req.query.v ? 31536000 : 3600);
});

/**
 * GET /api/covers/drop-art.svg?art=&type=&text=&sub= — live preview for the
 * admin console while a drop is being written. Pure render of the query, every
 * value escaped and length-capped inside dropArtSvg.
 */
coversRouter.get('/drop-art.svg', (req: Request, res: Response) => {
  const q = (k: string, n: number) => String(req.query[k] || '').slice(0, n);
  sendSvg(res, dropArtSvg({ art: q('art', 24), type: q('type', 24), art_text: q('text', 24), art_sub: q('sub', 48), id: q('seed', 40) }, { still: req.query.static === '1' }), 300);
});
