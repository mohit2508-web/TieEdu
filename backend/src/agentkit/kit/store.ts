// GENERATED from shared/agent-kit/src by scripts/sync-agent-kit.mjs. Do not edit here.
/**
 * The TiEEdu Agent Store (plan §17, phase E). Learners list agents that
 * passed their tests; companies "Request this agent" and TiEEdu handles the
 * deal (owner decision 2026-11-27: request a quote, no checkout). A person
 * approves every listing. Under-18 makers need a guardian's consent (part 2).
 */

export const STORE_CATEGORIES = [
  { id: 'support', label: 'Customer support', emoji: '🎧' },
  { id: 'sales', label: 'Retail and sales', emoji: '🛍️' },
  { id: 'data', label: 'Data and reports', emoji: '📊' },
  { id: 'education', label: 'Education and tutoring', emoji: '🎓' },
  { id: 'dev', label: 'Developer tools', emoji: '🧑‍💻' },
  { id: 'security', label: 'Security and compliance', emoji: '🛡️' },
  { id: 'ops', label: 'Operations', emoji: '⚙️' },
  { id: 'fun', label: 'Everyday helpers', emoji: '🏡' },
] as const;
export type StoreCategory = (typeof STORE_CATEGORIES)[number]['id'];

export const QUOTE_TIMELINES = [
  { id: 'asap', label: 'As soon as possible' },
  { id: 'month', label: 'Within a month' },
  { id: 'quarter', label: 'In the next 3 months' },
  { id: 'exploring', label: 'Just exploring' },
] as const;
export const QUOTE_BUDGETS = [
  { id: 'under_25k', label: 'Under ₹25,000' },
  { id: '25k_1l', label: '₹25,000 – ₹1 lakh' },
  { id: '1l_5l', label: '₹1 – 5 lakh' },
  { id: 'above_5l', label: 'Above ₹5 lakh' },
  { id: 'not_sure', label: 'Not sure yet' },
] as const;

export const STORE_LIMITS = { title: 60, summary: 140, description: 2000, uses: 6, use: 90, creator: 40, perUser: 20 };

/** How a listing was checked, shown on its page. */
export type Verification =
  | { kind: 'L2'; lab_id: string; lab_title: string; track: string; task_rate: number; safety_rate: number; usd_per_case: number; at: string }
  | { kind: 'missions'; world: string; passed: string[]; at: string };

const clean = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** What a maker writes for their listing. Returns cleaned fields or an error in plain words. */
export function checkListingText(raw: unknown):
  | { ok: true; title: string; summary: string; description: string; uses: string[]; category: StoreCategory; creator_name: string }
  | { ok: false; error: string } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const title = clean(r.title, STORE_LIMITS.title);
  if (title.length < 4) return { ok: false, error: 'Give your agent a clear title.' };
  const summary = clean(r.summary, STORE_LIMITS.summary);
  if (summary.length < 15) return { ok: false, error: 'Say in one sentence what it does for a business (at least 15 characters).' };
  const description = String(r.description ?? '').trim().slice(0, STORE_LIMITS.description);
  const uses = (Array.isArray(r.uses) ? r.uses : String(r.uses ?? '').split('\n')).map((u) => clean(u, STORE_LIMITS.use)).filter(Boolean).slice(0, STORE_LIMITS.uses);
  if (!uses.length) return { ok: false, error: 'List at least one thing it can do.' };
  const category = String(r.category || '') as StoreCategory;
  if (!STORE_CATEGORIES.some((c) => c.id === category)) return { ok: false, error: 'Pick a category.' };
  const creator_name = clean(r.creator_name, STORE_LIMITS.creator);
  if (creator_name.length < 2) return { ok: false, error: 'Type the name to show as the maker.' };
  if (r.adult !== true) return { ok: false, error: 'Listing in the Store needs you to be 18 or older for now. Listing with a parent’s consent is coming soon.' };
  if (r.terms !== true) return { ok: false, error: 'Please agree that TiEEdu handles the deal with the company.' };
  return { ok: true, title, summary, description, uses, category, creator_name };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** A company's "Request this agent". The hidden `website` field must stay empty (bots fill it). */
export function checkQuote(raw: unknown):
  | { ok: true; company: string; contact_name: string; email: string; phone: string; need: string; timeline: string; budget: string }
  | { ok: false; error: string; bot?: boolean } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (String(r.website ?? '').trim()) return { ok: false, error: 'Request not accepted.', bot: true };
  const company = clean(r.company, 80);
  if (company.length < 2) return { ok: false, error: 'Type your company or organisation name.' };
  const contact_name = clean(r.contact_name, 60);
  if (contact_name.length < 2) return { ok: false, error: 'Type your name.' };
  const email = clean(r.email, 120).toLowerCase();
  if (!EMAIL.test(email)) return { ok: false, error: 'Type a work email we can reply to.' };
  const phone = String(r.phone ?? '').replace(/[^\d+]/g, '').slice(0, 15);
  if (phone && phone.replace(/\D/g, '').length < 10) return { ok: false, error: 'The phone number looks too short.' };
  const need = String(r.need ?? '').trim().slice(0, 1500);
  if (need.length < 20) return { ok: false, error: 'Tell us a little about what you need (at least 20 characters).' };
  const timeline = String(r.timeline || 'exploring');
  if (!QUOTE_TIMELINES.some((x) => x.id === timeline)) return { ok: false, error: 'Pick a timeline.' };
  const budget = String(r.budget || 'not_sure');
  if (!QUOTE_BUDGETS.some((x) => x.id === budget)) return { ok: false, error: 'Pick a budget range.' };
  if (r.consent !== true) return { ok: false, error: 'Please allow TiEEdu to contact you about this request.' };
  return { ok: true, company, contact_name, email, phone, need, timeline, budget };
}

export const DEAL_STATUSES = ['new', 'contacted', 'proposal', 'won', 'lost'] as const;
export type DealStatus = (typeof DEAL_STATUSES)[number];
