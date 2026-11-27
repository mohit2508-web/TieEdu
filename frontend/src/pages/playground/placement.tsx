import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { MISSIONS, PLACEMENT, scorePlacement, type PlacementResult } from '@/lib/agentkit';
import { readClassSession, reportPlacement } from '@/lib/classroom/api';
import { Tiko } from '@/components/playground/Tiko';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/**
 * /playground/placement: 12 picture questions that suggest a band and a first
 * mission (AGENTIC_PLAYGROUND_PLAN.md §4.1, phase 4 part 2). No marks are
 * shown per question; children in a class send their answers to the server,
 * which scores them for the teacher.
 */

const T = {
  en: {
    title: 'Where should I start?',
    intro: '12 quick questions. There is no time limit, and it is fine not to know. Just pick what you think.',
    go: 'Start',
    q: (n: number, of: number) => `Question ${n} of ${of}`,
    back: 'Back',
    result: 'Your starting point',
    bands: { explorer: 'Explorer', builder: 'Builder', maker: 'Maker' } as Record<string, string>,
    bandText: {
      explorer: 'You will teach Tiko to help at home: events, steps, if/otherwise and safety.',
      builder: 'You are ready for tools, privacy and knowing when to call a grown-up.',
      maker: 'You already think like an agent builder. Start with the Builder missions; Maker missions with a real AI brain are coming soon.',
    } as Record<string, string>,
    got: (n: number) => `You got ${n} of 12.`,
    startHere: 'Start here',
    sent: 'Your teacher can see this.',
    again: 'Take it again',
    language: 'हिंदी',
  },
  hi: {
    title: 'मुझे कहाँ से शुरू करना चाहिए?',
    intro: '12 छोटे सवाल। कोई समय सीमा नहीं है, और न पता हो तो भी ठीक है। जो सही लगे वह चुनो।',
    go: 'शुरू करो',
    q: (n: number, of: number) => `सवाल ${n} / ${of}`,
    back: 'पीछे',
    result: 'तुम्हारी शुरुआत',
    bands: { explorer: 'एक्सप्लोरर', builder: 'बिल्डर', maker: 'मेकर' } as Record<string, string>,
    bandText: {
      explorer: 'तुम टिको को घर पर मदद करना सिखाओगे: घटनाएँ, कदम, अगर/नहीं तो, और सुरक्षा।',
      builder: 'तुम टूल, निजता और बड़ों को कब बुलाना है, यह सीखने के लिए तैयार हो।',
      maker: 'तुम पहले से एजेंट बनाने वाले की तरह सोचते हो। बिल्डर मिशन से शुरू करो; असली AI दिमाग वाले मेकर मिशन जल्द आ रहे हैं।',
    } as Record<string, string>,
    got: (n: number) => `तुम्हारे 12 में से ${n} सही हैं।`,
    startHere: 'यहाँ से शुरू करो',
    sent: 'तुम्हारे टीचर इसे देख सकते हैं।',
    again: 'फिर से करो',
    language: 'English',
  },
};

export default function Placement() {
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [at, setAt] = useState(-1);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [sent, setSent] = useState(false);
  useEffect(() => setLang(readLang()), []);

  const pick = (i: number) => {
    const q = PLACEMENT[at];
    const next = { ...answers, [q.id]: i };
    setAnswers(next);
    if (at < PLACEMENT.length - 1) return setAt(at + 1);
    const r = scorePlacement(next);
    setResult(r);
    if (r && readClassSession())
      reportPlacement(next)
        .then(() => setSent(true))
        .catch(() => {});
  };

  const q = at >= 0 ? PLACEMENT[at] : null;
  const start = result ? MISSIONS.find((m) => m.id === result.start) : undefined;
  return (
    <>
      <Head>
        <title>Placement test | Agent Playground | TiEEdu</title>
        <meta name="description" content="Twelve picture questions that suggest where a child should start in the TiEEdu Agent Playground." />
      </Head>
      <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-6 px-4 py-8 text-center">
        <div className="flex w-full items-center justify-between">
          <Link href="/playground" className="inline-flex items-center gap-1 text-sm font-semibold text-link">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Playground
          </Link>
          <button
            type="button"
            onClick={() => {
              const l: Lang = lang === 'en' ? 'hi' : 'en';
              setLang(l);
              saveLang(l);
            }}
            className="rounded-full border border-line px-3 py-1 text-xs font-bold text-heading"
          >
            {t.language}
          </button>
        </div>

        {at === -1 && (
          <>
            <Tiko size={150} mood="idle" tool="none" title="Tiko" />
            <h1 className="text-3xl font-extrabold text-heading">{t.title}</h1>
            <p className="max-w-xl text-lg text-body">{t.intro}</p>
            <button type="button" onClick={() => setAt(0)} className="rounded-2xl bg-signal px-8 py-3 text-lg font-extrabold text-on-primary shadow-[0_3px_0_rgb(var(--rgb-signal-hover))]">
              {t.go} →
            </button>
          </>
        )}

        {q && !result && (
          <div className="flex w-full flex-col items-center gap-5">
            <div className="h-2 w-full max-w-md overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={PLACEMENT.length} aria-valuenow={at}>
              <div className="h-full bg-signal transition-all" style={{ width: `${(at / PLACEMENT.length) * 100}%` }} />
            </div>
            <p className="text-sm font-bold uppercase tracking-wide text-muted">{t.q(at + 1, PLACEMENT.length)}</p>
            <span className="text-6xl" aria-hidden>
              {q.emoji}
            </span>
            <h1 className="max-w-2xl text-2xl font-extrabold text-heading sm:text-3xl">{q.q[lang]}</h1>
            <div className="flex w-full max-w-xl flex-col gap-3">
              {q.options.map((o, i) => (
                <button key={i} type="button" onClick={() => pick(i)} className={cn('rounded-2xl border-2 bg-card px-5 py-4 text-left text-lg font-bold text-heading transition hover:-translate-y-0.5 hover:border-signal', answers[q.id] === i ? 'border-signal' : 'border-line')}>
                  {String.fromCharCode(65 + i)}. {o[lang]}
                </button>
              ))}
            </div>
            {at > 0 && (
              <button type="button" onClick={() => setAt(at - 1)} className="inline-flex items-center gap-1 font-semibold text-link">
                <ArrowLeft className="h-4 w-4" aria-hidden /> {t.back}
              </button>
            )}
          </div>
        )}

        {result && (
          <div className="flex flex-col items-center gap-4" role="status">
            <Tiko size={150} mood="win" tool="none" title="Tiko" />
            <p className="text-sm font-bold uppercase tracking-wide text-muted">{t.result}</p>
            <h1 className="text-4xl font-extrabold text-heading">{t.bands[result.band]}</h1>
            <p className="max-w-xl text-lg text-body">{t.bandText[result.band]}</p>
            <p className="text-muted">{t.got(result.scores.explorer + result.scores.builder + result.scores.maker)}</p>
            {start && (
              <Link href={`/playground/m/${start.id}`} className="rounded-2xl bg-signal px-8 py-3 text-lg font-extrabold text-on-primary shadow-[0_3px_0_rgb(var(--rgb-signal-hover))]">
                {t.startHere}: {lang === 'hi' && start.hi ? start.hi.title : start.title} →
              </Link>
            )}
            {sent && <p className="text-sm text-muted">✓ {t.sent}</p>}
            <button
              type="button"
              onClick={() => {
                setAnswers({});
                setResult(null);
                setSent(false);
                setAt(0);
              }}
              className="font-semibold text-link"
            >
              {t.again}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
