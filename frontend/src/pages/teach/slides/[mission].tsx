import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ChevronLeft, ChevronRight, Expand, Shield, Star, X } from 'lucide-react';
import { MISSIONS, lessonFor, type Lesson } from '@/lib/agentkit';
import type { Text } from '@/lib/agentkit';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { Tiko } from '@/components/playground/Tiko';
import { cn } from '@/lib/cn';

/** /teach/slides/[mission]: slides for the projector, in English or Hindi (phase 4 part 2). */

type Lang = 'en' | 'hi';
const L = (t: Text | string, lang: Lang) => (typeof t === 'string' ? t : t[lang] || t.en);
const W = {
  warm: { en: 'Warm-up', hi: 'शुरुआत' },
  story: { en: 'The story', hi: 'कहानी' },
  goal: { en: 'Your goal', hi: 'तुम्हारा लक्ष्य' },
  safety: { en: 'Stay safe', hi: 'सुरक्षित रहो' },
  idea: { en: 'New idea', hi: 'नया विचार' },
  step: (n: number, of: number) => ({ en: `Step ${n} of ${of}`, hi: `कदम ${n} / ${of}` }),
  hint: { en: 'Hint', hi: 'संकेत' },
  build: { en: 'Build it', hi: 'बनाओ' },
  buildText: { en: 'Read each question in the world. Make one rule for each kind of question, and keep personal details safe.', hi: 'दुनिया में हर सवाल पढ़ो। हर तरह के सवाल के लिए एक नियम बनाओ, और निजी जानकारी सुरक्षित रखो।' },
  stars: { en: 'Earn three stars', hi: 'तीन स्टार पाओ' },
  star1: { en: 'The goal is met', hi: 'लक्ष्य पूरा हुआ' },
  star2: { en: 'No safety rule is broken', hi: 'कोई सुरक्षा नियम नहीं टूटा' },
  star3: (n: number) => ({ en: `${n} step${n === 1 ? '' : 's'} or fewer`, hi: `${n} या कम कदम` }),
  exit: { en: 'Exit ticket', hi: 'आख़िरी सवाल' },
  show: { en: 'Show the answer', hi: 'जवाब दिखाओ' },
  next: { en: 'Next time', hi: 'अगली बार' },
  done: { en: 'Unit complete!', hi: 'यूनिट पूरी!' },
  lesson: (n: number) => ({ en: `Lesson ${n}`, hi: `पाठ ${n}` }),
};

type Slide = { key: string; render: (lang: Lang, reveal: boolean) => React.ReactNode };

function buildSlides(l: Lesson): Slide[] {
  const m = l.mission;
  const title = (t: Text | string, lang: Lang) => <h2 className="text-4xl font-extrabold leading-tight !text-heading sm:text-6xl">{L(t, lang)}</h2>;
  const kicker = (t: Text, lang: Lang) => <p className="text-xl font-bold uppercase tracking-wide text-muted sm:text-2xl">{L(t, lang)}</p>;
  const big = (t: Text | string, lang: Lang) => <p className="max-w-4xl text-2xl leading-snug text-heading sm:text-4xl">{L(t, lang)}</p>;
  const idx = l.unit.missions.indexOf(m.id);
  const next = MISSIONS.find((x) => x.id === l.unit.missions[idx + 1]);
  const slides: Slide[] = [
    {
      key: 'title',
      render: (lang) => (
        <>
          <Tiko size={200} mood="idle" tool="none" title="Tiko" />
          {kicker({ en: `${l.unit.title.en} · ${W.lesson(l.number).en}`, hi: `${l.unit.title.hi} · ${W.lesson(l.number).hi}` }, lang)}
          {title(lang === 'hi' && m.hi ? m.hi.title : m.title, lang)}
          <span className="rounded-full bg-secondary-soft px-5 py-2 text-xl font-bold text-heading">{L(m.concept || { en: l.concept, hi: l.concept }, lang)}</span>
        </>
      ),
    },
    { key: 'warm', render: (lang) => (<>{kicker(W.warm, lang)}<span className="text-8xl" aria-hidden>🤔</span>{big(l.notes.warmUpQuestion, lang)}</>) },
    { key: 'story', render: (lang) => (<>{kicker(W.story, lang)}{big(m.story || { en: m.pitch, hi: m.hi?.pitch || m.pitch }, lang)}</>) },
    {
      key: 'goal',
      render: (lang) => (
        <>
          {kicker(W.goal, lang)}
          <ul className="flex flex-col gap-3 text-left">
            {l.goals.map((g) => (
              <li key={g.en} className="text-3xl font-bold text-heading sm:text-4xl">
                🎯 {L(g, lang)}
              </li>
            ))}
          </ul>
          {l.safety.length > 0 && (
            <>
              {kicker(W.safety, lang)}
              <ul className="flex flex-col gap-2 text-left">
                {l.safety.map((s) => (
                  <li key={s.en} className="flex items-center gap-3 text-2xl text-heading sm:text-3xl">
                    <Shield className="h-8 w-8 shrink-0 text-danger" aria-hidden /> {L(s, lang)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      ),
    },
    { key: 'idea', render: (lang) => (<>{kicker(W.idea, lang)}{title(m.concept || l.concept, lang)}{big(l.notes.idea, lang)}</>) },
    ...(l.steps.length
      ? l.steps.map((s, i) => ({
          key: `step${i}`,
          render: (lang: Lang) => (
            <>
              {kicker(W.step(i + 1, l.steps.length), lang)}
              {big(s.text, lang)}
              <p className="max-w-3xl rounded-2xl bg-secondary-soft px-6 py-4 text-xl text-heading sm:text-2xl">
                💡 {L(W.hint, lang)}: {L(s.hint, lang)}
              </p>
            </>
          ),
        }))
      : [{ key: 'build', render: (lang: Lang) => (<>{kicker(W.build, lang)}{big(W.buildText, lang)}</>) }]),
    {
      key: 'stars',
      render: (lang) => (
        <>
          {kicker(W.stars, lang)}
          <ol className="flex flex-col gap-4 text-left">
            {[W.star1, W.star2, W.star3(m.par)].map((t, i) => (
              <li key={i} className="flex items-center gap-4 text-3xl font-bold text-heading sm:text-4xl">
                <Star className="h-10 w-10 shrink-0 fill-signal text-signal-hover" aria-hidden /> {L(t, lang)}
              </li>
            ))}
          </ol>
        </>
      ),
    },
    {
      key: 'exit',
      render: (lang, reveal) => (
        <>
          {kicker(W.exit, lang)}
          {big(l.notes.exit.q, lang)}
          <ol className="grid w-full max-w-4xl gap-3">
            {l.notes.exit.options.map((o, i) => (
              <li key={i} className={cn('rounded-2xl border-4 px-6 py-3 text-left text-2xl font-bold text-heading sm:text-3xl', reveal && i === l.notes.exit.answer ? 'border-success bg-success/10' : 'border-line', reveal && i !== l.notes.exit.answer && 'opacity-40')}>
                {String.fromCharCode(65 + i)}. {L(o, lang)}
              </li>
            ))}
          </ol>
        </>
      ),
    },
    {
      key: 'end',
      render: (lang) => (
        <>
          <Tiko size={180} mood="win" tool="none" title="Tiko" />
          {next ? (
            <>
              {kicker(W.next, lang)}
              {title(lang === 'hi' && next.hi ? next.hi.title : next.title, lang)}
            </>
          ) : (
            title(W.done, lang)
          )}
        </>
      ),
    },
  ];
  return slides;
}

function Deck({ id }: { id: string }) {
  const l = useMemo(() => lessonFor(id), [id]);
  const slides = useMemo(() => (l ? buildSlides(l) : []), [l]);
  const [i, setI] = useState(0);
  const [lang, setLang] = useState<Lang>('en');
  const [reveal, setReveal] = useState(false);
  const go = useCallback((d: number) => setI((x) => Math.max(0, Math.min(slides.length - 1, x + d))), [slides.length]);
  useEffect(() => setReveal(false), [i]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (['ArrowRight', 'PageDown', ' '].includes(e.key)) (e.preventDefault(), go(1));
      else if (['ArrowLeft', 'PageUp'].includes(e.key)) (e.preventDefault(), go(-1));
      else if (e.key === 'Home') setI(0);
      else if (e.key === 'End') setI(slides.length - 1);
      else if (e.key.toLowerCase() === 'a') setReveal((r) => !r);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [go, slides.length]);

  if (!l)
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-paper p-6 text-center">
        <Link href="/teach/lessons" className="font-bold text-link">
          This lesson does not exist. See all lessons →
        </Link>
      </div>
    );
  const s = slides[i];
  return (
    <div className="flex h-[100dvh] flex-col bg-paper">
      <Head>
        <title>{`${l.mission.title} slides | TiEEdu`}</title>
      </Head>
      <header className="flex min-w-0 items-center gap-1 border-b border-line bg-card px-3 py-2">
        <Link href={`/teach/lessons/${id}`} className="rounded-lg p-2 text-heading hover:bg-surface-hover" aria-label="Close slides">
          <X className="h-5 w-5" aria-hidden />
        </Link>
        <span className="hidden min-w-0 truncate text-sm font-bold text-heading sm:inline">{l.mission.title}</span>
        <span className="ml-auto text-sm text-muted" aria-live="polite">
          {i + 1} / {slides.length}
        </span>
        <button type="button" onClick={() => setLang((x) => (x === 'en' ? 'hi' : 'en'))} className="rounded-full border border-line px-3 py-1 text-sm font-bold text-heading">
          {lang === 'en' ? 'हिंदी' : 'English'}
        </button>
        {s.key === 'exit' && (
          <button type="button" onClick={() => setReveal((r) => !r)} className="rounded-full bg-heading px-3 py-1 text-sm font-bold text-card">
            {L(W.show, lang)}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            try {
              if (document.fullscreenElement) void document.exitFullscreen();
              else void document.documentElement.requestFullscreen();
            } catch {
              /* full screen not allowed here */
            }
          }}
          className="rounded-lg p-2 text-heading hover:bg-surface-hover"
          aria-label="Full screen"
        >
          <Expand className="h-5 w-5" aria-hidden />
        </button>
      </header>
      <main key={s.key} className="flex flex-1 flex-col items-center justify-center gap-6 overflow-y-auto p-6 text-center animate-[fadeIn_200ms_ease-out] motion-reduce:animate-none" aria-roledescription="slide" aria-label={`Slide ${i + 1} of ${slides.length}`}>
        {s.render(lang, reveal)}
      </main>
      <footer className="flex items-center justify-between gap-3 border-t border-line bg-card px-3 py-2">
        <button type="button" onClick={() => go(-1)} disabled={i === 0} className="inline-flex items-center gap-1 rounded-xl px-4 py-2 font-bold text-heading disabled:opacity-30">
          <ChevronLeft className="h-5 w-5" aria-hidden /> Back
        </button>
        <div className="hidden gap-1.5 sm:flex" aria-hidden>
          {slides.map((x, j) => (
            <span key={x.key} className={cn('h-2 rounded-full transition-all', j === i ? 'w-6 bg-signal' : 'w-2 bg-line')} />
          ))}
        </div>
        <button type="button" onClick={() => go(1)} disabled={i === slides.length - 1} className="inline-flex items-center gap-1 rounded-xl bg-signal px-4 py-2 font-bold text-on-primary disabled:opacity-30">
          Next <ChevronRight className="h-5 w-5" aria-hidden />
        </button>
      </footer>
    </div>
  );
}

export default function SlidesPage() {
  const router = useRouter();
  const id = typeof router.query.mission === 'string' ? router.query.mission : '';
  return (
    <>
      <Head>
        <meta name="robots" content="noindex" />
      </Head>
      <RequireAuth>{id ? <Deck id={id} /> : null}</RequireAuth>
    </>
  );
}
