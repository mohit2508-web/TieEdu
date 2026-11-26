// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * Knowledge search for RAG labs (plan §5.2 RAG): BM25 over chunks.
 *
 * Lexical search first, because it is deterministic (the same question finds
 * the same chunks in the browser, in CI and in grading) and needs no
 * embeddings provider. Vector search joins later as a second ranker once an
 * embeddings provider is chosen (pgvector on the server).
 */

export interface Doc {
  id: string;
  title: string;
  text: string;
}

export interface Chunk {
  id: string;
  docId: string;
  title: string;
  text: string;
}

export interface Hit extends Chunk {
  score: number;
}

const STOP = new Set('a an and are as at be by can do does for from has have how i if in is it its me my of on or our the their there this to was we what when where which who will with you your'.split(' '));

export function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9ऀ-ॿ\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w));
}

/** Split docs into paragraph chunks (blank-line separated). */
export function chunkDocs(docs: Doc[]): Chunk[] {
  const out: Chunk[] = [];
  for (const d of docs) {
    d.text
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean)
      .forEach((p, i) => out.push({ id: `${d.id}#${i + 1}`, docId: d.id, title: d.title, text: p }));
  }
  return out;
}

export class Bm25Index {
  private docs: Array<{ chunk: Chunk; tf: Map<string, number>; len: number }>;
  private df = new Map<string, number>();
  private avg: number;

  constructor(chunks: Chunk[], private k1 = 1.2, private b = 0.75) {
    this.docs = chunks.map((chunk) => {
      const ts = tokens(`${chunk.title} ${chunk.text}`);
      const tf = new Map<string, number>();
      for (const t of ts) tf.set(t, (tf.get(t) || 0) + 1);
      for (const t of tf.keys()) this.df.set(t, (this.df.get(t) || 0) + 1);
      return { chunk, tf, len: ts.length };
    });
    this.avg = this.docs.reduce((s, d) => s + d.len, 0) / Math.max(1, this.docs.length);
  }

  search(query: string, k = 4): Hit[] {
    const q = [...new Set(tokens(query))];
    const n = this.docs.length;
    const scored = this.docs.map((d) => {
      let score = 0;
      for (const t of q) {
        const f = d.tf.get(t);
        if (!f) continue;
        const df = this.df.get(t) || 0;
        const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        score += (idf * f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + (this.b * d.len) / this.avg));
      }
      return { ...d.chunk, score: Math.round(score * 1000) / 1000 };
    });
    return scored
      .filter((h) => h.score > 0)
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
      .slice(0, Math.max(1, Math.min(10, k)));
  }
}
