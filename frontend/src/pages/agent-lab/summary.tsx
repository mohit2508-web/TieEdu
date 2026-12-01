import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { BellOff, BellRing } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { setSummary, summaryInfo } from '@/lib/agentlab/account';

/**
 * The weekly summary switch for a guardian (W2), reached from the link in the
 * email. No sign-in: the link is the key, and a new one comes with each email.
 */
export default function SummarySwitch() {
  const { query, isReady } = useRouter();
  const token = typeof query.token === 'string' ? query.token : '';
  const [info, setInfo] = useState<{ display_name: string | null; on: boolean } | null>(null);
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isReady) return;
    if (!token) return setBad(true);
    summaryInfo(token).then(setInfo, () => setBad(true));
  }, [isReady, token]);

  const flip = async (on: boolean) => {
    setBusy(true);
    try {
      setInfo(await setSummary(token, on));
    } catch {
      setBad(true);
    } finally {
      setBusy(false);
    }
  };
  const name = info?.display_name || 'your child';

  return (
    <div className="al-light min-h-[100dvh] bg-[#FAF6EF] pb-28 text-[#1C1712] md:pb-12">
      <Head>
        <title>Weekly summary | TiEEdu Agent Lab</title>
        <meta name="robots" content="noindex" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <AgentLabBar variant="store" label="Agent Lab" />
      <main id="al-main" className="mx-auto flex w-full max-w-[600px] flex-col gap-6 px-4 py-10 sm:py-14">
        {!info && !bad && <div className="h-[260px] animate-pulse rounded-[28px] bg-[#EFE7DA]" />}
        {bad && (
          <section className="rounded-[28px] border border-[#DCD1C0] bg-[#FFFDF9] p-7">
            <h1 className="al-serif text-[34px] leading-tight">This link is not valid any more</h1>
            <p className="mt-2 text-[16px] text-[#5C5046]">Use the link in the newest weekly summary email. Each email comes with a new one.</p>
          </section>
        )}
        {info && (
          <section className="flex flex-col items-start gap-4 rounded-[28px] border border-[#DCD1C0] bg-[#FFFDF9] p-7 sm:p-9" data-testid="summary-switch" data-on={info.on ? '1' : '0'}>
            {info.on ? <BellRing className="h-10 w-10 text-[#146C45]" aria-hidden /> : <BellOff className="h-10 w-10 text-[#8A7D70]" aria-hidden />}
            <h1 className="al-serif text-[36px] leading-tight">{info.on ? `Weekly summary is on for ${name}` : `Weekly summary is off for ${name}`}</h1>
            <p className="text-[16px] leading-relaxed text-[#5C5046]">
              {info.on
                ? 'Every Sunday evening you get one short email about the week: days played, stars, quests and badges. Nothing is sent in a week with no play.'
                : 'You will not get any more weekly summaries. Sharing stays as you set it.'}
            </p>
            <button type="button" disabled={busy} onClick={() => void flip(!info.on)} className="h-12 rounded-full bg-[#1C1712] px-6 font-semibold text-[#FAF6EF] disabled:opacity-60" data-testid="summary-flip">
              {info.on ? 'Turn it off' : 'Turn it back on'}
            </button>
          </section>
        )}
      </main>
    </div>
  );
}
