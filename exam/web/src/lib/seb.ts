/**
 * Safe Exam Browser in the page (E5a). SEB sends its key checks in HTTP
 * headers by itself; newer versions also expose them to JavaScript, which we
 * send along as a second way to prove the right config. Nothing here can be
 * faked into a pass: the server checks the hashes against its own keys.
 */

type SebApi = { security?: { configKey?: string; browserExamKey?: string; updateKeys?: (cb: () => void) => void }; version?: string };
const sebApi = () => (typeof window !== 'undefined' ? (window as unknown as { SafeExamBrowser?: SebApi }).SafeExamBrowser : undefined);

/** Looks like SEB (its user agent or its JavaScript API). Only a hint: the server decides. */
export const looksLikeSeb = () => typeof navigator !== 'undefined' && (/SEB\//.test(navigator.userAgent) || !!sebApi());

/** The JS-API proof (SEB 3.3.2+ Windows, 3.0+ macOS/iOS); null elsewhere. */
export async function sebJsProof(): Promise<{ pageUrl: string; configKey?: string; browserExamKey?: string } | null> {
  const s = sebApi()?.security;
  if (!s) return null;
  if (s.updateKeys) await new Promise<void>((res) => { try { s.updateKeys!(() => res()); } catch { res(); } setTimeout(res, 2000); });
  return { pageUrl: window.location.href.split('#')[0], configKey: s.configKey, browserExamKey: s.browserExamKey };
}

/** The per-attempt token the server gives the SEB session; kept for reloads inside SEB only. */
export const sebTokenStore = {
  get: (attemptId: string) => { try { return sessionStorage.getItem(`exam:seb:${attemptId}`); } catch { return null; } },
  set: (attemptId: string, t: string) => { try { sessionStorage.setItem(`exam:seb:${attemptId}`, t); } catch { /* memory only */ } },
};
