import type { ReactNode } from 'react';

/** The navy band at the top of public sub-pages (same feel as the home hero, calmer). */
export default function PublicHero({ eyebrow, title, sub, children, width = 'max-w-6xl' }: { eyebrow?: string; title: string; sub?: ReactNode; children?: ReactNode; width?: string }) {
  return (
    <section className="relative isolate overflow-hidden bg-navy-950 text-white">
      <div aria-hidden className="aurora opacity-70">
        <i />
        <i />
        <i />
      </div>
      <div aria-hidden className="grid-fade" />
      <div className={`relative mx-auto px-5 pb-12 pt-12 sm:pb-14 sm:pt-16 ${width}`}>
        {eyebrow && <p className="animate-fade-up text-xs font-semibold uppercase tracking-[0.14em] text-brass-light">{eyebrow}</p>}
        <h1 className="mt-3 animate-fade-up text-4xl leading-tight text-white [animation-delay:80ms] sm:text-5xl">{title}</h1>
        {sub && <div className="mt-4 max-w-2xl animate-fade-up text-base leading-relaxed text-[#B9C4D6] [animation-delay:160ms] sm:text-lg">{sub}</div>}
        {children && <div className="mt-7 animate-fade-up [animation-delay:240ms]">{children}</div>}
      </div>
    </section>
  );
}
