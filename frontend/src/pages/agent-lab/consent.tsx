import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { Check, ShieldCheck } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { BANDS, type LabBand } from '@/lib/agentkit';
import { approveConsent, consentInfo } from '@/lib/agentlab/account';

/**
 * A parent or guardian says yes to sharing (AGENT_LAB_MASTER_PLAN.md W1).
 * Reached from the email link; no sign-in needed, the link itself is the key
 * and it works once.
 */

const PROMISES = [
  'Only the Lab name and the agent are shown. Never a real name, photo or school.',
  'Every shared agent is checked by a person at TiEEdu before others can see it.',
  'There is no chat with strangers and no direct messages.',
  'There are no ads, and children cannot buy anything.',
  'Your child can take a shared agent down at any time.',
];

export default function LabConsent() {
  const { query, isReady } = useRouter();
  const token = typeof query.token === 'string' ? query.token : '';
  const [info, setInfo] = useState<{ display_name: string | null; band: LabBand | null } | null>(null);
  const [state, setState] = useState<'loading' | 'ask' | 'bad' | 'busy' | 'done'>('loading');
  const [err, setErr] = useState('');
  const [weekly, setWeekly] = useState(false);

  useEffect(() => {
    if (!isReady) return;
    if (!token) return setState('bad');
    consentInfo(token).then(
      (i) => {
        setInfo(i);
        setState('ask');
      },
      () => setState('bad')
    );
  }, [isReady, token]);

  const yes = async () => {
    setState('busy');
    setErr('');
    try {
      await approveConsent(token, weekly);
      setState('done');
    } catch (e) {
      setErr((e as Error).message);
      setState('ask');
    }
  };
  const band = BANDS.find((b) => b.id === info?.band);

  return (
    <div className="al-light min-h-[100dvh] bg-[#FAF6EF] pb-28 text-[#1C1712] md:pb-12">
      <Head>
        <title>Say yes to sharing | TiEEdu Agent Lab</title>
        <meta name="robots" content="noindex" />
        <meta name="referrer" content="no-referrer" />
      </Head>
      <AgentLabBar variant="store" label="Agent Lab" />
      <main id="al-main" className="mx-auto flex w-full max-w-[640px] flex-col gap-6 px-4 py-8 sm:py-14">
        {state === 'loading' && <div className="h-[320px] animate-pulse rounded-[28px] bg-[#EFE7DA]" aria-label="Loading" />}

        {state === 'bad' && (
          <section className="flex flex-col gap-3 rounded-[28px] border border-[#DCD1C0] bg-[#FFFDF9] p-7">
            <h1 className="al-serif text-[36px] leading-tight text-[#1C1712]">This link has already been used, or it has expired</h1>
            <p className="text-[16px] leading-relaxed text-[#5C5046]">If your child asked you again, open the newest email from TiEEdu. Nothing is shared until you say yes.</p>
          </section>
        )}

        {(state === 'ask' || state === 'busy') && info && (
          <section className="flex flex-col gap-5 rounded-[28px] border border-[#DCD1C0] bg-[#FFFDF9] p-7 sm:p-9" data-testid="consent-ask">
            <span className="text-[13px] font-semibold uppercase tracking-[0.12em] text-[#5C5046]">For a parent or guardian</span>
            <h1 className="al-serif text-[38px] leading-[1.05] text-[#1C1712] sm:text-[46px]">
              <b className="font-normal italic">{info.display_name || 'Your child'}</b> wants to share the AI agents they build
            </h1>
            <p className="text-[16px] leading-relaxed text-[#5C5046]">
              Your child is learning to build AI agents in the TiEEdu Agent Lab{band ? ` (${band.label}, ${band.who})` : ''}. They can already play and learn. Saying yes lets them share their agents with their class and in the Agent Gallery.
            </p>
            <ul className="flex flex-col gap-2.5">
              {PROMISES.map((p) => (
                <li key={p} className="flex gap-3 text-[15px] leading-relaxed text-[#1C1712]">
                  <Check className="mt-0.5 h-5 w-5 shrink-0 text-[#146C45]" aria-hidden /> {p}
                </li>
              ))}
            </ul>
            {err && (
              <p role="alert" className="text-[15px] font-semibold text-[#B42318]">
                {err}
              </p>
            )}
            <label className="flex items-start gap-3 rounded-2xl border border-[#DCD1C0] bg-[#FAF6EF] p-4 text-[15px] leading-relaxed">
              <input type="checkbox" checked={weekly} onChange={(e) => setWeekly(e.target.checked)} className="mt-1 h-5 w-5 accent-[#1C1712]" data-testid="consent-weekly" />
              <span>
                <b>Also send me a short weekly summary</b> of what they learn: days played, stars and badges. One email on Sunday evenings, never in a week with no play. Turn it off from any email.
              </span>
            </label>
            <button type="button" onClick={yes} disabled={state === 'busy'} data-testid="consent-yes" className="h-14 rounded-full bg-[#1C1712] px-7 text-[17px] font-semibold text-[#FAF6EF] transition hover:bg-[#3A2F25] disabled:opacity-60">
              {state === 'busy' ? '…' : 'Yes, allow sharing'}
            </button>
            <p className="text-[13px] text-[#5C5046]">If you do not want this, just close this page. Nothing will be shared.</p>
          </section>
        )}

        {state === 'done' && (
          <section className="flex flex-col items-start gap-4 rounded-[28px] border border-[#B9DFA8] bg-[#EEF8E8] p-7 sm:p-9" data-testid="consent-done">
            <ShieldCheck className="h-12 w-12 text-[#146C45]" aria-hidden />
            <h1 className="al-serif text-[38px] leading-tight text-[#1C1712]">Thank you. Sharing is on.</h1>
            <p className="text-[16px] leading-relaxed text-[#1C1712]">{info?.display_name || 'Your child'} can now share their agents. Every shared agent is still checked by a person before anyone else sees it.</p>
            {weekly && <p className="text-[15px] text-[#1C1712]">Your first weekly summary comes on Sunday evening.</p>}
          </section>
        )}
      </main>
    </div>
  );
}
