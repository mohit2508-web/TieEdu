import crypto from 'node:crypto';

/**
 * TiEEdu Exam E3b: drive rules (TIEEDU_EXAM_PORTAL_PLAN.md §4.3). Pure.
 */

export interface DriveCriteria {
  batch_years: number[];
  degrees: string[];
  branches: string[];
  colleges: string[];
  min_cgpa: number | null;
  max_backlogs: number | null;
}

export interface ProfileFacts {
  college: string;
  degree: string;
  branch: string;
  batch_year: number | null;
  cgpa: number | null;
  backlogs: number | null;
}

const norm = (s: string) => String(s || '').trim().toLowerCase().replace(/[.\s]+/g, ' ').replace(/\s+/g, ' ');
const inList = (value: string, list: string[]) => list.map(norm).includes(norm(value));

/**
 * Reasons this candidate cannot register, in words a candidate understands.
 * Empty = eligible. Empty criteria lists mean "any".
 */
export function eligibilityProblems(d: DriveCriteria, p: ProfileFacts | null): string[] {
  if (!p || !p.college) return ['Fill in your profile (college, degree, branch, passing year, CGPA) first.'];
  const out: string[] = [];
  if (d.batch_years.length) {
    if (p.batch_year === null) out.push('Add your passing-out year to your profile.');
    else if (!d.batch_years.includes(p.batch_year)) out.push(`This drive is for the ${d.batch_years.join(' / ')} batch; your profile says ${p.batch_year}.`);
  }
  if (d.degrees.length && !inList(p.degree, d.degrees)) out.push(`This drive is for ${d.degrees.join(', ')}; your profile says ${p.degree || 'no degree'}.`);
  if (d.branches.length && !inList(p.branch, d.branches)) out.push(`This drive is for ${d.branches.join(', ')}; your profile says ${p.branch || 'no branch'}.`);
  if (d.colleges.length && !inList(p.college, d.colleges)) out.push('This drive is only for students of certain colleges, and yours is not one of them.');
  if (d.min_cgpa !== null) {
    if (p.cgpa === null) out.push('Add your CGPA to your profile.');
    else if (p.cgpa < d.min_cgpa) out.push(`The minimum CGPA is ${d.min_cgpa}; your profile says ${p.cgpa}.`);
  }
  if (d.max_backlogs !== null) {
    if (p.backlogs === null) out.push('Add your number of active backlogs to your profile.');
    else if (p.backlogs > d.max_backlogs) out.push(`At most ${d.max_backlogs} active backlog${d.max_backlogs === 1 ? '' : 's'} allowed; your profile says ${p.backlogs}.`);
  }
  return out;
}

export function registrationProblem(d: { status: string; registration_opens_at: Date; registration_closes_at: Date }, now: Date): string | null {
  if (d.status !== 'open') return 'This drive is not open for registration.';
  if (now < d.registration_opens_at) return 'Registration has not opened yet.';
  if (now >= d.registration_closes_at) return 'Registration has closed.';
  return null;
}

/** Plan §4.3: a drive above 500 candidates (or with no limit) needs the Ops Manager's approval. */
export const APPROVAL_ABOVE = 500;
export const needsApproval = (capacity: number | null) => capacity === null || capacity > APPROVAL_ABOVE;

export const DRIVE_STATUSES = ['draft', 'pending_approval', 'open', 'closed', 'cancelled'] as const;
export type DriveStatus = (typeof DRIVE_STATUSES)[number];

/** What a drive must have before it can open. */
export function launchProblems(d: { title: string; role_title: string; description: string; registration_opens_at: Date; registration_closes_at: Date }, rounds: { kind: string; assessment_id: string | null; slots: number }[], now: Date): string[] {
  const p: string[] = [];
  if (d.title.trim().length < 5) p.push('Give the drive a title.');
  if (!d.role_title.trim()) p.push('Name the role.');
  if (d.description.trim().length < 80) p.push('Describe the role in at least a short paragraph (what the job is, where, and how selection works).');
  if (d.registration_closes_at <= d.registration_opens_at) p.push('Registration must close after it opens.');
  if (d.registration_closes_at <= now) p.push('The registration close date is in the past.');
  if (!rounds.length) p.push('Add at least one round.');
  if (rounds.length && rounds[0].kind !== 'assessment') p.push('The first round must be an online assessment.');
  if (rounds[0] && rounds[0].kind === 'assessment' && rounds[0].slots === 0) p.push('Add at least one slot to the first round.');
  if (rounds.some((r) => r.kind === 'assessment' && !r.assessment_id)) p.push('Every assessment round needs a published assessment.');
  return p;
}

/** Short code printed on the admit card; no confusable characters. */
const ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export function newAdmitCode(): string {
  const b = crypto.randomBytes(10);
  let s = '';
  for (const x of b) s += ALPHA[x % ALPHA.length];
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}

export const SLOT_BUFFER_MINUTES = 15;

export function slotProblem(startsAt: Date, now: Date, registrationClosesAt: Date): string | null {
  if (Number.isNaN(startsAt.getTime())) return 'Set the slot start time.';
  if (startsAt.getTime() < now.getTime() + 60 * 60_000) return 'A slot must start at least an hour from now, so candidates can book it.';
  if (startsAt < registrationClosesAt && startsAt.getTime() - now.getTime() < 0) return 'The slot is in the past.';
  return null;
}

export const csvList = (v: unknown, max = 30, len = 80): string[] =>
  (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,\n]/) : []).map((x) => String(x).trim().slice(0, len)).filter(Boolean).slice(0, max);

export const consentText = (orgName: string) =>
  `I agree that my TiEEdu Exam profile (name, email, phone, college, degree, branch, passing year, CGPA, backlogs) and my results in this drive are shared with ${orgName} for this drive only.`;
