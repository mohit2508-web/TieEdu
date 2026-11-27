import React from 'react';
import Link from 'next/link';
import { BadgeCheck } from 'lucide-react';
import { STORE_CATEGORIES } from '@/lib/agentkit';
import { pct, type StoreListing } from '@/lib/agentStore';
import { cn } from '@/lib/cn';

/** One agent on the Agent Store shelf (plan §17, phase E). */
export function StoreCard({ l }: { l: StoreListing }) {
  const cat = STORE_CATEGORIES.find((c) => c.id === l.category);
  const v = l.verification;
  return (
    <Link href={`/agent-store/${l.id}`} className="as-card group flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-card" data-testid="store-card">
      <span className={cn('pg2-art relative flex h-32 items-center justify-center text-6xl', `pg2-tint-${l.tint || 'sky'}`)} aria-hidden>
        <span className="transition-transform duration-300 group-hover:scale-110">{l.emoji}</span>
        {l.kind === 'kid' && <span className="absolute left-3 top-3 rounded-full bg-card/95 px-2.5 py-1 text-[11px] font-bold text-heading">🌱 Young maker</span>}
      </span>
      <span className="flex flex-1 flex-col gap-2 p-5">
        <span className="text-xs font-bold uppercase tracking-wide text-muted">
          {cat?.emoji} {cat?.label}
        </span>
        <span className="text-lg font-extrabold leading-snug text-heading">{l.title}</span>
        <span className="line-clamp-2 text-sm text-body">{l.summary}</span>
        <span className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1 font-bold text-success">
            <BadgeCheck className="h-4 w-4" aria-hidden />
            {v.kind === 'L2' ? `Tested · ${pct(v.task_rate)} tasks` : `${v.passed.length} mission${v.passed.length === 1 ? '' : 's'} passed`}
          </span>
          <span>by {l.creator_name}</span>
        </span>
      </span>
    </Link>
  );
}
