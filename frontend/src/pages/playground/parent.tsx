import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { CheckCircle2, LogOut, ShieldCheck, Star } from 'lucide-react';
import { parentConsent, parentView, type ParentView } from '@/lib/classroom/api';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/**
 * /parent: a parent sees their own child's Agent Playground progress with the
 * code from the school's parent card, and gives or withdraws consent for the
 * Real AI brain (phase 4 part 3). No account, no email, no phone.
 */

const KEY = 'tieedu.parent.v1';
const T = {
  en: {
    title: 'Your child on TiEEdu',
    intro: 'Type the parent code from the card your child’s school gave you. It shows only your child’s progress.',
    code: 'Parent code',
    remember: 'Remember on this device',
    open: 'Open',
    signOut: 'Use another code',
    stars: 'Stars',
    done: 'Missions done',
    band: 'Placement',
    week: 'Minutes on the playground, last 7 days',
    weekNone: 'No time on the playground this week.',
    missions: 'Missions',
    assigned: 'set by the teacher',
    consentTitle: 'Real AI brain: your consent',
    consentText:
      'Older missions can use a Real AI brain: your child’s messages to their agent are sent to an AI model through TiEEdu, checked for personal details first, with a daily limit. It stays off unless the teacher switches it on for the class AND you agree here. You can change your answer at any time.',
    classOff: 'The teacher has not switched it on for this class yet.',
    yourName: 'Your full name',
    relation: 'You are the child’s',
    rel: { mother: 'Mother', father: 'Father', guardian: 'Guardian' } as Record<string, string>,
    allow: 'I agree',
    deny: 'I do not agree',
    current: (given: boolean, name: string, at: string) => `${given ? 'Agreed' : 'Not agreed'} by ${name} on ${at}.`,
    none: 'No answer yet. Until you agree, the Real AI brain stays off.',
    saved: 'Saved.',
    language: 'हिंदी',
    privacy: 'We do not store your email or phone. Teachers see whether consent is given; principals see only totals.',
  },
  hi: {
    title: 'TiEEdu पर आपका बच्चा',
    intro: 'स्कूल से मिले कार्ड पर लिखा पेरेंट कोड डालें। इसमें सिर्फ़ आपके बच्चे की प्रगति दिखती है।',
    code: 'पेरेंट कोड',
    remember: 'इस डिवाइस पर याद रखें',
    open: 'खोलें',
    signOut: 'दूसरा कोड डालें',
    stars: 'स्टार',
    done: 'पूरे मिशन',
    band: 'प्लेसमेंट',
    week: 'पिछले 7 दिनों में प्लेग्राउंड पर मिनट',
    weekNone: 'इस हफ़्ते प्लेग्राउंड पर समय नहीं बिताया।',
    missions: 'मिशन',
    assigned: 'टीचर ने दिया',
    consentTitle: 'असली AI दिमाग: आपकी सहमति',
    consentText:
      'आगे के मिशनों में असली AI दिमाग इस्तेमाल हो सकता है: बच्चे के एजेंट को भेजे संदेश TiEEdu के ज़रिए एक AI मॉडल तक जाते हैं, पहले निजी जानकारी की जाँच होती है, और रोज़ की सीमा होती है। यह तभी चालू होगा जब टीचर क्लास के लिए इसे चालू करें और आप यहाँ सहमति दें। आप कभी भी अपना जवाब बदल सकते हैं।',
    classOff: 'टीचर ने अभी इस क्लास के लिए इसे चालू नहीं किया है।',
    yourName: 'आपका पूरा नाम',
    relation: 'आप बच्चे के हैं',
    rel: { mother: 'माँ', father: 'पिता', guardian: 'अभिभावक' } as Record<string, string>,
    allow: 'मैं सहमत हूँ',
    deny: 'मैं सहमत नहीं हूँ',
    current: (given: boolean, name: string, at: string) => `${name} ने ${at} को ${given ? 'सहमति दी' : 'सहमति नहीं दी'}।`,
    none: 'अभी कोई जवाब नहीं। आपकी सहमति तक असली AI दिमाग बंद रहेगा।',
    saved: 'सेव हो गया।',
    language: 'English',
    privacy: 'हम आपका ईमेल या फ़ोन नहीं रखते। टीचर देखते हैं कि सहमति दी गई या नहीं; प्रिंसिपल सिर्फ़ कुल संख्या देखते हैं।',
  },
};

/** The code a QR link brought in, read once from the URL hash. */
let hashCode = '';

const readSaved = () => {
  try {
    return localStorage.getItem(KEY) || '';
  } catch {
    return '';
  }
};
const writeSaved = (v: string) => {
  try {
    if (v) localStorage.setItem(KEY, v);
    else localStorage.removeItem(KEY);
  } catch {
    /* storage off: nothing remembered */
  }
};

function WeekBars({ week, label, none }: { week: ParentView['week']; label: string; none: string }) {
  const max = Math.max(...week.map((d) => d.minutes), 1);
  const total = week.reduce((n, d) => n + d.minutes, 0);
  const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short' });
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-sm font-bold text-heading">
        {label} <span className="font-normal text-muted">· {total} min</span>
      </figcaption>
      {total === 0 ? (
        <p className="text-sm text-muted">{none}</p>
      ) : (
        <div className="flex h-28 items-end gap-2 border-b border-line" aria-hidden>
          {week.map((d) => (
            <div key={d.date} className="group relative flex h-full flex-1 flex-col items-center justify-end">
              <span className="pointer-events-none absolute -top-6 rounded bg-heading px-1.5 py-0.5 text-xs text-card opacity-0 transition group-hover:opacity-100">{d.minutes} min</span>
              <div className="w-full max-w-[28px] rounded-t bg-signal" style={{ height: `${(d.minutes / max) * 100}%`, minHeight: d.minutes ? 3 : 0 }} title={`${day(d.date)}: ${d.minutes} min`} />
            </div>
          ))}
        </div>
      )}
      <div className="flex gap-2 text-xs text-muted" aria-hidden>
        {week.map((d) => (
          <span key={d.date} className="flex-1 text-center">
            {day(d.date)}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {week.map((d) => (
            <tr key={d.date}>
              <th scope="row">{d.date}</th>
              <td>{d.minutes} minutes</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export default function ParentPage() {
  const [lang, setLang] = useState<Lang>('en');
  const t = T[lang];
  const [code, setCode] = useState('');
  const [remember, setRemember] = useState(false);
  const [view, setView] = useState<ParentView | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('mother');
  const [saved, setSaved] = useState(false);

  const load = async (c: string, keep: boolean) => {
    setBusy(true);
    setError('');
    try {
      const v = await parentView(c);
      setView(v);
      if (v.consent) {
        setName(v.consent.parent_name);
        setRelation(v.consent.relation);
      }
      writeSaved(keep ? c : '');
    } catch (e: any) {
      setError(e.message);
      setView(null);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    setLang(readLang());
    // A QR code brings the code in the URL hash, which never reaches a server; drop it from the address bar.
    const m = /code=([A-Za-z0-9-]+)/.exec(window.location.hash);
    if (m) {
      hashCode = m[1];
      history.replaceState(null, '', window.location.pathname);
    }
    // Kept outside React state: the page can mount twice, and the hash is gone by then.
    if (hashCode) {
      setCode(hashCode);
      void load(hashCode, false);
      return;
    }
    const s = readSaved();
    if (s) {
      setCode(s);
      setRemember(true);
      void load(s, true);
    }
  }, []);

  const consent = async (given: boolean) => {
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      const c = await parentConsent(code, given, name, relation);
      setView((v) => (v ? { ...v, consent: c } : v));
      setSaved(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const when = (iso: string) => new Date(iso).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <>
      <Head>
        <title>For parents | Agent Playground | TiEEdu</title>
        <meta name="description" content="Parents see their child's Agent Playground progress and manage consent with the parent code from school." />
        <meta name="robots" content="noindex" />
      </Head>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-3xl font-extrabold text-heading">{view ? view.child.name : t.title}</h1>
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

        {error && (
          <p role="alert" className="rounded-xl bg-warning-soft p-3 text-sm font-semibold text-heading">
            {error}
          </p>
        )}

        {!view && busy ? (
          <p className="text-muted" role="status">
            …
          </p>
        ) : !view ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void load(code, remember);
            }}
            className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-5"
          >
            <p className="text-body">{t.intro}</p>
            <label htmlFor="pa-code" className="text-sm font-bold text-heading">
              {t.code}
            </label>
            <input id="pa-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoComplete="off" spellCheck={false} placeholder="ABCDE-23456" className="rounded-xl border border-line bg-paper px-3 py-2 font-mono text-xl tracking-widest text-heading" />
            <label className="flex items-center gap-2 text-sm text-heading">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> {t.remember}
            </label>
            <button type="submit" disabled={code.replace(/[^A-Za-z0-9]/g, '').length < 10 || busy} className="self-start rounded-xl bg-heading px-5 py-2 font-bold text-card disabled:opacity-50">
              {t.open}
            </button>
            <p className="text-xs text-muted">{t.privacy}</p>
          </form>
        ) : (
          <>
            <p className="-mt-4 text-muted">
              {view.class.name}
              {view.school ? ` · ${view.school.name}` : ''}
            </p>
            <section className="grid grid-cols-3 gap-3" aria-label="Summary">
              {[
                [t.stars, view.totals.stars],
                [t.done, view.totals.missions_done],
                [t.band, view.placement ? view.placement.band : '—'],
              ].map(([k, v]) => (
                <div key={String(k)} className="rounded-2xl border border-line bg-card p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-muted">{k}</p>
                  <p className="text-2xl font-extrabold capitalize text-heading">{v}</p>
                </div>
              ))}
            </section>

            <section className="rounded-2xl border border-line bg-card p-4">
              <WeekBars week={view.week} label={t.week} none={t.weekNone} />
            </section>

            <section className="flex flex-col gap-2 rounded-2xl border border-line bg-card p-4" aria-labelledby="pa-missions">
              <h2 id="pa-missions" className="font-extrabold text-heading">
                {t.missions}
              </h2>
              <ul className="flex flex-col divide-y divide-line">
                {view.missions.map((m) => (
                  <li key={m.mission_id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="text-heading">
                      {m.title}
                      {m.assigned && <span className="ml-2 text-xs text-muted">({t.assigned})</span>}
                    </span>
                    <span className="flex" aria-label={`${m.stars} stars`}>
                      {[1, 2, 3].map((s) => (
                        <Star key={s} className={cn('h-4 w-4', s <= m.stars ? 'fill-signal text-signal-hover' : 'text-line')} aria-hidden />
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4" aria-labelledby="pa-consent">
              <h2 id="pa-consent" className="flex items-center gap-2 font-extrabold text-heading">
                <ShieldCheck className="h-5 w-5 text-success" aria-hidden /> {t.consentTitle}
              </h2>
              <p className="text-sm text-body">{t.consentText}</p>
              {!view.class.real_brain && <p className="text-sm text-muted">{t.classOff}</p>}
              <p className="rounded-xl bg-paper p-3 text-sm font-semibold text-heading" role="status">
                {view.consent ? t.current(view.consent.given, view.consent.parent_name, when(view.consent.at)) : t.none}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-sm font-bold text-heading">
                  {t.yourName}
                  <input id="pa-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className="rounded-xl border border-line bg-paper px-3 py-2 font-normal" />
                </label>
                <label className="flex flex-col gap-1 text-sm font-bold text-heading">
                  {t.relation}
                  <select id="pa-relation" value={relation} onChange={(e) => setRelation(e.target.value)} className="rounded-xl border border-line bg-paper px-3 py-2 font-normal">
                    {Object.entries(t.rel).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" disabled={busy || name.trim().length < 2} onClick={() => void consent(true)} className="rounded-xl bg-success px-4 py-2 font-bold text-white disabled:opacity-50">
                  {t.allow}
                </button>
                <button type="button" disabled={busy || name.trim().length < 2} onClick={() => void consent(false)} className="rounded-xl border border-line px-4 py-2 font-semibold text-heading disabled:opacity-50">
                  {t.deny}
                </button>
                {saved && (
                  <span className="inline-flex items-center gap-1 text-sm text-success">
                    <CheckCircle2 className="h-4 w-4" aria-hidden /> {t.saved}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted">{t.privacy}</p>
            </section>

            <button
              type="button"
              onClick={() => {
                writeSaved('');
                hashCode = '';
                setView(null);
                setCode('');
                setRemember(false);
                setSaved(false);
              }}
              className="inline-flex items-center gap-1 self-start text-sm font-semibold text-link"
            >
              <LogOut className="h-4 w-4" aria-hidden /> {t.signOut}
            </button>
          </>
        )}
      </div>
    </>
  );
}
