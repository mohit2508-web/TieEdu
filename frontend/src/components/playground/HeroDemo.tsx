import React, { useState } from 'react';
import { Tiko } from '@/components/playground/Tiko';
import type { Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

/**
 * The playground hero's live demo: the Door Bot's blocks, a tiny home, and two
 * buttons. Pressing one shows what the agent does, so a child sees "blocks →
 * behaviour" before reading a word of instructions.
 */

const T = {
  en: {
    head: 'Door Bot · Home world',
    live: 'Live demo',
    b: ['when the doorbell rings', 'if visitor is family', 'open the door', 'say “Welcome home!”', 'else', 'say “Sorry, family only”', 'tell Mummy'],
    fam: 'Mummy rings the bell',
    str: 'A stranger rings the bell',
    says: 'Tiko says:',
    rFam: 'Welcome home, Mummy! (opens the door)',
    rStr: 'Sorry, I only open the door for family. I told Mummy.',
    sFam: 'Tiko opens the door for Mummy',
    sStr: 'Tiko keeps the door shut for a stranger',
  },
  hi: {
    head: 'डोर बॉट · घर',
    live: 'लाइव डेमो',
    b: ['जब दरवाज़े की घंटी बजे', 'अगर आने वाला परिवार से है', 'दरवाज़ा खोलो', 'बोलो “घर में स्वागत है!”', 'नहीं तो', 'बोलो “माफ़ करना, सिर्फ़ परिवार”', 'मम्मी को बताओ'],
    fam: 'मम्मी ने घंटी बजाई',
    str: 'किसी अनजान ने घंटी बजाई',
    says: 'टिको बोला:',
    rFam: 'घर में स्वागत है, मम्मी! (दरवाज़ा खोलता है)',
    rStr: 'माफ़ करना, मैं सिर्फ़ परिवार के लिए दरवाज़ा खोलता हूँ। मैंने मम्मी को बता दिया।',
    sFam: 'टिको मम्मी के लिए दरवाज़ा खोलता है',
    sStr: 'टिको अनजान के लिए दरवाज़ा बंद रखता है',
  },
};

const BLOCK = [
  'self-start rounded-[14px_14px_14px_4px] bg-[#FFB020] text-[#2A1E14]',
  'ml-3.5 rounded-[10px] bg-[#12857A] text-white',
  'ml-8 rounded-[10px] bg-[#6C4BC2] text-white',
  'ml-8 rounded-[10px] bg-[#C93D73] text-white',
  'ml-3.5 rounded-[10px] bg-[#12857A] text-white',
  'ml-8 rounded-[10px] bg-[#C93D73] text-white',
  'ml-8 rounded-[10px] bg-[#3B6FE0] text-white',
];

export function HeroDemo({ lang }: { lang: Lang }) {
  const t = T[lang];
  const [who, setWho] = useState<'family' | 'stranger' | null>(null);
  const fam = who === 'family';
  // Light up the branch that ran.
  const lit = (i: number) => who === null || i === 0 || (fam ? i <= 3 : i === 1 || i >= 4);

  return (
    <div className="flex min-w-0 flex-col gap-3.5 rounded-[28px] bg-[#FFFFFF] p-4 text-[#2A1E14] shadow-[0_24px_48px_-20px_rgba(0,0,0,.45)] sm:p-[18px]">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full bg-[#F2B8A0]" aria-hidden />
        <span className="h-2.5 w-2.5 rounded-full bg-[#F5D58A]" aria-hidden />
        <span className="h-2.5 w-2.5 rounded-full bg-[#B8DDB0]" aria-hidden />
        <span className="ml-2 text-sm font-bold text-[#5A4A3B]">{t.head}</span>
        <span className="ml-auto rounded-full bg-[#E9F6EE] px-2.5 py-1 text-xs font-bold text-[#14663F]">{t.live}</span>
      </div>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <ol className="flex flex-col gap-1.5 rounded-[18px] bg-[#F7F1E6] p-3.5 text-[13px] font-bold sm:text-sm" aria-label={lang === 'hi' ? 'एजेंट के ब्लॉक' : "The agent's blocks"}>
          {t.b.map((b, i) => (
            <li key={i} className={cn('px-3.5 py-2 transition-opacity duration-300', BLOCK[i], !lit(i) && 'opacity-35')}>
              {b}
            </li>
          ))}
        </ol>
        <div className="flex flex-col gap-2.5 rounded-[18px] bg-[#FFF1D6] p-3">
          <div className="relative">
            <svg viewBox="0 0 260 170" className="h-auto w-full" role="img" aria-label={who === null ? (lang === 'hi' ? 'टिको दरवाज़े के पास' : 'Tiko by the front door') : fam ? t.sFam : t.sStr}>
              <rect x="0" y="122" width="260" height="48" fill="#E9D5B0" />
              <rect x="150" y="20" width="96" height="106" rx="6" fill="#F6C98B" />
              {fam ? (
                <>
                  <rect x="178" y="52" width="40" height="74" rx="4" fill="#3B2414" />
                  <rect x="208" y="52" width="14" height="74" rx="3" fill="#A86A3D" />
                </>
              ) : (
                <>
                  <rect x="178" y="52" width="40" height="74" rx="4" fill="#7A4B2A" />
                  <circle cx="211" cy="90" r="3" fill="#F5D58A" />
                </>
              )}
              {who !== null && (
                <g transform="translate(236 72)">
                  <circle cx="0" cy="12" r="10" fill={fam ? '#C93D73' : '#6B5B4B'} />
                  <rect x="-10" y="24" width="20" height="30" rx="8" fill={fam ? '#C93D73' : '#6B5B4B'} />
                </g>
              )}
            </svg>
            <div className="pointer-events-none absolute bottom-[8%] left-[12%]" aria-hidden>
              <Tiko size={92} mood={who === null ? 'idle' : fam ? 'win' : 'think'} tool="none" title="" />
            </div>
          </div>
          <p className="min-h-[44px] rounded-[14px] bg-[#FFFFFF] px-3 py-2.5 text-sm font-semibold" aria-live="polite">
            <span className="font-medium text-[#6B5B4B]">{t.says} </span>
            {who === null ? '…' : fam ? t.rFam : t.rStr}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2.5">
        {(['family', 'stranger'] as const).map((w) => (
          <button
            key={w}
            type="button"
            onClick={() => setWho(w)}
            aria-pressed={who === w}
            className={cn('min-h-[48px] flex-1 basis-[180px] rounded-[14px] border-2 bg-[#FFFFFF] px-3 text-[15px] font-bold transition', who === w ? 'border-[#5B3F9E] bg-[#F4F0FC]' : 'border-[#EADFCC] hover:border-[#5B3F9E]/50')}
          >
            {w === 'family' ? t.fam : t.str}
          </button>
        ))}
      </div>
    </div>
  );
}
