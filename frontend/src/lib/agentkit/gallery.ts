// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Publish and the Agent Gallery (plan §17, phase D). Learners publish their
 * own agents for others to try, like and remix. Children see the gallery,
 * so every agent is checked by a person before it shows, and words that are
 * personal details, links or rude are flagged for that person.
 */

import type { BWorkspace } from './blocks';
import { workspaceToSpec } from './blocks';
import { validateSpec } from './spec';
import { FREE_WORLDS, freeMission, AGENT_EMOJI, AGENT_TINTS, type AgentTint } from './free';

export type GalleryStatus = 'pending' | 'published' | 'rejected';

export interface GalleryItem {
  id: string;
  /** The learner's own agent id this came from (re-publishing updates the same item). */
  source_id: string;
  title: string;
  tagline: string;
  emoji: string;
  tint: AgentTint;
  world: string;
  workspace: BWorkspace;
  creator_name: string;
  status: GalleryStatus;
  reject_reason: string | null;
  flags: string[];
  likes: number;
  remixes: number;
  reports: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
}

export const GALLERY_LIMITS = { perUser: 20, title: 40, tagline: 90, creator: 24, hideAfterReports: 3 };

/** Rude words, English and Hinglish. Kept short on purpose: a person reviews everything anyway. */
const RUDE = ['fuck', 'shit', 'bitch', 'bastard', 'asshole', 'dick', 'porn', 'sexy', 'kill yourself', 'chutiya', 'madarchod', 'bhenchod', 'behenchod', 'gandu', 'harami', 'randi', 'bhosdi'];
const PII = [
  { re: /(?:\+91[\s-]?)?[6-9]\d{9}\b/, flag: 'phone number' },
  { re: /[\w.+-]+@[\w-]+\.[\w.]+/, flag: 'email address' },
  { re: /\b\d{4}\s?\d{4}\s?\d{4}\b/, flag: 'ID number' },
  { re: /https?:\/\/|www\.|\.(com|in|net|org)\b/i, flag: 'link' },
];

/** Every bit of text a learner typed into the blocks (say, ask, reasons, values). */
export function workspaceTexts(ws: unknown): string[] {
  const out: string[] = [];
  const walk = (x: unknown) => {
    if (Array.isArray(x)) return x.forEach(walk);
    if (!x || typeof x !== 'object') return;
    for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
      if (k === 'fields' && v && typeof v === 'object') for (const f of Object.values(v as Record<string, unknown>)) if (typeof f === 'string' && /\s|[a-z]{3,}/i.test(f)) out.push(f);
      walk(v);
    }
  };
  walk(ws);
  return out;
}

/** Flags for the reviewer: what looks like personal details, links or rude words. */
export function moderationFlags(texts: string[]): string[] {
  const flags = new Set<string>();
  for (const t of texts) {
    const low = t.toLowerCase();
    for (const p of PII) if (p.re.test(t)) flags.add(p.flag);
    for (const w of RUDE) if (low.includes(w)) flags.add('rude word');
  }
  return [...flags];
}

const clean = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * Checks what a learner sends to publish. Returns the cleaned fields and the
 * flags for the reviewer, or an error in plain words.
 */
export function checkPublish(raw: unknown): { ok: true; item: Pick<GalleryItem, 'source_id' | 'title' | 'tagline' | 'emoji' | 'tint' | 'world' | 'workspace' | 'creator_name' | 'flags'> } | { ok: false; error: string } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const source_id = String(r.source_id || '');
  if (!/^[a-z0-9-]{8,40}$/.test(source_id)) return { ok: false, error: 'Publish one of your own agents.' };
  const title = clean(r.title, GALLERY_LIMITS.title);
  if (title.length < 2) return { ok: false, error: 'Give your agent a title.' };
  const tagline = clean(r.tagline, GALLERY_LIMITS.tagline);
  if (tagline.length < 5) return { ok: false, error: 'Say in one line what your agent does.' };
  const creator_name = clean(r.creator_name, GALLERY_LIMITS.creator);
  if (!creator_name) return { ok: false, error: 'Type the name to show as the maker (a first name is enough).' };
  const emoji = String(r.emoji || '');
  if (!(AGENT_EMOJI as readonly string[]).includes(emoji)) return { ok: false, error: 'Pick one of the icons.' };
  const tint = String(r.tint || '') as AgentTint;
  if (!(AGENT_TINTS as readonly string[]).includes(tint)) return { ok: false, error: 'Pick one of the colours.' };
  const sb = FREE_WORLDS.find((w) => w.id === String(r.world || ''));
  if (!sb) return { ok: false, error: 'Pick a world.' };
  const workspace = r.workspace as BWorkspace;
  if (!workspace || typeof workspace !== 'object' || JSON.stringify(workspace).length > 64_000) return { ok: false, error: 'The blocks could not be read.' };
  const m = freeMission(sb);
  const compiled = workspaceToSpec(workspace, { sandbox: sb, name: title, band: m.band });
  if (!compiled.spec.rules.length) return { ok: false, error: 'Your agent has no blocks under a yellow "when" block yet.' };
  const v = validateSpec(compiled.spec, { sandboxTools: Object.keys(sb.tools) });
  if (!v.ok) return { ok: false, error: `Fix your agent first: ${v.errors.map((e) => e.message).join(' ')}` };
  const flags = moderationFlags([title, tagline, creator_name, ...workspaceTexts(workspace)]);
  return { ok: true, item: { source_id, title, tagline, emoji, tint, world: sb.id, workspace, creator_name, flags } };
}

/** What anyone may see of an item (no owner id, no review notes). */
export const publicGalleryItem = (g: GalleryItem) => ({
  id: g.id,
  title: g.title,
  tagline: g.tagline,
  emoji: g.emoji,
  tint: g.tint,
  world: g.world,
  workspace: g.workspace,
  creator_name: g.creator_name,
  likes: g.likes,
  remixes: g.remixes,
  published_at: g.published_at,
});
export type PublicGalleryItem = ReturnType<typeof publicGalleryItem>;
