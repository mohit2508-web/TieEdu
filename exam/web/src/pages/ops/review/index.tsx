import Link from 'next/link';
import { useEffect, useState } from 'react';
import OpsShell from '@/components/OpsShell';
import { Empty, Notice, PageHead } from '@/components/ui';
import { api, errText, fmtDate } from '@/lib/api';
import { ClipboardCheck } from 'lucide-react';

interface QueueItem { item_id: string; code: string; bank_name: string; topic: string; difficulty: string; kind: string; author_name: string | null; updated_at: string; current_version: number }

function Queue() {
  const [items, setItems] = useState<QueueItem[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<{ items: QueueItem[] }>('/ops/items/review-queue').then((r) => setItems(r.items), (e) => setError(errText(e)));
  }, []);
  return (
    <>
      <PageHead icon={ClipboardCheck} title="Review queue" sub="Questions waiting for a second person. You never see your own questions here. For choice, numeric and fill-in questions you answer first, without the key." />
      {error && <Notice kind="error">{error}</Notice>}
      {items && items.length === 0 && <Empty>Nothing to review right now.</Empty>}
      {items && items.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Question</th>
                <th>Bank</th>
                <th>Written by</th>
                <th>Sent</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.item_id}>
                  <td>
                    <Link href={`/ops/review/${it.item_id}`} className="font-mono font-semibold text-teal underline">
                      {it.code}
                    </Link>
                    <p className="text-xs text-ink-soft">
                      v{it.current_version} · {it.kind.replace('_', ' ')} · {it.difficulty}
                    </p>
                  </td>
                  <td>{it.bank_name}</td>
                  <td>{it.author_name || '—'}</td>
                  <td className="text-ink-soft">{fmtDate(it.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function ReviewQueuePage() {
  return (
    <OpsShell title="Review queue">
      <Queue />
    </OpsShell>
  );
}
