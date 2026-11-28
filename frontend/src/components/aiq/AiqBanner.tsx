import React, { useEffect, useState } from 'react';
import { aiqInfo } from '@/lib/aiqApi';

/**
 * The war-room message (AIQ_NEXT_LEVEL_PLAN.md §3.4), e.g. "Server busy, your
 * answers are safe". Read from /api/aiq every minute; hidden when there is none.
 */
export const AiqBanner: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [b, setB] = useState<{ text: string; level: 'info' | 'warn' } | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => aiqInfo().then((i) => { if (alive) setB(i.banner || null); }).catch(() => {});
    load();
    const t = window.setInterval(load, 60_000);
    return () => { alive = false; window.clearInterval(t); };
  }, []);
  if (!b) return null;
  return (
    <p
      role="status"
      className={`rounded-xl px-4 py-3 text-sm font-semibold ${b.level === 'warn' ? 'bg-[#F84109]/15 text-[#FFB59A]' : 'bg-[#3CC8B4]/10 text-[#9EE8DD]'} ${className}`}
    >
      {b.text}
    </p>
  );
};
