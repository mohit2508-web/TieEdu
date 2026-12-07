/**
 * Candidate exam helpers: paper decryption, server-time offset, and the
 * answer sync queue (TIEEDU_EXAM_PORTAL_PLAN.md §4.5, §9.4).
 */
import { api, ApiError } from './api';

export interface DeliveredItem {
  item_id: string;
  no: number;
  kind: 'mcq_single' | 'mcq_multi' | 'numeric' | 'fill' | 'coding' | 'sql' | 'subjective' | 'file' | 'audio' | 'typing';
  stem: string;
  options: { id: string; text: string }[];
  multi: boolean;
  coding: { languages: string[]; starter: Record<string, string>; samples: { input: string; output: string }[]; time_limit_ms: number } | null;
  sql: { setup: string } | null;
  marked?: { word_limit: number | null; file_types: string[]; max_seconds: number | null } | null;
  typing?: { passage: string; seconds: number } | null;
  passage_id: string | null;
}
export interface DeliveredPaper {
  title: string;
  minutes: number;
  sections: Array<{ key: string; title: string; marks: { correct: number; wrong: number }; items: DeliveredItem[] }>;
  passages: Record<string, { title: string; body: string }>;
}

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** AES-GCM decrypt of the paper downloaded in the lobby, with the key released at the start. */
export async function decryptPaper(blob: string, keyB64: string): Promise<DeliveredPaper> {
  const { iv, data } = JSON.parse(blob);
  const key = await crypto.subtle.importKey('raw', b64(keyB64), 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(iv) }, key, b64(data));
  return JSON.parse(new TextDecoder().decode(plain));
}

/** Milliseconds to add to Date.now() to get the server's clock. */
export const serverOffset = (serverNow: string | Date) => new Date(serverNow).getTime() - Date.now();

export function fmtClock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(sec).padStart(2, '0')}`;
}

export const keyStore = {
  get: (aid: string) => (typeof window === 'undefined' ? null : sessionStorage.getItem(`exam:key:${aid}`)),
  set: (aid: string, key: string) => sessionStorage.setItem(`exam:key:${aid}`, key),
  clear: (aid: string) => sessionStorage.removeItem(`exam:key:${aid}`),
};

export interface LocalAnswer { response: unknown; marked: boolean; seq: number }
export type SyncState = 'saved' | 'saving' | 'offline' | 'locked';

/**
 * Every change is written to this device first (localStorage), then sent in
 * batches. Each change gets a higher sequence number; the server keeps the
 * highest, so retries are safe. If the network drops, answers stay on the
 * device and go up when it returns.
 */
export class AnswerSync {
  private pending = new Map<string, LocalAnswer>();
  private answers = new Map<string, LocalAnswer>();
  private seq = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private interval: ReturnType<typeof setInterval> | null = null;
  private flushing = false;
  state: SyncState = 'saved';
  onState: (s: SyncState) => void = () => {};
  onLocked: (reason: string) => void = () => {};

  constructor(private attemptId: string) {
    try {
      const saved = JSON.parse(localStorage.getItem(this.k('answers')) || '{}');
      const pend = JSON.parse(localStorage.getItem(this.k('pending')) || '{}');
      this.seq = Number(localStorage.getItem(this.k('seq')) || 0);
      for (const [id, v] of Object.entries(saved)) this.answers.set(id, v as LocalAnswer);
      for (const [id, v] of Object.entries(pend)) this.pending.set(id, v as LocalAnswer);
    } catch {
      /* a broken local copy is ignored; the server copy is loaded on top */
    }
  }

  private k = (name: string) => `exam:${this.attemptId}:${name}`;
  private persist() {
    try {
      localStorage.setItem(this.k('answers'), JSON.stringify(Object.fromEntries(this.answers)));
      localStorage.setItem(this.k('pending'), JSON.stringify(Object.fromEntries(this.pending)));
      localStorage.setItem(this.k('seq'), String(this.seq));
    } catch {
      /* storage full: answers still go to the server */
    }
  }
  private set(s: SyncState) {
    if (this.state === 'locked') return;
    this.state = s;
    this.onState(s);
  }

  /** Merges the server's copy: a server answer wins unless this device has a newer unsent one. */
  loadServer(rows: { itemId: string; response: unknown; marked: boolean; seq: number }[]) {
    for (const r of rows) {
      this.seq = Math.max(this.seq, r.seq);
      const p = this.pending.get(r.itemId);
      if (!p || p.seq <= r.seq) {
        this.answers.set(r.itemId, { response: r.response, marked: r.marked, seq: r.seq });
        this.pending.delete(r.itemId);
      }
    }
    this.persist();
    if (this.pending.size) this.schedule(200);
  }

  get(itemId: string) {
    return this.answers.get(itemId);
  }
  all() {
    return this.answers;
  }

  put(itemId: string, response: unknown, marked: boolean) {
    const a = { response, marked, seq: ++this.seq };
    this.answers.set(itemId, a);
    this.pending.set(itemId, a);
    this.persist();
    this.set('saving');
    this.schedule(800);
  }

  private schedule(ms: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  start() {
    this.interval = setInterval(() => this.pending.size && void this.flush(), 5000);
    window.addEventListener('online', this.onOnline);
  }
  stop() {
    if (this.interval) clearInterval(this.interval);
    if (this.timer) clearTimeout(this.timer);
    window.removeEventListener('online', this.onOnline);
  }
  private onOnline = () => void this.flush();

  async flush(): Promise<boolean> {
    if (this.flushing || this.state === 'locked') return this.pending.size === 0;
    if (!this.pending.size) {
      this.set('saved');
      return true;
    }
    this.flushing = true;
    const batch = [...this.pending].slice(0, 50).map(([itemId, a]) => ({ itemId, response: a.response, marked: a.marked, seq: a.seq }));
    try {
      const res = await api<{ locked?: string[] }>(`/candidate/attempts/${this.attemptId}/answers`, { body: { answers: batch } });
      for (const b of batch) if (this.pending.get(b.itemId)?.seq === b.seq) this.pending.delete(b.itemId);
      // E8d: answers for a section that has closed are not taken; drop them (the exam goes on).
      for (const id of res?.locked ?? []) this.pending.delete(id);
      this.persist();
      this.set(this.pending.size ? 'saving' : 'saved');
      if (this.pending.size) this.schedule(100);
      return this.pending.size === 0;
    } catch (e) {
      if (e instanceof ApiError && e.status === 423) {
        // Paused by the proctor: keep the answers here and try again later.
        this.set('saving');
        this.schedule(5000);
      } else if (e instanceof ApiError && e.status === 409) {
        this.state = 'locked';
        this.onState('locked');
        this.onLocked(e.code || 'locked');
      } else {
        this.set('offline');
        this.schedule(4000);
      }
      return false;
    } finally {
      this.flushing = false;
    }
  }

  clearLocal() {
    for (const n of ['answers', 'pending', 'seq']) localStorage.removeItem(this.k(n));
  }
}

/** Events for the server (strikes are decided there). Sent in small batches. */
export class EventReporter {
  private queue: { type: string; at: string; detail?: Record<string, unknown> }[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  onResult: (r: { strikes: number; limit: number; submitted: boolean }) => void = () => {};
  constructor(private attemptId: string) {}
  report(type: string, detail?: Record<string, unknown>) {
    this.queue.push({ type, at: new Date().toISOString(), detail });
    if (!this.timer) this.timer = setTimeout(() => void this.send(), 300);
  }
  private async send() {
    this.timer = null;
    const events = this.queue.splice(0, 50);
    if (!events.length) return;
    try {
      this.onResult(await api(`/candidate/attempts/${this.attemptId}/events`, { body: { events } }));
    } catch (e) {
      if (!(e instanceof ApiError)) {
        this.queue.unshift(...events);
        this.timer = setTimeout(() => void this.send(), 4000);
      }
    }
  }
}

export interface ClientChecks {
  fullscreen: boolean;
  extendedScreen: boolean | null;
  browser: string;
  chromium: boolean;
  screen: { w: number; h: number };
}

export function clientChecks(): ClientChecks {
  const nav = navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } };
  const brands = nav.userAgentData?.brands?.map((b) => b.brand) || [];
  const chromium = brands.some((b) => /Chromium|Google Chrome|Microsoft Edge/.test(b)) || /Chrome\//.test(navigator.userAgent);
  const ext = (screen as Screen & { isExtended?: boolean }).isExtended;
  return {
    fullscreen: !!document.fullscreenElement,
    extendedScreen: typeof ext === 'boolean' ? ext : null,
    browser: brands.filter((b) => !/Not.A.Brand/i.test(b)).join(', ') || navigator.userAgent.slice(0, 80),
    chromium,
    screen: { w: screen.width, h: screen.height },
  };
}
