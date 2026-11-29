import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowLeft, ArrowRight, RefreshCw } from 'lucide-react';
import { AgentLabBar } from '@/components/agentlab/AgentLabBar';
import { Avatar, GuardianForm } from '@/components/agentlab/LabBits';
import { BANDS, isMinorBand, type LabBand } from '@/lib/agentkit';
import { AVATARS, AVATAR_TINTS, TINT_BG, moreNames, saveLabProfile, useLabAccount } from '@/lib/agentlab/account';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { readLocalBand } from '@/lib/agentlab/ftue';
import { cn } from '@/lib/cn';

/**
 * Making a Lab Passport (AGENT_LAB_MASTER_PLAN.md W1): pick your class,
 * pick a safe name and a look, then (for children) ask a grown-up.
 */

const BAND_ART: Record<LabBand, { emoji: string; bg: string }> = {
  explorer: { emoji: '🎒', bg: '#FFE3A3' },
  builder: { emoji: '🧩', bg: '#D4F0C8' },
  maker: { emoji: '🔧', bg: '#CFE6FF' },
  creator: { emoji: '🚀', bg: '#E4DBFA' },
  pro: { emoji: '💼', bg: '#FAD3E0' },
};

const T = {
  en: {
    title: 'Make your Lab Passport',
    s1: 'Which class are you in?',
    s1sub: 'We show missions and tools that fit you.',
    s2: 'Pick your Lab name',
    s2sub: 'This is the name others see. Never use your real name.',
    more: 'Show other names',
    look: 'Pick your look',
    s3: 'Ask a grown-up',
    s3sub: 'You can play right away. To share an agent with your class or in the Gallery, a parent or guardian must say yes first.',
    skip: 'Not now, start playing',
    next: 'Next',
    back: 'Back',
    done: 'Open my Passport',
    signIn: 'Sign in to make your Passport',
    signInSub: 'Your stars, XP and badges stay safe on your account, on any phone or computer.',
  },
  hi: {
    title: 'अपना लैब पासपोर्ट बनाओ',
    s1: 'तुम किस कक्षा में हो?',
    s1sub: 'हम तुम्हारे लायक मिशन और टूल दिखाएँगे।',
    s2: 'अपना लैब नाम चुनो',
    s2sub: 'सबको यही नाम दिखेगा। अपना असली नाम कभी मत लिखना।',
    more: 'दूसरे नाम दिखाओ',
    look: 'अपना लुक चुनो',
    s3: 'किसी बड़े से पूछो',
    s3sub: 'तुम अभी खेल सकते हो। क्लास या गैलरी में एजेंट शेयर करने के लिए माता-पिता को पहले हाँ कहना होगा।',
    skip: 'अभी नहीं, खेलना शुरू करो',
    next: 'आगे',
    back: 'पीछे',
    done: 'मेरा पासपोर्ट खोलो',
    signIn: 'पासपोर्ट बनाने के लिए साइन इन करो',
    signInSub: 'तुम्हारे स्टार, XP और बैज तुम्हारे अकाउंट पर सुरक्षित रहेंगे।',
  },
};

export default function LabStart() {
  const router = useRouter();
  const { me, state } = useLabAccount();
  const [lang, setLang] = useState<Lang>('en');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [band, setBand] = useState<LabBand | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [names, setNames] = useState<string[]>([]);
  const [shuffle, setShuffle] = useState(0);
  const [emoji, setEmoji] = useState<string>(AVATARS[0]);
  const [tint, setTint] = useState<string>(AVATAR_TINTS[0]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const t = T[lang];
  // Where to go afterwards (only our own pages), e.g. the next mission after a first win.
  const nextPath = typeof router.query.next === 'string' && /^\/(playground|agent-lab)(\/|$|\?)/.test(router.query.next) ? router.query.next : null;

  useEffect(() => setLang(readLang()), []);
  useEffect(() => {
    const b = readLocalBand();
    if (b) setBand((x) => x ?? b);
  }, []);
  // Fill in what the learner already has (editing).
  useEffect(() => {
    if (!me) return;
    if (me.profile.band) setBand((b) => b ?? me.profile.band);
    if (me.profile.display_name) setName((n) => n ?? me.profile.display_name);
    if (me.profile.avatar) {
      setEmoji(me.profile.avatar.emoji);
      setTint(me.profile.avatar.tint);
    }
    setNames((list) => (list.length ? list : me.name_choices.length ? me.name_choices : []));
  }, [me]);
  useEffect(() => {
    if (state === 'ready' && !names.length) moreNames(0).then(setNames, () => {});
  }, [state, names.length]);

  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };
  const reshuffle = async () => {
    const n = shuffle + 1;
    setShuffle(n);
    try {
      const list = await moreNames(n);
      setNames(name && !list.includes(name) ? [name, ...list.slice(0, 5)] : list);
    } catch {
      /* keep the old list */
    }
  };
  const saveStep1 = async () => {
    if (!band) return;
    setStep(2);
  };
  const saveStep2 = async () => {
    if (!band || !name) return;
    setBusy(true);
    setErr('');
    try {
      const fresh = await saveLabProfile({ band, display_name: name, avatar: { emoji, tint } });
      if (!isMinorBand(band) || fresh.can_share) router.push(nextPath || '/agent-lab');
      else setStep(3);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const shell = (children: React.ReactNode) => (
    <div className="al-light min-h-[100dvh] bg-[#FFF8EE] pb-28 text-[#2A1E14] md:pb-10">
      <Head>
        <title>Make your Lab Passport | TiEEdu Agent Lab</title>
        <meta name="robots" content="noindex" />
      </Head>
      <AgentLabBar variant="play" lang={lang} onToggleLang={toggle} />
      <main id="al-main" className="mx-auto flex w-full max-w-[720px] flex-col gap-6 px-4 py-6 sm:py-10">
        {children}
      </main>
    </div>
  );

  if (state === 'signed-out')
    return shell(
      <section className="flex flex-col items-center gap-4 rounded-[32px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-8 text-center">
        <span className="text-6xl" aria-hidden>
          🛂
        </span>
        <h1 className="text-[30px] font-extrabold leading-tight tracking-[-0.5px] text-[#2A1E14]">{t.signIn}</h1>
        <p className="max-w-[440px] text-[16px] text-[#5A4A3B]">{t.signInSub}</p>
        <Link href={`/login?next=${encodeURIComponent(router.asPath || '/agent-lab/start')}`} className="rounded-2xl bg-[#FFA41B] px-6 py-3.5 text-[17px] font-extrabold text-[#2A1E14] shadow-[0_4px_0_#C77700]">
          {lang === 'hi' ? 'साइन इन' : 'Sign in'}
        </Link>
      </section>
    );

  return shell(
    <>
      <div className="flex flex-col gap-3">
        <span className="text-[13px] font-extrabold uppercase tracking-wide text-[#6B5B4B]">
          {t.title} · {step}/3
        </span>
        <div className="grid grid-cols-3 gap-2" aria-hidden>
          {[1, 2, 3].map((i) => (
            <span key={i} className={cn('h-2 rounded-full', i <= step ? 'bg-[#5B3F9E]' : 'bg-[#EADFCC]')} />
          ))}
        </div>
      </div>

      {step === 1 && (
        <section className="flex flex-col gap-5" aria-labelledby="st1">
          <div>
            <h1 id="st1" className="text-[34px] font-extrabold leading-tight tracking-[-1px] text-[#2A1E14] sm:text-[40px]">
              {t.s1}
            </h1>
            <p className="mt-1 text-[16px] text-[#5A4A3B]">{t.s1sub}</p>
          </div>
          <div role="radiogroup" aria-labelledby="st1" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {BANDS.map((b) => {
              const on = band === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setBand(b.id)}
                  data-testid={`band-${b.id}`}
                  className={cn('flex flex-col items-center gap-2 rounded-[26px] border-[3px] p-4 text-center transition', on ? 'border-[#5B3F9E] bg-[#FFFFFF] shadow-[0_10px_24px_-14px_rgba(91,63,158,.7)]' : 'border-[#EADFCC] bg-[#FFFFFF] hover:border-[#CBB9E8]')}
                >
                  <span className="grid h-16 w-16 place-items-center rounded-full text-[34px]" style={{ background: BAND_ART[b.id].bg }} aria-hidden>
                    {BAND_ART[b.id].emoji}
                  </span>
                  <b className="text-[17px] text-[#2A1E14]">{lang === 'hi' ? b.hi : b.who}</b>
                  <span className="text-[13px] font-semibold text-[#6B5B4B]">{b.label}</span>
                </button>
              );
            })}
          </div>
          <button type="button" disabled={!band} onClick={saveStep1} className="inline-flex h-14 items-center justify-center gap-2 self-end rounded-2xl bg-[#FFA41B] px-7 text-[17px] font-extrabold text-[#2A1E14] shadow-[0_4px_0_#C77700] disabled:opacity-50">
            {t.next} <ArrowRight className="h-5 w-5" aria-hidden />
          </button>
        </section>
      )}

      {step === 2 && (
        <section className="flex flex-col gap-5" aria-labelledby="st2">
          <div className="flex items-center gap-4">
            <Avatar avatar={{ emoji, tint }} size={76} />
            <div>
              <h1 id="st2" className="text-[32px] font-extrabold leading-tight tracking-[-1px] text-[#2A1E14]">
                {name || t.s2}
              </h1>
              <p className="mt-1 text-[15px] text-[#5A4A3B]">{t.s2sub}</p>
            </div>
          </div>
          <div role="radiogroup" aria-label={t.s2} className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {names.map((n) => (
              <button key={n} type="button" role="radio" aria-checked={name === n} onClick={() => setName(n)} data-testid="name-choice" className={cn('min-h-[52px] rounded-2xl border-[3px] px-3 text-[16px] font-bold transition', name === n ? 'border-[#5B3F9E] bg-[#F4F0FC] text-[#2A1E14]' : 'border-[#EADFCC] bg-[#FFFFFF] text-[#2A1E14] hover:border-[#CBB9E8]')}>
                {n}
              </button>
            ))}
          </div>
          <button type="button" onClick={reshuffle} className="inline-flex items-center gap-2 self-start rounded-full px-2 py-1 text-[15px] font-bold text-[#5B3F9E]">
            <RefreshCw className="h-4 w-4" aria-hidden /> {t.more}
          </button>
          <h2 className="text-[20px] font-extrabold text-[#2A1E14]">{t.look}</h2>
          <div role="radiogroup" aria-label={t.look} className="grid grid-cols-6 gap-2">
            {AVATARS.map((e) => (
              <button key={e} type="button" role="radio" aria-checked={emoji === e} aria-label={e} onClick={() => setEmoji(e)} className={cn('grid aspect-square place-items-center rounded-2xl border-[3px] text-[28px]', emoji === e ? 'border-[#5B3F9E] bg-[#FFFFFF]' : 'border-transparent bg-[#FFFFFF]')}>
                {e}
              </button>
            ))}
          </div>
          <div role="radiogroup" aria-label="Colour" className="flex gap-3">
            {AVATAR_TINTS.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={tint === c} aria-label={c} onClick={() => setTint(c)} className={cn('h-11 w-11 rounded-full border-[3px]', tint === c ? 'border-[#5B3F9E]' : 'border-[#FFFFFF]')} style={{ background: TINT_BG[c] }} />
            ))}
          </div>
          {err && (
            <p role="alert" className="text-[15px] font-semibold text-[#B42318]">
              {err}
            </p>
          )}
          <div className="flex items-center justify-between gap-3">
            <button type="button" onClick={() => setStep(1)} className="inline-flex h-12 items-center gap-2 rounded-2xl px-4 font-bold text-[#5A4A3B]">
              <ArrowLeft className="h-5 w-5" aria-hidden /> {t.back}
            </button>
            <button type="button" disabled={!name || busy} onClick={saveStep2} data-testid="save-profile" className="inline-flex h-14 items-center gap-2 rounded-2xl bg-[#FFA41B] px-7 text-[17px] font-extrabold text-[#2A1E14] shadow-[0_4px_0_#C77700] disabled:opacity-50">
              {busy ? '…' : t.next} <ArrowRight className="h-5 w-5" aria-hidden />
            </button>
          </div>
        </section>
      )}

      {step === 3 && me && (
        <section className="flex flex-col gap-5 rounded-[32px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-6 sm:p-8" aria-labelledby="st3">
          <span className="text-5xl" aria-hidden>
            👨‍👩‍👧
          </span>
          <h1 id="st3" className="text-[30px] font-extrabold leading-tight tracking-[-0.5px] text-[#2A1E14]">
            {t.s3}
          </h1>
          <p className="text-[16px] leading-relaxed text-[#5A4A3B]">{t.s3sub}</p>
          <GuardianForm me={me} lang={lang} />
          <Link href={nextPath || '/playground'} className="self-center text-[15px] font-bold text-[#5B3F9E] underline underline-offset-4">
            {t.skip}
          </Link>
        </section>
      )}
    </>
  );
}
