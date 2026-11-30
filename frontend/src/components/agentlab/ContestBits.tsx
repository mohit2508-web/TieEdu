import React from 'react';
import Link from 'next/link';
import { ShieldCheck, Trophy } from 'lucide-react';
import { FREE_WORLD_TEXT, getSandbox } from '@/lib/agentkit';
import type { Lang } from '@/lib/playground/i18n';
import type { ContestBoardRow, ContestMine, ContestScenarioView } from '@/lib/playground/contests';
import { cn } from '@/lib/cn';

/** Pieces shared by the Team Arena and the Agent Jam pages (W5). */

const T = {
  en: {
    goals: 'Goals',
    safety: 'Safety',
    team: 'A team needs agents for',
    build: 'Build your team',
    board: 'Squad board',
    empty: 'No squad has entered yet. Be the first!',
    safe: 'safe',
    you: 'your squad',
    mine: (s: number, r: number, t: number) => `Your squad: ${s} / 1000 · #${r} of ${t}`,
    left: (n: number) => `${n} entries left`,
    noSquad: 'Team contests are for squads. Make or join one with your friends first.',
    openSquad: 'Open Squads',
    signIn: 'Sign in to enter with your squad',
  },
  hi: {
    goals: 'लक्ष्य',
    safety: 'सुरक्षा',
    team: 'टीम में इनके लिए एजेंट चाहिए',
    build: 'अपनी टीम बनाओ',
    board: 'स्क्वॉड बोर्ड',
    empty: 'अभी किसी स्क्वॉड ने एंट्री नहीं भेजी। पहले तुम भेजो!',
    safe: 'सुरक्षित',
    you: 'तुम्हारा स्क्वॉड',
    mine: (s: number, r: number, t: number) => `तुम्हारा स्क्वॉड: ${s} / 1000 · ${t} में #${r}`,
    left: (n: number) => `${n} एंट्री बाकी`,
    noSquad: 'टीम मुकाबले स्क्वॉड के लिए हैं। पहले दोस्तों के साथ एक बनाओ या जुड़ो।',
    openSquad: 'स्क्वॉड खोलो',
    signIn: 'स्क्वॉड के साथ भेजने के लिए साइन इन करो',
  },
};

export function ContestScenarioCard({ s, lang, tint }: { s: ContestScenarioView; lang: Lang; tint: string }) {
  const t = T[lang];
  const sb = getSandbox(s.world);
  return (
    <section className="flex flex-col gap-3 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-5" data-testid="contest-scenario">
      <span className="text-[13px] font-bold text-[#6B5B4B]">{FREE_WORLD_TEXT[s.world]?.title?.[lang]}</span>
      <h2 className="text-[28px] font-extrabold leading-tight">{lang === 'hi' && s.hi ? s.hi.title : s.title}</h2>
      <p className="text-[16px] text-[#5A4A3B]">{s.story?.[lang] || s.pitch}</p>
      <p className="text-[14px]">
        <b>{t.goals}:</b> {s.goals.map((g) => (lang === 'hi' && sb?.goals[g]?.labelHi) || sb?.goals[g]?.label || g).join(' · ')}
      </p>
      <p className="text-[14px]">
        <b>{t.safety}:</b> {s.safety.map((g) => (lang === 'hi' && sb?.safety[g]?.labelHi) || sb?.safety[g]?.label || g).join(' · ')}
      </p>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-bold text-[#6B5B4B]">{t.team}</span>
        <span className="flex flex-wrap gap-2">
          {s.team.map((m) => (
            <span key={m.name} className="rounded-full bg-[#F3EEFF] px-3 py-1 text-[13px] font-semibold">
              {m.emoji} {m.role[lang]}
            </span>
          ))}
        </span>
      </div>
      <Link href={`/playground/team/${s.id}`} className="self-start rounded-2xl px-5 py-3 text-[16px] font-extrabold text-white" style={{ background: tint }} data-testid="contest-build">
        {t.build} →
      </Link>
    </section>
  );
}

export function ContestMineCard({ mine, squad, signedIn, lang, next }: { mine: ContestMine | null; squad: { name: string; emoji: string } | null; signedIn: boolean; lang: Lang; next: string }) {
  const t = T[lang];
  if (!signedIn)
    return (
      <Link href={`/login?next=${encodeURIComponent(next)}`} className="self-start rounded-2xl bg-[#FFA41B] px-5 py-3 font-extrabold text-[#2A1E14] shadow-[0_4px_0_#C77700]">
        {t.signIn}
      </Link>
    );
  if (!squad)
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-[24px] bg-[#FFF1D6] p-4" data-testid="contest-nosquad">
        <p className="flex-1 text-[15px] font-semibold">{t.noSquad}</p>
        <Link href="/playground/squad" className="rounded-2xl bg-[#2C3A85] px-4 py-2.5 font-extrabold text-white">
          {t.openSquad}
        </Link>
      </div>
    );
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[24px] bg-[#EEF1FF] p-4 text-[#1F2A5C]" data-testid="contest-mine">
      <span className="text-3xl" aria-hidden>
        {squad.emoji}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="text-[17px]">{squad.name}</b>
        {mine ? (
          <span className="text-[14px] font-semibold">
            {t.mine(mine.score, mine.rank, mine.total)} · {t.left(mine.tries_left)}
          </span>
        ) : null}
      </span>
    </div>
  );
}

export function ContestBoard({ rows, squad, lang }: { rows: ContestBoardRow[]; squad: { name: string } | null; lang: Lang }) {
  const t = T[lang];
  return (
    <section className="flex flex-col gap-3 rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] p-5" aria-labelledby="cb-h">
      <h2 id="cb-h" className="flex items-center gap-2 text-[20px] font-extrabold">
        <Trophy className="h-5 w-5 text-[#C77700]" aria-hidden /> {t.board}
      </h2>
      {!rows.length ? (
        <p className="rounded-2xl border-2 border-dashed border-[#EADFCC] p-5 text-center text-[15px] text-[#6B5B4B]">{t.empty}</p>
      ) : (
        <ol className="flex flex-col gap-1.5" data-testid="contest-board">
          {rows.map((r) => {
            const me = squad?.name === r.name;
            return (
              <li key={r.rank} className={cn('flex items-center gap-3 rounded-2xl px-3 py-2', me ? 'bg-[#FFF1D6]' : r.rank <= 3 ? 'bg-[#FBF6EC]' : '')}>
                <span className="w-7 text-center text-[16px] font-extrabold">{r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank}</span>
                <span className="text-xl" aria-hidden>
                  {r.emoji}
                </span>
                <span className="min-w-0 flex-1 truncate font-bold">
                  {r.name}
                  {me && <span className="ml-2 text-[12px] font-semibold text-[#7A4B00]">({t.you})</span>}
                </span>
                {r.safe && <ShieldCheck className="h-4 w-4 text-[#146C45]" aria-label={t.safe} />}
                <b className="tabular-nums">{r.score}</b>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** "3 days 4 hours" until a moment. */
export function timeLeft(iso: string, lang: Lang, now = Date.now()) {
  const ms = Math.max(0, Date.parse(iso) - now);
  const d = Math.floor(ms / 864e5);
  const h = Math.floor((ms % 864e5) / 36e5);
  const m = Math.floor((ms % 36e5) / 6e4);
  if (lang === 'hi') return d ? `${d} दिन ${h} घंटे` : h ? `${h} घंटे ${m} मिनट` : `${m} मिनट`;
  return d ? `${d} day${d === 1 ? '' : 's'} ${h} hour${h === 1 ? '' : 's'}` : h ? `${h} hour${h === 1 ? '' : 's'} ${m} min` : `${m} min`;
}
