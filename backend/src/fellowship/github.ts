import { HqError } from './store';
import { CODE_RE } from './grading';

/**
 * Reads a milestone submission from GitHub (read-only REST API).
 * Uses PULSE_GITHUB_TOKEN like Project Pulse (5,000 requests an hour; 60
 * without it). FELLOW_GITHUB_API overrides the address, for tests.
 */

const MAX_FILES = 150;
const MAX_FILE_BYTES = 150_000;
const MAX_TOTAL_BYTES = 2_000_000;

export const parseRepo = (input: string): string | null => {
  const s = String(input || '').trim();
  const m = s.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i) || s.match(/^([\w.-]+)\/([\w.-]+)$/);
  return m ? `${m[1]}/${m[2]}` : null;
};

async function gh(path: string) {
  const base = (process.env.FELLOW_GITHUB_API || 'https://api.github.com').replace(/\/+$/, '');
  const token = process.env.PULSE_GITHUB_TOKEN;
  let res: Response;
  try {
    res = await fetch(base + path, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'TiEEdu-Fellowship', ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  } catch {
    throw new HqError(502, 'Could not reach GitHub. Try again in a minute.');
  }
  if (res.status === 404) throw new HqError(404, 'Repository not found. Make it public, or add the TiEEdu account as a read collaborator.');
  if (res.status === 409) return null;
  if (res.status === 403 || res.status === 429) throw new HqError(429, 'GitHub is limiting requests right now. Try again in a few minutes.');
  if (!res.ok) throw new HqError(502, `GitHub answered ${res.status}.`);
  return res.json() as Promise<any>;
}

export interface Snapshot {
  head_sha: string;
  commits: Array<{ sha: string; at: string; message: string; author: string }>;
  files: Array<{ path: string; code: string }>;
  languages: string[];
}

export async function snapshot(repo: string, sinceIso: string): Promise<Snapshot> {
  const meta = await gh(`/repos/${repo}`);
  const branch = encodeURIComponent(meta?.default_branch || 'main');
  const list: any[] = [];
  for (let page = 1; page <= 3; page++) {
    const p = await gh(`/repos/${repo}/commits?sha=${branch}&since=${encodeURIComponent(sinceIso)}&per_page=100&page=${page}`);
    list.push(...(p || []));
    if (!p || p.length < 100) break;
  }
  const head = await gh(`/repos/${repo}/commits?sha=${branch}&per_page=1`);
  if (!head?.length) throw new HqError(409, 'The repository is empty. Push your work first.');
  const headSha = String(head[0].sha);
  const tree = await gh(`/repos/${repo}/git/trees/${headSha}?recursive=1`);
  const blobs = (tree?.tree || [])
    .filter((b: any) => b.type === 'blob' && (CODE_RE.test(b.path) || /(^|\/)README(\.md)?$/i.test(b.path)) && !/(^|\/)(node_modules|vendor|dist|build|\.venv|venv|__pycache__)\//.test(b.path) && (b.size ?? 0) <= MAX_FILE_BYTES)
    .slice(0, MAX_FILES);
  const files: Snapshot['files'] = [];
  let total = 0;
  for (const b of blobs) {
    if (total > MAX_TOTAL_BYTES) break;
    const blob = await gh(`/repos/${repo}/git/blobs/${b.sha}`);
    const code = Buffer.from(String(blob?.content || ''), 'base64').toString('utf8');
    total += code.length;
    files.push({ path: String(b.path), code });
  }
  const ext = (p: string) => (p.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
  return {
    head_sha: headSha,
    commits: list.map((c) => ({ sha: String(c.sha).slice(0, 7), at: c.commit?.author?.date || c.commit?.committer?.date || '', message: String(c.commit?.message || '').split('\n')[0].slice(0, 140), author: String(c.commit?.author?.email || c.author?.login || '') })),
    files,
    languages: [...new Set(files.filter((f) => CODE_RE.test(f.path)).map((f) => ext(f.path)))],
  };
}
