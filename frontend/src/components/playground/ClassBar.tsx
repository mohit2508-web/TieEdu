import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Hand, LogOut, Radio, Star } from 'lucide-react';
import { getMission } from '@/lib/agentkit';
import { classHome, onClassSession, readClassSession, saveClassSession, type ClassHome, type ClassSession } from '@/lib/classroom/api';
import type { Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/** Class mode on the playground (phase 4): who is signed in, the teacher's work, live mode. */

const T = {
  en: {
    hi: (n: string) => `Hi ${n}!`,
    leave: 'Not you? Sign out',
    fromTeacher: 'From your teacher',
    due: (d: string) => `by ${d}`,
    live: 'Your teacher opened a mission',
    go: 'Go',
    paused: 'Eyes on your teacher',
    pausedSub: 'Your teacher paused all screens. Your blocks are safe.',
    join: 'Joining a class?',
    joinCta: 'Use your class code',
    placement: 'Not sure where to start? Take the quiz',
  },
  hi: {
    hi: (n: string) => `नमस्ते ${n}!`,
    leave: 'आप नहीं? साइन आउट करें',
    fromTeacher: 'आपके टीचर की ओर से',
    due: (d: string) => `${d} तक`,
    live: 'आपके टीचर ने एक मिशन खोला है',
    go: 'चलो',
    paused: 'टीचर की तरफ़ देखें',
    pausedSub: 'टीचर ने सभी स्क्रीन रोक दी हैं। आपके ब्लॉक सुरक्षित हैं।',
    join: 'क्लास में जुड़ना है?',
    joinCta: 'क्लास कोड डालें',
    placement: 'कहाँ से शुरू करें? क्विज़ दो',
  },
};

const POLL_MS = 5000;

/** The class session and the class's state, polled while the page is visible. */
export function useClassHome(atMission?: string) {
  const [session, setSession] = useState<ClassSession | null>(null);
  const [home, setHome] = useState<ClassHome | null>(null);
  const at = useRef(atMission);
  at.current = atMission;

  useEffect(() => {
    const sync = () => setSession(readClassSession());
    sync();
    return onClassSession(sync);
  }, []);

  useEffect(() => {
    if (!session) {
      setHome(null);
      return;
    }
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      if (document.visibilityState === 'visible') {
        try {
          const h = await classHome(at.current);
          if (live) setHome(h);
        } catch {
          /* offline or signed out: keep the last state; the session clears itself on 401 */
        }
      }
      if (live) timer = setTimeout(tick, POLL_MS);
    };
    void tick();
    const wake = () => document.visibilityState === 'visible' && (clearTimeout(timer), void tick());
    document.addEventListener('visibilitychange', wake);
    return () => {
      live = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [session]);

  return { session, home };
}

/** Full-screen pause from the teacher, and a banner when the teacher opens another mission. */
export function ClassLive({ home, lang, current }: { home: ClassHome | null; lang: Lang; current?: string }) {
  const t = T[lang];
  const live = home?.class.live;
  if (!live) return null;
  if (live.paused)
    return (
      <div role="alertdialog" aria-modal="true" aria-labelledby="cl-paused" className="fixed inset-0 z-[80] grid place-items-center bg-heading p-6 text-center">
        <div className="flex max-w-md flex-col items-center gap-3">
          <Hand className="h-16 w-16 animate-bounce text-signal motion-reduce:animate-none" aria-hidden />
          <h2 id="cl-paused" className="text-3xl font-extrabold !text-card">
            {t.paused}
          </h2>
          <p className="text-lg !text-card">{t.pausedSub}</p>
        </div>
      </div>
    );
  const m = live.mission_id ? getMission(live.mission_id) : undefined;
  if (!m || m.id === current) return null;
  return (
    <div role="status" className="fixed inset-x-3 top-3 z-[70] mx-auto flex max-w-xl items-center gap-3 rounded-2xl border-2 border-signal bg-card p-3 shadow-lg">
      <Radio className="h-6 w-6 shrink-0 text-signal" aria-hidden />
      <p className="min-w-0 flex-1 text-sm font-semibold text-heading">
        {t.live}: <b>{lang === 'hi' && m.hi ? m.hi.title : m.title}</b>
      </p>
      <Link href={`/playground/m/${m.id}`} className="rounded-xl bg-signal px-4 py-2 font-bold text-on-primary">
        {t.go} →
      </Link>
    </div>
  );
}

/** The strip on the playground home: the child's name, the teacher's work, sign out. */
export function ClassStrip({ session, home, lang }: { session: ClassSession | null; home: ClassHome | null; lang: Lang }) {
  const t = T[lang];
  const router = useRouter();
  if (!session)
    return (
      <p className="text-sm text-muted">
        {t.join}{' '}
        <Link href="/playground/join" className="font-bold text-link">
          {t.joinCta} →
        </Link>
        <span className="mx-2" aria-hidden>
          ·
        </span>
        <Link href="/playground/placement" className="font-bold text-link">
          {t.placement} →
        </Link>
      </p>
    );
  const work = home?.class.assignments || [];
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4" aria-label={session.class_name}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-lg font-extrabold text-heading">
          {t.hi(session.name)} <span className="text-sm font-semibold text-muted">· {home?.class.name || session.class_name}</span>
        </p>
        <button
          type="button"
          onClick={() => {
            saveClassSession(null);
            void router.push('/playground/join');
          }}
          className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-heading"
        >
          <LogOut className="h-4 w-4" aria-hidden /> {t.leave}
        </button>
      </div>
      {work.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wide text-muted">{t.fromTeacher}</h2>
          <ul className="flex flex-wrap gap-2">
            {work.map((a) => {
              const m = getMission(a.mission_id);
              if (!m) return null;
              const got = home?.stars[m.id] || 0;
              return (
                <li key={a.mission_id}>
                  <Link href={`/playground/m/${m.id}`} className={cn('flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold text-heading hover:bg-surface-hover', got ? 'border-line' : 'border-signal')}>
                    {lang === 'hi' && m.hi ? m.hi.title : m.title}
                    <span className="flex" aria-label={`${got} stars`}>
                      {[1, 2, 3].map((s) => (
                        <Star key={s} className={cn('h-3.5 w-3.5', s <= got ? 'fill-signal text-signal-hover' : 'text-line')} aria-hidden />
                      ))}
                    </span>
                    {a.due && <span className="text-xs font-normal text-muted">{t.due(a.due)}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
