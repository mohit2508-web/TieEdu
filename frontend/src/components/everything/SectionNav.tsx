import React from 'react';
import { cn } from '@/lib/cn';

export interface NavItem {
  id: string;
  label: string;
}

/**
 * Sticky jump bar under the header. The active pill follows the section in view
 * (IntersectionObserver) and scrolls itself into view on narrow screens.
 */
export const SectionNav: React.FC<{ items: NavItem[] }> = ({ items }) => {
  const [active, setActive] = React.useState(items[0]?.id);
  const barRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e);
    if (!els.length || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: '-30% 0px -60% 0px' },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [items]);

  React.useEffect(() => {
    // Scroll only the bar, never the page (scrollIntoView would also move the window).
    const bar = barRef.current;
    const el = bar?.querySelector<HTMLElement>(`[data-id="${active}"]`);
    if (bar && el) bar.scrollTo({ left: el.offsetLeft - bar.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
  }, [active]);

  return (
    <nav aria-label="On this page" className="sticky top-[var(--header-pin)] z-30 -mx-4 border-b border-line bg-paper/90 px-4 backdrop-blur sm:-mx-6 sm:px-6">
      <div ref={barRef} className="mx-auto flex max-w-6xl gap-1 overflow-x-auto py-2 [scrollbar-width:none]">
        {items.map((i) => (
          <a
            key={i.id}
            data-id={i.id}
            href={`#${i.id}`}
            aria-current={active === i.id ? 'true' : undefined}
            className={cn(
              'whitespace-nowrap rounded-full px-3 py-1.5 text-chip transition',
              active === i.id ? 'bg-[var(--brand-ink)] text-white' : 'text-muted hover:bg-surface-hover hover:text-heading',
            )}
          >
            {i.label}
          </a>
        ))}
      </div>
    </nav>
  );
};

export default SectionNav;
