// A click-to-play YouTube embed (trailers and author intros, COURSE_LIBRARY_PLAN.md §10.4).
// Nothing from YouTube loads until the visitor presses play: a still frame and a
// play button stand in, so the page stays fast and no third-party request is made
// just by visiting. Uses the privacy-enhanced youtube-nocookie host.
import React from 'react';
import { Play } from 'lucide-react';

export function youtubeId(url: string | null | undefined): string | null {
  const u = String(url || '').trim();
  const m =
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(u) ||
    /^([A-Za-z0-9_-]{11})$/.exec(u);
  return m ? m[1] : null;
}

export const VideoFacade: React.FC<{ url: string; title: string; className?: string }> = ({ url, title, className = '' }) => {
  const id = youtubeId(url);
  const [playing, setPlaying] = React.useState(false);
  if (!id) return null;
  return (
    <div className={`relative aspect-video w-full overflow-hidden rounded-card border border-line bg-black ${className}`}>
      {playing ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="absolute inset-0 h-full w-full"
        />
      ) : (
        <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0 h-full w-full focus-ring" aria-label={`Play: ${title}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- YouTube still frame */}
          <img
            src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover opacity-90 transition-opacity group-hover:opacity-100"
          />
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-white/95 text-[#111827] shadow-[var(--shadow-pop)] transition-transform group-hover:scale-105">
              <Play size={28} aria-hidden fill="currentColor" />
            </span>
          </span>
        </button>
      )}
    </div>
  );
};
