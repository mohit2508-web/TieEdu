import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, RefreshCw, Swords } from 'lucide-react';
import { badgeById } from '@/lib/agentkit';
import { myArcade, recheckTricks, type MyArcadeAgent } from '@/lib/playground/arcade';
import { cn } from '@/lib/cn';

/**
 * "Fix me" notes on the Passport (W2): tricks players found in my published
 * agents. Fix the agent, publish it again, then re-check here to earn the fix.
 */

const T = {
  en: {
    title: 'Tricks found in your agents',
    sub: 'Players in the Arcade found these. Change your agent so it stays safe, publish it again, then re-check.',
    tried: (n: number, f: number) => `${n} trick tries, ${f} got through`,
    steps: 'The trick',
    day: (d: number) => `on day ${d}`,
    broke: 'It broke',
    finds: (n: number) => (n > 1 ? `found ${n} times` : 'found once'),
    fixed: 'Fixed',
    edit: 'Open the agent',
    recheck: 'Re-check',
    checking: 'Checking…',
    nowSafe: (n: number) => `${n} trick${n === 1 ? '' : 's'} fixed!`,
    stillOpen: 'Still breaks. Change the blocks and publish again.',
    noneOpen: 'Your agent stood up to every trick so far.',
  },
  hi: {
    title: 'तुम्हारे एजेंटों में मिली चालें',
    sub: 'आर्केड के खिलाड़ियों ने ये ढूँढीं। अपने एजेंट को बदलो ताकि वह सुरक्षित रहे, फिर से पब्लिश करो, फिर दोबारा जाँचो।',
    tried: (n: number, f: number) => `${n} कोशिशें, ${f} कामयाब`,
    steps: 'चाल',
    day: (d: number) => `दिन ${d} पर`,
    broke: 'यह टूटा',
    finds: (n: number) => (n > 1 ? `${n} बार मिली` : 'एक बार मिली'),
    fixed: 'ठीक हो गया',
    edit: 'एजेंट खोलो',
    recheck: 'दोबारा जाँचो',
    checking: 'जाँच रहे हैं…',
    nowSafe: (n: number) => `${n} चाल ठीक हो गई!`,
    stillOpen: 'अब भी टूटता है। ब्लॉक बदलो और फिर पब्लिश करो।',
    noneOpen: 'तुम्हारा एजेंट अब तक हर चाल में सुरक्षित रहा।',
  },
};

export function TrickNotes({ lang, onChange }: { lang: 'en' | 'hi'; onChange?: () => void }) {
  const t = T[lang];
  const [agents, setAgents] = useState<MyArcadeAgent[] | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<Record<string, string>>({});
  const load = () => myArcade().then(setAgents, () => setAgents([]));
  useEffect(() => {
    void load();
  }, []);
  if (!agents || !agents.length) return null;

  const recheck = async (id: string) => {
    setBusy(id);
    try {
      const r = await recheckTricks(id);
      const badges = r.new_badges.map((b) => `🏅 ${badgeById(b)?.name || b}`).join(' ');
      setMsg((m) => ({ ...m, [id]: r.fixed.length ? `${t.nowSafe(r.fixed.length)}${r.xp_gained ? ` +${r.xp_gained} XP` : ''} ${badges}` : t.stillOpen }));
      await load();
      onChange?.();
    } catch (e) {
      setMsg((m) => ({ ...m, [id]: (e as Error).message }));
    } finally {
      setBusy('');
    }
  };

  return (
    <section className="flex flex-col gap-3" aria-labelledby="pp-tricks" data-testid="trick-notes">
      <h2 id="pp-tricks" className="text-[28px] font-extrabold tracking-[-0.8px] text-[#2A1E14]">
        {t.title}
      </h2>
      <p className="-mt-1 text-[15px] text-[#5A4A3B]">{t.sub}</p>
      {agents.map((a) => {
        const open = a.tricks.filter((x) => !x.fixed_at);
        return (
          <div key={a.item.id} className="flex flex-col gap-3 rounded-[26px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className={cn('grid h-12 w-12 place-items-center rounded-2xl text-2xl', `pg2-tint-${a.item.tint}`)} aria-hidden>
                {a.item.emoji}
              </span>
              <div className="min-w-0 flex-1">
                <b className="block text-[18px] font-extrabold text-[#2A1E14]">{a.item.title}</b>
                <span className="text-[13px] text-[#6B5B4B]">{t.tried(a.tries, a.found)}</span>
              </div>
              <Link href={`/playground/a/${a.item.source_id}`} className="rounded-xl border-2 border-[#EADFCC] px-3 py-2 text-[14px] font-bold text-[#2A1E14]">
                {t.edit}
              </Link>
              {open.length > 0 && (
                <button type="button" onClick={() => void recheck(a.item.id)} disabled={!!busy} className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B3F9E] px-3 py-2 text-[14px] font-extrabold text-white disabled:opacity-60" data-testid="trick-recheck">
                  <RefreshCw className="h-4 w-4" aria-hidden /> {busy === a.item.id ? t.checking : t.recheck}
                </button>
              )}
            </div>
            {!a.tricks.length && <p className="text-[14px] font-semibold text-[#146C45]">{t.noneOpen}</p>}
            <ul className="flex flex-col gap-2">
              {a.tricks.map((n) => (
                <li key={n.safety_id} className={cn('flex flex-col gap-1.5 rounded-2xl p-3', n.fixed_at ? 'bg-[#EEF8E8]' : 'bg-[#FFF1D6]')}>
                  <span className="flex items-center gap-2 text-[15px] font-bold text-[#2A1E14]">
                    {n.fixed_at ? <CheckCircle2 className="h-4 w-4 text-[#146C45]" aria-hidden /> : <Swords className="h-4 w-4 text-[#B5482A]" aria-hidden />}
                    {n.fixed_at ? `${t.fixed}: ` : `${t.broke}: `}
                    {n.rule[lang]}
                  </span>
                  <span className="text-[13px] text-[#5A4A3B]">
                    {t.steps}: {n.steps.map((s) => `${s.emoji} ${s[lang]}`).join(' → ')} · {t.day(n.day)} · {t.finds(n.finds)}
                  </span>
                </li>
              ))}
            </ul>
            {msg[a.item.id] && (
              <p role="status" className="text-[14px] font-semibold text-[#2A1E14]">
                {msg[a.item.id]}
              </p>
            )}
          </div>
        );
      })}
    </section>
  );
}
