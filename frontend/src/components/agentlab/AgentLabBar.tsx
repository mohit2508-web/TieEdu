import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { BadgeCheck, Code2, LayoutGrid, Gamepad2, Star, Store, Swords } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { serif } from '@/lib/agentlab/fonts';
import { cn } from '@/lib/cn';

/**
 * The Agent Lab's own top bar (and phone tab bar). The Playground, Gallery,
 * Agent Store and Pro Studio sit outside the site shell (navConfig), so they
 * feel like one app instead of pages of the main site.
 *
 * `play` is the bright children's look; `store` is the light editorial look
 * for companies and the Pro Studio.
 */

const TABS = [
  { href: '/playground', label: 'Playground', hi: 'प्लेग्राउंड', icon: Gamepad2, match: (p: string) => p === '/playground' || p.startsWith('/playground/new') || p.startsWith('/playground/a/') || p.startsWith('/playground/m/') },
  { href: '/playground/gallery', label: 'Gallery', hi: 'गैलरी', icon: LayoutGrid, match: (p: string) => p.startsWith('/playground/gallery') },
  { href: '/playground/arcade', label: 'Arcade', hi: 'आर्केड', icon: Swords, match: (p: string) => p.startsWith('/playground/arcade') },
  { href: '/agent-store', label: 'Agent Store', hi: 'एजेंट स्टोर', icon: Store, match: (p: string) => p.startsWith('/agent-store') },
  { href: '/studio', label: 'Pro Studio', hi: 'Pro Studio', icon: Code2, match: (p: string) => p.startsWith('/studio') },
];
/** Phone only: the Passport is the fifth tab (on wide screens it is the level chip). */
const PASSPORT_TAB = { href: '/agent-lab', label: 'Passport', hi: 'पासपोर्ट', icon: BadgeCheck, match: (p: string) => p.startsWith('/agent-lab') };

export function AgentLabBar({
  variant = 'play',
  lang = 'en',
  onToggleLang,
  stars,
  action,
  label = 'Agent Store',
  level,
}: {
  variant?: 'play' | 'store';
  lang?: 'en' | 'hi';
  onToggleLang?: () => void;
  stars?: number;
  /** The store's right-hand call to action. */
  action?: { href: string; label: string };
  /** The serif name beside the logo on the `store` variant. */
  label?: string;
  /** The learner's level from their Lab account; shown as a chip that opens the Passport. */
  level?: number;
}) {
  const { pathname, asPath } = useRouter();
  const { user, loading } = useAuth();
  const play = variant === 'play';
  const initial = (user?.name || '?').trim().charAt(0).toUpperCase();

  return (
    <>
      <a href="#al-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-[#FFFFFF] focus:px-3 focus:py-2 focus:text-[#1C1712]">
        Skip to content
      </a>
      <header className={cn(serif.variable, 'al-bar sticky top-0 z-40 border-b backdrop-blur', play ? 'al-bar-play' : 'al-bar-store')} style={{ paddingTop: 'var(--safe-top)' }}>
        <div className="mx-auto flex max-w-[1280px] items-center gap-3 px-4 py-2.5 sm:gap-6 sm:px-8 sm:py-3">
          <Link href="/" className="flex shrink-0 items-baseline gap-2" aria-label="TiEEdu home">
            <span className="text-[22px] font-extrabold tracking-tight text-[#F84109]">TiEEdu</span>
            {play ? (
              <span className="hidden rounded-full bg-[#5B3F9E] px-2.5 py-1 text-[11px] font-bold tracking-wide text-white min-[400px]:inline">AGENT LAB</span>
            ) : (
              <span className="al-serif hidden text-[24px] leading-none text-[#1C1712] min-[400px]:inline">{label}</span>
            )}
          </Link>

          <nav aria-label="Agent Lab" className={cn('hidden md:flex', play ? 'gap-1 rounded-2xl bg-[#F3E8D6] p-1' : 'gap-6')}>
            {TABS.map((t) => {
              const on = t.match(pathname);
              return (
                <Link
                  key={t.href}
                  href={t.href}
                  aria-current={on ? 'page' : undefined}
                  className={cn(
                    'text-[15px] transition',
                    play
                      ? cn('rounded-xl px-3.5 py-2 font-semibold', on ? 'bg-[#FFFFFF] text-[#2A1E14] shadow-sm' : 'text-[#5A4A3B] hover:text-[#2A1E14]')
                      : cn('border-b py-1', on ? 'border-[#1C1712] font-semibold text-[#1C1712]' : 'border-transparent text-[#5C5046] hover:text-[#1C1712]')
                  )}
                >
                  {lang === 'hi' ? t.hi : t.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            {play && typeof stars === 'number' && (
              <span className="flex items-center gap-1.5 rounded-full border border-[#EADFCC] bg-[#FFFFFF] px-3 py-1.5 text-sm font-bold text-[#2A1E14]" title={lang === 'hi' ? 'तुम्हारे स्टार' : 'Your stars'}>
                <Star className="h-4 w-4 fill-[#FFA41B] text-[#C77700]" aria-hidden /> {stars}
                <span className="sr-only">{lang === 'hi' ? 'स्टार' : 'stars'}</span>
              </span>
            )}
            {play && typeof level === 'number' && (
              <Link href="/agent-lab" className="hidden items-center gap-1.5 rounded-full bg-[#5B3F9E] px-3 py-1.5 text-sm font-bold text-white sm:flex" data-testid="bar-level">
                <BadgeCheck className="h-4 w-4" aria-hidden /> {lang === 'hi' ? 'लेवल' : 'Level'} {level}
              </Link>
            )}
            {onToggleLang && (
              <button type="button" onClick={onToggleLang} className="grid h-11 min-w-11 place-items-center rounded-full border border-[#EADFCC] bg-[#FFFFFF] px-3 text-sm font-bold text-[#2A1E14]" aria-label={lang === 'en' ? 'हिंदी में देखें' : 'View in English'}>
                {lang === 'en' ? 'हिं' : 'EN'}
              </button>
            )}
            {action && (
              <Link href={action.href} className="hidden rounded-full bg-[#1C1712] px-5 py-2.5 text-[15px] font-semibold text-[#FAF6EF] transition hover:bg-[#3A2F25] sm:inline-flex">
                {action.label}
              </Link>
            )}
            {!loading &&
              (user ? (
                <Link href="/account" className={cn('grid h-11 w-11 place-items-center rounded-full border', play ? 'border-[#EADFCC] bg-[#FFFFFF]' : 'border-[#DCD1C0] bg-[#FFFDF9]')} aria-label="Your account">
                  <span className={cn('grid h-8 w-8 place-items-center rounded-full text-sm font-extrabold', play ? 'bg-[#FFA41B] text-[#2A1E14]' : 'bg-[#1C1712] text-[#FAF6EF]')}>{initial}</span>
                </Link>
              ) : (
                <Link href={`/login?next=${encodeURIComponent(asPath)}`} className="rounded-full px-3 py-2 text-[15px] font-semibold text-[#1C1712] underline-offset-4 hover:underline">
                  {lang === 'hi' ? 'साइन इन' : 'Sign in'}
                </Link>
              ))}
          </div>
        </div>
      </header>

      {/* Phone: the Agent Lab's tabs sit at the bottom, like an app. */}
      <nav aria-label="Agent Lab" className={cn('al-tabs fixed inset-x-0 bottom-0 z-40 grid border-t md:hidden', play ? 'grid-cols-5' : 'grid-cols-4', play ? 'al-bar-play' : 'al-bar-store')} style={{ paddingBottom: 'max(8px, var(--safe-bottom))' }}>
        {(play ? [...TABS.filter((x) => x.href !== '/playground/gallery'), PASSPORT_TAB] : TABS.filter((x) => x.href !== '/playground/arcade')).map((t) => {
          const on = t.match(pathname);
          return (
            <Link key={t.href} href={t.href} aria-current={on ? 'page' : undefined} className={cn('flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[12px]', on ? (play ? 'font-extrabold text-[#5B3F9E]' : 'font-semibold text-[#1C1712]') : 'font-medium text-[#6B5B4B]')}>
              <t.icon className="h-[22px] w-[22px]" strokeWidth={on ? 2.4 : 1.8} aria-hidden />
              {lang === 'hi' ? t.hi : t.label.replace('Agent ', '')}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
