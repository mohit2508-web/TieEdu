import { useCallback, useEffect, useState } from 'react';
import { TrackShell, useTrack } from '@/components/track/TrackShell';
import { Button, Card, Field, inputCls, Skeleton, toast, cx } from '@/components/track/ui';
import { PART_KEYS, PART_LABEL, PartKey, fmtDateTime, tget, tsend } from '@/lib/trackApi';

interface AuditRow { id: string; actor_name: string; action: string; entity: string; entity_id: string; detail: any; at: string }

const ACTION_LABEL: Record<string, string> = {
  'attendance.mark': 'Marked attendance', 'attendance.update': 'Changed attendance', 'marks.save': 'Saved marks', 'marks.upload': 'Uploaded marks',
  'session.create': 'Created class', 'session.update': 'Edited class', 'session.delete': 'Deleted class', 'test.create': 'Created test', 'test.update': 'Edited test', 'test.delete': 'Deleted test',
  'call.start': 'Started call', 'call.update': 'Saved call notes', 'note.create': 'Added remark', 'note.delete': 'Deleted remark',
  'batch.create': 'Created batch', 'batch.update': 'Edited batch', 'batch.assign_trainer': 'Assigned trainer', 'student.move': 'Moved student',
  'member.create': 'Added person', 'member.update': 'Edited person', 'import.commit': 'Imported list', 'invites.send': 'Sent logins',
  'programme.update': 'Changed settings', 'report.download': 'Downloaded report', 'org.create': 'Created organisation', 'org.update': 'Edited organisation',
};

function Settings() {
  const { me, reload } = useTrack();
  const ro = me.role === 'viewer';
  const p = me.programme;
  const [weights, setWeights] = useState<Record<PartKey, number>>(p?.weights || { weekly: 40, daily: 20, attendance: 20, attentiveness: 10, consistency: 10 });
  const [th, setTh] = useState<Record<string, number>>(p?.thresholds || {});
  const [info, setInfo] = useState({ name: p?.name || '', starts_on: p?.starts_on || '', ends_on: p?.ends_on || '' });
  const [audit, setAudit] = useState<AuditRow[] | null>(null);
  const [filter, setFilter] = useState('');
  const total = PART_KEYS.reduce((n, k) => n + (Number(weights[k]) || 0), 0);

  const loadAudit = useCallback(() => tget<{ audit: AuditRow[] }>('/audit?limit=500').then((r) => setAudit(r.audit)).catch((e) => toast(e.message, 'err')), []);
  useEffect(() => { void loadAudit(); }, [loadAudit]);

  const save = async (body: any) => {
    try { await tsend('PUT', '/programme', body); toast('Saved'); void reload(); void loadAudit(); } catch (e: any) { toast(e.message, 'err'); }
  };

  const shown = (audit || []).filter((a) => !filter || a.action.startsWith(filter));

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Card title="Programme">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-3"><Field label="Name"><input className={inputCls} disabled={ro} value={info.name} onChange={(e) => setInfo({ ...info, name: e.target.value })} /></Field></div>
          <Field label="Starts"><input type="date" className={inputCls} disabled={ro} value={info.starts_on} onChange={(e) => setInfo({ ...info, starts_on: e.target.value })} /></Field>
          <Field label="Ends"><input type="date" className={inputCls} disabled={ro} value={info.ends_on} onChange={(e) => setInfo({ ...info, ends_on: e.target.value })} /></Field>
          {!ro && <div className="self-end"><Button variant="primary" onClick={() => save(info)}>Save</Button></div>}
        </div>
      </Card>

      <Card title="Readiness score weights" action={<span className={cx('text-sm font-semibold tabular-nums', total === 100 ? 'trk-good' : 'text-danger')}>Total {total}/100</span>}>
        <div className="space-y-3">
          {PART_KEYS.map((k) => (
            <div key={k} className="grid grid-cols-[1fr_80px] items-center gap-3">
              <div>
                <div className="text-sm text-heading">{PART_LABEL[k]}</div>
                <input type="range" min={0} max={100} step={5} disabled={ro} value={weights[k]} onChange={(e) => setWeights({ ...weights, [k]: Number(e.target.value) })} className="w-full" aria-label={PART_LABEL[k]} />
              </div>
              <input className={`${inputCls} text-right tabular-nums`} disabled={ro} inputMode="numeric" value={weights[k]} onChange={(e) => setWeights({ ...weights, [k]: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
            </div>
          ))}
          <p className="text-xs text-muted">A part with no data yet (for example, no daily tests) is left out and its weight is shared by the others. Changing weights recalculates every score, including past trend lines.</p>
          {!ro && <Button variant="primary" disabled={total !== 100} onClick={() => save({ weights })}>Save weights</Button>}
        </div>
      </Card>

      <Card title="Thresholds">
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ['ready', 'Ready from (score)'], ['on_track', 'On track from (score)'], ['attendance_min', 'Attendance flag below %'],
            ['low_test_pct', 'Low test below %'], ['readiness_drop', 'Flag a weekly drop of'], ['not_called_days', 'At risk, not called for (days)'],
          ].map(([k, l]) => (
            <Field key={k} label={l}><input className={`${inputCls} tabular-nums`} disabled={ro} inputMode="numeric" value={th[k] ?? ''} onChange={(e) => setTh({ ...th, [k]: Number(e.target.value.replace(/\D/g, '')) || 0 })} /></Field>
          ))}
        </div>
        {!ro && <div className="mt-3"><Button variant="primary" onClick={() => save({ thresholds: th })}>Save thresholds</Button></div>}
      </Card>

      <Card title="Audit log" className="xl:col-span-2" pad={false}
        action={
          <select className="rounded-lg border border-line bg-card px-2 py-1 text-sm" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter">
            <option value="">Everything</option><option value="attendance">Attendance</option><option value="marks">Marks</option><option value="call">Calls</option>
            <option value="batch">Batches</option><option value="member">People</option><option value="report">Report downloads</option><option value="programme">Settings</option>
          </select>
        }>
        {!audit ? <div className="p-5"><Skeleton className="h-40" /></div> : (
          <div className="max-h-[520px] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-card text-left text-xs uppercase tracking-wide text-muted"><tr className="border-b border-line"><th className="px-5 py-2.5 font-medium">When</th><th className="px-3 font-medium">Who</th><th className="px-3 font-medium">What</th><th className="px-3 font-medium">Details</th></tr></thead>
              <tbody>
                {shown.map((a) => (
                  <tr key={a.id} className="border-b border-line last:border-0">
                    <td className="whitespace-nowrap px-5 py-2 text-xs text-muted">{fmtDateTime(a.at)}</td>
                    <td className="px-3 text-sm">{a.actor_name}</td>
                    <td className="px-3 text-sm text-heading">{ACTION_LABEL[a.action] || a.action}</td>
                    <td className="max-w-md truncate px-3 text-xs text-muted" title={JSON.stringify(a.detail)}>
                      {a.action === 'report.download' ? `${a.entity_id}${a.detail?.scope ? ` · ${a.detail.scope}` : ''}`
                        : a.detail?.changes?.length ? `${a.detail.changes.length} changed` : a.detail?.rows !== undefined ? `${a.detail.rows} rows` : a.detail?.saved !== undefined ? `${a.detail.saved} saved` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <TrackShell title="Settings & audit" roles={['head', 'viewer', 'super']}>
      <Settings />
    </TrackShell>
  );
}
