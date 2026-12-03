import { serverApiBase } from '@/lib/companyPagesApi';
import { FALLBACK_EVENTS, type TieEvent } from './content';

/** Server-side (getServerSideProps): the published events, or the fallback list. */
export async function fetchPublicEvents(): Promise<TieEvent[]> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(`${serverApiBase()}/events`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) throw new Error(String(res.status));
    const body = (await res.json()) as { events: TieEvent[] };
    return Array.isArray(body.events) ? body.events : FALLBACK_EVENTS;
  } catch {
    return FALLBACK_EVENTS;
  }
}
