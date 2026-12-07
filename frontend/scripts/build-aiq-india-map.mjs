// Builds src/components/aiq/indiaMapData.ts, the state shapes behind the AIQ India map.
//
// Source: topojson/india.json from https://github.com/udit-001/india-maps-data (states layer,
// curated from public government sources). Download it, then run from frontend/:
//   node scripts/build-aiq-india-map.mjs <path-to-india.json>
//
// The script projects the shapes (Mercator), simplifies each shared border once (so neighbouring
// states still meet exactly), and writes plain SVG paths, so the page ships no map library.
// It refuses to write the file unless India's official boundary holds: Gilgit-Baltistan and
// Aksai Chin inside Ladakh, PoK inside Jammu and Kashmir, Tawang inside Arunachal Pradesh.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { geoMercator, geoContains } from 'd3-geo';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, '../src/components/aiq/indiaMapData.ts');
const W = 600; // viewBox width; height follows the shape
const EPS = 0.35; // simplification tolerance in viewBox units

const topoPath = process.argv[2];
if (!topoPath) throw new Error('usage: node scripts/build-aiq-india-map.mjs <india.json>');
const topo = JSON.parse(fs.readFileSync(topoPath, 'utf8'));
const layer = topo.objects.states;
if (!layer) throw new Error('no "states" object in the topology');

// AIQ's state list (backend/src/aiq/engine.ts STATES, without "Outside India").
const EXPECTED = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
  'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

// ---- decode arcs (quantized + delta encoded) to lon/lat ----
const [kx, ky] = topo.transform.scale;
const [tx, ty] = topo.transform.translate;
const arcsLL = topo.arcs.map((arc) => {
  let x = 0, y = 0;
  return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * kx + tx, y * ky + ty]; });
});
const ll = (i) => (i >= 0 ? arcsLL[i] : arcsLL[~i].slice().reverse());
const ringLL = (idxs) => idxs.flatMap((i, k) => (k ? ll(i).slice(1) : ll(i)));
const polysOf = (g) => (g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : []);

const states = layer.geometries.map((g) => ({
  name: g.properties.st_nm,
  polys: polysOf(g),
}));

// ---- checks: names and the official boundary ----
const names = states.map((s) => s.name).sort();
const missing = EXPECTED.filter((n) => !names.includes(n));
const extra = names.filter((n) => !EXPECTED.includes(n));
if (missing.length || extra.length) throw new Error(`state names differ. missing: ${missing} extra: ${extra}`);

const feature = (s) => ({ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: s.polys.map((p) => p.map(ringLL)) } });
const inside = (lonlat) => states.filter((s) => geoContains(feature(s), lonlat)).map((s) => s.name);
const CHECKS = [
  ['Gilgit', [74.31, 35.92], 'Ladakh'], ['Skardu', [75.63, 35.3], 'Ladakh'], ['Aksai Chin', [79.6, 35.2], 'Ladakh'],
  ['Shaksgam', [76.5, 36.0], 'Ladakh'], ['Muzaffarabad', [73.47, 34.37], 'Jammu and Kashmir'], ['Mirpur', [73.75, 33.15], 'Jammu and Kashmir'],
  ['Tawang', [91.86, 27.59], 'Arunachal Pradesh'], ['Leh', [77.58, 34.15], 'Ladakh'], ['Lahore', [74.35, 31.55], null], ['Kathmandu', [85.32, 27.7], null],
];
for (const [label, p, want] of CHECKS) {
  const got = inside(p);
  const ok = want ? got.length === 1 && got[0] === want : got.length === 0;
  if (!ok) throw new Error(`boundary check failed: ${label} is in [${got}] but should be in ${want || 'no state'}`);
}

// ---- project + simplify each arc once ----
const proj = geoMercator().fitWidth(W, { type: 'MultiPoint', coordinates: arcsLL.flat() });
const arcsXY = arcsLL.map((a) => a.map((p) => proj(p)));
let minY = Infinity, maxY = -Infinity;
for (const a of arcsXY) for (const [, y] of a) { if (y < minY) minY = y; if (y > maxY) maxY = y; }
const H = Math.ceil(maxY - minY + 2);
const shift = 1 - minY;

function dp(pts) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    let best = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / len;
      if (d > best) { best = d; idx = i; }
    }
    if (best > EPS) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const arcsS = arcsXY.map((a) => dp(a).map(([x, y]) => [Math.round(x * 10) / 10, Math.round((y + shift) * 10) / 10]));
const xy = (i) => (i >= 0 ? arcsS[i] : arcsS[~i].slice().reverse());
const ringXY = (idxs) => idxs.flatMap((i, k) => (k ? xy(i).slice(1) : xy(i)));

const ringArea = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return s / 2; };
const ringCentroid = (r) => {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const f = r[j][0] * r[i][1] - r[i][0] * r[j][1];
    a += f; cx += (r[j][0] + r[i][0]) * f; cy += (r[j][1] + r[i][1]) * f;
  }
  if (!a) return r[0];
  return [cx / (3 * a), cy / (3 * a)];
};
const num = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

const out = states.map((s) => {
  // A tiny island can simplify down to a line; keep its full outline instead.
  const full = (idxs) => idxs.flatMap((i, k) => {
    const a = i >= 0 ? arcsXY[i] : arcsXY[~i].slice().reverse();
    return (k ? a.slice(1) : a).map(([x, y]) => [Math.round(x * 10) / 10, Math.round((y + shift) * 10) / 10]);
  });
  const rings = s.polys
    .flatMap((p) => p.map((r, k) => {
      const pts = ringXY(r);
      return { pts: pts.length >= 4 ? pts : full(r), outer: k === 0 };
    }))
    .filter((r) => r.pts.length >= 4);
  const outers = rings.filter((r) => r.outer).map((r) => ({ ...r, area: Math.abs(ringArea(r.pts)) }));
  const biggest = outers.reduce((m, r) => (r.area > m.area ? r : m), outers[0]);
  // Drop specks, but never a state's biggest piece (Lakshadweep is all specks).
  const kept = rings.filter((r) => r === biggest || !r.outer || Math.abs(ringArea(r.pts)) >= 0.25);
  const d = kept.map((r) => 'M' + r.pts.map(([x, y]) => `${num(x)} ${num(y)}`).join('L') + 'Z').join('');
  const [cx, cy] = ringCentroid(biggest.pts);
  const area = outers.reduce((n, r) => n + r.area, 0);
  return { name: s.name, d, x: Math.round(cx * 10) / 10, y: Math.round(cy * 10) / 10, area: Math.round(area) };
}).sort((a, b) => b.area - a.area); // big states first, so small ones draw on top

const ts = `// Generated by scripts/build-aiq-india-map.mjs from udit-001/india-maps-data. Do not edit by hand.
// Boundary checked at build time: Gilgit-Baltistan and Aksai Chin in Ladakh, PoK in Jammu and Kashmir.

export type IndiaStateShape = { name: string; d: string; x: number; y: number; area: number };

export const INDIA_MAP_SIZE = { width: ${W}, height: ${H} };

export const INDIA_STATE_SHAPES: IndiaStateShape[] = ${JSON.stringify(out)};
`;
fs.writeFileSync(OUT, ts);
console.log(`wrote ${path.relative(process.cwd(), OUT)}: ${out.length} states, ${W}x${H}, ${Math.round(ts.length / 1024)} KB; boundary checks passed`);
