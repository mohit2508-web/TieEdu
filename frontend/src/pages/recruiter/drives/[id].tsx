import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { ArrowLeft, BadgeCheck, CalendarPlus, Check, Star, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, Skeleton } from '@/components/ui';
import { recruiterDrive, recruiterFeedback, recruiterOffers, recruiterRound, recruiterSlots, type RecruiterDriveView } from '@/lib/placementCloudApi';

/**
 * One campus drive for a verified recruiter (P6c). Students listed here
 * agreed to share their profile with the company; everyone else stays with
 * the college. Results entered here go straight to the college's Drive Room.
 */

const field = 'min-h-[44px] rounded-xl border border-line bg-card px-3 text-base text-heading';
const LEVEL = ['', 'Basic', 'Working', 'Good', 'Strong', 'Expert'];
const GAPS: [string, string][] = [
  ['quant', 'Quantitative aptitude'], ['logical', 'Logical reasoning'], ['verbal', 'Verbal English'], ['spoken', 'Spoken English'],
  ['c', 'C'], ['java', 'Java'], ['python', 'Python'], ['dsa_problem', 'Problem solving (DSA)'], ['oop', 'OOP'], ['dbms', 'DBMS & SQL'],
  ['os', 'Operating systems'], ['networks', 'Networks'], ['frontend', 'Front-end'], ['backend', 'Back-end'],
];
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });

export default function RecruiterDrivePage() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';
  const { user, loading } = useAuth();
  const [data, setData] = useState<RecruiterDriveView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [round, setRound] = useState(1);
  const [rejectRest, setRejectRest] = useState(false);
  const [ctc, setCtc] = useState('');
  const [slot, setSlot] = useState({ starts_at: '', count: '6', minutes: '20', capacity: '1', place: '' });
  const [fb, setFb] = useState<{ rating: number; gaps: string[]; note: string }>({ rating: 0, gaps: [], note: '' });

  const load = useCallback(() => {
    if (!id) return;
    recruiterDrive(id)
      .then((d) => {
        setData(d);
        setPicked(new Set());
        if (d.feedback) setFb({ rating: d.feedback.rating, gaps: d.feedback.gaps, note: d.feedback.note || '' });
      })
      .catch((e) => setErr(e?.message || 'This drive could not be loaded.'));
  }, [id]);
  const uid = user?.id;
  useEffect(() => {
    if (!loading && uid) load();
  }, [loading, uid, load]);

  const pending = useMemo(() => (data?.candidates || []).filter((c) => c.outcome === 'pending'), [data]);
  const act = async (fn: () => Promise<string>) => {
    setErr(null);
    setMsg(null);
    try {
      setMsg(await fn());
      load();
    } catch (e: any) {
      setErr(e?.message || 'That did not work');
    }
  };

  if (!loading && !user) {
    return (
      <main className="mx-auto max-w-[900px] px-4 py-10">
        <Button href={`/login?next=${encodeURIComponent(`/recruiter/drives/${id}`)}`}>Sign in</Button>
      </main>
    );
  }

  return (
    <>
      <Head>
        <title>{data ? `${data.drive.college} · ${data.drive.role}` : 'Campus drive'} · TiEEdu for recruiters</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <main className="mx-auto w-full max-w-[1100px] px-4 pb-14 pt-6 sm:px-6 sm:pt-10">
        <Button href="/recruiter/drives" kind="text" icon={ArrowLeft}>
          All drives
        </Button>
        {!data && !err && <Skeleton className="mt-6 h-64 w-full rounded-card" />}
        {err && !data && (
          <Card pad="lg" className="mt-6">
            <p className="text-body">{err}</p>
          </Card>
        )}
        {data && (
          <>
            <p className="eyebrow mt-4 text-link">{data.drive.company}</p>
            <h1 className="mt-1 font-display text-3xl font-bold text-heading">{data.drive.college}</h1>
            <p className="mt-1 text-body">
              {data.drive.role}
              {data.drive.drive_date ? ` · ${new Date(data.drive.drive_date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
              {data.drive.ctc_lpa ? ` · ${data.drive.ctc_lpa} LPA` : ''}
            </p>
            <p className="mt-3 text-sm text-muted">
              <span className="tabular-nums font-semibold text-heading">{data.consent.yes}</span> {data.consent.yes === 1 ? 'student' : 'students'} shared their profile with you ·{' '}
              <span className="tabular-nums">{data.consent.waiting}</span> {data.consent.waiting === 1 ? 'has' : 'have'} not answered yet. Contact details and other students stay with the college.
            </p>

            {msg && <p className="mt-4 rounded-xl bg-success/10 px-4 py-2 text-sm text-heading" role="status">{msg}</p>}
            {err && <p className="mt-4 text-sm text-danger" role="alert">{err}</p>}

            <Card className="mt-6 overflow-hidden p-0">
              <div className="flex flex-wrap items-end gap-3 border-b border-line p-4">
                <label className="text-sm text-muted">
                  Round
                  <select className={`${field} ml-2`} value={round} onChange={(e) => setRound(Number(e.target.value))}>
                    {data.drive.rounds.map((r, i) => (
                      <option key={r + i} value={i + 1}>
                        {i + 1}. {r}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2 text-sm text-body">
                  <input type="checkbox" checked={rejectRest} onChange={(e) => setRejectRest(e.target.checked)} /> Others at this round did not clear
                </label>
                <Button
                  size="sm"
                  icon={Check}
                  disabled={picked.size === 0 && !rejectRest}
                  onClick={() =>
                    act(async () => {
                      const r = await recruiterRound(data.drive.id, round, [...picked].join(' '), rejectRest);
                      return `${r.cleared} cleared round ${round}${r.rejected ? `, ${r.rejected} did not` : ''}.`;
                    })
                  }
                >
                  Selected cleared round {round}
                </Button>
                <span className="flex-1" />
                <label className="text-sm text-muted">
                  CTC (LPA)
                  <input className={`${field} ml-2 w-24`} inputMode="decimal" value={ctc} onChange={(e) => setCtc(e.target.value.replace(/[^\d.]/g, ''))} placeholder={data.drive.ctc_lpa ? String(data.drive.ctc_lpa) : ''} />
                </label>
                <Button
                  size="sm"
                  kind="buy"
                  icon={BadgeCheck}
                  disabled={picked.size === 0}
                  onClick={() =>
                    act(async () => {
                      const r = await recruiterOffers(data.drive.id, [...picked].join(' '), ctc ? Number(ctc) : null);
                      return `${r.offers} offer${r.offers === 1 ? '' : 's'} recorded.`;
                    })
                  }
                >
                  Offer to selected
                </Button>
              </div>
              {data.candidates.length === 0 ? (
                <p className="p-6 text-sm text-muted">No student has shared their profile with you yet. The college can remind registered students.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="bg-paper text-muted">
                      <tr>
                        <th className="w-10 p-3">
                          <input
                            type="checkbox"
                            aria-label="Select all still in process"
                            checked={pending.length > 0 && pending.every((c) => picked.has(c.roll_no))}
                            onChange={(e) => setPicked(e.target.checked ? new Set(pending.map((c) => c.roll_no)) : new Set())}
                          />
                        </th>
                        <th className="p-3 font-semibold">Student</th>
                        <th className="p-3 font-semibold">Branch · CGPA</th>
                        <th className="p-3 font-semibold">Verified skills</th>
                        <th className="p-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.candidates.map((c) => (
                        <tr key={c.roll_no} className="border-t border-line align-top">
                          <td className="p-3">
                            <input
                              type="checkbox"
                              aria-label={`Select ${c.name}`}
                              disabled={c.outcome !== 'pending'}
                              checked={picked.has(c.roll_no)}
                              onChange={() => {
                                const n = new Set(picked);
                                if (n.has(c.roll_no)) n.delete(c.roll_no);
                                else n.add(c.roll_no);
                                setPicked(n);
                              }}
                            />
                          </td>
                          <td className="p-3">
                            <span className="block font-semibold text-heading">{c.name}</span>
                            <span className="block text-xs text-muted">
                              {c.roll_no}
                              {c.email ? ` · ${c.email}` : ''}
                            </span>
                          </td>
                          <td className="p-3 tabular-nums">
                            {c.branch || '–'} · {c.cgpa ?? '–'}
                          </td>
                          <td className="p-3">
                            <span className="flex flex-wrap gap-1">
                              {c.skills.slice(0, 6).map((k) => (
                                <span key={k.id} className="rounded-full border border-line px-2 py-0.5 text-xs text-body" title={k.proctored ? 'From a proctored test' : 'From practice tests'}>
                                  {k.name} · {LEVEL[k.level]}
                                  {k.proctored ? ' ✓' : ''}
                                </span>
                              ))}
                              {c.skills.length === 0 && <span className="text-xs text-muted">No tests yet</span>}
                            </span>
                          </td>
                          <td className="p-3 text-sm">
                            {c.outcome === 'selected' ? (
                              <span className="font-semibold text-success">Offer{c.offer_ctc ? ` · ${c.offer_ctc} LPA` : ''}</span>
                            ) : c.outcome === 'rejected' ? (
                              <span className="text-muted">Not selected</span>
                            ) : (
                              <span>
                                {c.round_reached > 0 ? `Cleared ${c.round_reached} of ${data.drive.rounds.length}` : 'Applied'}
                                {c.slot_id && <span className="block text-xs text-muted">Slot: {when(data.slots.find((s) => s.id === c.slot_id)?.starts_at || '')}</span>}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
            <p className="mt-2 text-xs text-muted">✓ = level from a proctored TiEEdu test. Levels: Basic, Working, Good, Strong, Expert.</p>

            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <Card pad="lg">
                <h2 className="font-display text-xl font-bold text-heading">Interview slots</h2>
                <p className="mt-1 text-sm text-muted">Students who shared their profile pick a slot on their TiEEdu drive page.</p>
                <form
                  className="mt-3 grid grid-cols-2 gap-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(async () => {
                      await recruiterSlots(data.drive.id, {
                        starts_at: new Date(slot.starts_at).toISOString(),
                        count: Number(slot.count),
                        minutes: Number(slot.minutes),
                        capacity: Number(slot.capacity),
                        place: slot.place,
                      });
                      return `${slot.count} slot${slot.count === '1' ? '' : 's'} opened.`;
                    });
                  }}
                >
                  <label className="col-span-2 text-sm text-muted">
                    First slot starts
                    <input type="datetime-local" required className={`${field} mt-1 w-full`} value={slot.starts_at} onChange={(e) => setSlot({ ...slot, starts_at: e.target.value })} />
                  </label>
                  <label className="text-sm text-muted">
                    How many slots
                    <input className={`${field} mt-1 w-full`} inputMode="numeric" value={slot.count} onChange={(e) => setSlot({ ...slot, count: e.target.value.replace(/\D/g, '') })} />
                  </label>
                  <label className="text-sm text-muted">
                    Minutes each
                    <input className={`${field} mt-1 w-full`} inputMode="numeric" value={slot.minutes} onChange={(e) => setSlot({ ...slot, minutes: e.target.value.replace(/\D/g, '') })} />
                  </label>
                  <label className="text-sm text-muted">
                    Students per slot
                    <input className={`${field} mt-1 w-full`} inputMode="numeric" value={slot.capacity} onChange={(e) => setSlot({ ...slot, capacity: e.target.value.replace(/\D/g, '') })} />
                  </label>
                  <label className="text-sm text-muted">
                    Place or link
                    <input className={`${field} mt-1 w-full`} maxLength={160} value={slot.place} onChange={(e) => setSlot({ ...slot, place: e.target.value })} placeholder="Room 4 / meeting link" />
                  </label>
                  <div className="col-span-2">
                    <Button type="submit" icon={CalendarPlus} size="sm">
                      Open slots
                    </Button>
                  </div>
                </form>
                {data.slots.length > 0 && (
                  <ul className="mt-4 divide-y divide-line text-sm">
                    {data.slots.map((s) => (
                      <li key={s.id} className="flex items-center gap-3 py-2">
                        <span className="flex-1">
                          {when(s.starts_at)} · {s.minutes} min{s.place ? ` · ${s.place}` : ''}
                        </span>
                        <span className="tabular-nums text-muted">
                          {s.booked}/{s.capacity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove slot ${when(s.starts_at)}`}
                          className="focus-ring rounded-lg p-1 text-muted hover:text-danger"
                          onClick={() => act(async () => (await recruiterSlots(data.drive.id, { delete: s.id }), 'Slot removed.'))}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card pad="lg">
                <h2 className="font-display text-xl font-bold text-heading">Feedback for the college</h2>
                <p className="mt-1 text-sm text-muted">How was this batch, and what should their training add? The placement cell sees this, students do not.</p>
                <div className="mt-3 flex gap-1" role="radiogroup" aria-label="Rating">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <button key={i} type="button" role="radio" aria-checked={fb.rating === i} aria-label={`${i} of 5`} className="focus-ring rounded p-1" onClick={() => setFb({ ...fb, rating: i })}>
                      <Star className={`h-6 w-6 ${i <= fb.rating ? 'fill-current text-money' : 'text-line-strong'}`} />
                    </button>
                  ))}
                </div>
                <p className="mt-3 text-sm font-semibold text-heading">Skills the batch should build</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {GAPS.map(([gid, name]) => {
                    const on = fb.gaps.includes(gid);
                    return (
                      <button
                        key={gid}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setFb({ ...fb, gaps: on ? fb.gaps.filter((g) => g !== gid) : [...fb.gaps, gid].slice(0, 8) })}
                        className={`focus-ring rounded-full border px-3 py-1 text-sm ${on ? 'border-link bg-link/10 font-semibold text-heading' : 'border-line text-body'}`}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
                <label className="mt-3 block text-sm text-muted">
                  Note (optional)
                  <textarea className={`${field} mt-1 min-h-[80px] w-full py-2`} maxLength={600} value={fb.note} onChange={(e) => setFb({ ...fb, note: e.target.value })} />
                </label>
                <Button
                  size="sm"
                  className="mt-3"
                  disabled={!fb.rating}
                  onClick={() => act(async () => (await recruiterFeedback(data.drive.id, fb), 'Thank you. The placement cell can see your feedback.'))}
                >
                  Send feedback
                </Button>
              </Card>
            </div>
          </>
        )}
      </main>
    </>
  );
}
