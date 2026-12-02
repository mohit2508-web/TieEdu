// Checks the atlas for broken references and unfinished content.
// Used by the /everything page build (Phase 2) and the booklet build (Phase 3).
//
//   errors   — must be fixed (broken ids, bad paths, old brand spelling in visible text)
//   fills    — [FILL: …] placeholders still waiting for the owner
//   warnings — allowed, but worth a look
import type { Atlas } from './types';

export interface AtlasReport {
  errors: string[];
  warnings: string[];
  fills: { path: string; text: string }[];
}

/** Fields that hold paths or repo locations, not visible copy. */
const NON_VISIBLE_KEYS = new Set(['href', 'source', 'slug', 'id', 'screenshot', 'chapter', 'affects']);

function walk(value: unknown, path: string, visit: (path: string, key: string, text: string) => void) {
  if (typeof value === 'string') {
    const key = path.split('.').pop() || '';
    visit(path, key.replace(/\[\d+\]$/, ''), value);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => walk(v, `${path}[${i}]`, visit));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) walk(v, path ? `${path}.${k}` : k, visit);
  }
}

export function validateAtlas(atlas: Atlas): AtlasReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const fills: AtlasReport['fills'] = [];

  const unique = (label: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) errors.push(`duplicate ${label} id: ${id}`);
      seen.add(id);
    }
    return seen;
  };

  const featureIds = unique('feature', atlas.features.map((f) => f.id));
  const downloadIds = unique('download', atlas.downloads.map((d) => d.id));
  const chapterIds = unique('chapter', atlas.chapters.map((c) => c.id));
  const categoryIds = unique('category', atlas.categories.map((c) => c.id));
  unique('audience', atlas.audiences.map((a) => a.id));
  unique('course', atlas.courses.map((c) => c.slug));
  unique('company', atlas.companies.map((c) => c.slug));

  const usedByAudience = new Set<string>();
  for (const a of atlas.audiences) {
    for (const id of a.featureIds) {
      if (!featureIds.has(id)) errors.push(`audience ${a.id} → unknown feature ${id}`);
      usedByAudience.add(id);
    }
    for (const id of a.downloadIds) if (!downloadIds.has(id)) errors.push(`audience ${a.id} → unknown download ${id}`);
    if (a.firstSteps.length > 3) errors.push(`audience ${a.id} has more than 3 first steps`);
  }

  for (const f of atlas.features) {
    if (!f.href.startsWith('/')) errors.push(`feature ${f.id} href must start with /`);
    if (!categoryIds.has(f.category)) errors.push(`feature ${f.id} → unknown category ${f.category}`);
    if (!chapterIds.has(f.chapter)) errors.push(`feature ${f.id} → unknown chapter ${f.chapter}`);
    if (f.steps.length === 0 || f.steps.length > 3) errors.push(`feature ${f.id} needs 1–3 steps`);
    if (f.what.length > 220) warnings.push(`feature ${f.id} one-liner is long (${f.what.length} chars)`);
    if (f.status === 'thin' && f.highlight) errors.push(`feature ${f.id} is thin but highlighted`);
    if (f.status === 'coming-soon' && f.highlight) errors.push(`feature ${f.id} is coming soon but highlighted`);
    if (!usedByAudience.has(f.id)) warnings.push(`feature ${f.id} is not in any audience list (shown only in the full grid)`);
  }

  for (const j of atlas.journey) {
    for (const id of j.featureIds) if (!featureIds.has(id)) errors.push(`journey ${j.id} → unknown feature ${id}`);
  }

  for (const d of atlas.downloads) {
    if (!d.href.startsWith('/downloads/') && !d.href.startsWith('/books/')) errors.push(`download ${d.id} must be served from /downloads/ or /books/`);
  }

  const courseStat = atlas.stats.find((s) => s.id === 'courses');
  if (courseStat && courseStat.value !== String(atlas.courses.length)) {
    errors.push(`stats.courses says ${courseStat.value} but ${atlas.courses.length} courses are listed`);
  }

  walk(atlas, '', (path, key, text) => {
    if (text.includes('[FILL:')) fills.push({ path, text });
    if (!NON_VISIBLE_KEYS.has(key) && /TieEdu/.test(text)) errors.push(`old brand spelling "TieEdu" in ${path}`);
    if (!NON_VISIBLE_KEYS.has(key) && /tieedu\.com/i.test(text)) errors.push(`wrong domain tieedu.com in ${path}`);
  });

  return { errors, warnings, fills };
}

/**
 * What the public page / public booklet may show: hidden audiences, internal chapters and
 * unapproved numbers removed. Coming-soon features stay out unless `showComingSoon` is set.
 */
export function publicAtlas(atlas: Atlas, opts: { showComingSoon?: boolean } = {}): Atlas {
  const features = atlas.features.filter((f) => !f.hidden && (opts.showComingSoon || f.status !== 'coming-soon'));
  const keep = new Set(features.map((f) => f.id));
  return {
    ...atlas,
    audiences: atlas.audiences
      .filter((a) => !a.hidden)
      .map((a) => ({ ...a, featureIds: a.featureIds.filter((id) => keep.has(id)) })),
    features,
    journey: atlas.journey.map((j) => ({ ...j, featureIds: j.featureIds.filter((id) => keep.has(id)) })),
    chapters: atlas.chapters.filter((c) => !c.internal),
    stats: atlas.stats.filter((s) => s.approved),
  };
}

/** Replaces every [FILL: …] string with '' so nothing unfinished reaches a visitor. */
export function stripFills<T>(value: T): T {
  if (typeof value === 'string') return (value.includes('[FILL:') ? '' : value) as T;
  if (Array.isArray(value)) return value.map((v) => stripFills(v)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = stripFills(v);
    return out as T;
  }
  return value;
}
