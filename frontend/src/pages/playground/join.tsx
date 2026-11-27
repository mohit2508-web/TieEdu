import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowLeft, Delete } from 'lucide-react';
import { CODE_LENGTH, PASSWORD_LENGTH, PICTURES, normalizeCode, prettyCode } from '@/lib/agentkit';
import { joinClass, lookupClass, readClassSession } from '@/lib/classroom/api';
import { Tiko } from '@/components/playground/Tiko';
import { readLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/**
 * /playground/join: a child joins their class (phase 4). Class code, then
 * their name, then their three pictures. No email, no phone, no account.
 */

const T = {
  en: {
    title: 'Join your class',
    codeLabel: 'Class code',
    codeHelp: 'Your teacher has it on the board, like ABC-234.',
    next: 'Next',
    whoAreYou: 'Tap your name',
    yourPictures: 'Tap your 3 pictures in order',
    clear: 'Clear',
    back: 'Back',
    welcome: (n: string) => `Welcome, ${n}!`,
    already: (n: string) => `You are signed in as ${n}.`,
    goPlay: 'Go to the playground',
    noKids: 'Your teacher has not added any names yet.',
  },
  hi: {
    title: 'अपनी क्लास से जुड़ें',
    codeLabel: 'क्लास कोड',
    codeHelp: 'आपके टीचर ने बोर्ड पर लिखा है, जैसे ABC-234।',
    next: 'आगे',
    whoAreYou: 'अपना नाम चुनें',
    yourPictures: 'अपनी 3 तस्वीरें क्रम से चुनें',
    clear: 'मिटाएँ',
    back: 'पीछे',
    welcome: (n: string) => `स्वागत है, ${n}!`,
    already: (n: string) => `आप ${n} के रूप में जुड़े हैं।`,
    goPlay: 'प्लेग्राउंड पर जाएँ',
    noKids: 'टीचर ने अभी कोई नाम नहीं जोड़ा है।',
  },
};

type Step = { at: 'code' } | { at: 'name'; className: string; students: Array<{ student_id: string; name: string }> } | { at: 'pictures'; className: string; students: Array<{ student_id: string; name: string }>; who: { student_id: string; name: string } } | { at: 'done'; name: string };

export default function JoinClass() {
  const router = useRouter();
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [code, setCode] = useState('');
  const [step, setStep] = useState<Step>({ at: 'code' });
  const [picked, setPicked] = useState<number[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [signedIn, setSignedIn] = useState<string | null>(null);

  useEffect(() => {
    setLang(readLang());
    setSignedIn(readClassSession()?.name || null);
    const q = typeof router.query.code === 'string' ? normalizeCode(router.query.code) : '';
    if (q) setCode(q);
  }, [router.query.code]);

  const findClass = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await lookupClass(code);
      setStep({ at: 'name', className: r.class_name, students: r.students });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const tap = async (id: number) => {
    if (step.at !== 'pictures' || busy) return;
    const next = [...picked, id];
    setPicked(next);
    setError('');
    if (next.length < PASSWORD_LENGTH) return;
    setBusy(true);
    try {
      const r = await joinClass(code, step.who.student_id, next);
      setStep({ at: 'done', name: r.student.name });
      setTimeout(() => void router.push('/playground'), 1200);
    } catch (err: any) {
      setError(err.message);
      setPicked([]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Head>
        <title>Join your class | Agent Playground | TiEEdu</title>
        <meta name="robots" content="noindex" />
      </Head>
      <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-6 px-4 py-8 text-center">
        <Tiko size={120} mood={step.at === 'done' ? 'win' : error ? 'oops' : 'idle'} tool="none" title="Tiko" />
        <h1 className="text-3xl font-extrabold text-heading">{step.at === 'done' ? t.welcome(step.name) : t.title}</h1>

        {signedIn && step.at === 'code' && (
          <p className="rounded-xl bg-secondary-soft px-4 py-2 text-sm text-heading">
            {t.already(signedIn)}{' '}
            <Link href="/playground" className="font-bold text-link">
              {t.goPlay} →
            </Link>
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-warning-soft px-4 py-2 font-semibold text-heading">
            {error}
          </p>
        )}

        {step.at === 'code' && (
          <form onSubmit={findClass} className="flex w-full max-w-sm flex-col gap-3">
            <label htmlFor="cl-code" className="text-lg font-bold text-heading">
              {t.codeLabel}
            </label>
            <input
              id="cl-code"
              value={code.length > 3 ? prettyCode(code) : code}
              onChange={(e) => setCode(normalizeCode(e.target.value))}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              inputMode="text"
              maxLength={CODE_LENGTH + 1}
              className="rounded-2xl border-2 border-line bg-card px-4 py-3 text-center font-mono text-3xl font-extrabold tracking-widest text-heading focus:border-signal"
              aria-describedby="cl-code-help"
            />
            <p id="cl-code-help" className="text-sm text-muted">
              {t.codeHelp}
            </p>
            <button type="submit" disabled={code.length !== CODE_LENGTH || busy} className="rounded-2xl bg-signal px-6 py-3 text-lg font-extrabold text-on-primary shadow-[0_3px_0_rgb(var(--rgb-signal-hover))] disabled:opacity-50">
              {t.next} →
            </button>
          </form>
        )}

        {step.at === 'name' && (
          <div className="flex w-full flex-col gap-4">
            <p className="text-lg font-bold text-heading">
              {step.className} · {t.whoAreYou}
            </p>
            {step.students.length ? (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {step.students.map((s) => (
                  <li key={s.student_id}>
                    <button
                      type="button"
                      onClick={() => {
                        setPicked([]);
                        setError('');
                        setStep({ at: 'pictures', className: step.className, students: step.students, who: s });
                      }}
                      className="w-full rounded-2xl border-2 border-line bg-card px-3 py-4 text-lg font-extrabold text-heading transition hover:-translate-y-0.5 hover:border-signal"
                    >
                      {s.name}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">{t.noKids}</p>
            )}
            <button type="button" onClick={() => setStep({ at: 'code' })} className="mx-auto inline-flex items-center gap-1 font-semibold text-link">
              <ArrowLeft className="h-4 w-4" aria-hidden /> {t.back}
            </button>
          </div>
        )}

        {step.at === 'pictures' && (
          <div className="flex w-full max-w-md flex-col gap-4">
            <p className="text-lg font-bold text-heading">
              {step.who.name} · {t.yourPictures}
            </p>
            <div className="flex justify-center gap-3" aria-live="polite" aria-label={`${picked.length} of ${PASSWORD_LENGTH}`}>
              {Array.from({ length: PASSWORD_LENGTH }, (_, i) => (
                <span key={i} className={cn('grid h-14 w-14 place-items-center rounded-2xl border-2 text-3xl', i < picked.length ? 'border-signal bg-signal-soft' : 'border-dashed border-line')}>
                  {i < picked.length ? '●' : ''}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-3">
              {PICTURES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => void tap(p.id)}
                  disabled={busy}
                  aria-label={p.label}
                  className="grid aspect-square place-items-center rounded-2xl border-2 border-line bg-card text-4xl transition active:scale-95 hover:border-signal disabled:opacity-60 sm:text-5xl"
                >
                  <span aria-hidden>{p.emoji}</span>
                </button>
              ))}
            </div>
            <div className="flex justify-between">
              <button type="button" onClick={() => setStep({ at: 'name', className: step.className, students: step.students })} className="inline-flex items-center gap-1 font-semibold text-link">
                <ArrowLeft className="h-4 w-4" aria-hidden /> {t.back}
              </button>
              <button type="button" onClick={() => setPicked([])} disabled={!picked.length} className="inline-flex items-center gap-1 font-semibold text-heading disabled:opacity-40">
                <Delete className="h-4 w-4" aria-hidden /> {t.clear}
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
