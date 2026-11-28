import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Footer } from '@/components/layout/Footer';
import { AiqShell, aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow, rememberCampaignParams } from '@/components/aiq/AiqUi';
import { AiqApiError, PublicDaily, aiqCheckPublicDaily, aiqPublicDaily } from '@/lib/aiqApi';

/**
 * A shared daily AI question (AIQ_NEXT_LEVEL_PLAN.md §2.1). Anyone can answer;
 * nothing is stored. Only today's and past questions open.
 */

const TRACK: Record<string, string> = { junior: 'Junior · Class 8–10', senior: 'Senior · Class 11–12', college: 'College' };

export default function AiqSharedQuestion() {
  const router = useRouter();
  const day = typeof router.query.day === 'string' ? router.query.day : '';
  const track = typeof router.query.t === 'string' ? router.query.t : 'college';
  const [q, setQ] = useState<PublicDaily | null>(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const [res, setRes] = useState<{ correct: boolean; correct_index: number; explanation: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!router.isReady) return;
    rememberCampaignParams(router.query);
    if (!day) return;
    aiqPublicDaily(day, track).then(setQ).catch((e) => setError(e instanceof AiqApiError ? e.message : 'Could not load this question.'));
  }, [router.isReady, router.query, day, track]);

  const pick = async (i: number) => {
    if (res || busy) return;
    setPicked(i);
    setBusy(true);
    try { setRes(await aiqCheckPublicDaily(day, track, i)); } catch (e) { setError(e instanceof AiqApiError ? e.message : 'Could not check your answer.'); } finally { setBusy(false); }
  };

  const dateLabel = day ? new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }) : '';

  return (
    <>
      <Head>
        <title>Can you answer this AI question? | AIQ India 2026</title>
        <meta name="description" content="Today's AIQ question. One tap to answer, then find your real AIQ on Sunday 20 December. Free national AI quiz for Class 8 to college." />
        <meta property="og:title" content="Can you answer today's AI question?" />
        <meta property="og:description" content="One tap to answer. Then find your AIQ in India's national AI quiz for students, free, on Sunday 20 December." />
        <meta property="og:image" content="https://tieedu.in/aiq/og-card.png" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:image" content="https://tieedu.in/aiq/og-card.png" />
        <meta name="robots" content="noindex" />
        <meta name="theme-color" content="#0B0D14" />
      </Head>
      <AiqShell>
        <div className="mx-auto max-w-2xl px-4 pb-20 pt-10 sm:px-6">
          <Link href="/aiq" className="text-sm font-semibold text-[#A3A8B8] hover:text-[#F5F3EE]">← AIQ India 2026</Link>
          <p className={`${aiqEyebrow} mt-6`}>AIQ question{dateLabel ? ` · ${dateLabel}` : ''}</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold sm:text-4xl">Can you get this right?</h1>
          {TRACK[track] && <p className="mt-1 text-sm text-[#A3A8B8]">{TRACK[track]} track</p>}

          {error && <p role="alert" className="mt-6 text-[#FFB59A]">{error}</p>}
          {!q && !error && <div className={`${aiqCard} mt-6 h-64 animate-pulse`} />}
          {q && (
            <div className={`${aiqCard} mt-6 p-6`}>
              <h2 className="font-display text-xl font-extrabold">{q.question.text}</h2>
              {q.question.image_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={q.question.image_url} alt="" className="mt-3 max-h-64 rounded-xl" />
              )}
              <div className="mt-4 grid gap-2">
                {q.question.options.map((o, i) => {
                  const tone = !res ? 'border-white/20 hover:border-[#F84109]' : i === res.correct_index ? 'border-[#3CC8B4] bg-[#3CC8B4]/10' : i === picked ? 'border-[#F84109] bg-[#F84109]/10' : 'border-white/10 opacity-70';
                  return (
                    <button key={i} type="button" disabled={!!res || busy} aria-pressed={picked === i} onClick={() => pick(i)} className={`min-h-[48px] rounded-xl border-2 px-4 py-3 text-left transition ${tone}`}>
                      <span className="mr-2 font-bold text-[#A3A8B8]">{String.fromCharCode(65 + i)}.</span>{o}
                    </button>
                  );
                })}
              </div>
              {res && (
                <div role="status" className="mt-4">
                  <p className="text-[#C9CCD6]"><b className={res.correct ? 'text-[#3CC8B4]' : 'text-[#FFB59A]'}>{res.correct ? 'Correct!' : 'Not quite.'}</b> {res.explanation}</p>
                  {q.stats && <p className="mt-2 text-sm font-semibold text-[#F2C14E]">{q.stats.percent_right}% of {q.stats.answered.toLocaleString('en-IN')} students got this right.</p>}
                </div>
              )}
            </div>
          )}

          <div className={`${aiqCard} mt-6 p-6 text-center`}>
            <p className="font-display text-2xl font-extrabold">What&apos;s your <span className="text-[#F84109]">AIQ</span>?</p>
            <p className="mt-2 text-[#C9CCD6]">A new question like this every day, a free practice test, and the national AI quiz on Sunday 20 December. 25 minutes, free, Class 8 to college.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link href="/aiq/register" className={aiqBtn}>Register free</Link>
              <Link href="/aiq" className={aiqBtnGhost}>About AIQ</Link>
            </div>
          </div>
        </div>
      </AiqShell>
      <Footer />
    </>
  );
}
