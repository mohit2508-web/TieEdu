import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import { TrackShell, useTrack } from '@/components/track/TrackShell';
import { useCallFlow } from '@/components/track/CallFlow';
import { NoteSheet } from '@/components/track/NoteSheet';
import { BandPill, Button, Card, Delta, Empty, ErrorNote, Field, inputCls, ReasonChips, Sheet, Skeleton, pct, toast, cx } from '@/components/track/ui';
import { Band, BAND_LABEL, StudentRow, tdownload, tget, tsend, ago } from '@/lib/trackApi';

type SortKey = 'name' | 'roll_no' | 'attendance_pct' | 'weekly_avg' | 'daily_avg' | 'readiness' | 'change_7d' | 'last_call_at';

function StudentsList() {
  const router = useRouter();
  const { me } = useTrack();
  const [rows, setRows] = useState<(StudentRow & { phone?: string })[] | null>(null);
  const [unplaced, setUnplaced] = useState<{ id: string; name: string; roll_no: string; email: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'name', dir: 1 });
  const [noteFor, setNoteFor] = useState<{ id: string; name: string } | null>(null);

  const batch = typeof router.query.batch === 'string' ? router.query.batch : '';
  const band = (typeof router.query.band === 'string' ? router.query.band : '') as Band | '';
  const filter = typeof router.query.filter === 'string' ? router.query.filter : '';
  const setQuery = (patch: Record<string, string>) => {
    const next = { ...router.query, ...patch };
    Object.keys(next).forEach((k) => { if (!next[k]) delete next[k]; });
    void router.replace({ pathname: router.pathname, query: next }, undefined, { shallow: true });
  };

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await tget<{ students: StudentRow[]; unplaced: any[] }>(`/students${batch ? `?batch=${batch}` : ''}`);
      setRows(r.students);
      setUnplaced(r.unplaced);
    } catch (e: any) { setError(e.message); }
  }, [batch]);
  useEffect(() => { if (router.isReady) void load(); }, [load, router.isReady]);
  const calls = useCallFlow(load);

  const shown = useMemo(() => {
    if (!rows) return [];
    const needle = q.trim().toLowerCase();
    return rows
      .filter((s) => !band || s.band === band)
      .filter((s) => filter !== 'behind' || s.behind.length > 0)
      .filter((s) => filter !== 'absent' || s.behind.some((r) => r.code === 'absent_streak' || r.code === 'low_attendance'))
      .filter((s) => filter !== 'not_called' || !s.last_call_at || Date.now() - Date.parse(s.last_call_at) > 7 * 86400e3)
      .filter((s) => !needle || `${s.name} ${s.roll_no} ${s.email} ${s.branch}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        const av = a[sort.key] as any;
        const bv = b[sort.key] as any;
        if (av === bv) return a.name.localeCompare(b.name);
        if (av === null || av === undefined || av === '') return 1;
        if (bv === null || bv === undefined || bv === '') return -1;
        return (typeof av === 'string' ? av.localeCompare(bv, undefined, { numeric: true }) : av - bv) * sort.dir;
      });
  }, [rows, q, band, filter, sort]);

  const th = (key: SortKey, label: string, right = false) => (
    <th className={cx('px-3 py-2.5 font-medium', right && 'text-right')}>
      <button className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-heading" onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === 'name' || key === 'roll_no' ? 1 : -1 }))}>
        {label}{sort.key === key && <span aria-hidden>{sort.dir === 1 ? '↑' : '↓'}</span>}
      </button>
    </th>
  );

  const readOnly = me.role === 'viewer';

  return (
    <div className="space-y-4">
      {calls.ui}
      <NoteSheet student={noteFor} onClose={() => setNoteFor(null)} onSaved={load} />
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${inputCls} max-w-xs`} placeholder="Search name, roll no, email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search students" />
        {(me.batches?.length || 0) > 1 && (
          <select className="rounded-xl border border-line bg-card px-3 py-2 text-sm" value={batch} onChange={(e) => setQuery({ batch: e.target.value })} aria-label="Batch">
            <option value="">All batches</option>
            {me.batches!.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        )}
        <select className="rounded-xl border border-line bg-card px-3 py-2 text-sm" value={band} onChange={(e) => setQuery({ band: e.target.value })} aria-label="Band">
          <option value="">All bands</option>
          {(['ready', 'on_track', 'at_risk', 'not_started'] as Band[]).map((b) => <option key={b} value={b}>{BAND_LABEL[b]}</option>)}
        </select>
        <select className="rounded-xl border border-line bg-card px-3 py-2 text-sm" value={filter} onChange={(e) => setQuery({ filter: e.target.value })} aria-label="Show">
          <option value="">Everyone</option>
          <option value="behind">Needs attention</option>
          <option value="absent">Attendance problems</option>
          <option value="not_called">Not called in 7 days</option>
        </select>
        <div className="ml-auto flex gap-2">
          <Button size="sm" onClick={() => tdownload(`/reports/students.csv${batch ? `?batch=${batch}` : ''}`).catch((e) => toast(e.message, 'err'))}>⇩ CSV</Button>
          <Button size="sm" onClick={() => tdownload(`/reports/behind.csv${batch ? `?batch=${batch}` : ''}`).catch((e) => toast(e.message, 'err'))}>⇩ Behind list</Button>
        </div>
      </div>

      {error && <ErrorNote error={error} onRetry={load} />}
      {!rows && !error && <Skeleton className="h-96" />}
      {rows && rows.length === 0 && <Empty title="No students here yet">{me.role === 'trainer' ? 'Your programme head adds students to your batch.' : 'Import students on the People & import page.'}</Empty>}

      {rows && rows.length > 0 && (
        <Card pad={false} title={`${shown.length} of ${rows.length} students`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-sm">
              <thead className="text-left text-xs text-muted">
                <tr className="border-b border-line">
                  {th('name', 'Student')}{th('roll_no', 'Roll no')}
                  <th className="px-3 py-2.5 font-medium uppercase tracking-wide">Batch</th>
                  {th('attendance_pct', 'Attendance', true)}{th('daily_avg', 'Daily', true)}{th('weekly_avg', 'Weekly', true)}
                  {th('readiness', 'Readiness')}{th('change_7d', '7d', true)}{th('last_call_at', 'Last call')}
                  <th className="px-3 py-2.5 font-medium uppercase tracking-wide">Flags</th>
                  <th className="px-3 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {shown.map((s) => (
                  <tr key={s.id} className="border-b border-line align-top last:border-0 hover:bg-paper">
                    <td className="px-3 py-2.5">
                      <button className="text-left font-medium text-heading hover:underline" onClick={() => router.push(`/track/student/${s.id}`)}>{s.name}</button>
                      <div className="text-xs text-muted">{s.branch}{s.section ? ` · ${s.section}` : ''}</div>
                    </td>
                    <td className="px-3 py-2.5 tabular-nums">{s.roll_no || '—'}</td>
                    <td className="px-3 py-2.5 text-xs">{s.batch_name}</td>
                    <td className={cx('px-3 py-2.5 text-right tabular-nums', s.attendance_pct !== null && s.attendance_pct < 75 && 'font-semibold text-danger')}>{pct(s.attendance_pct)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{pct(s.daily_avg)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{pct(s.weekly_avg)}</td>
                    <td className="px-3 py-2.5"><BandPill band={s.band} score={s.readiness} /></td>
                    <td className="px-3 py-2.5 text-right"><Delta value={s.change_7d} /></td>
                    <td className="px-3 py-2.5 text-xs">{ago(s.last_call_at)}{s.follow_up_on && <div className="text-muted">Follow-up {s.follow_up_on}</div>}</td>
                    <td className="max-w-[260px] px-3 py-2.5"><ReasonChips reasons={s.behind} max={2} /></td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {!readOnly && (
                        <>
                          <Button size="sm" variant="primary" disabled={!s.phone && !s.has_parent_phone}
                            title={!s.phone && !s.has_parent_phone ? 'No phone number on file' : 'Call'}
                            onClick={() => calls.start({ id: s.id, name: s.name, targets: [
                              { target: 'student', label: 'Student', phone: s.phone || '' },
                              ...(s.has_parent_phone ? [{ target: 'parent1' as const, label: 'Parent / guardian' }, { target: 'parent2' as const, label: 'Second parent' }] : []),
                            ] })}>☏ Call</Button>{' '}
                          <Button size="sm" onClick={() => setNoteFor({ id: s.id, name: s.name })}>Remark</Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {unplaced.length > 0 && (
        <Card title={`Not in any batch (${unplaced.length})`}>
          <p className="mb-2 text-sm text-muted">These students have no batch, so no trainer sees them. Place them on the Batches page.</p>
          <div className="flex flex-wrap gap-2">{unplaced.map((u) => <span key={u.id} className="rounded-lg bg-paper px-2 py-1 text-xs">{u.name} {u.roll_no && `(${u.roll_no})`}</span>)}</div>
        </Card>
      )}
    </div>
  );
}

export default function StudentsPage() {
  return (
    <TrackShell title="Students" roles={['head', 'viewer', 'super', 'trainer']}>
      <StudentsList />
    </TrackShell>
  );
}
