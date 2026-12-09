import Link from 'next/link';
import { useEffect, useState } from 'react';
import OpsShell from '@/components/OpsShell';
import { Empty, Notice, PageHead } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';
import { DoorOpen } from 'lucide-react';

interface Row { sittingId: string; title: string; opensAt: string; closesAt: string; centre: string; city: string; seats: number; checkedIn: number }

/** The invigilator's start page: centre exams from yesterday on. */
function DoorList() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<{ sittings: Row[] }>('/ops/centre-sittings').then((r) => setRows(r.sittings), (e) => setError(errText(e)));
  }, []);
  return (
    <>
      <PageHead icon={DoorOpen} title="Door check-in" sub="Choose the exam at your centre." />
      {error && <Notice kind="error">{error}</Notice>}
      {rows && rows.length === 0 && <Empty>No centre exams coming up.</Empty>}
      <ul className="space-y-3">
        {rows?.map((r) => (
          <li key={r.sittingId}>
            <Link href={`/ops/door/${r.sittingId}`} className="card block hover:border-teal">
              <p className="font-bold">{r.title}</p>
              <p className="text-sm text-ink-soft">
                {r.centre}, {r.city} · {fmtDate(r.opensAt)}
              </p>
              <p className="text-sm">
                {r.checkedIn} of {r.seats} checked in
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function DoorIndex() {
  return (
    <OpsShell title="Door check-in">
      <DoorList />
    </OpsShell>
  );
}
