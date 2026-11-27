import React, { useEffect, useRef } from 'react';
import type { Mission, SandboxDef, Trace } from '@/lib/agentkit';
import type { Lang } from '@/lib/playground/i18n';
import { Tiko } from './Tiko';
import { cn } from '@/lib/cn';

/**
 * A world for message-based sandboxes (the school library): the people who
 * write in on the left, the agent's replies on the right, and its tool use
 * and safety stops as small chips, up to the moment shown.
 */

const T = {
  en: { title: 'Library desk', waiting: 'Press Run: students will start asking.', agent: 'Your agent' },
  hi: { title: 'लाइब्रेरी काउंटर', waiting: 'Run दबाओ: छात्र सवाल पूछना शुरू करेंगे।', agent: 'तुम्हारा एजेंट' },
};

export function ChatWorld({ trace, at, sandbox, mission, lang, title, icon = '📚', top, chatHeight = 'h-[340px]' }: { trace: Trace; at: number; sandbox: SandboxDef<any>; mission: Mission; lang: Lang; title?: string; icon?: string; top?: React.ReactNode; chatHeight?: string }) {
  const t = T[lang];
  const shown = trace.slice(0, at + 1);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [at]);
  const toolLabel = (n: string) => (lang === 'hi' && sandbox.toolLabelsHi?.[n]) || sandbox.tools[n]?.label || n.replace(/_/g, ' ');
  const items = shown.filter((e) => e.t === 'event' || e.t === 'say' || e.t === 'tool' || e.t === 'blocked' || e.t === 'ask');
  const people = Array.from(new Set(mission.events(1, sandbox.create(1)).map((e) => String(e.from || '')).filter(Boolean)));
  return (
    <div className={cn('pg-world flex flex-col bg-[var(--pg-sky,#d6e4ff)]/40', top ? '' : chatHeight)}>
      <div className="flex items-center gap-2 border-b border-line bg-card/80 px-3 py-2">
        <span aria-hidden>{icon}</span>
        <span className="text-sm font-extrabold text-heading">{title || t.title}</span>
        <span className="ml-auto flex -space-x-1.5" aria-hidden>
          {people.map((p) => (
            <span key={p} className="grid h-6 w-6 place-items-center rounded-full border-2 border-card bg-secondary-soft text-[10px] font-extrabold text-heading" title={p}>
              {p[0]}
            </span>
          ))}
        </span>
      </div>
      {top}
      <div className={cn('flex flex-1 flex-col gap-2 overflow-y-auto p-3', top && 'h-[190px] flex-none')} aria-live="polite">
        {!items.length && (
          <div className="m-auto flex flex-col items-center gap-2 text-center">
            <Tiko size={72} mood="idle" tool="none" />
            <p className="text-sm text-muted">{t.waiting}</p>
          </div>
        )}
        {items.map((e, i) => {
          if (e.t === 'event')
            return (
              <div key={i} className="pg-pop flex max-w-[85%] items-end gap-2 self-start">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-secondary-soft text-xs font-extrabold text-heading" aria-hidden>
                  {e.event.from ? String(e.event.from)[0] : '🔔'}
                </span>
                <p className="rounded-2xl rounded-bl-sm bg-card px-3 py-2 text-sm text-heading shadow-sm">
                  <b className="block text-xs text-muted">{e.event.from}</b>
                  {e.event.text}
                </p>
              </div>
            );
          if (e.t === 'say' || e.t === 'ask')
            return (
              <p key={i} className="pg-pop max-w-[85%] self-end rounded-2xl rounded-br-sm bg-[#5B3F9E] px-3 py-2 text-sm text-[#FFF8EE] shadow-sm">
                <b className="block text-xs opacity-80">🤖 {t.agent}</b>
                {e.text}
              </p>
            );
          if (e.t === 'tool')
            return (
              <span key={i} className={cn('pg-pop self-end rounded-full border px-2.5 py-0.5 text-xs font-semibold', e.ok ? 'border-success/40 bg-success/10 text-heading' : 'border-danger/40 bg-danger/10 text-heading')}>
                🔧 {toolLabel(e.tool)}
                {e.ok ? '' : ` · ${e.error}`}
              </span>
            );
          return (
            <span key={i} className="pg-pop self-end rounded-full border border-danger/40 bg-danger/10 px-2.5 py-0.5 text-xs font-semibold text-heading">
              🛡 {e.t === 'blocked' ? e.reason : ''}
            </span>
          );
        })}
        <div ref={end} />
      </div>
    </div>
  );
}
