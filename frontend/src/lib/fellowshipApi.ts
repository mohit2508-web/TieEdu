import { API_BASE_URL, apiFetch } from '@/lib/api';

/** Student side of a Fellowship programme (backend routes/fellowship.routes.ts). */

export type FellowError = Error & { status?: number };

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await apiFetch(`${API_BASE_URL}/fellowship${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  if (!res.ok) {
    const err = new Error(json?.error || `Request failed (${res.status})`) as FellowError;
    err.status = res.status;
    throw err;
  }
  return json as T;
}

export interface PublicProgramme {
  programme: {
    slug: string;
    college_name: string;
    cohort_label: string;
    stage: string;
    registration_open: boolean;
    test_date: string | null;
    lab_start: string | null;
    lab_end: string | null;
    intro: string;
    fee_inr: number;
    branches: string[];
  };
  consent: { version: string; points: string[] };
  test: { minutes: number; booking_cutoff_hours: number };
}

export interface MyStatus {
  enrolment: { roll_no: string; name: string; branch: string | null; status: string; registered_at: string | null } | null;
  request: { status: 'pending' | 'approved' | 'rejected'; note: string | null; roll_no: string } | null;
  booking: { booking_id: string; slot_id: string; starts_at: string; room: string } | null;
}

export interface OpenSlot {
  slot_id: string;
  starts_at: string;
  room: string;
  seats_left: number;
  bookable: boolean;
}

export const fellowProgramme = (slug: string) => req<PublicProgramme>('GET', `/c/${encodeURIComponent(slug)}`);
export const fellowMe = (slug: string) => req<MyStatus>('GET', `/c/${encodeURIComponent(slug)}/me`);
export const fellowRegister = (slug: string, body: { roll_no: string; consent: boolean; name: string; branch?: string }) =>
  req<{ status: 'registered' | 'pending'; message: string }>('POST', `/c/${encodeURIComponent(slug)}/register`, body);
export const fellowSlots = (slug: string) => req<{ slots: OpenSlot[] }>('GET', `/c/${encodeURIComponent(slug)}/slots`);
export const fellowBook = (slug: string, slotId: string) => req<MyStatus>('POST', `/c/${encodeURIComponent(slug)}/book`, { slot_id: slotId });
export const fellowCancel = (slug: string) => req<MyStatus>('POST', `/c/${encodeURIComponent(slug)}/cancel`);
