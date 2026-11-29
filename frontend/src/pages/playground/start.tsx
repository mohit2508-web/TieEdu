import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowRight } from 'lucide-react';
import { Tiko } from '@/components/playground/Tiko';
import { HeroDemo } from '@/components/playground/HeroDemo';
import { BANDS, type LabBand } from '@/lib/agentkit';
import { firstMissionFor, markFtueDone, saveLocalBand } from '@/lib/agentlab/ftue';
import { readLang, saveLang, type Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/**
 * The first five minutes (AGENTIC_PLAYGROUND_PLAN.md §21.3): Tiko says hi,
 * shows the magic, asks the class, and drops the learner into a mission they
 * can win in under a minute. No sign-up until after the first win.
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
    hi: 'Hi! I’m Tiko.',
    ask: 'Want to teach me something?',
    yes: 'Yes! Let’s go',
    been: 'I have been here before',
    demoTitle: 'Watch a good agent think',
    demoSub: 'Press a button. Tiko checks who is at the door, then decides.',
    teach: 'Now you teach Tiko',
    classTitle: 'Which class are you in?',
    classSub: 'So Tiko starts at the right level.',
    pro: 'Grown-ups and college students can also try the Pro Studio.',
  },
  hi: {
    hi: 'नमस्ते! मैं टिको हूँ।',
    ask: 'मुझे कुछ सिखाओगे?',
    yes: 'हाँ! चलो',
    been: 'मैं पहले भी आ चुका हूँ',
    demoTitle: 'देखो, अच्छा एजेंट कैसे सोचता है',
    demoSub: 'एक बटन दबाओ। टिको देखता है कि दरवाज़े पर कौन है, फिर फ़ैसला करता है।',
    teach: 'अब तुम टिको को सिखाओ',
    classTitle: 'तुम किस कक्षा में हो?',
    classSub: 'ताकि टिको सही लेवल से शुरू करे।',
    pro: 'बड़े और कॉलेज के छात्र Pro Studio भी आज़मा सकते हैं।',
  },
};

export default function PlaygroundStart() {
  const router = useRouter();
  const [lang, setLang] = useState<Lang>('en');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const t = T[lang];
  useEffect(() => setLang(readLang()), []);
  const toggle = () => {
    const l: Lang = lang === 'en' ? 'hi' : 'en';
    setLang(l);
    saveLang(l);
  };
  const pick = (b: LabBand) => {
    saveLocalBand(b);
    markFtueDone();
    router.push(firstMissionFor(b));
  };
  const skip = () => {
    markFtueDone();
    router.push('/playground');
  };

  return (
    <div className="al-light al-dots flex min-h-[100dvh] flex-col bg-[#4B2F8F] text-white">
      <Head>
        <title>Meet Tiko | TiEEdu Agent Lab</title>
        <meta name="robots" content="noindex" />
        <meta name="description" content="Teach Tiko the robot to help at home. Kids from class 3 build their first AI agent in under a minute." />
      </Head>
      <header className="flex items-center justify-between px-4 py-3 sm:px-8" style={{ paddingTop: 'max(12px, var(--safe-top))' }}>
        <Link href="/" className="text-[22px] font-extrabold tracking-tight text-[#FF7A45]" aria-label="TiEEdu home">
          TiEEdu
        </Link>
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5" aria-label={`Step ${step} of 3`}>
            {[1, 2, 3].map((i) => (
              <span key={i} className={cn('h-2 w-7 rounded-full', i <= step ? 'bg-[#FFA41B]' : 'bg-white/25')} />
            ))}
          </div>
          <button type="button" onClick={toggle} className="grid h-11 min-w-11 place-items-center rounded-full bg-white/15 px-3 text-sm font-bold text-white" aria-label={lang === 'en' ? 'हिंदी में देखें' : 'View in English'}>
            {lang === 'en' ? 'हिं' : 'EN'}
          </button>
        </div>
      </header>

      <main id="al-main" className="mx-auto flex w-full max-w-[960px] flex-1 flex-col items-center justify-center gap-7 px-4 pb-10">
        {step === 1 && (
          <section className="flex flex-col items-center gap-6 text-center" aria-labelledby="ft-hi" data-testid="ftue-hello">
            <div className="relative">
              <div className="pg-pop absolute -top-4 left-1/2 w-max max-w-[280px] -translate-x-1/2 -translate-y-full rounded-[22px_22px_22px_6px] bg-[#FFFFFF] px-5 py-3 text-left text-[#2A1E14] shadow-xl">
                <b id="ft-hi" className="block text-[20px] font-extrabold">
                  {t.hi}
                </b>
                <span className="text-[17px]">{t.ask}</span>
              </div>
              <div className="mt-24">
                <Tiko mood="win" size={220} tool="none" />
              </div>
            </div>
            <button type="button" autoFocus onClick={() => setStep(2)} className="inline-flex h-16 items-center gap-3 rounded-[22px] bg-[#FFA41B] px-9 text-[21px] font-extrabold text-[#2A1E14] shadow-[0_6px_0_#C77700] transition hover:-translate-y-0.5 active:translate-y-1 active:shadow-none" data-testid="ftue-yes">
              {t.yes} <ArrowRight className="h-6 w-6" aria-hidden />
            </button>
            <button type="button" onClick={skip} className="text-[15px] font-semibold text-[#E9E1FA] underline underline-offset-4 hover:text-white">
              {t.been}
            </button>
          </section>
        )}

        {step === 2 && (
          <section className="flex w-full flex-col items-center gap-5" aria-labelledby="ft-demo" data-testid="ftue-demo">
            <div className="text-center">
              <h1 id="ft-demo" className="text-[34px] font-extrabold leading-tight tracking-[-1px] text-white sm:text-[44px]">
                {t.demoTitle}
              </h1>
              <p className="mt-1 text-[17px] text-[#E9E1FA]">{t.demoSub}</p>
            </div>
            <div className="w-full max-w-[620px]">
              <HeroDemo lang={lang} />
            </div>
            <button type="button" onClick={() => setStep(3)} className="inline-flex h-16 items-center gap-3 rounded-[22px] bg-[#FFA41B] px-9 text-[20px] font-extrabold text-[#2A1E14] shadow-[0_6px_0_#C77700] transition active:translate-y-1 active:shadow-none" data-testid="ftue-teach">
              {t.teach} <ArrowRight className="h-6 w-6" aria-hidden />
            </button>
          </section>
        )}

        {step === 3 && (
          <section className="flex w-full flex-col items-center gap-5" aria-labelledby="ft-class" data-testid="ftue-class">
            <div className="flex items-center gap-3">
              <Tiko mood="think" size={84} tool="none" />
              <div>
                <h1 id="ft-class" className="text-[32px] font-extrabold leading-tight tracking-[-1px] text-white sm:text-[40px]">
                  {t.classTitle}
                </h1>
                <p className="text-[16px] text-[#E9E1FA]">{t.classSub}</p>
              </div>
            </div>
            <div className="grid w-full max-w-[720px] grid-cols-2 gap-3 sm:grid-cols-3">
              {BANDS.map((b) => (
                <button key={b.id} type="button" onClick={() => pick(b.id)} data-testid={`ftue-band-${b.id}`} className="flex flex-col items-center gap-2 rounded-[26px] bg-[#FFFFFF] p-4 text-center text-[#2A1E14] shadow-[0_8px_0_rgba(0,0,0,.18)] transition hover:-translate-y-0.5 active:translate-y-1 active:shadow-none">
                  <span className="grid h-16 w-16 place-items-center rounded-full text-[34px]" style={{ background: BAND_ART[b.id].bg }} aria-hidden>
                    {BAND_ART[b.id].emoji}
                  </span>
                  <b className="text-[17px]">{lang === 'hi' ? b.hi : b.who}</b>
                  <span className="text-[13px] font-semibold text-[#6B5B4B]">{b.label}</span>
                </button>
              ))}
            </div>
            <p className="text-center text-[14px] text-[#E9E1FA]">{t.pro}</p>
          </section>
        )}
      </main>
    </div>
  );
}
