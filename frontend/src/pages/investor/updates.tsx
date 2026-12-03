import React, { useEffect, useState } from 'react';
import { InvestorPage, PageHead, Card, Skeleton } from '@/components/investor/InvestorShell';
import { Update, dateText, investorUpdates } from '@/lib/investorApi';

/** Updates (plan §5.6): milestones the TiEEdu team posts for investors. */

const Body: React.FC = () => {
  const [items, setItems] = useState<Update[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    investorUpdates()
      .then((r) => setItems(r.updates))
      .catch((e) => setError(e.message));
  }, []);
  return (
    <>
      <PageHead eyebrow="From the team" title="Updates" lead="Milestones and news from the TiEEdu team, newest first." right={<span />} />
      {error && <p className="text-sm text-danger">{error}</p>}
      {!items && !error && <Skeleton h={300} />}
      {items && (
        <Card>
          {items.length === 0 ? (
            <p className="py-12 text-center text-sm text-[--text-muted]">No updates yet. Milestones posted by the team will appear here.</p>
          ) : (
            <ol className="relative border-l border-line ml-2 space-y-6">
              {items.map((u) => (
                <li key={u.id} className="pl-5">
                  <span aria-hidden className="absolute -left-[6px] mt-1.5 w-3 h-3 rounded-full bg-signal ring-4 ring-[var(--bg-surface)]" />
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[--text-muted]">
                    <span className="rounded-full bg-signal-soft text-brand-ink px-2 py-0.5 mr-2">{u.tag}</span>
                    {dateText(u.date)}
                  </p>
                  <h2 className="mt-1.5 font-display text-lg font-extrabold text-heading">{u.title}</h2>
                  {u.body && <p className="mt-1 text-sm text-body whitespace-pre-line max-w-[680px]">{u.body}</p>}
                </li>
              ))}
            </ol>
          )}
        </Card>
      )}
    </>
  );
};

export default function InvestorUpdatesPage() {
  return (
    <InvestorPage title="Updates">
      <Body />
    </InvestorPage>
  );
}
