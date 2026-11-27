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
    <Link href={`/playground/gallery/${g.id}`} className="pg2-card flex h-full flex-col overflow-hidden rounded-3xl border-2 border-line bg-card">
      <span className={cn('pg2-art relative flex h-32 items-center justify-center text-6xl', `pg2-tint-${g.tint}`)} aria-hidden>
        <span className="pg2-emoji">{g.emoji}</span>
        <span className="absolute bottom-2 left-3 rounded-full bg-card/90 px-2 py-0.5 text-[11px] font-bold text-heading">{FREE_WORLD_TEXT[g.world]?.title[lang] || g.world}</span>
      </span>
      <span className="flex flex-1 flex-col gap-1 p-4">
        <span className="text-lg font-extrabold leading-snug text-heading">{g.title}</span>
        <span className="text-sm text-body">{g.tagline}</span>
        <span className="mt-auto flex items-center justify-between pt-2 text-xs text-muted">
          <span>
            {BY[lang]} <b className="text-heading">{g.creator_name}</b>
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

