/** Agent Lab band certificates in the browser (Maker first). The server checks every step and signs. */

import { apiFetch, API_BASE_URL } from '@/lib/api';

const BASE = `${API_BASE_URL}/labcert`;

export interface MakerCertSummary { serial: string; name: string; issued_at: string; verify_url: string }
export interface MakerCertStatus {
  missions: { done: number; total: number; missing: string[] };
  bench: boolean;
  check: boolean;
  ready: boolean;
  certificate: MakerCertSummary | null;
}
export interface MakerCheckResult { score: number; total: number; passed: boolean; right: boolean[]; xp_gained: number; new_badges: string[] }

async function json<T>(r: Response): Promise<T> {
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(b?.error || 'That did not work. Try again.');
  return b as T;
}
export const getMakerCert = () => apiFetch(`${BASE}/maker`).then((r) => json<MakerCertStatus>(r));
export const takeMakerCheck = (answers: number[]) => apiFetch(`${BASE}/maker/check`, { method: 'POST', body: JSON.stringify({ answers }) }).then((r) => json<MakerCheckResult>(r));
export const issueMakerCert = (name: string) => apiFetch(`${BASE}/maker`, { method: 'POST', body: JSON.stringify({ name }) }).then((r) => json<{ certificate: MakerCertSummary; xp_gained: number }>(r));

/** Downloads the signed PDF (needs the auth header, so it goes through fetch). */
export async function downloadMakerCert(serial: string): Promise<void> {
  const res = await apiFetch(`${BASE}/maker/pdf`);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Could not download the certificate.');
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = `TiEEdu-Maker-Certificate-${serial}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
