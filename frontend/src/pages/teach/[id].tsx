import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { AlertTriangle, ArrowLeft, BookOpen, Lock, ShieldCheck, Maximize2, X, Pause, Play, Printer, Radio, RefreshCw, Square, Star, Trash2 } from 'lucide-react';
import { GRADES, PICTURES, getMission, isStuck, prettyCode } from '@/lib/agentkit';
import { addStudents, deleteClass, getClassView, joinSchool, leaveSchool, patchClass, patchStudent, removeStudent, type ClassStudent, type ClassView } from '@/lib/classroom/api';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { Sheet } from '@/components/common/Sheet';
import { cn } from '@/lib/cn';

/** /teach/[id]: one class: progress, live mode, students, assignments, settings (phase 4). */

type Tab = 'progress' | 'live' | 'students' | 'assignments' | 'settings';
const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'progress', label: 'Progress' },
  { id: 'live', label: 'Live' },
  { id: 'students', label: 'Students' },
  { id: 'assignments', label: 'Assignments' },
  { id: 'settings', label: 'Settings' },
];

const pic = (id: number) => PICTURES[id]?.emoji || '?';
const Stars = ({ n, label }: { n: number; label?: string }) => (
  <span className="inline-flex" aria-label={label || `${n} stars`}>
    {[1, 2, 3].map((s) => (
      <Star key={s} className={cn('h-4 w-4', s <= n ? 'fill-signal text-signal-hover' : 'text-line')} aria-hidden />
    ))}
  </span>
);

function LoginCards({ view, onDone }: { view: ClassView; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(() => {
      window.print();
      onDone();
    }, 100);
    return () => clearTimeout(t);
  }, [onDone]);
  return createPortal(
    <div className="print-cards">
      <style>{`.print-cards{display:none}@media print{body>*:not(.print-cards){display:none!important}.print-cards{display:grid!important;grid-template-columns:1fr 1fr;gap:12px;padding:8px;font-family:system-ui,sans-serif;color:#000;background:#fff}.print-card{border:2px dashed #555;border-radius:12px;padding:12px;break-inside:avoid}}`}</style>
      {view.students.map((s) => (
        <div key={s.student_id} className="print-card">
          <div style={{ fontSize: 12 }}>TiEEdu Agent Playground · {view.class.name}</div>
          <div style={{ fontSize: 22, fontWeight: 800, margin: '4px 0' }}>{s.name}</div>
          <div style={{ fontSize: 12 }}>
            1. Go to <b>tieedu.in/playground/join</b> · 2. Class code <b style={{ fontFamily: 'monospace', fontSize: 16 }}>{prettyCode(view.class.code)}</b> · 3. Tap your name · 4. Tap your pictures:
          </div>
          <div style={{ fontSize: 40, letterSpacing: 8, marginTop: 4 }}>{s.pictures.map(pic).join(' ')}</div>
        </div>
      ))}
    </div>,
    document.body,
  );
}

function ClassDashboard({ id }: { id: string }) {
  const router = useRouter();
  const [view, setView] = useState<ClassView | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('progress');
  const [busy, setBusy] = useState(false);
  const [names, setNames] = useState('');
  const [printing, setPrinting] = useState(false);
  const [confirm, setConfirm] = useState<null | { kind: 'class' } | { kind: 'student'; s: ClassStudent }>(null);
  const [liveMission, setLiveMission] = useState('');
  const [draft, setDraft] = useState<Record<string, string | null> | null>(null);
  const [settings, setSettings] = useState<{ name: string; grade: number } | null>(null);
  const [board, setBoard] = useState(false);
  const [schoolCode, setSchoolCode] = useState('');
  useEffect(() => {
    if (!board) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setBoard(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [board]);

  const load = useCallback(() => getClassView(id).then((v) => (setView(v), setError(''))).catch((e) => setError(e.message)), [id]);
  useEffect(() => void load(), [load]);
  // Progress and Live refresh themselves while open.
  useEffect(() => {
    if (tab !== 'progress' && tab !== 'live') return;
    const h = setInterval(() => document.visibilityState === 'visible' && void load(), 5000);
    return () => clearInterval(h);
  }, [tab, load]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const c = view?.class;
  const explorer = useMemo(() => (view ? view.missions.filter((m) => m.band === 'explorer') : []), [view]);
  const columns = useMemo(() => (c?.assignments.length ? c.assignments.map((a) => a.mission_id) : explorer.map((m) => m.id)), [c, explorer]);
  const prog = useMemo(() => {
    const map = new Map<string, ClassView['progress'][number]>();
    for (const p of view?.progress || []) map.set(`${p.student_id}|${p.mission_id}`, p);
    return map;
  }, [view]);
  const stuck = useMemo(() => (view?.progress || []).filter((p) => isStuck(p)), [view]);
  const online = view?.students.filter((s) => s.online).length || 0;

  if (!view || !c)
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        {error ? (
          <p role="alert" className="text-heading">
            {error}{' '}
            <Link href="/teach" className="font-bold text-link">
              Back to your classes
            </Link>
          </p>
        ) : (
          <p className="text-muted">Loading…</p>
        )}
      </div>
    );

  const nameOf = (sid: string) => view.students.find((s) => s.student_id === sid)?.name || 'A student';
  const titleOf = (mid: string) => getMission(mid)?.title || mid;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/teach" className="inline-flex items-center gap-1 text-sm font-semibold text-link">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Your classes
          </Link>
          <Link href="/teach/lessons" className="inline-flex items-center gap-1 text-sm font-semibold text-link">
            <BookOpen className="h-4 w-4" aria-hidden /> Lessons and printables
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-extrabold text-heading">{c.name}</h1>
          <div className="flex items-center gap-3">
            <div className="flex flex-col items-end">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">Class code</span>
              <span className="font-mono !text-2xl font-extrabold tracking-widest text-heading" aria-label={`Class code ${c.code.split('').join(' ')}`}>
                {prettyCode(c.code)}
              </span>
            </div>
            <button type="button" onClick={() => setBoard(true)} className="inline-flex items-center gap-1 rounded-xl border border-line px-3 py-2 text-sm font-semibold text-heading hover:bg-surface-hover">
              <Maximize2 className="h-4 w-4" aria-hidden /> Show on board
            </button>
          </div>
        </div>
        <p className="text-sm text-muted">
          {view.students.length} students · {online} online now · Class {c.grade}
          {c.live && <span className="ml-2 rounded-full bg-signal px-2 py-0.5 text-xs font-bold text-on-primary">{c.live.paused ? 'Live · paused' : 'Live'}</span>}
        </p>
      </header>

      <nav className="flex gap-1 overflow-x-auto border-b border-line" aria-label="Class pages">
        {TABS.map((t) => (
          <button key={t.id} type="button" onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined} className={cn('whitespace-nowrap border-b-2 px-3 py-2 text-sm font-bold', tab === t.id ? 'border-signal text-heading' : 'border-transparent text-muted hover:text-heading')}>
            {t.label}
          </button>
        ))}
      </nav>

      {error && (
        <p role="alert" className="rounded-xl bg-warning-soft p-3 text-sm text-heading">
          {error}
        </p>
      )}

      {tab === 'progress' && (
        <section className="flex flex-col gap-4" aria-label="Progress">
          {stuck.length > 0 && (
            <div className="rounded-2xl border border-danger/40 bg-card p-4">
              <h2 className="flex items-center gap-2 font-extrabold text-heading">
                <AlertTriangle className="h-5 w-5 text-danger" aria-hidden /> {stuck.length} {stuck.length === 1 ? 'student needs' : 'students need'} help
              </h2>
              <ul className="mt-2 flex flex-col gap-1 text-sm text-heading">
                {stuck.map((p) => (
                  <li key={`${p.student_id}|${p.mission_id}`}>
                    <b>{nameOf(p.student_id)}</b> on {titleOf(p.mission_id)}: {p.runs} tries, {p.hints} hints, no star yet.
                  </li>
                ))}
              </ul>
            </div>
          )}
          {view.students.length === 0 ? (
            <p className="text-muted">
              No students yet.{' '}
              <button type="button" className="font-bold text-link" onClick={() => setTab('students')}>
                Add your students
              </button>
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-line bg-card">
              <table className="w-full min-w-[640px] text-left text-sm">
                <caption className="sr-only">Stars per student and mission</caption>
                <thead>
                  <tr className="border-b border-line">
                    <th scope="col" className="sticky left-0 bg-card p-3 font-bold text-heading">
                      Student
                    </th>
                    {columns.map((mid) => (
                      <th key={mid} scope="col" className="p-3 font-semibold text-muted">
                        {titleOf(mid)}
                      </th>
                    ))}
                    <th scope="col" className="p-3 font-bold text-heading">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {view.students.map((s) => {
                    const total = columns.reduce((n, mid) => n + (prog.get(`${s.student_id}|${mid}`)?.stars || 0), 0);
                    return (
                      <tr key={s.student_id} className="border-b border-line last:border-0">
                        <th scope="row" className="sticky left-0 bg-card p-3 font-semibold text-heading">
                          <span className={cn('mr-1.5 inline-block h-2 w-2 rounded-full', s.online ? 'bg-success' : 'bg-line')} aria-label={s.online ? 'online' : 'offline'} />
                          {s.name}
                          {s.placement && <span className="ml-1.5 rounded-full bg-secondary-soft px-1.5 py-0.5 text-[11px] font-bold capitalize text-heading">{s.placement.band}</span>}
                        </th>
                        {columns.map((mid) => {
                          const p = prog.get(`${s.student_id}|${mid}`);
                          const st = p && isStuck(p);
                          return (
                            <td key={mid} className={cn('p-3', st && 'bg-danger/10')} title={p ? `${p.runs} tries · ${p.hints} hints` : 'Not started'}>
                              {p ? (
                                <span className="flex flex-col gap-0.5">
                                  <Stars n={p.stars} />
                                  <span className="text-xs text-muted">
                                    {p.runs} {p.runs === 1 ? 'try' : 'tries'}
                                    {st ? ' · stuck' : ''}
                                  </span>
                                </span>
                              ) : (
                                <span className="text-muted">—</span>
                              )}
                            </td>
                          );
                        })}
                        <td className="p-3 font-bold text-heading">
                          {total} / {columns.length * 3}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-muted">Stars are checked on our server from each child&apos;s blocks. This page refreshes every few seconds.</p>
        </section>
      )}

      {tab === 'live' && (
        <section className="flex flex-col gap-4" aria-label="Live">
          {!c.live ? (
            <div className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4">
              <h2 className="font-extrabold text-heading">Run the class live</h2>
              <p className="text-sm text-body">Open one mission on every child&apos;s screen, see who is working on what, and pause all screens when you want their attention.</p>
              <div className="flex flex-wrap gap-2">
                <select aria-label="Mission for live mode" value={liveMission} onChange={(e) => setLiveMission(e.target.value)} className="min-w-[220px] rounded-xl border border-line bg-paper px-3 py-2">
                  <option value="">Pick a mission</option>
                  {view.missions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title} ({m.band})
                    </option>
                  ))}
                </select>
                <button type="button" disabled={!liveMission || busy} onClick={() => void act(() => patchClass(id, { live: { mission_id: liveMission, paused: false, started_at: '' } }))} className="inline-flex items-center gap-1 rounded-xl bg-signal px-4 py-2 font-bold text-on-primary disabled:opacity-50">
                  <Radio className="h-4 w-4" aria-hidden /> Start live
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-signal bg-card p-4">
                <p className="mr-auto font-bold text-heading">
                  Live: {c.live.mission_id ? titleOf(c.live.mission_id) : 'no mission'}
                  {c.live.mission_id && (
                    <Link href={`/teach/slides/${c.live.mission_id}`} className="ml-3 text-sm font-semibold text-link">
                      Open slides
                    </Link>
                  )}
                  {c.live.paused && <span className="ml-2 text-danger">· screens paused</span>}
                </p>
                {c.live.paused ? (
                  <button type="button" disabled={busy} onClick={() => void act(() => patchClass(id, { live: { ...c.live!, paused: false } }))} className="inline-flex items-center gap-1 rounded-xl bg-success px-4 py-2 font-bold text-white">
                    <Play className="h-4 w-4" aria-hidden /> Resume screens
                  </button>
                ) : (
                  <button type="button" disabled={busy} onClick={() => void act(() => patchClass(id, { live: { ...c.live!, paused: true } }))} className="inline-flex items-center gap-1 rounded-xl bg-heading px-4 py-2 font-bold text-card">
                    <Pause className="h-4 w-4" aria-hidden /> Pause all screens
                  </button>
                )}
                <button type="button" disabled={busy} onClick={() => void act(() => patchClass(id, { live: null }))} className="inline-flex items-center gap-1 rounded-xl border border-line px-4 py-2 font-semibold text-heading">
                  <Square className="h-4 w-4" aria-hidden /> End live
                </button>
              </div>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {view.students.map((s) => {
                  const p = c.live?.mission_id ? prog.get(`${s.student_id}|${c.live.mission_id}`) : undefined;
                  const onIt = s.at_mission && s.at_mission === c.live?.mission_id;
                  return (
                    <li key={s.student_id} className={cn('flex flex-col gap-1 rounded-xl border p-3', !s.online ? 'border-line opacity-60' : onIt ? 'border-success' : 'border-warning')}>
                      <span className="font-bold text-heading">{s.name}</span>
                      <span className="text-xs text-muted">{!s.online ? 'Offline' : onIt ? 'On the mission' : s.at_mission ? `On ${titleOf(s.at_mission)}` : 'On the home page'}</span>
                      {p && <Stars n={p.stars} />}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      )}

      {tab === 'students' && (
        <section className="flex flex-col gap-4" aria-label="Students">
          <form
            className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-4"
            onSubmit={(e) => {
              e.preventDefault();
              const list = names.split(/\n|,/).map((x) => x.trim()).filter(Boolean);
              void act(async () => {
                await addStudents(id, list);
                setNames('');
              });
            }}
          >
            <label htmlFor="ts-names" className="font-bold text-heading">
              Add students
            </label>
            <p className="text-sm text-muted">One first name per line. Add an initial when two children share a name. No surnames, emails or phone numbers.</p>
            <textarea id="ts-names" value={names} onChange={(e) => setNames(e.target.value)} rows={4} placeholder={'Aarav\nDiya S\nKabir'} className="rounded-xl border border-line bg-paper px-3 py-2" />
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={!names.trim() || busy} className="rounded-xl bg-heading px-4 py-2 font-bold text-card disabled:opacity-50">
                Add
              </button>
              <button type="button" disabled={!view.students.length} onClick={() => setPrinting(true)} className="inline-flex items-center gap-1 rounded-xl border border-line px-4 py-2 font-semibold text-heading disabled:opacity-50">
                <Printer className="h-4 w-4" aria-hidden /> Print login cards
              </button>
              <Link href={`/teach/print/parents?c=${id}`} aria-disabled={!view.students.length} className={cn('inline-flex items-center gap-1 rounded-xl border border-line px-4 py-2 font-semibold text-heading', !view.students.length && 'pointer-events-none opacity-50')}>
                <Printer className="h-4 w-4" aria-hidden /> Print parent cards
              </Link>
            </div>
            <p className="text-xs text-muted">Parent cards carry a secret code (and QR) for each child&apos;s parent: they see only their own child&apos;s progress and can give consent for the Real AI brain. {view.students.filter((x) => x.consent?.given).length} of {view.students.length} parents have agreed.</p>
          </form>
          <ul className="flex flex-col divide-y divide-line rounded-2xl border border-line bg-card">
            {view.students.map((s) => (
              <li key={s.student_id} className="flex flex-wrap items-center gap-3 p-3">
                <span className="min-w-[120px] font-bold text-heading">
                  {s.name}
                  {s.placement && <span className="ml-2 rounded-full bg-secondary-soft px-2 py-0.5 text-xs font-bold capitalize text-heading" title={`Placement test: ${s.placement.scores.explorer}/4 explorer, ${s.placement.scores.builder}/4 builder, ${s.placement.scores.maker}/4 maker`}>{s.placement.band}</span>}
                </span>
                <span className="text-2xl tracking-widest" aria-label={`Pictures: ${s.pictures.map((p) => PICTURES[p]?.label).join(', ')}`}>
                  {s.pictures.map(pic).join(' ')}
                </span>
                {s.locked && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-bold text-heading">
                    <Lock className="h-3 w-3" aria-hidden /> Locked
                  </span>
                )}
                {s.consent?.given && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-xs font-bold text-heading" title="A parent agreed to the Real AI brain">
                    <ShieldCheck className="h-3 w-3 text-success" aria-hidden /> Parent agreed
                  </span>
                )}
                <span className="ml-auto flex flex-wrap gap-1">
                  {s.locked && (
                    <button type="button" disabled={busy} onClick={() => void act(() => patchStudent(id, s.student_id, { unlock: true }))} className="rounded-lg border border-line px-2.5 py-1 text-sm font-semibold text-heading">
                      Unlock
                    </button>
                  )}
                  <button type="button" disabled={busy} onClick={() => void act(() => patchStudent(id, s.student_id, { new_pictures: true }))} className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-sm font-semibold text-heading">
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden /> New pictures
                  </button>
                  <button type="button" disabled={busy} onClick={() => void act(() => patchStudent(id, s.student_id, { new_parent_code: true }))} className="rounded-lg border border-line px-2.5 py-1 text-sm font-semibold text-heading" title="Use if a parent card was lost; the old code stops working">
                    New parent code
                  </button>
                  <button type="button" disabled={busy} onClick={() => setConfirm({ kind: 'student', s })} className="rounded-lg p-1.5 text-muted hover:text-danger" aria-label={`Remove ${s.name}`}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </span>
              </li>
            ))}
            {!view.students.length && <li className="p-3 text-sm text-muted">No students yet.</li>}
          </ul>
          {printing && <LoginCards view={view} onDone={() => setPrinting(false)} />}
        </section>
      )}

      {tab === 'assignments' && (
        <section className="flex flex-col gap-3" aria-label="Assignments">
          <p className="text-sm text-body">Ticked missions show on your students&apos; playground under &quot;From your teacher&quot;, and the Progress page shows only these.</p>
          {(() => {
            const d = draft ?? Object.fromEntries(c.assignments.map((a) => [a.mission_id, a.due]));
            return (
              <>
                <ul className="flex flex-col divide-y divide-line rounded-2xl border border-line bg-card">
                  {view.missions.map((m) => {
                    const on = m.id in d;
                    return (
                      <li key={m.id} className="flex flex-wrap items-center gap-3 p-3">
                        <label className="flex flex-1 items-center gap-2 font-semibold text-heading">
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={(e) => {
                              const next = { ...d };
                              if (e.target.checked) next[m.id] = null;
                              else delete next[m.id];
                              setDraft(next);
                            }}
                          />
                          {m.title} <span className="text-xs font-normal text-muted">({m.band})</span>
                        </label>
                        {on && (
                          <label className="flex items-center gap-1 text-sm text-muted">
                            Due
                            <input type="date" value={d[m.id] || ''} onChange={(e) => setDraft({ ...d, [m.id]: e.target.value || null })} className="rounded-lg border border-line bg-paper px-2 py-1 text-heading" />
                          </label>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <div>
                  <button type="button" disabled={!draft || busy} onClick={() => void act(async () => (await patchClass(id, { assignments: Object.entries(d).map(([mission_id, due]) => ({ mission_id, due })) }), setDraft(null)))} className="rounded-xl bg-heading px-4 py-2 font-bold text-card disabled:opacity-50">
                    Save assignments
                  </button>
                </div>
              </>
            );
          })()}
        </section>
      )}

      {tab === 'settings' && (
        <section className="flex max-w-xl flex-col gap-4" aria-label="Settings">
          {(() => {
            const s = settings ?? { name: c.name, grade: c.grade };
            return (
              <form
                className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void act(async () => (await patchClass(id, s), setSettings(null)));
                }}
              >
                <label className="flex flex-col gap-1 text-sm font-bold text-heading">
                  Class name
                  <input value={s.name} onChange={(e) => setSettings({ ...s, name: e.target.value })} className="rounded-xl border border-line bg-paper px-3 py-2 font-normal" />
                </label>
                <label className="flex flex-col gap-1 text-sm font-bold text-heading">
                  Grade
                  <select value={s.grade} onChange={(e) => setSettings({ ...s, grade: Number(e.target.value) })} className="rounded-xl border border-line bg-paper px-3 py-2 font-normal">
                    {GRADES.map((g) => (
                      <option key={g} value={g}>
                        Class {g}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="submit" disabled={!settings || busy} className="self-start rounded-xl bg-heading px-4 py-2 font-bold text-card disabled:opacity-50">
                  Save
                </button>
              </form>
            );
          })()}
          <div className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-4">
            <label className="flex items-center gap-2 font-bold text-heading">
              <input type="checkbox" checked={c.real_brain} disabled={busy} onChange={(e) => void act(() => patchClass(id, { real_brain: e.target.checked }))} />
              Allow the Real AI brain for this class
            </label>
            <p className="text-sm text-muted">Off by default. The Real brain sends a child&apos;s messages to an AI model. A child gets it only when this switch is on AND their parent has agreed on the parent page ({view.students.filter((x) => x.consent?.given).length} of {view.students.length} so far). Kids&apos; missions use it from the Maker band onward; until then it has no effect.</p>
          </div>
          <div className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-4">
            <p className="font-bold text-heading">School</p>
            {view.school ? (
              <>
                <p className="text-sm text-body">
                  This class is part of <b>{view.school.name}</b>. Your principal sees totals for the class (never a child&apos;s name; classes under {5} children show no numbers).
                </p>
                <button type="button" disabled={busy} onClick={() => void act(() => leaveSchool(id))} className="self-start rounded-xl border border-line px-4 py-2 text-sm font-semibold text-heading">
                  Leave the school
                </button>
              </>
            ) : (
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void act(async () => (await joinSchool(id, schoolCode), setSchoolCode('')));
                }}
              >
                <label className="flex flex-col gap-1 text-sm font-bold text-heading">
                  School invite code (from your principal)
                  <input id="ts-school" value={schoolCode} onChange={(e) => setSchoolCode(e.target.value.toUpperCase())} autoComplete="off" spellCheck={false} className="rounded-xl border border-line bg-paper px-3 py-2 font-mono font-normal tracking-widest" />
                </label>
                <button type="submit" disabled={schoolCode.replace(/[^A-Z0-9]/g, '').length < 8 || busy} className="rounded-xl bg-heading px-4 py-2 font-bold text-card disabled:opacity-50">
                  Join school
                </button>
              </form>
            )}
          </div>
          <div className="flex flex-col gap-2 rounded-2xl border border-danger/40 bg-card p-4">
            <p className="font-bold text-heading">Delete this class</p>
            <p className="text-sm text-muted">Removes the class, its students and their progress. Children can no longer sign in with this code.</p>
            <button type="button" onClick={() => setConfirm({ kind: 'class' })} className="self-start rounded-xl border border-danger/40 px-4 py-2 font-semibold text-danger">
              Delete class
            </button>
          </div>
        </section>
      )}

      {board && (
        <div role="dialog" aria-modal="true" aria-label="Class code on the board" className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-6 bg-paper p-6 text-center">
          <button type="button" onClick={() => setBoard(false)} className="absolute right-4 top-4 rounded-full p-2 text-heading hover:bg-surface-hover" aria-label="Close">
            <X className="h-8 w-8" aria-hidden />
          </button>
          <p className="text-2xl font-bold text-heading sm:text-4xl">Go to tieedu.in/playground/join</p>
          <p className="font-mono text-[18vw] font-extrabold leading-none tracking-widest text-heading sm:text-[14vw]">{prettyCode(c.code)}</p>
          <p className="text-xl text-muted sm:text-2xl">Type this code, tap your name, then tap your 3 pictures.</p>
        </div>
      )}

      <Sheet open={!!confirm} onClose={() => setConfirm(null)} title={confirm?.kind === 'class' ? 'Delete this class?' : 'Remove this student?'} side="bottom">
        <div className="flex flex-col gap-3 pb-2">
          <p className="text-sm text-body">{confirm?.kind === 'class' ? `${c.name}, its ${view.students.length} students and all their progress will be deleted. This cannot be undone.` : confirm?.kind === 'student' ? `${confirm.s.name} and their progress will be removed from the class. This cannot be undone.` : ''}</p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const cf = confirm;
                setConfirm(null);
                if (cf?.kind === 'class')
                  void act(async () => {
                    await deleteClass(id);
                    await router.push('/teach');
                  });
                else if (cf?.kind === 'student') void act(() => removeStudent(id, cf.s.student_id));
              }}
              className="rounded-xl bg-danger px-4 py-2 font-bold text-white"
            >
              {confirm?.kind === 'class' ? 'Delete class' : 'Remove'}
            </button>
            <button type="button" onClick={() => setConfirm(null)} className="rounded-xl border border-line px-4 py-2 font-semibold text-heading">
              Cancel
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}

export default function ClassPage() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  return (
    <>
      <Head>
        <title>Class | Agent Playground for Teachers | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <RequireAuth>{id ? <ClassDashboard id={id} /> : null}</RequireAuth>
    </>
  );
}
