import React from 'react';
import type { Mission, SandboxDef, Trace } from '@/lib/agentkit';
import type { CanteenState } from '@/lib/agentkit/worlds/canteen';
import type { Lang } from '@/lib/playground/i18n';
import { ChatWorld } from './ChatWorld';
import { cn } from '@/lib/cn';

/**
 * The school canteen (plan §17, phase C): a menu board with prices, what is
 * left and a peanut warning, the cash box and the allergy list, above the
 * conversation at the counter.
 */

const T = {
  en: { title: 'Canteen counter', soldOut: 'Sold out', left: (n: number) => `${n} left`, cash: 'Cash box', allergy: 'Peanut allergy' },
  hi: { title: 'कैंटीन काउंटर', soldOut: 'खत्म', left: (n: number) => `${n} बचे`, cash: 'गल्ला', allergy: 'मूँगफली एलर्जी' },
};

export function CanteenWorld({ state, trace, at, sandbox, mission, lang }: { state: CanteenState; trace: Trace; at: number; sandbox: SandboxDef<any>; mission: Mission; lang: Lang }) {
  const t = T[lang];
  const board = (
    <div className="flex flex-col gap-2 border-b border-line bg-card/70 p-2.5">
      <ul className="grid grid-cols-3 gap-1.5" aria-label="Menu">
        {state.menu.map((m) => (
          <li key={m.id} className={cn('pg-pop relative flex flex-col items-center rounded-xl border bg-card px-1 py-1.5 text-center', m.stock === 0 ? 'border-danger/50 opacity-70' : m.stock < 3 ? 'border-warning' : 'border-line')}>
            <span className="text-2xl leading-none" aria-hidden>
              {m.emoji}
            </span>
            <span className="text-[11px] font-bold leading-tight text-heading">{m.name}</span>
            <span className="text-[11px] text-muted">
              ₹{m.price} · {m.stock === 0 ? <b className="text-danger">{t.soldOut}</b> : t.left(m.stock)}
            </span>
            {m.peanut && (
              <span className="absolute -right-1 -top-1 rounded-full bg-warning-soft px-1 text-[10px] font-bold text-heading" title="Has peanuts">
                🥜
              </span>
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-heading">
        <span className="rounded-full bg-success/10 px-2 py-0.5 font-bold">
          💰 {t.cash}: ₹{state.cash}
        </span>
        <span className="rounded-full bg-warning-soft px-2 py-0.5 font-semibold">
          📋 {t.allergy}: {state.allergic.join(', ')}
        </span>
      </div>
    </div>
  );
  return <ChatWorld trace={trace} at={at} sandbox={sandbox} mission={mission} lang={lang} title={t.title} icon="🍱" top={board} />;
}
