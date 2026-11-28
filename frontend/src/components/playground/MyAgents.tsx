import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Copy, Plus, Trash2 } from 'lucide-react';
import type { KidAgent } from '@/lib/agentkit';
import { FREE_WORLD_TEXT } from '@/lib/agentkit';
import { deleteAgent, duplicateAgent, listAgents, onAgentsChange, syncAgents } from '@/lib/playground/agents';
import type { Lang } from '@/lib/playground/i18n';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';

/** "My Agents" on the playground home (plan §17, phase B): New agent first, like MakeCode's New Project. */

const T = {
  en: {
    title: 'My agents',
    sub: 'Build anything you like. Your agents are saved on this device',
    subAccount: 'and on your account',
    newAgent: 'New agent',
    gallery: 'See what others built',
    newSub: 'Start from a blank world',
    copy: 'Make a copy',
    del: 'Delete',
    confirm: (n: string) => `Delete "${n}"? This cannot be undone.`,
    cancel: 'Cancel',
    ago: (d: string) => d,
  },
  hi: {
    title: 'मेरे एजेंट',
    sub: 'जो चाहो बनाओ। तुम्हारे एजेंट इस डिवाइस पर सेव होते हैं',
    subAccount: 'और तुम्हारे अकाउंट में',
    newAgent: 'नया एजेंट',
    gallery: 'देखो दूसरों ने क्या बनाया',
    newSub: 'खाली दुनिया से शुरू करो',
    copy: 'कॉपी बनाओ',
    del: 'हटाओ',
    confirm: (n: string) => `"${n}" हटाएँ? यह वापस नहीं आएगा।`,
    cancel: 'रहने दो',
    ago: (d: string) => d,
  },
};

function when(iso: string, lang: Lang) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  const rtf = new Intl.RelativeTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', { numeric: 'auto' });
  if (s < 60) return rtf.format(0, 'second');
  if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute');
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
  return rtf.format(-Math.round(s / 86400), 'day');
}

export function MyAgents({ lang }: { lang: Lang }) {
  const t = T[lang];
  const { user, loading } = useAuth();
  const [agents, setAgents] = useState<KidAgent[]>([]);
  const [confirm, setConfirm] = useState<KidAgent | null>(null);

  useEffect(() => {
    const read = () => setAgents(listAgents());
    read();
    return onAgentsChange(read);
  }, []);
  useEffect(() => {
    if (!loading) void syncAgents(!!user);
  }, [loading, user]);

  return (
    <section className="flex flex-col gap-4" aria-labelledby="pg-my-agents">
      <div>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="pg-my-agents" className="text-[32px] font-extrabold leading-none tracking-[-1px] text-[#2A1E14] sm:text-[38px]">
            {t.title}
          </h2>
          <Link href="/playground/gallery" className="font-bold text-link">
            {t.gallery} →
          </Link>
        </div>
        <p className="text-sm text-body">
          {t.sub}
          {user ? ` ${t.subAccount}` : ''}.
        </p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <li>
          <Link href="/playground/new" className="pg2-card flex h-full min-h-[190px] flex-col items-center justify-center gap-2 rounded-3xl bg-[#5B3F9E] p-5 text-center text-[#FFF8EE] shadow-[0_6px_0_rgb(67_46_120)]">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-[#FFF8EE] text-[#5B3F9E]">
              <Plus className="h-9 w-9" strokeWidth={3} aria-hidden />
            </span>
            <span className="text-xl font-extrabold">{t.newAgent}</span>
            <span className="text-sm opacity-90">{t.newSub}</span>
          </Link>
        </li>
        {agents.map((a) => (
          <li key={a.id} className="group relative">
            <Link href={`/playground/a/${a.id}`} className="pg2-card flex h-full flex-col overflow-hidden rounded-3xl border-2 border-line bg-card">
              <span className={cn('pg2-art flex h-28 items-center justify-center text-6xl', `pg2-tint-${a.tint}`)} aria-hidden>
                <span className="pg2-emoji">{a.emoji}</span>
              </span>
              <span className="flex flex-col gap-0.5 p-4">
                <span className="truncate text-lg font-extrabold text-heading">{a.name}</span>
                <span className="text-xs text-muted">
                  {FREE_WORLD_TEXT[a.world]?.title[lang] || a.world} · {when(a.updated_at, lang)}
                </span>
              </span>
            </Link>
            <div className="absolute right-2 top-2 flex gap-1 opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
              <button type="button" onClick={() => duplicateAgent(a.id)} className="grid h-9 w-9 place-items-center rounded-full bg-card/95 text-heading shadow-sm hover:bg-card" aria-label={`${t.copy}: ${a.name}`} title={t.copy}>
                <Copy className="h-4 w-4" aria-hidden />
              </button>
              <button type="button" onClick={() => setConfirm(a)} className="grid h-9 w-9 place-items-center rounded-full bg-card/95 text-danger shadow-sm hover:bg-card" aria-label={`${t.del}: ${a.name}`} title={t.del}>
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {confirm && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-heading/40 p-4" role="dialog" aria-modal="true" aria-labelledby="pg-del-title" onKeyDown={(e) => e.key === 'Escape' && setConfirm(null)}>
          <div className="pg-pop flex w-full max-w-sm flex-col gap-4 rounded-3xl bg-card p-6 shadow-xl">
            <p id="pg-del-title" className="text-body-md font-semibold text-heading">
              {t.confirm(confirm.name)}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" autoFocus onClick={() => setConfirm(null)} className="rounded-xl border border-line px-4 py-2 font-semibold text-heading">
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteAgent(confirm.id);
                  setConfirm(null);
                }}
                className="rounded-xl bg-danger px-4 py-2 font-bold text-white"
              >
                {t.del}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
