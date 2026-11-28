import React from 'react';
import Link from 'next/link';
import { Heart, Repeat2 } from 'lucide-react';
import { FREE_WORLD_TEXT } from '@/lib/agentkit';
import type { GalleryItem } from '@/lib/playground/gallery';
import type { Lang } from '@/lib/playground/i18n';
import { cn } from '@/lib/cn';

const BY = { en: 'by', hi: 'बनाया' };

/** One agent in the gallery (and soon the Store). */
export function GalleryCard({ g, lang }: { g: GalleryItem; lang: Lang }) {
  return (
    <Link href={`/playground/gallery/${g.id}`} className="al-lift flex h-full flex-col overflow-hidden rounded-[28px] border-2 border-[#EADFCC] bg-[#FFFFFF] text-[#2A1E14]">
      <span className={cn('pg2-art relative flex h-36 items-center justify-center text-[64px]', `pg2-tint-${g.tint}`)} aria-hidden>
        <span className="pg2-emoji">{g.emoji}</span>
        <span className="absolute left-3 top-3 rounded-full bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-extrabold text-[#2A1E14]">{FREE_WORLD_TEXT[g.world]?.title[lang] || g.world}</span>
      </span>
      <span className="flex flex-1 flex-col gap-1.5 p-4 sm:p-5">
        <span className="text-xl font-extrabold leading-snug">{g.title}</span>
        <span className="text-sm text-[#5A4A3B]">{g.tagline}</span>
        <span className="mt-auto flex items-center justify-between pt-3 text-xs text-[#6B5B4B]">
          <span>
            {BY[lang]} <b className="text-[#2A1E14]">{g.creator_name}</b>
          </span>
          <span className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Heart className="h-3.5 w-3.5" aria-hidden /> {g.likes}
            </span>
            <span className="inline-flex items-center gap-1">
              <Repeat2 className="h-3.5 w-3.5" aria-hidden /> {g.remixes}
            </span>
          </span>
        </span>
      </span>
    </Link>
  );
}

