import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';
import { AiqShell, BadgeChip, aiqBtn, aiqBtnGhost, aiqCard, aiqEyebrow } from '@/components/aiq/AiqUi';
import { ShareAndCertificate } from '@/components/aiq/ShareAndCertificate';
import { BADGE_LABEL, ResultView, TOPIC_LABEL, aiqResult } from '@/lib/aiqApi';
import { bandById, bandOf } from '@/lib/aiqScale';
import { AiqScale } from '@/components/aiq/AiqScale';
import { LearnNext, PublicSwitch, Reveal, TopicsVsIndia } from '@/components/aiq/AiqResultParts';

export default function AiqResult() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [r, setR] = useState<ResultView | null>(null);
  const [error, setError] = useState('');
  const [reveal, setReveal] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) { router.replace(`/login?next=${encodeURIComponent('/aiq/result')}`); return; }
    aiqResult()
      .then((x) => {
        setR(x);
        // The reveal plays once per result on this device (§4.1).
        try {
          const key = `aiq_revealed_${x.score}_${x.rank_national ?? ''}`;
          if (!localStorage.getItem(key)) { setReveal(true); localStorage.setItem(key, '1'); }
        } catch { /* private mode: no reveal */ }
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load your result.'));
  }, [user, loading, router]);

  if (error) {
    return (
      <AiqShell>
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          <p className="text-lg text-[#C9CCD6]">{error}</p>
          <Link href="/aiq/dashboard" className={`${aiqBtnGhost} mt-6`}>Back to my dashboard</Link>
        </div>
      </AiqShell>
    );
  }
  if (!r) return <AiqShell><div className="mx-auto max-w-4xl px-4 py-16"><div className={`${aiqCard} h-80 animate-pulse`} /></div></AiqShell>;

  const top = r.percentile !== null ? Math.max(0.1, Math.round((100 - r.percentile) * 10) / 10) : null;
  const band = bandById(r.band) || bandOf(r.score);
  const share = `I'm an ${band.name}! My AIQ is ${r.score}/200${r.rank_national ? `, national rank #${r.rank_national}` : ''} in AIQ India 2026! What's your AIQ? https://tieedu.in/aiq`;
  const ring = 2 * Math.PI * 88;
  const badges = [r.award === 'champion' || r.award?.startsWith('runner') ? 'champion' : r.award === 'finalist' ? 'finalist' : null, r.badge].filter(Boolean) as string[];

  return (
    <>
      <Head>
        <title>My AIQ report — AIQ India 2026 | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AiqShell>
        {reveal && <Reveal r={r} onDone={() => setReveal(false)} />}
        <div className="mx-auto max-w-4xl px-4 pb-20 pt-10 sm:px-6">
          <Link href="/aiq/dashboard" className="text-sm font-semibold text-[#A3A8B8] hover:text-[#F5F3EE]">← My AIQ dashboard</Link>
          <div className={`${aiqCard} mt-6 grid items-center gap-6 p-6 sm:grid-cols-[auto_1fr] sm:p-8`}>
            <div className="relative mx-auto h-48 w-48">
              <svg viewBox="0 0 200 200" className="h-48 w-48 -rotate-90" aria-hidden="true">
                <circle cx="100" cy="100" r="88" fill="none" stroke="rgba(245,243,238,0.1)" strokeWidth="14" />
                <circle cx="100" cy="100" r="88" fill="none" stroke="#F84109" strokeWidth="14" strokeLinecap="round" strokeDasharray={`${(r.score / r.max_score) * ring} ${ring}`} />
              </svg>
              <div className="absolute inset-0 grid place-items-center text-center">
                <div><p className="font-display text-6xl font-extrabold leading-none">{r.score}</p><p className="mt-1 text-sm text-[#A3A8B8]">AIQ out of {r.max_score}</p></div>
              </div>
            </div>
            <div>
              <p className={aiqEyebrow}>AIQ India 2026 · your report</p>
              <h1 className="mt-2 font-display text-3xl font-extrabold">{r.name}</h1>
              <p className="text-[#A3A8B8]">{r.institution} · {r.state}</p>
              <p className="mt-3 inline-flex items-center gap-2 rounded-full border-2 px-4 py-1.5 font-display text-lg font-extrabold" style={{ borderColor: band.color, color: band.color }}>
                You&apos;re an {band.name}
              </p>
              <p className="mt-1 text-sm text-[#C9CCD6]">{band.line}.</p>
              {r.state_beat !== null && r.state_beat !== undefined && (
                <p className="mt-2 text-sm text-[#C9CCD6]">You did better than <b className="text-[#F5F3EE]">{r.state_beat}%</b> of students in {r.state}.</p>
              )}
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                {[['India', r.rank_national], [r.state, r.rank_state], ['Institution', r.rank_institution]].map(([l, v]) => (
                  <div key={String(l)} className="rounded-xl bg-white/5 px-2 py-3">
                    <dt className="truncate text-xs uppercase tracking-wider text-[#A3A8B8]">{l}</dt>
                    <dd className="font-display text-2xl font-extrabold">{v ? `#${Number(v).toLocaleString('en-IN')}` : '—'}</dd>
                  </div>
                ))}
              </dl>
              {top !== null && <p className="mt-3 text-[#C9CCD6]">You are in the <b className="text-[#F5F3EE]">top {top}%</b> of your track. {r.correct} of {r.total} right.</p>}
              <div className="mt-3 flex flex-wrap gap-2">{badges.map((b) => <BadgeChip key={b} id={b} label={BADGE_LABEL[b] || b} />)}</div>
              <div className="mt-5 flex flex-wrap gap-3">
                <a href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer" className={aiqBtn}>Share my AIQ</a>
                <a href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent('https://tieedu.in/aiq')}`} target="_blank" rel="noopener noreferrer" className={aiqBtnGhost}>Post on LinkedIn</a>
              </div>
            </div>
          </div>

          <div className={`${aiqCard} mt-4 p-6`}>
            <h2 className="font-display text-xl font-extrabold">Where you are on the AIQ Scale</h2>
            <div className="mt-5"><AiqScale score={r.score} max={r.max_score} /></div>
          </div>
          <ShareAndCertificate result={r} />

          <TopicsVsIndia r={r} />
          <LearnNext r={r} />
          <PublicSwitch r={r} onChange={(v) => setR({ ...r, result_public: v })} />

          <h2 className="mt-10 font-display text-2xl font-extrabold">Question by question</h2>
          <ol className="mt-4 space-y-3">
            {r.review.map((q, i) => (
              <li key={q.id} className={`${aiqCard} p-5`}>
                <p className="text-sm font-semibold"><span className={q.correct ? 'text-[#3CC8B4]' : 'text-[#FFB59A]'}>{q.correct ? 'Right' : q.choice === null ? 'Skipped' : 'Wrong'}</span><span className="text-[#A3A8B8]"> · Question {i + 1}</span></p>
                <h3 className="mt-1 font-semibold">{q.text}</h3>
                <ul className="mt-2 space-y-1 text-sm">
                  {q.options.map((o, k) => (
                    <li key={k} className={k === q.correct_index ? 'font-semibold text-[#9EE8DD]' : k === q.choice ? 'text-[#FFB59A] line-through' : 'text-[#A3A8B8]'}>
                      {String.fromCharCode(65 + k)}. {o}
                    </li>
                  ))}
                </ul>
                {q.explanation && <p className="mt-2 text-sm text-[#C9CCD6]">{q.explanation}</p>}
              </li>
            ))}
          </ol>
        </div>
      </AiqShell>
    </>
  );
}
