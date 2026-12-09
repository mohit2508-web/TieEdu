import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

const useIso = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export type NavTab = { href: string; label: string; icon?: LucideIcon; match?: (path: string) => boolean };

/**
 * Header tabs with a brass underline that slides to the active tab (and
 * follows the pointer on hover). `tone` is the header background.
 */
export default function NavTabs({ tabs, tone = 'dark', label = 'Main', className = '' }: { tabs: NavTab[]; tone?: 'dark' | 'light'; label?: string; className?: string }) {
  const router = useRouter();
  const box = useRef<HTMLElement>(null);
  const refs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [bar, setBar] = useState<{ left: number; width: number; on: boolean }>({ left: 0, width: 0, on: false });
  const isOn = (t: NavTab) => (t.match ? t.match(router.pathname) : router.pathname === t.href || router.pathname.startsWith(`${t.href}/`));
  const active = tabs.findIndex(isOn);
  const place = (i: number) => {
    const el = refs.current[i];
    if (!el) return setBar((b) => ({ ...b, on: false }));
    setBar({ left: el.offsetLeft + 10, width: el.offsetWidth - 20, on: true });
  };
  useIso(() => place(active), [active, router.pathname]);
  useEffect(() => {
    const f = () => place(active);
    window.addEventListener('resize', f);
    document.fonts?.ready.then(f).catch(() => {});
    return () => window.removeEventListener('resize', f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  const dark = tone === 'dark';
  return (
    <nav ref={box} aria-label={label} className={`relative flex h-full items-stretch ${className}`} onMouseLeave={() => place(active)}>
      {tabs.map((t, i) => {
        const on = i === active;
        return (
          <Link
            key={t.href}
            href={t.href}
            ref={(el) => {
              refs.current[i] = el;
            }}
            aria-current={on ? 'page' : undefined}
            onMouseEnter={() => place(i)}
            className={`relative inline-flex items-center gap-2 px-3.5 text-sm font-medium transition-colors ${dark ? (on ? 'text-white' : 'text-[#A9B3C4] hover:text-white') : on ? 'text-ink' : 'text-ink-soft hover:text-ink'}`}
          >
            {t.icon && <t.icon aria-hidden className="h-4 w-4 opacity-80" />}
            {t.label}
          </Link>
        );
      })}
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-0 h-[2px] rounded-full bg-gradient-to-r from-brass-light to-brass transition-all duration-300 ease-[cubic-bezier(.2,.7,.2,1)]"
        style={{ left: bar.left, width: bar.width, opacity: bar.on ? 1 : 0 }}
      />
    </nav>
  );
}

/** A segmented control with a sliding white thumb (filters like Upcoming / Completed). */
export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [th, setTh] = useState({ left: 3, width: 0 });
  const i = Math.max(0, options.findIndex((o) => o.value === value));
  useIso(() => {
    const el = refs.current[i];
    if (el) setTh({ left: el.offsetLeft, width: el.offsetWidth });
  }, [i, options.length]);
  useEffect(() => {
    document.fonts?.ready.then(() => {
      const el = refs.current[i];
      if (el) setTh({ left: el.offsetLeft, width: el.offsetWidth });
    }).catch(() => {});
  }, [i]);
  return (
    <div role="tablist" aria-label={label} className="relative inline-flex rounded-xl bg-sand p-[3px] ring-1 ring-inset ring-rule/60">
      <span aria-hidden className="absolute bottom-[3px] top-[3px] rounded-[9px] bg-card shadow-card transition-all duration-300 ease-[cubic-bezier(.2,.7,.2,1)]" style={{ left: th.left, width: th.width }} />
      {options.map((o, k) => (
        <button
          key={o.value}
          ref={(el) => {
            refs.current[k] = el;
          }}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={`relative z-[1] rounded-[9px] px-3.5 py-1.5 text-[13.5px] font-medium transition-colors ${o.value === value ? 'text-ink' : 'text-ink-soft hover:text-ink'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
