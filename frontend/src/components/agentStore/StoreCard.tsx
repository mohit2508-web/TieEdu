import React from 'react';
import Link from 'next/link';
import { BarChart3, Code2, GraduationCap, Headphones, Settings2, ShieldCheck, ShoppingBag, Sprout, type LucideIcon } from 'lucide-react';
import { STORE_CATEGORIES } from '@/lib/agentkit';
import { coverOf, pct, type StoreListing } from '@/lib/agentStore';
import { cn } from '@/lib/cn';

/** Editorial Agent Store pieces (plan §17, phase E; premium redesign 2026-11-28). */

export const CATEGORY_ICON: Record<string, LucideIcon> = {
  support: Headphones,
  sales: ShoppingBag,
  data: BarChart3,
  education: GraduationCap,
  dev: Code2,
  security: ShieldCheck,
  ops: Settings2,
  fun: Sprout,
};

export const catLabel = (id: string) => STORE_CATEGORIES.find((c) => c.id === id)?.label || id;

/** The solid-colour cover: a young maker's agent shows its own emoji, a Pro agent its category's mark. */
export function StoreCover({ l, className, iconSize = 76, label = true }: { l: StoreListing; className?: string; iconSize?: number; label?: boolean }) {
  const Icon = CATEGORY_ICON[l.category] || Sprout;
  return (
    <div className={cn('overflow-hidden rounded-[22px]', className)} style={{ background: coverOf(l.category) }}>
      <div className="al-cover relative grid h-full w-full place-items-center">
        {l.kind === 'kid' ? (
          <span className="leading-none" style={{ fontSize: iconSize }} aria-hidden>
            {l.emoji}
          </span>
        ) : (
          <Icon className="text-[#FAF6EF]" style={{ width: iconSize, height: iconSize }} strokeWidth={1.1} aria-hidden />
        )}
        {label && (
          <span className="absolute bottom-3.5 left-4 text-xs font-semibold uppercase tracking-[1.5px] text-[#FAF6EF]/90">
            {l.kind === 'kid' ? 'Young maker' : catLabel(l.category)}
          </span>
        )}
      </div>
    </div>
  );
}

export function testedLine(l: StoreListing) {
  const v = l.verification;
  return v.kind === 'L2' ? `Tested · ${pct(v.task_rate)} tasks right` : `${v.passed.length} mission${v.passed.length === 1 ? '' : 's'} passed`;
}

/** One agent on the shelf. */
export function StoreCard({ l }: { l: StoreListing }) {
  return (
    <Link href={`/agent-store/${l.id}`} className="al-item flex flex-col gap-4 text-[#1C1712] focus-visible:outline-offset-4" data-testid="store-card">
      <StoreCover l={l} className="aspect-[4/3]" />
      <span className="flex flex-col gap-1.5">
        <span className="al-title al-serif text-[30px] leading-[1.05]">{l.title}</span>
        <span className="text-[15px] leading-relaxed text-[#4A4037]">{l.summary}</span>
        <span className="text-[13px] text-[#776A5C]">
          {testedLine(l)} · by {l.creator_name}
        </span>
      </span>
    </Link>
  );
}
