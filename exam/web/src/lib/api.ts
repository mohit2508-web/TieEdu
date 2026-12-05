/** Same-origin calls to the exam API. Cookies are httpOnly; the header blocks CSRF. */

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

/** L3 (Safe Exam Browser): the session token sent with every call once an exam has started. */
let sebHeader: string | null = null;
export const setSebHeader = (t: string | null) => {
  sebHeader = t;
};

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/v1${path}`, {
    method: opts.method || (opts.body === undefined ? 'GET' : 'POST'),
    headers: { 'content-type': 'application/json', 'x-exam-client': 'web', ...(sebHeader ? { 'x-exam-seb': sebHeader } : {}) },
    credentials: 'same-origin',
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, json.error || 'Something went wrong. Try again.', json.code);
  return json as T;
}

export const errText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.');

export const fmtDate = (d: string | Date | null | undefined) =>
  d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

export const human = (s: string | null | undefined) => (s || '').replace(/_/g, ' ');
