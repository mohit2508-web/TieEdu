import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';
import { AiqShell, aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow } from '@/components/aiq/AiqUi';
import { AiqApiError, ShownQuestion, aiqPractice, aiqScorePractice } from '@/lib/aiqApi';

type Item = ShownQuestion & { order: number[] };
type Result = { id: string; choice: number | null; correct: boolean; correct_index: number; explanation: string };

export default function AiqPractice() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [items, setItems] = useState<Item[] | null>(null);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [results, setResults] = useState<{ correct: number; total: number; results: Result[] } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => {
    setItems(null);
    setResults(null);
    setError('');
    aiqPractice()
      .then((p) => { setItems(p.items); setAnswers(p.items.map(() => null)); })
      .catch((e) => {
        if (e instanceof AiqApiError && e.code === 'not_registered') router.replace('/aiq/register');
        else setError(e instanceof Error ? e.message : 'Could not load the practice test.');
      });
  };

  useEffect(() => {
    if (loading) return;
    if (!user) { router.replace(`/login?next=${encodeURIComponent('/aiq/practice')}`); return; }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading]);

  const check = async () => {
    if (!items) return;
    setBusy(true);
    try {
      setResults(await aiqScorePractice(items.map((it, i) => ({ id: it.id, order: it.order, choice: answers[i] }))));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not check your answers.');
    } finally {
      setBusy(false);
    }
  };

  const byId = new Map((results?.results || []).map((r) => [r.id, r]));

  return (
    <>
      <Head>
        <title>Practice test — AIQ India 2027 | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AiqShell>
        <div className="mx-auto max-w-3xl px-4 pb-20 pt-10 sm:px-6">
          <Link href="/aiq/dashboard" className="text-sm font-semibold text-[#5B6B7F] hover:text-[#021C29]">← My AIQ dashboard</Link>
          <p className={`${aiqEyebrow} mt-6`}>Free practice</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold">AIQ practice test</h1>
          <p className="mt-2 text-[#40566D]">10 questions like the real test. No timer, no limit: take it as often as you like.</p>

          {results && (
            <div className={`${aiqCard} mt-6 p-6`} role="status">
              <p className="font-display text-5xl font-extrabold text-[#305EFF]">{results.correct}<span className="text-2xl text-[#5B6B7F]"> / {results.total}</span></p>
              <p className="mt-1 text-[#40566D]">That&apos;s an AIQ of about <b className="text-[#021C29]">{Math.round((results.correct / Math.max(1, results.total)) * 200)}</b> out of 200. Read the explanations below, then try a fresh set.</p>
              <button type="button" onClick={load} className={`${aiqBtn} mt-4`}>Try another set</button>
            </div>
          )}

          {error && <p role="alert" className="mt-6 text-[#C2410C]">{error}</p>}
          {!items && !error && <div className={`${aiqCard} mt-6 h-72 animate-pulse`} />}

          {items && (
            <ol className="mt-6 space-y-4">
              {items.map((q, qi) => {
                const r = byId.get(q.id);
                return (
                  <li key={q.id} className={`${aiqCard} p-5`}>
                    <p className="text-sm font-semibold text-[#5B6B7F]">Question {qi + 1}</p>
                    <h2 className="mt-1 font-display text-lg font-extrabold">{q.text}</h2>
                    {q.image_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={q.image_url} alt="" className="mt-3 max-h-60 rounded-xl" />
                    )}
                    <div className="mt-3 grid gap-2">
                      {q.options.map((o, i) => {
                        const picked = answers[qi] === i;
                        const tone = r
                          ? i === r.correct_index ? 'border-[#059669] bg-[#059669]/10' : picked ? 'border-[#305EFF] bg-[#305EFF]/10' : 'border-[#EDF1F6] opacity-70'
                          : picked ? 'border-[#305EFF] bg-[#305EFF]/10' : 'border-[#D7DEE8] hover:border-[#94A3B8]';
                        return (
                          <button key={i} type="button" disabled={!!r} onClick={() => setAnswers((a) => a.map((x, k) => (k === qi ? i : x)))} className={`min-h-[48px] rounded-xl border-2 px-4 py-2 text-left transition ${tone}`}>
                            <span className="mr-2 font-bold text-[#5B6B7F]">{String.fromCharCode(65 + i)}.</span>{o}
                          </button>
                        );
                      })}
                    </div>
                    {r && r.explanation && <p className="mt-3 text-sm text-[#40566D]"><b className={r.correct ? 'text-[#047857]' : 'text-[#C2410C]'}>{r.correct ? 'Correct.' : 'Not quite.'}</b> {r.explanation}</p>}
                  </li>
                );
              })}
            </ol>
          )}

          {items && !results && (
            <button type="button" onClick={check} disabled={busy} className={`${aiqBtn} mt-6 w-full`}>{busy ? 'Checking…' : 'Check my answers'}</button>
          )}
          {results && <Link href="/aiq/dashboard" className={`${aiqBtnGhost} mt-6`}>Back to my dashboard</Link>}
        </div>
      </AiqShell>
    </>
  );
}
