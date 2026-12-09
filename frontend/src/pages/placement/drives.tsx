import React, { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Building2, CalendarDays, CheckCircle2, ChevronRight, Loader2, Megaphone, ShieldAlert, Target, XCircle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { CORRECTION_FIELDS, bookSlot, myDrives, myPlacementData, requestCorrection, readNotice, respondToDrive, shareWithRecruiter, submitDebrief, type StudentDrive } from '@/lib/placementCloudApi';

/** After a drive: share what each round asked (moderated by the placement cell; contact details removed). */
const ShareForm: React.FC<{ d: StudentDrive; onDone: () => void }> = ({ d, onDone }) => {
  const [open, setOpen] = useState(false);
  const [rounds, setRounds] = useState(() => (d.rounds.length ? d.rounds : ['Online test', 'Interview']).map((name) => ({ name, text: '', difficulty: '' })));
  const [outcome, setOutcome] = useState(d.outcome === 'selected' ? 'selected' : d.outcome === 'rejected' ? 'rejected' : 'in_process');
  const [tips, setTips] = useState('');
  const [shareName, setShareName] = useState(false);
  const [networkOk, setNetworkOk] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-3 rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 focus-ring">
        Share what {d.company} asked you
      </button>
    );
  }
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await submitDebrief({
        drive_id: d.id,
        outcome,
        rounds: rounds.map((r) => ({ name: r.name, questions: r.text.split('\n').map((x) => x.trim()).filter(Boolean), difficulty: r.difficulty ? Number(r.difficulty) : null })),
        tips,
        share_name: shareName,
        network_ok: networkOk,
      });
      onDone();
    } catch (e2: any) {
      setErr(e2?.message || 'Could not send');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={send} className="mt-3 space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
      <p className="text-sm font-semibold text-gray-900">What did each round ask?</p>
      {rounds.map((r, i) => (
        <div key={i}>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`rq-${d.id}-${i}`} className="text-sm font-medium text-gray-800">
              {r.name}
            </label>
            <select
              aria-label={`Difficulty of ${r.name}`}
              value={r.difficulty}
              onChange={(e) => setRounds(rounds.map((x, j) => (j === i ? { ...x, difficulty: e.target.value } : x)))}
              className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm"
            >
              <option value="">Difficulty</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} of 5
                </option>
              ))}
            </select>
          </div>
          <textarea
            id={`rq-${d.id}-${i}`}
            value={r.text}
            onChange={(e) => setRounds(rounds.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
            placeholder="One question per line"
            rows={3}
            className="mt-1 w-full rounded-lg border border-gray-200 bg-white p-2 text-base"
          />
        </div>
      ))}
      <div className="flex flex-wrap gap-3 items-center">
        <label htmlFor={`oc-${d.id}`} className="text-sm text-gray-700">
          Result
        </label>
        <select id={`oc-${d.id}`} value={outcome} onChange={(e) => setOutcome(e.target.value)} className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm">
          <option value="selected">Selected</option>
          <option value="rejected">Not selected</option>
          <option value="in_process">Waiting for the result</option>
          <option value="not_said">Rather not say</option>
        </select>
      </div>
      <textarea value={tips} onChange={(e) => setTips(e.target.value)} placeholder="One tip for juniors (optional)" rows={2} className="w-full rounded-lg border border-gray-200 bg-white p-2 text-base" aria-label="Tip for juniors" />
      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={shareName} onChange={(e) => setShareName(e.target.checked)} className="mt-1" />
        Show my name to juniors on my campus
      </label>
      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={networkOk} onChange={(e) => setNetworkOk(e.target.checked)} className="mt-1" />
        Let TiEEdu share the questions with other colleges, without my name or college
      </label>
      {err && <p className="text-sm text-red-700">{err}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn btn-primary px-4 py-2 text-sm focus-ring">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Share'}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-xl border border-gray-200 px-4 py-2 text-sm text-gray-700">
          Cancel
        </button>
      </div>
      <p className="text-xs text-gray-500">Your placement cell checks it before juniors see it. Phone numbers and emails are removed.</p>
    </form>
  );
};

/**
 * My campus drives (TPO_PLACEMENT_CLOUD_PLAN.md P4b, wave 3 #1–2): the drives
 * my college's placement cell opened for me, one tap to apply or say not
 * interested, my sprint for each company (from my own skill gaps), and the
 * cell's notices with "I have read this".
 */

const BAND: Record<string, { label: string; cls: string }> = {
  ready: { label: 'Ready', cls: 'bg-emerald-50 text-emerald-700' },
  almost: { label: 'Almost ready', cls: 'bg-amber-50 text-amber-700' },
  building: { label: 'Building', cls: 'bg-blue-50 text-blue-700' },
  not_started: { label: 'Not started', cls: 'bg-gray-100 text-gray-600' },
};
const LEVELS = ['Not shown', 'Basic', 'Working', 'Good', 'Strong', 'Expert'];
const fmt = (d: string | null) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) : 'Date to be announced');
const todayIso = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
const daysTo = (d: string | null) => (d ? Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(todayIso() + 'T00:00:00Z')) / 86_400_000) : null);

const status = (d: StudentDrive) => {
  if (d.blocked_reason) return { text: 'Not open to you', tone: 'text-amber-700', icon: ShieldAlert };
  if (d.outcome === 'selected') return { text: `Selected${d.offer_ctc ? ` · ${d.offer_ctc} LPA` : ''}`, tone: 'text-emerald-700', icon: CheckCircle2 };
  if (d.outcome === 'rejected') return { text: `Not selected after ${d.rounds[d.round_reached] || 'a round'}`, tone: 'text-gray-600', icon: XCircle };
  if (d.outcome === 'absent') return { text: 'Marked absent', tone: 'text-red-700', icon: XCircle };
  if (d.registration === 'registered') return { text: d.round_reached ? `Cleared ${d.rounds[d.round_reached - 1]}` : 'Registered', tone: 'text-emerald-700', icon: CheckCircle2 };
  if (d.registration === 'declined') return { text: 'You said not interested', tone: 'text-gray-600', icon: XCircle };
  return { text: 'Waiting for your answer', tone: 'text-amber-700', icon: CalendarDays };
};

/** A verified recruiter has access to this drive: the student decides what the company sees, then books a slot. */
const RecruiterShare: React.FC<{ d: StudentDrive; onChange: () => void }> = ({ d, onChange }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const r = d.recruiter;
  if (!r || d.registration !== 'registered' || d.outcome !== 'pending') return null;
  const company = r.companies.join(', ');
  const go = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      onChange();
    } catch (e: any) {
      setErr(e?.message || 'Could not save');
    } finally {
      setBusy(false);
    }
  };
  const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  return (
    <div className="mt-4 rounded-xl border border-gray-200 p-3">
      {r.share_consent === null ? (
        <>
          <p className="text-sm font-semibold text-gray-900">Share your profile with {company}?</p>
          <p className="mt-1 text-sm text-gray-600">
            Their recruiter would see your name, college email, branch, CGPA and verified skill levels for this drive. Never your phone number. If you say no, your placement cell still handles your application.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => go(() => shareWithRecruiter(d.id, true))} className="btn btn-primary px-4 py-2 text-sm focus-ring">
              Yes, share
            </button>
            <button type="button" disabled={busy} onClick={() => go(() => shareWithRecruiter(d.id, false))} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-ring">
              No
            </button>
          </div>
        </>
      ) : r.share_consent === 'no' ? (
        <p className="text-sm text-gray-600">
          You chose not to share your profile with {company}.{' '}
          <button type="button" disabled={busy} onClick={() => go(() => shareWithRecruiter(d.id, true))} className="font-semibold text-link underline focus-ring">
            Share it now
          </button>
        </p>
      ) : (
        <>
          <p className="text-sm text-gray-700">
            {company} can see your profile for this drive.{' '}
            <button type="button" disabled={busy} onClick={() => go(() => shareWithRecruiter(d.id, false))} className="text-gray-500 underline focus-ring">
              Stop sharing
            </button>
          </p>
          {r.slots.length > 0 && (
            <div className="mt-3">
              <p className="text-sm font-semibold text-gray-900">Pick an interview slot</p>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {r.slots.map((sl) => {
                  const mine = r.my_slot === sl.id;
                  const full = sl.booked >= sl.capacity && !mine;
                  return (
                    <li key={sl.id}>
                      <button
                        type="button"
                        disabled={busy || full}
                        aria-pressed={mine}
                        onClick={() => go(() => bookSlot(d.id, mine ? null : sl.id))}
                        className={`w-full rounded-lg border px-3 py-2 text-left text-sm focus-ring ${mine ? 'border-link bg-blue-50 font-semibold text-gray-900' : full ? 'border-gray-100 text-gray-400' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`}
                      >
                        {when(sl.starts_at)} · {sl.minutes} min
                        {sl.place ? ` · ${sl.place}` : ''}
                        <span className="block text-xs text-gray-500">{mine ? 'Your slot. Tap to cancel.' : full ? 'Full' : `${sl.capacity - sl.booked} left`}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
      {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
    </div>
  );
};

const DriveCard: React.FC<{ d: StudentDrive; onChange: () => void }> = ({ d, onChange }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const st = status(d);
  const Icon = st.icon;
  const left = daysTo(d.drive_date);
  const respond = async (yes: boolean) => {
    setBusy(true);
    setErr(null);
    try {
      await respondToDrive(d.id, yes);
      onChange();
    } catch (e: any) {
      setErr(e?.message || 'Could not save your answer');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-2xl bg-white border border-gray-200 p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-ink text-white">
          <Building2 className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-gray-900">
            {d.company} <span className="font-normal text-gray-500">· {d.role}</span>
          </h2>
          <p className="text-sm text-gray-500">
            {fmt(d.drive_date)}
            {left !== null && left >= 0 ? ` · ${left === 0 ? 'today' : `in ${left} day${left === 1 ? '' : 's'}`}` : ''}
            {d.ctc_lpa ? ` · ${d.ctc_lpa} LPA` : ''}
            {d.register_by ? ` · answer by ${fmt(d.register_by)}` : ''}
          </p>
        </div>
        {d.band && BAND[d.band] && <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${BAND[d.band].cls}`}>{BAND[d.band].label}</span>}
      </div>

      <p className={`mt-3 flex items-center gap-1.5 text-sm font-medium ${st.tone}`}>
        <Icon className="h-4 w-4" /> {st.text}
      </p>
      {d.blocked_reason && <p className="mt-1 text-sm text-gray-500">{d.blocked_reason}. This is your college&apos;s placement policy.</p>}

      {d.can_respond && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => respond(true)} className="btn btn-primary px-4 py-2 text-sm focus-ring">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : d.registration === 'registered' ? 'Registered ✓' : 'Apply'}
          </button>
          {d.registration !== 'declined' && (
            <button type="button" disabled={busy} onClick={() => respond(false)} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-ring">
              Not interested
            </button>
          )}
        </div>
      )}
      {err && <p className="mt-2 text-sm text-red-700">{err}</p>}

      <RecruiterShare d={d} onChange={onChange} />

      {d.notices.length > 0 && (
        <div className="mt-4 space-y-2">
          {d.notices.map((n) => (
            <div key={n.id} className={`rounded-xl border p-3 ${n.acked || (!n.needs_ack && n.read) ? 'border-gray-200 bg-gray-50' : 'border-amber-200 bg-amber-50'}`}>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
                <Megaphone className="h-4 w-4 text-link" /> {n.title}
              </p>
              <p className="mt-1 whitespace-pre-line text-sm text-gray-700">{n.body}</p>
              {n.needs_ack && !n.acked && (
                <button
                  type="button"
                  onClick={async () => {
                    await readNotice(n.id, true).catch(() => undefined);
                    onChange();
                  }}
                  className="mt-2 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-gray-900 border border-gray-200 hover:bg-gray-50 focus-ring"
                >
                  I have read this
                </button>
              )}
              {n.acked && <p className="mt-1 text-xs text-gray-500">You confirmed you read this.</p>}
            </div>
          ))}
        </div>
      )}

      {d.asked && d.asked.questions.length > 0 && (
        <details className="mt-4 border-t border-gray-100 pt-3">
          <summary className="cursor-pointer text-sm font-semibold text-gray-900">
            What {d.company} asked seniors ({d.asked.total})
          </summary>
          <ul className="mt-2 space-y-1.5 text-sm text-gray-700">
            {d.asked.questions.map((x, i) => (
              <li key={i}>
                {x.question} <span className="text-xs text-gray-500">· {x.round}{x.where === 'network' ? ' · another campus' : ''}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {d.registration === 'registered' && (d.outcome !== 'pending' || (left !== null && left <= 0)) &&
        (d.my_debrief ? (
          <p className="mt-3 text-sm text-gray-500">Thank you for sharing. {d.my_debrief === 'pending' ? 'Your placement cell is checking it.' : d.my_debrief === 'campus' ? 'Juniors can see it now.' : ''}</p>
        ) : (
          <ShareForm d={d} onDone={onChange} />
        ))}

      {d.sprint.length > 0 && d.outcome === 'pending' && !d.blocked_reason && (
        <div className="mt-4 border-t border-gray-100 pt-3">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
            <Target className="h-4 w-4 text-link" /> Your sprint for {d.company}
          </p>
          <div className="mt-2 space-y-2">
            {d.sprint.map((t) => (
              <Link key={t.skill} href={t.href} className="flex items-center justify-between rounded-xl bg-gray-50 border border-gray-200 px-3.5 py-2.5 hover:border-signal/30 transition-colors">
                <span>
                  <span className="block text-sm font-medium text-gray-900">{t.label}</span>
                  <span className="block text-xs text-gray-500">
                    {t.name}: {LEVELS[t.have]} now, {d.company} looks for {LEVELS[t.need]}
                    {t.must ? ' (must have)' : ''}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 text-gray-400" />
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/** The student's own placement data: download it, and ask the cell to fix anything wrong. */
const MyData: React.FC = () => {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [field, setField] = useState('cgpa');
  const [requested, setRequested] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [requests, setRequests] = useState<Awaited<ReturnType<typeof myPlacementData>>['corrections'] | null>(null);
  const label = (f: string) => CORRECTION_FIELDS.find(([k]) => k === f)?.[1] || f;
  const download = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const d = await myPlacementData();
      setRequests(d.corrections);
      const url = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `my-placement-data-${d.roll_no}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e: any) {
      setMsg(e?.message || 'Could not prepare your data');
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    myPlacementData()
      .then((d) => setRequests(d.corrections))
      .catch(() => setRequests([]));
  }, []);
  return (
    <section className="mt-8 rounded-2xl bg-white border border-gray-200 p-5" aria-labelledby="mydata-title">
      <h2 id="mydata-title" className="text-base font-semibold text-gray-900">Your placement data</h2>
      <p className="mt-1 text-sm text-gray-600">See everything your college&apos;s placement cell holds about you, and ask them to fix anything that is wrong.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={download} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 focus-ring">
          {busy ? 'Preparing…' : 'Download my data'}
        </button>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 focus-ring">
          Something is wrong
        </button>
      </div>
      {open && (
        <form
          className="mt-3 grid gap-2 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setMsg(null);
            try {
              await requestCorrection(field, requested, note);
              setRequested('');
              setNote('');
              setOpen(false);
              setMsg('Sent. Your placement cell will check it and reply here.');
              const d = await myPlacementData();
              setRequests(d.corrections);
            } catch (er: any) {
              setMsg(er?.message || 'Could not send');
            }
          }}
        >
          <label className="text-sm text-gray-600">
            What is wrong
            <select className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" value={field} onChange={(e) => setField(e.target.value)}>
              {CORRECTION_FIELDS.map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm text-gray-600">
            What it should be
            <input required maxLength={300} className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" value={requested} onChange={(e) => setRequested(e.target.value)} />
          </label>
          <label className="text-sm text-gray-600 sm:col-span-2">
            Anything the cell should know (optional)
            <input maxLength={500} className="mt-1 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. revaluation result of semester 4" />
          </label>
          <div className="sm:col-span-2">
            <button type="submit" className="btn btn-primary px-4 py-2 text-sm focus-ring">
              Send to placement cell
            </button>
          </div>
        </form>
      )}
      {msg && (
        <p className="mt-2 text-sm text-gray-700" role="status">
          {msg}
        </p>
      )}
      {requests && requests.length > 0 && (
        <ul className="mt-4 space-y-2 border-t border-gray-100 pt-3 text-sm">
          {requests.map((r) => (
            <li key={r.id} className="flex flex-wrap gap-x-2">
              <span className="font-medium text-gray-900">{label(r.field)}</span>
              <span className="text-gray-600">→ {r.requested}</span>
              <span className={r.status === 'done' ? 'text-green-700' : r.status === 'rejected' ? 'text-red-700' : 'text-gray-500'}>
                · {r.status === 'open' ? 'waiting' : r.status === 'done' ? 'fixed' : 'not changed'}
              </span>
              {r.reply && <span className="w-full text-gray-500">Cell: {r.reply}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default function MyDrivesPage() {
  const { user, loading } = useAuth();
  const [data, setData] = useState<{ linked: boolean; drives: StudentDrive[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    myDrives()
      .then((r) => {
        setData(r);
        // Opening the page counts as reading the notices shown on it.
        for (const d of r.drives) for (const n of d.notices) if (!n.read) void readNotice(n.id, false).catch(() => undefined);
      })
      .catch((e) => setError(e?.message || 'Could not load your drives'));
  }, []);
  useEffect(() => {
    if (!loading && user?.id) load();
  }, [loading, user?.id, load]);

  return (
    <div className="min-h-screen bg-gray-50">
      <Head>
        <title>My campus drives · TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold text-gray-900">My campus drives</h1>
        <p className="mt-1 text-sm text-gray-500">Drives your college&apos;s placement cell opened for you, with what to practise before each one.</p>
        {!loading && !user && (
          <div className="mt-6 rounded-2xl bg-white border border-gray-200 p-6 text-center">
            <p className="text-sm text-gray-600">Sign in to see your drives.</p>
            <Link href="/login?next=/placement/drives" className="btn btn-primary mt-3 inline-flex px-5 py-2.5 text-sm">
              Sign in
            </Link>
          </div>
        )}
        {error && <p className="mt-6 text-sm text-red-700">{error}</p>}
        {user && !data && !error && (
          <div className="mt-10 flex justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-link" />
          </div>
        )}
        {data && !data.linked && (
          <div className="mt-6 rounded-2xl bg-white border border-gray-200 p-6">
            <p className="text-sm text-gray-700">
              Your account is not on a college placement roster yet. If your college uses TiEEdu Placement Cloud, ask your placement cell to add the email you sign in with.
            </p>
          </div>
        )}
        {data && data.linked && data.drives.length === 0 && (
          <div className="mt-6 rounded-2xl bg-white border border-gray-200 p-6">
            <p className="text-sm text-gray-700">No drive is open to you right now. Keep your skill levels up so you are ready when one opens.</p>
            <Link href="/skill-test/skill-passport" className="mt-2 inline-block text-sm font-medium text-link">
              See your placement levels →
            </Link>
          </div>
        )}
        <div className="mt-6 space-y-4">
          {data?.drives.map((d) => (
            <DriveCard key={d.id} d={d} onChange={load} />
          ))}
        </div>
        {data && data.linked && <MyData />}
      </div>
    </div>
  );
}
