import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import OrgShell, { orgCan, useOrg } from '@/components/OrgShell';
import { Empty, Notice, PageHead, StatusChip } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';
import { Briefcase } from 'lucide-react';

interface Row { drive_id: string; title: string; role_title: string; status: string; visibility: string; capacity: number | null; registered: number; registration_closes_at: string }

function Drives() {
  const { home } = useOrg();
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<{ drives: Row[] }>('/org/drives').then((r) => setRows(r.drives), (e) => setError(errText(e)));
  }, []);
  const create = async () => {
    const title = window.prompt('Drive title, e.g. "Graduate engineer hiring 2027"');
    if (!title) return;
    setError('');
    try {
      const now = new Date();
      const r = await api<{ driveId: string }>('/org/drives', {
        body: { title, role_title: 'Graduate engineer', registration_opens_at: now.toISOString(), registration_closes_at: new Date(now.getTime() + 14 * 86400_000).toISOString(), capacity: 500 },
      });
      router.push(`/org/drives/${r.driveId}`);
    } catch (e) {
      setError(errText(e));
    }
  };
  const ready = home.org.status === 'verified' && !!home.agreement;
  return (
    <>
      <PageHead icon={Briefcase}
        title="Hiring drives"
        sub="A drive has eligibility rules, rounds (online assessment, interview) and exam slots. Candidates register for free."
        action={orgCan(home, 'org.drive.manage') && <button className="btn-primary" disabled={!ready} onClick={create}>New drive</button>}
      />
      {!ready && <div className="mb-4"><Notice kind="warn">Drives start once your organisation is verified and an owner has accepted the platform agreement.</Notice></div>}
      {error && <div className="mb-4"><Notice kind="error">{error}</Notice></div>}
      {rows && rows.length === 0 && <Empty>No drives yet.</Empty>}
      {rows && rows.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Drive</th>
                <th>Registered</th>
                <th>Registration closes</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.drive_id}>
                  <td>
                    <Link href={`/org/drives/${d.drive_id}`} className="font-semibold text-teal underline">
                      {d.title}
                    </Link>
                    <p className="text-xs text-ink-soft">
                      {d.role_title} · {d.visibility === 'invite_only' ? 'invite only' : 'public'}
                    </p>
                  </td>
                  <td>
                    {d.registered}
                    {d.capacity ? ` / ${d.capacity}` : ''}
                  </td>
                  <td className="text-ink-soft">{fmtDate(d.registration_closes_at)}</td>
                  <td>
                    <StatusChip status={d.status === 'open' ? 'active' : d.status === 'pending_approval' ? 'pending' : d.status === 'cancelled' ? 'revoked' : d.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function OrgDrivesPage() {
  return (
    <OrgShell title="Drives">
      <Drives />
    </OrgShell>
  );
}
