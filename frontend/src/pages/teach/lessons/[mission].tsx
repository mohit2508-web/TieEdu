import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowLeft, Presentation, Printer } from 'lucide-react';
import { lessonFor } from '@/lib/agentkit';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { AnswerKey } from '@/components/teach/AnswerKey';

/** /teach/lessons/[mission]: one 40-minute lesson plan (phase 4 part 2). */
function LessonPlan({ id }: { id: string }) {
  const l = lessonFor(id);
  if (!l)
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <p className="text-heading">
          This lesson does not exist.{' '}
          <Link href="/teach/lessons" className="font-bold text-link">
            See all lessons
          </Link>
        </p>
      </div>
    );
  const { mission: m, unit: u } = l;
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      <Head>
        <title>{`${m.title} lesson plan | TiEEdu`}</title>
      </Head>
      <header className="flex flex-col gap-2">
        <Link href="/teach/lessons" className="inline-flex items-center gap-1 text-sm font-semibold text-link">
          <ArrowLeft className="h-4 w-4" aria-hidden /> All lessons
        </Link>
        <p className="text-xs font-bold uppercase tracking-wide text-muted">
          {u.title.en} · Lesson {l.number} of {u.missions.length} · {u.grades}
        </p>
        <h1 className="text-3xl font-extrabold text-heading">{m.title}</h1>
        <p className="text-body">
          <b>New idea: {l.concept}.</b> {l.notes.bigIdea}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Link href={`/teach/slides/${id}`} className="inline-flex items-center gap-1 rounded-xl bg-heading px-4 py-2 font-bold text-card">
            <Presentation className="h-4 w-4" aria-hidden /> Present slides
          </Link>
          {[
            ['lesson', 'Print lesson plan'],
            ['workbook', 'Print workbook page'],
            ['exit', 'Print exit tickets'],
          ].map(([k, label]) => (
            <Link key={k} href={`/teach/print/${k}?m=${id}`} className="inline-flex items-center gap-1 rounded-xl border border-line px-4 py-2 font-semibold text-heading hover:bg-surface-hover">
              <Printer className="h-4 w-4" aria-hidden /> {label}
            </Link>
          ))}
        </div>
      </header>

      <section className="grid gap-3 rounded-2xl border border-line bg-card p-4 sm:grid-cols-2" aria-label="At a glance">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wide text-muted">Goal</h2>
          <ul className="list-disc pl-5 text-sm text-heading">
            {l.goals.map((g) => (
              <li key={g.en}>{g.en}</li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wide text-muted">Safety</h2>
          <ul className="list-disc pl-5 text-sm text-heading">
            {l.safety.length ? l.safety.map((s) => <li key={s.en}>{s.en}</li>) : <li>No safety rule in this mission.</li>}
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wide text-muted">Words to know</h2>
          <p className="text-sm text-heading">{l.notes.vocabulary.join(', ')}</p>
        </div>
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wide text-muted">You need</h2>
          <ul className="list-disc pl-5 text-sm text-heading">
            {l.materials.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="lp-plan">
        <h2 id="lp-plan" className="text-xl font-extrabold text-heading">
          The 40 minutes
        </h2>
        <ol className="flex flex-col gap-3">
          {l.sections.map((s) => (
            <li key={s.title} className="grid gap-2 rounded-2xl border border-line bg-card p-4 sm:grid-cols-[96px_1fr]">
              <span className="font-mono text-sm font-bold text-muted">{s.minutes} min</span>
              <div>
                <h3 className="font-bold text-heading">{s.title}</h3>
                <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-sm text-body">
                  {s.teacher.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-4" aria-labelledby="lp-key">
        <h2 id="lp-key" className="text-xl font-extrabold text-heading">
          Answer key
        </h2>
        <p className="text-sm text-muted">One solution that earns three stars. Children may find others; any agent that meets the goal safely is right.</p>
        <AnswerKey lines={l.answerKey} />
      </section>

      <section className="flex flex-col gap-1" aria-labelledby="lp-more">
        <h2 id="lp-more" className="text-xl font-extrabold text-heading">
          For fast finishers
        </h2>
        <ul className="list-disc pl-5 text-sm text-body">
          {l.extension.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function LessonPage() {
  const router = useRouter();
  const id = typeof router.query.mission === 'string' ? router.query.mission : '';
  return (
    <>
      <Head>
        <title>Lesson plan | Agent Playground for Teachers | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <RequireAuth>{id ? <LessonPlan id={id} /> : null}</RequireAuth>
    </>
  );
}
