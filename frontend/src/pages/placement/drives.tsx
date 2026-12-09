import React, { useCallback, useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Building2, CalendarDays, CheckCircle2, ChevronRight, Loader2, Megaphone, ShieldAlert, Target, XCircle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { myDrives, readNotice, respondToDrive, type StudentDrive } from '@/lib/placementCloudApi';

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
      </div>
    </div>
  );
}
