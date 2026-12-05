import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { X } from 'lucide-react';
import { useFestival } from '@/lib/festival';
import { AIQ_DATES, timeLeft } from '@/lib/aiqApi';

const ENDS = '2027-01-01T19:45:00+05:30';
const istDay = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const KEY = () => `tieedu_aiq_bar_hidden_${istDay()}`;
const HIDDEN_ON = ['/aiq/test', '/admin', '/school', '/track', '/tpo', '/parent'];

function line(now: number): { text: string; short: string; cta: string; href: string } {
  const t = (iso: string) => new Date(iso).getTime();
  if (now < t(AIQ_DATES.registration_opens)) return { text: 'AIQ India 2027 · National AI Quiz · Registrations open 26 Nov', short: 'AIQ India · opens 26 Nov', cta: 'Learn more', href: '/aiq' };
  if (now < t(AIQ_DATES.test_opens)) {
    const d = timeLeft(AIQ_DATES.test_opens, now);
    const left = d.days > 0 ? `${d.days} day${d.days === 1 ? '' : 's'} to go` : 'Tomorrow, 11 am';
    return { text: `AIQ India 2027 · National AI Quiz · Fri 1 Jan · ${left} · Free`, short: `AIQ India · ${left}`, cta: 'Register free', href: '/aiq/register' };
  }
  if (now <= t(AIQ_DATES.last_start)) return { text: 'AIQ India 2027 is LIVE · Start your test by 1:35 pm', short: 'AIQ test is LIVE', cta: 'Start now', href: '/aiq/dashboard' };
  return { text: 'AIQ India 2027 · Results at 3:30 pm · Grand Finale live from 4:30 pm', short: 'AIQ Grand Finale today', cta: 'Watch', href: '/aiq' };
}

/** Thin AIQ strip above the nav until the evening of 1 Jan. Uses the same header slot as the festival bar. */
export const AiqBar: React.FC = () => {
  const router = useRouter();
  const festival = useFestival();
  const [now, setNow] = useState<number | null>(null);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    setNow(Date.now());
    try { setHidden(sessionStorage.getItem(KEY()) === '1'); } catch { setHidden(false); }
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const path = router.pathname;
  const show = now !== null && !hidden && !festival.active && now < new Date(ENDS).getTime() && !HIDDEN_ON.some((p) => path === p || path.startsWith(`${p}/`));

  useEffect(() => {
    if (!show) return;
    const el = document.documentElement;
    el.dataset.festivalBar = 'on';
    return () => { delete el.dataset.festivalBar; };
  }, [show]);

  if (!show || now === null) return null;
  const l = line(now);
  return (
    <div className="festival-bar" style={{ background: '#305EFF', color: '#FFFFFF', animation: 'none' }} role="region" aria-label="AIQ India 2027">
      <span className="hidden sm:inline">{l.text}</span>
      <span className="sm:hidden">{l.short}</span>
      <Link href={l.href} style={{ color: '#FFFFFF', textDecoration: 'underline', textUnderlineOffset: 3 }}>{l.cta} →</Link>
      <button type="button" className="festival-bar__close" aria-label="Hide the AIQ bar for today" onClick={() => {
        try { sessionStorage.setItem(KEY(), '1'); } catch { /* private mode */ }
        setHidden(true);
      }}>
        <X size={14} />
      </button>
    </div>
  );
};
