import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { ArrowLeft, BookOpen, Presentation, Printer } from 'lucide-react';
import { MISSIONS, UNITS, conceptOf } from '@/lib/agentkit';
import { RequireAuth } from '@/components/auth/RequireAuth';

/** /teach/lessons: units, lesson plans, slides and the Unplugged Kit (phase 4 part 2). */

const KIT = [
  { kind: 'cards', label: 'Agent Cards' },
  { kind: 'board', label: 'World board' },
  { kind: 'badges', label: 'Role badges' },
  { kind: 'guide', label: 'Teacher guide' },
  { kind: 'answers', label: 'All answer keys' },
];

function Lessons() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-2">
        <Link href="/teach" className="inline-flex items-center gap-1 text-sm font-semibold text-link">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Your classes
        </Link>
        <h1 className="text-3xl font-extrabold text-heading">Lessons and printables</h1>
        <p className="max-w-2xl text-body">Every mission has a 40-minute lesson plan, slides for the projector, a workbook page and an answer key. Each unit has an Unplugged Kit for classes with few devices.</p>
      </header>
      {UNITS.map((u) => (
        <section key={u.id} className="flex flex-col gap-4" aria-labelledby={`u-${u.id}`}>
          <div className="flex flex-col gap-1">
            <p className="text-xs font-bold uppercase tracking-wide text-muted">
              {u.band} · {u.grades} · {u.missions.length} lessons
            </p>
            <h2 id={`u-${u.id}`} className="text-2xl font-extrabold text-heading">
              {u.title.en}
            </h2>
            <p className="max-w-3xl text-sm text-body">{u.overview}</p>
          </div>
          <div className="flex flex-wrap gap-2" aria-label={`${u.title.en} Unplugged Kit`}>
            <span className="self-center text-sm font-bold text-heading">Unplugged Kit:</span>
            {KIT.map((k) => (
              <Link key={k.kind} href={`/teach/print/${k.kind}?u=${u.id}`} className="inline-flex items-center gap-1 rounded-xl border border-line bg-card px-3 py-1.5 text-sm font-semibold text-heading hover:bg-surface-hover">
                <Printer className="h-3.5 w-3.5" aria-hidden /> {k.label}
              </Link>
            ))}
          </div>
          <ol className="grid gap-3 md:grid-cols-2">
            {u.missions.map((id, i) => {
              const m = MISSIONS.find((x) => x.id === id)!;
              return (
                <li key={id} className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-4">
                  <div className="flex items-center gap-2">
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-heading text-sm font-extrabold text-card">{i + 1}</span>
                    <h3 className="font-extrabold text-heading">{m.title}</h3>
                    <span className="ml-auto rounded-full bg-secondary-soft px-2 py-0.5 text-xs font-bold text-heading">{conceptOf(m)}</span>
                  </div>
                  <p className="text-sm text-body">{m.pitch}</p>
                  <div className="flex flex-wrap gap-3 text-sm font-semibold">
                    <Link href={`/teach/lessons/${id}`} className="inline-flex items-center gap-1 text-link">
                      <BookOpen className="h-4 w-4" aria-hidden /> Lesson plan
                    </Link>
                    <Link href={`/teach/slides/${id}`} className="inline-flex items-center gap-1 text-link">
                      <Presentation className="h-4 w-4" aria-hidden /> Slides
                    </Link>
                    <Link href={`/teach/print/workbook?m=${id}`} className="inline-flex items-center gap-1 text-link">
                      <Printer className="h-4 w-4" aria-hidden /> Workbook
                    </Link>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      <section className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-4">
        <h2 className="font-extrabold text-heading">Placement test</h2>
        <p className="text-sm text-body">12 picture questions (about 10 minutes) suggest a band and a first mission for each child. In a class, results show on your Students page.</p>
        <Link href="/playground/placement" className="self-start font-bold text-link">
          Open the placement test →
        </Link>
      </section>
    </div>
  );
}

export default function LessonsPage() {
  return (
    <>
      <Head>
        <title>Lessons and printables | Agent Playground for Teachers | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <RequireAuth>
        <Lessons />
      </RequireAuth>
    </>
  );
}
