/**
 * Parents and principals (AGENTIC_PLAYGROUND_PLAN.md §10.1, phase 4 part 3).
 *
 * Parents: the teacher prints a parent card with a secret parent code per
 * child. With it a parent sees their own child's progress and screen time,
 * and gives or withdraws consent for the Real AI brain. We store no parent
 * email or phone; consent keeps the name, relation and a history.
 *
 * Principals: a signed-in user makes a school and shares its invite code;
 * teachers join their classes with it. The principal sees aggregates only:
 * no child's name, and no number for a group of fewer than 5 children.
 */

import crypto from 'crypto';
import QRCode from 'qrcode';
import { CODE_ALPHABET, MISSIONS, getMission, isStuck } from './kit';
import { ClassError, istDay, ownClass, type ClassRow, type ClassStore, type ConsentEntry, type SchoolRow, type StudentRow } from './classStore';

export const MIN_GROUP = 5;
export const PARENT_CODE_LENGTH = 10;
export const SCHOOLS_PER_PRINCIPAL = 3;
const RELATIONS = ['mother', 'father', 'guardian'] as const;

const now = () => new Date().toISOString();
const randomCode = (n: number) => Array.from(crypto.randomBytes(n), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
export const normalizeParentCode = (raw: unknown) =>
  String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, PARENT_CODE_LENGTH);
const isParentCode = (c: string) => c.length === PARENT_CODE_LENGTH && [...c].every((ch) => CODE_ALPHABET.includes(ch));
export const prettyParentCode = (c: string) => `${c.slice(0, 5)}-${c.slice(5)}`;

const lastDays = (activity: Record<string, number> | undefined, n: number, nowMs = Date.now()) =>
  Array.from({ length: n }, (_, i) => {
    const date = istDay(nowMs - (n - 1 - i) * 86_400_000);
    return { date, minutes: Math.round((activity?.[date] || 0) / 60) };
  });

// ---------------------------------------------------------------------------
// Parents
// ---------------------------------------------------------------------------

async function newParentCode(s: ClassStore) {
  let code = randomCode(PARENT_CODE_LENGTH);
  for (let i = 0; i < 10 && (await s.byParentCode(code)); i++) code = randomCode(PARENT_CODE_LENGTH);
  return code;
}

/** Give every child in the class a parent code (older rows had none). */
export async function ensureParentCodes(s: ClassStore, classId: string) {
  const out: StudentRow[] = [];
  for (const st of await s.listStudents(classId)) {
    if (!st.parent_code) {
      st.parent_code = await newParentCode(s);
      await s.saveStudent(st);
    }
    out.push(st);
  }
  return out;
}

export async function newParentCodeFor(s: ClassStore, teacherId: string, classId: string, studentId: string) {
  await ownClass(s, teacherId, classId);
  const st = await s.getStudent(studentId);
  if (!st || st.class_id !== classId) throw new ClassError(404, 'Student not found.');
  st.parent_code = await newParentCode(s);
  await s.saveStudent(st);
  return st;
}

/** Cards for the teacher to print: first name, code and a QR to the parent page. */
export async function parentCards(s: ClassStore, teacherId: string, classId: string, origin: string) {
  const c = await ownClass(s, teacherId, classId);
  const kids = await ensureParentCodes(s, classId);
  // The code travels in the URL hash, which browsers never send to a server.
  const cards = await Promise.all(
    kids.map(async (k) => ({
      name: k.name,
      code: prettyParentCode(k.parent_code!),
      qr_svg: await QRCode.toString(`${origin}/playground/parent#code=${k.parent_code}`, { type: 'svg', margin: 1, width: 120 }),
    })),
  );
  return { class_name: c.name, cards };
}

async function childByCode(s: ClassStore, raw: unknown) {
  const code = normalizeParentCode(raw);
  const st = isParentCode(code) ? await s.byParentCode(code) : null;
  const c = st ? await s.getClass(st.class_id) : null;
  if (!st || !c) throw new ClassError(404, 'That code did not work. Check it on the parent card from the school.');
  return { st, c };
}

/** What a parent sees: only their own child. */
export async function parentView(s: ClassStore, raw: unknown) {
  const { st, c } = await childByCode(s, raw);
  const school = c.school_id ? await s.getSchool(c.school_id) : null;
  const prog = await s.studentProgress(st.student_id);
  const starsBy = new Map(prog.map((p) => [p.mission_id, p.stars]));
  const columns = c.assignments.length ? c.assignments.map((a) => a.mission_id) : MISSIONS.filter((m) => m.band === 'explorer').map((m) => m.id);
  return {
    child: { name: st.name },
    class: { name: c.name, grade: c.grade, real_brain: c.real_brain },
    school: school ? { name: school.name } : null,
    missions: columns.map((id) => ({ mission_id: id, title: getMission(id)?.title || id, stars: starsBy.get(id) || 0, assigned: c.assignments.some((a) => a.mission_id === id) })),
    totals: { stars: prog.reduce((n, p) => n + p.stars, 0), missions_done: prog.filter((p) => p.stars > 0).length },
    placement: st.placement ? { band: st.placement.band } : null,
    week: lastDays(st.activity, 7),
    last_seen: st.last_seen,
    consent: st.consent ? { given: st.consent.given, parent_name: st.consent.parent_name, relation: st.consent.relation, at: st.consent.at } : null,
  };
}

/** Give or withdraw consent. Every change is kept in the history. */
export async function parentConsent(s: ClassStore, raw: unknown, body: any) {
  const { st } = await childByCode(s, raw);
  if (typeof body?.given !== 'boolean') throw new ClassError(400, 'Choose yes or no.');
  const parent_name = String(body?.parent_name ?? '').replace(/\s+/g, ' ').trim();
  if (parent_name.length < 2 || parent_name.length > 60 || !/^[\p{L}][\p{L}\p{M} .'-]*$/u.test(parent_name)) throw new ClassError(400, 'Type your full name (letters only).');
  const relation = String(body?.relation ?? '');
  if (!(RELATIONS as readonly string[]).includes(relation)) throw new ClassError(400, 'Choose mother, father or guardian.');
  const entry: ConsentEntry = { given: body.given, parent_name, relation, at: now() };
  st.consent = { ...entry, history: [...(st.consent?.history || []), entry].slice(-50) };
  await s.saveStudent(st);
  return { given: entry.given, parent_name, relation, at: entry.at };
}

// ---------------------------------------------------------------------------
// Schools and principals
// ---------------------------------------------------------------------------

const INVITE_LENGTH = 8;
const cleanText = (raw: unknown, max: number) => String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export async function ownSchool(s: ClassStore, principalId: string, schoolId: string) {
  const sc = await s.getSchool(schoolId);
  if (!sc || sc.principal_id !== principalId) throw new ClassError(404, 'School not found.');
  return sc;
}

async function newInvite(s: ClassStore) {
  let code = randomCode(INVITE_LENGTH);
  for (let i = 0; i < 10 && (await s.schoolByInvite(code)); i++) code = randomCode(INVITE_LENGTH);
  return code;
}

export async function createSchool(s: ClassStore, principalId: string, body: any): Promise<SchoolRow> {
  if ((await s.listSchools(principalId)).length >= SCHOOLS_PER_PRINCIPAL) throw new ClassError(409, `You can have up to ${SCHOOLS_PER_PRINCIPAL} schools.`);
  const name = cleanText(body?.name, 80);
  if (name.length < 3) throw new ClassError(400, 'Type the school’s name.');
  const row: SchoolRow = { school_id: crypto.randomUUID(), name, city: cleanText(body?.city, 60), principal_id: principalId, invite_code: await newInvite(s), created_at: now() };
  await s.saveSchool(row);
  return row;
}

export async function renewInvite(s: ClassStore, principalId: string, schoolId: string) {
  const sc = await ownSchool(s, principalId, schoolId);
  sc.invite_code = await newInvite(s);
  await s.saveSchool(sc);
  return sc;
}

/** A teacher joins their class to a school with its invite code. */
export async function joinSchool(s: ClassStore, teacherId: string, classId: string, raw: unknown) {
  const c = await ownClass(s, teacherId, classId);
  const code = normalizeParentCode(raw).slice(0, INVITE_LENGTH);
  const sc = code.length === INVITE_LENGTH ? await s.schoolByInvite(code) : null;
  if (!sc) throw new ClassError(404, 'No school has that invite code. Ask your principal for it.');
  c.school_id = sc.school_id;
  c.updated_at = now();
  await s.saveClass(c);
  return { school: { school_id: sc.school_id, name: sc.name } };
}

export async function leaveSchool(s: ClassStore, teacherId: string, classId: string) {
  const c = await ownClass(s, teacherId, classId);
  c.school_id = null;
  c.updated_at = now();
  await s.saveClass(c);
}

export async function removeClassFromSchool(s: ClassStore, principalId: string, schoolId: string, classId: string) {
  await ownSchool(s, principalId, schoolId);
  const c = await s.getClass(classId);
  if (!c || c.school_id !== schoolId) throw new ClassError(404, 'Class not found in this school.');
  c.school_id = null;
  await s.saveClass(c);
}

interface ClassAgg {
  class_id: string;
  name: string;
  grade: number;
  children: number;
  /** True when the class has fewer than MIN_GROUP children: no numbers shown. */
  hidden: boolean;
  active_7d: number | null;
  avg_stars: number | null;
  done_pct: number | null;
  stuck: number | null;
  minutes_7d_avg: number | null;
  placement: Record<'explorer' | 'builder' | 'maker' | 'none', number> | null;
  consent_given: number | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Aggregates only. A group of fewer than MIN_GROUP children shows no numbers. */
export async function schoolReport(s: ClassStore, principalId: string, schoolId: string, nowMs = Date.now()) {
  const school = await ownSchool(s, principalId, schoolId);
  const classes = await s.classesBySchool(schoolId);
  const weekStart = istDay(nowMs - 6 * 86_400_000);
  const perMission = new Map<string, { attempted: number; done: number; stars: number }>();
  const all = { children: 0, active: 0, stars: 0, done: 0, cells: 0, stuck: 0, minutes: 0, consent: 0 };
  const rows: ClassAgg[] = [];

  for (const c of classes) {
    const kids = await s.listStudents(c.class_id);
    const prog = await s.classProgress(c.class_id);
    const columns = c.assignments.length ? c.assignments.map((a) => a.mission_id) : MISSIONS.filter((m) => m.band === 'explorer').map((m) => m.id);
    const active = kids.filter((k) => Object.entries(k.activity || {}).some(([d, sec]) => d >= weekStart && sec > 0) || (k.last_seen && Date.parse(k.last_seen) > nowMs - 7 * 86_400_000)).length;
    const minutes = kids.reduce((n, k) => n + Object.entries(k.activity || {}).filter(([d]) => d >= weekStart).reduce((m, [, sec]) => m + sec, 0) / 60, 0);
    const stars = prog.reduce((n, p) => n + p.stars, 0);
    const done = prog.filter((p) => p.stars > 0 && columns.includes(p.mission_id)).length;
    const stuck = prog.filter((p) => isStuck(p)).length;
    const consent = kids.filter((k) => k.consent?.given).length;
    for (const p of prog) {
      const m = perMission.get(p.mission_id) || { attempted: 0, done: 0, stars: 0 };
      m.attempted++;
      if (p.stars > 0) m.done++;
      m.stars += p.stars;
      perMission.set(p.mission_id, m);
    }
    all.children += kids.length;
    all.active += active;
    all.stars += stars;
    all.done += done;
    all.cells += kids.length * columns.length;
    all.stuck += stuck;
    all.minutes += minutes;
    all.consent += consent;
    const hidden = kids.length < MIN_GROUP;
    const placement = { explorer: 0, builder: 0, maker: 0, none: 0 };
    for (const k of kids) placement[k.placement?.band || 'none']++;
    rows.push({
      class_id: c.class_id,
      name: c.name,
      grade: c.grade,
      children: kids.length,
      hidden,
      active_7d: hidden ? null : active,
      avg_stars: hidden ? null : round1(stars / Math.max(1, kids.length)),
      done_pct: hidden ? null : Math.round((done / Math.max(1, kids.length * columns.length)) * 100),
      stuck: hidden ? null : stuck,
      minutes_7d_avg: hidden ? null : Math.round(minutes / Math.max(1, kids.length)),
      placement: hidden ? null : placement,
      consent_given: hidden ? null : consent,
    });
  }

  const hiddenAll = all.children < MIN_GROUP;
  return {
    school: { school_id: school.school_id, name: school.name, city: school.city, invite_code: school.invite_code },
    generated_at: new Date(nowMs).toISOString(),
    min_group: MIN_GROUP,
    totals: {
      classes: classes.length,
      children: all.children,
      hidden: hiddenAll,
      active_7d: hiddenAll ? null : all.active,
      avg_stars: hiddenAll ? null : round1(all.stars / Math.max(1, all.children)),
      done_pct: hiddenAll ? null : Math.round((all.done / Math.max(1, all.cells)) * 100),
      stuck: hiddenAll ? null : all.stuck,
      minutes_7d_avg: hiddenAll ? null : Math.round(all.minutes / Math.max(1, all.children)),
      consent_given: hiddenAll ? null : all.consent,
    },
    classes: rows,
    missions: MISSIONS.filter((m) => perMission.has(m.id)).map((m) => {
      const x = perMission.get(m.id)!;
      const hidden = x.attempted < MIN_GROUP;
      return { mission_id: m.id, title: m.title, band: m.band, hidden, attempted: hidden ? null : x.attempted, done_pct: hidden ? null : Math.round((x.done / x.attempted) * 100), avg_stars: hidden ? null : round1(x.stars / x.attempted) };
    }),
  };
}

/** The class's school, for the teacher's view. */
export async function schoolOf(s: ClassStore, c: ClassRow) {
  const sc = c.school_id ? await s.getSchool(c.school_id) : null;
  return sc ? { school_id: sc.school_id, name: sc.name } : null;
}
